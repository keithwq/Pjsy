import { readdirSync, mkdirSync, existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const rootDir = resolve(import.meta.dirname, '..');
const formaDir = join(rootDir, 'forma');
const stagedDir = join(formaDir, 'staged');
const modelsOutDir = join(rootDir, 'public', 'models');
const previewsOutDir = join(formaDir, 'previews');
const blenderPreviewsDir = join(rootDir, 'blender_previews');
const cacheFile = join(rootDir, '.cache', 'blender-hashes.json');
const formaBin = join(rootDir, 'node_modules', 'forma-3d', 'bin', 'forma.mjs');
const blenderBin = join(rootDir, '.tools', 'blender', 'blender.exe');

const texRootDir = join(rootDir, 'public', 'textures');
const pbrDir = join(texRootDir, 'pbr');
const customTexDir = join(texRootDir, 'custom');
const frondPng = join(customTexDir, 'ginkgo_frond.png');

const SKIP_ARCH_BAKE = new Set(['char_ancient', 'char_modern', 'ginkgo_tree']);
const ARCH_PREVIEW_MODELS = new Set(['dacheng_hall', 'modern_south_gate']);

// Hard performance budgets for office integrated GPUs (DIGITAL_TWIN_MASTER_PLAN.md)
const MAX_TOTAL_GLB_MB = 14.0;
const MAX_TOTAL_TEX_MB = 8.0;
const MAX_GINKGO_KB = 400;
const MAX_EBIKE_KB = 250;
const MAX_CHAR_KB = 500;

if (!existsSync(formaBin)) {
  console.error(`forma-3d CLI not found at ${formaBin}. Run npm install first.`);
  process.exit(1);
}

mkdirSync(stagedDir, { recursive: true });
mkdirSync(modelsOutDir, { recursive: true });
mkdirSync(previewsOutDir, { recursive: true });
mkdirSync(blenderPreviewsDir, { recursive: true });
mkdirSync(join(rootDir, '.cache'), { recursive: true });
mkdirSync(customTexDir, { recursive: true });

function fileHash(p) {
  if (!existsSync(p)) return '';
  return createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16);
}

function dirSizeBytes(dir) {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) total += dirSizeBytes(full);
    else total += statSync(full).size;
  }
  return total;
}

let hashCache = {};
if (existsSync(cacheFile)) {
  try {
    hashCache = JSON.parse(readFileSync(cacheFile, 'utf8'));
  } catch {
    hashCache = {};
  }
}

const filters = process.argv.slice(2).map((s) => s.replace(/\.forma$/, ''));
const allFiles = readdirSync(formaDir)
  .filter((f) => f.endsWith('.forma'))
  .sort();

const targetFiles = filters.length > 0
  ? allFiles.filter((f) => filters.includes(basename(f, '.forma')))
  : allFiles;

if (targetFiles.length === 0) {
  console.error('No matching .forma files found in forma/.');
  process.exit(1);
}

let hasFailure = false;
const startAll = performance.now();

// 1. Validate & compile all Forma scripts strictly into forma/staged/<name>.glb
for (const file of targetFiles) {
  const name = basename(file, '.forma');
  const inputPath = join(formaDir, file);
  const stagedGlb = join(stagedDir, `${name}.glb`);
  const pngPath = join(previewsOutDir, `${name}.png`);

  const res = spawnSync(
    process.execPath,
    [
      formaBin,
      'eval',
      '--strict',
      '--scene',
      '--out',
      stagedGlb,
      '--render',
      pngPath,
      '--view',
      'iso',
      '--size',
      '640',
      inputPath,
    ],
    { encoding: 'utf8', cwd: rootDir }
  );

  if (res.status !== 0) {
    hasFailure = true;
    console.error(`\n[FAIL Forma] ${file}`);
    if (res.stdout) console.error(res.stdout.trim());
    if (res.stderr) console.error(res.stderr.trim());
  } else {
    const firstLine = (res.stdout || '').split('\n')[0]?.trim() || 'OK';
    console.log(`[OK Forma] ${name}.glb <- ${file} | ${firstLine}`);
  }
}

if (hasFailure) {
  process.exit(1);
}

if (!existsSync(blenderBin)) {
  console.warn(`\n[WARN] Headless Blender not found at ${blenderBin}. Syncing newly edited/added strict Forma GLBs and preserving cached Cycles-baked GLBs.`);
  for (const file of targetFiles) {
    const name = basename(file, '.forma');
    if (name === 'char_ancient' || name === 'char_modern' || name === 'ginkgo_tree') continue;
    const inputPath = join(formaDir, file);
    const stagedGlb = join(stagedDir, `${name}.glb`);
    const outGlb = join(modelsOutDir, `${name}.glb`);
    const needSync = !existsSync(outGlb) || statSync(inputPath).mtimeMs > statSync(outGlb).mtimeMs;
    if (needSync && existsSync(stagedGlb)) {
      writeFileSync(outGlb, readFileSync(stagedGlb));
      console.log(`[SYNC Forma -> GLB] ${name}.glb (updated from strict staged Forma geometry)`);
    }
  }
} else {
  function runBlender(scriptPath, args, label) {
    const res = spawnSync(
      blenderBin,
      ['--background', '--python-exit-code', '1', '--python', scriptPath, '--', ...args],
      { encoding: 'utf8', cwd: rootDir, maxBuffer: 64 * 1024 * 1024 }
    );
    if (res.status !== 0) {
      console.error(`\n[FAIL Blender] ${label} (status=${res.status}, error=${res.error?.message || 'none'})`);
      if (res.stdout) console.error(res.stdout.slice(-1600));
      if (res.stderr) console.error(res.stderr.slice(-1600));
      return false;
    }
    const okLines = (res.stdout || '').split('\n').filter((l) => l.includes('[BLENDER'));
    if (okLines.length > 0) {
      for (const l of okLines) console.log(l.trim());
    } else {
      console.log(`[OK Blender] ${label}`);
    }
    return true;
  }

  // 2. Architectural Cycles AO Baking & Static Mesh Batching (shared PBR stripped)
  const archScript = join(rootDir, 'scripts', 'blender_bake_arch.py');
  const archScriptHash = fileHash(archScript);

  for (const file of targetFiles) {
    const name = basename(file, '.forma');
    if (SKIP_ARCH_BAKE.has(name)) continue;

    const stagedGlb = join(stagedDir, `${name}.glb`);
    const outGlb = join(modelsOutDir, `${name}.glb`);
    const key = `arch_${name}`;
    const sig = `${archScriptHash}_${fileHash(stagedGlb)}`;

    if (hashCache[key] === sig && existsSync(outGlb)) {
      console.log(`[CACHED Blender] ${name}.glb`);
      continue;
    }

    const bArgs = [
      '--input', stagedGlb,
      '--output', outGlb,
      '--textures', pbrDir,
      '--name', name,
    ];
    if (ARCH_PREVIEW_MODELS.has(name)) {
      bArgs.push('--preview', join(blenderPreviewsDir, `${name}.png`));
    }

    if (!runBlender(archScript, bArgs, `arch:${name}`)) {
      process.exit(1);
    }
    hashCache[key] = sig;
    writeFileSync(cacheFile, JSON.stringify(hashCache, null, 2));
  }

  // 3. Lightweight Botanical Cycles Ginkgo Generator (< 400 KB)
  const runAllExtras = filters.length === 0;
  if (runAllExtras || filters.includes('ginkgo_tree')) {
    const ginkgoScript = join(rootDir, 'scripts', 'blender_ginkgo.py');
    const ginkgoOut = join(modelsOutDir, 'ginkgo_tree.glb');
    const ginkgoSig = fileHash(ginkgoScript);
    if (hashCache.ginkgo === ginkgoSig && existsSync(ginkgoOut) && existsSync(frondPng)) {
      console.log('[CACHED Blender] ginkgo_tree.glb & ginkgo_frond.png');
    } else {
      if (!runBlender(
        ginkgoScript,
        [
          '--frond', frondPng,
          '--pbr', pbrDir,
          '--out', ginkgoOut,
          '--preview', join(blenderPreviewsDir, 'ginkgo_tree.png'),
        ],
        'ginkgo_tree'
      )) {
        process.exit(1);
      }
      hashCache.ginkgo = ginkgoSig;
      writeFileSync(cacheFile, JSON.stringify(hashCache, null, 2));
    }
  }

  // 4. Unified 5-Class 19-Bone SkinnedMesh Character Pack (8 Animations)
  if (runAllExtras || filters.some((f) => f.startsWith('char_'))) {
    const charScript = join(rootDir, 'scripts', 'blender_characters.py');
    const charSig = fileHash(charScript);
    const charOutputs = [
      'char_ming_teacher.glb',
      'char_ming_student.glb',
      'char_modern_teacher.glb',
      'char_modern_student.glb',
      'char_modern_parent.glb',
    ].map((f) => join(modelsOutDir, f));

    if (hashCache.characters === charSig && charOutputs.every((p) => existsSync(p))) {
      console.log('[CACHED Blender] 5 rigged SkinnedMesh characters (8 animations)');
    } else {
      if (!runBlender(
        charScript,
        [
          '--out-dir', modelsOutDir,
          '--custom-tex', customTexDir,
        ],
        'characters'
      )) {
        process.exit(1);
      }
      hashCache.characters = charSig;
      writeFileSync(cacheFile, JSON.stringify(hashCache, null, 2));
    }
  }
}

const runAllExtras = filters.length === 0;

// 5. Hard Performance Budget Verification (Office iGPU Baseline)
if (runAllExtras) {
  const glbFiles = readdirSync(modelsOutDir).filter((f) => f.endsWith('.glb')).sort();
  let totalGlbBytes = 0;
  let budgetFailed = false;

  console.log('\n=== Asset Budget Verification (Office iGPU Baseline) ===');
  for (const f of glbFiles) {
    const sz = statSync(join(modelsOutDir, f)).size;
    totalGlbBytes += sz;
    const kb = sz / 1024;
    if (f === 'ginkgo_tree.glb' && kb > MAX_GINKGO_KB) {
      console.error(`[BUDGET FAIL] ${f}: ${kb.toFixed(1)} KB > ${MAX_GINKGO_KB} KB`);
      budgetFailed = true;
    }
    if (f === 'prop_ebike.glb' && kb > MAX_EBIKE_KB) {
      console.error(`[BUDGET FAIL] ${f}: ${kb.toFixed(1)} KB > ${MAX_EBIKE_KB} KB`);
      budgetFailed = true;
    }
    if (f.startsWith('char_') && kb > MAX_CHAR_KB) {
      console.error(`[BUDGET FAIL] ${f}: ${kb.toFixed(1)} KB > ${MAX_CHAR_KB} KB`);
      budgetFailed = true;
    }
  }

  const totalGlbMb = totalGlbBytes / (1024 * 1024);
  const totalTexBytes = dirSizeBytes(texRootDir);
  const totalTexMb = totalTexBytes / (1024 * 1024);
  const pbrMb = dirSizeBytes(pbrDir) / (1024 * 1024);
  const hdriMb = dirSizeBytes(join(texRootDir, 'hdri')) / (1024 * 1024);
  const customMb = dirSizeBytes(customTexDir) / (1024 * 1024);

  console.log(`  Models (${glbFiles.length} .glb): ${totalGlbMb.toFixed(2)} MB / ${MAX_TOTAL_GLB_MB.toFixed(1)} MB limit`);
  console.log(`  Textures total: ${totalTexMb.toFixed(2)} MB / ${MAX_TOTAL_TEX_MB.toFixed(1)} MB limit (pbr=${pbrMb.toFixed(2)} MB, custom=${customMb.toFixed(2)} MB, hdri=${hdriMb.toFixed(2)} MB)`);

  if (totalGlbMb > MAX_TOTAL_GLB_MB) {
    console.error(`[BUDGET FAIL] Total GLB ${totalGlbMb.toFixed(2)} MB exceeds ${MAX_TOTAL_GLB_MB} MB limit!`);
    budgetFailed = true;
  }
  if (totalTexMb > MAX_TOTAL_TEX_MB) {
    console.error(`[BUDGET FAIL] Total Textures ${totalTexMb.toFixed(2)} MB exceeds ${MAX_TOTAL_TEX_MB} MB limit!`);
    budgetFailed = true;
  }
  if (budgetFailed) {
    process.exit(1);
  }
  console.log('  [BUDGET PASS] All hard memory & transfer budgets satisfied!');
}

const totalMs = (performance.now() - startAll).toFixed(0);
console.log(`\nBuilt all Forma + Headless Blender Cycles models cleanly in ${totalMs} ms.`);

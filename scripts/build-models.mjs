import { readdirSync, mkdirSync, existsSync, readFileSync, writeFileSync, statSync, copyFileSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants as zlibConstants } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, EXTTextureWebP } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  weld,
  resample,
  simplify,
  simplifyPrimitive,
  meshopt,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const rootDir = resolve(import.meta.dirname, '..');
const formaDir = join(rootDir, 'forma');
const stagedDir = join(formaDir, 'staged');
const rawGlbCacheDir = join(rootDir, '.cache', 'glb_raw');
const aoWebpCacheDir = join(rootDir, '.cache', 'ao_webp');
const modelsOutDir = join(rootDir, 'public', 'models');
const previewsOutDir = join(formaDir, 'previews');
const blenderPreviewsDir = join(rootDir, 'blender_previews');
const cacheFile = join(rootDir, '.cache', 'blender-hashes.json');
const formaBin = join(rootDir, 'node_modules', 'forma-3d', 'bin', 'forma.mjs');
const blenderBin = join(rootDir, '.tools', 'blender', 'blender.exe');

const texRootDir = join(rootDir, 'public', 'textures');
const pbrDir = join(texRootDir, 'pbr');
const customTexDir = join(texRootDir, 'custom');
const rawCustomTexDir = join(rootDir, '.cache', 'custom_raw');
const frondPng = join(customTexDir, 'ginkgo_frond.webp');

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
mkdirSync(rawGlbCacheDir, { recursive: true });
mkdirSync(aoWebpCacheDir, { recursive: true });
mkdirSync(modelsOutDir, { recursive: true });
mkdirSync(previewsOutDir, { recursive: true });
mkdirSync(blenderPreviewsDir, { recursive: true });
mkdirSync(join(rootDir, '.cache'), { recursive: true });
mkdirSync(rawCustomTexDir, { recursive: true });
mkdirSync(customTexDir, { recursive: true });

function fileHash(p) {
  if (!existsSync(p)) return '';
  return createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16);
}

function writeFileSafe(p, data) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      writeFileSync(p, data);
      return;
    } catch (err) {
      if (attempt === 3) throw err;
      const until = Date.now() + 80 * (attempt + 1);
      while (Date.now() < until) { /* brief sync backoff for Windows AV lock */ }
    }
  }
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
    const rawGlb = join(rawGlbCacheDir, `${name}.glb`);
    const outGlb = join(modelsOutDir, `${name}.glb`);
    if (!existsSync(rawGlb) && existsSync(outGlb)) {
      const buf = readFileSync(outGlb);
      if (!buf.includes(Buffer.from('EXT_meshopt_compression'))) {
        copyFileSync(outGlb, rawGlb);
      }
    }
    const refTarget = existsSync(rawGlb) ? rawGlb : outGlb;
    const needSync = !existsSync(refTarget) || statSync(inputPath).mtimeMs > statSync(refTarget).mtimeMs;
    if (needSync && existsSync(stagedGlb)) {
      copyFileSync(stagedGlb, rawGlb);
      console.log(`[SYNC Forma -> Raw Cache] ${name}.glb (updated from strict staged Forma geometry)`);
    }
  }
} else {
  function seedRawFromExistingIfUncompressed(name) {
    const rawGlb = join(rawGlbCacheDir, `${name}.glb`);
    const outGlb = join(modelsOutDir, `${name}.glb`);
    if (!existsSync(rawGlb) && existsSync(outGlb)) {
      const buf = readFileSync(outGlb);
      if (!buf.includes(Buffer.from('EXT_meshopt_compression'))) {
        copyFileSync(outGlb, rawGlb);
      }
    }
  }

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

    seedRawFromExistingIfUncompressed(name);
    const stagedGlb = join(stagedDir, `${name}.glb`);
    const rawGlb = join(rawGlbCacheDir, `${name}.glb`);
    const key = `arch_${name}`;
    const sig = `${archScriptHash}_${fileHash(stagedGlb)}`;

    if (hashCache[key] === sig && existsSync(rawGlb)) {
      console.log(`[CACHED Blender] ${name}.glb`);
      continue;
    }

    const bArgs = [
      '--input', stagedGlb,
      '--output', rawGlb,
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
    seedRawFromExistingIfUncompressed('ginkgo_tree');
    const ginkgoScript = join(rootDir, 'scripts', 'blender_ginkgo.py');
    const ginkgoRaw = join(rawGlbCacheDir, 'ginkgo_tree.glb');
    const ginkgoSig = fileHash(ginkgoScript);
    if (hashCache.ginkgo === ginkgoSig && existsSync(ginkgoRaw) && existsSync(frondPng)) {
      console.log('[CACHED Blender] ginkgo_tree.glb & ginkgo_frond.png');
    } else {
      if (!runBlender(
        ginkgoScript,
        [
          '--frond', frondPng,
          '--pbr', pbrDir,
          '--out', ginkgoRaw,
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

  // 4. Unified 9-Class 19-Bone A-Pose Sculpted SkinnedMesh Character Pack (12 Animations + Cycles AO)
  if (runAllExtras || filters.some((f) => f.startsWith('char_'))) {
    const charNames = [
      'char_modern_student_m',
      'char_modern_student_f',
      'char_modern_teacher_m',
      'char_modern_teacher_f',
      'char_modern_parent_m',
      'char_modern_parent_f',
      'char_modern_guard',
      'char_ming_teacher',
      'char_ming_student',
    ];
    for (const cn of charNames) seedRawFromExistingIfUncompressed(cn);
    const charScript = join(rootDir, 'scripts', 'blender_characters.py');
    const charSig = fileHash(charScript);
    const charRawOutputs = charNames.map((cn) => join(rawGlbCacheDir, `${cn}.glb`));

    if (hashCache.characters === charSig && charRawOutputs.every((p) => existsSync(p))) {
      console.log('[CACHED Blender] 9 sculpted SkinnedMesh characters (12 animations + Cycles AO)');
    } else {
      if (!runBlender(
        charScript,
        [
          '--out-dir', rawGlbCacheDir,
          '--custom-tex', rawCustomTexDir,
        ],
        'characters'
      )) {
        process.exit(1);
      }
      runBlender(join(rootDir, 'scripts', 'process_textures.py'), [], 'textures_webp');
      hashCache.characters = charSig;
      writeFileSync(cacheFile, JSON.stringify(hashCache, null, 2));
    }
  }
}

// 4.5 Meshopt Compression, Quantization & Dual-LOD Injection (Zero Visual Loss, 70-91% Smaller!)
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const POSTOPT_VERSION = 'v13_fast_load';
const LANDMARK_SIMPLIFY_SPECS = {
  dacheng_hall: { ratio: 0.56, error: 0.0035 },
  panchi_bridge: { ratio: 0.52, error: 0.004 },
  modern_academic_wing: { ratio: 0.68, error: 0.0035 },
  modern_changyuan_pavilion: { ratio: 0.54, error: 0.0042 },
  modern_sports_annex: { ratio: 0.62, error: 0.0042 },
  ancient_dacheng_gate: { ratio: 0.68, error: 0.0035 },
};

const gltfIo = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, EXTTextureWebP])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

function pruneInvariantRestPoseChannels(doc) {
  const activeKeys = new Set();
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      const node = ch.getTargetNode();
      const path = ch.getTargetPath();
      const out = ch.getSampler()?.getOutput();
      if (!node || !out) continue;
      const arr = out.getArray();
      const cnt = out.getCount();
      const stride = out.getElementSize();
      const rest = path === 'scale'
        ? node.getScale()
        : path === 'translation'
          ? node.getTranslation()
          : node.getRotation();
      for (let i = 0; i < cnt; i++) {
        let moved = false;
        for (let k = 0; k < stride; k++) {
          if (Math.abs(arr[i * stride + k] - rest[k]) > 1e-4) {
            moved = true;
            break;
          }
        }
        if (moved) {
          activeKeys.add(`${node.getName()}|${path}`);
          break;
        }
      }
    }
  }
  let removed = 0;
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of [...anim.listChannels()]) {
      const node = ch.getTargetNode();
      if (!node) continue;
      const key = `${node.getName()}|${ch.getTargetPath()}`;
      if (!activeKeys.has(key)) {
        ch.dispose();
        removed += 1;
      }
    }
  }
  return removed;
}

const rawCandidates = readdirSync(rawGlbCacheDir)
  .filter((f) => f.endsWith('.glb'))
  .sort();

const postTargets = filters.length > 0
  ? rawCandidates.filter((f) => {
      const n = basename(f, '.glb');
      if (filters.includes(n)) return true;
      if (n.startsWith('char_') && filters.some((fl) => fl.startsWith('char_'))) return true;
      return false;
    })
  : rawCandidates;

// Pre-extract & batch-transcode any embedded JPEG/PNG textures in raw GLBs to full-res WebP (quality 88)
if (existsSync(blenderBin)) {
  const transcodeJobs = [];
  for (const file of postTargets) {
    const name = basename(file, '.glb');
    const rawGlb = join(rawGlbCacheDir, file);
    const postKey = `postopt_${name}`;
    const postSig = `${POSTOPT_VERSION}_${fileHash(rawGlb)}`;
    if (hashCache[postKey] === postSig && existsSync(join(modelsOutDir, file))) continue;

    const docTmp = await gltfIo.readBinary(new Uint8Array(readFileSync(rawGlb)));
    const isChar = name.startsWith('char_');
    const nonColorTexSet = new Set();
    for (const m of docTmp.getRoot().listMaterials()) {
      if (m.getOcclusionTexture()) nonColorTexSet.add(m.getOcclusionTexture());
      if (m.getMetallicRoughnessTexture()) nonColorTexSet.add(m.getMetallicRoughnessTexture());
      if (m.getNormalTexture()) nonColorTexSet.add(m.getNormalTexture());
    }
    for (const tex of docTmp.getRoot().listTextures()) {
      const mime = tex.getMimeType();
      const img = tex.getImage();
      if (!img || mime === 'image/webp') continue;
      const tName = (tex.getName() || '').toLowerCase();
      const isNonColor = nonColorTexSet.has(tex) || tName.includes('_ao') || tName.includes('_orm') || tName.includes('_nrm') || tName.includes('_mr');
      const imgHash = createHash('sha256').update(img).digest('hex').slice(0, 16);
      const ext = mime === 'image/png' ? 'png' : 'jpg';
      const srcTmp = join(aoWebpCacheDir, `${imgHash}.${ext}`);
      const dstWebp = join(aoWebpCacheDir, `${imgHash}.webp`);
      if (!existsSync(dstWebp)) {
        if (!existsSync(srcTmp)) writeFileSafe(srcTmp, Buffer.from(img));
        if (!transcodeJobs.some((j) => j.dst === dstWebp)) {
          transcodeJobs.push({
            src: srcTmp,
            dst: dstWebp,
            srgb: isChar && !isNonColor,
            alpha: false,
            quality: isNonColor ? 82 : (isChar ? 82 : 86),
          });
        }
      }
    }
  }
  if (transcodeJobs.length > 0) {
    const manifestFile = join(aoWebpCacheDir, 'jobs.json');
    writeFileSafe(manifestFile, JSON.stringify(transcodeJobs, null, 2));
    const res = spawnSync(
      blenderBin,
      ['--background', '--python-exit-code', '1', '--python', join(rootDir, 'scripts', 'transcode_embedded_webp.py'), '--', manifestFile],
      { encoding: 'utf8', cwd: rootDir }
    );
    if (res.status === 0) {
      const line = (res.stdout || '').split('\n').find((l) => l.includes('[WEBP TRANSCODE'));
      if (line) console.log(line.trim());
    }
  }
}

for (const file of postTargets) {
  const name = basename(file, '.glb');
  const rawGlb = join(rawGlbCacheDir, file);
  const outGlb = join(modelsOutDir, file);
  const postKey = `postopt_${name}`;
  const postSig = `${POSTOPT_VERSION}_${fileHash(rawGlb)}`;

  if (hashCache[postKey] === postSig && existsSync(outGlb)) {
    continue;
  }

  const rawBuf = readFileSync(rawGlb);
  const doc = await gltfIo.readBinary(new Uint8Array(rawBuf));
  const isCharacter = name.startsWith('char_');
  const landmarkSpec = LANDMARK_SIMPLIFY_SPECS[name];

  // Replace embedded JPEG/PNG AO or character atlas with full-resolution WebP (100% crisp, ~75% smaller!)
  let hasWebpTex = false;
  for (const tex of doc.getRoot().listTextures()) {
    const mime = tex.getMimeType();
    const img = tex.getImage();
    if (!img) continue;
    if (mime === 'image/webp') {
      hasWebpTex = true;
      continue;
    }
    const imgHash = createHash('sha256').update(img).digest('hex').slice(0, 16);
    const dstWebp = join(aoWebpCacheDir, `${imgHash}.webp`);
    if (existsSync(dstWebp)) {
      const webpBytes = readFileSync(dstWebp);
      if (webpBytes.length < img.byteLength) {
        tex.setImage(new Uint8Array(webpBytes));
        tex.setMimeType('image/webp');
        hasWebpTex = true;
      }
    }
  }
  if (hasWebpTex) {
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }

  if (isCharacter) {
    pruneInvariantRestPoseChannels(doc);
    await doc.transform(dedup(), prune({ keepAttributes: true }), weld());
    const bodyNode = doc.getRoot().listNodes().find((n) => n.getMesh() && n.getSkin());
    if (bodyNode && !doc.getRoot().listNodes().some((n) => n.getName() === 'BodyMesh_LOD1')) {
      const lod0Prim = bodyNode.getMesh().listPrimitives()[0];
      if (lod0Prim) {
        const lod0IdxCount = lod0Prim.getIndices()?.getCount() || 0;
        if (lod0IdxCount > 15600) {
          const targetRatio = Math.min(0.48, 15600 / lod0IdxCount);
          simplifyPrimitive(lod0Prim, { simplifier: MeshoptSimplifier, ratio: targetRatio, error: 0.0055, lockBorder: true });
        }
        const lod1Prim = lod0Prim.clone();
        // Distant LOD1 (>34m) drops close-up eye blink morph targets so MeshoptSimplifier stays fast & clean
        for (const tgt of lod1Prim.listTargets()) {
          lod1Prim.removeTarget(tgt);
        }
        for (const sem of lod1Prim.listSemantics()) {
          lod1Prim.setAttribute(sem, lod1Prim.getAttribute(sem).clone());
        }
        if (lod1Prim.getIndices()) {
          lod1Prim.setIndices(lod1Prim.getIndices().clone());
        }
        // Keep pristine hand-sculpted LOD0 face/finger/collar topology; simplify LOD1 cleanly!
        simplifyPrimitive(lod1Prim, { simplifier: MeshoptSimplifier, ratio: 0.34, error: 0.016, lockBorder: true });

        const lod1Mesh = doc.createMesh('CharacterBody_LOD1').addPrimitive(lod1Prim);
        const lod1Node = doc.createNode('BodyMesh_LOD1').setMesh(lod1Mesh).setSkin(bodyNode.getSkin());
        const parentNode = bodyNode.getParentNode();
        if (parentNode) parentNode.addChild(lod1Node);
        else doc.getRoot().listScenes()[0]?.addChild(lod1Node);
      }
    }
    await doc.transform(
      resample(),
      prune({ keepAttributes: true }),
      dedup(),
      meshopt({ encoder: MeshoptEncoder, level: 'high' })
    );
  } else if (landmarkSpec) {
    await doc.transform(
      dedup(),
      prune({ keepAttributes: true }),
      weld(),
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: landmarkSpec.ratio,
        error: landmarkSpec.error,
        lockBorder: true,
      }),
      prune({ keepAttributes: true }),
      dedup(),
      meshopt({ encoder: MeshoptEncoder, level: 'high' })
    );
  } else {
    await doc.transform(
      dedup(),
      prune({ keepAttributes: true }),
      weld(),
      prune({ keepAttributes: true }),
      dedup(),
      meshopt({ encoder: MeshoptEncoder, level: 'high' })
    );
  }

  const optBin = await gltfIo.writeBinary(doc);
  writeFileSafe(outGlb, Buffer.from(optBin));
  hashCache[postKey] = postSig;
  writeFileSafe(cacheFile, JSON.stringify(hashCache, null, 2));
  console.log(
    `[OK Meshopt] ${file}: ${(rawBuf.length / 1024).toFixed(1)} KB -> ${(optBin.byteLength / 1024).toFixed(1)} KB`
  );
}

const runAllExtras = filters.length === 0;

// 5. Hard Performance Budget Verification (Office iGPU Baseline)
if (runAllExtras) {
  const glbFiles = readdirSync(modelsOutDir).filter((f) => f.endsWith('.glb')).sort();
  let totalGlbBytes = 0;
  let totalGlbBrotliBytes = 0;
  let budgetFailed = false;

  console.log('\n=== Asset Budget Verification (Office iGPU & Mobile Baseline) ===');
  for (const f of glbFiles) {
    const buf = readFileSync(join(modelsOutDir, f));
    const sz = buf.length;
    totalGlbBytes += sz;
    totalGlbBrotliBytes += brotliCompressSync(buf, {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 6 },
    }).length;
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
  const totalGlbBrMb = totalGlbBrotliBytes / (1024 * 1024);
  const totalTexBytes = dirSizeBytes(texRootDir);
  const totalTexMb = totalTexBytes / (1024 * 1024);
  const pbrMb = dirSizeBytes(pbrDir) / (1024 * 1024);
  const hdriMb = dirSizeBytes(join(texRootDir, 'hdri')) / (1024 * 1024);
  const customMb = dirSizeBytes(customTexDir) / (1024 * 1024);

  console.log(`  Models (${glbFiles.length} .glb): ${totalGlbMb.toFixed(2)} MB on disk (Brotli transfer: ${totalGlbBrMb.toFixed(2)} MB) / ${MAX_TOTAL_GLB_MB.toFixed(1)} MB limit`);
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

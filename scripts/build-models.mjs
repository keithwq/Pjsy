import { readdirSync, mkdirSync, existsSync, readFileSync, writeFileSync, statSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, basename, resolve, dirname, relative } from 'node:path';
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
const modelsOutDir = join(rootDir, 'public', 'models');
const previewsOutDir = join(formaDir, 'previews');
const blenderPreviewsDir = join(rootDir, 'blender_previews');
const cacheFile = join(rootDir, '.cache', 'blender-hashes.json');
const formaBin = join(rootDir, 'node_modules', 'forma-3d', 'bin', 'forma.mjs');
const blenderBin = join(rootDir, '.tools', 'blender', 'blender.exe');

const texRootDir = join(rootDir, 'public', 'textures');
const pbrDir = join(texRootDir, 'pbr');
const customTexDir = join(texRootDir, 'custom');

const SKIP_ARCH_BAKE = new Set(['char_ancient', 'char_modern', 'ginkgo_tree']);
const ARCH_PREVIEW_MODELS = new Set(['dacheng_hall', 'modern_south_gate']);

// Hard performance budgets for office integrated GPUs (DIGITAL_TWIN_MASTER_PLAN.md)
const MAX_TOTAL_GLB_MB = 14.0;
const MAX_TOTAL_TEX_MB = 8.0;
const MAX_GINKGO_KB = 400;
const MAX_EBIKE_KB = 250;
const MAX_CHAR_KB = 500;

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

const cold = process.env.PJSY_REBUILD === '1';
const filters = process.argv.slice(2).map(s => s.replace(/\.forma$/, ''));
const studyOnly = filters.length === 1 && filters[0] === '--ginkgo-study';
const full = !filters.length;
if (cold && !full) throw Error('PJSY_REBUILD=1 requires the entire model set, without filters.');
const charNames = [
  'modern_student_m', 'modern_student_f', 'modern_teacher_m', 'modern_teacher_f',
  'modern_parent_m', 'modern_parent_f', 'modern_guard', 'ming_teacher', 'ming_student',
].map(role => 'char_' + role);
const allFiles = readdirSync(formaDir).filter(f => f.endsWith('.forma')).sort();
const names = allFiles.map(f => basename(f, '.forma'));
for (const f of filters) {
  if (studyOnly) continue;
  if (!names.includes(f) && !charNames.includes(f)) throw Error('[MISSING INPUT] forma/' + f + '.forma');
}
const wantChars = full || filters.some(n => n.startsWith('char_'));
const wantTree = full || filters.includes('ginkgo_tree');
const targetFiles = allFiles.filter(f => full || filters.includes(basename(f, '.forma')) ||
  (wantChars && f.startsWith('char_')));
const archNames = targetFiles.map(f => basename(f, '.forma')).filter(n => !SKIP_ARCH_BAKE.has(n));
const postTargets = [...archNames, ...(wantTree ? ['ginkgo_tree'] : []), ...(wantChars ? charNames : [])]
  .map(n => n + '.glb');
const startAll = performance.now();
const script = name => join(rootDir, 'scripts', name);
const assetDir = script('assets');
const gift = join(assetDir, 'gift');
const cast = join(assetDir, 'stylized_cc0');
const frond = join(customTexDir, 'ginkgo_frond.webp');
const sha = data => createHash('sha256').update(data).digest('hex');
const key = (...args) => sha(JSON.stringify(args));
const hash = p => existsSync(p) && statSync(p).isFile() ? sha(readFileSync(p)) : null;
function input(p) {
  const digest = hash(p);
  if (!digest || !statSync(p).size) throw Error('[MISSING INPUT] ' + relative(rootDir, p));
  return digest;
}
function manifest(p) {
  input(p);
  return JSON.parse(readFileSync(p, 'utf8'));
}
function tool(p) {
  if (!existsSync(p) || !statSync(p).isFile()) throw Error('[MISSING TOOL] ' + relative(rootDir, p) +
    '. Model generation stopped. npm run build:web only packages existing outputs.');
}
tool(formaBin);
tool(blenderBin);
if (full) {
  // An absent source must not silently shorten a clean rebuild.
  const required = [
    'ancient_cloister', 'ancient_dacheng_gate', 'ancient_lingxing_gate', 'ancient_mingluntang',
    'ancient_props', 'ancient_screen_wall', 'ancient_zunjingge', 'courtyard_details', 'dacheng_hall',
    'dacheng_interior', 'mingluntang_interior', 'modern_academic_wing', 'modern_campus_buildings',
    'modern_campus_interiors', 'modern_campus_props', 'modern_changyuan_pavilion', 'modern_changyuan_west',
    'modern_east_connector', 'modern_library_hall', 'modern_runde_hall', 'modern_south_gate',
    'modern_sports_annex', 'modern_wing_interiors', 'panchi_bridge', 'prop_ebike', ...SKIP_ARCH_BAKE,
  ];
  for (const n of required) input(join(formaDir, n + '.forma'));
  for (const f of existsSync(modelsOutDir) ? readdirSync(modelsOutDir) : []) {
    if (f.endsWith('.glb') && !postTargets.includes(f)) throw Error('[UNEXPECTED OUTPUT] models/' + f);
  }
}
for (const dir of [stagedDir, rawGlbCacheDir, modelsOutDir, previewsOutDir,
  blenderPreviewsDir, customTexDir]) mkdirSync(dir, { recursive: true });

function run(exe, args, label) {
  const result = spawnSync(exe, args, { encoding: 'utf8', cwd: rootDir, maxBuffer: 64 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw Error('[FAIL ' + label + '] ' + (result.error?.message || 'exit ' + result.status) +
      '\n' + result.stdout?.slice(-1800) + '\n' + result.stderr?.slice(-1200));
  }
  return result.stdout;
}
const blenderFlags = ['--background', '--factory-startup', '--python-exit-code', '1'];
const blenderVersion = run(blenderBin, ['--version'], 'Blender').split('\n')[0].trim();
const blenderKey = key(input(blenderBin), blenderVersion, blenderFlags);
const deps = ['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions',
  'meshoptimizer', 'forma-3d'].map(n => input(join(rootDir, 'node_modules', n, 'package.json')));
const toolKey = key(process.version, process.platform, process.arch, deps, input(join(rootDir, 'package-lock.json')));
const buildCode = readFileSync(import.meta.filename, 'utf8');
// A post-processing-only edit should not start another Cycles bake.
const bakeKey = key(blenderKey, toolKey, buildCode.split(/^\/\/ BEGIN POSTPROCESS\r?$/m)[0]);
function blender(file, args, marker) {
  const output = run(blenderBin, [...blenderFlags, '--python', script(file), '--', ...args], file);
  const lines = output.split(/\r?\n/).filter(l => l.includes(marker));
  if (!lines.length) throw Error('[MISSING COMPLETION] ' + file);
  for (const line of lines) console.log(line.replace('ginkgo_frond.png=', 'ginkgo_frond.webp='));
}

// Validate both ends of every cache entry. Never infer provenance from public files or mtimes.
let cache = {};
if (!cold && existsSync(cacheFile)) {
  try {
    const data = JSON.parse(readFileSync(cacheFile, 'utf8'));
    if (data?.schema === 2 && data.entries && typeof data.entries === 'object') cache = data.entries;
  } catch { console.warn('[CACHE INVALID] Rebuilding from sources'); }
}
let hits = 0;
function cached(id, signature, paths) {
  const old = cache[id];
  if (cold || old?.signature !== signature || !Array.isArray(old.outputs) ||
      old.outputs.length !== paths.length || !paths.every((p, i) => old.outputs[i] && hash(p) === old.outputs[i])) {
    console.log('[BUILD]', id);
    return false;
  }
  console.log('[CACHE HIT]', id);
  hits++;
  return true;
}
function remember(id, signature, paths) {
  cache[id] = { signature, outputs: paths.map(input) };
  writeFileSync(cacheFile, JSON.stringify({ schema: 2, entries: cache }, null, 2));
}
function scratch(fn) {
  const dir = mkdtempSync(join(rootDir, '.cache', 'bake-'));
  try { return fn(dir); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function publish(src, dst) {
  input(src);
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
}

let edited = 0;
function source(p, record) {
  const digest = input(p);
  if (digest !== record.sha256) {
    edited++;
    console.warn('[EDITED SOURCE] Review provenance before distribution:', relative(rootDir, p));
  }
  return digest;
}
const animKeys = [];
if (wantChars) {
  const { files } = manifest(join(cast, 'animations.json'));
  const expected = Object.keys(files).sort();
  const characterCode = readFileSync(script('blender_characters.py'), 'utf8');
  const used = new Set(Array.from(characterCode.matchAll(/["']([a-z-]+\.glb)["']/g), m => m[1]));
  if (expected.length !== 15 || used.size !== expected.length || expected.some(n => !used.has(n))) {
    throw Error('[MISSING INPUT] Check the 15 animation names in animations.json');
  }
  for (const name of expected) animKeys.push([name, source(join(cast, 'animations', name), files[name])]);
}
const textureGroups = new Map();
const textureRecipe = input(script('process_textures.py'));
const textureManifest = manifest(join(gift, 'sources.json'));
for (const row of textureManifest) {
  if (!/^(?:hdri\/[\w-]+\.hdr|pbr\/[\w-]+\/(diff|ao|rough|nor_gl)\.jpg)$/.test(row.path)) {
    throw Error('[INVALID INPUT] ' + row.path);
  }
  const group = row.path.split('/').slice(0, 2).join('/');
  if (!textureGroups.has(group)) textureGroups.set(group, new Map());
  textureGroups.get(group).set(row.path, source(join(gift, row.path), row));
}
const pbrSlots = ['bark', 'dark_wood', 'grass', 'oak_wood', 'paving', 'plaster', 'roof_tile', 'slate', 'stone'];
const hdrSlots = ['autumn_puresky_1k', 'dusk_1k', 'morning_puresky_1k'];
const textures = [...pbrSlots.map(n => 'pbr/' + n), ...hdrSlots.map(n => 'hdri/' + n + '.hdr')].map(group => {
  const pbr = group.startsWith('pbr/');
  const sources = textureGroups.get(group);
  if (sources?.size !== (pbr ? 4 : 1) || textureManifest.length !== 39) {
    throw Error('[MISSING INPUT] Check sources.json for ' + group);
  }
  const files = pbr ? ['diff', 'nor_gl', 'orm'].map(n => group + '/' + n + '.webp') : [group];
  return { group, files, paths: files.map(f => join(texRootDir, f)), signature: key(bakeKey, textureRecipe, [...sources]) };
});
console.log('[MODE]', cold ? 'forced regeneration' : full ? 'incremental' : 'partial: ' + filters.join(', '), blenderVersion);

// Strict Forma validation always runs, even on a warm cache.
let parts = 0;
for (const file of targetFiles) {
  const name = basename(file, '.forma');
  const out = scratch(dir => {
    const fresh = join(dir, name + '.glb');
    const output = run(process.execPath, [formaBin, 'eval', '--strict', '--scene', '--out',
      fresh, '--render', join(previewsOutDir, name + '.png'),
      '--view', 'iso', '--size', '640', join(formaDir, file)], 'Forma ' + file);
    publish(fresh, join(stagedDir, name + '.glb'));
    return output;
  });
  const count = Number(out.match(/\bparts=(\d+)/)?.[1]);
  const rows = out.split(/\r?\n/).filter(line => /^\s*- .*\bV=\d+\s+F=/.test(line));
  if (!count || rows.length !== count || rows.some(line => !/\bWT=ok\s+NM=0\b/.test(line))) {
    throw Error('[FAIL Forma] ' + file + ' expected ' + count + ', actual ' + rows.length);
  }
  parts += count;
  console.log('[OK Forma]', file, count, 'WT=ok NM=0');
}
console.log('[STRICT]', targetFiles.length, 'models,', parts, 'parts');

const changed = studyOnly ? [] : textures.filter(t => !cached(t.group, t.signature, t.paths));
if (changed.length) scratch(dir => {
  blender('process_textures.py', ['--tex-root', dir, '--only', ...changed.map(t => t.group)], '[TEXTURE OK]');
  for (const t of changed) {
    t.files.forEach((file, i) => publish(join(dir, file), t.paths[i]));
    remember(t.group, t.signature, t.paths);
  }
});

const previewMaps = textures.flatMap(t => t.paths).filter(p => /(?:diff|nor_gl)\.webp$/.test(p));
for (const name of archNames) {
  const staged = join(stagedDir, name + '.glb');
  const raw = join(rawGlbCacheDir, name + '.glb');
  const preview = ARCH_PREVIEW_MODELS.has(name) ? join(blenderPreviewsDir, name + '.png') : null;
  const outputs = preview ? [raw, preview] : [raw];
  const id = 'arch/' + name;
  const sig = key(bakeKey, name, input(script('blender_bake_arch.py')), input(staged),
    input(join(formaDir, name + '.forma')), preview ? previewMaps.map(input) : null);
  if (cached(id, sig, outputs)) continue;
  scratch(dir => {
    const args = ['--input', staged, '--output', join(dir, name + '.glb'), '--textures', pbrDir, '--name', name];
    if (preview) args.push('--preview', join(dir, basename(preview)));
    blender('blender_bake_arch.py', args, '[BLENDER ARCH OK]');
    for (const p of outputs) publish(join(dir, basename(p)), p);
  });
  remember(id, sig, outputs);
}
if (wantTree) {
  const paths = [join(rawGlbCacheDir, 'ginkgo_tree.glb'), frond, join(blenderPreviewsDir, 'ginkgo_tree.png')];
  const sig = key(bakeKey, input(script('blender_ginkgo.py')), basename(frond));
  if (!cached('ginkgo', sig, paths)) {
    scratch(dir => {
      const [out, leaf, preview] = paths.map(p => join(dir, basename(p)));
      blender('blender_ginkgo.py', ['--frond', leaf, '--pbr', pbrDir, '--out', out, '--preview', preview], '[BLENDER GINKGO OK]');
      for (const p of paths) publish(join(dir, basename(p)), p);
    });
    remember('ginkgo', sig, paths);
  }
}
if (wantChars) {
  const outputs = charNames.map(n => join(rawGlbCacheDir, n + '.glb'));
  const sig = key(bakeKey, input(script('blender_characters.py')), animKeys, charNames);
  if (!cached('characters', sig, outputs)) {
    scratch(dir => {
      blender('blender_characters.py', ['--out-dir', dir], '[BLENDER CHAR OK]');
      for (const out of outputs) publish(join(dir, basename(out)), out);
    });
    remember('characters', sig, outputs);
  }
}
// BEGIN POSTPROCESS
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

// Optional two-tree trial. Never write a second prototype to the release
// manifest, or reuse its raw mesh / leaf atlas for the original grove.
if (studyOnly || (wantTree && process.env.VITE_GINKGO_STUDY === '1')) {
  const dir = join(rootDir, '.cache', 'ginkgo-study');
  const tree = join(dir, 'tree.glb');
  const leaf = join(dir, 'frond.webp');
  const signature = key(blenderKey, toolKey, input(script('blender_ginkgo.py')), buildCode);
  if (!cached('ginkgo-study', signature, [tree, leaf])) {
    const raw = scratch(tmp => {
      const file = join(tmp, 'tree.glb');
      const atlas = join(tmp, 'frond.webp');
      blender('blender_ginkgo.py', ['--study', '--frond', atlas, '--pbr', pbrDir, '--out', file],
        '[BLENDER GINKGO OK]');
      return { mesh: readFileSync(file), texture: readFileSync(atlas) };
    });
    const doc = await gltfIo.readBinary(raw.mesh);
    const nodes = doc.getRoot().listNodes();
    for (const part of ['trunk', 'canopy', 'tree_ring']) {
      if (!nodes.some(n => n.getName() === 'ginkgo/' + part && n.getMesh())) throw Error('Missing ' + part);
    }
    await doc.transform(dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
    const bytes = await gltfIo.writeBinary(doc);
    if (bytes.length > MAX_GINKGO_KB * 1024 || !raw.texture.length) throw Error('Invalid ginkgo study assets');
    mkdirSync(dir, { recursive: true });
    writeFileSync(tree, bytes);
    writeFileSync(leaf, raw.texture);
    remember('ginkgo-study', signature, [tree, leaf]);
  }
  console.log('[GINKGO STUDY]', statSync(tree).size, 'mesh bytes,', statSync(leaf).size, 'atlas bytes');
}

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

// Read only the selected, validated raw targets. Transcodes are batch-local to prevent
// reuse after a codec, colour-space or quality change, even for byte-identical images.
const postRecipe = key(POSTOPT_VERSION, buildCode, toolKey, blenderKey, input(script('transcode_embedded_webp.py')));
const work = [];
const jobs = new Map();
const webp = new Map();
function imageJob(tex, matData, isChar) {
  const img = tex.getImage();
  const mime = tex.getMimeType();
  if (!img || mime === 'image/webp') return null;
  if (!['image/png', 'image/jpeg'].includes(mime)) throw Error('Unsupported embedded type ' + mime);
  const linear = matData.has(tex) || /_ao|_orm|_nrm|_mr/i.test(tex.getName() || '');
  const srgb = isChar && !linear;
  const quality = linear || isChar ? 82 : 86;
  const id = key(sha(img), mime, srgb, quality);
  if (!jobs.has(id)) jobs.set(id, { img, ext: mime === 'image/png' ? '.png' : '.jpg', srgb, quality });
  return id;
}
for (const file of postTargets) {
  const name = basename(file, '.glb');
  const rawGlb = join(rawGlbCacheDir, file);
  const outGlb = join(modelsOutDir, file);
  const postKey = 'meshopt/' + name;
  const postSig = key(postRecipe, name, input(rawGlb));
  if (cached(postKey, postSig, [outGlb])) continue;
  const rawBuf = readFileSync(rawGlb);
  const doc = await gltfIo.readBinary(new Uint8Array(rawBuf));
  const isCharacter = charNames.includes(name);
  const root = doc.getRoot();
  if (!root.listMeshes().length || (isCharacter &&
      (root.listAnimations().length !== 12 || root.listSkins()[0]?.listJoints().length !== 66 ||
       root.listAnimations().some(a => !a.listChannels().length)))) {
    throw Error('[INVALID RAW] ' + file);
  }
  const dataMaps = new Set(root.listMaterials().flatMap(m => [
    m.getOcclusionTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture(),
  ]));
  const inputs = root.listTextures().map(tex => [tex, imageJob(tex, dataMaps, isCharacter)]);
  work.push({ name, file, rawBuf, doc, isCharacter, inputs, outGlb, postKey, postSig });
}
if (jobs.size) scratch(dir => {
  const batch = [];
  for (const [id, { img, ext, srgb, quality }] of jobs) {
    const src = join(dir, id + ext);
    const dst = join(dir, id + '.webp');
    writeFileSync(src, img);
    batch.push({ src, dst, srgb, quality, alpha: false });
  }
  const list = join(dir, 'jobs.json');
  writeFileSync(list, JSON.stringify(batch));
  blender('transcode_embedded_webp.py', [list], '[WEBP TRANSCODE OK]');
  for (const { dst } of batch) {
    const data = readFileSync(dst);
    if (data.toString('ascii', 8, 12) !== 'WEBP') throw Error('[INVALID WEBP] ' + basename(dst));
    webp.set(basename(dst, '.webp'), data);
  }
});

for (const { name, file, rawBuf, doc, isCharacter, inputs, outGlb, postKey, postSig } of work) {
  const landmarkSpec = LANDMARK_SIMPLIFY_SPECS[name];
  for (const [tex, id] of inputs) {
    if (id && webp.get(id).length < tex.getImage().byteLength) {
      tex.setImage(new Uint8Array(webp.get(id))).setMimeType('image/webp');
    }
  }
  if (inputs.some(([tex]) => tex.getMimeType() === 'image/webp')) {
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
  remember(postKey, postSig, [outGlb]);
  console.log(
    `[OK Meshopt] ${file}: ${(rawBuf.length / 1024).toFixed(1)} KB -> ${(optBin.byteLength / 1024).toFixed(1)} KB`
  );
}


// 5. Hard Performance Budget Verification (Office iGPU Baseline)
if (full) {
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

const mode = !full ? 'PARTIAL' : hits ? 'INCREMENTAL' : 'REGENERATED';
console.log('[MODELS ' + mode + '] ' + postTargets.length + ' targets, ' + hits + ' cache hits, ' +
  edited + ' edited sources, ' + Math.round(performance.now() - startAll) + ' ms. No cross-machine verification.');

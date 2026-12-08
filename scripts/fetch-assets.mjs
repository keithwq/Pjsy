import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PBR_DIR = path.join(ROOT, 'public', 'textures', 'pbr');
const HDRI_DIR = path.join(ROOT, 'public', 'textures', 'hdri');
const RAW_PBR_CACHE = path.join(ROOT, '.cache', 'pbr_raw');
const BLENDER_BIN = path.join(ROOT, '.tools', 'blender', 'blender.exe');
const PROCESS_SCRIPT = path.join(ROOT, 'scripts', 'process_textures.py');

const TEXTURE_SLOTS = {
  plaster: 'beige_wall_001',
  roof_tile: 'clay_roof_tiles_02',
  dark_wood: 'dark_wood',
  oak_wood: 'oak_veneer_01',
  paving: 'brick_pavement_02',
  stone: 'cobblestone_02',
  slate: 'castle_wall_slates',
  bark: 'bark_brown_02',
  grass: 'grass_ground',
};

const HDRI_SLOTS = {
  autumn_puresky_1k: 'autumn_field_puresky',
  morning_puresky_1k: 'kloofendal_48d_partly_cloudy_puresky',
  dusk_1k: 'aarfontein_dusk',
};

async function fileReady(p) {
  try {
    const st = await fs.stat(p);
    return st.isFile() && st.size > 10240;
  } catch {
    return false;
  }
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'SuzhouPingjiangMetaverse/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function downloadFile(url, dest) {
  if (await fileReady(dest)) return 'cached';
  await fs.mkdir(path.dirname(dest), { recursive: true });
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'SuzhouPingjiangMetaverse/1.0' } });
      if (!res.ok) throw new Error(`Download failed ${res.status}: ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await fs.writeFile(dest, buf);
      return `downloaded ${(buf.length / 1024).toFixed(0)}KB`;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastErr;
}

function pickUrl(filesObj, mapKey) {
  const sec = filesObj?.[mapKey]?.['1k'];
  if (!sec) return null;
  return sec.jpg?.url || sec.png?.url || null;
}

async function main() {
  await fs.mkdir(PBR_DIR, { recursive: true });
  await fs.mkdir(HDRI_DIR, { recursive: true });

  console.log('Fetching Poly Haven CC0 HDRIs...');
  for (const [outName, assetId] of Object.entries(HDRI_SLOTS)) {
    const dest = path.join(HDRI_DIR, `${outName}.hdr`);
    if (await fileReady(dest)) {
      console.log(`  [CACHED] hdri/${outName}.hdr`);
      continue;
    }
    const data = await fetchJson(`https://api.polyhaven.com/files/${assetId}`);
    const url = data?.hdri?.['1k']?.hdr?.url;
    if (!url) throw new Error(`Missing 1k HDR URL for ${assetId}`);
    const status = await downloadFile(url, dest);
    console.log(`  [OK] hdri/${outName}.hdr <- ${assetId} (${status})`);
  }

  console.log('Fetching Poly Haven CC0 1K Photographic PBR textures...');
  for (const [slot, assetId] of Object.entries(TEXTURE_SLOTS)) {
    const slotDir = path.join(PBR_DIR, slot);
    const diffDest = path.join(slotDir, 'diff.jpg');
    const norDest = path.join(slotDir, 'nor_gl.jpg');
    const roughDest = path.join(slotDir, 'rough.jpg');

    if ((await fileReady(diffDest)) && (await fileReady(norDest)) && (await fileReady(roughDest))) {
      console.log(`  [CACHED] pbr/${slot} (${assetId})`);
      continue;
    }

    const data = await fetchJson(`https://api.polyhaven.com/files/${assetId}`);
    const diffUrl = pickUrl(data, 'Diffuse');
    const norUrl = pickUrl(data, 'nor_gl');
    const roughUrl = pickUrl(data, 'Rough') || pickUrl(data, 'arm');
    const aoUrl = pickUrl(data, 'AO');

    if (!diffUrl || !norUrl || !roughUrl) {
      throw new Error(`Missing map for ${assetId}: diff=${!!diffUrl} nor=${!!norUrl} rough=${!!roughUrl}`);
    }

    const res = [];
    res.push(await downloadFile(diffUrl, diffDest));
    res.push(await downloadFile(norUrl, norDest));
    res.push(await downloadFile(roughUrl, roughDest));
    if (aoUrl) res.push(await downloadFile(aoUrl, path.join(slotDir, 'ao.jpg')));

    console.log(`  [OK] pbr/${slot} <- ${assetId} (${res.join(', ')})`);
  }

  if (existsSync(BLENDER_BIN) && existsSync(PROCESS_SCRIPT)) {
    console.log('Downscaling PBR textures to 512px & applying offline Suzhou Daiwa/stone color grading...');
    const res = spawnSync(
      BLENDER_BIN,
      [
        '--background',
        '--python-exit-code', '1',
        '--python', PROCESS_SCRIPT,
        '--',
        '--pbr-dir', PBR_DIR,
        '--raw-cache', RAW_PBR_CACHE,
      ],
      { encoding: 'utf8', cwd: ROOT, maxBuffer: 64 * 1024 * 1024 }
    );
    if (res.status !== 0) {
      console.error(res.stdout?.slice(-1200));
      console.error(res.stderr?.slice(-1200));
      throw new Error(`Texture processing failed with exit code ${res.status}`);
    }
    const okLine = (res.stdout || '').split('\n').find((l) => l.includes('[TEXTURE PROCESS OK]'));
    console.log(okLine ? okLine.trim() : 'Texture downscale & color grading completed.');
  }

  console.log('All CC0 photographic assets verified cleanly.');
}

main().catch((err) => {
  console.error('Asset fetch failed:', err);
  process.exit(1);
});

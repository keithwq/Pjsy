// Recover missing editorial originals only. Never download into a runtime texture path.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = join(import.meta.dirname, '..');
const source = join(import.meta.dirname, 'assets', 'gift');
const files = JSON.parse(await readFile(join(source, 'sources.json'), 'utf8'));
const verifyOnly = process.argv.includes('--verify');
for (const { path, bytes, sha256, url } of files) {
  if (!/^(?:hdri\/[\w-]+\.hdr|pbr\/[\w-]+\/[\w-]+\.jpg)$/.test(path) ||
      !url.startsWith('https://dl.polyhaven.org/file/ph-assets/')) throw Error('Invalid source ' + path);
  const dst = join(source, path);
  let data;
  let missing = false;
  try {
    data = await readFile(dst);
  } catch (e) {
    if (e.code !== 'ENOENT' || verifyOnly) throw e;
    missing = true;
    const res = await fetch(url, { headers: { 'User-Agent': 'PjsyAssetRecovery/1.0' } });
    if (!res.ok) throw Error(url + ' HTTP ' + res.status);
    data = Buffer.from(await res.arrayBuffer());
  }
  if (bytes !== data.length || sha256 !== createHash('sha256').update(data).digest('hex')) {
    throw Error('Source mismatch, no overwrite: ' + path);
  }
  if (missing) {
    await mkdir(dirname(dst), { recursive: true });
    await writeFile(dst, data, { flag: 'wx' });
    console.log('[RESTORED]', path);
  }
}
console.log('[VERIFIED] ' + files.length + ' Poly Haven originals');
if (!verifyOnly) {
  const result = spawnSync(join(root, '.tools', 'blender', 'blender.exe'), [
    '--background', '--factory-startup', '--python-exit-code', '1', '--python',
    join(import.meta.dirname, 'process_textures.py'),
  ], { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

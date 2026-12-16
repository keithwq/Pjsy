// Optional online provenance check. The normal build uses only the local, editable GLBs.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const { origin, files } = JSON.parse(await readFile(new URL('animations.json', import.meta.url)));
const sha = data => createHash('sha256').update(data).digest('hex');
const io = new NodeIO().registerExtensions([EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await MeshoptDecoder.ready;
for (const [name, record] of Object.entries(files)) {
  const upstream = process.argv[2]
    ? await readFile(join(process.argv[2], name))
    : await fetch(origin + name).then(res => {
      if (!res.ok) throw Error(name + ' HTTP ' + res.status);
      return res.arrayBuffer();
    });
  const source = new Uint8Array(upstream);
  if (sha(source) !== record.sourceSha256) throw Error('Unexpected upstream file ' + name);
  const doc = await io.readBinary(source);
  doc.disposeExtension('EXT_meshopt_compression');
  const restored = await io.writeBinary(doc);
  const local = await readFile(new URL('animations/' + name, import.meta.url));
  if (local.length !== record.bytes || sha(local) !== record.sha256 || !local.equals(restored)) {
    throw Error('Local animation differs from the decoded original ' + name);
  }
  console.log('Verified ' + name);
}

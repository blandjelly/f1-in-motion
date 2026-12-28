// Makes the light car for the classic graphics mode from the full model:
//   src/assets/f1_car.glb (~400k triangles, 12 MB)  →  src/assets/f1_car_lite.glb
// Node names, pivots and arm morph targets stay the same, so both files drive the same code.
//   - each material is simplified to a maximum error in millimetres (MM below): tight on the paint, looser on
//     parts that are small, dark or far from the camera;
//   - decals are lifted off the paint, because they float only 0.7 mm above it in the full model;
//   - textures are resized to what a 1080p view needs and stored as WebP.
// Usage: node tools/car-lite.mjs [input.glb] [output.glb]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets');
const input = process.argv[2] || path.join(assets, 'f1_car.glb');
const output = process.argv[3] || path.join(assets, 'f1_car_lite.glb');

/* largest allowed deviation from the full model, in millimetres */
const MM = {
  default: 1.5,
  M_Paint_Navy: 0.9, M_Paint_Orange: 0.8, M_Paint_White: 0.8, M_Helmet: 0.6, M_Visor: 0.6,
  M_Carbon_Gloss: 1.4, M_Carbon_Satin: 1.8, M_Tyre: 1.4, M_Tyre_Band: 0.6, M_Decal: 0.5,
  M_Driver_Arms: 1.6, M_Pad: 2.5, M_Intake: 4, M_Titanium: 2.5, M_Rubber: 3, M_Caliper: 2.5, M_Suit: 2.5, M_Light_Red: 1
};
const DECAL_LIFT = 0.0012;                     /* metres, on top of the 0.7 mm in the full model */
const DROP_NORMAL_MAPS = /Flake|Rubber/;       /* too fine to see in the classic mode */
const TEX = [[/decal_atlas/, 2048], [/helmet_base/, 1024], [/AO/, 1024], [/display_ui/, 512], [/./, 256]];   /* longest side in pixels */

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
doc.setLogger(new Logger(Logger.Verbosity.WARN));
const root = doc.getRoot();
const count = () => root.listNodes().reduce((n, o) => n + (o.getMesh()?.listPrimitives() || []).reduce((s, p) => s + p.getIndices().getCount() / 3, 0), 0);
const before = count();

for (const m of root.listMaterials()) if (DROP_NORMAL_MAPS.test(m.getNormalTexture()?.getName() || '')) m.setNormalTexture(null);
await doc.transform(weld(), prune({ keepAttributes: false }));

for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const name = prim.getMaterial().getName(), mm = MM[name] ?? MM.default;
  const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), idx = prim.getIndices();
  const P = new Float32Array(pos.getArray()), N = new Float32Array(nor.getCount() * 3), v = [];
  for (let i = 0; i < nor.getCount(); i++) N.set(nor.getElement(i, v), i * 3);
  const [out] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx.getArray()), P, 3, N, 3, [0.004, 0.004, 0.004], null, 0, mm / 1000, ['ErrorAbsolute', 'LockBorder']);
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(pos.getCount() > 65535 ? out : new Uint16Array(out)).setBuffer(root.listBuffers()[0]));
  if (name === 'M_Decal') {
    for (let i = 0; i < P.length; i++) P[i] += N[i] * DECAL_LIFT;
    prim.setAttribute('POSITION', pos.clone().setArray(P));
  }
  compactPrimitive(prim);
}
await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepAttributes: false }));
let rest = '';
for (const [re, size] of TEX) {
  const pattern = new RegExp(`^(?!.*(${rest || '$^'})).*(${re.source})`);
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, resize: [size, size], pattern }));
  rest += (rest ? '|' : '') + re.source;
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeTexcoord: 14 }));
await io.write(output, doc);
const mb = f => (fs.statSync(f).size / 1e6).toFixed(1) + ' MB';
console.log(`${path.basename(input)} ${Math.round(before)} triangles, ${mb(input)}  →  ${path.basename(output)} ${Math.round(count())} triangles, ${mb(output)}`);

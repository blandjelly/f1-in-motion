// Puts the models of the pit lane and of the surroundings on the page. They are made in Blender outside this repository, in "track model/":
//   assets/<name>/<name>.glb, one file per model        →  src/assets/pit_lane.glb, one node per model
//   assets/<name>/lite/<name>.glb, its light version    →  src/assets/pit_lane_lite.glb, for the classic mode
//   the same for the models around the track, those named in SLOTS of src/js/scene/env-layout.js
//                                                       →  src/assets/environment.glb, environment_lite.glb
//   assets/wind_tunnel/wind_tunnel.glb, lite/…        →  src/assets/wind_tunnel.glb, wind_tunnel_lite.glb, a file of its own: only the wind tunnel needs it
//   export/pit_crew.glb, the mechanic with clips        →  src/assets/pit_crew.glb
//   export/pit_crew_lite.glb, the light mechanic        →  src/assets/pit_crew_lite.glb
//   export/flag_marshal.glb, flag_marshal_lite.glb      →  the same names in src/assets/, the marshal of the ending
// The wheel the mechanics carry comes from the light car (src/assets/f1_car_lite.glb): shapes only, see spareWheel()
// in car-model.js; the light files get it simplified once more.
// Equal materials and textures are stored once, geometry is compressed (meshopt), large textures become WebP, smaller in the light files.
// Usage: node tools/pit-pack.mjs [folder of the models = "../track model/assets"] [--env: only the surroundings] [--marshal: only the marshal] [--tunnel: only the wind tunnel]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, mergeDocuments, meshopt, prune, resample, textureCompress, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { SLOTS } from '../src/js/scene/env-layout.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'src', 'assets');
const models = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(root, '..', 'track model', 'assets')), crews = path.join(models, '..', 'export');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/* the palette's swatches must stay exact. size: the longest side in the light files; the signs keep theirs, they are read */
const webp = (quality, size) => async doc => {
  for (const t of doc.getRoot().listTextures()) t.setURI(t.getName() + '.png');   /* a pattern is tried on the name and on the address: with an empty address, one that excludes names would match everything */
  const go = (pattern, resize) => textureCompress({ encoder: sharp, targetFormat: 'webp', quality, pattern, resize });
  await doc.transform(...(size ? [go(/^(?!.*(palette|signs))/, [size, size]), go(/signs/)] : [go(/^(?!.*palette)/)]));
};
const WHEEL_MM = 2.5;   /* how far the light wheel may be from the one on the car, in millimetres */
async function save(doc, name) {
  await doc.transform(unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeTexcoord: 14, quantizeColor: 8 }));
  await io.write(path.join(out, name), doc);
  const tris = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  console.log(`${name.padEnd(14)} ${(fs.statSync(path.join(out, name)).size / 1e6).toFixed(2)} MB  ${tris} triangles  ${doc.getRoot().listMaterials().length} materials`);
}

/* the front left wheel without the brake: outer side +x, centre at the origin. The page gives it the car's own materials by name */
async function addWheel(doc, scene, lite) {
  const car = await io.read(path.join(out, 'f1_car_lite.glb')), spin = car.getRoot().listNodes().find(n => n.getName() === 'Wheel_FL_Spin');
  const at = spin.getWorldTranslation(), wheel = doc.createNode('car_wheel'), buffer = doc.getRoot().listBuffers()[0]; scene.addChild(wheel);
  spin.traverse(n => {
    if (!n.getMesh()) return;
    const m = n.getWorldMatrix(); for (let i = 0; i < 3; i++) m[12 + i] -= at[i];
    for (const p of n.getMesh().listPrimitives()) {
      const name = p.getMaterial().getName(); if (!/^M_(Tyre|Tyre_Band|Rim|Rim_Lip|Decal)$/.test(name)) continue;
      const copy = a => doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(buffer);
      const q = doc.createPrimitive().setIndices(copy(p.getIndices())).setMaterial(doc.createMaterial(name).setBaseColorFactor([0.02, 0.02, 0.02, 1]));
      for (const s of p.listSemantics()) q.setAttribute(s, copy(p.getAttribute(s)));
      if (lite) {
        const idx = q.getIndices(), pos = q.getAttribute('POSITION'), nor = q.getAttribute('NORMAL'), P = new Float32Array(pos.getCount() * 3), N = P.slice(), v = [];
        for (let i = 0; i < pos.getCount(); i++) { P.set(pos.getElement(i, v), i * 3); N.set(nor.getElement(i, v), i * 3); }
        const [ix] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx.getArray()), P, 3, N, 3, [0.004, 0.004, 0.004], null, 0, WHEEL_MM / 1000 / Math.hypot(m[0], m[1], m[2]), ['ErrorAbsolute']);
        idx.setArray(ix); compactPrimitive(q);
      }
      wheel.addChild(doc.createNode(name).setMatrix(m).setMesh(doc.createMesh(name).addPrimitive(q)));
    }
  });
}

const envOnly = process.argv.includes('--env'), marshalOnly = process.argv.includes('--marshal'), tunnelOnly = process.argv.includes('--tunnel'), TUNNEL = 'wind_tunnel', around = name => name in SLOTS;
for (const [sub, target, env] of [['', 'pit_lane.glb'], ['lite', 'pit_lane_lite.glb'], ['', 'environment.glb', true], ['lite', 'environment_lite.glb', true]]) {
  if (marshalOnly || tunnelOnly || (envOnly && !env)) continue;
  const doc = new Document(), scene = doc.createScene(env ? 'Environment' : 'PitLane'); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const name of fs.readdirSync(models).sort()) {
    if (around(name) !== !!env || name === TUNNEL) continue;
    const file = [sub, ''].map(d => path.join(models, name, d, name + '.glb')).find(f => fs.existsSync(f));
    if (!file) continue;
    if (sub && !file.includes(path.sep + sub + path.sep)) console.warn(`${name}: no light version, ${target} gets the full one`);
    mergeDocuments(doc, await io.read(file));
  }
  for (const s of doc.getRoot().listScenes()) if (s !== scene) { for (const n of s.listChildren()) scene.addChild(n); s.dispose(); }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(dedup({ keepUniqueNames: false }), prune({ keepAttributes: false, keepLeaves: true, keepSolidTextures: true }), webp(82, sub && 512));
  if (!env) await addWheel(doc, scene, !!sub);
  await save(doc, target);
}
for (const [sub, target] of [['', 'wind_tunnel.glb'], ['lite', 'wind_tunnel_lite.glb']]) {
  const file = path.join(models, TUNNEL, sub, TUNNEL + '.glb'); if (envOnly || marshalOnly) continue;
  if (!fs.existsSync(file)) { console.warn(`${target}: not found, left as it is`); continue; }
  const doc = await io.read(file); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  await doc.transform(dedup({ keepUniqueNames: false }), prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true }), webp(84, sub && 512));
  await save(doc, target);
}
const FIGURES = ['pit_crew.glb', 'pit_crew_lite.glb', 'flag_marshal.glb', 'flag_marshal_lite.glb'];
for (const target of envOnly || tunnelOnly ? [] : FIGURES.filter(f => !marshalOnly || /marshal/.test(f))) {
  let file = path.join(crews, target);
  if (!fs.existsSync(file) && /marshal/.test(target)) { console.warn(`${target}: not found, left as it is`); continue; }
  if (!fs.existsSync(file)) { file = path.join(crews, 'pit_crew.glb'); console.warn(`${target}: not found, the full one is used`); }
  const doc = await io.read(file); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  /* bones only turn: of the moves and scales in the file, just the moves of the hips and of the thing in the hands mean anything */
  for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const p = c.getTargetPath(), bone = c.getTargetNode()?.getName() || '';
    if (p === 'scale' || (p === 'translation' && !/(Hips|Prop)$/.test(bone))) { c.getSampler().dispose(); c.dispose(); }
  }
  await doc.transform(resample(), dedup(), prune({ keepAttributes: false, keepLeaves: true }), webp(85, target === 'flag_marshal_lite.glb' && 1024));
  await save(doc, target);
}

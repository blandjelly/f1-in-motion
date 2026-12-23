// Puts the pit lane models on the page. They are made in Blender outside this repository, in "track model/":
//   assets/<name>/<name>.glb, one file per model   →  src/assets/pit_lane.glb, one node per model
//   export/pit_crew.glb, the mechanic with clips   →  src/assets/pit_crew.glb
// The wheel the mechanics carry comes from the light car (src/assets/f1_car_lite.glb): shapes only, see spareWheel() in car-model.js.
// Equal materials and textures are stored once, geometry is compressed (meshopt), large textures become WebP.
// Usage: node tools/pit-pack.mjs [folder of the models = "../track model/assets"]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, resample, textureCompress, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'src', 'assets');
const models = path.resolve(process.argv[2] || path.join(root, '..', 'track model', 'assets')), crew = path.join(models, '..', 'export', 'pit_crew.glb');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const webp = quality => textureCompress({ encoder: sharp, targetFormat: 'webp', quality, pattern: /^(?!.*palette)/ });   /* the palette's swatches must stay exact */
async function save(doc, name) {
  await doc.transform(unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeTexcoord: 14, quantizeColor: 8 }));
  await io.write(path.join(out, name), doc);
  const tris = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  console.log(`${name.padEnd(14)} ${(fs.statSync(path.join(out, name)).size / 1e6).toFixed(2)} MB  ${tris} triangles  ${doc.getRoot().listMaterials().length} materials`);
}

/* the front left wheel without the brake: outer side +x, centre at the origin. The page gives it the car's own materials by name */
async function addWheel(doc, scene) {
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
      wheel.addChild(doc.createNode(name).setMatrix(m).setMesh(doc.createMesh(name).addPrimitive(q)));
    }
  });
}

{
  const doc = new Document(), scene = doc.createScene('PitLane'); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const name of fs.readdirSync(models).sort()) {
    const file = path.join(models, name, name + '.glb');
    if (fs.existsSync(file)) mergeDocuments(doc, await io.read(file));
  }
  for (const s of doc.getRoot().listScenes()) if (s !== scene) { for (const n of s.listChildren()) scene.addChild(n); s.dispose(); }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(dedup({ keepUniqueNames: false }), prune({ keepAttributes: false, keepLeaves: true, keepSolidTextures: true }), webp(82));
  await addWheel(doc, scene);
  await save(doc, 'pit_lane.glb');
}
if (fs.existsSync(crew)) {
  const doc = await io.read(crew); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  /* bones only turn: of the moves and scales in the file, just the moves of the hips and of the thing in the hands mean anything */
  for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const p = c.getTargetPath(), bone = c.getTargetNode()?.getName() || '';
    if (p === 'scale' || (p === 'translation' && !/(Hips|Prop)$/.test(bone))) { c.getSampler().dispose(); c.dispose(); }
  }
  await doc.transform(resample(), dedup(), prune({ keepAttributes: false, keepLeaves: true }), webp(85));
  await save(doc, 'pit_crew.glb');
}

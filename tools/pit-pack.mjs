// Puts the pit lane models on the page. They are made in Blender outside this repository, in "track model/":
//   assets/<name>/<name>.glb, one file per model   →  src/assets/pit_lane.glb, one node per model
//   export/pit_crew.glb, the mechanic with clips   →  src/assets/pit_crew.glb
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

{
  const doc = new Document(), scene = doc.createScene('PitLane'); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const name of fs.readdirSync(models).sort()) {
    const file = path.join(models, name, name + '.glb');
    if (fs.existsSync(file)) mergeDocuments(doc, await io.read(file));
  }
  for (const s of doc.getRoot().listScenes()) if (s !== scene) { for (const n of s.listChildren()) scene.addChild(n); s.dispose(); }
  doc.getRoot().setDefaultScene(scene);
  await doc.transform(dedup({ keepUniqueNames: false }), prune({ keepAttributes: false, keepLeaves: true, keepSolidTextures: true }), webp(82));
  await save(doc, 'pit_lane.glb');
}
if (fs.existsSync(crew)) {
  const doc = await io.read(crew); doc.setLogger(new Logger(Logger.Verbosity.WARN));
  /* bones only turn: of the moves and scales in the file, just the hips' move means anything */
  for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const p = c.getTargetPath(), bone = c.getTargetNode()?.getName() || '';
    if (p === 'scale' || (p === 'translation' && !/Hips$/.test(bone))) { c.getSampler().dispose(); c.dispose(); }
  }
  await doc.transform(resample(), dedup(), prune({ keepAttributes: false, keepLeaves: true }), webp(85));
  await save(doc, 'pit_crew.glb');
}

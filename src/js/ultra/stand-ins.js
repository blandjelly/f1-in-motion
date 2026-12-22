/* ---------- stand-ins for the cars and the pit crew ----------
   A car has about a hundred meshes. Drawing them once for the picture is fine, but the shadow maps and the pre-pass (see
   post.js) need them again in every frame and use only their shape, motion and shine. For those passes all the meshes that
   move together are joined into one stand-in. The real meshes and the stand-ins are on different layers, so each camera sees one
   of the two. In the x-ray view the stand-in also gives the temporal effects something solid where the car is see-through. */
import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';

/* everything else is on layer 0. The main camera sees 0 and REAL, the shadow cameras and the pre-pass 0 and STAND_IN */
export const REAL = 1, STAND_IN = 2;
const made = new Map();   /* the two cars share their geometry, so they share the stand-ins' too */
let material = null;
/* the carbon's metalness and roughness are in a texture; these are its averages */
const CARBON = { M_Carbon_Gloss: [0, 0.39], M_Carbon_Satin: [0, 0.62] };

/* movers: names of the nodes that move on their own; everything else follows `root`. key: objects with the same key are alike */
export function addStandIns(root, movers = [], key = null) {
  if (!material) {
    material = new THREE.MeshStandardNodeMaterial({ shadowSide: THREE.DoubleSide });
    material.metalnessNode = attribute('surface', 'vec2').x; material.roughnessNode = attribute('surface', 'vec2').y;
  }
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse(o => {
    if (!o.isMesh || !o.castShadow || o.material.transparent || o.isInstancedMesh || o.morphTargetInfluences) return;
    let mover = o; while (mover !== root && !movers.includes(mover.name)) mover = mover.parent;
    if (!groups.has(mover)) groups.set(mover, []);
    groups.get(mover).push(o);
  });
  for (const [mover, meshes] of groups) {
    const id = key && key + mover.name;
    let g = made.get(id);
    if (!g) { g = merge(meshes, mover); if (id) made.set(id, g); }
    const s = new THREE.Mesh(g, material);
    s.name = 'StandIn'; s.castShadow = true; s.layers.set(STAND_IN);
    mover.add(s);
  }
  /* skins just above a surface (decals) cast no shadow and have no stand-in; they are part of the real car */
  root.traverse(o => { if (o.isMesh && o.name !== 'StandIn' && !o.morphTargetInfluences) o.layers.set(REAL); });
}

function merge(meshes, mover) {
  const inv = mover.matrixWorld.clone().invert(), m = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  const size = meshes.reduce((n, o) => [n[0] + o.geometry.attributes.position.count, n[1] + (o.geometry.index || o.geometry.attributes.position).count], [0, 0]);
  const pos = new Float32Array(size[0] * 3), nor = new Float32Array(size[0] * 3), sur = new Float32Array(size[0] * 2), idx = new Uint32Array(size[1]);
  let p = 0, k = 0;
  for (const o of meshes) {
    const { position, normal } = o.geometry.attributes, ix = o.geometry.index, first = p;
    const [metal, rough] = CARBON[o.material.name] || [o.material.metalness || 0, o.material.roughness ?? 1];
    m.multiplyMatrices(inv, o.matrixWorld); n3.getNormalMatrix(m);
    for (let i = 0; i < position.count; i++, p++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m).toArray(pos, p * 3);
      v.fromBufferAttribute(normal, i).applyMatrix3(n3).normalize().toArray(nor, p * 3);
      sur[p * 2] = metal; sur[p * 2 + 1] = rough;
    }
    for (let i = 0, n = ix ? ix.count : position.count; i < n; i++) idx[k++] = first + (ix ? ix.getX(i) : i);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, s] of [['position', pos, 3], ['normal', nor, 3], ['surface', sur, 2]]) g.setAttribute(name, new THREE.BufferAttribute(a, s));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

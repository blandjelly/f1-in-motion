import * as THREE from 'three';

/* ---------- fewer draw calls ----------
   Every mesh costs processor time in every pass, however small it is. mergeByMaterial(root) joins the meshes under `root`
   that share a material; they can then move only together. Meshes with morph targets, instances, or something attached to
   them stay as they are. */
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const groups = new Map(), inv = root.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.children.length || o.geometry.morphAttributes.position) return;
    const g = o.geometry, key = [o.material.id, o.castShadow, o.receiveShadow, Object.keys(g.attributes).sort().map(n => n + g.attributes[n].itemSize), !!g.index].join();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const first = list[0];
    const parts = list.map(o => plain(o.geometry).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
    const all = new THREE.Mesh(join(parts), first.material);
    all.name = first.name; all.castShadow = first.castShadow; all.receiveShadow = first.receiveShadow;
    for (const o of list) o.removeFromParent();
    root.add(all);
  }
}

/* a copy with ordinary float attributes; files pack them as small integers, which a transform would round */
function plain(from) {
  const g = new THREE.BufferGeometry(), get = ['getX', 'getY', 'getZ', 'getW'];
  for (const name in from.attributes) {
    const a = from.attributes[name], k = a.itemSize, out = new Float32Array(a.count * k);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < k; j++) out[i * k + j] = a[get[j]](i);
    g.setAttribute(name, new THREE.BufferAttribute(out, k));
  }
  if (from.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: from.index.count }, (_, i) => from.index.getX(i)), 1));
  return g;
}
export function join(parts) {
  const g = new THREE.BufferGeometry(), count = parts.map(p => p.attributes.position.count);
  for (const name in parts[0].attributes) {
    const k = parts[0].attributes[name].itemSize, out = new Float32Array(count.reduce((a, b) => a + b) * k);
    let at = 0; for (const p of parts) { out.set(p.attributes[name].array, at); at += p.attributes[name].array.length; }
    g.setAttribute(name, new THREE.BufferAttribute(out, k));
  }
  if (parts[0].index) {
    const idx = []; let base = 0;
    parts.forEach((p, i) => { for (const v of p.index.array) idx.push(v + base); base += count[i]; });
    g.setIndex(idx);
  }
  return g;
}

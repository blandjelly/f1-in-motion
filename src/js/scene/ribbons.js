import * as THREE from 'three';
import { wearAt } from './wear.js';

/* ---------- circuit geometry: ribbons swept along the centre line ----------
   strip(a, b, ya, yb, i0, i1, vLen): a ribbon from lateral offset a to b (metres from the centre line,
   or functions of the point index) at heights ya..yb, over centre-line points i0..i1, with the texture
   repeating every vLen metres. The attribute `wear` is the place in the picture of tyre marks, see wearAt() in wear.js. add(geometry, material, receiveShadow) puts a mesh into the scene. */
export function makeRibbons(scene, TR) {
  const { C, N, nrm } = TR;
  function strip(a, b, ya, yb, i0, i1, vLen) {
    const cnt = i1 - i0 + 1, pos = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), wear = new Float32Array(cnt * 6), idx = [];
    for (let k = 0; k < cnt; k++) {
      const i = ((i0 + k) % N + N) % N, c = C[i], n = nrm[i];
      const oa = typeof a === 'function' ? a(i) : a, ob = typeof b === 'function' ? b(i) : b;
      pos.set([c[0] + n[0] * oa, ya, -(c[1] + n[1] * oa), c[0] + n[0] * ob, yb, -(c[1] + n[1] * ob)], k * 6);
      const v = k * TR.stepC / vLen;
      uv.set([0, v, 1, v], k * 4); wear.set([...wearAt(TR, i0 + k, oa), ...wearAt(TR, i0 + k, ob)], k * 6);
      if (k) { const p = (k - 1) * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('wear', new THREE.BufferAttribute(wear, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const add = (g, m, recv) => { const o = new THREE.Mesh(g, m); o.receiveShadow = !!recv; scene.add(o); return o; };
  return { strip, add };
}

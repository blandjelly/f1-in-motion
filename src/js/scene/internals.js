import * as THREE from 'three';
import { V3 } from './util.js';

/* ---------- x-ray view (Power chapter): glowing power-unit blocks and the energy flow to the rear wheels ----------
   Coordinates are the car's: nose +x, up +y, left -z. dx shifts everything along the car to suit its rear axle.
   set(x, dt, mode): x is the strength of the view (0..1), mode the state of the energy store. */
export function makeInternals(body, dx = 0) {
  const internals = new THREE.Group(); internals.visible = false; internals.position.x = dx; body.add(internals);
  const glow = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const edge = c => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0, toneMapped: false });
  const parts = [];
  const part = (geo, c, pos, rot) => { const fm = glow(c), em = edge(c); const m = new THREE.Mesh(geo, fm), l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), em); for (const o of [m, l]) { o.position.set(...pos); if (rot) o.rotation.set(...rot); internals.add(o); } parts.push({ fm, em }); return { fm, em }; };
  part(new THREE.BoxGeometry(0.6, 0.4, 0.5), new THREE.Color(1.4, 1.05, 0.2), [-0.42, 0.37, 0]);
  const batt = part(new THREE.BoxGeometry(0.6, 0.07, 0.44), new THREE.Color(0.3, 0.7, 1.6), [-0.42, 0.12, 0]);
  part(new THREE.BoxGeometry(0.5, 0.26, 0.34), new THREE.Color(1.6, 0.25, 0.15), [-1.03, 0.3, 0]);
  for (const sg of [1, -1]) part(new THREE.BoxGeometry(0.48, 0.1, 0.17), new THREE.Color(1.6, 0.3, 0.2), [-1.03, 0.48, sg * 0.12], [sg * 0.6, 0, 0]);
  part(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 16), new THREE.Color(1.5, 0.8, 0.3), [-0.72, 0.53, 0], [0, 0, Math.PI / 2]);
  const mguk = part(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 16), new THREE.Color(0.3, 0.7, 1.6), [-0.9, 0.17, 0.2], [Math.PI / 2, 0, 0]);
  part(new THREE.BoxGeometry(0.5, 0.18, 0.18), new THREE.Color(0.7, 0.75, 0.9), [-1.56, 0.3, 0]);
  const flowC = [1, -1].map(sg => new THREE.CatmullRomCurve3([new V3(-0.42, 0.12, 0), new V3(-0.75, 0.15, 0.12), new V3(-0.9, 0.17, 0.2), new V3(-1.3, 0.25, 0.1), new V3(-1.62, 0.32, 0), new V3(-1.65, 0.36, 0.3 * sg), new V3(-1.65, 0.36, 0.58 * sg)]));
  const fN = 40, fPos = new Float32Array(fN * 2 * 3), fG = new THREE.BufferGeometry(); fG.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fM = new THREE.PointsMaterial({ size: 0.05, color: new THREE.Color(0.3, 0.8, 2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flow = new THREE.Points(fG, fM); flow.frustumCulled = false; internals.add(flow);
  const pt = new V3();
  let fu = 0;
  function set(x, dt, mode) {
    internals.visible = x > 0.01;
    if (!internals.visible) return;
    parts.forEach(p => { p.fm.opacity = x * 0.3; p.em.opacity = x; });
    const ec = mode === 'Harvest' ? [0.3, 1.7, 0.6] : [0.3, 0.75, 1.8];
    for (const m of [batt.fm, batt.em, mguk.fm, mguk.em, fM]) m.color.setRGB(...ec);
    fM.opacity = mode === 'Hold' ? 0 : x;
    fu += dt * (mode === 'Harvest' ? -0.9 : 0.9);
    for (let s = 0; s < 2; s++) for (let k = 0; k < fN; k++) { const u = ((k / fN + fu) % 1 + 1) % 1; flowC[s].getPointAt(u, pt); fPos.set([pt.x, pt.y, pt.z], (s * fN + k) * 3); }
    fG.attributes.position.needsUpdate = true;
  }
  return { set };
}

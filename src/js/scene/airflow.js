import * as THREE from 'three';
import { V3, lerp, sstep } from './util.js';

/* ---------- the lines of air in the wind tunnel ----------
   assets/airflow.json, worked out in `../track model/airflow/`: { lines: [{ group, p: [x, y, z, ...], v: [speed against the wind, ...] }] } in car axes.
   buildAirflow(kit, file) is a promise of { mesh, set(time, alpha, colours, inlets) }, see streams() in kit.js, or of null when the file does not load. */
const KEEP = { body: 11, wing: 8, wheel: 4, floor: 5, vortex: 3 };   /* lines of each kind on one side of the car; those into the car and out of it (inlet, exit) are all drawn */
function thin(lines) {
  const out = [], mean = l => { let y = 0, z = 0, n = 0; for (let i = 0; i < l.p.length; i += 3) if (l.p[i] < 3 && l.p[i] > -3) { y += l.p[i + 1]; z += l.p[i + 2]; n++; } return [l.p[1], l.p[2], y / n, z / n]; };
  for (const group in KEEP) {
    const all = lines.filter(l => l.group === group && l.p[2] > 0).map(l => ({ l, at: mean(l) })), kept = all.splice(0, 1);
    while (kept.length < KEEP[group] && all.length) { let best = 0, most = -1; all.forEach((c, k) => { const d = Math.min(...kept.map(o => Math.hypot(...o.at.map((x, i) => x - c.at[i])))); if (d > most) { most = d; best = k; } }); kept.push(...all.splice(best, 1)); }
    for (const { l } of kept) out.push(l, { v: l.v, p: l.p.map((x, i) => (i % 3 === 2 ? -x : x)) });
  }
  return [...out, ...lines.filter(l => l.to)];
}

export async function buildAirflow(kit, file) {
  let data; try { const r = await fetch(file); if (!r.ok) throw new Error(r.status); data = await r.json(); } catch (e) { console.warn('Airflow not loaded:', e.message); return null; }
  const pos = [], along = [], side = [], run = [], tone = [], wide = [], idx = [], way = new V3();
  /* all 140 lines hide the car, so only some of each kind are drawn, the ones that lie furthest apart in front of it; always both sides */
  for (const { p, v, group } of thin(data.lines)) {
    const n = p.length / 3; if (n < 4) continue;
    const pts = Array.from({ length: n }, (_, i) => new V3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])), curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), m = Math.min(260, n * 3);
    let time = -pts[0].x + Math.abs(pts[0].z) * 0.3, old = null;
    for (let k = 0; k < m; k++) {
      const f = k / (m - 1) * (n - 1), i = Math.min(n - 2, Math.floor(f)), speed = lerp(v[i], v[i + 1], f - i), q = curve.getPoint(f / (n - 1)); if (old) time += old.distanceTo(q) / Math.max(0.25, speed); old = q;
      curve.getTangent(f / (n - 1), way); const end = Math.min(1, k / (group === 'exit' ? 14 : 8), (m - 1 - k) / (group === 'inlet' ? 9 : 26));   /* air that goes in is gone only inside the car */
      for (const s of [-1, 1]) { pos.push(q.x, q.y, q.z); along.push(way.x, way.y, way.z); side.push(s); run.push(time); tone.push(speed, end, group === 'inlet' || group === 'exit' ? 1 : 0); wide.push(0.0045 + 0.009 * sstep(-2, -7, q.x)); }
      const a = side.length - 2; if (k < m - 1) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [name, a, size] of [['position', pos, 3], ['along', along, 3], ['side', side, 1], ['run', run, 1], ['tone', tone, 3], ['wide', wide, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
  const look = kit.streams(), mesh = new THREE.Mesh(g, look.material); mesh.frustumCulled = false;
  return { mesh, set: look.set };
}

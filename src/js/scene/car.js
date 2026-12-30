import * as THREE from 'three';
import { V3, clamp, lerp, sstep } from './util.js';
import { makeInternals } from './internals.js';

/* how brightly a brake disc of T °C glows, 0..1. show: 1 in Braking, where the glow is the subject and stronger than in life; elsewhere only a disc
   that has just braked hard is a dull red. The model's discs peak at about 590 °C */
export const discGlow = (T, show) => lerp(0.14 * sstep(460, 640, T), sstep(380, 640, T), show);

/* ---------- the car built in code from lofted sections ----------
   The fallback when the GLB model cannot load (for example when the page is opened from file://).
   Both cars (this one and makeModelCar in car-model.js) have the same interface, in car axes: nose +x, up +y, left -z:
     root, body                  root sits on the ground between the axles; body pitches and rolls
     update(dt, v, steer, pitch, roll, flapOpen, glow, lock)   flapOpen: false, true, or 'front' on a wet road; glow: of the four brake discs, see discGlow(); lock: share of its speed each wheel has lost, see smoke.js
     setCompound(name), setRain(on)                      tyre colours, rear light
     slideWheels(out, shown)     wheels moved outwards by out metres; shown: false while the crew have them in their hands
     spareWheel()                a look for loose wheels: { material(name), setCompound(name) }, or null
     setXray(x, dt, mode)        x-ray view of the power unit (only with opt.xray: the shader kit, see kit.js)
     onboard {p, t}              cockpit camera position and target, in body space
     wheelPos [[x, z] x 4], ends [front, rear]           for placing the pit crew
     air {top, tip}              height of the airflow over the roll hoop, rear wing tip [x, y, z]          */
const COL = { red: new THREE.Color('#d8211a'), white: new THREE.Color('#f1efe9'), carb: new THREE.Color('#151619'), blk: new THREE.Color('#040405') };
function loft(st, liv, o = {}) {
  const ring = o.ring || 32, sub = o.sub || 5, e = 2 / (o.p || 2.6), n = st.length;
  const g = (i, c) => st[clamp(i, 0, n - 1)][c] || 0;
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  const rows = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub, r = []; for (let c = 0; c < 5; c++) r.push(cr(g(i - 1, c), g(i, c), g(i + 1, c), g(i + 2, c), t)); rows.push(r); }
  rows.push([0, 1, 2, 3, 4].map(c => g(n - 1, c)));
  const pos = [], col = [], idx = [];
  const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  for (const r of rows) {
    const x = r[0], hw = Math.max(r[1], 0.004), yb = r[2], yt = Math.max(r[3], r[2] + 0.01), cz = r[4], yc = (yb + yt) / 2, hh = (yt - yb) / 2;
    for (let j = 0; j <= ring; j++) {
      const a = -Math.PI / 2 + j / ring * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const z = cz + hw * Math.sign(c) * Math.abs(c) ** e, y = yc + hh * Math.sign(s) * Math.abs(s) ** e;
      push(x, y, z, liv(x, y, z, (y - yb) / (yt - yb)));
    }
  }
  const R1 = ring + 1;
  for (let r = 0; r < rows.length - 1; r++) for (let j = 0; j < ring; j++) { const a = r * R1 + j, b = a + R1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const cap = (r, c, flip) => {
    const row = rows[r], center = push(row[0], (row[2] + Math.max(row[3], row[2] + 0.01)) / 2, row[4], c), base = pos.length / 3;
    for (let j = 0; j <= ring; j++) { const k = (r * R1 + j) * 3; push(pos[k], pos[k + 1], pos[k + 2], c); }
    for (let j = 0; j < ring; j++) { if (flip) idx.push(center, base + j + 1, base + j); else idx.push(center, base + j, base + j + 1); }
  };
  cap(0, o.front || COL.carb, false);
  cap(rows.length - 1, o.rear || COL.carb, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
function foil(chord, thick, camber, span, pivotTE) {
  const sh = new THREE.Shape(), up = [], lo = [], n = 14;
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos(i / n * Math.PI)) / 2;
    const yt = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4), yc = camber * 4 * x * (1 - x);
    up.push([-x * chord, (yc + yt) * chord]); lo.push([-x * chord, (yc - yt) * chord]);
  }
  sh.moveTo(up[0][0], up[0][1]);
  up.slice(1).forEach(p => sh.lineTo(p[0], p[1]));
  lo.reverse().forEach(p => sh.lineTo(p[0], p[1]));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, curveSegments: 1 });
  geo.translate(pivotTE ? chord : 0, 0, -span / 2);
  return geo;
}
function plate(pts, depth) { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => sh.lineTo(p[0], p[1])); const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2); return g; }
function rod(a, b, r, mat) { const d = new V3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); return m; }
const COMPOUND = { Soft: 0xe8312a, Medium: 0xf6c21a, Hard: 0xf2f2f2, Intermediate: 0x2fb34a };

function makeCar(T, opt = {}) {
  const { weaveT, numT } = T;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.07, side: THREE.DoubleSide });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x1a1c20, map: weaveT, roughness: 0.42, metalness: 0.45, side: THREE.DoubleSide });
  const redM = new THREE.MeshPhysicalMaterial({ color: COL.red, metalness: 0.3, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
  const whiteM = new THREE.MeshPhysicalMaterial({ color: COL.white, roughness: 0.3, clearcoat: 1 });
  const blackM = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141415, roughness: 0.88 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0x2b2e35, metalness: 0.9, roughness: 0.32 });
  const bandM = new THREE.MeshBasicMaterial({ color: COMPOUND.Medium });
  const xmats = [paint, carbon, redM, whiteM, blackM];
  const shadowed = [];
  const addB = (geo, mat, parent = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); shadowed.push(m); return m; };
  const livChassis = (x, y, z, yn) => (yn < 0.2 ? COL.carb : (x > 0.8 && Math.abs(z) < 0.05 && yn > 0.7) ? COL.white : (x < -0.95 && x > -1.22 && yn > 0.35) ? COL.white : COL.red);
  const chassisG = loft([
    [2.72, 0.05, 0.21, 0.29, 0], [2.35, 0.12, 0.18, 0.4, 0], [1.85, 0.19, 0.16, 0.52, 0], [1.25, 0.26, 0.12, 0.61, 0], [0.62, 0.33, 0.1, 0.645, 0],
    [0.05, 0.36, 0.1, 0.62, 0], [-0.45, 0.32, 0.1, 0.78, 0], [-1.0, 0.25, 0.12, 0.76, 0], [-1.6, 0.16, 0.15, 0.58, 0], [-2.1, 0.09, 0.2, 0.44, 0]
  ], livChassis, { ring: 36, sub: 6 });
  addB(chassisG, paint);
  const pod = sg => loft([
    [0.62, 0.17, 0.15, 0.5, 0.53], [0.45, 0.23, 0.11, 0.55, 0.56], [0.05, 0.25, 0.1, 0.53, 0.56], [-0.45, 0.21, 0.1, 0.46, 0.52], [-0.95, 0.15, 0.11, 0.36, 0.44], [-1.45, 0.08, 0.13, 0.26, 0.36], [-1.75, 0.03, 0.15, 0.2, 0.3]
  ].map(r => [r[0], r[1], r[2], r[3], r[4] * sg]), (x, y, z, yn) => (yn < 0.3 ? COL.carb : (yn > 0.48 && yn < 0.6 && x < 0.35 && x > -1.1) ? COL.white : COL.red), { ring: 28, sub: 5, front: COL.blk });
  const podGs = [pod(1), pod(-1)];
  podGs.forEach(gq => addB(gq, paint));
  const airboxG = loft([[-0.1, 0.1, 0.6, 0.95, 0], [-0.25, 0.13, 0.6, 1.0, 0], [-0.55, 0.12, 0.6, 0.97, 0], [-0.95, 0.07, 0.6, 0.84, 0], [-1.25, 0.03, 0.6, 0.74, 0]],
    (x, y, z, yn) => (yn > 0.82 && x > -0.6 ? COL.white : COL.red), { ring: 24, sub: 5, p: 2.2, front: COL.blk });
  addB(airboxG, paint);
  const fin = addB(plate([[-0.85, 0.86], [-1.95, 0.66], [-1.98, 0.5], [-0.95, 0.62]], 0.012), redM);
  for (const sg of [1, -1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshBasicMaterial({ map: numT, transparent: true, depthWrite: false })); d.position.set(-1.38, 0.68, sg * 0.008); d.rotation.y = sg > 0 ? 0 : Math.PI; body.add(d); }
  const floorS = new THREE.Shape(), fp = [[1.35, 0.3], [1.0, 0.78], [0.6, 0.88], [-1.1, 0.88], [-1.5, 0.74], [-1.75, 0.56], [-2.08, 0.52]];
  floorS.moveTo(fp[0][0], fp[0][1]);
  fp.slice(1).forEach(p => floorS.lineTo(p[0], p[1]));
  fp.slice().reverse().forEach(p => floorS.lineTo(p[0], -p[1]));
  const floorG = new THREE.ExtrudeGeometry(floorS, { depth: 0.03, bevelEnabled: false }); floorG.rotateX(Math.PI / 2); floorG.translate(0, 0.075, 0);
  addB(floorG, carbon);
  const diff = addB(new THREE.BoxGeometry(0.65, 0.012, 1.0), carbon); diff.position.set(-1.92, 0.16, 0); diff.rotation.z = -0.4;
  /* front wing with flaps that move in Straight Mode */
  addB(foil(0.34, 0.07, -0.05, 1.78), carbon).position.set(3.0, 0.085, 0);
  const fFlaps = [];
  [[0.24, 2.77, 0.13, -0.38, carbon], [0.19, 2.6, 0.21, -0.62, redM]].forEach(([c, x, y, a, m]) => { const piv = new THREE.Group(); piv.position.set(x, y, 0); piv.rotation.z = a; body.add(piv); addB(foil(c, 0.08, -0.06, 1.7), m, piv); fFlaps.push({ piv, a }); });
  for (const sg of [1, -1]) addB(plate([[3.04, 0.03], [3.06, 0.13], [2.86, 0.36], [2.36, 0.38], [2.32, 0.05]], 0.012), redM).position.z = sg * 0.9;
  for (const sg of [1, -1]) { const py = addB(new THREE.BoxGeometry(0.3, 0.14, 0.015), carbon); py.position.set(2.72, 0.18, sg * 0.1); }
  /* rear wing */
  const rMain = new THREE.Group(); rMain.position.set(-2.33, 0.84, 0); rMain.rotation.z = -0.17; body.add(rMain); addB(foil(0.3, 0.09, -0.07, 1.6, true), carbon, rMain);
  const rFlap = new THREE.Group(); rFlap.position.set(-2.56, 1.0, 0); rFlap.rotation.z = -0.72; body.add(rFlap); addB(foil(0.22, 0.08, -0.07, 1.56, true), redM, rFlap);
  for (const sg of [1, -1]) addB(plate([[-2.0, 0.4], [-2.08, 1.08], [-2.67, 1.11], [-2.71, 0.62], [-2.46, 0.4]], 0.014), redM).position.z = sg * 0.81;
  const pyl = addB(new THREE.BoxGeometry(0.42, 0.05, 0.02), carbon); pyl.position.set(-2.18, 0.62, 0); pyl.rotation.z = 0.95;
  const beamW = new THREE.Group(); beamW.position.set(-2.12, 0.42, 0); beamW.rotation.z = -0.2; body.add(beamW); addB(foil(0.18, 0.08, -0.05, 1.0), carbon, beamW);
  const crash = addB(new THREE.BoxGeometry(0.45, 0.07, 0.09), carbon); crash.position.set(-2.16, 0.31, 0);
  const rainOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.35, 0.2), toneMapped: false }), rainOff = new THREE.MeshBasicMaterial({ color: 0x300404 });
  const rain = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.13), rainOff); rain.position.set(-2.39, 0.31, 0); body.add(rain);
  /* cockpit, driver, halo, mirrors */
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 32), blackM); hole.scale.set(0.42, 0.24, 1); hole.rotation.x = -Math.PI / 2; hole.position.set(0.2, 0.648, 0); body.add(hole);
  const helmet = addB(new THREE.SphereGeometry(0.125, 24, 16), whiteM); helmet.position.set(0.05, 0.75, 0); helmet.scale.set(1.12, 1, 0.95);
  const stripe = addB(new THREE.TorusGeometry(0.122, 0.018, 8, 32), redM); stripe.position.copy(helmet.position); stripe.scale.set(1.12, 1, 1);
  const visor = addB(new THREE.SphereGeometry(0.128, 24, 8, Math.PI - 0.9, 1.8, 1.25, 0.42), new THREE.MeshPhysicalMaterial({ color: 0x0a0a0c, roughness: 0.05, metalness: 0.6, clearcoat: 1 })); visor.position.copy(helmet.position); visor.scale.set(1.12, 1, 0.95);
  for (const sg of [1, -1]) { const pad = addB(new THREE.BoxGeometry(0.34, 0.12, 0.07), blackM); pad.position.set(-0.05, 0.67, sg * 0.19); }
  const haloC = new THREE.CatmullRomCurve3([[-0.3, 0.66, -0.33], [-0.18, 0.84, -0.31], [0.08, 0.9, -0.22], [0.3, 0.91, -0.08], [0.35, 0.91, 0], [0.3, 0.91, 0.08], [0.08, 0.9, 0.22], [-0.18, 0.84, 0.31], [-0.3, 0.66, 0.33]].map(p => new V3(...p)));
  addB(new THREE.TubeGeometry(haloC, 48, 0.028, 8, false), carbon);
  addB(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0.35, 0.9, 0), new V3(0.47, 0.79, 0), new V3(0.56, 0.66, 0)]), 12, 0.022, 6, false), carbon);
  for (const sg of [1, -1]) {
    body.add(rod(new V3(0.5, 0.62, sg * 0.3), new V3(0.47, 0.72, sg * 0.46), 0.008, carbon));
    const mir = addB(new THREE.BoxGeometry(0.035, 0.045, 0.1), carbon); mir.position.set(0.47, 0.72, sg * 0.51);
  }
  const tcam = addB(new THREE.BoxGeometry(0.12, 0.03, 0.04), blackM); tcam.position.set(-0.28, 1.02, 0);
  /* wheels */
  const wheels = [];
  const mkWheel = (x, z, w, front) => {
    const os = Math.sign(z), steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.set(x, 0.36, z); steer.add(spin); root.add(steer);
    const prof = [[0.232, -w / 2 + 0.012], [0.262, -w / 2], [0.322, -w / 2 + 0.003], [0.348, -w / 2 + 0.018], [0.36, -w / 2 + 0.05], [0.36, w / 2 - 0.05], [0.348, w / 2 - 0.018], [0.322, w / 2 - 0.003], [0.262, w / 2], [0.232, w / 2 - 0.012]].map(p => new THREE.Vector2(p[0], p[1]));
    const tg = new THREE.LatheGeometry(prof, 56); tg.rotateX(Math.PI / 2);
    addB(tg, rubber, spin);
    for (const s2 of [1, -1]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.0075, 6, 72), bandM); b.position.z = s2 * (w / 2 + 0.003); spin.add(b); }
    const rimG = new THREE.CylinderGeometry(0.232, 0.232, w * 0.86, 40, 1, true); rimG.rotateX(Math.PI / 2);
    spin.add(new THREE.Mesh(rimG, rimM));
    const spokes = new THREE.Group();
    for (let k = 0; k < 10; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.022, 0.016), rimM); const a = k / 10 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.125, Math.sin(a) * 0.125, os * w * 0.36); sp.rotation.z = a; spokes.add(sp); }
    const hubG = new THREE.CylinderGeometry(0.045, 0.045, w * 0.8, 12); hubG.rotateX(Math.PI / 2); spokes.add(new THREE.Mesh(hubG, rimM));
    spin.add(spokes);
    const blurM = new THREE.MeshStandardMaterial({ color: 0x30333a, metalness: 0.8, roughness: 0.45, transparent: true, opacity: 0 });
    const blur = new THREE.Mesh(new THREE.CircleGeometry(0.232, 40), blurM); blur.position.z = os * w * 0.37; blur.rotation.y = os > 0 ? 0 : Math.PI; spin.add(blur);
    const discM = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.7, emissive: new THREE.Color(1, 0.32, 0.06), emissiveIntensity: 0 });
    const dg = new THREE.CylinderGeometry(0.165, 0.165, 0.032, 32); dg.rotateX(Math.PI / 2);
    const disc = new THREE.Mesh(dg, discM); disc.position.z = -os * w * 0.1; spin.add(disc);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.05), redM); cal.position.set(0.02, 0.16, -os * w * 0.1); steer.add(cal);
    wheels.push({ steer, spin, spokes, blurM, discM, front });
  };
  mkWheel(1.75, 0.8, 0.3, true); mkWheel(1.75, -0.8, 0.3, true); mkWheel(-1.65, 0.76, 0.4, false); mkWheel(-1.65, -0.76, 0.4, false);
  /* suspension */
  for (const sg of [1, -1]) {
    const A = [[1.98, 0.42, 0.17], [1.52, 0.4, 0.2], [1.75, 0.46, 0.64]], B = [[1.98, 0.2, 0.15], [1.5, 0.18, 0.2], [1.75, 0.26, 0.66]];
    for (const set of [A, B]) { const u = new V3(set[2][0], set[2][1], set[2][2] * sg); root.add(rod(new V3(set[0][0], set[0][1], set[0][2] * sg), u, 0.013, carbon)); root.add(rod(new V3(set[1][0], set[1][1], set[1][2] * sg), u, 0.013, carbon)); }
    root.add(rod(new V3(1.72, 0.24, 0.62 * sg), new V3(1.58, 0.56, 0.16 * sg), 0.012, carbon));
    const Ar = [[-1.42, 0.46, 0.27], [-1.9, 0.46, 0.2], [-1.65, 0.48, 0.55]], Br = [[-1.4, 0.2, 0.27], [-1.92, 0.2, 0.2], [-1.65, 0.22, 0.57]];
    for (const set of [Ar, Br]) { const u = new V3(set[2][0], set[2][1], set[2][2] * sg); root.add(rod(new V3(set[0][0], set[0][1], set[0][2] * sg), u, 0.013, carbon)); root.add(rod(new V3(set[1][0], set[1][1], set[1][2] * sg), u, 0.013, carbon)); }
  }
  const api = {
    root, body, flap: 0, flapF: 0, spinA: 0,
    onboard: { p: [-0.36, 1.2, 0], t: [14, 0.62, 0] },
    wheelPos: [[1.75, 0.8], [1.75, -0.8], [-1.65, 0.76], [-1.65, -0.76]], ends: [3.06, -2.71],
    air: { top: 1.08, tip: [-2.6, 1.06, 0.82] },
    setCompound(name) { bandM.color.set(COMPOUND[name]); },
    setRain(on) { rain.material = on ? rainOn : rainOff; },
    slideWheels(out, shown = true) { wheels.forEach((w, k) => { w.steer.visible = shown; w.steer.position.z = Math.sign(w.steer.position.z) * ((k < 2 ? 0.8 : 0.76) + out); }); },
    spareWheel: () => null
  };
  /* x-ray internals and energy flow (lapping car only) */
  if (opt.xray) {
    const wireM = new THREE.MeshBasicMaterial({ wireframe: true, color: new THREE.Color(0.55, 0.85, 1.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    [chassisG, airboxG, ...podGs].forEach(gq => body.add(new THREE.Mesh(gq, wireM)));
    const depth = opt.xray.ghostDepth ? opt.xray.ghostDepth() : null, solids = depth ? [chassisG, airboxG, ...podGs].map(gq => { const s = new THREE.Mesh(gq, depth); s.visible = false; s.renderOrder = 100; body.add(s); return s; }) : [];   /* see car-model.js */
    const inside = makeInternals(body, opt.xray);
    api.setXray = (x, dt, mode) => {
      xmats.forEach(m => { const tt = x > 0.01; if (m.transparent !== tt) { m.transparent = tt; m.needsUpdate = true; } m.opacity = 1 - x * 0.86; m.depthWrite = x < 0.45; });
      wireM.opacity = x * 0.11; for (const s of solids) s.visible = x >= 0.45;
      inside.set(x, dt, mode);
    };
  }
  api.update = (dt, v, steer, pitch, roll, flapOpen, glow) => {
    body.rotation.z = pitch; body.rotation.x = roll;
    api.spinA -= v / 0.36 * dt;
    const blurK = clamp((v - 6) / 12, 0, 1);
    wheels.forEach((w, k) => {
      w.spin.rotation.z = api.spinA;
      if (w.front) w.steer.rotation.y = steer;
      w.blurM.opacity = blurK * 0.92; w.spokes.visible = blurK < 0.98;
      if (glow) w.discM.emissiveIntensity = glow[k] * 2.5;
    });
    api.flap += ((flapOpen === true ? 1 : 0) - api.flap) * Math.min(1, dt * 7); api.flapF += ((flapOpen ? 1 : 0) - api.flapF) * Math.min(1, dt * 7);
    rFlap.rotation.z = lerp(-0.72, -0.18, api.flap);
    fFlaps.forEach(f => { f.piv.rotation.z = f.a + api.flapF * 0.22; });
  };
  return api;
}

export { COL, COMPOUND, loft, foil, plate, rod, makeCar };

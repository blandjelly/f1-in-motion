import * as THREE from 'three';
import { V3, W3, makeRnd } from './util.js';
import { onTrack } from './env-layout.js';

/* ---------- the chequered flags and the fireworks of the ending ----------
   Simple on purpose, until the shots are chosen: two flags that wave by themselves at the line, and fireworks made of points far away. Both exist only while
   F1.ending runs, but are drawn once while the page loads, which builds their shaders */
const SHELLS = 16, SPARKS = 150, TAIL = 4, RISE = 1.3;   /* at most so many shells at a time; sparks of one; points along the way of each spark; seconds up */
/* where they go up, metres on the circuit's map: most behind the dome at the end of the start straight, some elsewhere for a camera that looks around */
const SITES = [[880, -190], [930, 260], [1150, -90], [1190, 170], [760, 330], [-820, 170], [-560, -1010], [180, -430], [560, -900]];
const INKS = [[1, 0.42, 0.12], [1, 0.66, 0.2], [0.25, 0.5, 1], [0.95, 0.2, 0.55], [1, 0.7, 0.4], [0.3, 1, 0.45]];
export function buildEnding(scene, TR, kit, F1, camera) {
  const rnd = makeRnd(4711), group = new THREE.Group(); scene.add(group);

  /* flags: cloth of 2.4 x 1.7 m, bent by hand every frame, on poles that swing */
  const W = 2.4, H = 1.7, NX = 16, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 192;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#0b0c10' : '#f2f2ee'; g.fillRect(x * 32, y * 32, 32, 32); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const cloth = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 }), wood = new THREE.MeshStandardMaterial({ color: 0x8b8f98, roughness: 0.5 });
  const flags = [[2.5, 8.9, 0], [2.5, -8.9, 2.1]].map(([s, o, phase]) => {
    const pole = new THREE.Group(), q = onTrack(TR, s, o); pole.position.copy(W3(q.x, q.y, 1.5)); pole.rotation.order = 'YXZ';
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.1, 8), wood); stick.position.y = 1.55; pole.add(stick);
    const geo = new THREE.PlaneGeometry(W, H, NX, 6); geo.translate(W / 2, 3.05 - H / 2, 0); const sheet = new THREE.Mesh(geo, cloth); sheet.frustumCulled = false; pole.add(sheet);
    group.add(pole);
    return { pole, geo, flat: geo.attributes.position.array.slice(), phase, in: o > 0 ? 1 : -1, yaw: q.heading };
  });
  function wave(t) {
    for (const f of flags) {
      const w = t * 3.6 + f.phase, a = f.geo.attributes.position.array;
      f.pole.rotation.y = f.yaw + Math.PI / 2 * f.in + 0.75 * Math.sin(w); f.pole.rotation.x = 0.3 * Math.sin(w * 2); f.pole.rotation.z = -0.55 + 0.22 * Math.cos(w);
      for (let k = 0; k < a.length; k += 3) { const x = f.flat[k], u = x / W; a[k + 2] = 0.2 * u * Math.sin(x * 3.1 - t * 11 + f.phase) - 0.45 * u * u * Math.cos(w); a[k + 1] = f.flat[k + 1] - 0.22 * u * u + 0.05 * u * Math.sin(x * 4 - t * 9); }
      f.geo.attributes.position.needsUpdate = true; f.geo.computeVertexNormals();
    }
  }

  /* fireworks: every place of every spark follows from its age, nothing is kept between frames */
  const n = SHELLS * (SPARKS * TAIL + 6), positions = new Float32Array(n * 3).fill(-900), colors = new Float32Array(n * 3), cloud = kit.points({ positions, colors, size: 4.6, additive: true });
  const way = Array.from({ length: SPARKS }, () => { const y = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a), 0.78 + 0.22 * rnd()]; });
  scene.add(cloud.object); const shells = Array.from({ length: SHELLS }, () => ({ age: -1 })), ahead = new V3(), to = new V3();
  let wait = 0, seen = 0, salvo = 0, clock = 0;
  function launch() {
    const s = shells.find(q => q.age < 0); if (!s) return;
    /* most of them where the camera looks */
    camera.getWorldDirection(ahead); const pull = SITES.map(([x, y]) => { to.set(x - camera.position.x, 0, -y - camera.position.z).normalize(); return 0.02 + Math.max(0, to.x * ahead.x + to.z * ahead.z) ** 12; });
    let u = Math.random() * pull.reduce((a, b) => a + b), k = 0; while ((u -= pull[k]) > 0 && k < SITES.length - 1) k++;
    const [x, y] = SITES[k], willow = Math.random() < 0.25, ink = Math.floor(Math.random() * INKS.length);
    Object.assign(s, { age: 0, x: x + (Math.random() - 0.5) * 120, z: -y + (Math.random() - 0.5) * 120, top: 140 + Math.random() * 140, big: (willow ? 115 : 80) + Math.random() * 55, life: willow ? 3.6 : 2.3, fall: willow ? 11 : 6, ink: willow ? INKS[1] : INKS[ink], heart: Math.random() < 0.4 ? INKS[(ink + 2) % INKS.length] : null, turn: Math.random() * 6.28 });
  }
  const put = (i, x, y, z, ink, k) => { positions[i] = x; positions[i + 1] = y; positions[i + 2] = z; for (let j = 0; j < 3; j++) colors[i + j] = ink[j] * k; }, HOT = [1, 0.6, 0.16];   /* hardly any blue: white light would get the halo of a floodlight (glare.js) */
  function draw(s, at) {
    const i0 = at * (SPARKS * TAIL + 6) * 3, t = s.age - RISE, cos = Math.cos(s.turn), sin = Math.sin(s.turn);
    for (let j = 0; j < 6; j++) { const a = s.age - j * 0.035, u = Math.min(1, a / RISE); put(i0 + j * 3, s.x, t < 0 && a > 0 ? s.top * (1 - (1 - u) ** 2) : -900, s.z, HOT, 1.6 * (1 - j / 6)); }
    for (let k = 0; k < SPARKS; k++) {
      const [wx, wy, wz, far] = way[k], ink = s.heart && k % 3 === 0 ? s.heart : s.ink, reach = s.big * far * (s.heart && k % 3 === 0 ? 0.5 : 1), blink = t > s.life * 0.6 && Math.random() < 0.35 ? 0.2 : 1;
      for (let j = 0; j < TAIL; j++) {
        const i = i0 + (6 + k * TAIL + j) * 3, a = t - j * 0.075; if (t < 0 || a < 0) { positions[i + 1] = -900; continue; }
        const r = reach * (1 - Math.exp(-2.6 * a)), fade = Math.max(0, 1 - a / s.life) ** 1.4, white = Math.max(0, 1 - a * 3.5), level = (2.6 * fade + 5 * white) * blink * (1 - j / TAIL) ** 1.3;
        put(i, s.x + (wx * cos - wz * sin) * r, s.top + wy * r - s.fall * a * a * 0.8, s.z + (wx * sin + wz * cos) * r, white > 0.3 ? HOT : ink, level);
      }
    }
  }
  return {
    update(dt) {
      const { on, line, run } = F1.ending, building = !F1.ready3d;
      group.visible = on || building; clock += dt;
      if (on || building) wave(clock);
      if (run !== seen) { seen = run; for (const s of shells) s.age = -1; positions.fill(-900); wait = 0; salvo = 0; }
      /* a salvo as the car crosses the line, then one after another, calmer once the panel is there to be read */
      if (on && line >= 0 && (wait -= dt) <= 0) { launch(); salvo++; wait = salvo < 6 ? 0.12 : (line < 11 ? 0.32 : 0.8) * (0.6 + 0.8 * Math.random()); }
      let any = building;
      shells.forEach((s, k) => { if (s.age < 0) return; if (on) any = true; s.age += dt; if (s.age > RISE + s.life + 0.3) { s.age = -1; positions.fill(-900, k * (SPARKS * TAIL + 6) * 3, (k + 1) * (SPARKS * TAIL + 6) * 3); } else draw(s, k); });
      cloud.object.visible = any; if (any) cloud.touch();
    }
  };
}

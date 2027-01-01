import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, download, sstep } from './util.js';
import { mergeByMaterial } from './merge.js';

/* ---------- the hall of the wind tunnel ----------
   The building and the fan come from Blender (assets/wind_tunnel.glb, the light one for classic; its card: `../track model/specs/U_wind_tunnel.md`). What moves or glows is
   made here: the road under the car and the same one on the ceiling, the lamps, the glass and the screens of the control room. Without the file a bare room is built instead.
   Car axes: the nose, and the air, at +x. Nodes of the model: wind_tunnel, fan (turns around x), lamp_0 .. lamp_3 (from the nozzle to the tail) */
export const HALL = { long: 17, wide: 8.5, high: 5.6, belt: 1.45, run: 8.5, lamps: [5.4, 1.8, -1.8, -5.4], row: 2.6, room: { x: 0.5, z: -8.5, wide: 9, low: 1.1, top: 3.2, deep: 3 } };

function picture(w, h, draw, repeat, aniso) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (repeat) t.repeat.set(...repeat); return t;
}
const load = file => download(p => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file, p)).then(g => g.scene, e => { console.warn('Wind tunnel model not loaded:', e.message); return null; });

export async function buildTunnel(mid, { classic, aniso }) {
  const group = new THREE.Group(), fixed = new THREE.Group(), { long, wide, high, belt, run, room } = HALL, H = Math.PI / 2, tone = classic ? 0.75 : 1; group.position.copy(mid); group.add(fixed);
  const model = await load(classic ? 'assets/wind_tunnel_lite.glb' : 'assets/wind_tunnel.glb'), fan = new THREE.Group(), glow = HALL.lamps.map(() => new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const plane = (to, w, h, m, x, y, z, rx, ry = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.receiveShadow = true; to.add(o); return o; };
  const dull = []; let screens = null;
  if (model) {
    model.updateMatrixWorld(true);
    model.traverse(o => {
      if (!o.isMesh) return;
      const lamp = /^lamp_(\d)/.exec(o.name) || /^lamp_(\d)/.exec(o.parent.name), m = o.material;
      if (lamp) { o.material = glow[+lamp[1]]; return; }
      o.castShadow = false; o.receiveShadow = true;
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t && !/palette/.test(t.name)) t.anisotropy = aniso;
      if (m.name === 'M_Pit_Screen') screens = m; else if (!dull.includes(m)) dull.push(m);
    });
    for (const m of dull) { m.envMapIntensity = classic ? 0.25 : 0.35; if (classic) m.color.multiplyScalar(0.85); }
    const blades = model.getObjectByName('fan'); if (blades) { fan.position.copy(blades.position); blades.position.set(0, 0, 0); fan.add(blades); group.add(fan); }
    fixed.add(model);
  } else {
    const grey = (c, r) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(tone), roughness: r, envMapIntensity: 0.25 }), wall = grey(0x2b2f38, 0.85), floor = grey(0x24272e, 0.5), dark = grey(0x0c0e12, 0.8);
    for (const s of [1, -1]) { plane(fixed, long * 2, wide - belt, floor, 0, 0, s * (wide + belt) / 2, -H); plane(fixed, long - run, belt * 2, floor, s * (long + run) / 2, 0, 0, -H); plane(fixed, long * 2, high, wall, 0, high / 2, s * wide, 0, s > 0 ? Math.PI : 0); plane(fixed, wide * 2, high, wall, s * long, high / 2, 0, 0, s > 0 ? -H : H); }
    plane(fixed, long * 2, wide * 2, dark, 0, high + 0.02, 0, H); HALL.lamps.forEach((x, k) => { for (const s of [1, -1]) plane(fixed, 2.9, 0.34, glow[k], x, high - 0.16, s * HALL.row, H); });
    mergeByMaterial(fixed);
  }

  /* the road: fine lines along it, which look the same however fast it runs; its marks are seen only while it is slow */
  const beltT = picture(128, 1024, (g, w, h) => { for (let y = 0; y < h; y++) { const v = 58 + Math.random() * 26 | 0; g.fillStyle = `rgb(${v},${v + 1},${v + 5})`; g.fillRect(0, y, w, 1); } for (const y of [h * 0.28, h * 0.72]) { const d = g.createLinearGradient(0, y - 70, 0, y + 70); d.addColorStop(0, '#0000'); d.addColorStop(0.5, '#0009'); d.addColorStop(1, '#0000'); g.fillStyle = d; g.fillRect(0, y - 70, w, 140); } }, null, aniso);   /* darker where the tyres run */
  const beltM = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x8a8d94).multiplyScalar(tone), map: beltT, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.3 });
  const markT = picture(1024, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, 0, 5, h); g.fillRect(w / 2, 0, 3, h); for (const y of [10, h - 14]) for (let x = 0; x < w; x += 64) g.fillRect(x, y, 30, 4); }, [8, 1], aniso);
  const marks = new THREE.MeshStandardMaterial({ map: markT, transparent: true, depthWrite: false, roughness: 0.6, color: 0xb0b4bc, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const moving = [[0, -H, 1], [high, H, -1]].map(([y, turn, up]) => { plane(group, run * 2, belt * 2, beltM, 0, y, 0, turn); const o = plane(group, run * 2, belt * 2 - 0.1, marks, 0, y + 0.004 * up, 0, turn); return o; });

  /* the control room: what its screens show, and the glass in front of it */
  const showT = picture(1024, 512, (g, w, h) => {
    g.fillStyle = '#071019'; g.fillRect(0, 0, w, h); g.strokeStyle = '#16304a'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x, h); g.stroke(); } for (let y = 60; y <= h; y += 56) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#0e2436'; g.fillRect(0, 0, w, 54); g.font = '700 34px "Barlow Condensed",sans-serif'; g.fillStyle = '#bcd6ee'; g.fillText('WIND TUNNEL  ·  RUN 27', 22, 39); g.fillStyle = '#ff6a33'; g.fillRect(w - 120, 18, 96, 18);
    for (const [c, a, b, s] of [['#49b6ff', 0.32, 0.1, 1], ['#ff7a3c', 0.55, 0.16, 2.2], ['#49e08a', 0.76, 0.06, 3.1]]) { g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (a + b * Math.sin(x * 0.011 * s + s) * Math.sin(x * 0.004 + s * 2))); g.stroke(); }
  }, null, aniso); showT.flipY = !model;
  const screenM = new THREE.MeshBasicMaterial({ map: showT, color: 0x000000 });
  if (screens) model.traverse(o => { if (o.isMesh && o.material === screens) o.material = screenM; });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b1420, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 0.8 });
  if (model) { const g = plane(group, room.wide, room.top - room.low, glass, room.x, (room.low + room.top) / 2, room.z + 0.03, 0); g.receiveShadow = false; }

  let path = 0, turn = 0;
  return {
    group, fan, model: !!model,
    /* v: speed of the air, m/s; lamps: the four of the ceiling with their levels, or null while the page loads; up: 0..1, the car on its way to the ceiling */
    update(dt, v, lamps) {
      path = (path + dt * v) % 1e4; markT.offset.x = (path / (run * 2) * 8) % 1; marks.opacity = sstep(14, 4, v) * 0.55; for (const o of moving) o.visible = marks.opacity > 0.01 || !window.F1.ready3d;
      turn = (turn + dt * Math.min(v * 0.16, 11)) % (Math.PI * 2); fan.rotation.x = -turn;
      const all = lamps ? lamps.reduce((a, l) => a + l.level, 0) / lamps.length : 0;
      glow.forEach((m, k) => m.color.setScalar((classic ? 1.9 : 6) * (lamps ? clamp(lamps[k].level, 0.004, 1) : 1))); screenM.color.setScalar((classic ? 0.75 : 1.1) * (0.25 + 0.75 * all));
    }
  };
}

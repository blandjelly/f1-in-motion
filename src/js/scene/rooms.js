import * as THREE from 'three';
import { V3, clamp, lerp, sstep } from './util.js';
import { mergeByMaterial } from './merge.js';
import { FIRST, MODULE, ZONES } from './pit-layout.js';
import { FILM, PLACES, TUNNEL_VIEWS } from './rooms-film.js';

/* ---------- the garage and the wind tunnel: a test of the look ----------
   Only with ?garage=test in the address (F1.gfx.garage); the page without it never builds any of this. The page's one car stands in the left bay of the
   team's garage in the pit building, up on the trestles of its mat, or on the belt of a wind tunnel built here, far outside the circuit.
   The film (rooms-film.js) goes through both; ui/rooms-test.js has the buttons. What the rest of the scene asks for:
     on             'garage', 'tunnel', or null: then everything is as on the page
     where(), car   in place of F1.where() and F1.car; lift: how high the car stands
     lamps          lights of both rooms for the ultra mode, each with `level` 0..1; level: all of them together; outside: how much of the floodlights is left */
const BAY = { x: FIRST + MODULE - 3, z: ZONES.front + 4.1 }, LIFT = 0.232;      /* the middle of the mat and the height of the trestles: see garage_kit/build.py */
/* what stands in the way of the cameras, as [x from, x to, z from, z to] in car axes: two fans, a stool, a screen and an engine cover. Cut out of the
   merged meshes here; if the garage becomes a chapter, garage_kit/build.py has to move them */
const AWAY = [[1.6, 2.8, -2.03, -1.19], [0.6, 2.3, 1.19, 2.6], [-0.3, 0.5, 1.19, 1.8], [-1.95, -0.8, -2.0, -1.19], [-3.3, -2.4, -1.0, 1.0], [1.9, 2.5, -1.25, -0.6]];
const HALL = { long: 17, wide: 7.5, high: 5.6, belt: 1.45, mouth: 9.5, lamps: [5.4, 1.8, -1.8, -5.4] };
const TOP = 300 / 3.6, AIR = 9;                 /* speed of the film; how fast the smoke is seen to move at that speed, m/s: the real one would only flicker */
const WHITE = new THREE.Color(1, 0.97, 0.92), COOL = new THREE.Color(0.9, 0.95, 1);

export async function buildRooms(scene, { TR, kit, pit, car: model, F1, aniso }) {
  const classic = F1.gfx.mode !== 'ultra';
  /* the garage: places in the axes of pit-layout.js */
  pit.root.updateMatrixWorld(true);
  const inPit = (x, y, z) => new V3(x, y, z).applyMatrix4(pit.root.matrixWorld);
  const at = inPit(BAY.x, 0, BAY.z), nose = inPit(BAY.x, 0, 0).sub(at).normalize();
  /* the tunnel: beyond everything that is lit or seen from the circuit */
  const east = Math.max(...TR.C.map(p => p[0])) + 900, mid = new V3(east, 0, 0);
  const hall = buildHall(mid, classic, aniso); scene.add(hall.group);
  const lines = await streams(kit, 'assets/airflow.json'); if (lines) { lines.mesh.position.copy(mid); scene.add(lines.mesh); }

  const lamps = [
    ...[-2.9, -1, 1, 2.9].map((x, k) => { const p = at.clone().addScaledVector(nose, x).setY(3.36); return { room: 'garage', k, p, aim: p.clone().setY(0), color: WHITE, full: 30, angle: 1.2, penumbra: 0.9, reach: 9, width: 1.1, level: 0 }; }),
    { room: 'garage', k: 'tail', p: at.clone().addScaledVector(nose, -3.3).add(new V3(-nose.z, 0, nose.x).multiplyScalar(1.9)).setY(1.5), aim: at.clone().addScaledVector(nose, -2).setY(0.35), color: WHITE, full: 18, angle: 0.8, penumbra: 1, reach: 6, width: 0.6, level: 0 },   /* a work lamp behind the car, only for the view of the diffuser */
    ...HALL.lamps.map((x, k) => { const p = mid.clone().add(new V3(x, HALL.high - 0.3, 0)); return { room: 'tunnel', k, p, aim: p.clone().setY(0), color: COOL, full: 170, angle: 0.95, penumbra: 0.85, reach: 16, width: 1.4, level: 0 }; }),
    ...[-9, -3, 3, 9].map((x, k) => { const p = mid.clone().add(new V3(x, HALL.high - 0.4, -HALL.wide + 2.2)); return { room: 'tunnel', k, p, aim: p.clone().add(new V3(0, -3.2, -2.2)), color: COOL, full: 42, angle: 0.9, penumbra: 1, reach: 12, width: 1, level: 0 }; })   /* along the wall behind the car */
  ];

  /* what the car reflects gets darker with the room: the strength is in its materials */
  const skins = new Map(); model.root.traverse(o => { if (o.isMesh && o.material.envMapIntensity !== undefined) skins.set(o.material, o.material.envMapIntensity); });
  let shine = 1;
  const setShine = x => { if (Math.abs(x - shine) < 0.002 && x !== 1) return; shine = x; for (const [m, own] of skins) m.envMapIntensity = own * x; };
  clear(scene, at, nose);
  let strips = null; pit.site && scene.traverse(o => { if (o.isMesh && o.material.name === 'M_Pit_Palette' && o.material.emissiveIntensity > 1) strips = o.material; });
  const stripLight = strips ? strips.emissiveIntensity : 0;

  const room = {
    on: 'garage', film: true, t: 0, view: null, speed: 0, target: 0, colours: 0, lamps, hall, lines, level: 0, outside: 0, lift: LIFT, xray: 0, caption: null, title: 0, done: false,
    car: Object.create(F1.car), hidden: [],
    where() { return room.on === 'tunnel' ? { x: mid.x, y: -mid.z, tx: 1, ty: 0, k: room.turn, i: 0 } : { x: at.x, y: -at.z, tx: nose.x, ty: -nose.z, k: room.turn, i: pit.at }; },
    turn: 0,
    /* buttons: a place in the garage (number), a view of the tunnel, or the film from a second of it */
    play(t = 0) { room.film = true; room.done = false; room.t = t; room.speed = 0; room.view = null; },
    show(on, k) { const from = room.on === on && room.view ? { ...room.now } : null; room.film = false; room.done = false; room.on = on; room.view = { k, t: 0, from }; if (on === 'garage') room.speed = room.target = 0; }
  };
  Object.defineProperties(room.car, Object.fromEntries(['v', 'aL', 'aT', 'aeroOpen', 'partial', 'temps', 'light', 'mode'].map(k => [k, { value: k === 'temps' ? [90, 90, 90, 90] : k === 'mode' ? 'grid' : 0, writable: true }])));

  let dim = 1, tail = 0;   /* some views want the room darker */
  const shot = { p: [0, 0, 0], t: [0, 0, 0], fov: 40, near: 0.12, sh: -0.09 }; room.now = shot;
  const mix3 = (a, b, f) => a.map((x, i) => lerp(x, b[i], f));
  /* a view drifts a little from its `p` towards `to` while it is held */
  const posed = (v, f) => ({ p: v.to ? mix3(v.p, v.to, f) : v.p, t: v.aim ? mix3(v.t, v.aim, f) : v.t, fov: v.zoom ? lerp(v.fov, v.zoom, f) : v.fov, sh: v.sh ?? -0.09 });
  /* around the car, never through it: angle, distance and height change separately */
  function between(a, b, f) {
    const [xa, ya, za] = a.p, [xb, yb, zb] = b.p, aa = Math.atan2(za, xa), turn = Math.atan2(zb, xb) - aa, by = Math.atan2(Math.sin(turn), Math.cos(turn)), g = aa + by * f, far = Math.abs(by) / Math.PI, arch = Math.sin(Math.PI * f);
    const d = lerp(Math.hypot(xa, za), Math.hypot(xb, zb), f) * (1 - 0.12 * arch * far), long = Math.abs(Math.cos(g)) * 1.1 + 2.0, out = Math.max(d, lerp(0, long, arch));
    return { p: [Math.cos(g) * out, lerp(ya, yb, f) + (0.25 + 0.9 * far) * arch, Math.sin(g) * out], t: mix3(mix3(a.t, b.t, f), [0, 0.5, 0], 0.5 * arch * far), fov: lerp(a.fov, b.fov, f), sh: lerp(a.sh, b.sh, f) };
  }
  const aim = s => { shot.p = s.p; shot.t = s.t; shot.fov = s.fov; shot.sh = s.sh; };

  /* per frame, before anything asks where the car is. dt in seconds of the page */
  room.update = dt => {
    const c = room.car; let held;
    if (!room.film) {
      const v = room.view; v.t += dt; const list = room.on === 'garage' ? PLACES : TUNNEL_VIEWS, view = list[v.k], own = posed(view, sstep(0, 12, v.t)), f = v.from ? sstep(0, 1.9, v.t) : 1;
      aim(f < 1 ? between(v.from, own, f) : own); act(view, v.t - (v.from ? 1.6 : 0.3), dt);
      for (const l of lamps) l.level = l.room === room.on ? 1 : 0; held = view;
      room.caption = view; room.title = 0; room.speed += clamp(room.target - room.speed, -40 * dt, 30 * dt);
    } else {
      room.t += dt; let t = room.t, k = 0; while (k < FILM.length - 1 && t >= FILM[k].time) t -= FILM[k++].time;
      const s = FILM[k], last = FILM[k - 1];
      if (s.on === null) { leave(); return; }
      room.on = s.on;
      const own = posed(s.view, sstep(-0.1, 1.05, t / s.time)), f = s.move ? sstep(0, s.move, t) : 1;
      aim(f < 1 ? (s.into ? s.into(posed(last.view, 1), own, f, model) : between(posed(last.view, 1), own, f)) : own);
      act(s.view, t - (s.move || 0) * 0.8, dt);
      for (const l of lamps) l.level = l.room === room.on ? clamp(s.light ? s.light(t, +l.k || 0) : 1, 0, 1) : 0; held = s.view;
      room.caption = t > (s.move || 0) * 0.6 && t < s.time - 0.25 ? s.view : null; room.title = s.title ? s.title(t) : 0;
      if (s.speed) { room.speed = s.speed(t) * TOP; } else if (s.on === 'garage') room.speed = 0;
      if (s.colours) room.colours = s.colours(t);
    }
    F1.shot = shot; dim += ((held.dim ?? 1) - dim) * Math.min(1, dt * 2.5); tail += ((held.tail || 0) - tail) * Math.min(1, dt * 3);
    for (const l of lamps) l.level *= l.k === 'tail' ? tail : dim;
    const own = lamps.filter(l => l.room === room.on && l.k !== 'tail'); room.level = own.reduce((a, l) => a + l.level, 0) / own.length;
    room.lift = room.on === 'garage' ? LIFT : 0; c.v = room.speed;
    if (!classic) scene.environmentIntensity = room.on === 'garage' ? lerp(0.05, 1, room.level) : 1;
    setShine(lerp(0.02, room.on === 'tunnel' ? 0.9 : 1, room.level));
    if (strips) strips.emissiveIntensity = room.on === 'garage' ? stripLight * room.level ** 2 : stripLight;
    hall.update(dt, room.speed, room.on === 'tunnel' ? own : null);
    if (lines) { const share = room.speed / TOP; lines.time = (lines.time || 0) + dt * AIR * Math.min(1.15, share); lines.set(lines.time, room.on === 'tunnel' ? sstep(0.06, 0.3, share) : 0, room.colours); lines.mesh.visible = (room.on === 'tunnel' && share > 0.05) || !F1.ready3d; }
    /* in the tunnel nothing else can be seen, so nothing else is drawn; the lights stay, they only reach nothing */
    const alone = room.on === 'tunnel' && F1.ready3d;
    if (alone && !room.hidden.length) { for (const o of scene.children) { let light = false; o.traverse(q => { light ||= q.isLight; }); if (o.visible && !light && o !== model.root.parent && o !== hall.group && o !== lines?.mesh) { o.visible = false; room.hidden.push(o); } } }
    if (!alone) show();
    hall.group.visible = room.on === 'tunnel' || !F1.ready3d;
  };
  const show = () => { for (const o of room.hidden) o.visible = true; room.hidden.length = 0; };
  /* what moves on the car in a view */
  function act(view, t, dt) {
    const c = room.car, a = view.act && t > 0 ? view.act(t) : {};
    c.aeroOpen = !!a.open; c.partial = a.open === 'front'; room.turn = a.turn || 0; room.xray += ((a.xray || 0) - room.xray) * Math.min(1, dt * 3.5);
    c.light = !!a.light; c.temps.fill(a.hot ? 560 : 90);
  }
  /* the last cut: the same eyes on the grid, the page's own chapter Reflexes */
  function leave() {
    if (room.done) return;
    room.done = true; room.on = null; room.xray = 0; room.caption = null; room.title = 0; F1.shot = null; if (!classic) scene.environmentIntensity = 1; setShine(1); if (strips) strips.emissiveIntensity = stripLight; if (lines) lines.mesh.visible = false; hall.group.visible = false; show();
    const s = document.getElementById('reflex'); document.documentElement.style.scrollBehavior = 'auto'; s.scrollIntoView({ block: 'center' }); F1.view.ps = F1.view.ids.indexOf('reflex');
  }
  return room;
}

/* takes the things of AWAY out of the garage: every triangle that lies inside one of the boxes, above the floor and its paint */
function clear(scene, at, nose) {
  const v = new V3(), right = new V3(-nose.z, 0, nose.x);
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !/^M_Pit_(Palette|Decal|Screen|Fabric)$/.test(o.material.name) || !o.geometry.index) return;
    o.updateWorldMatrix(true, false);
    const pos = o.geometry.attributes.position, own = new Int8Array(pos.count).fill(-1), high = new Uint8Array(pos.count), idx = o.geometry.index, keep = [];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); high[i] = v.y > 0.036; v.sub(at); const x = v.dot(nose), z = v.dot(right); own[i] = AWAY.findIndex(([a, b, c, d]) => x > a && x < b && z > c && z < d); }
    for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (!t.every(k => own[k] >= 0) || !t.some(k => high[k])) keep.push(...t); }
    if (keep.length < idx.count) { o.geometry = o.geometry.clone(); o.geometry.setIndex(keep); }
  });
}

/* ---------- the hall of the wind tunnel: car axes, the air comes from +x ---------- */
function picture(w, h, draw, repeat, aniso) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (repeat) t.repeat.set(...repeat); return t;
}
function buildHall(mid, classic, aniso) {
  const group = new THREE.Group(), fixed = new THREE.Group(); group.position.copy(mid); group.add(fixed);
  const { long, wide, high, belt, mouth } = HALL, tone = classic ? 0.75 : 1;
  const mat = (color, roughness, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(tone), roughness, metalness, envMapIntensity: 0.25, ...more });
  const noise = (g, w, h, n, a) => { for (let k = 0; k < n; k++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); } };
  const floorT = picture(512, 512, (g, w, h) => { g.fillStyle = '#8a8d94'; g.fillRect(0, 0, w, h); noise(g, w, h, 5000, 0.05); g.fillStyle = '#5b5e66'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h); }, [long, wide], aniso);
  const wallT = picture(512, 512, (g, w, h) => { g.fillStyle = '#9ba0aa'; g.fillRect(0, 0, w, h); for (let k = 0; k < 8; k++) { const r = g.createLinearGradient(k * 64, 0, k * 64 + 64, 0); r.addColorStop(0, '#3c4048'); r.addColorStop(0.5, '#b4b9c4'); r.addColorStop(1, '#3c4048'); g.fillStyle = r; g.fillRect(k * 64, 0, 64, h); } g.fillStyle = '#23262c'; g.fillRect(0, 0, w, 10); g.fillRect(0, h / 2, w, 6); }, null, aniso);
  const floorM = mat(0x3a3e47, 0.34, 0.1, { map: floorT }), wallM = mat(0x2b2f38, 0.85, 0, { map: wallT }), dark = mat(0x0c0e12, 0.7), frame = mat(0x1a2440, 0.45, 0.2), orange = mat(0xe8501c, 0.5), steel = mat(0x8b9099, 0.35, 0.8);
  const beltT = picture(64, 512, (g, w, h) => { g.fillStyle = '#4a4d54'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y++) { const v = 66 + Math.random() * 22 | 0; g.fillStyle = `rgb(${v},${v + 2},${v + 7})`; g.fillRect(0, y, w, 1); } }, null, aniso);   /* lines along the belt only: they look the same however fast it runs */
  const beltM = mat(0x8a8d94, 0.42, 0.25, { map: beltT });
  const markT = picture(1024, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, 0, 5, h); g.fillRect(w / 2, 0, 3, h); for (const y of [10, h - 14]) for (let x = 0; x < w; x += 64) g.fillRect(x, y, 30, 4); }, [8, 1], aniso);
  const marks = new THREE.MeshStandardMaterial({ map: markT, transparent: true, depthWrite: false, roughness: 0.6, color: 0xb0b4bc, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const light = [0, 1, 2, 3].map(() => new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const plane = (w, h, m, x, y, z, rx, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.receiveShadow = true; fixed.add(o); return o; };
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; fixed.add(o); return o; };
  const H = Math.PI / 2, side = (z, ry) => { const o = plane(long * 2, high, wallM, 0, high / 2, z, 0, ry), uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 11, uv.getY(i) * 2); };
  for (const s of [1, -1]) plane(long * 2, wide - belt, floorM, 0, 0, s * (wide + belt) / 2, -H, 0);
  for (const s of [1, -1]) plane(long - 8.5, belt * 2, floorM, s * (long + 8.5) / 2, 0, 0, -H, 0);
  plane(17, belt * 2, beltM, 0, 0.001, 0, -H, 0);
  const moving = new THREE.Mesh(new THREE.PlaneGeometry(17, belt * 2 - 0.1), marks); moving.rotation.x = -H; moving.position.y = 0.004; moving.receiveShadow = true; group.add(moving);
  for (const s of [1, -1]) box(17, 0.012, 0.05, orange, 0, 0.006, s * (belt + 0.05));
  side(-wide, 0); side(wide, Math.PI); plane(long * 2, wide * 2, dark, 0, high, 0, H, 0); plane(wide * 2, high, wallM, long, high / 2, 0, 0, -H); plane(wide * 2, high, wallM, -long, high / 2, 0, 0, H);
  /* the nozzle: a frame with a fine grid in it that straightens the air; the collector behind the car swallows it again */
  const W = 5.6, T = 3.5; for (const [x, deep, m] of [[mouth, 1.4, frame], [-mouth - 1.5, 1.2, frame]]) { for (const s of [1, -1]) box(deep, T + 0.5, 0.35, m, x + Math.sign(x) * deep / 2, (T + 0.5) / 2, s * (W / 2 + 0.17)); box(deep, 0.4, W, m, x + Math.sign(x) * deep / 2, T + 0.3, 0); }
  for (const s of [1, -1]) box(0.05, 0.1, W + 0.7, orange, s > 0 ? mouth - 0.02 : -mouth - 1.48, T + 0.12, 0);
  const gridT = picture(256, 256, (g, w, h) => { g.fillStyle = '#05070b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a9b4c8'; g.lineWidth = 9; for (const q of [0, 128, 256]) { g.beginPath(); g.moveTo(q, 0); g.lineTo(q, h); g.moveTo(0, q); g.lineTo(w, q); g.stroke(); } }, [W * 3, T * 3], aniso);
  const gridM = new THREE.MeshStandardMaterial({ map: gridT, color: new THREE.Color(0x9aa6bd).multiplyScalar(tone), roughness: 0.6, emissive: 0x6f9be0, emissiveMap: gridT, emissiveIntensity: 0 });
  plane(W, T, gridM, mouth + 0.7, T / 2, 0, 0, -H);
  const fan = new THREE.Group(); fan.position.set(-mouth - 2.6, 1.75, 0); group.add(fan); plane(W, T, dark, -mouth - 2.9, T / 2, 0, 0, H);
  for (let k = 0; k < 9; k++) { const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.25, 0.34), steel), a = k / 9 * Math.PI * 2; blade.position.set(0, Math.cos(a) * 0.95, Math.sin(a) * 0.95); blade.rotation.set(a, 0.6, 0); fan.add(blade); } { const hub = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 12), orange); fan.add(hub); mergeByMaterial(fan); }
  /* the lamps: long flat boxes under the ceiling; they go on one by one */
  HALL.lamps.forEach((x, k) => { for (const z of [-1.5, 0, 1.5]) plane(2.9, 0.34, light[k], x, high - 0.16, z, H, 0); box(3.1, 0.1, 4, dark, x, high - 0.09, 0); });
  /* the control room behind glass, on the side the cameras look at */
  const deskT = picture(1024, 256, (g, w, h) => { g.fillStyle = '#0b1322'; g.fillRect(0, 0, w, h); for (let k = 0; k < 7; k++) { const x = 30 + k * 142; g.fillStyle = '#0f2340'; g.fillRect(x, 92, 118, 74); g.strokeStyle = k % 3 ? '#49a7ff' : '#ff7a3c'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 24; i++) g.lineTo(x + 6 + i * 4.6, 130 + Math.sin(i * 0.5 + k) * 18 * Math.sin(i * 0.17 + k * 2)); g.stroke(); g.fillStyle = '#7f9cc4'; for (let i = 0; i < 4; i++) g.fillRect(x + 6, 98 + i * 7, 20 + (i * 37 + k * 23) % 50, 2); } g.fillStyle = '#04070d'; for (const x of [150, 420, 560, 860]) { g.beginPath(); g.arc(x, 128, 19, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, 214, 46, 66, 0, 0, 7); g.fill(); } }, null, aniso);
  const deskM = new THREE.MeshBasicMaterial({ map: deskT, color: 0x000000 });
  plane(8, 1.7, deskM, 0.5, 2.15, -wide + 0.06, 0, 0); for (const y of [1.24, 3.06]) box(8.3, 0.12, 0.16, frame, 0.5, y, -wide + 0.08); for (const x of [-3.6, -1.5, 0.5, 2.5, 4.6]) box(0.09, 1.9, 0.14, frame, x, 2.15, -wide + 0.08);
  /* the mast with the smoke nozzles, in front of the car */
  box(0.07, 1.9, 0.03, steel, 6.2, 0.95, 0); box(0.5, 0.05, 0.3, steel, 6.2, 0.025, 0); for (let y = 0.15; y < 1.85; y += 0.17) box(0.2, 0.016, 0.016, steel, 6.08, y, 0);
  mergeByMaterial(fixed);
  let run = 0;
  return {
    group,
    update(dt, v, lamps) {
      run = (run + dt * v) % 1e4; markT.offset.x = (run / 17 * 8) % 1; marks.opacity = sstep(14, 4, v) * 0.55; moving.visible = marks.opacity > 0.01 || !window.F1.ready3d;
      fan.rotation.x += dt * Math.min(v * 0.35, 9);
      const all = lamps ? lamps.reduce((a, l) => a + l.level, 0) / lamps.length : 0;
      light.forEach((m, k) => m.color.setScalar((classic ? 2.1 : 7) * (lamps ? lamps[k].level : 1))); deskM.color.setScalar((classic ? 1.1 : 1.8) * (0.35 + 0.65 * all)); gridM.emissiveIntensity = (classic ? 0.28 : 0.35) * all;
    }
  };
}

const KEEP = { body: 13, wing: 9, wheel: 4, floor: 6, vortex: 4 };   /* lines of each kind on one side of the car */
function thin(lines) {
  const out = [], mean = l => { let y = 0, z = 0, n = 0; for (let i = 0; i < l.p.length; i += 3) if (l.p[i] < 3 && l.p[i] > -3) { y += l.p[i + 1]; z += l.p[i + 2]; n++; } return [l.p[1], l.p[2], y / n, z / n]; };
  for (const group in KEEP) {
    const all = lines.filter(l => l.group === group && l.p[2] > 0).map(l => ({ l, at: mean(l) })), kept = all.splice(0, 1);
    while (kept.length < KEEP[group] && all.length) { let best = 0, most = -1; all.forEach((c, k) => { const d = Math.min(...kept.map(o => Math.hypot(...o.at.map((x, i) => x - c.at[i])))); if (d > most) { most = d; best = k; } }); kept.push(...all.splice(best, 1)); }
    for (const { l } of kept) out.push(l, { v: l.v, p: l.p.map((x, i) => (i % 3 === 2 ? -x : x)) });
  }
  return out;
}

/* ---------- the lines of smoke: airflow.json, worked out in `track model/airflow/` ---------- */
async function streams(kit, file) {
  let data; try { const r = await fetch(file); if (!r.ok) throw new Error(r.status); data = await r.json(); } catch (e) { console.warn('Airflow not loaded:', e.message); return null; }
  const pos = [], along = [], side = [], run = [], tone = [], wide = [], idx = [], way = new V3();
  /* all 140 lines hide the car, so only some of each kind are drawn, the ones that lie furthest apart in front of it; always both sides */
  for (const { p, v } of thin(data.lines)) {
    const n = p.length / 3; if (n < 4) continue;
    const pts = Array.from({ length: n }, (_, i) => new V3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])), curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), m = Math.min(260, n * 3);
    let time = -pts[0].x + Math.abs(pts[0].z) * 0.3, old = null;
    for (let k = 0; k < m; k++) {
      const f = k / (m - 1) * (n - 1), i = Math.min(n - 2, Math.floor(f)), speed = lerp(v[i], v[i + 1], f - i), q = curve.getPoint(f / (n - 1)); if (old) time += old.distanceTo(q) / Math.max(0.25, speed); old = q;
      curve.getTangent(f / (n - 1), way); const end = Math.min(1, k / 8, (m - 1 - k) / 26);
      for (const s of [-1, 1]) { pos.push(q.x, q.y, q.z); along.push(way.x, way.y, way.z); side.push(s); run.push(time); tone.push(speed, end); wide.push(0.0045 + 0.009 * sstep(-2, -7, q.x)); }
      const a = side.length - 2; if (k < m - 1) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [name, a, size] of [['position', pos, 3], ['along', along, 3], ['side', side, 1], ['run', run, 1], ['tone', tone, 2], ['wide', wide, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
  const look = kit.streams(), mesh = new THREE.Mesh(g, look.material); mesh.frustumCulled = false;
  return { mesh, set: look.set };
}

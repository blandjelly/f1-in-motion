import * as THREE from 'three';
import { onTop } from './util.js';

/* ---------- live pictures on the screens around the track ----------
   Big screens, the timing tower, the boards of the start gantry and of the bridges, the light panels of the marshals and the dome. The
   numbers are those of the page's car (F1.car), so the circuit tells the same story as the dashboard. A picture is drawn again only
   when somebody can read it, a few times a second (the dome 20 times), and never two in one frame. One material per name, named as the model that wears it.
   logo(g, brand, x, y, height, ink) draws a brand of the sign atlas in one colour around x and returns its width */
const FONT = '"Barlow Condensed", Impact, sans-serif', NAVY = '#0b1e46', ORANGE = '#ff5a1f', NAME = 'IN MOTION NIGHT CIRCUIT';
const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

export function makeScreens({ TR, F1, look, aniso, logo }) {
  const { car } = F1, all = {}, list = [], lap = () => Math.max(1, car.lap + (car.lapOff || 0)), kmh = () => Math.round(car.v * 3.6);
  const paint = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = false; return t; };
  /* every: seconds between two drawings, 0: never again; range: metres from which it is worth it */
  const add = (name, w, h, level, every, range, draw) => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h; draw(g, w, h);
    const map = paint(c); all[name] = onTop(new THREE.MeshBasicMaterial({ map, color: new THREE.Color(level, level, level), toneMapped: false }));
    if (every) list.push({ name, every, range, wait: every * Math.random(), at: [], draw: () => { draw(g, w, h); map.needsUpdate = true; } });
  };
  const text = (g, s, x, y, size, fill, align = 'left', style = '800') => { g.font = `${style} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = fill; g.fillText(s, x, y); };
  const chevrons = (g, x, y, h, n, dir) => { for (let k = 0; k < n; k++) { const u = x + dir * k * h * 0.62; g.globalAlpha = (k + 1) / n; g.fillStyle = ORANGE; g.beginPath(); g.moveTo(u, y - h / 2); g.lineTo(u + dir * h * 0.3, y - h / 2); g.lineTo(u + dir * h * 0.75, y); g.lineTo(u + dir * h * 0.3, y + h / 2); g.lineTo(u, y + h / 2); g.lineTo(u + dir * h * 0.45, y); g.fill(); } g.globalAlpha = 1; };

  /* ---- big screens, 10 x 5.6 m: the lap with the car on it, speed, gear, lap time ---- */
  const xs = TR.C.map(p => p[0]), ys = TR.C.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  const onMap = p => [54 + (p[0] - x0) / size * 390, 370 - (p[1] - y0) / size * 390];
  let still = null;
  add('screen', 1024, 576, look.screens, 0.15, 700, (g, w, h) => {
    if (!still) {
      still = document.createElement('canvas'); still.width = w; still.height = h; const s = still.getContext('2d'), gr = s.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#081634'); gr.addColorStop(1, '#163a86'); s.fillStyle = gr; s.fillRect(0, 0, w, h); s.fillStyle = ORANGE; s.fillRect(0, h - 104, w, 104);
      s.lineJoin = 'round'; for (const [line, ink] of [[18, 'rgba(0,0,0,.45)'], [9, '#dfe6f2']]) { s.lineWidth = line; s.strokeStyle = ink; s.beginPath(); TR.C.forEach((p, i) => (i % 6 ? 0 : s.lineTo(...onMap(p)))); s.closePath(); s.stroke(); }
      text(s, '27', 54, 66, 104, '#fff', 'left', 'italic 800'); logo(s, 'vectrail', 300, 66, 52, '#9fb6e6');
      text(s, 'km/h', w - 44, 360, 64, '#9fb6e6', 'right', '700');
    }
    g.drawImage(still, 0, 0);
    const at = F1.where(), [mx, my] = onMap([at.x, at.y]); g.fillStyle = '#fff'; g.beginPath(); g.arc(mx, my, 20, 0, 7); g.fill(); g.fillStyle = ORANGE; g.beginPath(); g.arc(mx, my, 14, 0, 7); g.fill();
    text(g, kmh(), w - 40, 220, 270, '#fff', 'right'); text(g, 'GEAR ' + (car.gear || 'N'), 560, 360, 64, '#ffd27a', 'left', '700');
    text(g, 'LAP ' + lap(), 48, h - 50, 80, '#fff'); text(g, clock(car.lapT), w - 44, h - 50, 80, '#fff', 'right');
  });

  /* ---- timing tower, 2 x 17 m: the lap and the order; neighbours change places from lap to lap behind the page's car ---- */
  const order = [27, 4, 63, 16, 81, 1, 44, 14, 55, 23, 10, 31, 22, 18]; let known = 0;
  add('timing_tower', 128, 1088, look.screens, 0.5, 450, (g, w, h) => {
    if (known !== lap()) { known = lap(); const k = 1 + (known * 5) % 12; [order[k], order[k + 1]] = [order[k + 1], order[k]]; }
    g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h); g.fillStyle = ORANGE; g.fillRect(0, 0, w, 148); text(g, 'LAP', w / 2, 38, 58, '#fff', 'center'); text(g, known, w / 2, 100, 88, '#fff', 'center');
    order.forEach((n, k) => { const y = 188 + k * 66; if (!k) { g.fillStyle = NAVY; g.fillRect(0, y - 33, w, 66); } text(g, k + 1, 44, y, 46, '#8fa0bb', 'right', '700'); text(g, n, w - 8, y, 62, k ? '#ffd27a' : '#fff', 'right'); });
  });

  /* ---- the long boards ---- */
  const board = (g, w, h) => { g.fillStyle = NAVY; g.fillRect(0, 0, w, h); };
  add('bridge', 2048, 143, look.screens * 0.8, 0.15, 900, (g, w, h) => {   /* 40 x 2.8 m */
    board(g, w, h); text(g, NAME, w / 2, h / 2 + 5, 118, '#fff', 'center', 'italic 800'); chevrons(g, 520, h / 2, 74, 3, -1); chevrons(g, w - 520, h / 2, 74, 3, 1);
    text(g, 'SPEED TRAP', 36, h / 2 + 4, 58, '#9fb6e6', 'left', '700'); text(g, kmh(), w - 132, h / 2 + 5, 112, '#ffd27a', 'right'); text(g, 'km/h', w - 28, h / 2 + 20, 50, '#9fb6e6', 'right', '700');
  });
  add('start_gantry', 2048, 131, look.screens * 0.8, 0.15, 400, (g, w, h) => {   /* 29.6 x 1.9 m */
    board(g, w, h);
    if (F1.ending.on) {   /* the last lap: chequers on both sides of the word */
      const a = h / 4; for (let y = 0; y < 4; y++) for (let x = 0; x * a < w; x++) { g.fillStyle = (x + y) % 2 ? '#0a0b0f' : '#f2f2ee'; g.fillRect(x * a, y * a, a, a); }
      g.fillStyle = NAVY; g.fillRect(w / 2 - 260, 0, 520, h); return text(g, 'FINISH', w / 2, h / 2 + 5, 118, '#fff', 'center', 'italic 800');
    }
    text(g, NAME, w / 2, h / 2 + 5, 84, '#fff', 'center', 'italic 800'); logo(g, 'heliova', 432, h / 2, 66, '#dfe6f2'); logo(g, 'vectrail', w - 432, h / 2, 46, '#dfe6f2');
    text(g, 'LAP ' + lap(), 36, h / 2 + 5, 92, ORANGE); text(g, clock(car.lapT), w - 36, h / 2 + 5, 92, '#ffd27a', 'right');
  });

  /* ---- light panels of the marshals: red while the start lights are on, flashing green when the race begins. Then the track is clear and
     they only glow a little: a bright green panel draws the eye away from the car ---- */
  add('marshal_post', 64, 64, look.screens, 0.25, 600, (g, w, h) => {
    const red = F1.lights > 0, go = car.mode === 'race' && car.t < 6, off = (red || go) && Math.floor(performance.now() / 250) % 2;
    g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h); g.fillStyle = off ? '#0b1210' : red ? '#e02a1a' : go ? '#2f7350' : '#19352a';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 8 + 1, y * 8 + 1, 6, 6);
  });

  /* ---- the dome: a show of light in four scenes that take turns, one wiped over the other from the foot to the crown. The race comes first:
     the start lights, a green wave when they go out, a chequered flag when the car begins a new lap. The picture goes round the dome three
     times, so every scene has to fit together at its left and right edge ---- */
  const TAU = Math.PI * 2, SCENE = 7, WIPE = 0.9, BLUE = '#2458e6', PINK = '#b0288a', NIGHT = '#0a1244'; let now = 0;
  const night = (g, w, h, fill = NIGHT) => { g.fillStyle = fill; g.fillRect(0, 0, w, h); };
  const rings = (g, w, h, speed, n, inks) => { for (let k = 0; k < n; k++) { const u = now * speed + k / n, y = h * (1.25 - 1.5 * (u % 1)), long = h * 0.42 * 2 / n, gr = g.createLinearGradient(0, y, 0, y + long), ink = inks[(Math.floor(u) * n + n - k) % inks.length]; gr.addColorStop(0, ink); gr.addColorStop(0.3, ink); gr.addColorStop(1, ink + '00'); g.fillStyle = gr; g.fillRect(0, y, w, long); } };
  const scenes = [
    (g, w, h) => {   /* broad bands that run round the dome */
      night(g, w, h); const at = now * w / 5 % w, lean = y => y * 0.55 + 22 * Math.sin(y / h * 5 - now * 1.4);
      for (let k = -8; k < 5; k++) { g.fillStyle = [ORANGE, BLUE, PINK, BLUE][(k + 8) % 4]; g.beginPath(); for (let y = 0; y <= h; y += 16) g.lineTo(k * w / 4 + at + lean(y), y); for (let y = h; y >= 0; y -= 16) g.lineTo((k + 0.6) * w / 4 + at + lean(y), y); g.fill(); }
    },
    (g, w, h) => {   /* the number of the car between running arrows */
      night(g, w, h); const step = w / 6, at = now * step * 1.6 % step; g.lineWidth = 16; g.lineJoin = 'miter';
      for (const [y, dir, ink] of [[h * 0.26, 1, BLUE], [h * 0.9, -1, ORANGE]]) { g.strokeStyle = ink; for (let k = -1; k < 8; k++) { const x = (dir > 0 ? k * step + at : (k + 1) * step - at); g.beginPath(); g.moveTo(x - dir * 13, y - 24); g.lineTo(x + dir * 13, y); g.lineTo(x - dir * 13, y + 24); g.stroke(); } }
      text(g, '27', w / 2, h * 0.6, 190 + 10 * Math.sin(now * 5), '#fff', 'center', 'italic 800');
    },
    (g, w, h) => { night(g, w, h); rings(g, w, h, 0.42, 3, [ORANGE, BLUE, PINK]); },   /* rings of light that climb to the crown */
    (g, w, h) => {   /* bars that jump with the revs of the engine */
      night(g, w, h, '#070c2c'); const n = 12, rows = 14, revs = Math.min(1, Math.max(0.15, (car.rpm - 3500) / 8500));
      for (let c = 0; c < n; c++) { const high = rows * revs * (0.66 + 0.22 * Math.sin(now * 7 + c * 2.1) + 0.12 * Math.sin(now * 13 + c * 4.7)); for (let q = 0; q < high; q++) { g.fillStyle = q > 9 ? ORANGE : q > 5 ? PINK : BLUE; g.fillRect(c * w / n + 4, h - (q + 1) * h / rows + 4, w / n - 8, h / rows - 8); } }
    }];
  const lights = (g, w, h) => { night(g, w, h, '#14040a'); for (let k = 0; k < 5; k++) for (const y of [h * 0.5, h * 0.72]) { g.fillStyle = F1.lights > k ? '#ff2414' : '#34090d'; g.beginPath(); g.arc((k + 0.5) * w / 5, y, w * 0.08, 0, TAU); g.fill(); } };
  const flag = (g, w, h) => {   /* the cloth waves: narrow strips, each a little higher or lower and lighter or darker than its neighbour */
    const n = 8, a = w / n, strip = 6; for (let x = 0; x < w; x += strip) { const u = x / w * TAU * 2 - now * 6, dy = 16 * Math.sin(u), l = Math.round(205 + 50 * Math.cos(u)), light = `rgb(${l},${l},${l})`, c = Math.floor(x / a); for (let q = -1; q <= n; q++) { g.fillStyle = (q + c) % 2 ? light : '#080a12'; g.fillRect(x, q * a + dy, strip, a + 1); } }
  };
  add('dome', 384, 384, look.show, 0.05, 4000, (g, w, h) => {
    if (F1.lights > 0) return lights(g, w, h);
    if (car.mode === 'race' && car.t < 3.5) { night(g, w, h, '#062a1c'); return rings(g, w, h, 1.1, 3, ['#2fbf78']); }
    if ((car.mode === 'race' && car.lap > 1 && car.lapT < 8) || F1.ending.line >= 0) return flag(g, w, h);
    const k = Math.floor(now / SCENE), q = (now - k * SCENE - (SCENE - WIPE)) / WIPE; scenes[k % scenes.length](g, w, h); if (q <= 0) return;
    const y = h * (1 - q); g.save(); g.beginPath(); g.rect(0, y, w, h); g.clip(); scenes[(k + 1) % scenes.length](g, w, h); g.restore(); g.fillStyle = '#fff'; g.fillRect(0, y - 5, w, 10);
  });
  const show = all.dome; show.map.wrapS = THREE.RepeatWrapping; show.map.repeat.set(3, 1); show.polygonOffset = false;   /* the middle of the second copy faces the start straight */
  list.find(s => s.name === 'dome').high = true;   /* it can be seen in Eras too */

  return {
    materials: all, show,
    /* where a screen stands: positions of its copies */
    stand(name, at) { const s = list.find(q => q.name === name); if (s) s.at = at; },
    places: name => list.find(q => q.name === name).at,   /* for the tests */
    update(dt, camera) {
      if (!F1.reduce) now += dt;
      const { x, y, z } = camera.position, m = camera.matrixWorld.elements;
      /* near enough and not behind the camera; with some room, because a screen is large */
      const seen = (s, p) => { const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, y, dz); return far < s.range && -(dx * m[8] - y * m[9] + dz * m[10]) > far * 0.25 - 80; };
      let next = null;
      for (const s of list) { s.wait += dt; if (s.wait >= s.every && (y < 200 || s.high) && (!next || s.wait / s.every > next.wait / next.every) && s.at.some(p => seen(s, p))) next = s; }
      if (next) { next.wait = 0; next.draw(); }
    }
  };
}

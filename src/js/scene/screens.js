import * as THREE from 'three';
import { onTop } from './util.js';

/* ---------- live pictures on the screens around the track ----------
   Big screens, the timing tower, the boards of the start gantry and of the bridges, the light panels of the marshals and the dome. The
   numbers are those of the page's car (F1.car), so the circuit tells the same story as the dashboard. A picture is drawn again only
   when somebody can read it, a few times a second, and never two in one frame. One material per name, named as the model that wears it.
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
    board(g, w, h); text(g, NAME, w / 2, h / 2 + 5, 84, '#fff', 'center', 'italic 800'); logo(g, 'heliova', 432, h / 2, 66, '#dfe6f2'); logo(g, 'vectrail', w - 432, h / 2, 46, '#dfe6f2');
    text(g, 'LAP ' + lap(), 36, h / 2 + 5, 92, ORANGE); text(g, clock(car.lapT), w - 36, h / 2 + 5, 92, '#ffd27a', 'right');
  });

  /* ---- light panels of the marshals: red while the start lights are on, flashing green when the race begins, then green ---- */
  add('marshal_post', 64, 64, look.screens, 0.25, 600, (g, w, h) => {
    const red = F1.lights > 0, go = car.mode === 'race' && car.t < 12, off = (red || go) && Math.floor(performance.now() / 250) % 2;
    g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h); g.fillStyle = off ? '#0b1210' : red ? '#ff2414' : '#16c45a';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 8 + 1, y * 8 + 1, 6, 6);
  });

  /* ---- the dome: slow bands of light with the number of the car, moved by update() ---- */
  add('dome', 2048, 512, look.show, 0, 0, (g, w, h) => {
    g.fillStyle = '#0a1040'; g.fillRect(0, 0, w, h); g.filter = 'blur(9px)';
    const bands = 8, wave = y => 46 * Math.sin(y / h * 5) + y * 0.5;
    for (let k = -2; k < bands + 1; k++) { g.fillStyle = ['#ff5a1f', '#2a62ff', '#b0288a', '#143a86'][(k + 8) % 4]; g.beginPath(); for (let y = 0; y <= h; y += 8) g.lineTo(k * w / bands + wave(y), y); for (let y = h; y >= 0; y -= 8) g.lineTo((k + 0.5) * w / bands + wave(y), y); g.fill(); }
    g.filter = 'none'; const x = w / 2, y = h * 0.6; g.fillStyle = 'rgba(8,14,52,.8)'; g.beginPath(); g.ellipse(x, y, 330, 170, 0, 0, 7); g.fill(); text(g, '27', x, y + 8, 300, '#fff', 'center', 'italic 800');
  });
  const show = all.dome; show.map.wrapS = THREE.RepeatWrapping; show.map.repeat.set(2, 1); show.polygonOffset = false;

  return {
    materials: all, show,
    /* where a screen stands: positions of its copies */
    stand(name, at) { const s = list.find(q => q.name === name); if (s) s.at = at; },
    update(dt, camera) {
      if (!F1.reduce) show.map.offset.x = (show.map.offset.x + dt * 0.006) % 1;
      let next = null;
      for (const s of list) { s.wait += dt; if (s.wait >= s.every && (!next || s.wait / s.every > next.wait / next.every) && s.at.some(p => (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2 < s.range ** 2)) next = s; }
      if (next && camera.position.y < 200) { next.wait = 0; next.draw(); }
    }
  };
}

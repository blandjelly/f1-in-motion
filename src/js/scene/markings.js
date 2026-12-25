import * as THREE from 'three';
import { WIDE } from './wear.js';
import { GRID } from './env-layout.js';

/* ---------- what is painted on the ground ----------
   The start (grid, start line, chequered band, the circuit's name), the painted run-off of the corners, the lines of the pit
   exit and the line of Straight Mode. Everything is one mesh with one picture atlas, so it costs a single draw: patches that
   follow the track, each showing a piece of the atlas, never two on top of each other at the same height. Places are s, metres
   along the centre line from the start line, and o, metres to the left of the centre line. */
const S = 2048, PAD = 8;
const NAVY = '#12285c', ORANGE = '#e2571c', WHITE = '#cfcfca', YELLOW = '#e3a81c';
const ROAD = 0.004, PIT = 0.008, RUNOFF = -0.008;   /* 4 mm above what each lies on */
const BRANDS = ['HELIOVA', 'VECTRAIL', 'NIMBRYX', 'TORVANE', 'IN MOTION'];
const F1 = window.F1;

/* ---- the picture: every entry of the result is [x, y, width, height] in pixels from the top left ---- */
function drawAtlas(aniso) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), glyphs = [];
  const text = (s, x, y, w, h, colour = WHITE) => {   /* capitals that fill the box */
    g.save(); g.font = 'italic 800 200px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const m = g.measureText(s), l = m.actualBoundingBoxLeft, wide = l + m.actualBoundingBoxRight, up = m.actualBoundingBoxAscent;
    g.translate(x, y + h); g.scale(w / wide, h / up); g.fillStyle = colour; g.fillText(s, l, 0); g.restore();
  };
  const fill = (colour, x, y, w, h) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  /* a picture with its own background, and the same colour around it */
  const panel = (x, y, w, h, colour = NAVY) => { fill(colour, x - PAD, y - PAD, w + 2 * PAD, h + 2 * PAD); return [x, y, w, h]; };
  /* white shapes on nothing */
  const glyph = (x, y, w, h) => { glyphs.push([x - PAD, y - PAD, w + 2 * PAD, h + 2 * PAD]); return [x, y, w, h]; };
  const chevron = (x, y, w, h, t, colour) => { g.fillStyle = colour; g.beginPath(); g.moveTo(x, y); g.lineTo(x + t, y); g.lineTo(x + w, y + h / 2); g.lineTo(x + t, y + h); g.lineTo(x, y + h); g.lineTo(x + w - t, y + h / 2); g.closePath(); g.fill(); };

  const A = {};
  [['white', WHITE], ['navy', NAVY], ['orange', ORANGE], ['yellow', YELLOW]].forEach(([name, colour], k) => { A[name] = panel(8 + k * 80, 8, 48, 48, colour); });

  /* the circuit's name, between two orange ends */
  A.title = panel(8, 80, 2032, 272);
  for (const [x, w] of [[8, 190], [1850, 190]]) { fill(ORANGE, x, 80, w, 272); for (let k = 0; k < 2; k++) chevron(x + 34 + k * 62, 136, 80, 160, 36, WHITE); }
  text('IN MOTION NIGHT CIRCUIT', 250, 126, 1548, 180);

  A.brands = BRANDS.map((name, k) => {
    const x = 8 + (k % 2) * 1024, y = 376 + (k >> 1) * 216, p = panel(x, y, 1000, 192);
    chevron(x + 44, y + 40, 76, 112, 34, ORANGE); chevron(x + 104, y + 40, 76, 112, 34, ORANGE);
    text(name, x + 232, y + 36, 724, 120);
    return p;
  });
  A.straight = glyph(1032, 808, 1000, 192); text('STRAIGHT MODE', 1044, 820, 976, 168);

  A.grid = Array.from({ length: GRID.count }, (_, k) => {
    const x = 16 + (k % 10) * 120, y = 1032 + Math.floor(k / 10) * 216, p = glyph(x, y, 96, 192), n = String(k + 1);
    text(n, x + (n.length > 1 ? 4 : n === '1' ? 30 : 16), y + 8, n.length > 1 ? 88 : n === '1' ? 36 : 64, 176);
    return p;
  });
  A.turns = Array.from({ length: 13 }, (_, k) => {
    const x = 16 + k * 152, y = 1464, p = glyph(x, y, 128, 128), n = 'T' + (k + 1);
    text(n, x + (k < 9 ? 14 : 4), y + 4, k < 9 ? 100 : 120, 120);
    return p;
  });

  /* the chequered band: 27 by 3 squares */
  A.chequer = panel(8, 1624, 864, 96, '#17181b');
  for (let i = 0; i < 27; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2 === 0) fill(WHITE, 8 + i * 32, 1624 + k * 32, 32, 32);
  /* an arrow that points up, on navy */
  A.chevron = panel(896, 1624, 256, 320);
  g.fillStyle = WHITE; g.beginPath(); for (const [x, y] of [[0, 190], [128, 20], [256, 190], [256, 300], [128, 130], [0, 300]]) g.lineTo(896 + x, 1624 + y); g.fill();
  /* slanting stripes that repeat along the road */
  A.hatch = glyph(1184, 1624, 256, 256);
  g.save(); g.beginPath(); g.rect(1176, 1624, 272, 256); g.clip(); g.fillStyle = WHITE;
  for (let k = -3; k < 4; k++) { const y = 1624 + k * 128; g.beginPath(); g.moveTo(1176, y); g.lineTo(1448, y + 272); g.lineTo(1448, y + 320); g.lineTo(1176, y + 48); g.fill(); }
  g.restore();
  A.pitExit = glyph(1480, 1624, 540, 200); text('PIT EXIT', 1492, 1636, 516, 176);

  /* where the white shapes are see-through they are still white, or the smaller mipmaps would give them a dark rim */
  const data = g.getImageData(0, 0, S, S).data;
  for (const [x0, y0, w, h] of glyphs) for (let y = y0; y < y0 + h; y++) for (let i = (y * S + x0) * 4, e = i + w * 4; i < e; i += 4) if (data[i + 3] < 255) { data[i] = 207; data[i + 1] = 207; data[i + 2] = 202; }
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), S, S, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = aniso; map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  return { map, A };
}

export function buildMarkings(scene, TR, { T, kit, circuit, aniso }) {
  const { C, N, nrm, kapC, stepC, pit } = TR, lap = N * stepC, { map, A } = drawAtlas(aniso);
  const pos = [], uv = [], wear = [], normal = [], idx = [];
  const wrap = i => ((i % N) + N) % N;
  const at = (f, s) => { const u = s / stepC, i = Math.floor(u), k = u - i; return f(wrap(i)) * (1 - k) + f(wrap(i + 1)) * k; };
  const wallL = s => at(circuit.wallL, s), wallR = s => at(circuit.wallR, s), value = (o, s) => (typeof o === 'function' ? o(s) : o);

  /* a patch from s0 to s1 between o0 (right) and o1 (left), numbers or functions of s, that shows the picture `pic`:
     how 'drive': read by the driver, its top ahead; 'side': read from the right of the road, its top away from there;
     otherwise one colour. walls: it ends before them, and where less than half a metre of it is left (a line: less than nearly all of it) it is left out */
  function patch(s0, s1, o0, o1, y, pic, how, walls) {
    const n = Math.max(1, Math.ceil((s1 - s0) / 1.9)), [px, py, pw, ph] = pic;
    let joined = false;
    for (let k = 0; k <= n; k++) {
      const s = s0 + (s1 - s0) * k / n, a = value(o0, s), b = value(o1, s), lo = walls ? Math.max(a, wallR(s) + 0.15) : a, hi = walls ? Math.min(b, wallL(s) - 0.15) : b;
      if (hi - lo < (walls ? Math.min(0.5, (b - a) * 0.9) : 0.01)) { joined = false; continue; }
      const u = s / stepC, i = Math.floor(u), f = u - i, p = C[wrap(i)], q = C[wrap(i + 1)], m = nrm[wrap(i)], w = nrm[wrap(i + 1)];
      for (const o of [lo, hi]) {
        pos.push(p[0] + (q[0] - p[0]) * f + (m[0] + (w[0] - m[0]) * f) * o, y, -(p[1] + (q[1] - p[1]) * f + (m[1] + (w[1] - m[1]) * f) * o));
        const fo = (o - a) / (b - a), fs = k / n, x = how === 'drive' ? 1 - fo : how === 'side' ? fs : 0.5, z = how === 'drive' ? 1 - fs : how === 'side' ? 1 - fo : 0.5;
        uv.push((px + x * pw) / S, (py + z * ph) / S);
        wear.push(o / WIDE + 0.5, s / lap); normal.push(0, 1, 0);
      }
      if (joined) { const v = pos.length / 3 - 4; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
      joined = true;
    }
  }
  /* what has its place already: nothing else is painted there */
  const taken = [], free = (s0, s1, o0, o1) => !taken.some(([a, b, c, d]) => o0 < d && o1 > c && [-lap, 0, lap].some(l => s0 + l < b && s1 + l > a));
  const claim = (s0, s1, o0, o1) => free(s0, s1, o0, o1) && taken.push([s0, s1, o0, o1]);
  /* a band on one side of the road: from a to b metres away from the centre line */
  const band = (s0, s1, side, a, b, pic, how, walls = true, y = RUNOFF) => patch(s0, s1, side > 0 ? a : -b, side > 0 ? b : -a, y, pic, how, walls);

  /* ---- kerbs and corners, found as circuit.js finds them ---- */
  const curved = Array.from({ length: N }, (_, i) => Math.abs(kapC[i]) > 1 / 260);
  const nearCurve = curved.map((_, i) => { for (let k = -7; k <= 7; k++) if (curved[wrap(i + k)]) return true; return false; });
  const kerbs = [], corners = [];
  for (let i = 0; i < N; i++) {
    if (nearCurve[i] && !nearCurve[wrap(i - 1)]) { let e = i; while (nearCurve[wrap(e + 1)]) e++; kerbs.push([i * stepC, e * stepC]); }
    const sign = Math.sign(kapC[i]);
    if (curved[i] && !(curved[wrap(i - 1)] && Math.sign(kapC[wrap(i - 1)]) === sign)) {
      let e = i, apex = i;
      while (curved[wrap(e + 1)] && Math.sign(kapC[wrap(e + 1)]) === sign && e < i + N) { e++; if (Math.abs(kapC[wrap(e)]) > Math.abs(kapC[wrap(apex)])) apex = e; }
      corners.push({ s0: i * stepC, s1: e * stepC, apex: apex * stepC, out: -sign, R: 1 / Math.abs(kapC[wrap(apex)]) });
    }
  }

  /* ---- the start: the grid ---- */
  const HALF = GRID.width / 2, LINE = 0.12;
  for (let k = 0; k < GRID.count; k++) {
    const { s, o } = GRID.slot(k), side = Math.sign(o);
    patch(s, s + LINE, o - HALF, o + HALF, ROAD, A.white);
    for (const e of [o - HALF, o + HALF - LINE]) patch(s - 1.5, s, e, e + LINE, ROAD, A.white);
    /* where the front wheel belongs, out towards the edge */
    band(s - 1.35, s - 1.17, side, Math.abs(o) + HALF, Math.min(6.7, Math.abs(o) + HALF + 0.75), A.yellow, null, false, ROAD);
    /* the number, beside the box towards the middle of the road */
    const mid = o - side * (HALF + 0.7);
    patch(s - 2, s + 0.1, mid - 0.52, mid + 0.52, ROAD, A.grid[k], 'drive');
  }
  /* the start line, and the chequered band behind it */
  patch(-0.25, 0.25, -6.75, 6.75, ROAD, A.white);
  patch(1.1, 2.6, -6.75, 6.75, ROAD, A.chequer, 'drive');

  /* ---- the start straight: coloured strips beside the road and the circuit's name ---- */
  const first = kerbs.length ? Math.min(...kerbs.map(k => k[0])) : 400, last = kerbs.length ? Math.max(...kerbs.map(k => k[1])) - lap : -200;
  const pitFrom = pit.from * stepC, pitTo = pit.to * stepC, pitLeft = s => at(j => pit.left(j), s), pitRight = s => at(j => pit.right(j), s);
  let pitNear = pitFrom; while (pitNear < pitTo && pitLeft(pitNear) <= -13) pitNear += 1;   /* where the hatched area begins */
  const strips = (s0, s1, side) => {
    if (s1 - s0 < 2) return;
    band(s0, s1, side, 7.05, 8.5, A.navy); band(s0, s1, side, 8.5, 8.66, A.white); band(s0, s1, side, 8.66, 9.0, A.orange);
    claim(s0, s1, side > 0 ? 7 : -9.5, side > 0 ? 9.5 : -7);
  };
  strips(last, first, 1); strips(last, Math.min(first, pitNear - 1), -1); strips(pitTo, first, -1);
  for (const [s, side] of [[-52, 1], [-52, -1], [92, 1], [92, -1], [236, 1]]) {
    const len = 36, a = 11.2, b = 15.8;
    claim(s, s + len, side > 0 ? a : -b, side > 0 ? b : -a);
    band(s, s + len, side, a, b, A.title, 'side');
  }

  /* ---- Straight Mode: a line where it opens, and its name behind the line ---- */
  if (F1.longStraight) {
    const s = TR.at(F1.longStraight.s0).i * stepC;
    patch(s, s + 0.4, -6.75, 6.75, ROAD, A.white); patch(s + 0.7, s + 1.1, -6.75, 6.75, ROAD, A.orange);
    patch(s + 4, s + 9, -4.6, 4.6, ROAD, A.straight, 'drive');
  }

  /* ---- the pit exit ---- */
  {
    const wide = s => pitLeft(s) - pitRight(s), edge = (s0, s1, o0, o1) => patch(s0, s1, o0, o1, PIT, A.white);
    /* where `ok` holds, in pieces */
    const where = (ok, draw) => { let from = null; for (let s = pitFrom; s <= pitTo + 0.5; s += 1) { const yes = s <= pitTo && ok(s); if (yes && from === null) from = s; if (!yes && from !== null) { if (s - 1 - from > 1) draw(from, s - 1); from = null; } } };
    where(s => wide(s) > 0.8, (a, b) => edge(a, b, pitRight, s => pitRight(s) + 0.2));
    where(s => wide(s) > 0.8 && pitLeft(s) < -7.1, (a, b) => edge(a, b, s => pitLeft(s) - 0.2, pitLeft));
    /* between the road and the pit exit, where no wall stands between them: stripes, 3 m a piece */
    where(s => pitLeft(s) < -7.4 && pitLeft(s) > -13, (a, b) => {
      for (let s = a; s < b - 1; s += 3) patch(s, Math.min(b, s + 3), x => pitLeft(x) + 0.12, -7.1, RUNOFF, A.hatch, 'drive');
      claim(a, b, -13, -7);
    });
    /* the road's own edge line stops where the pit lane joins (wear.js): solid beside the exit road, broken where the two merge */
    for (let s = (pit.from - 6) * stepC, end = (pit.to + 4) * stepC; s < end - 0.1; s += 3) {
      const merging = s >= pitFrom && s < pitTo && pitLeft(s) >= -7.1 && pitRight(s) < -8;
      patch(s, Math.min(end, s + (merging ? 1.6 : 3)), -6.95, -6.75, PIT, A.white);
    }
    /* the end of the speed limit, and the name of the road */
    patch(pitFrom + 1, pitFrom + 1.6, pitRight(pitFrom + 1) + 0.25, pitLeft(pitFrom + 1) - 0.25, PIT, A.white);
    const s = pitFrom + 18, mid = (pitLeft(s + 4) + pitRight(s + 4)) / 2;
    patch(s, s + 8, mid - 3, mid + 3, PIT, A.pitExit, 'drive');
    claim(pitFrom, pitTo, -34, -13);
  }

  /* ---- the corners: navy behind the kerbs with an orange edge, and lines of the same further along the exits ---- */
  for (const [a, b] of kerbs) for (const side of [1, -1]) {
    if (!claim(a, b, side > 0 ? 8.6 : -10.6, side > 0 ? 10.6 : -8.6)) continue;
    band(a, b, side, 8.6, 10.25, A.navy); band(a, b, side, 10.25, 10.55, A.orange);
  }
  /* outside the slow corners arrows that show the way */
  corners.forEach(({ apex, out, R }) => {
    if (R > 62) return;
    for (let k = 0; k < 4; k++) {
      const s = apex - 17 + k * 8.5, a = 11.3, b = 15.3;
      if (claim(s, s + 5.5, out > 0 ? a : -b, out > 0 ? b : -a)) band(s, s + 5.5, out, a, b, A.chevron, 'drive');
    }
  });
  /* the number of each corner where it begins, on the outside */
  corners.forEach(({ s0, out }, k) => {
    const s = s0 - 9, a = 11.4, b = 14.4;
    if (k < A.turns.length && claim(s, s + 4.6, out > 0 ? a : -b, out > 0 ? b : -a) && Math.abs(out > 0 ? wallL(s) : wallR(s)) > b) band(s, s + 4.6, out, a, b, A.turns[k], 'drive');
  });

  /* ---- the names of the sponsors: large, few, where a camera looks. [s, length, side, from, to, brand, how] ---- */
  for (const [s, len, side, a, b, brand, how] of [
    [1046, 8, 1, 11, 18.5, 0, 'drive'], [1104, 8, -1, 11, 18.5, 1, 'drive'], [1150, 26, 1, 11.2, 16.2, 4, 'side'],
    [1286, 26, 1, 11.2, 16.2, 3, 'side'], [1360, 26, 1, 11.2, 16.2, 1, 'side'], [1430, 26, 1, 11.2, 16.2, 0, 'side'],
    [640, 26, 1, 11.2, 16.2, 2, 'side'], [1720, 26, 1, 11.2, 16.2, 0, 'side'], [2420, 26, -1, 11.2, 16.2, 3, 'side'], [3300, 26, -1, 11.2, 16.2, 4, 'side']
  ]) {
    const o0 = side > 0 ? a : -b, o1 = side > 0 ? b : -a;
    let room = true; for (let x = s; x <= s + len; x += 2) if (side > 0 ? wallL(x) < b : wallR(x) > -b) room = false;
    if (room && claim(s, s + len, o0, o1)) patch(s, s + len, o0, o1, RUNOFF, A.brands[brand], how);
  }

  const geometry = new THREE.BufferGeometry();
  for (const [name, array, size] of [['position', pos, 3], ['normal', normal, 3], ['uv', uv, 2], ['wear', wear, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(array, size));
  geometry.setIndex(idx);
  const mesh = new THREE.Mesh(geometry, kit.paint(map, T)); mesh.receiveShadow = true;
  scene.add(mesh);
}

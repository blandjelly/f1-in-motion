import * as THREE from 'three';
import { clamp, makeRnd } from './util.js';
import { BLOCKS } from './env-layout.js';

/* ---------- what lies between the track and the skyline, seen from above in Eras ----------
   Streets, a ring road on either side of the circuit, and blocks: car parks, low roofs, parks and yards. All of it is flat, one mesh with
   one picture that glows by itself, so it costs a single draw. From the track the walls hide it, apart from its far lights.
   level: brightness of the picture */
export function buildGround(TR, { aniso, level }) {
  const { C } = TR, { size, street, turn, centre: [cx, cy], reach, clear } = BLOCKS, rnd = makeRnd(57);
  const cos = Math.cos(turn), sin = Math.sin(turn), pos = [], uv = [], col = [], idx = [];
  const near = C.filter((_, i) => i % 4 === 0), away = (x, y) => { let m = 1e9; for (const p of near) m = Math.min(m, (p[0] - x) ** 2 + (p[1] - y) ** 2); return Math.sqrt(m); };
  /* corners in order around the quad, on the map, with their places in the picture (0..1 from the top left) */
  const quad = (corners, places, h, lit = 1) => { const n = pos.length / 3; corners.forEach(([x, y], k) => { pos.push(x, h, -y); uv.push(places[k][0], places[k][1]); col.push(lit, lit, lit); }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const map = (u, v) => [cx + u * cos - v * sin, cy + u * sin + v * cos];

  /* ---- the picture: 2 x 2 blocks on the left, the street on the right ---- */
  const S = 2048, B = 768, SW = 180, SL = 512, PX = B / (size - street), c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), any = list => list[Math.floor(rnd() * list.length)];
  const lamp = (x, y, r, colour, a) => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, `rgba(${colour},${a})`); l.addColorStop(0.25, `rgba(${colour},${a * 0.4})`); l.addColorStop(1, `rgba(${colour},0)`); g.fillStyle = l; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  const WARM = '255,190,112', WHITE = '232,238,255', cell = (k, base, draw) => { g.save(); g.translate((k % 2) * B, (k >> 1) * B); g.beginPath(); g.rect(0, 0, B, B); g.clip(); g.fillStyle = base; g.fillRect(0, 0, B, B); draw(); g.restore(); };
  g.fillStyle = '#05070a'; g.fillRect(0, 0, S, S);
  cell(0, '#101218', () => {   /* car park */
    const cars = ['#5b6068', '#22262e', '#8d9299', '#39404b', '#4a2320', '#24324f'];
    for (let y = 50; y < B - 60; y += 96) for (let x = 40; x < B - 50; x += 17) { g.fillStyle = '#2b2f37'; g.fillRect(x, y, 1, 64); if (rnd() < 0.78) { g.fillStyle = any(cars); g.fillRect(x + 4, y + 3, 10, 26); } if (rnd() < 0.7) { g.fillStyle = any(cars); g.fillRect(x + 4, y + 35, 10, 26); } }
    for (let y = 34; y < B; y += 192) for (let x = 90; x < B; x += 196) lamp(x, y, 130, WHITE, 0.5);
  });
  cell(1, '#0a0c11', () => {   /* low roofs around lit yards */
    for (let y = 24; y < B - 90; y += 150) for (let x = 24; x < B - 90;) {
      const w = 70 + rnd() * 120, h = 90 + rnd() * 34; if (x + w > B - 16) break;
      lamp(x + w / 2, y + h + 12, 80, WARM, 0.35);
      g.fillStyle = any(['#171b23', '#1c212b', '#13161d', '#20242c']); g.fillRect(x, y, w, h); g.strokeStyle = '#2f3643'; g.lineWidth = 2; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
      for (let k = 0; k < 3; k++) { g.fillStyle = rnd() < 0.3 ? 'rgba(255,214,150,.7)' : '#0b0d12'; g.fillRect(x + 12 + rnd() * (w - 34), y + 12 + rnd() * (h - 34), 8 + rnd() * 14, 7 + rnd() * 9); }
      x += w + 16;
    }
  });
  cell(2, '#0a130f', () => {   /* park */
    g.strokeStyle = '#2a2b2a'; g.lineWidth = 11; for (const [a, b, r] of [[0, 0.3, 0.52], [1, 0.8, 0.6], [0.5, 0.5, 0.2]]) { g.beginPath(); g.arc(a * B, b * B, r * B, 0, 7); g.stroke(); for (let t = 0; t < 6.28; t += 0.2 / r * 0.5) lamp(a * B + Math.cos(t) * r * B, b * B + Math.sin(t) * r * B, 34, WARM, 0.55); }
    g.fillStyle = '#0b1826'; g.beginPath(); g.ellipse(B * 0.5, B * 0.5, 104, 86, 0.4, 0, 7); g.fill();
    for (let k = 0; k < 240; k++) { const x = rnd() * B, y = rnd() * B, r = 7 + rnd() * 13; if (Math.hypot(x - B / 2, y - B / 2) < 130) continue; g.fillStyle = any(['#12231a', '#16291d', '#0d1a14']); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });
  cell(3, '#0e1015', () => {   /* yard with lorries, tents and coloured light */
    for (let k = 0; k < 9; k++) lamp(80 + rnd() * (B - 160), 80 + rnd() * (B - 160), 190, any([WARM, WHITE, WHITE, '90,130,255', '255,96,40']), 0.42);
    for (let y = 40; y < B - 60; y += 104) for (let x = 30; x < B - 70; x += 48) { if (rnd() < 0.3) continue; g.fillStyle = any(['#343a46', '#59606d', '#1a2c55', '#6d3219', '#23272f']); if (rnd() < 0.7) g.fillRect(x, y, 17, 78); else { g.fillRect(x, y, 40, 40); g.strokeStyle = '#0c0e13'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40, y + 40); g.moveTo(x + 40, y); g.lineTo(x, y + 40); g.stroke(); } }
  });
  {   /* 75 m of a street: lamps on both sides, lanes, and traffic: white lights one way, red ones the other */
    g.save(); g.translate(S - SW - 40, 0); g.beginPath(); g.rect(0, 0, SW, SL); g.clip(); g.fillStyle = '#12141a'; g.fillRect(0, 0, SW, SL);
    g.fillStyle = '#1c1f27'; g.fillRect(0, 0, 26, SL); g.fillRect(SW - 26, 0, 26, SL); g.fillStyle = '#5c5f66'; for (let y = 0; y < SL; y += 64) for (const x of [58, SW - 60]) g.fillRect(x, y + 12, 2, 30); g.fillRect(SW / 2 - 2, 0, 1.5, SL); g.fillRect(SW / 2 + 2, 0, 1.5, SL);
    for (let y = SL / 6; y < SL; y += SL / 3) for (const x of [24, SW - 24]) lamp(x, y, 104, WARM, 0.75);
    for (let k = 0; k < 7; k++) { const y = 20 + rnd() * (SL - 40), up = k % 2, x = up ? 104 + (k % 4 === 1 ? 0 : 30) : 40 + (k % 4 ? 0 : 28); for (const d of [0, 7]) lamp(x + d, y, 9, up ? '255,40,24' : WHITE, 1); }
    g.restore();
  }
  const road = [[S - SW - 40, 0], [S - 40, 0], [S - 40, SL], [S - SW - 40, SL]].map(([x, y]) => [x / S, y / S]);

  /* ---- blocks and the streets between them ---- */
  const n = Math.ceil(reach / size), half = (size - street) / 2, inset = 3 / S;
  const block = (u, v, r, kind, at, flip, lit) => {   /* a block that touches the clear strip along the track gives way in quarters */
    const [x, y] = map(u, v), d = away(x, y);
    if (d < clear + r * 1.42) { if (r > half / 3) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) block(u + (a - 0.5) * r, v + (b - 0.5) * r, r / 2, kind, [at[0] + a * at[2] / 2, at[1] + b * at[2] / 2, at[2] / 2], flip, lit); return; }
    const x0 = (kind % 2) * B / S, y0 = (kind >> 1) * B / S, place = (a, b) => { let p = at[0] + a * at[2], q = at[1] + b * at[2]; if (flip & 1) p = 1 - p; if (flip & 2) q = 1 - q; if (flip & 4) [p, q] = [q, p]; return [clamp(x0 + p * B / S, x0 + inset, x0 + B / S - inset), clamp(y0 + q * B / S, y0 + inset, y0 + B / S - inset)]; };
    quad([map(u - r, v - r), map(u + r, v - r), map(u + r, v + r), map(u - r, v + r)], [place(0, 0), place(1, 0), place(1, 1), place(0, 1)], 0.05, lit);
  };
  const lane = (u0, v0, u1, v1, lit) => { const [x, y] = map((u0 + u1) / 2, (v0 + v1) / 2); if (away(x, y) < clear + 8) return; const l = Math.hypot(u1 - u0, v1 - v0), a = (v0 - v1) / l * street / 2, b = (u1 - u0) / l * street / 2; quad([map(u0 - a, v0 - b), map(u0 + a, v0 + b), map(u1 + a, v1 + b), map(u1 - a, v1 - b)], [road[1], road[0], road[3], road[2]], 0.05, lit); }, bright = k => (k % 3 ? 0.38 + rnd() * 0.12 : 1);   /* every third street is an avenue */
  const rows = Array.from({ length: 2 * n + 1 }, (_, k) => bright(k)), columns = rows.map((_, k) => bright(k + 1));
  for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) {
    const u = i * size, v = k * size; if (Math.hypot(u, v) > reach) continue;
    block(u, v, half, any([0, 1, 1, 1, 2, 3]), [0, 0, 1], Math.floor(rnd() * 8), 0.65 + rnd() * 0.35);
    for (const s of [-0.5, 0]) lane(u - size / 2, v + s * size, u - size / 2, v + (s + 0.5) * size, columns[i + n]);   /* these run through the crossings */
    for (const s of [-1, 0]) lane(u + s * half, v - size / 2, u + (s + 1) * half, v - size / 2, rows[k + n]);
  }

  /* ---- the ring roads: lines at the same distance from the track, found on a grid of distances ---- */
  {
    const step = 12, xs = C.map(p => p[0]), ys = C.map(p => p[1]), pad = clear + 40, x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.ceil((Math.max(...xs) + pad - x0) / step), h = Math.ceil((Math.max(...ys) + pad - y0) / step);
    const D = Array.from({ length: h + 1 }, (_, j) => Array.from({ length: w + 1 }, (_, i) => away(x0 + i * step, y0 + j * step) - clear)), next = new Map(), at = new Map();
    /* an edge of the grid that the line crosses: its name and the point */
    const cross = (i, j, di, dj) => { const a = D[j][i], b = D[j + dj][i + di]; if (a > 0 === b > 0) return null; const id = `${i} ${j} ${di}`; at.set(id, [x0 + (i + di * a / (a - b)) * step, y0 + (j + dj * a / (a - b)) * step]); return id; };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = [cross(i, j, 1, 0), cross(i + 1, j, 0, 1), cross(i, j + 1, 1, 0), cross(i, j, 0, 1)].filter(Boolean); for (let k = 0; k + 1 < e.length; k += 2) for (const [a, b] of [[e[k], e[k + 1]], [e[k + 1], e[k]]]) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); } }
    while (next.size) {
      let id = next.keys().next().value; const line = [];
      while (id) { line.push(at.get(id)); const to = (next.get(id) || []).find(k => next.has(k)); next.delete(id); id = to && next.has(to) ? to : null; }
      if (line.length < 12) continue;
      const m = line.length; let P = line; for (let r = 0; r < 8; r++) P = P.map((p, k) => [0, 1].map(q => (P[(k - 1 + m) % m][q] + 2 * p[q] + P[(k + 1) % m][q]) / 4));
      const side = P.map((p, k) => { const a = P[(k - 1 + m) % m], b = P[(k + 1) % m], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * street / 2, (b[0] - a[0]) / l * street / 2]; });
      let gone = 0;
      for (let k = 0; k < m; k++) {
        const b = (k + 1) % m, e = (q, s) => [P[q][0] + side[q][0] * s, P[q][1] + side[q][1] * s], v0 = gone % 1, v1 = Math.min(1, v0 + Math.hypot(P[b][0] - P[k][0], P[b][1] - P[k][1]) / 75); gone += v1 - v0;
        quad([e(k, -1), e(k, 1), e(b, 1), e(b, -1)], [[0, v0], [1, v0], [1, v1], [0, v1]].map(([a, v]) => [road[0][0] + a * SW / S, v * SL / S]), 0.3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geometry.setIndex(idx); geometry.computeVertexNormals();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = false;
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: t, vertexColors: true, color: new THREE.Color(level, level, level), side: THREE.DoubleSide }));
}

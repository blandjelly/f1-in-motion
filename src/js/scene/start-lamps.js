import * as THREE from 'three';
import { join } from './merge.js';

/* ---------- the ten lamps of the start lights ----------
   Two lamps one above the other per column: a cluster of LEDs behind a slightly domed glass, in a hood that keeps stray light off it. The
   housings behind them are part of the start gantry (Blender) or a plain box (circuit.js). A column is one mesh with one of two
   materials, `on` and `off`, whose pictures are drawn here: on the left the glass, on the right the hood from its foot to its rim and,
   in the last quarter, its dark outside. Axes: the drivers see the side -x; x = 0 is the front of the housing. */
const GLASS = 0.165, HOOD = 0.197, WALL = 0.012, LONG = 0.27, SHORT = 0.07;   /* metres; the hood is LONG at the top and SHORT where it ends */
const OPEN = 1.05;                                                            /* half the opening at the bottom, in radians */
const W = 512, H = 256;

function picture(draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* LEDs in rings, as in real signal heads; about 3.5 cm apart, so they can just be told apart from the driver's seat */
const RINGS = [[0, 1], [0.215, 6], [0.43, 12], [0.645, 19], [0.86, 25]];
function leds(g, r, fill) { for (const [d, n] of RINGS) for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + d * 3; fill(H / 2 + Math.cos(a) * d * H * 0.47, H / 2 + Math.sin(a) * d * H * 0.47, r); } }
function face(g, { glass, edge, foot, rim, outside }) {
  g.fillStyle = edge; g.fillRect(0, 0, H, H);
  const shade = g.createRadialGradient(H / 2, H / 2, 0, H / 2, H / 2, H / 2); shade.addColorStop(0, glass); shade.addColorStop(0.9, glass); shade.addColorStop(1, edge);
  g.fillStyle = shade; g.fillRect(0, 0, H, H);
  const deep = g.createLinearGradient(H, 0, H + 128, 0); foot.forEach((c, i) => deep.addColorStop(i / foot.length, c)); deep.addColorStop(1, rim);
  g.fillStyle = deep; g.fillRect(H, 0, 128, H); g.fillStyle = outside; g.fillRect(H + 128, 0, 128, H);
}

function column(rows) {
  const parts = [], shape = (n, m, at) => {   /* a grid of (n + 1) x (m + 1) points: at(i, j) gives [x, y, z, u, v], with y up and z across; the side of -x is seen */
    const pos = [], uv = [], index = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const [x, y, z, u, v] = at(i / n, j / m); pos.push(x, y, z); uv.push(u, v); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
    parts.push(g);
  };
  const full = a => a * Math.PI * 2, way = a => OPEN + a * (Math.PI - OPEN) * 2;   /* angles from straight down */
  const spot = (a, r) => [-Math.cos(a) * r, Math.sin(a) * r];
  const reach = a => SHORT + (LONG - SHORT) * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, (Math.PI - Math.abs(a - Math.PI)) - OPEN) / 1)) ;
  for (const y0 of rows) {
    const put = (x, [y, z], u, v) => [x, y0 + y, z, u, v];
    shape(6, 32, (r, a) => put(-0.012 - 0.03 * (1 - r * r), spot(full(a), GLASS * r), (0.5 + 0.47 * r * Math.sin(full(a))) / 2, 0.5 - 0.47 * r * Math.cos(full(a))));
    shape(1, 32, (r, a) => put(-0.012 - 0.01 * r, spot(full(a), GLASS + (HOOD + WALL - GLASS) * r), 0.52 + 0.01 * r, 0.5));
    shape(1, 32, (r, a) => put(-0.022 + 0.04 * r, spot(full(a), HOOD + WALL), 0.9, 0.5));
    shape(4, 28, (d, a) => put(-0.02 - (reach(way(a)) - 0.02) * (1 - d), spot(way(a), HOOD), 0.74 - 0.22 * d, 0.5));                 /* inside */
    shape(1, 28, (d, a) => put(-reach(way(a)), spot(way(a), HOOD + WALL * (1 - d)), 0.9, 0.5));                                      /* rim */
    shape(1, 28, (d, a) => put(-0.02 - (reach(way(a)) - 0.02) * d, spot(way(a), HOOD + WALL), 0.9, 0.5));                            /* outside */
  }
  return join(parts);
}

export function startLamps() {
  const dark = '#15171b';
  const offMap = picture(g => {
    face(g, { glass: '#2c0705', edge: '#180504', foot: ['#120b0b', dark], rim: '#1d1f24', outside: dark });
    leds(g, 8, (x, y, r) => { g.fillStyle = '#0d0202'; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.fill(); g.fillStyle = '#6a1a12'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  });
  const shine = picture(g => { g.fillStyle = 'rgb(0,90,0)'; g.fillRect(0, 0, H, H); g.fillStyle = 'rgb(0,165,0)'; g.fillRect(H, 0, W - H, H); }, false);   /* green: roughness */
  const onMap = picture(g => {
    face(g, { glass: '#b8281c', edge: '#7a140c', foot: ['#9a2018', '#5a100b', '#2c0705'], rim: '#120504', outside: '#030304' });
    leds(g, 9, (x, y, r) => { const s = g.createRadialGradient(x, y, 0, x, y, r * 1.7); s.addColorStop(0, '#ffc09a'); s.addColorStop(0.45, '#ff5a38'); s.addColorStop(1, 'rgba(255,60,40,0)'); g.fillStyle = s; g.beginPath(); g.arc(x, y, r * 1.7, 0, 7); g.fill(); });
  });
  const off = new THREE.MeshStandardMaterial({ map: offMap, roughness: 1, roughnessMap: shine, metalness: 0 });
  const on = new THREE.MeshBasicMaterial({ map: onMap, color: new THREE.Color(5, 1.15, 0.75), toneMapped: false });
  return { geometry: column([-0.25, 0.25]), on, off };
}

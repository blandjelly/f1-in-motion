import * as THREE from 'three';
import { makeRnd } from './util.js';

/* ---------- textures drawn on canvas (the page uses no image files) ---------- */
export function makeTextures(aniso, rnd) {
  function tex(w, h, draw, rep = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  for (let i = 0; i < 72000 + 5 * 26; i++) rnd();   /* the numbers of a picture that is gone: what comes after keeps its look */
  const kerbT = tex(16, 64, (g, w, h) => { g.fillStyle = '#d42419'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#d3d2cd'; g.fillRect(0, h / 2, w, h / 2); });
  const ledT = tex(512, 32, (g, w, h) => {
    g.fillStyle = '#07080b'; g.fillRect(0, 0, w, h);
    for (let p = 0; p < 4; p++) {
      const x0 = p * 128;
      if (p === 0) { g.fillStyle = '#ff2d1f'; g.fillRect(x0 + 2, 2, 124, h - 4); g.fillStyle = '#ffffff'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(x0 + 12 + k * 18, 6); g.lineTo(x0 + 22 + k * 18, 6); g.lineTo(x0 + 14 + k * 18, h - 6); g.lineTo(x0 + 4 + k * 18, h - 6); g.fill(); } }
      if (p === 1) { g.fillStyle = '#e8e8e8'; g.fillRect(x0 + 10, 13, 108, 6); }
      if (p === 2) { g.fillStyle = '#f2f2f2'; g.fillRect(x0 + 2, 2, 124, h - 4); g.fillStyle = '#ff2d1f'; g.fillRect(x0 + 14, 9, 70, 14); }
      if (p === 3) { g.fillStyle = '#3d8bff'; g.fillRect(x0 + 2, 2, 124, h - 4); g.fillStyle = '#fff'; g.fillRect(x0 + 18, 12, 90, 8); }
    }
  });
  const winT = tex(128, 256, (g, w, h) => {
    g.fillStyle = '#05060a'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 6; y += 10) for (let x = 6; x < w - 6; x += 9) { const r = rnd(); if (r < 0.42) { g.fillStyle = r < 0.08 ? '#9fc4ff' : r < 0.3 ? '#ffd9a0' : '#ffb66b'; g.globalAlpha = 0.45 + rnd() * 0.55; g.fillRect(x, y, 5, 6); } }
    g.globalAlpha = 1;
  }, false);
  const grassT = tex(256, 256, (g, w, h) => { g.fillStyle = '#16251b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${20 + rnd() * 30 | 0},${40 + rnd() * 40 | 0},${24 + rnd() * 20 | 0},.5)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } });
  grassT.repeat.set(900, 900);
  const weaveT = tex(64, 64, (g, w, h) => { for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? '#2a2c31' : '#1a1b1f'; g.fillRect(x, y, 8, 8); } });
  weaveT.repeat.set(10, 10);
  const garageT = tex(256, 128, (g, w, h) => {
    g.fillStyle = '#16181e'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 30, 0, h); gr.addColorStop(0, '#fff6e2'); gr.addColorStop(1, '#b9b4a8');
    g.fillStyle = gr; g.fillRect(14, 34, w - 28, h - 34);
    g.fillStyle = '#ff2d1f'; g.fillRect(14, 16, w - 28, 10);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 30; x < w - 20; x += 26) g.fillRect(x, 34, 3, h - 34);
  });
  const numT = tex(256, 160, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = 'italic 800 150px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('07', w / 2, h / 2 + 6); }, false);
  const glow = (near, far) => tex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, `rgba(${near},.6)`); gr.addColorStop(1, `rgba(${far},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false), glowT = glow('255,120,90', '255,40,20'), coldT = glow('90,190,255', '20,120,255');
  const boardT = n => tex(128, 192, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = '800 82px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, h / 2 + 4); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); }, false);
  /* 8 m of the concrete wall, two blocks. Across, a quarter each: the foot, the slope, the face, the top. Numbers of its own, so that the pictures above keep theirs */
  const own = makeRnd(5), wallT = tex(256, 512, (g, w, h) => {
    g.fillStyle = '#5d6067'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const x = own() * w, y = own() * h, r = 14 + own() * 50, gr = g.createRadialGradient(x, y, 0, x, y, r), v = own() < 0.5 ? '30,31,34' : '120,122,128'; gr.addColorStop(0, `rgba(${v},.16)`); gr.addColorStop(1, `rgba(${v},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 34; i++) { const y = own() * h, l = 14 + own() * 40; g.fillStyle = `rgba(20,21,24,${(0.08 + own() * 0.14).toFixed(2)})`; g.fillRect(w * 0.75 - l, y, l, 1 + own() * 3); }   /* water runs down from the top */
    const foot = g.createLinearGradient(0, 0, w * 0.6, 0); foot.addColorStop(0, 'rgba(12,12,14,.75)'); foot.addColorStop(0.5, 'rgba(12,12,14,.3)'); foot.addColorStop(1, 'rgba(12,12,14,0)'); g.fillStyle = foot; g.fillRect(0, 0, w * 0.6, h);
    for (const y of [0, h / 2]) { g.fillStyle = '#17181b'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(160,163,170,.35)'; g.fillRect(0, y + 3, w, 1.5); g.fillStyle = '#1d1f23'; for (const d of [0.26, 0.74]) g.fillRect(w * 0.6, y + h / 2 * d, 7, 6); }
  });
  return { wallT, kerbT, ledT, winT, grassT, weaveT, garageT, numT, glowT, coldT, boardT };
}

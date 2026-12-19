import * as THREE from 'three';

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
  const asphaltT = tex(256, 512, (g, w, h) => {
    g.fillStyle = '#2b2d32'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12000; i++) { const v = 26 + rnd() * 52 | 0; g.fillStyle = `rgba(${v},${v},${v + 5},${(0.3 + rnd() * 0.5).toFixed(2)})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.6, 1 + rnd() * 1.6); }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${(0.05 + rnd() * 0.08).toFixed(2)})`; g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 30, 30 + rnd() * 120); }
    g.fillStyle = '#c9c8c3'; g.fillRect(4, 0, 6, h); g.fillRect(w - 10, 0, 6, h);
  });
  asphaltT.wrapS = THREE.ClampToEdgeWrapping;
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
  const glowT = tex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,120,90,.6)'); gr.addColorStop(1, 'rgba(255,40,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  const boardT = n => tex(128, 192, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = '800 82px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, h / 2 + 4); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); }, false);
  return { asphaltT, kerbT, ledT, winT, grassT, weaveT, garageT, numT, glowT, boardT };
}

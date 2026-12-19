import { F1, $ } from '../core.js';
import { aAcc, gearFor } from '../sim/physics.js';

/* ---------- launch chart data, from the same model ---------- */
const launch = (() => {
  const pts = [], shifts = [], marks = [];
  let v = 0, t = 0, g = 1;
  for (let k = 0; k <= 1100; k++) {
    const kmh = v * 3.6;
    if (k % 4 === 0) pts.push([t, kmh]);
    const ng = gearFor(kmh);
    if (ng > g && ng <= 8) { shifts.push([t, kmh, ng]); g = ng; }
    for (const m of [100, 200, 300]) if (!marks.find(x => x[2] === m) && kmh >= m) marks.push([t, kmh, m]);
    v += aAcc(v) * 0.01; t += 0.01;
  }
  return { pts, shifts, marks };
})();
F1.launchData = launch;
const lsvg = $('#launchSvg');
function drawLaunch() {
  const W = lsvg.clientWidth, H = lsvg.clientHeight;
  if (!W || !H) return;
  const u = F1.uiS || 1, ml = 34 * u, mr = 12 * u, mt = 20 * u, mb = 22 * u, X = t => ml + t / 11 * (W - ml - mr), Y = v => mt + (1 - v / 350) * (H - mt - mb);
  let s = '';
  for (const v of [100, 200, 300]) s += `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.1)"/><text x="${ml - 6 * u}" y="${Y(v) + 4 * u}" text-anchor="end">${v}</text>`;
  for (const t of [0, 2, 4, 6, 8, 10]) s += `<text x="${X(t)}" y="${H - 4 * u}" text-anchor="middle">${t} s</text>`;
  s += `<path d="M${launch.pts.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('L')}" fill="none" stroke="#ff2d1f" stroke-width="${3 * u}" stroke-linejoin="round"/>`;
  s += launch.shifts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${3.2 * u}" fill="#f3f1ec"/>`).join('');
  s += launch.marks.map(p => `<text class="lab" x="${X(p[0]) + 8 * u}" y="${Y(p[1]) + 15 * u}">${p[0].toFixed(1)} s</text>`).join('');
  s += `<text x="${ml - 6 * u}" y="${11 * u}" text-anchor="end">km/h</text>`;
  lsvg.innerHTML = s;
}
const launchRO = new ResizeObserver(drawLaunch);
launchRO.observe(lsvg);

export { drawLaunch };

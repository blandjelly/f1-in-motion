import { F1, $, $$, clamp, reduce } from '../core.js';
import { ui } from '../state.js';
import { N, R, at } from '../sim/track.js';
import { PH, kL, car } from '../sim/physics.js';
import { weather, gripIn, waterOut } from '../sim/weather.js';
import { EV, kAt, predict } from '../sim/lookahead.js';
import { secs, activeCh } from './scroll.js';

/* ---------- HUD ---------- */
const H = { spd: $('#hSpd'), gear: $('#hGear'), rpm: $('#hRpm'), thr: $('#hThr'), brk: $('#hBrk'), aero: $('#hAero'), ers: $('#hErs'), lapN: $('#hLapN'), cur: $('#hCur'), last: $('#hLast'), best: $('#hBest') };
$('#leds').innerHTML = Array.from({ length: 15 }, () => '<i></i>').join('');
const leds = $$('#leds i'), ledWrap = $('#leds'), secEls = $$('#secs span');
$('#temps').innerHTML = ['Front left', 'Front right', 'Rear left', 'Rear right'].map(n => `<div>${n}<i></i><b>0 °C</b></div>`).join('');
const tempEls = $$('#temps div');
const fmt = t => { if (t == null || !isFinite(t)) return '–'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };
const fmtS = t => (t == null || !isFinite(t) ? '–' : t.toFixed(3));
const gm = $('#gm'), gx = gm.getContext('2d'), trace = [];
function drawG(lat, lon) {
  const W = gm.width, Hh = gm.height, cx = W / 2, cy = Hh / 2, Rr = W / 2 - 8;
  gx.clearRect(0, 0, W, Hh);
  gx.strokeStyle = 'rgba(255,255,255,.16)'; gx.lineWidth = 2;
  for (const g of [2, 4, 6]) { gx.beginPath(); gx.arc(cx, cy, Rr * g / 6, 0, 7); gx.stroke(); }
  gx.beginPath(); gx.moveTo(cx - Rr, cy); gx.lineTo(cx + Rr, cy); gx.moveTo(cx, cy - Rr); gx.lineTo(cx, cy + Rr); gx.stroke();
  trace.push([lat, lon]);
  if (trace.length > 60) trace.shift();
  trace.forEach(([a, b], i) => { gx.fillStyle = `rgba(255,45,31,${(i / trace.length * 0.55).toFixed(2)})`; gx.beginPath(); gx.arc(cx + a / 6 * Rr, cy - b / 6 * Rr, 4, 0, 7); gx.fill(); });
  gx.fillStyle = '#f3f1ec'; gx.beginPath(); gx.arc(cx + lat / 6 * Rr, cy - lon / 6 * Rr, 8, 0, 7); gx.fill();
  gx.font = '600 22px Barlow, sans-serif'; gx.fillStyle = 'rgba(243,241,236,.8)';
  gx.fillText(`${Math.hypot(lat, lon).toFixed(1)} g`, 4, Hh - 6);
}
/* minimap */
const map = $('#map');
const bb = R.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
const msc = Math.min(134 / (bb[2] - bb[0]), 102 / (bb[3] - bb[1]));
const mx = x => (8 + (x - bb[0]) * msc + (134 - (bb[2] - bb[0]) * msc) / 2).toFixed(1), my = y => (8 + (bb[3] - y) * msc).toFixed(1);
const secPath = k => { const a = Math.floor(N * k / 3), b = Math.floor(N * (k + 1) / 3); let d = ''; for (let i = a; i <= b; i += 3) d += (d ? 'L' : 'M') + mx(R[i % N][0]) + ',' + my(R[i % N][1]); return d + 'L' + mx(R[b % N][0]) + ',' + my(R[b % N][1]); };
map.innerHTML = [0, 1, 2].map(k => `<path id="ms${k}" d="${secPath(k)}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
  `<line x1="${mx(R[0][0])}" y1="${(+my(R[0][1]) - 6).toFixed(1)}" x2="${mx(R[0][0])}" y2="${(+my(R[0][1]) + 6).toFixed(1)}" stroke="#f3f1ec" stroke-width="2"/><circle id="mCar" r="5" fill="#ff2d1f" stroke="#fff" stroke-width="1.5"/>`;
const mCar = $('#mCar'), mSecs = [0, 1, 2].map(k => $('#ms' + k));
const LV = { snext: $('#lvSnext'), bnext: $('#lvBnext'), cnext: $('#lvCnext'), ms: $('#lvMs'), kmh: $('#lvKmh'), aero: $('#lvAero'), bv: $('#lvBv'), bt: $('#lvBt'), bg: $('#lvBg'), lat: $('#lvLat'), peak: $('#lvPeak'), df: $('#lvDf'), soc: $('#lvSoc'), kw: $('#lvKw'), ersC: $('#lvErs'), light: $('#lvLight'), socBar: $('#lvSocBar'), pitT: $('#lvPitT'), tyre: $('#lvTyre'), pitV: $('#lvPitV'), water: $('#lvWater'), grip: $('#lvGrip'), wing: $('#lvWing') };
const aeroName = () => (!car.aeroOpen ? 'Corner Mode' : car.partial ? 'Partial Mode' : 'Straight Mode');
const phaseEls = $$('#phases span'), PREDICTS = ['straight', 'braking', 'corners'];   /* chapters during which the next braking zone and corner are worked out */
let hudT = 0, predT = 0, shownBrake = null;
const cssW = (el, x) => el.style.setProperty('--w', (clamp(x, 0, 1) * 100).toFixed(1) + '%');
function hud(now) {
  if (now - hudT < 40) return;
  hudT = now;
  const kmh = car.v * 3.6;
  H.spd.textContent = Math.round(kmh);
  H.gear.textContent = car.gear ? car.gear : 'N';
  H.rpm.textContent = Math.round(car.rpm).toLocaleString('en-US') + ' rpm';
  cssW(H.thr, car.thr); cssW(H.brk, car.brk);
  const lit = Math.round(clamp((car.rpm - 9300) / 2300, 0, 1) * 15);
  leds.forEach((el, i) => { el.className = i < lit ? (i < 5 ? 'g' : i < 10 ? 'r' : 'b') : ''; });
  ledWrap.classList.toggle('lim', car.rpm > 11650 && !reduce);
  H.aero.textContent = aeroName();
  H.aero.className = 'chip' + (car.aeroOpen ? ' on' : '');
  H.ers.textContent = car.ers === 'Deploy' ? 'ERS deploy' : car.ers === 'Harvest' ? 'ERS harvest' : 'ERS hold';
  H.ers.className = 'chip' + (car.ers === 'Deploy' ? ' blue' : car.ers === 'Harvest' ? ' on' : '');
  drawG(-car.aT / PH.g, car.aL / PH.g);
  H.lapN.textContent = car.mode === 'grid' ? 'On the grid' : car.lap === 0 ? 'Out to the line' : `Lap ${car.lap + car.lapOff}`;
  H.cur.textContent = car.lap > 0 ? fmt(car.lapT) : '0:00.000';
  H.last.textContent = car.lastLap ? fmt(car.lastLap.time) : '–';
  H.best.textContent = isFinite(car.best) ? fmt(car.best) : '–';
  secEls.forEach((el, k) => {
    const cur = car.secT[k];
    if (cur != null) { el.textContent = fmtS(cur); el.className = !car.wetLap && cur <= car.bestSec[k] ? 'p' : cur <= car.bestSec[k] + 0.08 ? 'g' : 'y'; }
    else if (car.lastLap && car.secT.every((x, j) => j >= k || x != null)) { el.textContent = fmtS(car.lastLap.sec[k]); el.className = car.lastLap.cls[k]; }
    else { el.textContent = 'S' + (k + 1); el.className = ''; }
  });
  const tr = at(car.s);
  mCar.setAttribute('cx', mx(tr.x)); mCar.setAttribute('cy', my(tr.y));
  mSecs.forEach((p, k) => p.setAttribute('stroke', car.lastLap ? (car.lastLap.cls[k] === 'p' ? '#b768ff' : '#ffd43b') : 'rgba(255,255,255,.35)'));
  /* chapter widgets */
  LV.ms.textContent = car.v.toFixed(1);
  LV.kmh.textContent = Math.round(kmh);
  LV.aero.textContent = LV.wing.textContent = aeroName();
  LV.aero.className = LV.wing.className = 'chip' + (car.aeroOpen ? ' on' : '');
  LV.water.textContent = Math.round(waterOut(car.v)); LV.grip.textContent = Math.round(gripIn(weather.wet) * 100) + '%';
  if (car.lastBrake && car.lastBrake !== shownBrake && (!shownBrake || secs[activeCh]?.id !== 'braking' || car.lastBrake.v0 - car.lastBrake.v1 > 150)) shownBrake = car.lastBrake;
  const lb = shownBrake;
  if (lb) { LV.bv.textContent = `${Math.round(lb.v0)} → ${Math.round(lb.v1)}`; LV.bt.textContent = `${lb.dt.toFixed(1)} s, ${Math.round(lb.dist)} m`; LV.bg.textContent = `${lb.peak.toFixed(1)} g`; }
  tempEls.forEach((el, w) => { const T = car.temps[w]; cssW(el.querySelector('i'), (T - 150) / 1000); el.querySelector('b').textContent = Math.round(T) + ' °C'; });
  LV.lat.textContent = (Math.abs(car.aT) / PH.g).toFixed(1) + ' g';
  LV.peak.textContent = car.peakLatLap.toFixed(1) + ' g';
  LV.df.textContent = (kL * PH.m * car.v * car.v / (PH.m * PH.g)).toFixed(1) + '×';
  LV.soc.textContent = Math.round(car.soc * 100) + '%';
  LV.kw.textContent = Math.round(Math.abs(car.ersKw)) + ' kW';
  LV.ersC.textContent = car.ers;
  LV.ersC.className = 'chip' + (car.ers === 'Deploy' ? ' blue' : car.ers === 'Harvest' ? ' on' : '');
  LV.light.textContent = car.light ? 'rear light flashing' : 'rear light off';
  cssW(LV.socBar, car.soc);
  const pit = F1.pit;
  if (pit) {
    LV.pitT.textContent = pit.stat.toFixed(2) + ' s';
    LV.tyre.textContent = pit.tyre;
    LV.pitV.textContent = Math.round(pit.v * 3.6);
    phaseEls.forEach((el, k) => el.classList.toggle('on', pit.phase === k));
  }
  if (now - predT > 300 && PREDICTS.includes(secs[activeCh]?.id)) {
    predT = now;
    if (car.mode !== 'race') { LV.snext.textContent = LV.bnext.textContent = LV.cnext.textContent = 'Waiting for the start.'; }
    else {
      const b = car.brakeEv ? 0 : predict(EV.braking, 45), cNow = Math.abs(car.aT) > 3.9 * PH.g, c = cNow ? 0 : predict((s, v) => v * v * Math.abs(kAt(s)) > 3.9 * PH.g, 45);
      const o = car.aeroOpen ? 0 : predict(EV.straight, 45);
      LV.snext.textContent = car.aeroOpen ? (car.partial ? 'Partial Mode now: only the front wing is open.' : 'Straight Mode now: the flaps on both wings are open.') : isFinite(o) ? `Next Straight Mode in ${o.toFixed(1)} s.` : '';
      LV.bnext.textContent = car.brakeEv ? 'Braking now: watch the discs glow.' : isFinite(b) ? `Next big braking zone in ${b.toFixed(1)} s.` : '';
      LV.cnext.textContent = cNow ? 'Cornering at over 4 g right now.' : isFinite(c) ? `Next corner above 4 g in ${c.toFixed(1)} s.` : '';
    }
  }
  if (ui.lapsDirty) { ui.lapsDirty = false; renderLaps(); }
  $('#sTop').textContent = car.top ? Math.round(car.top) + ' km/h' : '–';
  $('#sLat').textContent = car.peakLat ? car.peakLat.toFixed(1) + ' g' : '–';
  $('#sBrk').textContent = car.peakBrk ? car.peakBrk.toFixed(1) + ' g' : '–';
  $('#sBest').textContent = isFinite(car.best) ? fmt(car.best) : '–';
}
function renderLaps() {
  const rows = car.laps.slice(0, 6);
  $('#lapRows').innerHTML = rows.length ? rows.map(r => `<tr><td>${r.n}${r.wet ? '<i>wet</i>' : ''}</td>${r.sec.map((x, k) => `<td class="${r.cls[k] === 'p' ? 'p' : ''}">${fmtS(x)}</td>`).join('')}<td class="${r.best ? 'p' : ''}">${fmt(r.time)}</td></tr>`).join('')
    : '<tr><td colspan="5" style="text-align:left;color:var(--mute)">The first lap is still under way.</td></tr>';
}

export { hud, renderLaps };

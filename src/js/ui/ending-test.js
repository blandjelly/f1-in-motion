import { F1, clamp } from '../core.js';
import { ending, SHOTS, LASTS } from '../sim/ending.js';
import { finishLap } from '../sim/lookahead.js';
import { takeControl } from './autopilot.js';

/* ---------- buttons to compare the shots of the ending, only with ?end=test ----------
   To be removed when the shots are chosen. Every choice plays the ending again. */
if ((new URLSearchParams(location.search).get('end') || '').split(',').includes('test')) {
  const bar = document.createElement('div'); bar.className = 'endtest';
  const buttons = [], button = (label, on, click) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost sm'; b.textContent = label; b.addEventListener('click', () => { takeControl(); click(); finishLap(); show(); }); buttons.push([b, on]); return b; };
  const row = (label, ...of) => { const d = document.createElement('div'); d.append(label, ...of); bar.append(d); };
  const show = () => buttons.forEach(([b, on]) => b.setAttribute('aria-pressed', on() ? 'true' : 'false'));
  row('To the line', ...Object.entries(SHOTS).map(([k, name]) => button(name, () => ending.shot === k, () => { ending.shot = k; })));
  row('After it', ...Object.entries(LASTS).map(([k, name]) => button(name, () => ending.last === k, () => { ending.last = k; })));
  row('', button('Slow motion', () => ending.slow, () => { ending.slow = !ending.slow; }), button('Play again', () => false, () => {}));
  document.body.append(bar); show();
  setInterval(() => bar.classList.toggle('here', F1.view.ids[Math.round(clamp(F1.view.p, 0, F1.view.n - 1))] === 'finish'), 200);
}

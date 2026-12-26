import { F1, $, $$, clamp } from '../core.js';
import { car } from '../sim/physics.js';
import { warp, pitStop, pitLeave } from '../sim/lookahead.js';
import { skipStart, loaded } from './start-lights.js';
import { AP, glideTo, dwellAt } from './autopilot.js';
import { rxActive, rxAbort } from './reaction-game.js';

/* ---------- scroll → chapter position ---------- */
const secs = $$('main .ch');
const rail = $('#rail');
rail.innerHTML = secs.map((s, i) => `<button type="button" data-i="${i}" data-ch="${s.id}">${s.dataset.name}</button>`).join('');
const railBtns = $$('#rail button');
/* p, ps: the chapter's place in the page, from 0, as it scrolls and smoothed; ids: the chapters in their order. Everything that belongs to one
   chapter asks for it by its id, so the order can change in index.html alone */
const view = F1.view = { p: 0, ps: 0, n: secs.length, ids: secs.map(s => s.id), sides: secs.map(s => (s.dataset.side === 'l' ? -1 : s.dataset.side === 'r' ? 1 : 0)) };
const chapter = id => view.ids.indexOf(id);
let centers = [], anchors = [], maxScroll = 0;
function measure() {
  maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  centers = secs.map(s => { const r = s.getBoundingClientRect(); return r.top + scrollY + r.height / 2; });
  anchors = centers.map(c => clamp(c - innerHeight / 2, 0, maxScroll));
  anchors[0] = 0;
  const fin = secs[secs.length - 1].getBoundingClientRect().top + scrollY;
  anchors[anchors.length - 1] = clamp(fin, anchors[anchors.length - 2] + 1, maxScroll);
}
function uiScale() { const k = clamp(Math.min(innerWidth / 1920, innerHeight / 1080), 1, 2); F1.uiS = k; document.documentElement.style.setProperty('--s', k.toFixed(3)); }
uiScale();
addEventListener('resize', uiScale);
measure();
addEventListener('resize', measure);
addEventListener('load', measure);
document.fonts && document.fonts.ready.then(measure);
function scrollP() {
  const y = scrollY;
  if (y <= anchors[0]) return 0;
  for (let i = 0; i < anchors.length - 1; i++) if (y < anchors[i + 1]) return i + (y - anchors[i]) / Math.max(1, anchors[i + 1] - anchors[i]);
  return anchors.length - 1;
}
/* The pit stop happens once per visit: about halfway into the chapter, from either side, the picture cuts to the car coming down
   the pit lane. Going back to Power before it is over cuts to the track again. A glide that only passes by starts nothing. */
const PIT = chapter('pit');
let pitArmed = true;
const LAUNCH = chapter('launch');
function pitChapter() {
  const away = view.ps - PIT, passing = AP.mode === 'glide' && Math.abs(AP.to - anchors[PIT]) > 8;
  if (Math.abs(away) > 0.8) pitArmed = true;
  else if (pitArmed && loaded() && Math.abs(away) < 0.55 && !passing) { pitArmed = false; skipStart(); pitStop(); }
  if (away < -0.62) pitLeave();
}
let activeCh = -1, settleK = -1, settleT = 0, firedK = -1;
function updateView(dt, now) {
  view.p = scrollP();
  view.ps += (view.p - view.ps) * Math.min(1, dt * 5);
  if (Math.abs(view.p - view.ps) < 0.0005) view.ps = view.p;
  pitChapter();
  const a = Math.round(view.p);
  if (a !== activeCh) { activeCh = a; document.body.classList.toggle('cutaway', secs[a].classList.contains('wide') || secs[a].classList.contains('finish')); if (secs[a].id !== 'reflex' && rxActive()) rxAbort(); railBtns.forEach((b, i) => { b.classList.toggle('on', i === a); b.classList.toggle('past', i < a); if (i === a) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
  if (Math.abs(view.p - a) < 0.06) {
    if (settleK !== a) { settleK = a; settleT = now; }
    else if (firedK !== a && now - settleT > 250 && loaded()) {
      if (a > LAUNCH) skipStart();   /* whoever scrolls past the start does not wait for the lights in front of a parked car */
      firedK = a; if (secs[a].dataset.event) warp(secs[a].dataset.event);
    }
  } else settleK = -1;
  if (firedK >= 0 && Math.abs(view.p - firedK) > 0.6) firedK = -1;
}
/* chapter rail: jump to a chapter (autopilot keeps running from there if it was on) */
railBtns.forEach(b => b.addEventListener('click', () => { const was = AP.on; measure(); const i = +b.dataset.i; if (was) { AP.mode = 'idle'; glideTo(anchors[i], () => dwellAt(i)); } else glideTo(anchors[i], null); }));

export { secs, railBtns, view, chapter, anchors, measure, activeCh, updateView };

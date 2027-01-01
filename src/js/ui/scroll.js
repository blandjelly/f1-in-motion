import { F1, $, $$, clamp } from '../core.js';
import { car, pit, newWeather } from '../sim/physics.js';
import { weather, setRain, weatherStep } from '../sim/weather.js';
import { arrive, flash, pitStop, pitLeave, finishLap } from '../sim/lookahead.js';
import { ending, TEXT, end } from '../sim/ending.js';
import { start, skipStart, startSequence, onGrid, loaded } from './start-lights.js';
import { AP, glideTo, dwellAt } from './autopilot.js';
import { rxShow } from './reaction-game.js';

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
const PIT = chapter('pit'), LAUNCH = chapter('launch'), RAIN = chapter('rain'), FINISH = chapter('finish');
let pitArmed = true;
function pitChapter() {
  const away = view.ps - PIT, passing = AP.mode === 'glide' && Math.abs(AP.to - anchors[PIT]) > 8;
  if (Math.abs(away) > 0.8) pitArmed = true;
  else if (pitArmed && loaded() && Math.abs(away) < 0.55 && !passing) { pitArmed = false; skipStart(); pitStop(); }
  if (away < -0.62) pitLeave();
}
/* Coming to a chapter by hand. Halfway through the scroll, while the camera is on its way, arrive() decides once per visit whether the lap has to be
   fast-forwarded: after the camera has settled the car never jumps. A chapter that only passes by does not count. data-hand is the place to go to
   when it is not data-from: on autopilot Corners begins with the slow corners, but the first 5 g then come after 21 s. */
const armed = secs.map(() => true);
let before = 0;
/* It begins to rain when the car comes into the pit lane, and stops while the camera climbs away to Eras (see sim/weather.js). Whoever comes to Rain or leaves it by another
   way gets the other weather halfway through the scroll, under a cut. A chapter that only passes by changes nothing */
function weatherChapter(dt, i, away, passing) {
  const climb = clamp(view.ps - RAIN, 0, 1);
  if (!weather.always) {
    if (climb > 0.7) { if (weather.on) { setRain(false, true); newWeather(); } }
    else if (!passing && (i === RAIN ? away < 0.7 : away < 0.55 && climb === 0)) {   /* on the way up the rain only fades */
      const wanted = i === RAIN || i === PIT;
      if (wanted !== weather.on) {
        const first = i === PIT, above = climb > 0.45;   /* first: pitStop() cuts the picture at the same moment */
        setRain(wanted, !first); weatherStep(0, climb);
        if (!wanted) pitLeave();
        if (!first) { newWeather(); if (!above) flash(); }
      }
    }
  }
  weatherStep(dt, climb);
}
function arrivals(dt) {
  const i = Math.round(view.p), away = Math.abs(view.ps - i), speed = Math.abs(view.p - before) / Math.max(dt, 1e-3);
  before = view.p;
  armed.forEach((_, k) => { if (Math.abs(view.ps - k) > 0.8) armed[k] = true; });
  const passing = !loaded() || (AP.mode === 'glide' ? Math.abs(AP.to - anchors[i]) > 8 : speed > 2);
  weatherChapter(dt, i, away, passing);
  if (away > 0.55 || passing) return;
  if (!armed[i]) return;
  armed[i] = false;
  if (i === LAUNCH && onGrid()) startSequence();
  if (i > LAUNCH) skipStart();   /* whoever scrolls past the start does not wait for the lights in front of a parked car */
  if (away > 0.2 && (AP.hand || !AP.on)) arrive(secs[i].id, +(secs[i].dataset.hand || secs[i].dataset.from));
}
/* The ending: halfway into Finish the picture cuts to the last metres of the lap. The panel waits until the car has crossed the line, except without 3D or
   when the visitor wants no motion: then it is there at once */
let finArmed = true;
function endingChapter() {
  const away = FINISH - view.ps, passing = AP.mode === 'glide' && Math.abs(AP.to - anchors[FINISH]) > 8;
  if (away > 0.55) { finArmed = true; if (ending.on) { end(); if (!passing) flash(); } }
  else if (finArmed && loaded() && away < 0.5 && !passing) { finArmed = false; skipStart(); finishLap(); }
  document.body.classList.toggle('film', ending.on && ending.line < TEXT && !F1.reduce && !!F1.ready3d);
}
/* to a chapter at once, without the way there: for a cut in the dark (ui/rooms.js) */
function jumpTo(i) { measure(); scrollTo({ top: anchors[i], behavior: 'instant' }); view.p = view.ps = before = i; }
let activeCh = -1;
function updateView(dt, now) {
  view.p = scrollP();
  view.ps += (view.p - view.ps) * Math.min(1, dt * 5);
  if (Math.abs(view.p - view.ps) < 0.0005) view.ps = view.p;
  pitChapter(); arrivals(dt); endingChapter();
  const a = Math.round(view.p);
  if (a !== activeCh) { activeCh = a; document.body.classList.toggle('cutaway', secs[a].classList.contains('wide') || secs[a].classList.contains('finish')); if (secs[a].id === 'reflex' && start.st === 'idle') rxShow('ready'); railBtns.forEach((b, i) => { b.classList.toggle('on', i === a); b.classList.toggle('past', i < a); if (i === a) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
}
/* chapter rail: jump to a chapter (autopilot keeps running from there if it was on) */
railBtns.forEach(b => b.addEventListener('click', () => { const was = AP.on; measure(); const i = +b.dataset.i; if (was) { AP.mode = 'idle'; glideTo(anchors[i], () => dwellAt(i)); } else glideTo(anchors[i], null); }));

export { secs, railBtns, view, chapter, anchors, measure, activeCh, updateView, jumpTo };

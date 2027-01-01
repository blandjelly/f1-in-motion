/* ---------- the garage and the wind tunnel: the first two chapters ----------
   The scene is in scene/rooms.js (F1.rooms), the views and the tour in scene/rooms-film.js. Here: the scrolling between the two and the track, buttons on the car, cards,
   the wind. The tour runs by itself from the moment the page has loaded and takes the page along; a click on a part of the car stops it and takes the camera there;
   dragging looks around; the tour goes on from where it was left. Without 3D the page shows the texts of the two sections instead. &bare hides the buttons, for pictures. */
import { F1, $, $$, clamp } from '../core.js';
import { flash } from '../sim/lookahead.js';
import { view, secs, railBtns, chapter, anchors, jumpTo } from './scroll.js';
import { AP, dwellAt, takeControl } from './autopilot.js';
import { toGrid } from './start-lights.js';
import { car } from '../sim/physics.js';
import { FILM, PLACES, TUNNEL_VIEWS, startOf } from '../scene/rooms-film.js';

const on = F1.gfx.garage, LIST = { garage: PLACES, tunnel: TUNNEL_VIEWS }, WEIGHT = 850, MOST = 2400;   /* kg; the end of the bars */
/* downforce and drag in kg at v m/s with the wings as on the track, as in sim/physics.js */
const forces = v => { const q = 0.5 * 1.225 * v * v / 9.81; return [q * 3.9, q * 1.32]; };
/* the colours of the air, as streams() in both kits mixes them: speed against the wind, colour */
const TINTS = [[0.35, '#1a5cff'], [0.8, '#21d4f2'], [1, '#4cf553'], [1.2, '#ffc81f'], [1.45, '#ff4a1a']], LOW = 0.35, HIGH = 1.45;
const round = (x, to) => (Math.round(x / to) * to).toLocaleString('en-GB');
let box, els, marks = [], seen = null, room = null;

if (on) {
  box = document.createElement('section'); box.id = 'rooms'; box.setAttribute('aria-label', 'The car in the garage and in the wind tunnel');
  const tint = `linear-gradient(90deg,${TINTS.map(([v, c]) => `${c} ${((v - LOW) / (HIGH - LOW) * 100).toFixed(0)}%`).join(',')})`;
  box.innerHTML = `<div class="grab"></div><div class="title"><h1>Formula 1 in motion</h1><p>Watch the tour or click a part of the car. Scroll on to get to the track.</p></div><svg class="line" aria-hidden="true"><path/><circle r="5"/></svg>
    <div class="marks"></div><div class="card" aria-live="polite"><h2></h2><p></p><b></b></div>
    <div class="wind"><div class="v"><span>Wind</span><b><span></span><small>km/h</small></b></div><input type="range" min="0" max="350" step="5" value="300" aria-label="Speed of the air in km/h">
      <div class="force down" style="--c:var(--cyan);--at:${WEIGHT / MOST}"><span>Downforce</span><b></b><i><u></u></i><small>weight of the car, ${WEIGHT} kg</small></div>
      <div class="force drag" style="--c:var(--yel)"><span>Drag</span><b></b><i></i></div>
      <div class="scale"><span>Colour: how fast the air moves</span><i style="background:${tint}"></i><div><span><b></b>slowed down</span><span><b></b>like the wind</span><span><b></b>sped up</span></div><p>Fast air presses less. Where it speeds up under the car, yellow and red, it pulls the car down.</p></div>
      <button type="button" class="up">Drive on the ceiling</button></div>
    <nav class="bar" aria-label="Garage and wind tunnel"><div class="steps"></div>
      <button type="button" class="whole">Whole car</button><button type="button" class="tour"></button><button type="button" class="race">Straight to the grid</button></nav>`;
  document.body.append(box);
  els = Object.fromEntries(['grab', 'line', 'card', 'marks', 'wind', 'steps', 'whole', 'tour', 'race', 'up'].map(c => [c, box.querySelector('.' + c)]));
  Object.assign(els, { title: $('.title', box), h2: $('h2', box), text: $('.card p', box), fact: $('.card b', box), path: $('path', box), dot: $('circle', box), slider: $('input', box), speed: $('.wind .v b span', box), down: $('.down', box), drag: $('.drag', box), scale: $$('.scale div b', box) });
  if (new URLSearchParams(location.search).has('bare')) box.classList.add('bare');

  const look = (place, k) => { const r = F1.rooms; if (!r || !F1.ready3d || !r.on) return; if (AP.on) takeControl(); r.show(place, k); };
  const step = by => { const r = F1.rooms, n = LIST[r.on].length; look(r.on, r.at === null ? (by > 0 ? 0 : n - 1) : (r.at + by + n) % n); };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'), r = F1.rooms; if (!b || !r || !F1.ready3d || !r.on) return;
    if (b.dataset.k) look(r.on, +b.dataset.k);
    else if (b.dataset.by) step(+b.dataset.by);
    else if (b === els.whole) look(r.on, null);
    else if (b === els.tour) { if (r.film) look(r.on, r.at); else r.resume(); }
    else if (b === els.race) { r.off(); r.ended(); }
    else if (b === els.up) look('tunnel', r.ceiling ? null : TUNNEL_VIEWS.findIndex(v => v.ceiling));
  });
  els.slider.addEventListener('input', () => { const r = F1.rooms; if (!r || r.on !== 'tunnel') return; if (r.film) look('tunnel', r.at); r.target = els.slider.value / 3.6; });
  /* looking around: while the tour runs the camera goes back by itself */
  let held = null;
  els.grab.addEventListener('pointerdown', e => { held = [e.clientX, e.clientY]; els.grab.setPointerCapture(e.pointerId); });
  els.grab.addEventListener('pointermove', e => { if (!held || !F1.rooms) return; F1.rooms.camera.turn((e.clientX - held[0]) / innerWidth * 2.4, (e.clientY - held[1]) / innerHeight * 1.2); held = [e.clientX, e.clientY]; });
  for (const t of ['pointerup', 'pointercancel']) els.grab.addEventListener(t, () => { held = null; if (F1.rooms && F1.rooms.film) F1.rooms.camera.release(); });
  addEventListener('keydown', e => {
    const r = F1.rooms; if (!r || !r.on || !document.body.classList.contains('rooms') || e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { step(e.key === 'ArrowRight' ? 1 : -1); e.preventDefault(); } else if (e.key === 'Escape') look(r.on, null);
  });
}

/* the buttons of a room: on the car, and as steps in the bar */
function furnish(place) {
  room = place; const list = LIST[place];
  els.marks.innerHTML = list.map((v, k) => (v.whole || v.ceiling ? '' : `<button type="button" class="mark" data-k="${k}"><i></i><span>${v.name}</span></button>`)).join('');
  els.steps.innerHTML = `<button type="button" class="arrow" data-by="-1" aria-label="Previous part">‹</button>${list.map((v, k) => `<button type="button" data-k="${k}" aria-label="${v.name}"><i></i><span>${v.name}</span></button>`).join('')}<button type="button" class="arrow" data-by="1" aria-label="Next part">›</button>`;
  marks = $$('.mark', els.marks).map(el => ({ el, k: +el.dataset.k, view: list[+el.dataset.k], alpha: -1 })); els.bars = $$('.steps [data-k]', box);
}

const P = { x: 0, y: 0, in: false };
let v = null, w = null;
/* where a point of the car is on the screen, and whether it is on the side the camera sees */
function onScreen(mark) {
  const r = F1.rooms, cam = F1.stage.camera; v ??= cam.position.clone(); w ??= v.clone();
  r.anchor(mark, v); const [x, y, z] = mark, flat = r.anchor([x + x / 9, y + (y - 0.35) / 0.9, z + z / 1.2], w).sub(v), facing = flat.dot(v.clone().sub(cam.position).negate()) > -0.12;
  v.project(cam); P.x = (v.x + 1) / 2 * innerWidth; P.y = (1 - v.y) / 2 * innerHeight; P.in = v.z < 1 && P.x > 20 && P.x < innerWidth - 20 && P.y > 20 && P.y < innerHeight - 90; P.facing = facing; return P;
}

/* which of the two is on, by the place in the page: 0 garage, 1 tunnel, TRACK. Halfway through a scroll the lamps go out and come on in the other room, or the picture cuts to
   the track. A glide that only passes by goes straight to where it leads. The first visit to a room gets its tour */
const ROOMS = ['garage', 'tunnel'], TRACK = 2, toured = new Set();
let place = -1;
const nearest = y => anchors.reduce((best, a, i) => (Math.abs(a - y) < Math.abs(anchors[best] - y) ? i : best), 0);
/* is the tour in charge of chapter i? While the page loads nobody knows yet: then it is expected */
export const roomHere = i => !!on && i < TRACK && !F1.reduce && !document.body.classList.contains('no3d') && (!F1.ready3d || !!F1.rooms);
function follow(r) {
  if (place < 0) {
    setTimeout(() => document.body.classList.add('roomy'), 600);   /* after the page's own text has faded */
    const cut = i => { if (AP.mode === 'glide') AP.mode = 'idle'; jumpTo(i); if (AP.on) dwellAt(i); };   /* a glide still on its way would pull the page back */
    r.moved = to => { place = ROOMS.indexOf(to); toured.add(to); cut(place); };
    r.ended = () => { place = TRACK; if (car.mode === 'race') toGrid(); cut(chapter('reflex')); };
  }
  const here = Math.min(TRACK, Math.round(view.ps)); if (here === place) return;
  const to = place >= 0 && AP.mode === 'glide' ? Math.min(TRACK, nearest(AP.to)) : here; if (to === place) return;
  const was = place, tour = AP.on || !toured.has(ROOMS[to]); place = to;
  if (to === TRACK) r.off(); else { toured.add(ROOMS[to]); if (was >= 0 || to) r.enter(ROOMS[to], tour); }   /* the page begins with the tour in the garage */
  if (was === TRACK || (to === TRACK && was >= 0)) flash();
}

export function roomsStep() {
  const r = on && F1.rooms; if (!F1.ready3d) return;
  if (!r) { if (place < 0) { place = TRACK; secs[0].dataset.name = railBtns[0].textContent = 'Start'; } return; }
  follow(r); document.body.classList.toggle('rooms', !!r.on); if (!r.on) return;
  if (r.on && r.on !== room) furnish(r.on);
  const c = r.caption && !r.title ? r.caption : null, tunnel = r.on === 'tunnel', close = r.at !== null && !(LIST[room][r.at] || {}).whole, lit = r.level > 0.7 && !r.next;
  const flag = (name, yes) => { if (box.classList.contains(name) !== !!yes) box.classList.toggle(name, !!yes); };
  els.title.style.opacity = r.title; flag('told', c); flag('close', close); flag('touring', r.film); flag('air', tunnel && lit && !(r.film && r.t - startOf('tunnel') < 3)); flag('tinted', r.colours > 0.5 && (!r.film || r.t - startOf('tunnel') > 8));
  if (c && c !== seen) { seen = c; els.h2.textContent = c.name; els.text.textContent = c.text; els.fact.textContent = c.fact || ''; }

  /* the line from the card to the part */
  if (c && c.mark) {
    const q = onScreen(c.mark), card = els.h2.getBoundingClientRect(), y = card.bottom, end = Math.min(card.right, Math.max(card.left + 60, q.x - 30)), x = q.x, up = q.y, len = Math.hypot(x - end, up - y) || 1, stop = 7 / len;
    els.path.setAttribute('d', `M${card.left} ${y.toFixed(1)}H${end.toFixed(1)}L${(x + (end - x) * stop).toFixed(1)} ${(up + (y - up) * stop).toFixed(1)}`); els.dot.setAttribute('cx', x.toFixed(1)); els.dot.setAttribute('cy', up.toFixed(1)); els.line.style.visibility = q.in ? '' : 'hidden';
  }
  /* the buttons on the car; in the opening they come when the car stands in the light */
  const ready = lit && (!r.film || close || tunnel ? true : r.t > 9.5);
  const wind = tunnel && els.wind.getBoundingClientRect();
  for (const m of marks) {
    const q = onScreen(m.view.mark), see = ready && q.in && !(wind && q.x > wind.left - 12 && q.y < wind.bottom + 12) && q.facing && m.k !== r.at;
    if (see || m.alpha > 0) m.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
    if (see !== (m.alpha > 0)) { m.alpha = see ? 1 : 0; m.el.style.opacity = m.alpha; m.el.style.pointerEvents = see ? '' : 'none'; m.el.tabIndex = see ? 0 : -1; }
    m.el.classList.toggle('left', q.x > innerWidth * (tunnel ? 0.6 : 0.8));
  }
  /* the steps: how much of each the tour has shown */
  let start = 0; const done = LIST[room].map(() => 0); if (r.film) for (const s of FILM) { const k = s.on === room ? LIST[room].indexOf(s.view) : -1; if (k >= 0) done[k] = clamp((r.t - start) / s.time, 0, 1); start += s.time; } else if (r.at !== null) done[r.at] = 1;
  els.bars.forEach((b, k) => { const f = done[k].toFixed(3); if (b.f !== f) { b.f = f; b.style.setProperty('--f', f); } b.setAttribute('aria-current', k === r.at); });
  const label = r.film ? 'Pause the tour' : 'Continue the tour'; if (els.tour.textContent !== label) els.tour.textContent = label;

  if (!tunnel) return;
  const [down, drag] = forces(r.speed), kmh = Math.round(r.speed * 3.6), put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  put(els.speed, String(kmh)); if (document.activeElement !== els.slider || r.film) els.slider.value = r.film ? kmh : r.target * 3.6;
  for (const [el, kg] of [[els.down, down], [els.drag, drag]]) { put(el.querySelector('b'), `${round(kg, 10)} kg`); el.style.setProperty('--w', Math.min(1, kg / MOST).toFixed(3)); }
  [LOW, 1, HIGH].forEach((k, i) => put(els.scale[i], `${round(kmh * k, 5)} km/h`));
  const can = down > WEIGHT; els.up.disabled = !can && !r.ceiling; put(els.up, r.ceiling ? 'Back to the road' : can ? 'Drive on the ceiling' : 'Ceiling: from 213 km/h');
}

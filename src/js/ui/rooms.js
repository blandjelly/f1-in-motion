/* ---------- the garage and the wind tunnel: the first two chapters ----------
   The scene is in scene/rooms.js (F1.rooms), the views and the tour in scene/rooms-film.js. Here: the scrolling between the two and the track, buttons on the car, cards,
   the wind. Coming to a room for the first time plays its opening, which ends at the whole car; the tour through all parts belongs to the autopilot and takes the page along.
   A click on a part takes the camera there, its card leads back to the whole car or on to the next part, and from the last part to the next chapter; dragging looks around.
   Without 3D the page shows the texts of the two sections instead. &bare hides everything to click, for pictures. */
import { F1, $, $$ } from '../core.js';
import { flash } from '../sim/lookahead.js';
import { view, secs, railBtns, chapter, anchors, jumpTo } from './scroll.js';
import { AP, autoBtns, autoButton, dwellAt, takeControl } from './autopilot.js';
import { toGrid } from './start-lights.js';
import { car } from '../sim/physics.js';
import { PLACES, TUNNEL_VIEWS, startOf } from '../scene/rooms-film.js';

const on = F1.gfx.garage, LIST = { garage: PLACES, tunnel: TUNNEL_VIEWS }, WEIGHT = 850, MOST = 2400;   /* kg; the end of the bars */
/* the parts of a room in their order, as numbers of its views, and where the last one leads to */
const PARTS = Object.fromEntries(Object.entries(LIST).map(([k, list]) => [k, list.map((v, i) => (v.whole ? -1 : i)).filter(i => i >= 0)])), ONWARD = { garage: ['tunnel', 'Wind tunnel'], tunnel: ['reflex', 'Reflexes'] };
const FASTEST = 350, USUAL = 300, LIFTS = Math.sqrt(WEIGHT * 9.81 / (0.5 * 1.225 * 3.9)) * 3.6;   /* km/h; from LIFTS on the downforce is greater than the weight */
/* downforce and drag in kg at v m/s with the wings as on the track, as in sim/physics.js */
const forces = v => { const q = 0.5 * 1.225 * v * v / 9.81; return [q * 3.9, q * 1.32]; };
/* the colours of the air, as streams() in both kits mixes them: speed against the wind, colour */
const TINTS = [[0.35, '#1a5cff'], [0.8, '#21d4f2'], [1, '#4cf553'], [1.2, '#ffc81f'], [1.45, '#ff4a1a']], LOW = 0.35, HIGH = 1.45;
const round = (x, to) => (Math.round(x / to) * to).toLocaleString('en-GB');
let box, els, marks = [], shown = '', room = null;
const looked = new Set();   /* parts the visitor has been to */

if (on) {
  box = document.createElement('section'); box.id = 'rooms'; box.setAttribute('aria-label', 'The car in the garage and in the wind tunnel');
  const tint = `linear-gradient(90deg,${TINTS.map(([v, c]) => `${c} ${((v - LOW) / (HIGH - LOW) * 100).toFixed(0)}%`).join(',')})`;
  const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>', lift = Math.round(LIFTS);
  box.innerHTML = `<div class="grab"></div><div class="title"><h1>Formula 1 in motion</h1><p class="ask">Click a part of the car to see what it does, or drag to look around.</p>
      <div class="cta"><button class="go big" type="button" data-auto aria-pressed="false"><svg class="ic-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5v13l11-6.5z"/></svg><svg class="ic-pause" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2h3.6v12H3zM9.4 2H13v12H9.4z"/></svg><span class="lbl">Ride along on autopilot</span><span class="bar"></span></button>
        <p class="hint">Autopilot shows every part, then plays the whole page like a film of about eleven minutes.</p></div></div>
    <svg class="line" aria-hidden="true"><path/><circle r="5"/></svg><div class="marks"></div>
    <div class="card"><div aria-live="polite"><h2></h2><p></p><b></b></div><p class="ask">Click a part of the car, drag to look around, or change the wind.</p>
      <div class="ways"><button type="button" class="ghost whole">${arrow}Whole car</button><button type="button" class="ghost after"><span></span>${arrow}</button></div></div>
    <div class="wind fresh"><label class="v" for="windSpeed"><span>Wind speed</span><b><span></span><small>km/h</small></b></label>
      <div class="dial"><input id="windSpeed" type="range" min="0" max="${FASTEST}" step="5" value="${USUAL}"><div class="ticks" aria-hidden="true"><span style="--x:0">0</span><span style="--x:${(LIFTS / FASTEST).toFixed(3)}">${lift}</span><span style="--x:1">${FASTEST}</span></div></div>
      <p class="tip"><span>Drag the slider to change the wind</span><span>From ${lift} km/h: more downforce than weight</span></p>
      <div class="force down" style="--c:var(--cyan);--at:${WEIGHT / MOST}"><span>Downforce</span><b></b><i><u></u></i><small>weight of the car, ${WEIGHT} kg</small></div>
      <div class="force drag" style="--c:var(--yel)"><span>Drag</span><b></b><i></i></div>
      <button type="button" class="ghost up">Drive on the ceiling</button>
      <div class="scale"><span>Colour: how fast the air moves</span><i style="background:${tint}"></i><div><span><b></b>slowed down</span><span><b></b>like the wind</span><span><b></b>sped up</span></div><p>Fast air presses less. Where it speeds up under the car, yellow and red, it pulls the car down.</p></div></div>
    <div class="leave"><button type="button" class="cue">Scroll on to the wind tunnel${arrow}</button><button type="button" class="ghost race">Straight to the grid${arrow}</button></div>`;
  document.body.append(box);
  els = Object.fromEntries(['grab', 'line', 'card', 'marks', 'wind', 'whole', 'after', 'cue', 'race', 'up'].map(c => [c, box.querySelector('.' + c)]));
  Object.assign(els, { title: $('.title', box), h2: $('h2', box), text: $('.card p', box), fact: $('.card b', box), onto: $('.after span', box), auto: $('[data-auto]', box), path: $('.line path', box), dot: $('.line circle', box), slider: $('input', box), speed: $('.wind .v b span', box), down: $('.down', box), drag: $('.drag', box), scale: $$('.scale div b', box) });
  if (new URLSearchParams(location.search).has('bare')) box.classList.add('bare');

  const look = (place, k) => { const r = F1.rooms; if (!r || !F1.ready3d || !r.on) return; if (AP.on) takeControl(); r.show(place, k); };
  /* like the same button in the rail: the page scrolls there */
  const onward = () => railBtns[chapter(ONWARD[F1.rooms.on][0])].click();
  const step = by => { const r = F1.rooms, all = PARTS[r.on], i = all.indexOf(r.at) + by; if (i >= all.length) onward(); else if (i < 0) look(r.on, null); else look(r.on, all[i]); };
  const blow = kmh => { F1.rooms.target = kmh / 3.6; els.slider.value = kmh; };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'), r = F1.rooms; if (!b || b === els.auto || !r || !F1.ready3d || !r.on) return;
    if (b.dataset.k) look(r.on, +b.dataset.k);
    else if (b === els.after) step(1);
    else if (b === els.cue) onward();
    else if (b === els.whole) look(r.on, null);
    else if (b === els.race) { r.off(); r.ended(); }
    else if (b === els.up) { if (b.high) look('tunnel', null); else { look('tunnel', TUNNEL_VIEWS.findIndex(v => v.ceiling)); if (r.target * 3.6 < LIFTS + 5) blow(USUAL); } }
  });
  els.slider.addEventListener('input', () => { const r = F1.rooms; if (!r || r.on !== 'tunnel') return; els.wind.classList.remove('fresh'); const kmh = +els.slider.value; if (r.film) look('tunnel', r.at); r.target = kmh / 3.6; });
  /* looking around: while the tour runs the camera goes back by itself */
  let held = null;
  els.grab.addEventListener('pointerdown', e => { held = [e.clientX, e.clientY]; els.grab.setPointerCapture(e.pointerId); });
  els.grab.addEventListener('pointermove', e => { if (!held || !F1.rooms) return; F1.rooms.camera.turn((e.clientX - held[0]) / innerWidth * 2.4, (e.clientY - held[1]) / innerHeight * 1.2); held = [e.clientX, e.clientY]; });
  for (const t of ['pointerup', 'pointercancel']) els.grab.addEventListener(t, () => { held = null; if (F1.rooms && F1.rooms.film) F1.rooms.camera.release(); });
  addEventListener('keydown', e => {
    const r = F1.rooms; if (!r || !r.on || !document.body.classList.contains('rooms') || e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { step(e.key === 'ArrowRight' ? 1 : -1); e.preventDefault(); } else if (e.key === 'Escape' && (r.at !== null || r.film)) look(r.on, null);
  });
}

/* the buttons on the car */
function furnish(place) {
  room = place; const list = LIST[place]; box.classList.toggle('garage', place === 'garage');
  els.marks.innerHTML = PARTS[place].filter(k => !list[k].ceiling).map(k => `<button type="button" class="mark" data-k="${k}"><i></i><span>${list[k].name}</span></button>`).join('');
  marks = $$('.mark', els.marks).map(el => ({ el, k: +el.dataset.k, view: list[+el.dataset.k], alpha: -1 }));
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
   the track. A glide that only passes by goes straight to where it leads. The first visit to a room gets its opening, the autopilot its tour */
const ROOMS = ['garage', 'tunnel'], TRACK = 2, toured = new Set();
let place = -1;
const nearest = y => anchors.reduce((best, a, i) => (Math.abs(a - y) < Math.abs(anchors[best] - y) ? i : best), 0);
/* is the tour in charge of chapter i? While the page loads nobody knows yet: then it is expected */
export const roomHere = i => !!on && i < TRACK && !F1.reduce && !document.body.classList.contains('no3d') && (!F1.ready3d || !!F1.rooms);
function follow(r) {
  if (place < 0) {
    document.body.classList.add('roomy'); autoBtns.push(els.auto); autoButton(els.auto);
    const cut = i => { if (AP.mode === 'glide') AP.mode = 'idle'; jumpTo(i); if (AP.on) dwellAt(i); };   /* a glide still on its way would pull the page back */
    r.moved = to => { place = ROOMS.indexOf(to); toured.add(to); cut(place); };
    r.ended = () => { place = TRACK; if (car.mode === 'race') toGrid(); cut(chapter('reflex')); };
  }
  const here = Math.min(TRACK, Math.round(view.ps)); if (here === place) return;
  const to = place >= 0 && AP.mode === 'glide' ? Math.min(TRACK, nearest(AP.to)) : here; if (to === place) return;
  const was = place, how = AP.on ? 'tour' : toured.has(ROOMS[to]) ? null : 'opening'; place = to;
  if (to === TRACK) r.off(); else { toured.add(ROOMS[to]); if (was >= 0 || to) r.enter(ROOMS[to], how); }   /* the page begins with the opening of the garage */
  if (was === TRACK || (to === TRACK && was >= 0)) flash();
}

export function roomsStep() {
  const r = on && F1.rooms; if (!F1.ready3d) return;
  if (!r) { if (place < 0) { place = TRACK; secs[0].dataset.name = railBtns[0].textContent = 'Start'; } return; }
  follow(r); document.body.classList.toggle('rooms', !!r.on); if (!r.on) return;
  if (r.on && r.on !== room) furnish(r.on);
  const c = r.caption && !r.title ? r.caption : null, tunnel = r.on === 'tunnel', close = r.at !== null && !(LIST[room][r.at] || {}).whole, lit = r.level > 0.7 && !r.next, opened = r.t - startOf('tunnel');
  const flag = (name, yes) => { if (box.classList.contains(name) !== !!yes) box.classList.toggle(name, !!yes); }, put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  els.title.style.opacity = r.title; flag('titled', r.title > 0.02); flag('told', c); flag('close', close); flag('touring', r.film && r.tour); flag('resting', !r.film && !close && lit); flag('air', tunnel && lit && !(r.film && opened < 3)); flag('tinted', r.colours > 0.5 && (!r.film || opened > 8));
  if (c && c.name !== shown) { shown = c.name; els.h2.textContent = c.name; els.text.textContent = c.text; els.fact.textContent = c.fact || ''; }
  if (close) { looked.add(LIST[room][r.at]); const k = PARTS[room][PARTS[room].indexOf(r.at) + 1]; put(els.onto, `Next: ${k === undefined ? ONWARD[room][1] : LIST[room][k].name}`); }

  /* the line from the card to the part */
  flag('points', c && !c.whole);
  if (c && !c.whole) {
    const q = onScreen(c.mark), card = els.card.getBoundingClientRect(), x0 = card.right, y0 = els.h2.getBoundingClientRect().bottom, len = Math.hypot(q.x - x0, q.y - y0) || 1, stop = 7 / len;
    els.path.setAttribute('d', `M${x0.toFixed(1)} ${y0.toFixed(1)}L${(q.x + (x0 - q.x) * stop).toFixed(1)} ${(q.y + (y0 - q.y) * stop).toFixed(1)}`); els.dot.setAttribute('cx', q.x.toFixed(1)); els.dot.setAttribute('cy', q.y.toFixed(1)); els.line.style.visibility = q.in ? '' : 'hidden';
  }
  /* the buttons on the car; in the opening they come when the car stands in the light. With the whole car on show every part has its button, also those at the back */
  const ready = lit && (!r.film || close || tunnel ? true : r.t > 9.5);
  const wind = tunnel && els.wind.getBoundingClientRect();
  for (const m of marks) {
    const q = onScreen(!close && m.view.spot || m.view.mark), see = ready && q.in && !(wind && q.x > wind.left - 12 && q.y < wind.bottom + 12) && (q.facing || !close) && m.k !== r.at;
    if (see || m.alpha > 0) m.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
    if (see !== (m.alpha > 0)) { m.alpha = see ? 1 : 0; m.el.style.opacity = m.alpha; m.el.style.pointerEvents = see ? '' : 'none'; m.el.tabIndex = see ? 0 : -1; }
    m.el.classList.toggle('seen', looked.has(m.view)); m.el.classList.toggle('left', (!close && m.view.left) || q.x > innerWidth * (tunnel ? 0.6 : 0.8));
  }

  if (!tunnel) return;
  const [down, drag] = forces(r.speed), kmh = Math.round(r.speed * 3.6);
  put(els.speed, String(kmh)); if (document.activeElement !== els.slider || r.film) els.slider.value = r.film ? kmh : r.target * 3.6;
  els.slider.style.setProperty('--v', (els.slider.value / FASTEST).toFixed(3));
  for (const [el, kg] of [[els.down, down], [els.drag, drag]]) { put(el.querySelector('b'), `${round(kg, 10)} kg`); el.style.setProperty('--w', Math.min(1, kg / MOST).toFixed(3)); }
  [LOW, 1, HIGH].forEach((k, i) => put(els.scale[i], `${round(kmh * k, 5)} km/h`));
  const can = down > WEIGHT; els.up.high = r.ceiling && (can || r.up > 0.02); put(els.up, els.up.high ? 'Back to the road' : can ? 'Drive on the ceiling' : `Drive on the ceiling at ${USUAL} km/h`);
}

import { F1, $, $$ } from '../core.js';
import { pit } from '../sim/physics.js';
import { pitLeave } from '../sim/lookahead.js';
import { lap, ghost, callGhost, dismissGhost } from '../sim/ghost.js';
import { secs, chapter, anchors } from './scroll.js';
import { AP } from './autopilot.js';
import { loaded } from './start-lights.js';
import { toggleSound } from './sound.js';

/* ---------- eras ---------- */
const ERAS = [
  [1950, 'First championship race, at Silverstone. Giuseppe Farina wins in an Alfa Romeo 158.', 350],
  [1959, 'Cooper wins with the engine behind the driver; soon every car follows.', 240],
  [1968, 'Wings arrive, and air starts pressing the car into the track.', 420],
  [1978, 'The Lotus 79 turns its whole underside into a wing: ground effect.', 500],
  [1986, 'Turbo peak: qualifying engines estimated at well over 1,200 hp.', 1300],
  [1989, 'Turbos banned; naturally aspirated V8, V10 and V12 engines take over.', 650],
  [2004, 'V10s rev to about 19,000 rpm, setting lap records that stand for years.', 900],
  [2014, '1.6-litre V6 turbo hybrids recover energy from braking and exhaust heat.', 900],
  [2022, 'Ground effect returns, and the Halo (since 2018) guards every cockpit.', 1000],
  [2026, 'Active aero, nearly half the power electric. Kimi Antonelli and Mercedes win the new era\'s first titles.', 1000]
];
/* ---------- the ghosts (sim/ghost.js): three of the rows are buttons that send a car of their year onto the lap beside the page's car ----------
   The first one starts by itself when the visitor arrives. On autopilot the three follow each other, until the visitor picks one. */
const GHOSTS = {
  1950: ['Alfa Romeo 158', 'No wings and little grip: slower everywhere, most of all in the fast corners.'],
  1986: ['Turbo, qualifying trim', 'Faster than today\'s car at the end of the long straight, slower through the corners.'],
  2004: ['V10', 'Twenty-two years older, and only about a second a lap slower.']
};
const YEARS = Object.keys(GHOSTS).map(Number), TURN = +$('#eras').dataset.dwell / YEARS.length;   /* seconds each of them has on autopilot */
$('#eraList').innerHTML = ERAS.map(([y, t, hp]) => {
  const runs = y in GHOSTS, tag = runs ? 'button' : 'div';
  return `<${tag} class="era${runs ? ' runs' : ''}"${runs ? ` type="button" data-year="${y}" aria-pressed="false"` : ''}><span class="eh"><b>${y}</b>${runs ? '<em>Race it</em>' : ''}<span>≈${hp.toLocaleString('en-US')} hp</span></span><i style="--w:${(hp / 1300 * 100).toFixed(0)}%"></i><span class="et">${t}</span></${tag}>`;
}).join('');
const btns = $$('#eraList .runs'), D = { year: $('#duYear'), name: $('#duName'), lap: $('#duLap'), late: $('#duLate'), gap: $('#duGap'), side: $('#duSide'), say: $('#duSay'), hear: $('#duHear') };
D.hear.addEventListener('click', () => { if (!F1.sound.on) toggleSound(); });
const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
let picked = false, stay = 0, shown = 0;
function send(year) {
  callGhost(year); stay = 0; shown = 0;
  btns.forEach(b => { const on = +b.dataset.year === year; b.setAttribute('aria-pressed', on); $('em', b).textContent = on ? 'On track' : 'Race it'; });
  D.year.textContent = year; [D.name.textContent, D.say.textContent] = GHOSTS[year];
  D.lap.textContent = `estimated lap ${clock(lap(year).time)}, your car ${clock(lap(2026).time)}`;
}
btns.forEach(b => b.addEventListener('click', () => { picked = true; send(+b.dataset.year); }));
send(YEARS[0]); dismissGhost();   /* the panel is never empty */
/* every frame, after the page has scrolled */
function erasStep(dt, now) {
  const i = chapter('eras'), away = Math.abs(F1.view.ps - i), passing = AP.mode === 'glide' && Math.abs(AP.to - anchors[i]) > 8;
  if (away > 0.5) { if (ghost.on) dismissGhost(); picked = false; return; }
  if (pit.on && !passing && loaded()) pitLeave();   /* whoever scrolls past Pit stop quickly has left the car in the pit lane, where no ghost can start beside it */
  if (!ghost.on) { if (away < 0.12 && !passing && loaded()) send(YEARS[0]); return; }
  stay += dt;
  if (stay > TURN && !picked && AP.on && AP.mode === 'dwell' && secs[AP.i].id === 'eras' && ghost.year !== YEARS.at(-1)) send(YEARS[YEARS.indexOf(ghost.year) + 1]);
  if (now - shown < 100) return;
  shown = now;
  D.hear.hidden = ghost.year !== 2004 || F1.sound.on === true;
  D.late.textContent = ghost.going ? Math.abs(ghost.late).toFixed(1) + ' s' : '–'; D.gap.textContent = ghost.going ? Math.round(Math.abs(ghost.gap)).toLocaleString('en-US') + ' m' : '–';
  D.side.textContent = !ghost.going ? 'waiting for your car' : ghost.gap < -1 ? 'ahead of your car' : ghost.gap < 1 ? 'side by side' : 'behind your car';
}

export { ERAS, erasStep };

/* Entry point of the page logic: simulation, HUD, scrolling, autopilot, game and sound.
   The 3D scene is a separate entry (js/scene/ or js/ultra/, started by js/gfx.js) that plugs in through F1.render.

   Rule for the ui/ modules, which import each other in a cycle: top-level code may only use
   core.js, state.js and sim/; anything from another ui/ module is used inside functions only
   (event handlers, the frame loop). Otherwise a module can run before the one it reads from. */
import { F1, $ } from './core.js';
import './sim/track.js';
import './sim/weather.js';
import { car, simStep } from './sim/physics.js';
import { tempo } from './sim/ending.js';
import './sim/lookahead.js';
import './ui/launch-chart.js';
import { ghostStep } from './sim/ghost.js';
import { erasStep } from './ui/eras.js';
import { hud } from './ui/hud.js';
import './ui/start-lights.js';
import { updateView } from './ui/scroll.js';
import { apStep } from './ui/autopilot.js';
import './ui/reaction-game.js';
import { sndStep } from './ui/sound.js';
import './ui/graphics.js';
import { roomsStep } from './ui/rooms-test.js';

/* ---------- 3D fallback ---------- */
F1.no3d = () => {
  if (F1.ready3d || document.body.classList.contains('no3d')) return;
  if (F1.gfx.mode === 'ultra') { F1.gfx.choose('classic', 'Ultra graphics could not start, so classic graphics are on'); return; }
  document.body.classList.add('no3d'); $('#load').textContent = 'The 3D view could not start in this browser; the live data still runs.';
  F1.onReady();
};
let limit = setTimeout(F1.no3d, 20000);
/* a scene that is still loading shows its progress and gets another 20 s */
F1.loading = text => { $('#load').textContent = text; clearTimeout(limit); limit = setTimeout(F1.no3d, 20000); };

/* ---------- main loop ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const slow = dt * tempo(car.s, F1.track.L);   /* time in the scene; the page itself keeps its own */
  simStep(slow);
  updateView(dt, now);
  apStep(now);
  ghostStep(slow); erasStep(dt, now);
  hud(now);
  if (F1.render) { try { F1.render(slow, now / 1000); } catch (e) { console.error(e); F1.render = null; } }
  sndStep(slow);
  roomsStep();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

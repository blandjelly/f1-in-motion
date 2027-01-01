import { F1, $, clamp } from '../core.js';
import { car, pit, where } from '../sim/physics.js';
import { at } from '../sim/track.js';
import { CARS, ghost, ghostDash } from '../sim/ghost.js';
import { weather } from '../sim/weather.js';
import { F1Audio } from '../audio/f1-audio.js';
import { Fireworks } from '../audio/fireworks.js';
import { RoomsSound } from '../audio/rooms.js';
import { toast } from './autopilot.js';

/* ---------- car sound (synthesised, off by default) ----------
   This file is the button and the link to the page; the sound itself is in js/audio/. */
const tag = $('script[type="audio/worklet"]');
/* the build puts the synthesizer inline, so it needs an address: a page opened from disk may load it only from data: */
const address = code => (location.protocol === 'file:' ? 'data:text/javascript;charset=utf-8,' + encodeURIComponent(code) : URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
const audio = F1.sound = new F1Audio({ worklet: tag.src || address(tag.textContent) });
audio.fireworks = new Fireworks(audio);
const rooms = F1.gfx.garage ? new RoomsSound(audio) : null;   /* the garage and the wind tunnel */
const sndBtn = $('#snd');
let busy = false;
async function toggleSound() {
  if (busy) return;
  busy = true;
  try { if (audio.on) await audio.stop(); else { placed = false; await audio.start(); } }
  catch (e) { console.warn('Sound not started:', e); toast('Sound is not available in this browser'); }
  busy = false;
  sndBtn.setAttribute('aria-pressed', audio.on ? 'true' : 'false');
  sndBtn.textContent = audio.on ? 'Sound on' : 'Sound off';
  return audio.on;
}
sndBtn.addEventListener('click', toggleSound);

/* The camera travels with the car, except in Pit stop, where it stands at the box until the car leaves and then
   follows it. In Eras it hangs over the whole circuit: that counts as travelling too, or the sound would come seconds late. */
const RIDE = id => ((id === 'pit' || id === 'finish') && F1.stage ? F1.stage.rig.follow : 1);
/* While the crew work and the engine only idles the rain is quieter, or it would draw the ear away from the car; it comes back as the car drives off (gone: seconds) */
const BOX_RAIN = 0.4, rainHeard = ({ gone }) => { const k = clamp((gone - 1.5) / 7, 0, 1); return BOX_RAIN + (1 - BOX_RAIN) * k * k * (3 - 2 * k); };
/* In Eras the ghost of 2004 is heard instead of the page's car, and from closer by (metres), or the air would swallow the high notes that make the V10 */
const V10_AWAY = 28;
let voice = 'car';
const EXHAUST = { back: 1.8, up: 0.4 };   /* where the sound comes from, in metres from the middle of the car */
const pos = { x: 0, y: EXHAUST.up, z: 0 }, fwd = { x: 1, y: 0, z: 0 };
/* without 3D: a listener just behind the car */
const chase = { matrixWorld: { elements: new Array(16).fill(0) }, updateMatrixWorld() {
  const e = this.matrixWorld.elements;
  e[0] = -fwd.z; e[2] = fwd.x; e[5] = 1; e[8] = -fwd.x; e[10] = -fwd.z;
  e[12] = pos.x - fwd.x * 4; e[13] = 1.2; e[14] = pos.z - fwd.z * 4; e[15] = 1;
} };
let placed = false;
/* every frame, after the scene has placed its camera */
function sndStep(dt) {
  if (rooms) rooms.update(F1.rooms);
  /* without the sound the bursts of the ending are thrown away, or turning it on late would play them all at once */
  if (!audio.on) { F1.ending.bursts.length = 0; audio.fireworks.stop(); return; }
  const v10 = ghost.going && ghost.year === 2004, heard = v10 ? ghostDash() : car;
  if (voice !== (v10 ? 'v10' : 'car')) { voice = v10 ? 'v10' : 'car'; placed = false; if (v10) audio.play('v10', CARS[2004].box); else audio.play(); }
  const tr = v10 ? at(ghost.s) : where(), x = tr.x - tr.tx * EXHAUST.back, z = -tr.y + tr.ty * EXHAUST.back;
  /* a chapter cut or a restart moves the car at once: that is no Doppler effect */
  if (!placed || Math.hypot(x - pos.x, z - pos.z) > heard.v * dt + 10) audio.reset(heard);
  placed = true;
  pos.x = x; pos.z = z; fwd.x = tr.tx; fwd.z = -tr.ty;
  const { ps, n, ids } = F1.view, p = clamp(ps, 0, n - 1), i = Math.floor(p), k = clamp((p - i - 0.15) / 0.7, 0, 1), f = k * k * (3 - 2 * k);   /* as the camera does */
  audio.update(dt, { position: pos, forward: fwd, car: heard, rideMax: v10 ? V10_AWAY : undefined, weather: { wet: weather.wet, rain: weather.rain * rainHeard(pit) }, camera: F1.stage ? F1.stage.camera : chase, ride: RIDE(ids[i]) + (RIDE(ids[i + 1]) - RIDE(ids[i])) * f });
  audio.fireworks.update(F1.ending, F1.stage ? F1.stage.camera : chase, car.v);
}

export { sndStep, toggleSound };

import { $ } from '../core.js';
import { car } from '../sim/physics.js';
import { toast } from './autopilot.js';

/* ---------- engine sound (synthesised, off by default) ---------- */
const snd = { ctx: null, on: false };
const sndBtn = $('#snd');
function sndInit() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain(); master.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
  const mk = (type, gain) => { const o = ctx.createOscillator(); o.type = type; const g = ctx.createGain(); g.gain.value = gain; o.connect(g).connect(lp); o.start(); return o; };
  snd.o1 = mk('sawtooth', 0.5); snd.o2 = mk('square', 0.22); snd.o3 = mk('sawtooth', 0.18);
  lp.connect(master).connect(ctx.destination);
  Object.assign(snd, { ctx, master, lp });
}
sndBtn.addEventListener('click', async () => {
  try {
    if (!snd.ctx) sndInit();
    snd.on = !snd.on;
    if (snd.on) await snd.ctx.resume();
    else setTimeout(() => { if (!snd.on && snd.ctx.state === 'running') snd.ctx.suspend(); }, 500);
  } catch (e) { snd.on = false; toast('Sound is not available in this browser'); }
  sndBtn.setAttribute('aria-pressed', snd.on ? 'true' : 'false');
  sndBtn.textContent = snd.on ? 'Sound on' : 'Sound off';
});
function sndStep() {
  if (!snd.ctx || snd.ctx.state !== 'running') return;
  const t = snd.ctx.currentTime, f = car.rpm / 20;
  snd.o1.frequency.setTargetAtTime(f, t, 0.03);
  snd.o2.frequency.setTargetAtTime(f / 2, t, 0.03);
  snd.o3.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.03);
  snd.lp.frequency.setTargetAtTime(500 + car.thr * 2600 + car.rpm * 0.1, t, 0.05);
  snd.master.gain.setTargetAtTime(snd.on ? 0.035 + car.thr * 0.05 : 0, t, 0.08);
}

export { sndStep };

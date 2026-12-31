// Connects the car and the camera to the synthesizer in engine.worklet.js: direction (HRTF), distance, Doppler, reverb.
import { Drivetrain } from './drivetrain.js';

const C = 343, REF = 7;
// Engine voices. Values are described in engine.worklet.js; you can add your own.
export const VOICES = {
  raw: { jitter: 0.45, steep: 0.9, body: 0.35, grit: 0.3, low: 1, high: 1, level: 0.87 },
  sharp: { jitter: 0.4, steep: 1.7, body: 0.25, grit: 0.4, low: -2, high: 4, level: 0.75 },
  deep: { jitter: 0.55, steep: 0.6, body: 0.5, grit: 0.25, low: 5, high: -3, level: 0.90 },
  v10: { engine: 'v10', jitter: 0.4, steep: 1.1, body: 0.3, grit: 0.22, low: 0, high: 2, level: 0.87 },   // the ghost of 2004
  classic: { jitter: 0, steep: 0, body: 0, grit: 0, low: 0, high: 0, level: 1 },
};
const DEFAULTS = {
  worklet: '',       // address of engine.worklet.js
  voice: 'raw',      // a name from VOICES or your own object
  metersPerUnit: 1,  // how many metres one unit of your scene is
  volume: 0.8, exhaust: 1, turbo: 1, mguk: 1, air: 1, reverb: 1,
  spray: 1, rain: 1, // tyres on water (part of the car), rain around the listener
  doppler: 1,        // 0 = none, 1 = realistic
  rolloff: 0.6,      // 1 = physical 1/distance; lower = distant car is louder
  rideMax: 400,      // metres: a camera that rides along never sounds farther away than this
};

const DRY = { wet: 0, rain: 0 };

export class F1Audio {
  constructor(options = {}) {
    this.opt = { ...DEFAULTS, ...options };
    this.drive = new Drivetrain(); this.hist = []; this.time = 0; this.ready = false; this.info = { distance: 0, pitch: 1 };
  }

  // Call from a click - browsers block sound without a user gesture.
  async start() {
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' });
    const resumed = this.ctx.resume();
    if (!this.loading) this.loading = this._build().catch(e => { this.loading = null; throw e; });
    await this.loading; await resumed; this.on = true;
    this.master.gain.setTargetAtTime(this.opt.volume, this.ctx.currentTime, 0.08);
  }
  async stop() {
    this.on = false; if (!this.ready) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    await new Promise(r => setTimeout(r, 150));
    if (!this.on) await this.ctx.suspend();
  }

  async _build() {
    const { ctx } = this;
    await ctx.audioWorklet.addModule(this.opt.worklet);
    const node = this.node = new AudioWorkletNode(ctx, 'f1-engine', { numberOfInputs: 0, numberOfOutputs: 3, outputChannelCount: [1, 1, 2] });
    this.panner = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'linear', rolloffFactor: 0, positionZ: -1 });
    const conv = this.conv = new ConvolverNode(ctx, { buffer: this._impulse() });
    this.wet = new GainNode(ctx, { gain: this.opt.reverb });
    this.master = new GainNode(ctx, { gain: 0 });
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 12, attack: 0.002, release: 0.12 });
    node.connect(this.panner, 0).connect(this.master);
    node.connect(conv, 1).connect(this.wet).connect(this.master);
    node.connect(this.master, 2);   // the rain falls all around: no direction, distance or echo
    this.master.connect(limiter).connect(ctx.destination);
    this.ready = true; this.set({});
    // In a hidden tab the animation stops, so the sound must go quiet too
    document.addEventListener('visibilitychange', () => { if (this.on) document.hidden ? ctx.suspend() : ctx.resume(); });
  }
  _impulse() { // open-track reverb: sparse early reflections + a quiet tail
    const fs = this.ctx.sampleRate, n = Math.floor(fs * 1.7), b = this.ctx.createBuffer(2, n, fs);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / fs; lp += (0.5 * Math.exp(-t * 2) + 0.06) * (Math.random() * 2 - 1 - lp);
        d[i] = lp * Math.exp(-t * 3.6) * Math.min(1, t / 0.03) * 0.5;
      }
      for (let k = 0; k < 7; k++) d[Math.floor(fs * (0.025 + 0.24 * Math.random()))] += (Math.random() - 0.5) * 0.9;
    }
    return b;
  }

  set(o) {
    Object.assign(this.opt, o); if (!this.ready) return;
    const { exhaust, turbo, mguk, air, volume, reverb } = this.opt, t = this.ctx.currentTime;
    this.node.port.postMessage({ mix: { exhaust, turbo, mguk, air }, voice: VOICES[this.opt.voice] || this.opt.voice });
    this.wet.gain.setTargetAtTime(reverb, t, 0.05);
    if (this.on) this.master.gain.setTargetAtTime(volume, t, 0.05);
  }

  // Another car is heard from now on: a voice from VOICES and its gearbox (see drivetrain.js); without them the page's own
  play(voice = DEFAULTS.voice, box) { this.drive.use(box); this.set({ voice }); }

  // After teleporting the car: clears history so the jump causes no false Doppler
  reset(car) { this.hist.length = 0; this.drive.reset(car); }

  /* Every frame, after placing the camera:
     position, forward - { x, y, z } in the 3D world (forward normalized), car - the simulation's F1.car,
     ride: 0 = trackside camera, 1 = camera moves with the car (no Doppler), weather: the simulation's F1.weather,
     rideMax: instead of the option of that name */
  update(dt, { position: p, forward: f, car, camera, ride = 0, weather = DRY, rideMax = this.opt.rideMax }) {
    const speed = car.v;
    this.drive.update(dt, car); this.time += dt;
    const m = this.opt.metersPerUnit, now = this.time, h = this.hist;
    h.push({ t: now, x: p.x * m, y: p.y * m, z: p.z * m, fx: f.x, fy: f.y, fz: f.z });
    while (h.length > 2 && h[0].t < now - 5.3) h.shift();

    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements, own = h[h.length - 1];
    let cx = e[12] * m, cy = e[13] * m, cz = e[14] * m;
    const far = Math.hypot(own.x - cx, own.y - cy, own.z - cz);
    if (ride >= 0.5 && far > rideMax) {
      const k = rideMax / far; cx = own.x + (cx - own.x) * k; cy = own.y + (cy - own.y) * k; cz = own.z + (cz - own.z) * k;
    }
    const dist = q => Math.hypot(q.x - cx, q.y - cy, q.z - cz);
    // The sound heard now was emitted earlier: find where the car was then.
    let q = own;
    if (ride < 0.5) {
      const late = s => now - s.t - dist(s) / C;
      let i = h.length - 1; while (i > 0 && late(h[i]) < 0) i--;
      const a = h[i], b = h[i + 1];
      if (b && late(a) >= 0) {
        const la = late(a), k = la / (la - late(b)); q = {};
        for (const n in a) q[n] = a[n] + (b[n] - a[n]) * k;
      } else q = a;
    }
    const d = Math.max(0.5, dist(q)), ux = (q.x - cx) / d, uy = (q.y - cy) / d, uz = (q.z - cz) / d;
    const facing = ux * q.fx + uy * q.fy + uz * q.fz;         // 1 = car driving away from the camera
    const vr = speed * facing * (1 - ride), k = this.opt.doppler;
    const rate = vr / (C + vr) * k;
    this.info = { distance: d, pitch: 1 - rate };
    if (!this.ready) return;

    const near = Math.max(d, REF), gain = (REF / near) ** this.opt.rolloff;
    const hs = 0.5, hr = Math.min(Math.abs(cy), 60);
    this.node.port.postMessage({
      engine: { ...this.drive.engine, wet: weather.wet * this.opt.spray }, rain: weather.rain * this.opt.rain,
      prop: {
        delay: d / C * k + 0.002, rate, gain, rear: 0.5 + 0.5 * facing * (1 - 0.3 * ride),
        echo: Math.max(0.00005, 2 * hs * hr / d / C),
        cutoff: 19000 / (1 + (d / 110) ** 1.15), send: 0.22 * Math.sqrt(gain) * Math.min(1, d / 25),
      },
    });
    // Direction in camera space -> HRTF
    const px = ux * e[0] + uy * e[1] + uz * e[2], py = ux * e[4] + uy * e[5] + uz * e[6], pz = ux * e[8] + uy * e[9] + uz * e[10];
    const t = this.ctx.currentTime;
    this.panner.positionX.setTargetAtTime(px, t, 0.025); this.panner.positionY.setTargetAtTime(py, t, 0.025);
    this.panner.positionZ.setTargetAtTime(pz, t, 0.025);
  }
}

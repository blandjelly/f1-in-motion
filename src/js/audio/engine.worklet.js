// Car sound synthesis (V6 turbo + MGU-K or V10, tyres on a dry or wet road), its propagation to the camera, and the rain around the listener.
// Runs on the audio thread. Don't import this file: index.html names it and f1-audio.js loads it.

const TAU = Math.PI * 2;
const C = 343; // speed of sound [m/s]
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

class Biquad {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = this.z1 = this.z2 = 0; }
  set(type, f, q, fs, db = 0) {
    const w = TAU * clamp(f, 10, fs * 0.45) / fs, c = Math.cos(w), al = Math.sin(w) / (2 * q);
    let b0, b1, b2, a0, a1 = -2 * c, a2;
    if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a2 = 1 - al; }
    else { const A = 10 ** (db / 40); b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

// Pipe: the wave reflects off the open end with its sign inverted.
class Pipe {
  constructor(seconds, gain, damp, fs) {
    this.buf = new Float32Array(Math.max(2, Math.round(seconds * fs)));
    this.i = 0; this.g = gain; this.k = damp; this.lp = 0;
  }
  run(x) {
    this.lp += this.k * (this.buf[this.i] - this.lp);
    const y = x - this.g * this.lp;
    this.buf[this.i] = y;
    if (++this.i === this.buf.length) this.i = 0;
    return y;
  }
}

// Impulse response of the exhaust and body: dense, irregular reflections. As the rpm
// climbs, harmonics sweep across its resonances and the timbre keeps moving.
function bodyImpulse(fs) {
  let seed = 4127; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
  const n = Math.round(fs * 0.018), h = new Float32Array(n); let lp = 0, e = 0;
  for (let i = 0; i < n; i++) { const t = i / fs; lp += 0.5 * (rnd() - lp); h[i] = lp * Math.exp(-t / 0.0042); }
  for (let k = 0; k < 9; k++) { const t = 0.0006 + 0.014 * ((rnd() + 1) / 2); h[Math.floor(t * fs)] += rnd() * 1.6 * Math.exp(-t / 0.007); }
  for (const v of h) e += v * v;
  return h.map(v => v / Math.sqrt(e));
}

// The engines. off: when each cylinder fires, in degrees of the 720 of a cycle, in the order of firing, the banks in turn; trim: how loud each one is;
// headers, tail: length of the pipes, in seconds; form: resonances [Hz, Q, dB]; open: how much of the highs gets through with the throttle closed, with load, with boost [Hz];
// calm: how uneven the firings are, 1 as in the V6; over: how loud it stays with the throttle closed; hybrid: turbo and MGU-K are there.
export const ENGINES = {
  // 90-degree V6, 3 crankpins: firing intervals alternate between 90 and 150 degrees.
  // This unevenness gives the V6 its rough character instead of a pure tone.
  v6: { off: [0, 90, 240, 330, 480, 570], trim: [1, 0.93, 1.05, 0.97, 0.95, 1.06], headers: [0.00135, 0.00148], tail: 0.0031,
    form: [[420, 1.1, 4], [1250, 1.3, 6], [2900, 1.2, 5]], open: [1500, 5200, 1200], calm: 1, over: 0.22, hybrid: true },
  // 90-degree V10, 5 crankpins: 90 and 54 degrees in turn. At 18,000 rpm that is 1,500 firings a second, and each bank alone sings at half of that, evenly: the scream.
  v10: { off: [0, 90, 144, 234, 288, 378, 432, 522, 576, 666], trim: [1, 0.97, 1.03, 0.98, 1.01, 0.96, 0.99, 1.04, 0.97, 1.02], headers: [0.00062, 0.00066], tail: 0.0017,
    form: [[780, 1.0, 5], [1700, 1.1, 5], [3600, 1.0, 4]], open: [3200, 8200, 0], calm: 0.45, over: 0.36, hybrid: false },
};

export class EngineSynth {
  constructor(fs) {
    this.fs = fs;
    const os = this.os = fs * 2; // exhaust runs at 2x oversampling
    this.t = { rpm: 5000, load: 0, boost: 0, harvest: 0, speed: 0, cut: 0, wet: 0 };
    this.s = { ...this.t }; this.rpm1 = 5000;
    // jitter: variation between firings, steep: wave steepening (rasp), body: resonance,
    // grit: roughness and noise, low/high: EQ [dB], level: loudness matching
    this.voice = { jitter: 0, steep: 0, body: 0, grit: 0, low: 0, high: 0, level: 1 };
    this.st = new Float32Array(256); this.si = 0;
    this.ir = bodyImpulse(fs); this.irN = this.ir.length; this.hb = new Float32Array(this.irN * 2); this.hi = 0;
    this.eqL = new Biquad(); this.eqH = new Biquad(); this.rough = new Biquad().set('bp', 170, 0.5, fs);
    this.air2 = new Biquad().set('bp', 5200, 0.6, os); this.fm = 0;
    this.mix = { exhaust: 1, turbo: 1, mguk: 1, air: 1 };
    this.cyc = 0; this.fade = 1; this.name = this.next = ''; this.build('v6');
    this.turboLP = new Biquad();
    this.dec = [new Biquad().set('lp', fs * 0.4, 0.54, os), new Biquad().set('lp', fs * 0.4, 1.31, os)];
    this.hiss = new Biquad().set('bp', 3400, 0.8, os);
    this.dcx = this.dcy = 0;
    this.p1 = this.p2 = this.p3 = this.p4 = 0; this.drift = 0; this.wob = 0;
    this.whNoise = new Biquad().set('bp', 5000, 6, fs);
    this.dump = 0; this.dumpBP = new Biquad().set('bp', 2600, 0.7, fs);
    this.tyreLP = new Biquad().set('bp', 750, 0.5, fs); this.windLP = new Biquad().set('lp', 380, 0.7, fs);
    this.sprayBP = new Biquad(); this.spray = 0; this.flut = 0;
    this.ex = 0; this.me = 0; this.ai = 0; this.n = 0;
  }

  build(name) {
    const { os } = this, k = this.kind = ENGINES[name], n = this.cyl = k.off.length; this.name = this.next = name;
    this.off = k.off.map(d => d / 720); this.trim = k.trim;
    this.dt = new Float64Array(n); this.shape = new Float64Array(n).fill(1); this.armed = new Uint8Array(n);
    this.amp = new Float64Array(n); this.last = new Float64Array(n).fill(1); this.pop = new Float64Array(n);
    this.headers = k.headers.map(t => new Pipe(t, 0.55, 0.55, os)); this.tail = new Pipe(k.tail, 0.42, 0.4, os);
    this.form = k.form.map(([f, q, db]) => new Biquad().set('pk', f, q, os, db));
  }

  // `engine`: a name from ENGINES. Another engine comes in after a short fade, with its voice.
  setVoice({ engine = 'v6', ...v }) {
    if (engine !== this.name) { this.next = engine; this.later = v; return; }
    this.next = engine; this.later = null;
    Object.assign(this.voice, v);
    this.eqL.set('pk', 230, 0.6, this.fs, this.voice.low); this.eqH.set('pk', 3600, 0.5, this.fs, this.voice.high);
  }

  fire(c) { // new firing in cylinder c: random cycle-to-cycle variation brings the sound to life
    const { load, cut, boost } = this.s;
    const on = load * (1 - cut);
    const jitter = (0.05 + 0.3 * (1 - on) + 0.16 * this.voice.jitter) * this.kind.calm;
    this.shape[c] = Math.exp(this.voice.jitter * this.kind.calm * 0.4 * (Math.random() * 2 - 1));
    this.amp[c] = (this.kind.over + (1 - this.kind.over) * on) * this.trim[c] * (1 + jitter * (Math.random() * 2 - 1));
    // Unburnt fuel in a hot exhaust: pops on lift-off and on gear changes
    const p = cut > 0.5 ? 0.45 : on < 0.12 && this.s.rpm > 6500 ? 0.035 + 0.05 * boost : 0;
    this.pop[c] = Math.random() < p ? 0.5 + Math.random() * 0.9 : 0;
  }

  step() { // one sample; result in this.ex / me / ai
    const { t, s, fs, voice: vo, cyl, kind } = this;
    if ((this.n++ & 15) === 0) {
      const k = 16 / fs, e = (tau) => 1 - Math.exp(-k / tau);
      s.load += (t.load - s.load) * e(0.018); s.boost += (t.boost - s.boost) * e(0.05);
      s.harvest += (t.harvest - s.harvest) * e(0.06); s.speed += (t.speed - s.speed) * e(0.05);
      s.cut += (t.cut - s.cut) * e(0.003);
      // The end of a fade is an exact 0: on a dry road the spray is not computed at all and the sound stays as it was
      s.wet += (t.wet - s.wet) * e(0.12); if (!t.wet && s.wet < 1e-4) s.wet = 0;
      if (s.wet) {
        const v = s.speed / 90;
        this.flut += (Math.random() * 2 - 1 - this.flut) * e(0.02); // water does not leave the tread evenly
        this.spray = 0.9 * s.wet * v ** 1.8 * (1 + 2.5 * this.flut);
        this.sprayBP.set('bp', 2600 + 2600 * v, 0.45, fs);          // faster = finer drops = brighter
      }
      this.drift += (Math.random() * 2 - 1 - this.drift) * e(0.03);
      if (t.load < 0.2 && this.prevLoad >= 0.2 && s.boost > 0.4) this.dump = s.boost;
      this.prevLoad = t.load; this.dump *= Math.exp(-k / 0.11);
      this.turboLP.set('lp', kind.open[0] + kind.open[1] * s.load * (1 - 0.6 * s.cut) + kind.open[2] * s.boost, 0.75, this.os);
      this.whF = 2700 + 4600 * s.boost; this.whNoise.set('bp', this.whF, 9, fs);
      if (this.next !== this.name || this.fade < 1) { // 50 ms down, the other engine, 50 ms up
        this.fade += this.next !== this.name ? -k / 0.05 : k / 0.05;
        if (this.fade <= 0) { this.fade = 0; this.build(this.next); if (this.later) this.setVoice({ engine: this.name, ...this.later }); s.rpm = this.rpm1 = t.rpm; s.load = t.load; s.boost = t.boost; this.dump = 0; }
        this.fade = Math.min(1, this.fade);
      }
    }
    const kr = 1 - Math.exp(-1 / (0.009 * fs));
    this.rpm1 += (t.rpm - this.rpm1) * kr; s.rpm += (this.rpm1 - s.rpm) * kr;
    const rpm = s.rpm * (1 + 0.012 * this.drift);

    // --- EXHAUST ---
    const inc = rpm / 120 / this.os, rise = 14 + 30 * s.load;
    let out = 0;
    for (let o = 0; o < 2; o++) {
      this.cyc += inc; if (this.cyc >= 1) this.cyc -= 1;
      const bank = [0, 0]; let env = 0;
      const nz = Math.random() * 2 - 1;
      for (let c = 0; c < cyl; c++) {
        let ph = this.cyc - this.off[c] - this.dt[c]; if (ph < 0) ph += 1;
        // Combustion never starts at exactly the same moment
        if (ph > 0.5 && ph < 0.9) { if (!this.armed[c]) { this.armed[c] = 1; this.dt[c] = vo.jitter * kind.calm * 0.0042 * (Math.random() + Math.random() + Math.random() - 1.5); } }
        else if (ph < 0.4) this.armed[c] = 0;
        if (ph < this.last[c]) this.fire(c);
        this.last[c] = ph;
        if (ph < 0.36) {
          const x = ph / 0.36, w = (1 - x) * (1 - x);
          const e = (1 - Math.exp(-rise * this.shape[c] * x)) * Math.exp(-3.2 / this.shape[c] * x) * w;
          const a = this.amp[c] * e;
          bank[c & 1] += a + this.pop[c] * e * (0.9 + 0.9 * nz);
          env += a;
        }
      }
      let y = this.headers[0].run(bank[0]) + 0.92 * this.headers[1].run(bank[1]);
      y += this.hiss.run(nz) * env * (0.55 + 1.1 * vo.grit) + this.air2.run(nz) * env * env * 1.5 * vo.grit;
      if (vo.steep) { // loud waves travel faster at their peaks and steepen, as in a trombone
        this.si = (this.si + 1) & 255; this.st[this.si] = y;
        const d = 24 - clamp(y * 7 * vo.steep * (0.35 + 0.65 * s.load), -18, 18), q = this.si - d, j = Math.floor(q), r = q - j;
        y = this.st[j & 255] * (1 - r) + this.st[(j + 1) & 255] * r;
      }
      y = this.tail.run(this.turboLP.run(y));
      const dc = y - this.dcx + 0.9985 * this.dcy; this.dcx = y; this.dcy = dc;
      y = Math.tanh(dc * (1.3 + 1.5 * s.load));
      for (const f of this.form) y = f.run(y);
      out = this.dec[1].run(this.dec[0].run(y));
    }
    if (vo.body) {
      const { ir, irN: N, hb } = this; if (--this.hi < 0) this.hi = N - 1;
      hb[this.hi] = hb[this.hi + N] = out;
      let acc = 0; for (let i = 0, j = this.hi; i < N; i++, j++) acc += ir[i] * hb[j];
      out = out * (1 - 0.6 * vo.body) + acc * vo.body;
    }
    if (vo.grit) out *= 1 + clamp(this.rough.run(Math.random() * 2 - 1) * 2.5 * vo.grit, -0.5, 0.5);
    out = this.eqH.run(this.eqL.run(out)) * vo.level;
    this.ex = out * (0.3 + 0.25 * s.load) * this.mix.exhaust; if (this.fade < 1) this.ex *= this.fade;

    // --- TURBO, MGU-K, GEARBOX ---
    const w = Math.random() * 2 - 1;
    // Frequency noise blurs pure sines into a natural whistle
    this.fm += 0.06 * (w - this.fm); const wob = this.fm * 0.5 * vo.grit, pure = 1 - 0.45 * vo.grit;
    this.p1 = (this.p1 + this.whF * (1 + 0.006 * this.drift + wob) / fs) % 1;
    const b2 = s.boost * s.boost;
    const turbo = (Math.sin(TAU * this.p1) * 0.035 * pure + this.whNoise.run(w) * 0.16) * b2 + this.dumpBP.run(w) * this.dump * 0.35;
    this.p2 = (this.p2 + rpm / 60 * 19 * (1 + wob * 0.6) / fs) % 1; this.p3 = (this.p3 + rpm / 60 * 9.5 / fs) % 1;
    const mguk = (Math.sin(TAU * this.p2) * 0.6 + Math.sin(TAU * this.p3 + 0.6 * Math.sin(TAU * this.p2)) * 0.5) * (0.012 + 0.048 * s.harvest) * pure;
    this.p4 = (this.p4 + s.speed * 13.5 / fs) % 1;
    const gear = Math.sin(TAU * this.p4 + 0.8 * Math.sin(2 * TAU * this.p4)) * 0.02 * Math.min(1, s.speed / 40);
    this.me = kind.hybrid ? turbo * this.mix.turbo + (mguk + gear) * this.mix.mguk : gear * this.mix.mguk;

    // --- TYRES AND AIR ---
    const v2 = (s.speed / 90) ** 2;
    this.ai = (this.tyreLP.run(w) * 0.28 + this.windLP.run(w) * 0.5) * v2 * this.mix.air;
    if (s.wet) this.ai += this.sprayBP.run(Math.random() * 2 - 1) * this.spray;
  }
}

export class Propagation {
  constructor(fs) {
    this.fs = fs; this.len = 1 << Math.ceil(Math.log2(fs * 4)); this.mask = this.len - 1;
    this.buf = new Float32Array(this.len); this.w = 0;
    this.t = { delay: 0.05, rate: 0, echo: 0.0005, gain: 0, cutoff: 18000, send: 0, rear: 0.5 };
    this.s = { gain: 0, cutoff: 18000, send: 0, rear: 0.5, echo: 0.0005 };
    this.dA = 0.05; this.dB = 0; this.x = 1; this.l1 = this.l2 = this.lg = this.lf = 0; this.a = 1;
    this.out = 0; this.rev = 0; this.n = 0;
  }
  read(d) { // fractional-delay read (Hermite interpolation)
    const p = this.w - clamp(d * this.fs, 2, this.len - 4), i = Math.floor(p), f = p - i, m = this.mask, b = this.buf;
    const a = b[(i - 1) & m], y = b[i & m], c = b[(i + 1) & m], e = b[(i + 2) & m];
    const c1 = 0.5 * (c - a), c2 = a - 2.5 * y + 2 * c - 0.5 * e, c3 = 0.5 * (e - a) + 1.5 * (y - c);
    return ((c3 * f + c2) * f + c1) * f + y;
  }
  step(ex, me, ai) {
    const { t, s, fs } = this;
    if ((this.n++ & 15) === 0) {
      const e = 1 - Math.exp(-16 / fs / 0.035);
      for (const k in s) s[k] += (t[k] - s[k]) * e;
      this.a = 1 - Math.exp(-TAU * s.cutoff / fs);
      this.fa = 1 - Math.exp(-TAU * (3200 + 15000 * s.rear) / fs);
    }
    // Directivity: exhaust dominates behind the car, turbo and mechanical noise in front
    this.lf += this.fa * (ex - this.lf);
    this.w = (this.w + 1) & this.mask;
    this.buf[this.w] = this.lf * (0.65 + 0.45 * s.rear) + me * (1.15 - 0.6 * s.rear) + ai;

    // Doppler emerges by itself: the delay changes as the CAR moves.
    t.delay += t.rate / fs;
    const err = t.delay - this.dA;
    this.dA += t.rate / fs + clamp(err * 3, -0.008, 0.008) / fs;
    // Camera movement (scroll) must not change the pitch - crossfade instead.
    if (this.x >= 1 && Math.abs(err) > 0.02) { this.dB = this.dA; this.dA = t.delay; this.x = 0; }
    let y = this.read(this.dA), g = this.read(this.dA + s.echo);
    if (this.x < 1) {
      this.dB += t.rate / fs; this.x = Math.min(1, this.x + 1 / (0.07 * fs));
      const a = Math.sin(this.x * Math.PI / 2), b = Math.cos(this.x * Math.PI / 2);
      y = y * a + this.read(this.dB) * b; g = g * a + this.read(this.dB + s.echo) * b;
    }
    this.lg += 0.45 * (g - this.lg);          // reflection off the asphalt (sweeping comb filter)
    y = (y + 0.55 * this.lg) * 0.75;
    this.l1 += this.a * (y - this.l1); this.l2 += this.a * (this.l1 - this.l2); // air absorption
    this.out = this.l2 * s.gain; this.rev = this.l2 * s.send;
  }
}

// Rain around the listener: it does not come from the car, so it skips Propagation. Two independent noises make it wide.
export class Rain {
  constructor(fs) {
    this.fs = fs; this.t = 0; this.s = 0; this.l = this.r = 0; this.n = 0;
    this.hiss = [0, 1].map(() => new Biquad().set('bp', 3000, 0.35, fs)); this.soft = [0, 1].map(() => new Biquad().set('lp', 7000, 0.6, fs));
    this.gust = 1; this.drop = new Biquad().set('bp', 2500, 5, fs); this.dl = this.dr = 0;
  }
  step() { // one sample; result in this.l / r
    if ((this.n++ & 15) === 0) {
      const k = 16 / this.fs;
      this.s += (this.t - this.s) * (1 - Math.exp(-k / 0.2)); if (!this.t && this.s < 1e-4) this.s = 0;
      if (this.s) this.gust += (1 + 9 * (Math.random() * 2 - 1) - this.gust) * (1 - Math.exp(-k / 0.8)); // slow and slight, or it sounds like a detuned radio
    }
    const { s } = this;
    if (!s) { this.l = this.r = 0; return; }
    let hit = 0;
    if (Math.random() < 26 * s / this.fs) { // a drop close by: a short tick of its own pitch and place
      const a = Math.random(), side = Math.random();
      hit = 0.3 + 1.7 * a * a * a; this.dl = 1 - 0.8 * side; this.dr = 0.2 + 0.8 * side;
      this.drop.set('bp', 1400 + 3600 * Math.random(), 5, this.fs);
    }
    const d = this.drop.run(hit) * 1.7, g = 0.145 * this.gust;
    this.l = (this.soft[0].run(this.hiss[0].run(Math.random() * 2 - 1)) * g + d * this.dl) * s;
    this.r = (this.soft[1].run(this.hiss[1].run(Math.random() * 2 - 1)) * g + d * this.dr) * s;
  }
}

class F1Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.e = new EngineSynth(sampleRate); this.p = new Propagation(sampleRate); this.r = new Rain(sampleRate);
    this.port.onmessage = ({ data }) => {
      if (data.engine) Object.assign(this.e.t, data.engine);
      if (data.prop) Object.assign(this.p.t, data.prop);
      if (data.mix) Object.assign(this.e.mix, data.mix);
      if (data.rain !== undefined) this.r.t = data.rain;
      if (data.voice) this.e.setVoice(data.voice);
    };
  }
  process(_, [dry, wet, rain]) {
    const { e, p, r } = this, a = dry[0], b = wet[0], left = rain[0], right = rain[1];
    for (let i = 0; i < a.length; i++) { e.step(); p.step(e.ex, e.me, e.ai); a[i] = p.out; b[i] = p.rev; r.step(); left[i] = r.l; right[i] = r.r; }
    return true;
  }
}
registerProcessor('f1-engine', F1Processor);

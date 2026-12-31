// The fireworks of the ending: every burst of F1.ending.bursts is heard late and dull, about as loud as the car that coasts to a stop.
// The fountains of sparks beside the track (jet: true) hiss close by.
// A few noise buffers are computed once; a bang is one of them played at its own pitch and level.
const C = 343 * 2;           /* m/s, twice as fast as in life: otherwise the first bang comes when the car has almost stopped */
const LEVEL = 0.3;           /* gain of a shell of middle size, 700 m away */
const VOICES = 16;           /* bursts that sound or are on their way at the same time */
const SEND = 0.25;           /* share that goes to the reverb of the car */
const MOVING = 0.85;         /* and while the car still moves */
const HISS = 0.3, NEAR = 25, JETS = 24;   /* gain of a fountain, the metres within which it is no louder, and how many sound at the same time */
const FADE = 0.08;           /* seconds to silence when they are dropped */

/* one-pole low-pass in place */
function low(d, fs, f) { const k = 1 - Math.exp(-2 * Math.PI * f / fs); let y = 0; for (let i = 0; i < d.length; i++) d[i] = y += k * (d[i] - y); return d; }
const noise = n => Float32Array.from({ length: n }, () => Math.random() * 2 - 1);
function scale(d, peak = 1) { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= peak / m; return d; }

/* a thump, a soft body, a long rolling tail and a few echoes from the city; 3.2 s at its own pitch */
function bang(ctx) {
  const fs = ctx.sampleRate, n = Math.floor(fs * 3.2), buf = ctx.createBuffer(1, n, fs), d = buf.getChannelData(0);
  const attack = t => (t < 0.012 ? 0.5 - 0.5 * Math.cos(Math.PI * t / 0.012) : 1);
  const body = scale(low(low(noise(n), fs, 480), fs, 700)), tail = scale(low(low(noise(n), fs, 190), fs, 300));
  const hit = new Float32Array(n), f0 = 50 + 10 * Math.random(); let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / fs; phase += 2 * Math.PI * (f0 + 40 * Math.exp(-t / 0.07)) / fs;
    hit[i] = attack(t) * (0.5 * Math.sin(phase) * Math.exp(-t / 0.13) + 1.25 * body[i] * Math.exp(-t / 0.15));
  }
  const roll = Array.from({ length: 32 }, () => 0.35 + 1.3 * Math.random());
  for (let i = 0; i < n; i++) {
    const t = i / fs, u = t / 0.11, j = Math.floor(u), r = roll[j] + (roll[j + 1] - roll[j]) * (u - j);
    d[i] = hit[i] + 0.45 * tail[i] * r * (1 - Math.exp(-t / 0.09)) * Math.exp(-t / 0.8);
  }
  const far = low(hit.slice(), fs, 320);
  for (let k = 0, t = 0.12; k < 4; k++) {
    t += 0.1 + 0.22 * Math.random(); const at = Math.floor(t * fs), g = 0.6 * 0.72 ** k * (0.6 + 0.8 * Math.random());
    for (let i = at; i < n; i++) d[i] += g * far[i - at];
  }
  const rumble = low(d.slice(), fs, 45);   /* little under 45 Hz: small loudspeakers do not play it, it would only take the level */
  for (let i = 0; i < n; i++) d[i] = (d[i] - rumble[i]) * Math.min(1, i / (fs * 0.004), (n - 1 - i) / (fs * 0.5));
  scale(d);
  return buf;
}
/* the crackle of a willow: sparse small snaps, thickest in the middle of 1.8 s */
function crackle(ctx) {
  const fs = ctx.sampleRate, n = Math.floor(fs * 1.8), buf = ctx.createBuffer(1, n, fs), d = buf.getChannelData(0);
  for (let k = 0; k < 60; k++) {
    const at = Math.floor((n - fs * 0.03) * (Math.random() + Math.random()) / 2), g = 0.25 + 0.75 * Math.random() ** 2, len = Math.floor(fs * 0.012);
    for (let i = 0; i < len; i++) d[at + i] += g * (Math.random() * 2 - 1) * Math.min(1, i / (fs * 0.001)) * Math.exp(-i / (fs * 0.002));
  }
  low(low(d, fs, 3200), fs, 3200);
  const under = low(d.slice(), fs, 700);
  for (let i = 0; i < n; i++) d[i] -= under[i];
  scale(d);
  return buf;
}

/* a fountain: a soft thump as it goes off, then hiss and crackle for as long as it burns, 2.6 s */
function hiss(ctx) {
  const fs = ctx.sampleRate, n = Math.floor(fs * 2.6), buf = ctx.createBuffer(1, n, fs), d = buf.getChannelData(0);
  const air = low(noise(n), fs, 5200), under = low(air.slice(), fs, 900), thump = scale(low(low(noise(n), fs, 260), fs, 400)), rough = scale(low(noise(n), fs, 28)), snaps = crackle(ctx).getChannelData(0);
  for (let i = 0; i < n; i++) {
    const t = i / fs, on = (1 - Math.exp(-t / 0.02)) * (0.45 + 0.55 * Math.exp(-t / 0.3)) * Math.min(1, Math.max(0, (2.55 - t) / 0.7));
    d[i] = on * ((air[i] - under[i]) * (0.8 + 0.5 * rough[i]) + 0.35 * (snaps[i % snaps.length] || 0)) + 0.8 * thump[i] * Math.min(1, t / 0.008) * Math.exp(-t / 0.09);
  }
  scale(d);
  return buf;
}

export class Fireworks {
  constructor(audio) {
    this.audio = audio; this.voices = new Set(); this.jets = new Set(); this.run = 0;
    /* a hidden tab freezes the sound: what was on its way would come in the wrong place later */
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stop(true); });
  }
  _build() {
    if (this.bus) return;
    const { ctx, master, conv } = this.audio;
    this.bus = new GainNode(ctx); this.bus.connect(master); this.bus.connect(new GainNode(ctx, { gain: SEND })).connect(conv);
    this.bangs = Array.from({ length: 4 }, () => bang(ctx)); this.crackles = [crackle(ctx), crackle(ctx)]; this.hisses = [hiss(ctx), hiss(ctx), hiss(ctx)];
  }
  /* every frame while the sound is on: takes the new bursts; ending: F1.ending, camera: the listener, speed: of the car, m/s */
  update({ on, run, bursts }, camera, speed) {
    if (!on || run !== this.run) this.stop();
    this.run = run;
    const fresh = bursts.splice(0);
    if (!on || !this.audio.ready) return;
    this._build();   /* at the cut into the ending, not at the first bang */
    this.bus.gain.setTargetAtTime(speed > 1 ? MOVING : 1, this.audio.ctx.currentTime, 0.6);
    for (const b of fresh) this.play(b, camera);
  }
  /* b: { x, y, z, big, willow } or { x, y, z, jet }, now: the time of the burst on the audio clock */
  play(b, camera, now = this.audio.ctx.currentTime) {
    const { jet } = b, voices = jet ? this.jets : this.voices; if (voices.size >= (jet ? JETS : VOICES)) return;
    this._build();
    const { ctx } = this.audio, e = camera.matrixWorld.elements;
    const dx = b.x - e[12], dy = b.y - e[13], dz = b.z - e[14], d = Math.max(1, Math.hypot(dx, dy, dz));
    /* a bigger shell sounds deeper and, played slower, longer */
    const rate = jet ? 0.9 + 0.2 * Math.random() : (115 / b.big) ** 0.7 * (0.92 + 0.16 * Math.random()), level = jet ? HISS * NEAR / Math.max(NEAR, d) : LEVEL * Math.sqrt(700 / Math.max(300, d)) * (b.big / 115) ** 0.6 * (0.75 + 0.45 * Math.random());
    const gain = new GainNode(ctx, { gain: level }), pan = new StereoPannerNode(ctx, { pan: 0.7 * (dx * e[0] + dy * e[1] + dz * e[2]) / d });
    gain.connect(pan).connect(this.bus);
    const voice = { gain, pan, voices, nodes: [], left: 0, at: now + d / C };
    const add = (buffer, at, playbackRate, ...chain) => {
      const src = new AudioBufferSourceNode(ctx, { buffer, playbackRate });
      [src, ...chain, gain].reduce((a, z) => a.connect(z));
      voice.nodes.push(src, ...chain); voice.left++;
      src.onended = () => { if (!--voice.left) this._free(voice); };
      src.start(at);
    };
    const pick = list => list[Math.floor(Math.random() * list.length)];
    if (jet) add(pick(this.hisses), voice.at, rate);
    else add(pick(this.bangs), voice.at, rate, new BiquadFilterNode(ctx, { type: 'lowpass', Q: -3, frequency: (650 + 700 * Math.random()) * 700 / Math.max(300, d) }));
    /* -16 dB under the bang, and after it */
    if (b.willow) add(pick(this.crackles), voice.at + 0.45 + 0.4 * Math.random(), 0.85 + 0.3 * Math.random(), new GainNode(ctx, { gain: 0.16 }));
    voices.add(voice);
  }
  _free(v) { for (const n of v.nodes) n.disconnect(); v.gain.disconnect(); v.pan.disconnect(); v.voices.delete(v); }
  /* drops everything, what has not started never does; hard: at once, for a context that is about to be suspended */
  stop(hard = false) {
    const all = [...this.voices, ...this.jets]; if (!all.length) return;
    const t = this.audio.ctx.currentTime;
    for (const v of all) {
      if (!hard) { v.gain.gain.setValueAtTime(v.gain.gain.value, t); v.gain.gain.linearRampToValueAtTime(0, t + FADE); }
      for (const n of v.nodes) if (n.stop) n.stop(hard ? t : t + FADE + 0.01);
      if (hard) this._free(v);
    }
    this.voices.clear(); this.jets.clear();
  }
}

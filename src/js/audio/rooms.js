// The sound of the garage and the wind tunnel (ui/rooms.js): lamps that switch on with a thud, the quiet hum of the room, the fan and the wind.
// It goes past the master gain of the car's sound, which is silent meanwhile.
const LEVEL = { all: 0.55, hum: 0.018, wind: 0.34, fan: 0.1, thud: 0.5 };

/* pink-like noise, two seconds that repeat */
function noise(ctx) {
  const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + w * 0.03; b = 0.963 * b + w * 0.08; c = 0.57 * c + w * 0.25; d[i] = (a + b + c) * 0.9; }
  const m = Math.floor(ctx.sampleRate * 0.05); for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * k + d[n - m + i] * (1 - k); }   /* joins end and beginning */
  return buf;
}
/* a relay and the hall around it: a dull knock, a click, and a tail */
function thud(ctx) {
  const fs = ctx.sampleRate, n = Math.floor(fs * 0.9), buf = ctx.createBuffer(1, n, fs), d = buf.getChannelData(0); let low = 0;
  for (let i = 0; i < n; i++) { const t = i / fs, w = Math.random() * 2 - 1; low += 0.05 * (w - low); d[i] = Math.min(1, t / 0.002) * (Math.sin(2 * Math.PI * (62 + 50 * Math.exp(-t / 0.02)) * t) * Math.exp(-t / 0.07) * 0.7 + w * Math.exp(-t / 0.004) * 0.3 + low * Math.exp(-t / 0.22) * 1.6); }
  return buf;
}

export class RoomsSound {
  constructor(audio) { this.audio = audio; this.lit = new Map(); }
  build() {
    const ctx = this.ctx = this.audio.ctx, gain = g => new GainNode(ctx, { gain: g }), loop = (buffer, to) => { const s = new AudioBufferSourceNode(ctx, { buffer, loop: true }); s.connect(to); s.start(); return s; };
    this.out = gain(0); this.out.connect(ctx.destination); const air = noise(ctx); this.knock = thud(ctx);
    this.hum = gain(0); this.hum.connect(this.out); for (const [f, g] of [[100, 1], [200, 0.45], [300, 0.2]]) { const o = new OscillatorNode(ctx, { frequency: f }), q = gain(g); o.connect(q).connect(this.hum); o.start(); }
    this.tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 200, Q: 0.4 }); this.wind = gain(0); this.tone.connect(this.wind).connect(this.out); loop(air, this.tone);
    this.blades = new OscillatorNode(ctx, { type: 'triangle', frequency: 30 }); this.fan = gain(0); this.blades.connect(this.fan).connect(this.out); this.blades.start();
  }
  /* every frame: the scene's F1.rooms; silent when it is off */
  update(rooms) {
    const on = !!(rooms && rooms.on && this.audio.on && this.audio.ready); if (!on && !this.out) return;
    if (!this.out) this.build();
    const t = this.ctx.currentTime, to = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k);
    if (on !== this.was) { this.was = on; to(this.out.gain, on ? LEVEL.all : 0, 0.15); this.audio.set({ volume: on ? 0 : 0.8 }); }
    if (!on) return;
    const v = rooms.on === 'tunnel' ? Math.min(1.2, rooms.speed / 83) : 0;
    to(this.hum.gain, LEVEL.hum * rooms.level); to(this.wind.gain, LEVEL.wind * v ** 1.6); to(this.tone.frequency, 160 + 1500 * v * v); to(this.fan.gain, LEVEL.fan * v * (1 - 0.5 * v)); to(this.blades.frequency, 18 + 92 * v);
    for (const l of rooms.lamps) {
      if (typeof l.k !== 'number') continue;
      const now = l.level > 0.3, old = this.lit.get(l); this.lit.set(l, now);
      if (now && old === false) { const s = new AudioBufferSourceNode(this.ctx, { buffer: this.knock, playbackRate: 0.9 + 0.2 * Math.random() }), g = new GainNode(this.ctx, { gain: LEVEL.thud }), p = new StereoPannerNode(this.ctx, { pan: (l.k - 1.5) * 0.35 }); s.connect(g).connect(p).connect(this.out); s.start(); }
    }
  }
}

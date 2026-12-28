import { V3, clamp, sstep } from './util.js';

/* ---------- tyre smoke ----------
   Soft puffs that stay where they were made while the car drives on: from the spinning rear tyres in the start and from a front wheel that locks for a moment
   under heavy braking. Only where the kit has smoke(), which is ultra.
   Returns update() and lock, the share of its speed each wheel has lost (1: it stands still and slides) */
const MOST = 240, TONE = [0.8, 0.85, 0.93];     /* puffs; their colour, a little blue against the warm lamps */
/* step: metres between two puffs along the way of a tyre; drag: how much of the car's speed the smoke keeps at first */
const START = { step: 0.3, life: [0.9, 2.2], size: [0.16, 1.9], up: 0.75, drag: 0.42, thick: 0.27 };
const LOCK = { step: 0.34, life: [0.7, 1.7], size: [0.2, 1.7], up: 0.7, drag: 0.3, thick: 0.3 };
export function buildSmoke(scene, carRoot, wheelPos, TR, kit) {
  const lock = [0, 0, 0, 0];
  if (!kit.smoke) return { lock, update() {} };
  const cloud = kit.smoke(MOST); scene.add(cloud.object);
  const { place, look, tone } = cloud;          /* place: x, y, z, size; look: angle, opacity, which part of the picture, 0; tone: r, g, b */
  const puffs = Array.from({ length: MOST }, () => ({ left: 0 })), past = wheelPos.map(() => new V3()), now = new V3(), way = new V3();
  for (let k = 0; k < MOST; k++) tone.set(TONE, k * 4);
  let next = 0, known = false, zone = null, locks = null;
  const pick = ([a, b]) => a + (b - a) * Math.random();

  /* age: seconds since the tyre passed the place, for the puffs of one frame */
  function puff(kind, x, z, v, Fw, much, age) {
    const p = puffs[next]; next = (next + 1) % MOST;
    p.kind = kind; p.life = pick(kind.life) * (0.7 + 0.3 * much); p.left = p.life - age; p.much = kind.thick * much * (0.7 + 0.6 * Math.random());
    const along = v * kind.drag * (0.5 + 0.5 * Math.random());   /* the air behind a tyre goes along with it for a moment */
    p.vx = Fw.x * along + (Math.random() - 0.5) * 1.1; p.vz = Fw.z * along + (Math.random() - 0.5) * 1.1; p.vy = kind.up * (0.5 + Math.random());
    p.x = x + (Math.random() - 0.5) * 0.22 + p.vx * age; p.y = 0.1 + Math.random() * 0.08; p.z = z + (Math.random() - 0.5) * 0.22 + p.vz * age;
    p.big = kind.size[1] * (0.65 + 0.7 * Math.random()); p.angle = Math.random() * 6.28; p.turn = (Math.random() - 0.5) * 1.4; p.part = Math.random();
  }

  function update(dt, car, Fw, tr, { wBrk, inPit }) {
    /* which tyres make how much */
    const much = [0, 0, 0, 0], racing = car.mode === 'race' && !inPit;
    if (racing && car.t < 2.6 && car.thr > 0.5) much[2] = much[3] = sstep(0, 0.12, car.t) * sstep(2.4, 0.5, car.t) * sstep(34, 20, car.v);
    /* one short lock-up in a braking zone: always in Braking, now and then elsewhere. The wheel on the inside of the corner carries the least load:
       wheel 1 is on the driver's left, and a positive curve turns left */
    if (car.brakeEv !== zone) { zone = car.brakeEv; locks = zone && racing && zone.v0 > 230 && Math.random() < 0.3 + wBrk ? { from: 44 + Math.random() * 16, t: 0, wheel: 0, on: false } : null; }
    lock[0] = lock[1] = 0;
    if (locks && car.brk > 0.5) {
      if (!locks.on && car.v < locks.from) { let i = tr.i; for (let k = 0; k < 60 && Math.abs(TR.kap[i]) < 0.015; k++) i = (i + 1) % TR.N; locks.on = true; locks.wheel = TR.kap[i] > 0 ? 1 : 0; }
      if (locks.on && locks.t < 0.75) { locks.t += dt; const h = sstep(0, 0.08, locks.t) * sstep(0.75, 0.55, locks.t); lock[locks.wheel] = h; much[locks.wheel] = h; }
    }
    /* evenly along the way of each tyre since the last frame */
    wheelPos.forEach(([x, z], k) => {
      now.set(x - 0.15, 0, z).applyMatrix4(carRoot.matrixWorld);
      const far = known ? way.subVectors(now, past[k]).length() : 0, kind = k > 1 ? START : LOCK;
      if (much[k] > 0.03 && dt > 0 && far < 12) {
        const n = far / (kind.step + (k > 1 ? car.v * 0.012 : 0)) + (car.v < 6 ? dt * 60 * much[k] : 0), m = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
        for (let i = 0; i < m; i++) { const f = (i + Math.random()) / m; puff(kind, past[k].x + way.x * f, past[k].z + way.z * f, car.v, Fw, much[k], dt * (1 - f)); }
      }
      past[k].copy(now);
    });
    known = true;
    let any = false;
    for (let k = 0; k < MOST; k++) {
      const p = puffs[k], a = k * 4;
      if (p.left <= 0) { if (look[a + 1]) look[a + 1] = place[a + 3] = 0; continue; }
      p.left -= dt; any = true;
      const age = 1 - Math.max(0, p.left) / p.life, slow = Math.exp(-dt * 3.2);
      p.vx *= slow; p.vz *= slow; p.vy *= Math.exp(-dt * 0.7); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.angle += p.turn * dt;
      const size = p.kind.size[0] + (p.big - p.kind.size[0]) * (1 - (1 - age) ** 2.2);
      place[a] = p.x; place[a + 1] = p.y + size * 0.22; place[a + 2] = p.z; place[a + 3] = size;
      look[a] = p.angle; look[a + 1] = p.much * clamp(age * 12, 0, 1) * (1 - age) ** 1.5; look[a + 2] = p.part;
    }
    cloud.object.visible = any || !window.F1.ready3d;   /* its shader is built while the page loads */
    if (any) cloud.touch();
  }
  return { lock, update, cloud };
}

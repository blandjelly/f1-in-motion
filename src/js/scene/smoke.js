import { V3, clamp, sstep } from './util.js';

/* ---------- tyre smoke and dust ----------
   Soft puffs that stay where they were made while the car drives on: smoke of the spinning rear tyres in the start, of a front wheel that locks for a moment
   under heavy braking, and dust that the outer wheels throw up at the edge of the track in fast corners. Only where the kit has smoke(), which is ultra.
   Returns update() and lock, the share of its speed each wheel has lost (1: it stands still and slides) */
const MOST = 240, STEP = 0.3;                   /* puffs; metres between two along the way of a tyre */
const KINDS = {
  smoke: { life: [0.9, 2.2], size: [0.16, 1.9], up: 0.75, drag: 0.42, tone: [0.82, 0.84, 0.88], thick: 0.27 },
  dust: { life: [0.7, 1.5], size: [0.14, 1.5], up: 0.35, drag: 0.5, tone: [0.72, 0.62, 0.5], thick: 0.28 }
};
export function buildSmoke(scene, carRoot, wheelPos, TR, kit) {
  const lock = [0, 0, 0, 0];
  if (!kit.smoke) return { lock, update() {} };
  const cloud = kit.smoke(MOST); scene.add(cloud.object);
  const { place, look, tone } = cloud;          /* place: x, y, z, size; look: angle, opacity, which part of the picture, 0; tone: r, g, b */
  const puffs = Array.from({ length: MOST }, () => ({ left: 0 })), past = wheelPos.map(() => new V3()), now = new V3(), way = new V3();
  let next = 0, known = false, zone = null, locks = null, launchT = 0;
  const pick = ([a, b]) => a + (b - a) * Math.random();

  function puff(kind, x, z, v, Fw, much) {
    const p = puffs[next], k = KINDS[kind]; next = (next + 1) % MOST;
    p.kind = k; p.left = p.life = pick(k.life) * (0.7 + 0.3 * much); p.much = k.thick * much * (0.7 + 0.6 * Math.random());
    p.x = x + (Math.random() - 0.5) * 0.22; p.y = 0.1 + Math.random() * 0.08; p.z = z + (Math.random() - 0.5) * 0.22;
    const along = v * k.drag * (0.5 + 0.5 * Math.random());   /* the air behind a tyre goes along with it for a moment */
    p.vx = Fw.x * along + (Math.random() - 0.5) * 1.1; p.vz = Fw.z * along + (Math.random() - 0.5) * 1.1; p.vy = k.up * (0.5 + Math.random());
    p.big = k.size[1] * (0.65 + 0.7 * Math.random()); p.angle = Math.random() * 6.28; p.turn = (Math.random() - 0.5) * 1.4; p.part = Math.random();
  }

  function update(dt, car, Fw, tr, { wBrk, inPit }) {
    /* which tyres make how much of what */
    const much = [0, 0, 0, 0], kinds = ['smoke', 'smoke', 'smoke', 'smoke'], racing = car.mode === 'race' && !inPit;
    if (racing && car.t < 2.6 && car.thr > 0.5) launchT = car.t; else launchT = 9;
    if (launchT < 2.6) much[2] = much[3] = sstep(0, 0.12, launchT) * sstep(2.4, 0.5, launchT) * sstep(34, 20, car.v);
    /* one short lock-up in a braking zone: always in Braking, now and then elsewhere. The wheel on the inside of the corner carries the least load */
    if (car.brakeEv !== zone) { zone = car.brakeEv; locks = zone && racing && zone.v0 > 230 && Math.random() < 0.3 + wBrk ? { from: 44 + Math.random() * 16, t: 0, wheel: 0, on: false } : null; }
    lock[0] = lock[1] = 0;
    if (locks && car.brk > 0.5) {
      if (!locks.on && car.v < locks.from) { let i = tr.i; for (let k = 0; k < 60 && Math.abs(TR.kap[i]) < 0.015; k++) i = (i + 1) % TR.N; locks.on = true; locks.wheel = TR.kap[i] > 0 ? 1 : 0; }
      if (locks.on && locks.t < 0.75) { locks.t += dt; const h = sstep(0, 0.08, locks.t) * sstep(0.75, 0.55, locks.t); lock[locks.wheel] = h; much[locks.wheel] = h; }
    }
    /* dust at the edge of the track. Wheels 1 and 3 are the ones on the driver's left */
    const side = car.aT, edge = racing && Math.abs(side) > 9 && car.v > 25 ? sstep(9, 22, Math.abs(side)) : 0;
    if (edge) {
      const c = TR.C[tr.i], n = TR.nrm[tr.i], off = (tr.x - c[0]) * n[0] + (tr.y - c[1]) * n[1], at = sstep(3.8, 5, Math.abs(off)), left = off > 0;
      for (const k of left ? [1, 3] : [0, 2]) if (at * edge > much[k]) { much[k] = at * edge * (k > 1 ? 1 : 0.35); kinds[k] = 'dust'; }
    }
    /* evenly along the way of each tyre since the last frame */
    wheelPos.forEach(([x, z], k) => {
      now.set(x - 0.15, 0, z).applyMatrix4(carRoot.matrixWorld);
      const far = known ? way.subVectors(now, past[k]).length() : 0;
      if (much[k] > 0.03 && dt > 0 && far < 12) {
        const every = kinds[k] === 'dust' ? STEP * 2 : STEP + car.v * 0.012, n = far / every + (car.v < 6 ? dt * 60 * much[k] : 0), m = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
        for (let i = 0; i < m; i++) { const f = (i + Math.random()) / m; puff(kinds[k], past[k].x + way.x * f, past[k].z + way.z * f, car.v, Fw, much[k]); }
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
      tone.set(p.kind.tone, a);
    }
    cloud.object.visible = any || !window.F1.ready3d;   /* its shader is built while the page loads */
    if (any) cloud.touch();
  }
  return { lock, update, cloud };
}

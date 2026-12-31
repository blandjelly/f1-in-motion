import { V3, sstep } from './util.js';
import { onTrack } from './env-layout.js';

/* ---------- fountains of sparks along the straight after the line ----------
   Two rows in front of the walls. A pair goes off as the car comes near it, so they run ahead of it at its own pace and stay behind when it stands.
     fountains   kit.fountains(): one draw for all: sparks, the bright body in the middle and its light on the ground, worked out in the shader from the age of each one
     smoke       kit.haze(): one puff each
   One of each pair, on the left and on the right in turn, is written into F1.ending.bursts for the sound, with jet: true. light: what they give to the light on the car and the track (FLARE in fireworks.js) */
const ROW = { from: 64, to: 424, every: 7, o: 18.6 };   /* metres after the line, and beside the middle of the track: the walls stand at 20 */
const LEAD = [45, 90], PARK = 335;            /* metres ahead of the car, seen well from behind it also at speed: after the line, and where it stands (sim/ending.js), so that the last pair goes off too */
const SPARKS = 80, SMOKE = 6;                 /* sparks of one; seconds its smoke lasts */
/* for the shaders in the kits. Little blue, as in fireworks.js */
export const BURN = 2.3, AFTER = 1.7;         /* seconds: one burns, and its last sparks go out */
export const TALL = 6, BODY = [7, 4.2, 1.5], GOLD = [9, 4.6, 1.2], POOL = 9;   /* metres; colour of the body and of a spark; metres its light reaches on the ground */
export const JOINTS = 4;                      /* pairs of points along a spark */

export function buildFountains(scene, TR, kit, F1) {
  const rows = []; for (let s = ROW.from; s <= ROW.to; s += ROW.every) rows.push(s);
  const jets = rows.flatMap((s, row) => [1, -1].map(side => { const q = onTrack(TR, s, side * ROW.o); return { s, side, heard: side > 0 === row % 2 > 0, x: q.x, z: -q.y, age: -1, fired: false }; }));
  const each = SPARKS + 2, who = new Float32Array(jets.length * each * 4);   /* number of the fountain, two chances, what it is: 0 a spark, 1 the body, 2 the light on the ground */
  for (let k = 0; k < jets.length * each; k++) { const j = k % each; who.set([Math.floor(k / each), Math.random(), Math.random(), j < SPARKS ? 0 : j - SPARKS + 1], k * 4); }
  const fire = kit.fountains(who, jets.length), smoke = kit.haze(jets.length); scene.add(smoke.object, fire.object);
  smoke.object.renderOrder = -2; fire.object.renderOrder = 1;
  jets.forEach((q, k) => fire.data[k].set(q.x, 0, q.z, -1));
  const light = { much: 0, at: new V3() }; let seen = 0;
  return {
    light,
    /* dt: seconds of the page's clock */
    update(dt) {
      const { on, line, run, bursts } = F1.ending, { s } = F1.car, d = s > TR.L / 2 ? s - TR.L : s;
      if (run !== seen) { seen = run; jets.forEach((q, k) => { q.age = -1; q.fired = false; fire.data[k].w = -1; smoke.look[k * 4 + 1] = 0; }); }
      light.much = 0; light.at.set(0, 0, 0);
      if (!on) { fire.object.visible = smoke.object.visible = !F1.ready3d; return; }
      let burning = false, hazy = false; const reach = d + LEAD[0] + (LEAD[1] - LEAD[0]) * Math.min(1, Math.max(0, d) / PARK) ** 2; const tr = F1.where();
      jets.forEach((q, k) => {
        if (q.age >= 0) q.age += dt;
        else if (!q.fired && line >= 0 && reach >= q.s) { q.fired = true; q.age = 0; if (q.heard) { bursts.push({ x: q.x, y: 1.5, z: q.z, jet: true }); if (bursts.length > 16) bursts.shift(); } }
        if (q.age > Math.max(SMOKE, BURN + AFTER)) q.age = -1;
        const t = q.age, i = k * 4, { place, look, tone } = smoke; fire.data[k].w = t > BURN + AFTER ? -1 : t;
        if (t < 0) { look[i + 1] = 0; return; }
        if (t < BURN + AFTER) burning = true;
        const u = t / SMOKE, e = sstep(0, 0.15, t) * (1 - sstep(BURN - 0.4, BURN, t));
        if (u < 1) {
          hazy = true; place[i] = q.x + 0.3 * t; place[i + 1] = 3 + 0.9 * t; place[i + 2] = q.z + 1.1 * t; place[i + 3] = 4 + 7 * Math.sqrt(u);
          look[i] = k * 2.4 + 0.1 * t * q.side; look[i + 1] = 0.42 * sstep(0.2, 1.6, t) * (1 - u) ** 1.4; look[i + 2] = (k * 0.618) % 1;
          tone[i] = 0.5 * e; tone[i + 1] = 0.27 * e; tone[i + 2] = 0.1 * e;
        } else look[i + 1] = 0;
        const near = e * 0.12 / (1 + ((q.x - tr.x) ** 2 + (q.z + tr.y) ** 2) / 900); light.much += near; light.at.x += q.x * near; light.at.y += 3 * near; light.at.z += q.z * near;
      });
      fire.object.visible = burning; smoke.object.visible = hazy; if (hazy) smoke.touch();
    }
  };
}

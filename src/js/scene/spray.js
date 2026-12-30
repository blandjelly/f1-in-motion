import { V3, clamp, lerp, sstep } from './util.js';

/* ---------- spray ----------
   The water that the tyres throw up and the air behind the car carries: soft puffs that stay in the world while the car drives on, as the tyre smoke
   (smoke.js) does. In ultra the light of every puff is worked out in createNight() in ultra/night.js, in classic by the shader. Classic has fewer of them (kit.sprays), each a
   little thicker; `api.share` makes them fewer still on a slow computer. */
const FULL = 1900;
/* where it leaves the car (x, z in metres, nose +x), step: metres of road between two puffs; drag: how much of the car's speed it has at first;
   up, wide: its own speed; life in seconds; size in metres, from - to; thick: how much of the picture behind one puff it hides at most */
const FROM = [
  ...[0.8, -0.8].map(z => ({ x: -1.95, z, y: 0.3, step: 0.42, drag: 0.74, up: 4.4, wide: 2, life: [1, 2.5], size: [0.8, 4.4], thick: 0.21 })),    /* the rear tyres */
  { x: -2.7, z: 0, y: 0.4, step: 0.5, drag: 0.78, up: 6.2, wide: 1.3, life: [1.1, 2.7], size: [0.9, 4.8], thick: 0.19 },                                  /* the diffuser throws its water highest */
  ...[0.95, -0.95].map(z => ({ x: 1.3, z, y: 0.15, step: 0.55, drag: 0.62, up: 1, wide: 1.5, life: [0.35, 0.85], size: [0.45, 1.7], thick: 0.15 }))      /* a low mist beside the front tyres */
];
export function buildSpray(scene, carRoot, kit) {
  const MOST = kit.sprays, cloud = kit.spray(MOST); scene.add(cloud.object); cloud.object.visible = false; cloud.object.renderOrder = 9;   /* over the paint on the road and the fences, which are see-through too */
  const { place, look } = cloud, puffs = Array.from({ length: MOST }, () => ({ left: 0 })), past = FROM.map(() => new V3()), now = new V3(), way = new V3();
  const pick = ([a, b]) => lerp(a, b, Math.random()), about = () => Math.random() - 0.5;
  let next = 0, known = false; const rate = () => MOST / FULL * api.share;

  function puff(k, x, z, v, Fw, much, age) {
    const p = puffs[next], along = v * k.drag * (0.65 + 0.5 * Math.random()), out = about() * 2 * k.wide + Math.sign(k.z) * k.wide * 0.35; next = (next + 1) % MOST;
    p.k = k; p.life = pick(k.life); p.left = p.life - age; p.much = k.thick * (1 + 0.75 * (1 - rate())) * much * (0.6 + 0.8 * Math.random());
    p.vx = Fw.x * along - Fw.z * out; p.vz = Fw.z * along + Fw.x * out; p.vy = k.up * (0.25 + Math.random()) * (0.4 + 0.6 * much);
    p.x = x + about() * 0.2 + p.vx * age; p.y = k.y + about() * 0.15 + p.vy * age; p.z = z + about() * 0.2 + p.vz * age;
    p.big = k.size[1] * (0.6 + 0.7 * Math.random()); p.angle = Math.random() * 6.28; p.turn = about() * 1.6; p.part = Math.random();
  }
  /* wet: 0..1; the water goes up with the square of the speed */
  function update(dt, v, Fw, wet) {
    const much = wet * sstep(6, 80, v) ** 0.8;
    FROM.forEach((k, i) => {
      now.set(k.x, 0, k.z).applyMatrix4(carRoot.matrixWorld);
      const far = known ? way.subVectors(now, past[i]).length() : 0;
      if (much > 0.01 && dt > 0 && far < 12) {
        const n = far / k.step * rate(), m = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
        for (let j = 0; j < m; j++) { const f = (j + Math.random()) / m; puff(k, past[i].x + way.x * f, past[i].z + way.z * f, v, Fw, much, dt * (1 - f)); }
      }
      past[i].copy(now);
    });
    known = true;
    let any = false; const slow = Math.exp(-dt * 2.1), fall = Math.exp(-dt * 1.7);
    for (let n = 0; n < MOST; n++) {
      const p = puffs[n], a = n * 4;
      if (p.left <= 0) { if (look[a + 1]) look[a + 1] = place[a + 3] = 0; continue; }
      p.left -= dt; any = true;
      const age = 1 - Math.max(0, p.left) / p.life;
      p.vx *= slow; p.vz *= slow; p.vy = p.vy * fall - 0.55 * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; p.angle += p.turn * dt;
      const size = lerp(p.k.size[0], p.big, 1 - (1 - age) ** 2);
      place[a] = p.x; place[a + 1] = p.y + size * 0.2; place[a + 2] = p.z; place[a + 3] = size;
      look[a] = p.angle; look[a + 1] = p.much * clamp(age * 30, 0, 1) * (1 - age) ** 1.3; look[a + 2] = p.part;
    }
    cloud.object.visible = any || !window.F1.ready3d;   /* its shader is built while the page loads */
    if (any) cloud.touch();
    api.any = any;
  }
  const api = { update, cloud, count: MOST, any: false, share: 1 };
  return api;
}

import { V3, lerp, makeRnd, sstep } from './util.js';

/* ---------- the fireworks of the ending ----------
   Far behind the dome. They go up only while F1.ending runs, but are drawn once while the page loads, which builds their shaders. Three parts:
     sparks   kit.bursts(): one draw for all shells. The shader works out every place from the age of the shell, only `data` changes
     smoke    kit.haze(): puffs that stay where a shell burst, drift with the wind, and shine with the bursts near them
     FLARE    the light of the bursts on the track and the car: its colour (linear, 0..1 and more) and the way it comes from. Lights of each mode use it
   Every shell that bursts is written into F1.ending.bursts for the sound (ui/sound.js), which takes them out again:
   { x, y, z: the place in the 3D world, big: metres it opens to, willow: long falling trails that crackle }. At most BURSTS are kept while nobody listens */
const SHELLS = 16, SPARKS = 170, HEART = 0.3, PUFFS = 60, SMOKE = 13;   /* at most so many shells at a time; sparks of one, and the share of them in its middle; puffs; seconds one lasts, about */
/* where they go up, metres on the circuit's map: behind the dome at the end of the start straight, all in front of the cameras of ending-shots.js */
const SITES = [[880, -190], [930, 260], [1150, -90], [1190, 170], [760, 330]];
const INKS = [[1, 0.22, 0.05], [1, 0.6, 0.16], [0.2, 0.42, 1], [1, 0.16, 0.4], [1, 0.66, 0.34], [0.22, 1, 0.34]], GOLD = [1, 0.52, 0.14];
const BURSTS = 16;
/* for the shaders in the kits. Hardly any blue: white light would get the halo of a floodlight (glare.js) */
export const RISE = 1.3, HOT = [1, 0.58, 0.1], FLASH = [3.4, 2.2, 0.6], GLOW = 2.6;   /* seconds up; colour of what has just burst; the flash in the middle; brightness of a spark */
export const RIBBON = 9, THIN = 0.0033;              /* pairs of points along the trail of a spark; half its width, a share of the distance: about two pixels */
export const WIND = [0.8, 0.3, 4.2];                 /* m/s */
export const NIGHT = [0.062, 0.054, 0.066];           /* the smoke in the glow of the city, close to the sky behind it (sky.js) */
export const FLARE = { colour: [0, 0, 0], from: new V3(1, 0.4, 0).normalize() };

/* near: the light of the fountains beside the track (fountains.js) */
export function buildFireworks(scene, kit, F1, camera, near) {
  const rnd = makeRnd(4711), n = SHELLS * (SPARKS + 2), way = new Float32Array(n * 4), who = new Float32Array(n * 4);
  /* way: direction, how far it flies of the size of the shell. who: number of the shell, its life of that of the shell, chance, what it is: 0 a spark, 1 one of the heart, 2 the flash, 3 the shell on its way up */
  for (let k = 0; k < n; k++) {
    const j = k % (SPARKS + 2), y = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - y * y);
    way.set([r * Math.cos(a), y, r * Math.sin(a), 0.86 + 0.14 * rnd()], k * 4); who.set([Math.floor(k / (SPARKS + 2)), 0.72 + 0.28 * rnd(), rnd(), j < SPARKS * HEART ? 1 : j < SPARKS ? 0 : j - SPARKS + 2], k * 4);
  }
  const sparks = kit.bursts(way, who, SHELLS), smoke = kit.haze(PUFFS); scene.add(smoke.object, sparks.object);
  smoke.object.renderOrder = -2; sparks.object.renderOrder = -1;   /* behind everything else that is see-through */
  /* data, five for each shell: place and age since the burst (negative on the way up); size, life, speed of the fall at the end, seconds of trail; colour and turn;
     colour of the heart and its size; how flat, how soon the air stops the sparks, how much they twinkle at the end, tilt */
  const { data } = sparks, shells = Array.from({ length: SHELLS }, () => ({ age: -1, ink: GOLD, x: 0, z: 0, top: 0, big: 1, life: 1 })), puffs = Array.from({ length: PUFFS }, () => ({ age: -1 })), ahead = new V3(), to = new V3(), aim = new V3();
  let wait = 0, seen = 0, salvo = 0, last = -1;
  const any = list => list[Math.floor(Math.random() * list.length)], span = (a, b) => a + (b - a) * Math.random();
  function launch() {
    const k = shells.findIndex(q => q.age < 0), s = shells[k]; if (!s) return;
    /* most of them where the camera looks, never twice in a row from one place */
    camera.getWorldDirection(ahead); const pull = SITES.map(([x, y], i) => { to.set(x - camera.position.x, 0, -y - camera.position.z).normalize(); return i === last ? 0 : 0.1 + Math.max(0, to.x * ahead.x + to.z * ahead.z) ** 12; });
    let u = Math.random() * pull.reduce((a, b) => a + b), i = 0; while ((u -= pull[i]) > 0 && i < SITES.length - 1) i++;
    last = i; const [x, y] = SITES[i], dice = Math.random(), willow = dice < 0.2, ring = dice > 0.84, long = !willow && dice < 0.42, ink = willow ? GOLD : any(INKS), heart = !willow && (ring || Math.random() < 0.45) ? any(INKS) : ink;
    Object.assign(s, { age: 0, x: x + span(-60, 60), z: -y + span(-60, 60), top: span(130, 250), big: willow ? span(105, 150) : span(80, 135), life: willow ? 5 : long ? 3.2 : 2.7, ink, willow });
    const d = data.slice(k * 5, k * 5 + 5);
    d[0].set(s.x, s.top, s.z, -RISE); d[1].set(s.big, s.life, willow ? 17 : 10, willow ? 1.5 : long ? 0.75 : 0.3); d[2].set(...ink, span(0, 6.28));
    d[3].set(...heart, ring ? 0.42 : heart === ink ? 0.9 : 0.5); d[4].set(ring ? 0.07 : 1, willow ? 1.7 : 2.4, willow ? 0.75 : Math.random() < 0.5 ? 0.6 : 0.15, ring ? span(0.35, 1) * (Math.random() < 0.5 ? -1 : 1) : 0);
  }
  function burst(s) {
    const { bursts } = F1.ending; bursts.push({ x: s.x, y: s.top, z: s.z, big: s.big, willow: s.willow }); if (bursts.length > BURSTS) bursts.shift();
    /* two puffs, one when few are left */
    const free = puffs.filter(p => p.age < 0);
    for (const p of free.slice(0, free.length > PUFFS / 3 ? 2 : 1)) { const r = s.big * 0.35; Object.assign(p, { age: 0, x: s.x + span(-r, r), y: s.top + span(-r, r) * 0.7, z: s.z + span(-r, r), size: s.big * span(0.9, 1.3), life: SMOKE * span(0.8, 1.2), turn: span(0, 6.28), spin: span(-0.03, 0.03), dense: span(0.5, 0.8), seed: Math.random() }); }
  }
  function drift(dt) {
    const { place, look, tone } = smoke; let some = false;
    puffs.forEach((p, k) => {
      const i = k * 4; if (p.age >= 0 && (p.age += dt) > p.life) p.age = -1;
      if (p.age < 0) { look[i + 1] = 0; return; }
      some = true; const u = p.age / p.life, a = p.age;
      place[i] = p.x + WIND[0] * a; place[i + 1] = p.y + WIND[1] * a; place[i + 2] = p.z + WIND[2] * a; place[i + 3] = p.size * (1 + 1.1 * Math.sqrt(u));
      look[i] = p.turn + p.spin * a; look[i + 1] = p.dense * sstep(0, 1.8, a) * (1 - u) ** 1.3; look[i + 2] = p.seed;
      tone[i] = tone[i + 1] = tone[i + 2] = 0;
      for (const s of shells) {
        const t = s.age - RISE; if (s.age < 0 || t < 0) continue;
        const far = ((place[i] - s.x) ** 2 + (place[i + 1] - s.top) ** 2 + (place[i + 2] - s.z) ** 2) / (s.big * s.big * 0.4), e = 0.7 * Math.min(1, t * 12) * (Math.exp(-t * 5) + 0.6 * Math.max(0, 1 - t / s.life) ** 1.5) / (1 + far * far);
        for (let j = 0; j < 3; j++) tone[i + j] += s.ink[j] * e;
      }
    });
    return some;
  }
  /* a burst is over in a moment, its light goes softly: many at once make a slow swell, not a strobe */
  function shine(dt) {
    const c = FLARE.colour, now = [0, 0, 0]; let sum = 0; aim.set(0, 0, 0);
    for (const s of shells) {
      const t = s.age - RISE; if (s.age < 0 || t < 0) continue;
      const e = s.big / 110 * Math.exp(-t * 2.2) * Math.max(0, 1 - t / s.life); sum += e; aim.x += s.x * e; aim.y += s.top * e; aim.z += s.z * e;
      for (let j = 0; j < 3; j++) now[j] += lerp(s.ink[j], HOT[j], 0.3) * e;   /* paler than the sparks: no disco */
    }
    if (near.much > 0) { sum += near.much; aim.add(near.at); for (let j = 0; j < 3; j++) now[j] += HOT[j] * near.much; }
    const soft = 1 / (1 + 0.35 * sum); for (let j = 0; j < 3; j++) { const v = now[j] * soft; c[j] += (v - c[j]) * Math.min(1, dt * (v > c[j] ? 14 : 5)); if (c[j] < 1e-3) c[j] = 0; }
    if (sum > 1e-3) { aim.divideScalar(sum); to.copy(aim).sub(camera.position).normalize(); FLARE.from.lerp(to, Math.min(1, dt * 10)).normalize(); }
  }
  return {
    /* dt: seconds of the page's clock, which runs slowly while the car crosses the line */
    update(dt) {
      const { on, line, run } = F1.ending, building = !F1.ready3d;
      if (run !== seen) { seen = run; shells.forEach((s, k) => { s.age = -1; data[k * 5].w = -9; }); for (const p of puffs) p.age = -1; wait = 0; salvo = 0; F1.ending.bursts.length = 0; }
      if (!on) { sparks.object.visible = smoke.object.visible = building; FLARE.colour.fill(0); return; }
      /* a salvo as the car crosses the line, then one after another, calmer once the panel is there to be read */
      if (line >= 0 && (wait -= dt) <= 0) { launch(); salvo++; wait = salvo < 6 ? 0.12 : (line < 11 ? 0.32 : 0.8) * (0.6 + 0.8 * Math.random()); }
      let up = false;
      shells.forEach((s, k) => {
        if (s.age < 0) return;
        const before = s.age; s.age += dt; if (before <= RISE && s.age > RISE) burst(s);
        if (s.age > RISE + s.life) s.age = -1; else up = true;
        data[k * 5].w = s.age < 0 ? -9 : s.age - RISE;
      });
      sparks.object.visible = up; smoke.object.visible = drift(dt); if (smoke.object.visible) smoke.touch();
      shine(dt);
    }
  };
}

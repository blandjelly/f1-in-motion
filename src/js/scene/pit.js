import * as THREE from 'three';
import { V3, W3, sstep } from './util.js';
import { mergeByMaterial } from './merge.js';
import { buildPitLane } from './pit-lane.js';
import { buildCrew } from './crew.js';
import { buildHoses } from './hoses.js';
import { CREW, SLOTS } from './pit-layout.js';

/* the stop with the models: the crew's clips (track model/lib/crew.py) are made for exactly these numbers. Times are seconds since the car stands */
const TAKE = 0.56, GIVE = 0.96;                     /* the old wheel goes over into the hands, the new one onto the car */
const LEVER = [-11, -11.6].map(a => a * Math.PI / 180);   /* front and rear jack handle, pressed down */
const RESET = 8;                                    /* the car is long gone: everybody is back in place for the next one */
/* the jacks with their people, from where they work: the front one is pulled off the nose, then aside; the rear one steps in behind the car */
const JACKS = [
  t => [0.35 * sstep(1.8, 2.08, t), 1.5 * sstep(1.9, 2.45, t)],
  t => [-0.9 * (1 - sstep(-0.55, 0.12, t)), 1.4 * (1 - sstep(-0.6, 0.1, t))]
];

/* ---------- the pit box and its crew ----------
   The car that stops here is the page's one car: sim/physics.js drives it through the pit lane and says in F1.pit how far the
   stop is; this file moves the crew, the jacks and the wheels to match.
   lane: the models from pit-lane.js, or null for the crew and equipment built here */
export function buildPit(scene, TR, car, F1, lane) {
  const { C, nrm, tan } = TR;
  const iBox = TR.pit.box, SIDE = TR.pit.side;
  const BOX = W3(C[iBox][0] + nrm[iBox][0] * SIDE, C[iBox][1] + nrm[iBox][1] * SIDE);
  const BOXF = new V3(tan[iBox][0], 0, -tan[iBox][1]), BOXL = new V3(-tan[iBox][1], 0, -tan[iBox][0]);
  const pitRoot = new THREE.Group(); pitRoot.position.copy(BOX); pitRoot.rotation.y = Math.atan2(tan[iBox][1], tan[iBox][0]); scene.add(pitRoot);
  {
    const boxLine = new THREE.MeshBasicMaterial({ color: 0xf6c21a });
    for (const [w, h, x, z] of [[6.2, 0.12, 0, 1.25], [6.2, 0.12, 0, -1.25], [0.12, 2.6, 3.1, 0], [0.12, 2.6, -3.1, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), boxLine); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015, z); pitRoot.add(m); }
  }
  const crew = [];
  const pitRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.25), toneMapped: false }), pitGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 6, 1.2), toneMapped: false });
  let pitLamp, team = null, site = null, hoses = null, jacks = [];
  if (lane) {
    pitRoot.updateMatrixWorld(true);
    const ground = new THREE.Group(); ground.position.copy(pitRoot.position); ground.rotation.copy(pitRoot.rotation); scene.add(ground); ground.updateMatrixWorld(true);
    site = buildPitLane(scene, ground, lane, lane.ribbons, lane.trackside, lane.M);
    team = buildCrew(lane, pitRoot, CREW, car.spareWheel, [TAKE, GIVE]);
    hoses = buildHoses(pitRoot, team.figures.filter(f => f.role === 'gun'));
    /* the loader numbers equal names: lever, lever_1 */
    jacks = ['jack_front', 'jack_rear'].map(name => { const s = SLOTS[name][0], g = lane.models.get(name).clone(); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw; g.traverse(o => { o.castShadow = o.receiveShadow = true; }); pitRoot.add(g); return { g, x: s.x, lever: g.children.find(o => /^lever/.test(o.name)), man: team.figures.find(f => f.role === 'jack' && f.x * s.x > 0) }; });
  } else {
    const suitD = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.75 }), suitR = new THREE.MeshStandardMaterial({ color: 0xc81d15, roughness: 0.6 });
    const helm = new THREE.MeshStandardMaterial({ color: 0xd4d6db, roughness: 0.35 }), visorM = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.15, metalness: 0.6 }), gunM = new THREE.MeshStandardMaterial({ color: 0xa0a6b0, metalness: 0.75, roughness: 0.3 });
    const legG = new THREE.CapsuleGeometry(0.14, 0.5, 4, 8), torsoG = new THREE.CapsuleGeometry(0.19, 0.28, 4, 8), armG = new THREE.CapsuleGeometry(0.055, 0.4, 4, 6);
    const headG = new THREE.SphereGeometry(0.135, 16, 12), visorG = new THREE.SphereGeometry(0.14, 16, 6, Math.PI - 0.85, 1.7, 1.25, 0.55), gunG = new THREE.BoxGeometry(0.28, 0.09, 0.09);
    const person = (x, z, tx, tz, role) => {
      const g = new THREE.Group(), put = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; g.add(o); return o; };
      const kneel = role === 'gun', ty = kneel ? 0.68 : 0.98;
      put(legG, suitD, 0, kneel ? 0.27 : 0.4, 0).scale.y = kneel ? 0.5 : 1;
      put(torsoG, role === 'gun' || role === 'jack' ? suitR : suitD, 0, ty, 0);
      for (const sg of [1, -1]) { const a = put(armG, role === 'gun' || role === 'jack' ? suitR : suitD, 0.19, ty + 0.03, sg * 0.21); a.rotation.z = 0.95; }
      put(headG, helm, 0.02, ty + 0.42, 0);
      put(visorG, visorM, 0.02, ty + 0.42, 0);
      if (kneel) put(gunG, gunM, 0.42, ty - 0.12, 0);
      g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(-(tz - z), tx - x);
      mergeByMaterial(g);
      pitRoot.add(g);
      crew.push({ g, x, z, role });
    };
    for (const [fx, fz] of car.wheelPos) {
      const sg = Math.sign(fz);
      person(fx, sg * 1.5, fx, fz, 'gun'); person(fx + 0.62, sg * 1.75, fx, fz, 'off'); person(fx - 0.62, sg * 1.75, fx, fz, 'on');
    }
    person(car.ends[0] + 0.64, 0, 0, 0, 'jack'); person(car.ends[1] - 0.5, 0, 0, 0, 'jack'); person(0.1, 1.45, 0.1, 0, 'hold'); person(0.1, -1.45, 0.1, 0, 'hold');
    const blanket = new THREE.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.9 }), band = new THREE.MeshStandardMaterial({ color: 0xc81d15, roughness: 0.7 });
    const tyreG = new THREE.CylinderGeometry(0.36, 0.36, 0.33, 24), bandG = new THREE.CylinderGeometry(0.366, 0.366, 0.07, 24);
    for (const [x, z] of [[-3.4, 5.4], [-2.5, 5.8], [2.6, 5.6], [3.5, 5.9]]) for (let k = 0; k < 4; k++) {
      const t = new THREE.Mesh(tyreG, blanket); t.position.set(x, 0.17 + k * 0.34, z); t.castShadow = true; pitRoot.add(t);
      const b = new THREE.Mesh(bandG, band); b.position.copy(t.position); pitRoot.add(b);
    }
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), new THREE.MeshStandardMaterial({ color: 0x30333a, metalness: 0.6, roughness: 0.4 }));
    post.position.set(4.7, 1.25, -2.0); pitRoot.add(post);
    pitLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.42), pitRed); pitLamp.position.set(4.7, 2.55, -2.0); pitRoot.add(pitLamp);
  }
  /* without the models: the front jack man steps out of the way when the car goes; the rear one waits beside its path and steps in behind it */
  const FRONT_ASIDE = 1.7, REAR_ASIDE = 1.9;
  let tyre = null;
  function pitUpdate(dt, camera) {
    const s = F1.pit, u = s.stat, inBox = s.on && s.gone === 0;
    pitRoot.visible = camera.position.distanceTo(BOX) < 350;   /* about three hundred meshes nobody can make out from further away */
    const now = inBox && u < (TAKE + GIVE) / 2 ? s.worn : s.tyre;
    if (now !== tyre) car.setCompound(tyre = now);
    const lift = inBox ? sstep(0.12, 0.3, u) - sstep(1.75, 1.95, u) : 0, out = inBox ? sstep(0.42, 0.66, u) - sstep(0.86, 1.15, u) : 0;
    car.slideWheels(out * (lane ? 0.45 : 0.65), !lane || !inBox || u < TAKE || u >= GIVE);
    if (lane) {
      /* the clock of the stop; while the car brakes evenly, 2 d / v seconds are left */
      let t = !s.on && s.gone > 100 ? -Infinity : s.d < 0 ? (s.v > 0 ? 2 * s.d / s.v : 0) : u + s.gone;
      if (t > RESET) t = -Infinity;
      jacks.forEach(({ g, x, lever, man }, k) => {
        const [dx, dz] = JACKS[k](t);
        g.position.set(x + dx, 0, dz); man.g.position.set(man.x + dx, 0, dz); lever.rotation.x = LEVER[k] * lift;
      });
      site.setSignal(s.phase === 3);
      if (pitRoot.visible) { team.update(dt, t, [s.worn, s.tyre]); hoses.update(); }
    } else {
      const front = FRONT_ASIDE * (inBox ? sstep(1.75, 2.05, u) : 1 - sstep(4, 6, s.gone)), rear = REAR_ASIDE * (inBox ? 1 - sstep(-1.6, -0.1, s.d) : sstep(3, 5, s.gone));
      crew.forEach(c => {
        const wheel = c.role === 'gun' || c.role === 'off' || c.role === 'on';
        c.g.position.z = c.z + (wheel ? Math.sign(c.z) * out * 0.5 : 0) + (c.role === 'jack' ? (c.x > 0 ? front : rear) : 0);
      });
      pitLamp.material = s.phase === 3 ? pitGreen : pitRed;
    }
    return lift * 0.05;   /* how high the car stands on its jacks */
  }
  return { at: iBox, root: pitRoot, BOX, BOXF, BOXL, crew: crew.map(c => c.g), team, site, update: pitUpdate };   /* crew: rigid figures only, ultra draws them with stand-ins */
}

/* ---------- lights of the ultra mode: the lamps of a night race ----------
   Every floodlight on a mast, the lamps over the pit lane and the stand, and the LED boards near the car are real lights.
   There are about two hundred, so the renderer sorts them into screen clusters (lighting.js) and they cast no
   shadow. The few lamps that light the car most are the exception: each hands its light over to one of SHADOWS spot
   lights with a shadow map, which looks the same apart from the shadow. The handover is gradual, so the shadows swing
   around the car as it passes the masts, without a jump. */
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { V3, W3, clamp, lerp, sstep } from '../scene/util.js';
import { STAND_IN, addStandIns } from './stand-ins.js';
import { FLARE } from '../scene/fireworks.js';
import { placeCar } from './surfaces.js';
import { softShadow, turnShadows } from './shadows.js';

const SHADOWS = 3;
const MAST = { color: new THREE.Color(1, 0.93, 0.82), angle: 1.25, penumbra: 0.5, reach: 120, width: 1.8 };   /* width: of the lamp itself, for the softness of its shadows */
const MAST_LIGHT = 2.6;   /* on the track's centre line beside a mast */
const PIT = { color: new THREE.Color(0.93, 0.96, 1), power: 130, angle: 1.2, penumbra: 0.8, reach: 26, width: 0.7 };
const GARAGE = { color: new THREE.Color(1, 0.96, 0.9), power: 42, angle: 1.35, penumbra: 0.6, reach: 9 };
const FACADE = { color: new THREE.Color(1, 0.96, 0.9), power: 26, angle: 1.3, penumbra: 1, reach: 14 };
const UPSTAIRS = { color: new THREE.Color(1, 0.96, 0.9), power: 120, angle: 0.85, penumbra: 1, reach: 16 };
const STAND = { color: new THREE.Color(1, 0.95, 0.88), power: 170, angle: 1.15, penumbra: 0.9, reach: 45 };
/* the four panels of the LED boards, see ledT in textures.js; one light per 6 m panel, LED_N on each side of the track */
const PANELS = [[1, 0.09, 0.05], [0.16, 0.16, 0.17], [0.5, 0.42, 0.45], [0.1, 0.3, 1]].map(c => new THREE.Color(...c));
/* a weak light from the camera's side, high up: the glow of a whole lit circuit, which the lamps alone do not give. Without it the side of the car that faces the
   camera is a black shape. SOFT: its light on the car, as MAST_LIGHT */
const SOFT = 0.34, HOT = 0.06;   /* HOT: the light of a glowing brake disc on its rim, in candela */
const FLASH = 0.16;   /* light of the fireworks; more turns the blue run-off purple */
const SPRAY = { white: 0.7, through: 3, rest: 0.25, red: 0.9 };   /* how white the water is; how much brighter against a lamp; light from everywhere else; the red light in it */
const LED_N = 32, LED_STEP = 3, LED_POWER = 34;

const UP = new V3(0, 1, 0);
export function createNight({ scene, TR, M, circuit, car, pit, env, smoke, spray, rooms }, reflections) {
  const pitAt = pit.at, MOVERS = ['Body', 'SteeringRack', 'SteeringWheel', 'RearWing_Flap_Pivot', 'FrontWing_Flaps_Pivot', ...['FL', 'FR', 'RL', 'RR'].flatMap(w => ['Wheel_' + w, `Wheel_${w}_Spin`, `Wheel_${w}_Still`])];
  addStandIns(car.root, MOVERS, 'car');
  /* the spokes give way to a blurred ring at speed, and so must their stand-in, or the motion blur cuts them out of the glowing disc behind */
  for (const w of car.wheels || []) w.solid = w.spin.children.find(o => o.name === 'StandIn') || null;
  for (const g of pit.crew) addStandIns(g);
  const { C, N, nrm } = TR, group = new THREE.Group(); scene.add(group);
  const at = (i, o, h) => { const j = ((i % N) + N) % N; return W3(C[j][0] + nrm[j][0] * o, C[j][1] + nrm[j][1] * o, h); };
  const glow = new THREE.HemisphereLight(0x6d7fb5, 0x1a1612, 0.12); scene.add(glow);   /* the glow of the city in the sky */

  const spot = (kind, p, aim) => {
    const l = new THREE.SpotLight(kind.color, kind.power, kind.reach, kind.angle, kind.penumbra);
    l.position.copy(p); l.target.position.copy(aim); group.add(l, l.target);
    return l;
  };
  const lamps = [];
  const addLamp = (kind, p, aim) => lamps.push({ ...kind, p, dir: aim.clone().sub(p).normalize(), aim, light: spot(kind, p, aim), slot: null, share: 0 });
  /* the masts stand at different distances from the track: each gets the power that puts the same light on its middle */
  circuit.masts.forEach((m, k) => {
    const p = m.p.clone().setY(17.6), d = p.distanceTo(at(k * 28, 0, 0));
    addLamp({ ...MAST, power: MAST_LIGHT * d ** 3 / p.y }, p, m.aim);
  });
  for (let i = pitAt - 226; i <= pitAt + 60; i += 6) addLamp(PIT, at(i, -36, 6.6), at(i, -28.5, 0));
  const house = [];
  /* the pit building from Blender (scene/pit-lane.js): a lamp in every garage, a second one in ours, and two outside: for the boards over the doors and for the upper floor */
  if (pit.site) for (const { x } of pit.site.modules) {
    const near = Math.abs(x - 8) < 13, here = (dx, h, z) => new V3(x + dx, h, z).applyMatrix4(pit.root.matrixWorld);
    for (const dx of near ? [-3, 3] : [0]) { const l = spot(GARAGE, here(dx, 3.3, near ? 12 : 9.6), here(dx, 0, near ? 11.6 : 10.4)); if (near) house.push({ l, full: GARAGE.power }); }
    const front = spot(FACADE, here(0, 6.2, 5.2), here(0, 3.2, 8.5)); if (near) house.push({ l: front, full: FACADE.power });
    spot(UPSTAIRS, here(0, 8.6, 3), here(0, 6, 8.9));
  }
  for (let i = pitAt - 224; i <= pitAt + 60; i += 12) spot(STAND, env ? at(i, 24, 17) : at(i, 20, 15), env ? at(i, 34, 6) : at(i, 32, 5));   /* the roofed stand of environment.js is higher */

  /* the test of the garage and the wind tunnel (scene/rooms.js): its lamps go on and off one by one, and in the rooms the floodlights, which would shine through the roof, are off */
  const own = rooms ? rooms.lamps.map(l => { addLamp({ ...l, power: 0.001 }, l.p, l.aim); return { from: l, lamp: lamps[lamps.length - 1] }; }) : [], flood = rooms ? lamps.filter(l => l.power > 1000).map(lamp => ({ lamp, full: lamp.power })) : [];
  const dimRooms = () => {
    const set = (l, p) => { l.power = Math.max(p, 0.001); if (!l.slot) l.light.intensity = l.power; };
    for (const { from, lamp } of own) {
      if (from.moved) { from.moved = false; lamp.dir.copy(from.aim).sub(from.p).normalize(); lamp.light.position.copy(from.p); lamp.light.target.position.copy(from.aim); }
      set(lamp, from.full * from.level);
    }
    for (const { lamp, full } of flood) set(lamp, rooms.on ? 0 : full);
    for (const { l, full } of house) l.intensity = rooms.on === 'garage' ? full * 0.7 * rooms.level : full;
  };

  const slots = Array.from({ length: SHADOWS }, () => {
    const l = new THREE.SpotLight(0xffffff, 0), s = l.shadow;
    l.castShadow = true; s.mapSize.set(2048, 2048); s.bias = -0.0006;
    s.camera.layers.enable(STAND_IN);
    /* the shadow map covers only the car, not the lamp's whole cone; outside it nothing is in shadow */
    s.updateMatrices = () => {
      const c = s.camera, d = c.position.setFromMatrixPosition(l.matrixWorld).distanceTo(subject);
      c.fov = 2 * Math.atan(radius / d) * 180 / Math.PI; c.aspect = 1; c.near = Math.max(0.5, d - 12); c.far = d + 16;
      c.lookAt(subject); c.updateProjectionMatrix(); c.updateMatrixWorld();
      s._updateMatrix(c, s.matrix, s._frustum);
    };
    group.add(l, l.target);
    const width = uniform(1); softShadow(l, width);
    return { light: l, width, lamp: null };
  });
  const subject = new V3(0, 0.4, 0); let radius = 4.6;

  /* light of a lamp on the ground at p, the same formula as in the shader */
  const v = new V3();
  function reaching(l, p) {
    const d = v.copy(p).sub(l.p).length(), c = v.divideScalar(d).dot(l.dir), edge = Math.cos(l.angle);
    return l.power / (d * d) * clamp(1 - (d / l.reach) ** 4, 0, 1) ** 2 * sstep(edge, Math.cos(l.angle * (1 - l.penumbra)), c) * -v.y;
  }
  function shareShadows(focus) {
    for (const l of lamps) l.e = Math.abs(l.p.x - focus.x) + Math.abs(l.p.z - focus.z) < 200 ? reaching(l, focus) : 0;
    const best = lamps.filter(l => l.e > 0).sort((a, b) => b.e - a.e).slice(0, SHADOWS + 1), least = best[SHADOWS] ? best[SHADOWS].e : 0;
    for (const l of lamps) l.share = 0;
    for (const l of best.slice(0, SHADOWS)) l.share = sstep(least, least * 1.4 + 1e-6, l.e);
    for (const s of slots) if (s.lamp && !s.lamp.share) { s.lamp.slot = null; s.lamp.light.intensity = s.lamp.power; s.lamp = null; }
    for (const l of best) if (l.share && !l.slot) { const s = slots.find(q => !q.lamp); s.lamp = l; l.slot = s; }
    for (const { light, width, lamp } of slots) {
      light.shadow.autoUpdate = !!lamp;
      if (!lamp) { light.intensity = 0; continue; }
      light.position.copy(lamp.p); light.target.position.copy(lamp.aim); light.color.copy(lamp.color);
      light.angle = lamp.angle; width.value = lamp.width; light.penumbra = lamp.penumbra; light.distance = lamp.reach;
      light.intensity = lamp.power * lamp.share; lamp.light.intensity = lamp.power * (1 - lamp.share);
    }
  }

  /* the light of every puff of spray, seen from the camera: the floodlights around it, much brighter when it is between the camera and the lamp (water sends most
     light on in the way it came), less where the car stands in between, and the red light at the back of the car. In the world, colours 0..1 and more */
  const byLamp = [], toCar = new THREE.Matrix4(), q = new V3(), e = new V3();
  let redness = 0;
  function lightSpray({ place, look, tone, lamps: all }, eye, focus, carRoot, red) {
    byLamp.length = 0; toCar.copy(carRoot.matrixWorld).invert(); all.value.set(1, 1, 1);
    for (const l of lamps) if (l.power > 1000 && Math.abs(l.p.x - focus.x) + Math.abs(l.p.z - focus.z) < 260) byLamp.push({ l, power: l.power, own: q.copy(l.p).applyMatrix4(toCar).toArray(), edge: Math.cos(l.angle), full: Math.cos(l.angle * (1 - l.penumbra)) });
    for (let k = 0; k < spray.count; k++) {
      const a = k * 4; if (!look[a + 1]) continue;
      const x = place[a], y = place[a + 1], z = place[a + 2], far = e.set(eye.x - x, eye.y - y, eye.z - z).length(); e.divideScalar(far || 1); q.set(x, y, z).applyMatrix4(toCar);
      let sum = SPRAY.rest;
      for (const { l, power, own, edge, full } of byLamp) {
        const dx = x - l.p.x, dy = y - l.p.y, dz = z - l.p.z, d = Math.hypot(dx, dy, dz); if (d > l.reach) continue;
        const cone = sstep(edge, full, (dx * l.dir.x + dy * l.dir.y + dz * l.dir.z) / d); if (!cone) continue;
        const on = Math.max(0, (dx * e.x + dy * e.y + dz * e.z) / d), glow = 0.55 + SPRAY.through * on ** 5;
        /* does the car stand in the way? The nearest the ray to the lamp comes to it, as if the car were an egg */
        const ex = q.x / 2.5, ey = (q.y - 0.45) / 0.62, ez = q.z / 1.05, rx = (own[0] - q.x) / 2.5, ry = (own[1] - q.y) / 0.62, rz = (own[2] - q.z) / 1.05, t = Math.max(0, -(ex * rx + ey * ry + ez * rz) / (rx * rx + ry * ry + rz * rz));
        const free = 0.2 + 0.8 * sstep(0.7, 1.25, Math.hypot(ex + rx * t, ey + ry * t, ez + rz * t));
        sum += power / (d * d) * (1 - (d / l.reach) ** 4) ** 2 * cone * glow * free;
      }
      sum *= SPRAY.white / Math.PI * (0.45 + 0.55 * sstep(0, 2.4, y)) * (0.7 + 0.6 * look[a + 2]);   /* less light comes down through the cloud to the road */
      const near = red * SPRAY.red * sstep(1.5, -0.5, q.x + 2.4) / (0.5 + (q.x + 2.6) ** 2 + (q.y - 0.38) ** 2 * 1.6 + q.z ** 2 * 1.6);
      tone[a] = sum + near; tone[a + 1] = sum * 0.96 + near * 0.05; tone[a + 2] = sum * 0.92 + near * 0.03;
    }
  }

  /* LED boards: light k serves the panels k, k + LED_N, ... of the lap, whichever is nearest to the car. On a wet road each one is a bright spot of its own, and at
     speed the row of spots flashes past like a strobe: there they go out (`rush`), and the boards themselves are reflected as an even band (post.js) */
  const leds = [circuit.wallL, circuit.wallR].map((wall, side) => Array.from({ length: LED_N }, () => {
    const l = new THREE.SpotLight(0xffffff, 0, 16, 1.5, 1); group.add(l, l.target); return { l, wall, inward: side ? 1 : -1, panel: -1 };
  }));
  function placeLeds(index, rush) {
    const here = index / LED_STEP;
    for (const row of leds) row.forEach((q, k) => {
      const panel = k + Math.round((here - k) / LED_N) * LED_N, i = Math.floor((panel + 0.5) * LED_STEP), j = ((i % N) + N) % N;
      if (panel !== q.panel) {
        const o = q.wall(j); q.panel = panel;
        q.l.position.copy(at(j, o + q.inward * 0.05, 1.22)); q.l.target.position.copy(at(j, o + q.inward * 2, 1.0));
        q.l.color.copy(PANELS[((panel % 4) + 4) % 4]);
      }
      q.l.intensity = LED_POWER * (1 - rush) * sstep(LED_N / 2, LED_N / 2 - 4, Math.abs(panel - here));
    });
  }

  /* small red lights: the car's rain light and the start lights over the grid */
  const rear = new THREE.SpotLight(0xff1a0a, 0, 9, 1.35, 1), start = new THREE.PointLight(0xff2a12, 0, 40); group.add(rear, rear.target, start);
  start.position.copy(at(-1, 0, 5.8));

  const soft = new THREE.SpotLight(new THREE.Color(0.93, 0.95, 1), 0, 40, 0.5, 1), side = new V3(); group.add(soft, soft.target);
  /* the bursts of the fireworks, as one lamp so far away that it lights everything alike. Without them it stands apart and reaches nothing, so no pixel works it out */
  const flare = new THREE.PointLight(0xffffff, 0, 0.01, 0); flare.position.set(0, -500, 0); group.add(flare);
  const discs = car.wheelPos.map(() => { const l = new THREE.PointLight(0xff6a1c, 0, 0.8); group.add(l); return l; });

  reflections.build(scene, M, [pit.site && pit.site.mirror, env && env.mirror, rooms && rooms.hall.group.clone()].filter(Boolean));
  return {
    lamps, shadowed: slots.map(s => s.light),
    update({ dt, camera, glow: discGlow, focus, index, inPit, carRoot, blink, startLights, wEra, wet, rush }) {
      const roll = rooms && rooms.on ? rooms.roll / Math.PI : 0; subject.copy(focus).setY(roll ? rooms.lift + lerp(0.4, -0.4, roll) : 0.4); radius = lerp(4.6, pit.site ? 18 : 6.2, inPit);
      if (rooms) { dimRooms(); if (rooms.on) radius = 4.2; }
      shareShadows(focus); turnShadows(window.F1.reduce);
      placeLeds(index, rush);
      rear.position.set(-2.6, 0.38, 0).applyMatrix4(carRoot.matrixWorld); rear.target.position.set(-6, 0.1, 0).applyMatrix4(carRoot.matrixWorld); rear.intensity = 4 * lerp(blink ? 1 : 0, redness, wet);
      start.intensity = startLights * 5;
      placeCar(carRoot);
      /* a quarter turn away from the camera, so that it does not look like a flash; none in the cockpit and far away */
      side.copy(camera.position).sub(carRoot.position).setY(0); const away = side.length();
      side.normalize().applyAxisAngle(UP, 0.6); soft.position.copy(carRoot.position).addScaledVector(side, 9).setY(lerp(8, -1.5, roll)); soft.target.position.copy(carRoot.position).setY(subject.y);
      soft.intensity = SOFT * 150 * sstep(2, 5, away) * sstep(90, 30, away) * (rooms && rooms.on ? rooms.level * 0.5 : 1);
      const [r, g, b] = FLARE.colour, lit = r + g + b > 0; flare.intensity = lit ? FLASH : 0; flare.distance = lit ? 0 : 0.01; if (lit) { flare.color.setRGB(r, g, b); flare.position.copy(FLARE.from).multiplyScalar(3000).add(carRoot.position); } else flare.position.set(0, -500, 0);
      discs.forEach((l, k) => { const [x, z] = car.wheelPos[k]; l.position.set(x, 0.36, z * 1.06).applyMatrix4(carRoot.matrixWorld); l.intensity = HOT * discGlow[k]; });
      /* what the smoke shines with: the lamps around the car together, and where most of it comes from */
      if (smoke.cloud) {
        let sum = 0; side.set(0, 0, 0); for (const l of lamps) if (l.e > 0) { sum += l.e; side.addScaledVector(l.dir, -l.e); }
        smoke.cloud.lamps.value.set(1, 0.95, 0.87).multiplyScalar((sum + SOFT + 0.15) / Math.PI); smoke.cloud.from.value.copy(side.normalize());
      }
      redness += ((blink ? 1 : 0) - redness) * Math.min(1, dt * 2);   /* the light flashes, but what it lights hardly pulses: the cloud behind the car and the wet road below it can fill a good part of the picture */
      if (spray.any) lightSpray(spray.cloud, camera.position, focus, carRoot, redness);
      glow.intensity = rooms && rooms.on ? 0.12 * rooms.level : lerp(0.12, 0.8, wEra);   /* from far above the roofs of the city would be black */
      if (wEra < 1) reflections.update(dt, focus);
    }
  };
}

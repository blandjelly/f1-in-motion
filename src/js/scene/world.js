/* Builds the 3D scene for either graphics mode and installs F1.render(dt, t), which the page's frame loop calls every
   frame. It reads the simulation through window.F1 (track, car, view). What differs between the modes is passed in by
   the entry points, js/scene/index.js (classic) and js/ultra/index.js:
     createStage()    { renderer, scene, camera, aniso, quality, targetPR, minFps }, or a promise of it. Below minFps the
                      watchdog in this file lowers the quality
     kit              materials with shaders of their own, see kit.js
     loadEnv()        promise of the models around the track (loadEnvironment() in environment.js), or of null for those built in code
     loadSurface()    promise of the two pictures of the ground, see loadGround() in wear.js
     loadFigure()     promise of the marshal with the flag (loadMarshal() in marshal.js), or of null for flags without him
     createLights({ scene, TR, M, circuit, car, pit, env, smoke, spray, rooms })
                      { update({ dt, focus, index, ... }) }: the lights and everything that depends on them. circuit is the
                      result of buildCircuit(), pit of buildPit(), env of buildEnvironment() or null; update() is called every frame before output.render(),
                      its arguments are listed at the call
     loadCar(scene)   promise of the prepared car model, or of null for the car built in code
     loadLane()       promise of the pit lane's models (loadPitLane() in pit-lane.js), or of null for the one built in code
     createOutput(renderer, scene, camera, { car, smoke, spray })
                      { render(dt, { w, v, temps, wEra, rain, wet, flow }), resize(pixelRatio), degrade(), compile(), finished() }: post-processing. compile()
                      is a promise of the shaders of all visible objects, also outside the picture; finished() a promise
                      that the graphics card has drawn what it was given. degrade() gives up one quality feature and
                      returns true, or false when only the resolution is left to lower                                   */
import * as THREE from 'three';
import { FILES, V3, clamp, lerp, makeRnd, sstep } from './util.js';
import { makeTextures } from './textures.js';
import { makeMaterials } from './materials.js';
import { AIR, addSky, cloudPicture } from './sky.js';
import { waterPicture } from './water.js';
import { sidePicture } from './wet.js';
import { makeWear } from './wear.js';
import { buildMarkings } from './markings.js';
import { makeRibbons } from './ribbons.js';
import { buildCircuit } from './circuit.js';
import { buildTrackside } from './trackside.js';
import { discGlow, makeCar } from './car.js';
import { makeModelCar } from './car-model.js';
import { buildEffects } from './effects.js';
import { buildSmoke } from './smoke.js';
import { buildSpray } from './spray.js';
import { buildPit } from './pit.js';
import { buildEnvironment } from './environment.js';
import { createCameraRig } from './camera.js';
import { buildEnding } from './ending.js';
import { buildRooms } from './rooms.js';

const F1 = window.F1;
/* the screen's refresh rate, measured while the scene loads: the shortest quarter of the times between frames. Returns a
   function that ends the measurement. In a hidden tab there is nothing to measure, so it assumes a slow screen */
function measureRefresh() {
  const gaps = []; let last = 0, on = true;
  const tick = now => { if (last) gaps.push(now - last); last = now; if (on && gaps.length < 1000) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return () => { on = false; gaps.sort((a, b) => a - b); return gaps.length > 20 ? 1000 / Math.max(1, gaps[gaps.length >> 2]) : 50; };
}

export async function startScene({ createStage, kit, createLights, loadCar, loadLane, loadEnv, loadSurface, loadFigure, createOutput }) {
  const refresh = measureRefresh();
  const TR = F1.track, car = F1.car, view = F1.view;
  /* one seeded sequence for the whole scene: keep the build order below, or the look changes */
  const rnd = makeRnd(11);
  try { await document.fonts.ready; } catch (e) { /* fonts optional */ }

  const { renderer, scene, camera, aniso, quality, targetPR, minFps } = await createStage();
  const [asset, lane, around, ground, figure] = await Promise.all([loadCar(scene), loadLane(), loadEnv(), loadSurface(), loadFigure()]);
  /* part: how much of the building is done, 0..1; each report also restarts the page's 20 s limit */
  let built = 0; const preparing = part => { built = part; F1.loading('Building the circuit', lerp(FILES, 1, part)); };
  preparing(0);
  const T = makeTextures(aniso, rnd); Object.assign(T, makeWear(TR, F1.phys, aniso), ground); T.pace = { value: 0 }; T.wet = { value: 0 }; T.flow = { value: 0 }; T.clock = { value: 0 }; T.water = waterPicture(aniso); T.side = sidePicture(TR); T.lap = TR.Lc; T.clouds = cloudPicture(aniso); T.grain.anisotropy = T.grime.anisotropy = aniso;
  const M = kit.surfaces(makeMaterials(T), T);
  kit.air(scene);
  const { sky } = addSky(scene, M, kit, T);
  const ribbons = makeRibbons(scene, TR);
  const circuit = buildCircuit(scene, TR, M, T, ribbons), { gantryLamps, lampOn, lampOff } = circuit;
  buildMarkings(scene, TR, { T, kit, ribbons, circuit, aniso });
  const trackside = buildTrackside(scene, TR, M, rnd, ribbons, kit);

  const carRoot = new THREE.Group(); scene.add(carRoot);
  const mainCar = asset ? makeModelCar(asset, { xray: kit }) : makeCar(T, { xray: kit }); carRoot.add(mainCar.root);
  const fx = buildEffects(scene, camera, carRoot, TR, T, mainCar.air, kit);
  const smoke = buildSmoke(scene, carRoot, mainCar.wheelPos, TR, kit), spray = buildSpray(scene, carRoot, kit);
  const pit = buildPit(scene, TR, mainCar, F1, lane && { ...lane, ribbons, trackside, M });
  const env = around && buildEnvironment(scene, TR, around, { circuit, trackside, ribbons, M, T, aniso, F1 });
  /* From high up a lamp or a board on the wall is a fraction of a pixel: as bright as from close by it would be hit in one frame and missed in
     the next. So they are toned down there, and every mast gets a soft light of a few pixels, which stays calm */
  const masts = kit.glows(circuit.masts.map(m => m.p)), lampLevel = M.lamp.color.clone(); scene.add(masts.object);
  const rig = createCameraRig(camera, TR, car, mainCar, pit, F1);
  const { P, Fw, Lw } = rig, ending = buildEnding(scene, TR, kit, F1, camera, figure);
  const rooms = F1.gfx.garage ? F1.rooms = await buildRooms(scene, { TR, kit, pit, car: mainCar, F1, aniso }).catch(e => { console.warn('Garage and wind tunnel not built:', e.message); return null; }) : null;   /* the first two chapters; without them the page opens on the grid */
  preparing(0.15); const lights = createLights({ scene, TR, M, circuit, car: mainCar, pit, env, smoke, spray, rooms });
  const output = createOutput(renderer, scene, camera, { car: mainCar, smoke, spray });

  function resize() { const pr = targetPR(); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); output.resize(pr); camera.aspect = innerWidth / innerHeight; rig.fitEras(); }
  addEventListener('resize', resize);

  /* ---------- frame-rate watchdog: if the page runs below minFps for ~4 s, first gives up costly effects, then lowers the 3D resolution ---------- */
  const perf = { t0: 0, last: 0, n: 0, slow: 0, cuts: 0, long: false, min: minFps };
  const watchAgain = wait => Object.assign(perf, { t0: performance.now() + wait, n: 0, slow: 0 });
  document.addEventListener('visibilitychange', () => watchAgain(1000));
  function perfWatch() {
    const now = performance.now(), long = now - perf.last > 400, pause = long && !perf.long;
    perf.last = now; perf.long = long;
    if (pause) { perf.t0 = Math.max(perf.t0, now); perf.n = 0; return; }   /* one long frame is a pause, several in a row are a slow page */
    if (now < perf.t0) return;
    perf.n++;
    if (now - perf.t0 < 2000) return;
    const fps = perf.n * 1000 / (now - perf.t0);
    perf.slow = fps < perf.min ? perf.slow + 1 : 0;
    perf.t0 = now; perf.n = 0;
    if (perf.slow < 2) return;
    perf.slow = 0;
    if (F1.weather.rain && spray.share === 1) spray.share = 0.5;   /* in the rain half of the spray goes first */
    else if (!output.degrade()) { if (perf.cuts >= 3) return; perf.cuts++; quality.prCut *= 0.82; }
    resize();
  }

  /* ---------- per-frame update ---------- */
  const focus = new V3();
  let pitchS = 0, rollS = 0, warmX = null;
  const eye = new THREE.Vector3(); let pace = 0;
  const render = (dt, t) => {
    perfWatch();
    if (rooms) rooms.update(F1.ready3d ? dt : 0);
    const inRoom = rooms && rooms.on, car = inRoom ? rooms.car : F1.car;
    const tr = inRoom ? rooms.where() : F1.where();   /* on the track, or in the pit lane */
    P.set(tr.x, 0, -tr.y); Fw.set(tr.tx, 0, -tr.ty); Lw.set(-tr.ty, 0, -tr.tx);
    carRoot.position.copy(P);
    carRoot.rotation.y = Math.atan2(tr.ty, tr.tx); carRoot.rotation.x = inRoom ? rooms.roll : 0;   /* in the wind tunnel it may turn over */
    pitchS += (car.aL * 0.0006 - pitchS) * Math.min(1, dt * 8);
    rollS += (car.aT * 0.00045 - rollS) * Math.min(1, dt * 8);
    /* chapter weights: 1 while the chapter is on screen, fading to 0 between chapters */
    const n = view.n, ps = clamp(view.ps, 0, n - 1), w = id => { if (F1.ending.on) return id === 'finish' ? 1 : 0; const k = view.ids.indexOf(id); return k < 0 ? 0 : clamp(1 - Math.abs(ps - k) * 1.4, 0, 1); };
    const wEnd = F1.ending.on && F1.ending.line < 4 ? 1 : 0;   /* up to the line it drives as on the straight: sparks, a shaking camera */
    const wLaunch = w('launch'), wStr = w('straight'), wCor = w('corners'), wPow = w('power'), wEra = w('eras'), wOnb = w('reflex'), glow = car.temps.map(T => discGlow(T, inRoom ? 0.35 : w('braking')));
    const steer = clamp(Math.atan(3.4 * tr.k) * 1.4, -0.4, 0.4);
    mainCar.update(dt, car.v, steer, pitchS, rollS, car.aeroOpen && (car.partial ? 'front' : true), glow, smoke.lock);
    const { wet, rain } = F1.weather; T.wet.value = wet; T.clock.value = t % 600;
    const blink = (car.light || wet > 0.5) && Math.floor(t * 8) % 2 === 0;
    mainCar.setRain(blink);
    gantryLamps.forEach((m, c) => { m.material = F1.lights > c || (warmX !== null && !c) ? lampOn : lampOff; });

    fx.update(dt, t, car, { wStr: Math.max(wStr, wEnd * 0.7), wCor, wEra }, Fw); ending.update(dt);
    if (mainCar.setXray) mainCar.setXray(warmX ?? (inRoom ? rooms.xray : F1.pit.on ? 0 : wPow), dt, car.ers);
    scene.fog.density = AIR.density * lerp(1, 0.22, wEra) * lerp(1, 2.2, rain);
    trackside.updateCity(wEra);
    carRoot.position.y = pit.update(dt, camera); if (inRoom) carRoot.position.y = rooms.lift;
    trackside.updateFlashes(dt);

    /* camera */
    carRoot.updateMatrixWorld();
    smoke.update(dt, car, Fw, tr, { wBrk: w('braking'), inPit: F1.pit.on });
    spray.update(dt, car.v, Fw, wet);
    const shake = F1.reduce ? 0 : ((wStr + wEnd) * 0.7 + wOnb * 0.6 + wLaunch * 0.2) * (car.v / 90) ** 2;
    rig.update(ps, view, t, shake);
    /* the lights serve the car; around the pit stop they widen to the whole box (inPit: 0..1). index is the centre-line point next to it */
    const inPit = F1.pit.on ? sstep(-34, -12, F1.pit.d) * (1 - sstep(8, 26, F1.pit.d)) : 0;
    /* how fast the camera travels, in m/s; a cut from one place to another is not a journey */
    const went = eye.distanceTo(camera.position) / Math.max(dt, 1e-3); eye.copy(camera.position);
    if (went < 130) pace += (went - pace) * Math.min(1, dt * 6);
    T.pace.value = THREE.MathUtils.smoothstep(pace, 8, 40); T.flow.value = THREE.MathUtils.smoothstep(pace, 3, 18);   /* flow: the same for water, which flashes sooner */
    lights.update({ dt, camera, glow, focus: focus.lerpVectors(P, pit.BOX, inPit), index: tr.i, inPit, carRoot, wEra, blink, startLights: F1.lights, wet, rush: wet * T.flow.value });
    const high = sstep(40, 500, camera.position.y);
    M.lamp.color.copy(lampLevel).multiplyScalar(lerp(1, 0.015, high)); masts.set(sstep(0.5, 1, high));
    if (env) env.update(dt, camera, high);
    sky.position.copy(camera.position);
    output.render(dt, { w, v: car.v, temps: car.temps, wEra, rain, wet, flow: T.flow.value });
  };
  resize();
  /* build all shaders now, the x-ray looks included, so that no chapter stutters the first time: first in the background,
     then with a real frame of each look, which also covers the shadows */
  const LOOKS = [0.2, 1, 0], setXray = x => { if (mainCar.setXray) mainCar.setXray(x, 0, 'Deploy'); };
  /* on a slow computer the first step alone can take longer than the page's limit, so the scene reports for up to a minute */
  /* STEPS: where the bar stands after each look, by the time they take; meanwhile it creeps towards the next one */
  const STEPS = [0.7, 0.82, 0.93]; let step = 0;
  const alive = setInterval(() => preparing(built + (STEPS[step] - built) * 0.05), 250), enough = setTimeout(() => clearInterval(alive), 60000);
  try { for (const [k, x] of LOOKS.entries()) { setXray(x); await output.compile(); step = Math.min(k + 1, 2); preparing(STEPS[k]); } }
  finally { clearInterval(alive); clearTimeout(enough); }
  /* the passes of the ultra mode run once per frame of the browser, so each look needs its own (a hidden tab has none) */
  for (warmX of LOOKS) { await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 250); }); render(0, 0); await output.finished(); preparing(0.95 + 0.025 * LOOKS.indexOf(warmX)); }
  warmX = null;
  /* loading does not count as a slow page, and a 50 Hz screen can never show more than 50 fps */
  watchAgain(4000); perf.min = Math.min(minFps, refresh() * 0.88);
  F1.render = render;
  F1.stage = { renderer, scene, camera, car: mainCar, pit, env, smoke, spray, rig, output, perf };   /* for the console and the tests */
  F1.ready3d = true;
  document.body.classList.add('ready');
  if (F1.onReady) F1.onReady();
}

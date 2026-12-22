/* Builds the 3D scene for either graphics mode and installs F1.render(dt, t), which the page's frame loop calls every
   frame. It reads the simulation through window.F1 (track, car, view). What differs between the modes is passed in by
   the entry points, js/scene/index.js (classic) and js/ultra/index.js:
     createStage()    { renderer, scene, camera, aniso, quality, targetPR, shadowSize }, or a promise of it
     kit              materials with shaders of their own, see kit.js
     loadCar(scene)   promise of the prepared car model, or of null for the car built in code
     createOutput(renderer, scene, camera)
                      { render(), resize(pixelRatio), degrade(), compile() }: post-processing. compile() is a promise of
                      the shaders of all visible objects, also outside the picture. degrade() gives up one quality
                      feature and returns true, or false when only the resolution is left to lower                       */
import * as THREE from 'three';
import { V3, clamp, lerp, makeRnd } from './util.js';
import { makeTextures } from './textures.js';
import { makeMaterials } from './materials.js';
import { addLightsAndSky } from './sky.js';
import { makeRibbons } from './ribbons.js';
import { buildCircuit } from './circuit.js';
import { buildTrackside } from './trackside.js';
import { makeCar } from './car.js';
import { makeModelCar } from './car-model.js';
import { buildEffects } from './effects.js';
import { buildPit } from './pit.js';
import { createCameraRig } from './camera.js';

const F1 = window.F1;
export async function startScene({ createStage, kit, loadCar, createOutput }) {
  const TR = F1.track, car = F1.car, view = F1.view;
  /* one seeded sequence for the whole scene: keep the build order below, or the look changes */
  const rnd = makeRnd(11);
  try { await document.fonts.ready; } catch (e) { /* fonts optional */ }

  const { renderer, scene, camera, aniso, quality, targetPR, shadowSize } = await createStage();
  const asset = await loadCar(scene);
  const preparing = () => F1.loading('Preparing the 3D circuit…');   /* slow, but not stuck: restarts the page's 20 s limit */
  preparing();
  const T = makeTextures(aniso, rnd);
  const M = makeMaterials(T);
  const { key, fill, sky } = addLightsAndSky(scene, M, kit, shadowSize);
  const ribbons = makeRibbons(scene, TR);
  const { gantryLamps, lampOn, lampOff } = buildCircuit(scene, TR, M, T, ribbons);
  const trackside = buildTrackside(scene, TR, M, rnd, ribbons, kit);

  const carRoot = new THREE.Group(); scene.add(carRoot);
  const newCar = opt => (asset ? makeModelCar(asset, opt) : makeCar(T, opt));
  const mainCar = newCar({ xray: kit }); carRoot.add(mainCar.root);
  const fx = buildEffects(scene, carRoot, TR, T, rnd, mainCar.air, kit);
  const pit = buildPit(scene, TR, newCar, F1);
  const rig = createCameraRig(camera, TR, car, mainCar, pit, F1);
  const { P, Fw, Lw } = rig;
  const output = createOutput(renderer, scene, camera);

  function resize() { const pr = targetPR(); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); output.resize(pr); camera.aspect = innerWidth / innerHeight; rig.fitEras(); }
  addEventListener('resize', resize);

  /* ---------- frame-rate watchdog: if the page runs below 40 fps for ~4 s, first gives up costly effects, then lowers the 3D resolution ---------- */
  const perf = { t0: performance.now() + 4000, last: 0, n: 0, slow: 0, cuts: 0 };
  function perfWatch() {
    const now = performance.now();
    if (now - perf.last > 400) { perf.t0 = Math.max(perf.t0, now); perf.n = 0; }   /* a pause (hidden tab, cut) restarts the window */
    perf.last = now;
    if (now < perf.t0) return;
    perf.n++;
    if (now - perf.t0 < 2000) return;
    const fps = perf.n * 1000 / (now - perf.t0);
    perf.slow = fps < 40 ? perf.slow + 1 : 0;
    perf.t0 = now; perf.n = 0;
    if (perf.slow < 2) return;
    perf.slow = 0;
    if (!output.degrade()) { if (perf.cuts >= 3) return; perf.cuts++; quality.prCut *= 0.82; }
    resize();
  }

  /* ---------- per-frame update ---------- */
  let pitchS = 0, rollS = 0, warmX = null;
  const tmpV = new V3();
  const render = (dt, t) => {
    perfWatch();
    const tr = TR.at(car.s);
    P.set(tr.x, 0, -tr.y); Fw.set(tr.tx, 0, -tr.ty); Lw.set(-tr.ty, 0, -tr.tx);
    carRoot.position.copy(P);
    carRoot.rotation.y = Math.atan2(tr.ty, tr.tx);
    pitchS += (car.aL * 0.0006 - pitchS) * Math.min(1, dt * 8);
    rollS += (car.aT * 0.00045 - rollS) * Math.min(1, dt * 8);
    const steer = clamp(Math.atan(3.4 * tr.k) * 1.4, -0.4, 0.4);
    mainCar.update(dt, car.v, steer, pitchS, rollS, car.aeroOpen, car.temps);
    const blink = car.light && Math.floor(t * 8) % 2 === 0;
    mainCar.setRain(blink);
    gantryLamps.forEach((col, c) => col.forEach(m => { m.material = F1.lights > c ? lampOn : lampOff; }));

    /* chapter weights: 1 while the chapter is on screen, fading to 0 between chapters */
    const n = view.n, ps = clamp(view.ps, 0, n - 1), w = k => clamp(1 - Math.abs(ps - k) * 1.4, 0, 1);
    const wLaunch = w(1), wStr = w(2), wCor = w(4), wPow = w(5), wEra = w(7), wOnb = w(8);
    fx.update(dt, t, car, { wLaunch, wStr, wCor, wEra, wOnb }, Fw);
    if (mainCar.setXray) mainCar.setXray(warmX ?? wPow, dt, car.ers);
    scene.fog.density = lerp(0.0011, 0.00028, wEra);
    trackside.updateCity(wEra);
    pit.update(t, dt);
    trackside.updateFlashes(dt);

    /* camera */
    carRoot.updateMatrixWorld();
    const shake = F1.reduce ? 0 : (wStr * 0.7 + wOnb * 0.6 + wLaunch * 0.2) * (car.v / 90) ** 2;
    rig.update(ps, n, view.sides, t, shake);
    /* lights follow the car (the pit box in the Pit stop chapter); a flicker as it passes each floodlight */
    const focus = ps > 5.5 && ps < 6.5 ? pit.BOX : P;
    key.position.copy(focus).add(tmpV.set(26, 60, 18)); key.target.position.copy(focus);
    fill.position.copy(focus).add(tmpV.set(-30, 25, -20)); fill.target.position.copy(focus);
    const ph = ((tr.i % 28) / 28) * Math.PI * 2;
    key.intensity = 2.4 + 0.5 * Math.max(0, Math.cos(ph)) ** 6;
    sky.position.copy(camera.position);
    output.render();
  };
  resize();
  /* build all shaders now, the x-ray looks included, so that no chapter stutters the first time: first in the background,
     then with a real frame of each look, which also covers the shadows */
  const LOOKS = [0.2, 1, 0], setXray = x => { if (mainCar.setXray) mainCar.setXray(x, 0, 'Deploy'); };
  for (const x of LOOKS) { setXray(x); await output.compile(); preparing(); }
  for (warmX of LOOKS) render(0, 0);
  warmX = null;
  Object.assign(perf, { t0: performance.now() + 4000, n: 0, slow: 0 });   /* loading does not count as a slow page */
  F1.render = render;
  F1.stage = { renderer, scene, camera, car: mainCar, pit };   /* for the console and the tests */
  F1.ready3d = true;
  document.body.classList.add('ready');
  if (F1.onReady) F1.onReady();
}

import * as THREE from 'three';
import { V3, W3, sstep } from './util.js';
import { mergeByMaterial } from './merge.js';
import { buildPitLane } from './pit-lane.js';
import { buildCrew } from './crew.js';
import { CREW, SLOTS } from './pit-layout.js';

/* ---------- pit box with a looping 8.2 s stop; publishes its state on F1.pit for the HUD ----------
   lane: the models from pit-lane.js, or null for the crew and equipment built here */
export function buildPit(scene, TR, newCar, F1, lane) {
  const { C, nrm, tan } = TR;
  const iBox = Math.round(300 / TR.stepC);
  const BOX = W3(C[iBox][0] + nrm[iBox][0] * -28.5, C[iBox][1] + nrm[iBox][1] * -28.5);
  const BOXF = new V3(tan[iBox][0], 0, -tan[iBox][1]), BOXL = new V3(-tan[iBox][1], 0, -tan[iBox][0]);
  const pitRoot = new THREE.Group(); pitRoot.position.copy(BOX); pitRoot.rotation.y = Math.atan2(tan[iBox][1], tan[iBox][0]); scene.add(pitRoot);
  const pitCar = newCar({}); pitRoot.add(pitCar.root);
  {
    const boxLine = new THREE.MeshBasicMaterial({ color: 0xf6c21a });
    for (const [w, h, x, z] of [[6.2, 0.12, 0, 1.25], [6.2, 0.12, 0, -1.25], [0.12, 2.6, 3.1, 0], [0.12, 2.6, -3.1, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), boxLine); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015, z); pitRoot.add(m); }
  }
  const crew = [];
  const pitRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.25), toneMapped: false }), pitGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 6, 1.2), toneMapped: false });
  let pitLamp, team = null, site = null, jacks = [];
  if (lane) {
    pitRoot.updateMatrixWorld(true);
    const ground = new THREE.Group(); ground.position.copy(pitRoot.position); ground.rotation.copy(pitRoot.rotation); scene.add(ground); ground.updateMatrixWorld(true);
    site = buildPitLane(scene, ground, lane, lane.ribbons, lane.trackside, lane.M);
    team = buildCrew(lane, pitRoot, CREW); crew.push(...team.figures);
    jacks = ['jack_front', 'jack_rear'].map(name => { const s = SLOTS[name][0], g = lane.models.get(name).clone(); g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw; g.traverse(o => { o.castShadow = o.receiveShadow = true; }); pitRoot.add(g); return g; });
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
    for (const [fx, fz] of pitCar.wheelPos) {
      const sg = Math.sign(fz);
      person(fx, sg * 1.5, fx, fz, 'gun'); person(fx + 0.62, sg * 1.75, fx, fz, 'off'); person(fx - 0.62, sg * 1.75, fx, fz, 'on');
    }
    person(pitCar.ends[0] + 0.64, 0, 0, 0, 'jack'); person(pitCar.ends[1] - 0.5, 0, 0, 0, 'jack'); person(0.1, 1.45, 0.1, 0, 'hold'); person(0.1, -1.45, 0.1, 0, 'hold');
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
  const TYRES = ['Soft', 'Hard', 'Medium'];
  let pitLoop = -1;
  F1.pit = { stat: 0, tyre: 'Medium', phase: -1, v: 0 };
  function pitUpdate(t, dt, camera) {
    pitRoot.visible = camera.position.distanceTo(BOX) < 350;   /* about three hundred meshes nobody can make out from further away */
    const T = 8.2, tau = t % T, loop = Math.floor(t / T);
    if (loop !== pitLoop) { pitLoop = loop; pitCar.setCompound(TYRES[(loop + 2) % 3]); }
    const newTyre = TYRES[loop % 3];
    let x = 0, v = 0, lift = 0, out = 0, phase = -1, stat = 0;
    if (tau < 3.2) { const k = 1 - tau / 3.2; x = -35 * k * k; v = 70 / 3.2 * k; }
    else if (tau < 5.3) {
      const u = tau - 3.2; stat = u;
      lift = sstep(0.12, 0.3, u) - sstep(1.75, 1.95, u);
      out = sstep(0.42, 0.66, u) - sstep(0.86, 1.15, u);
      phase = u < 0.42 ? 0 : u < 0.8 ? 1 : u < 1.75 ? 2 : 3;
      if (u > 0.76) pitCar.setCompound(newTyre);
    } else { const u = tau - 5.3; x = 4.5 * u * u; v = 9 * u; stat = 2.1; phase = u < 0.8 ? 3 : -1; }
    pitCar.root.position.set(x, lift * 0.05, 0);
    pitCar.root.visible = x < 50;
    pitCar.slideWheels(out * 0.65);
    pitCar.update(dt, v, 0, 0, 0, false, null);
    const aside = sstep(4.95, 5.25, tau);
    crew.forEach(c => {
      const wheel = c.role === 'gun' || c.role === 'off' || c.role === 'on';
      c.g.position.z = c.z + (wheel ? Math.sign(c.z) * out * 0.5 : 0) + (c.role === 'jack' && c.x > 0 ? -1.7 * aside : 0);
    });
    if (lane) { jacks[0].position.z = -1.7 * aside; site.setSignal(phase === 3); if (pitRoot.visible) team.update(dt); }
    else pitLamp.material = phase === 3 ? pitGreen : pitRed;
    Object.assign(F1.pit, { stat, tyre: newTyre, phase, v });
  }
  return { at: iBox, BOX, BOXF, BOXL, crew: lane ? [] : crew.map(c => c.g), team, site, car: pitCar, update: pitUpdate };   /* crew: rigid figures only, ultra draws them with stand-ins */
}

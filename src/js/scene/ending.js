import * as THREE from 'three';
import { buildFireworks } from './fireworks.js';
import { buildFountains } from './fountains.js';
import { buildMarshal } from './marshal.js';
import { V3, W3 } from './util.js';
import { onTrack } from './env-layout.js';

/* ---------- the ending: the marshal with the chequered flag at the line (marshal.js), the fountains of sparks along the straight (fountains.js), and the fireworks (fireworks.js) ----------
   All exist only while F1.ending runs, but are drawn once while the page loads, which builds their shaders.
   figure: from loadMarshal(), or null: then two flags wave by themselves */
const MARSHAL = { s: 2.5, o: -10 };   /* beside the track, with his back to the camera behind the line (STAND in ending-shots.js) */
const GONE = 4;                       /* seconds after the line: the cameras have left the marshal behind */
export function buildEnding(scene, TR, kit, F1, camera, figure) {
  const group = new THREE.Group(); scene.add(group);

  /* without the figure: cloth of 2.4 x 1.7 m, bent by hand every frame, on poles that swing */
  const W = 2.4, H = 1.7, NX = 16, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 192;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#0b0c10' : '#dcdcd6'; g.fillRect(x * 32, y * 32, 32, 32); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const cloth = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 }), wood = new THREE.MeshStandardMaterial({ color: 0x8b8f98, roughness: 0.5 });
  const flags = (figure ? [] : [[2.5, 8.9, 0], [2.5, -8.9, 2.1]]).map(([s, o, phase]) => {
    const pole = new THREE.Group(), q = onTrack(TR, s, o); pole.position.copy(W3(q.x, q.y, 1.5)); pole.rotation.order = 'YXZ';
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.1, 8), wood); stick.position.y = 1.55; pole.add(stick);
    const geo = new THREE.PlaneGeometry(W, H, NX, 6); geo.translate(W / 2, 3.05 - H / 2, 0); const sheet = new THREE.Mesh(geo, cloth); sheet.frustumCulled = false; pole.add(sheet);
    group.add(pole);
    return { pole, geo, flat: geo.attributes.position.array.slice(), phase, in: o > 0 ? 1 : -1, yaw: q.heading };
  });
  function wave(t) {
    for (const f of flags) {
      const w = t * 3.6 + f.phase, a = f.geo.attributes.position.array;
      f.pole.rotation.y = f.yaw + Math.PI / 2 * f.in + 0.75 * Math.sin(w); f.pole.rotation.x = 0.3 * Math.sin(w * 2); f.pole.rotation.z = -0.55 + 0.22 * Math.cos(w);
      for (let k = 0; k < a.length; k += 3) { const x = f.flat[k], u = x / W; a[k + 2] = 0.2 * u * Math.sin(x * 3.1 - t * 11 + f.phase) - 0.45 * u * u * Math.cos(w); a[k + 1] = f.flat[k + 1] - 0.22 * u * u + 0.05 * u * Math.sin(x * 4 - t * 9); }
      f.geo.attributes.position.needsUpdate = true; f.geo.computeVertexNormals();
    }
  }

  let marshal = null;
  if (figure) {
    const q = onTrack(TR, MARSHAL.s, MARSHAL.o), c = Math.cos(q.heading), s = Math.sin(q.heading);
    marshal = buildMarshal(figure, group, { cloth, wood, wind: new V3(1.7 * s + 0.7 * c, 0, 1.7 * c - 0.7 * s) });   /* away from the track, so the cloth does not hide the car */
    marshal.place(q.x, -q.y, Math.atan2(-c, s));
  }

  const fountains = buildFountains(scene, TR, kit, F1), fireworks = buildFireworks(scene, kit, F1, camera, fountains.light), eyes = new V3(); let clock = 0, seen = 0;
  return {
    update(dt) {
      const on = (F1.ending.on && F1.ending.line < GONE) || !F1.ready3d; group.visible = on; clock += dt;
      if (on && marshal) { const { run } = F1.ending, tr = F1.where(); if (run !== seen) { seen = run; marshal.reset(); } marshal.update(dt, eyes.set(tr.x, 0.8, -tr.y)); }
      else if (on) wave(clock);
      fountains.update(dt); fireworks.update(dt);
    }
  };
}

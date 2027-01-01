import * as THREE from 'three';
import { V3 } from './util.js';
import { lightWet } from './wet.js';
import { FLARE } from './fireworks.js';

/* ---------- lights of the classic mode: a key and a fill light that travel with the car ----------
   The interface is described in world.js. */
const FLASH = 3;   /* light of the fireworks, against that of the sky */
export function createLights({ scene, circuit, rooms }) {
  const sky = new THREE.HemisphereLight(0x9fb4ff, 0x2a2018, 0.6), blue = sky.color.clone(), UP = new V3(0, 1, 0); scene.add(sky);
  const work = rooms && new THREE.SpotLight(0xfff6ea, 0, 7, 0.8, 1, 2); if (work) scene.add(work, work.target);   /* the lamp on a stand in the garage (rooms.js) */
  const key = new THREE.DirectionalLight(0xfff2e0, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 140 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0x9db8ff, 0.9);
  scene.add(fill, fill.target);
  const tmpV = new V3();
  return {
    update({ dt, focus, index, camera, carRoot, blink, wet }) {
      /* the fireworks of the ending: the light of the sky takes their colour and leans towards them, which needs no lamp of its own */
      const [r, g, b] = FLARE.colour, much = Math.max(r, g, b); sky.color.setRGB(blue.r + r * FLASH, blue.g + g * FLASH, blue.b + b * FLASH); sky.position.copy(UP).addScaledVector(FLARE.from, much * FLASH * 1.5).normalize();
      if (wet) lightWet({ dt, camera, carRoot, masts: circuit.masts, blink });
      key.position.copy(focus).add(tmpV.set(26, 60, 18)); key.target.position.copy(focus);
      fill.position.copy(focus).add(tmpV.set(-30, 25, -20)); fill.target.position.copy(focus);
      const ph = ((index % 28) / 28) * Math.PI * 2;   /* a flicker as the car passes each floodlight */
      key.intensity = 2.4 + 0.5 * Math.max(0, Math.cos(ph)) ** 6;
      sky.intensity = 0.6; fill.intensity = 0.9; scene.environmentIntensity = 0.3;
      if (rooms && rooms.on) {   /* the test of the garage and the wind tunnel (rooms.js): one lamp above the car, a weaker one from the other side */
        const l = rooms.level, hall = rooms.on === 'tunnel'; key.position.copy(focus).add(tmpV.set(hall ? 2 : 3, 14, hall ? 1.5 : 2.5)); fill.position.copy(focus).add(tmpV.set(-5, 7, hall ? 9 : -4)); if (rooms.up) { const u = rooms.roll / Math.PI; key.position.y = 14 - 24 * u; fill.position.y = 7 - 9 * u; }
        const w = rooms.lamps.find(q => q.k === 'work'); work.position.copy(w.p); work.target.position.copy(w.aim); work.intensity = w.full * w.level * 0.35;
        key.intensity = (hall ? 3.6 : 2.4) * l; fill.intensity = 1.1 * l; sky.intensity = (hall ? 0.35 : 0.9) * l; scene.environmentIntensity = (hall ? 0.16 : 0.3) * l;
      }
    }
  };
}

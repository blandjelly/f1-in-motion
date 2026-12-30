import * as THREE from 'three';
import { V3 } from './util.js';
import { lightWet } from './wet.js';

/* ---------- lights of the classic mode: a key and a fill light that travel with the car ----------
   The interface is described in world.js. */
export function createLights({ scene, circuit }) {
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x2a2018, 0.6));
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
      if (wet) lightWet({ dt, camera, carRoot, masts: circuit.masts, blink });
      key.position.copy(focus).add(tmpV.set(26, 60, 18)); key.target.position.copy(focus);
      fill.position.copy(focus).add(tmpV.set(-30, 25, -20)); fill.target.position.copy(focus);
      const ph = ((index % 28) / 28) * Math.PI * 2;   /* a flicker as the car passes each floodlight */
      key.intensity = 2.4 + 0.5 * Math.max(0, Math.cos(ph)) ** 6;
    }
  };
}

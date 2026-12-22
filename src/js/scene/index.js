/* Entry point of the 3D scene in the classic mode: WebGL, the light car model, bloom. Started by js/gfx.js after
   js/main.js: if Three.js cannot load, only this part fails and the page keeps running in 2D (F1.no3d). */
import { startScene } from './world.js';
import { createStage } from './stage.js';
import { kit } from './kit.js';
import { createLights } from './lights.js';
import { createOutput } from './post.js';
import { loadCarModel } from './car-model.js';

/* the light GLB car; without it (file://, blocked or stalled download) the car built in code takes its place */
function loadCar(scene) {
  const tune = m => {
    m.envMap = scene.environment; m.envMapIntensity = /Carbon/.test(m.name) ? 0.4 : 0.75;   /* dark paint needs more to reflect than the circuit does */
    if (/Carbon/.test(m.name)) { m.metalness *= 0.3; m.specularIntensity = 0.6; m.clearcoat *= 0.5; }   /* or flat wings flash white under the key light */
    if (m.clearcoat) m.clearcoatRoughness = Math.max(m.clearcoatRoughness, 0.2);   /* a perfect mirror turns the key light into single burnt-out pixels */
  };
  const tooSlow = new Promise((_, no) => setTimeout(() => no(new Error('no answer in 10 s')), 10000));   /* before the page's own 20 s limit for 3D */
  return Promise.race([loadCarModel('assets/f1_car_lite.glb', tune), tooSlow]).catch(e => { console.warn('Car model not loaded, using the built-in one:', e.message); return null; });
}

startScene({ createStage, kit, createLights, loadCar, createOutput }).catch(err => { console.error(err); window.F1.no3d(); });

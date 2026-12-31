/* Entry point of the 3D scene in the classic mode: WebGL, the light car model, bloom. Started by js/gfx.js after
   js/main.js: if Three.js cannot load, only this part fails and the page keeps running in 2D (F1.no3d). */
import { startScene } from './world.js';
import { createStage } from './stage.js';
import { kit } from './kit.js';
import { createLights } from './lights.js';
import { createOutput } from './post.js';
import { loadCarModel } from './car-model.js';
import { loadPitLane } from './pit-lane.js';
import { loadEnvironment } from './environment.js';
import { loadMarshal } from './marshal.js';
import { loadGround } from './wear.js';
import { download } from './util.js';

const progress = () => window.F1.loading('Loading the 3D models…');   /* restarts the page's 20 s limit */

/* the light GLB car; without it (file://, blocked or stalled download) the car built in code takes its place */
function loadCar(scene) {
  const tune = m => {
    m.envMap = scene.environment; m.envMapIntensity = /Carbon/.test(m.name) ? 0.4 : 0.75;   /* dark paint needs more to reflect than the circuit does */
    if (/Carbon/.test(m.name)) { m.metalness *= 0.3; m.specularIntensity = 0.6; m.clearcoat *= 0.5; }   /* or flat wings flash white under the key light */
    if (m.clearcoat) m.clearcoatRoughness = Math.max(m.clearcoatRoughness, 0.2);   /* a perfect mirror turns the key light into single burnt-out pixels */
  };
  return download(p => loadCarModel('assets/f1_car_lite.glb', tune, p), { progress }).catch(e => { console.warn('Car model not loaded, using the built-in one:', e.message); return null; });
}

/* the light pit lane. The tone mapping turns a brighter red into cream */
const loadLane = () => loadPitLane({ lane: 'assets/pit_lane_lite.glb', crew: 'assets/pit_crew_lite.glb', signal: 0.85, progress });
const loadEnv = () => loadEnvironment({ file: 'assets/environment_lite.glb', look: { glow: 0.25, windows: 1.25, boards: 1.7, screens: 1.3, show: 0.9, fence: 0.3, ground: 1 }, progress });

startScene({ createStage, kit, createLights, loadCar, loadLane, loadEnv, loadSurface: () => loadGround({ grain: 'assets/asphalt_lite.webp', grime: 'assets/grime_lite.webp' }), loadFigure: () => loadMarshal({ file: 'assets/flag_marshal_lite.glb', progress }), createOutput }).catch(err => { console.error(err); window.F1.no3d(); });

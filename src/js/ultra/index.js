/* Entry point of the 3D scene in the ultra mode: WebGPU and the full car model. Started by js/gfx.js instead of
   js/scene/index.js. If anything fails here, F1.no3d() stores the classic mode and reloads the page. */
import { startScene } from '../scene/world.js';
import { loadCarModel } from '../scene/car-model.js';
import { loadPitLane } from '../scene/pit-lane.js';
import { loadEnvironment } from '../scene/environment.js';
import { loadMarshal } from '../scene/marshal.js';
import { loadGround } from '../scene/wear.js';
import { createStage } from './stage.js';
import { kit } from './kit.js';
import { dress } from './car-surfaces.js';
import { rooms } from './windows.js';
import { createNight } from './night.js';
import { createOutput } from './post.js';

const F1 = window.F1;

function loadCar(scene) {
  const tune = m => { m.envMap = scene.environment; m.envMapIntensity = 1; return dress(m); };
  return loadCarModel('assets/f1_car.glb', tune, progress);
}
const loadLane = () => loadPitLane({ lane: 'assets/pit_lane.glb', crew: 'assets/pit_crew.glb', signal: 6, progress });
const loadEnv = () => loadEnvironment({ file: 'assets/environment.glb', look: { glow: 0.5, windows: 1.6, boards: 3.2, screens: 2, show: 1.2, fence: 0.2, ground: 0.5 }, tune: m => (m.name === 'M_Env_Facade' ? rooms(m) : m), progress });

/* all files together. Every report restarts the 20 s limit in main.js; some servers do not send the total size */
const files = new Map();
function progress(e) {
  files.set(e.target, e);
  const sum = k => [...files.values()].reduce((s, f) => s + f[k], 0), known = [...files.values()].every(f => f.total);
  F1.loading('Loading ultra graphics… ' + (known ? Math.floor(sum('loaded') / sum('total') * 100) + '%' : (sum('loaded') / 1e6).toFixed(1) + ' MB'));
}

/* the parts of this mode that need each other: the reflections serve the lights and the picture, the lights the picture */
let stage, night;
startScene({
  createStage: async () => (stage = await createStage()),
  kit,
  createLights: ctx => (night = createNight(ctx, stage.reflections)),
  loadCar,
  loadLane,
  loadEnv,
  loadSurface: () => loadGround({ grain: 'assets/asphalt.webp', grime: 'assets/grime.webp' }),
  loadFigure: () => loadMarshal({ file: 'assets/flag_marshal.glb', progress }),
  createOutput: (renderer, scene, camera, parts) => createOutput(renderer, scene, camera, night, stage.reflections, parts)
}).catch(err => { console.error(err); F1.no3d(); });

/* Entry point of the 3D scene in the ultra mode: WebGPU and the full car model. Started by js/gfx.js instead of
   js/scene/index.js. If anything fails here, F1.no3d() stores the classic mode and reloads the page. */
import { startScene } from '../scene/world.js';
import { loadCarModel } from '../scene/car-model.js';
import { createStage } from './stage.js';
import { kit } from './kit.js';
import { createOutput } from './post.js';

const F1 = window.F1;

function loadCar(scene) {
  const tune = m => { m.envMap = scene.environment; m.envMapIntensity = 0.75; };
  /* every report counts as progress for the 20 s limit in main.js; some servers do not send the total size */
  return loadCarModel('assets/f1_car.glb', tune, e => F1.loading('Loading ultra graphics… ' + (e.total ? Math.floor(e.loaded / e.total * 100) + '%' : (e.loaded / 1e6).toFixed(1) + ' MB')));
}

startScene({ createStage, kit, loadCar, createOutput }).catch(err => { console.error(err); F1.no3d(); });

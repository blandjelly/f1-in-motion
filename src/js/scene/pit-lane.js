import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadCrew } from './crew.js';
import { mergeByMaterial } from './merge.js';
import { download, onTop } from './util.js';
import { BUILDING, FIRST, MODULE, SLOTS, ZONES } from './pit-layout.js';

/* ---------- the pit lane from Blender models ----------
   When a file does not load, or the page runs from file://, the pit lane built in code (pit.js and trackside.js) stays.
   Two sets of files with the same names inside: pit_lane.glb and pit_crew.glb for ultra, the ..._lite.glb ones for classic.
   The pit lane has one node per model, named as in SLOTS of pit-layout.js; the code decides where the copies stand. The models'
   materials: M_Pit_Palette holds all plain colours in a tiny texture, so most of the pit lane is one draw call. */
/* lane, crew: addresses of the files; signal: how bright the light over the box is; progress(event) hears of the downloads */
export async function loadPitLane({ lane, crew: figures, signal, progress }) {
  try {
    const [gltf, crew] = await Promise.all([download(p => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(lane, p), { progress }), download(p => loadCrew(figures, p), { progress })]);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if (!o.isMesh) return; if (/^M_Pit_(Decal|Screen)$/.test(o.material.name)) onTop(o.material); for (const t of [o.material.map, o.material.normalMap, o.material.roughnessMap]) if (t && !/palette/.test(t.name)) t.anisotropy = 8; });
    return { models: new Map(gltf.scene.children.map(n => [n.name, n])), crew, signal };
  } catch (e) { console.warn('Pit lane models not loaded, using the built-in one:', e.message); return null; }
}

const matrixOf = s => new THREE.Matrix4().makeRotationY(s.yaw || 0).setPosition(s.x || 0, s.y || 0, s.z || 0);
/* the meshes of a model as InstancedMesh, `count` copies; move(k, matrix) places a copy. material(name, own) may replace the model's own */
export function copies(model, count, material) {
  const parts = [], m = new THREE.Matrix4(), group = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    const i = new THREE.InstancedMesh(o.geometry, material ? material(o.material.name, o.material) : o.material, count);
    i.castShadow = i.receiveShadow = true; group.add(i); parts.push({ i, own: o.matrixWorld });
  });
  return {
    group, meshes: parts.map(p => p.i),
    move(k, at) { for (const p of parts) { p.i.setMatrixAt(k, m.multiplyMatrices(at, p.own)); p.i.instanceMatrix.needsUpdate = true; } }
  };
}
const place = (model, slots) => { const c = copies(model, slots.length); slots.forEach((s, k) => c.move(k, matrixOf(s))); return c; };

/* `root` has the axes of pit-layout.js. Replaces the building of trackside.js and puts up everything that stands still */
export function buildPitLane(scene, root, lane, { strip, add }, trackside, M) {
  const { models } = lane, still = new THREE.Group(), { i0, i1 } = trackside.pitSpan;
  for (const o of trackside.oldPit) o.removeFromParent();
  const across = z => -28.5 - z;   /* our z to metres from the track's centre line */
  add(strip(across(ZONES.front + 0.3), across(ZONES.box), 0.003, 0.003, i0, i1, 16), M.apron, true);
  add(strip(across(ZONES.lane), across(ZONES.wall), 0.003, 0.003, i0, i1, 16), M.apron, true);
  add(strip(across(-2.75), across(-2.87), 0.012, 0.012, i0, i1, 4), M.white);       /* fast lane */
  add(strip(across(ZONES.box), across(ZONES.box - 0.12), 0.012, 0.012, i0, i1, 4), M.white);

  /* the garages cast no shadow: the shadow maps reach only a few metres around the box, so it would end in the middle of the apron */
  const put = (name, slots, shadow = true) => { for (const s of slots) { const g = models.get(name).clone(); g.applyMatrix4(matrixOf(s)); g.traverse(o => { o.receiveShadow = true; o.castShadow = shadow; }); still.add(g); } };
  put('garage_near', SLOTS.garage_near, false); put('garage_kit', SLOTS.garage_kit, false);
  for (const name of ['gantry', 'wheel_trolley', 'pit_wall_stand']) put(name, SLOTS[name]);
  const rails = []; for (let x = -38; x <= 58; x += 4) rails.push({ x, z: ZONES.lane - 0.4, yaw: 0 });
  put('pit_wall_rail', rails);
  mergeByMaterial(still); root.add(still);

  const far = [], all = [];
  for (let x = BUILDING[0] + MODULE / 2; x < BUILDING[1]; x += MODULE) {
    const s = { x, z: ZONES.front, yaw: Math.PI }; all.push(s);
    if (x < FIRST - 1 || x > FIRST + MODULE * 2 + 1) far.push(s);
  }
  const building = place(models.get('garage_far'), far); root.add(building.group);
  for (const m of building.meshes) m.castShadow = false;
  root.add(place(models.get('wheel_blanket'), SLOTS.wheel_blanket).group);

  /* what the reflections of the ultra mode show in place of the building: simple modules all along */
  const mirror = place(models.get('garage_far'), all).group; mirror.applyMatrix4(root.matrixWorld);
  /* the signal over the box: red while the car is worked on, green to go */
  let signal = null; still.traverse(o => { if (o.isMesh && o.material.name === 'M_Pit_Light_Red') signal = o.material; });
  if (signal) signal.emissiveIntensity = lane.signal;
  const RED = new THREE.Color(1, 0.02, 0.01), GREEN = new THREE.Color(0.02, 1, 0.12);
  return { mirror, modules: all, setSignal: go => signal && signal.emissive.copy(go ? GREEN : RED) };
}

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { V3, clamp, download, onTop } from './util.js';

/* ---------- the marshal with the chequered flag ----------
   A figure with a Mixamo skeleton and one clip, Marshal_Wave, from "track model/lib/marshal.py". Its bone Prop is the lower end of the pole, which points along
   +y of the bone. The figure faces +z. The cloth is a net of small weights that hangs on the pole and is pulled through the air by it */
const POLE = 1.45, CLOTH = [1.2, 0.95], NET = [13, 10];   /* metres: the pole as in marshal.py, the cloth (the FIA asks for at least 1.0 x 0.8); meshes of the net */
const STEP = 1 / 120, ROUNDS = 9, AIR = 5.5, WEIGHT = 5;  /* seconds of one step of the cloth; how often it is pulled back into shape; how much air it catches; m/s² down, less than a stone: thin cloth */
const NECK = 1.1, REACH = new THREE.Sphere(new V3(0, 1, 0), 1.6);

/* the promise of the figure, or of null when the file does not load: then the flags wave by themselves (ending.js) */
export async function loadMarshal({ file, progress }) {
  try {
    const { scene: model, animations } = await download(p => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file, p), { progress });
    model.traverse(o => { if (!o.isSkinnedMesh) return; o.castShadow = o.receiveShadow = true; o.boundingSphere = REACH.clone(); for (const t of [o.material.map, o.material.normalMap, o.material.roughnessMap]) if (t) t.anisotropy = 8; });
    return { model, clip: animations.find(a => a.name === 'Marshal_Wave') };
  } catch (e) { console.warn('Marshal not loaded, the flags wave by themselves:', e.message); return null; }
}

/* cloth: the material of the flag, wood: of the pole. wind: a light one, metres per second in the axes of the scene. group: stands at the origin of the scene; place(x, z, yaw) puts him somewhere */
export function buildMarshal({ model, clip }, group, { cloth, wood, wind }) {
  const mixer = new THREE.AnimationMixer(model), prop = model.getObjectByName('Prop'), head = model.getObjectByName('mixamorigHead'); mixer.clipAction(clip).play(); group.add(model);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, POLE, 8), wood); stick.position.y = POLE / 2; stick.castShadow = true; prop.add(stick);

  /* the shadow maps follow the car, so what grounds him is a soft picture: a pool of shade, darker under the shoes (their places are in wave() of marshal.py) */
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128;
  for (const [x, y, r, a] of [[64, 66, 60, 0.34], [80, 68, 15, 0.6], [48, 60, 15, 0.6]]) { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(0,0,0,${a})`); s.addColorStop(0.5, `rgba(0,0,0,${a * 0.45})`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); }
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), onTop(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))); shade.position.y = 0.012; model.add(shade);

  /* the net in the axes of the scene. Column 0 is sewn to the pole */
  const [NX, NY] = NET, [W, H] = CLOTH, n = (NX + 1) * (NY + 1), at = new Float32Array(n * 3), was = new Float32Array(n * 3), id = (x, y) => y * (NX + 1) + x;
  const geo = new THREE.PlaneGeometry(W, H, NX, NY); geo.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  const sheet = new THREE.Mesh(geo, cloth); sheet.frustumCulled = false; sheet.castShadow = true; group.add(sheet);
  const ties = [], tie = (a, b, stiff) => ties.push([a * 3, b * 3, Math.hypot(((a % (NX + 1)) - (b % (NX + 1))) * W / NX, (Math.floor(a / (NX + 1)) - Math.floor(b / (NX + 1))) * H / NY), stiff]);
  for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
    if (x < NX) tie(id(x, y), id(x + 1, y), 1); if (y < NY) tie(id(x, y), id(x, y + 1), 1);
    if (x < NX && y < NY) { tie(id(x, y), id(x + 1, y + 1), 0.4); tie(id(x + 1, y), id(x, y + 1), 0.4); }
    if (x < NX - 1) tie(id(x, y), id(x + 2, y), 0.12); if (y < NY - 1) tie(id(x, y), id(x, y + 2), 0.12);   /* against sharp folds */
  }
  const top = new V3(), low = new V3(), top0 = new V3(), low0 = new V3(), u = new V3(), v = new V3(), nor = new V3(), air = new V3(), flat = new V3();
  let clock = 0, over = 0, laid = false;
  const ends = () => { prop.updateWorldMatrix(true, false); prop.localToWorld(top.set(0, POLE - 0.03, 0)); prop.localToWorld(low.set(0, POLE - 0.03 - H, 0)); };
  function lay() {   /* flat, to the side the wind blows */
    flat.copy(wind).normalize();
    for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) { v.lerpVectors(top, low, y / NY).addScaledVector(flat, x / NX * W).toArray(at, id(x, y) * 3); }
    was.set(at); laid = true;
  }
  function step(k) {   /* k: how far the pole is between its last place and the new one */
    const g = WEIGHT * STEP * STEP;
    for (let y = 0; y <= NY; y++) for (let x = 1; x <= NX; x++) {
      const i = id(x, y) * 3, l = id(x - 1, y) * 3, r = id(Math.min(x + 1, NX), y) * 3, o = id(x, Math.max(y - 1, 0)) * 3, d = id(x, Math.min(y + 1, NY)) * 3;
      nor.crossVectors(u.set(at[r] - at[l], at[r + 1] - at[l + 1], at[r + 2] - at[l + 2]), v.set(at[d] - at[o], at[d + 1] - at[o + 1], at[d + 2] - at[o + 2])).normalize();
      /* the air pushes only across the cloth; gusts run along it, which makes it ripple */
      const gust = 1 + 0.55 * Math.sin(clock * 7.3 - x * 0.75 + y * 0.3) + 0.3 * Math.sin(clock * 12.1 - x * 1.3 - y * 0.5);
      air.set(wind.x * gust * STEP - (at[i] - was[i]), wind.y * STEP - (at[i + 1] - was[i + 1]), wind.z * gust * STEP - (at[i + 2] - was[i + 2]));
      const push = air.dot(nor) * Math.min(0.5, AIR * STEP * 4), drag = 0.004;
      for (let c = 0; c < 3; c++) { const now = at[i + c], dir = c ? (c === 1 ? nor.y : nor.z) : nor.x, a = c ? (c === 1 ? air.y : air.z) : air.x; at[i + c] = now + (now - was[i + c]) + dir * push + a * drag - (c === 1 ? g : 0); was[i + c] = now; }
    }
    for (let y = 0; y <= NY; y++) { const i = id(0, y) * 3; u.lerpVectors(top0, top, k); v.lerpVectors(low0, low, k); u.lerp(v, y / NY).toArray(at, i); u.toArray(was, i); }
    for (let round = 0; round < ROUNDS; round++) for (const [a, b, rest, stiff] of ties) {
      const dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, off = (len - rest) / len * stiff;
      const heldA = (a / 3) % (NX + 1) === 0, heldB = (b / 3) % (NX + 1) === 0; if (heldA && heldB) continue;
      const fa = heldA ? 0 : heldB ? 1 : 0.5, fb = 1 - fa;
      at[a] += dx * off * fa; at[a + 1] += dy * off * fa; at[a + 2] += dz * off * fa; at[b] -= dx * off * fb; at[b + 1] -= dy * off * fb; at[b + 2] -= dz * off * fb;
    }
  }
  const own = head.quaternion.clone(), to = new V3(), turn = new THREE.Quaternion(), up = new V3(0, 1, 0), way = new THREE.Quaternion(); let looked = 0;
  return {
    place(x, z, yaw) { model.position.set(x, 0, z); model.rotation.y = yaw; },
    /* a new showing begins: the cloth is laid out again */
    reset() { laid = false; },
    /* dt: seconds of the page's clock, slow while the car crosses the line. eyes: a point in the scene he follows with his head */
    update(dt, eyes) {
      head.quaternion.copy(own); mixer.update(dt); own.copy(head.quaternion);   /* the mixer writes only what has changed */
      model.updateMatrixWorld(true);
      /* the clip looks straight ahead; the head turns towards the car as far as a neck can */
      model.worldToLocal(to.copy(eyes)); const want = clamp(Math.atan2(to.x, to.z), -NECK, NECK); looked += (want - looked) * Math.min(1, dt * 6);
      head.parent.getWorldQuaternion(way); turn.setFromAxisAngle(up, looked); head.quaternion.premultiply(way.clone().invert().multiply(turn).multiply(way)); head.updateMatrixWorld(true);
      ends();
      if (!laid || top.distanceTo(top0) > 1.5) { lay(); top0.copy(top); low0.copy(low); over = 0; for (let k = 0; k < 90; k++) { clock += STEP; step(1); } }
      over += Math.min(dt, 0.1); const steps = Math.floor(over / STEP); over -= steps * STEP;
      for (let k = 1; k <= steps; k++) { clock += STEP; step(k / steps); }
      if (steps) { top0.copy(top); low0.copy(low); }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    }
  };
}

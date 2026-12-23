import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { copies } from './pit-lane.js';

/* ---------- the pit crew from a GLB file ----------
   One mechanic with a Mixamo skeleton, cloned for every person: the copies share geometry and textures, each has its own
   skeleton and its own AnimationMixer. The clips face +z. Skinned meshes stay on layer 0, so in ultra the picture, the
   pre-pass and the shadows all draw the posed mesh (stand-ins, ultra/stand-ins.js, are only for rigid things). */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);   /* holds any pose; computing it from the bones is slow */
const CLIP = { gun: 'Crew_Gun', off: 'Crew_Off', on: 'Crew_On', jack: 'Crew_Jack', hold: 'Crew_Hold' };

export async function loadCrew(url) {
  const { scene: model, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.castShadow = o.receiveShadow = true;
    const m = o.material;
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8;
    m.normalScale.set(1, -1);
  });
  return { model, clips: new Map(animations.map(c => [c.name, c])) };
}

/* people: CREW of pit-layout.js, in the axes of `root`. models: the pit lane's, for what the crew wear and hold */
export function buildCrew({ crew, models }, root, people) {
  const figures = people.map((p, k) => {
    const g = clone(crew.model), mixer = new THREE.AnimationMixer(g), clip = crew.clips.get(CLIP[p.role]) || crew.clips.get('Standing_Idle');
    g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(p.tx - p.x, p.tz - p.z);
    g.traverse(o => { if (o.isSkinnedMesh) o.boundingSphere = REACH.clone(); });
    root.add(g);
    mixer.clipAction(clip).play(); mixer.setTime(clip.duration * (k * 0.37 % 1));   /* nobody moves in step */
    return { ...p, g, mixer, head: g.getObjectByName('mixamorigHead') };
  });
  /* things that follow a figure: at(figure, matrix) gives their place in the figure's root or bone */
  const quarter = new THREE.Matrix4().makeRotationY(Math.PI / 2);   /* the head bone looks along its x axis */
  const grip = new THREE.Matrix4().makeTranslation(-0.1, 0.36, 0.45);
  const upright = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0.2, 0.52, 0.52);
  const kit = [['helmet', figures, f => f.head, quarter], ['wheel_gun', figures.filter(f => f.role === 'gun'), f => f.g, grip], ['wheel_blanket', figures.filter(f => f.role === 'on'), f => f.g, upright]]
    .map(([name, who, node, offset]) => { const c = copies(models.get(name), who.length); for (const m of c.meshes) m.frustumCulled = false; root.add(c.group); return { c, who, node, offset }; });
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  function update(dt) {
    root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert();
    for (const f of figures) { f.mixer.update(dt); f.g.updateMatrixWorld(true); }
    for (const { c, who, node, offset } of kit) who.forEach((f, k) => c.move(k, m.multiplyMatrices(inv, node(f).matrixWorld).multiply(offset)));
  }
  update(0);
  return { figures, update };
}

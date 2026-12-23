import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { copies } from './pit-lane.js';
import { sstep } from './util.js';

/* ---------- the pit crew from a GLB file ----------
   One mechanic with a Mixamo skeleton, cloned for every person: the copies share geometry and textures, each has its own
   skeleton and its own AnimationMixer. The clips face +z. Skinned meshes stay on layer 0, so in ultra the picture, the
   pre-pass and the shadows all draw the posed mesh (stand-ins, ultra/stand-ins.js, are only for rigid things).
   Every role has three clips: _Wait (loop), _Change (once, by the clock of the stop) and _After (loop). The bone `Prop` is where
   the wheel or the wheel gun in the hands is; _L and _R say on which side of the person the wheel comes off. */
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);   /* holds any pose; computing it from the bones is slow */
const LEAD = 1.5, CHANGE = 5;                                        /* _Change starts LEAD seconds before the car stands and is CHANGE long */
const side = p => (Math.sign(p.x * p.z) * (p.role === 'on' ? -1 : 1) > 0 ? 'L' : 'R');
const clipName = p => ({ gun: 'Crew_Gun', hold: 'Crew_Hold', jack: p.x > 0 ? 'Crew_JackF' : 'Crew_JackR' })[p.role] || `Crew_${p.role === 'off' ? 'Off' : 'On'}_${side(p)}`;

export async function loadCrew(url, onProgress) {
  const { scene: model, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, onProgress);
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.castShadow = o.receiveShadow = true;
    const m = o.material;
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8;
    if (m.normalMap) m.normalScale.set(1, -1);
  });
  return { model, clips: new Map(animations.map(c => [c.name, c])) };
}

/* people: CREW of pit-layout.js, in the axes of `root`. models: the pit lane's, for what the crew wear and hold.
   look(): spareWheel() of the car, see car.js. swap: [when the old wheel is in the hands, when the new one is on the car] */
export function buildCrew({ crew, models }, root, people, look, swap) {
  const figures = people.map((p, k) => {
    const g = clone(crew.model), mixer = new THREE.AnimationMixer(g);
    g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(p.tx - p.x, p.tz - p.z);
    g.traverse(o => { if (o.isSkinnedMesh) o.boundingSphere = REACH.clone(); });
    root.add(g);
    const [wait, change, after] = ['_Wait', '_Change', '_After'].map(part => mixer.clipAction(crew.clips.get(clipName(p) + part)).play());
    return { ...p, g, mixer, wait, change, after, phase: k * 0.37, head: g.getObjectByName('mixamorigHead'), prop: g.getObjectByName('Prop') };   /* phase: nobody waits in step */
  });
  /* things that follow a figure: offset gives their place in the bone, shown(t) whether they are there */
  const quarter = new THREE.Matrix4().makeRotationY(Math.PI / 2), none = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);   /* the head bone looks along its x axis */
  const role = r => figures.filter(f => f.role === r), looks = [look(), look()];
  const wheel = f => new THREE.Matrix4().makeScale(f.x > 0 ? 1 : 1.34, 1, 1);   /* car_wheel is a front one, the rear ones are wider */
  const kit = [
    { name: 'helmet', who: figures, bone: 'head', offset: () => quarter },
    { name: 'wheel_gun', who: role('gun'), bone: 'prop', offset: () => none },
    { name: 'car_wheel', who: role('off'), bone: 'prop', offset: wheel, look: looks[0], shown: t => t >= swap[0] },
    { name: 'car_wheel', who: role('on'), bone: 'prop', offset: wheel, look: looks[1], shown: t => t < swap[1] }
  ].map(({ name, who, bone, offset, look: l, shown = () => true }) => {
    const c = copies(models.get(name), who.length, l && l.material); for (const m of c.meshes) m.frustumCulled = false; root.add(c.group);
    return { c, shown, who: who.map(f => ({ node: f[bone], offset: offset(f) })) };
  });
  const inv = new THREE.Matrix4(), m = new THREE.Matrix4();
  let clock = 0, worn, fresh;
  /* t: seconds since the car stands, negative before; -Infinity while no car is near */
  function update(dt, t, compounds) {
    clock += dt;
    if (looks[0] && compounds[0] !== worn) looks[0].setCompound(worn = compounds[0]);
    if (looks[1] && compounds[1] !== fresh) looks[1].setCompound(fresh = compounds[1]);
    root.updateWorldMatrix(true, false); inv.copy(root.matrixWorld).invert();
    const at = t + LEAD, ready = sstep(0, 0.35, at), done = at >= CHANGE;
    for (const { g, mixer, wait, change, after, phase } of figures) {
      wait.weight = 1 - ready; change.weight = done ? 0 : ready; after.weight = done ? 1 : 0;
      wait.time = (clock + phase) % wait.getClip().duration;
      change.time = Math.min(Math.max(at, 0), change.getClip().duration);
      after.time = done ? (at - CHANGE) % after.getClip().duration : 0;
      mixer.update(0); g.updateMatrixWorld(true);
    }
    for (const { c, shown, who } of kit) { const on = shown(t); who.forEach(({ node, offset }, k) => c.move(k, on ? m.multiplyMatrices(inv, node.matrixWorld).multiply(offset) : hidden)); }
  }
  update(0, -Infinity, []);
  return { figures, update };
}

/* ---------- what the car and the ground reflect ----------
   A cube map of the surroundings, taken where the car is and filtered for every roughness. It shows a simple copy of the
   scene (same geometry, plain unlit materials, no cars). Taking and filtering it is about ninety small render passes, so it
   happens 30 times a second; the lamps' own highlights, which move fastest, are computed in every frame anyway. */
import * as THREE from 'three/webgpu';
import { cos, pmremTexture, texture, uniform, uv, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kit } from './kit.js';
import { onTop } from '../scene/util.js';

const SIZE = 256;

/* The same surroundings for a material, but never sharper than `least` (a roughness, 0 to 1). A floodlight is only a few coarse, very bright points of the map, and they jump with
   every new picture of it: on wet ground whole pools would flash. The lamps' highlights are worked out exactly anyway, and what is on the screen is reflected by post.js */
let map = null;
class Surroundings extends THREE.Node {
  static get type() { return 'Surroundings'; }
  constructor(least) { super('vec3'); this.least = least; }
  setup({ context }) { return pmremTexture(map, context.getUV(), context.getTextureLevel().max(this.least)); }
}
export const surroundings = least => new Surroundings(least);

export function createReflections(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene(), at = new THREE.Vector3(0, 1, 0);
  scene.background = new THREE.Color(0x05070d);
  let target = null, sky = null, wait = 0, every = 1 / 30;
  const take = () => { target = pmrem.fromScene(scene, 0, 0.3, 8000, { size: SIZE, position: at, renderTarget: target }); };
  take(); map = target.texture;
  return {
    texture: map,
    /* copies the surroundings from the real scene */
    build(world, M, models) {
      const plain = (node, side) => { const m = new THREE.MeshBasicNodeMaterial({ side: side || THREE.FrontSide, fog: true }); m.colorNode = node; return m; };
      const flat = (r, g, b, side) => plain(uniform(new THREE.Color(r, g, b)), side), both = THREE.DoubleSide;
      /* the masts stand every 56 m; a texture repeat of the ground ribbons is `len` metres long */
      const pools = len => cos(uv().y.mul(len * Math.PI * 2 / 56)).mul(0.3).add(1);
      const looks = new Map([
        [M.asphalt, plain(vec3(0.05, 0.05, 0.055).mul(pools(16)))], [M.runoff, plain(vec3(0.045, 0.047, 0.052).mul(pools(30)))],
        [M.kerb, plain(texture(M.kerb.userData.map).rgb.mul(0.3))], [M.pitlane, flat(0.07, 0.072, 0.08)],
        [M.wall, flat(0.09, 0.09, 0.1, both)], [M.led, M.led], [M.lamp, flat(130, 120, 104)],
        [M.stand, flat(0.05, 0.05, 0.06, both)], [M.roof, flat(0.02, 0.02, 0.025, both)], [M.grass, flat(0.012, 0.017, 0.012)],
        [M.garage, plain(texture(M.garage.emissiveMap).rgb.mul(1.1), both)], [M.city, plain(texture(M.city.emissiveMap).rgb.mul(1.25))]
      ]);
      const parts = new Map();   /* one mesh per material */
      scene.fog = world.fog; scene.fogNode = world.fogNode;
      world.updateMatrixWorld();
      world.traverse(o => {
        const look = o.isMesh && looks.get(o.material);
        if (!look) return;
        if (o.isInstancedMesh) { const copy = new THREE.InstancedMesh(o.geometry, look, o.count); copy.instanceMatrix = o.instanceMatrix; copy.frustumCulled = false; scene.add(copy); return; }
        const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        for (const name in g.attributes) if (name !== 'position' && name !== 'uv') g.deleteAttribute(name);
        if (!parts.has(look)) parts.set(look, []);
        parts.get(look).push(g);
      });
      /* what comes from Blender: its colours and what glows, without lamps. `models` are simple copies made for this. What is unlit already stays as it is */
      const still = (m, s) => (m.polygonOffset ? onTop(s) : s);   /* signs stay in front of their boards here too */
      const simple = new Map(), simpler = m => { if (m.isMeshBasicMaterial) return m; if (!simple.has(m)) simple.set(m, still(m, plain((m.map ? texture(m.map).rgb : uniform(m.color)).mul(0.22).add(m.emissiveMap ? texture(m.emissiveMap).rgb.mul(m.emissiveIntensity) : 0)))); return simple.get(m); };
      for (const group of models) {
        group.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.material = simpler(o.material); } });
        scene.add(group);
      }
      for (const [look, list] of parts) { const all = new THREE.Mesh(mergeGeometries(list), look); all.frustumCulled = false; scene.add(all); }
      sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), kit.sky()); sky.renderOrder = -1; scene.add(sky);
      take();   /* builds the shaders, or the first moving frame would stop for them */
    },
    update(dt, focus) {
      wait += dt;
      if (wait < every * 0.9) return;
      wait = 0;
      at.copy(focus).setY(0.9); sky.position.copy(at);
      take();
    },
    /* a weaker card takes the map less often */
    set rate(hz) { every = 1 / hz; }
  };
}

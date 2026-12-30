/* ---------- falling rain, for the ultra mode ----------
   Thin streaks in a box that goes along with the camera. The drops themselves stay in the world: one that leaves the box on one side comes back on the
   other. A streak is as long as the way the drop makes past the camera during the exposure, and shines with the floodlights near it, most of all when it is
   in front of one. It is a picture of its own, added after the antialiasing and the motion blur: the first would wipe out what is there for one frame only,
   the second would smear it with the road behind it. */
import * as THREE from 'three/webgpu';
import { Loop, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, float, fract, instanceIndex, max, mix, mod, pass, positionGeometry, positionView, screenUV, sin, smoothstep, uniform, varying, vec3, vec4 } from 'three/tsl';

const COUNT = 14000, BOX = [26, 13, 26], FALL = new THREE.Vector3(0.9, -8.5, 0.5), OPEN = 1 / 75, LONG = 0.55, THIN = 0.0022, GAIN = 0.6;   /* metres; m/s; s the picture is exposed; m, the longest streak and half a drop */

/* solid: the depth of the pre-pass; far(depth): the distance it stands for; lamps, aims, count: as for the haze in post.js */
export function createRain(camera, { solid, far, lamps, aims, count }) {
  const scene = new THREE.Scene(), box = vec3(...BOX), drift = uniform(new THREE.Vector3()), speed = uniform(new THREE.Vector3(0, -1, 0)), much = uniform(0), pixel = uniform(0.001);
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = COUNT;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const n = float(instanceIndex), chance = k => fract(sin(n.mul(12.9898 * k).add(78.233 * k)).mul(43758.5453)), seed = vec3(chance(1), chance(1.37), chance(1.91));
  const from = mod(seed.mul(box).add(drift).sub(cameraPosition), box).sub(box.mul(vec3(0.5, 0.42, 0.5))), place = cameraPosition.add(from);
  const at = cameraViewMatrix.mul(vec4(place, 1)).xyz, along = cameraViewMatrix.mul(vec4(speed, 0)).xyz.mul(chance(2.3).mul(0.5).add(0.75)), p = at.add(along.mul(positionGeometry.y));
  const wide = max(p.z.negate().mul(pixel), THIN), side = along.cross(p).normalize();

  /* light: every lamp near it, brightest where it shines through the drop towards the camera */
  const light = float(0.05).toVar(), ahead = from.normalize();
  Loop(count, ({ i }) => {
    const lamp = lamps.element(i), q = lamp.xyz.sub(place), d2 = dot(q, q).max(4), way = q.div(d2.sqrt()), through = dot(ahead, way).max(0);
    light.addAssign(lamp.w.div(d2).mul(smoothstep(0.3, 0.8, dot(way.negate(), aims.element(i).xyz))).mul(through.pow(6).mul(3).add(0.35)));
  });
  const near = from.length(), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  m.vertexNode = cameraProjectionMatrix.mul(vec4(p.add(side.mul(positionGeometry.x).mul(wide)), 1));
  const shine = varying(light.mul(float(THIN).div(wide).pow(0.55)).mul(smoothstep(1, 4, near)).mul(smoothstep(13, 8, near))), v = varying(positionGeometry.xy), deep = varying(p.z.negate());
  const clear = smoothstep(0, 0.6, far(solid.sample(screenUV).r).sub(deep));
  m.colorNode = vec3(0.86, 0.93, 1).mul(shine).mul(v.x.mul(v.x).oneMinus()).mul(smoothstep(0, 0.5, v.y).mul(smoothstep(1, 0.5, v.y))).mul(clear).mul(much);
  const object = new THREE.Mesh(g, m); object.frustumCulled = false; scene.add(object);

  const picture = pass(scene, camera), eye = new THREE.Vector3(), past = new THREE.Vector3(), went = new THREE.Vector3(); let known = false;
  return {
    pass: picture, object,
    update(dt, rain, high) {
      object.visible = rain * high > 0.01 || !window.F1.ready3d; much.value = rain * high * GAIN;
      eye.setFromMatrixPosition(camera.matrixWorld); went.subVectors(eye, past); past.copy(eye);
      drift.value.addScaledVector(FALL, dt); for (const [k, a] of ['x', 'y', 'z'].entries()) drift.value[a] %= BOX[k];
      if (dt > 0 && known && went.length() / dt < 130) speed.value.copy(FALL).addScaledVector(went, -1 / dt).multiplyScalar(OPEN).clampLength(0, LONG);   /* not over a cut */
      known = true;
      pixel.value = 1.1 * Math.tan(camera.fov * Math.PI / 360) / innerHeight / Math.min(2, devicePixelRatio);
    }
  };
}

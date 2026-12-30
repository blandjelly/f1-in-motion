/* ---------- falling rain, for the classic mode ----------
   The same as ultra/rain.js: thin streaks in a box that goes along with the camera, as long as the way a drop makes past it during the exposure, lit by the
   floodlights near them. Drawn over the finished picture after the motion blur, which would smear them with the road; the depth of the scene hides those behind something. */
import * as THREE from 'three';
import { LAMPS, WET_LIGHT, wetLight } from './wet.js';

const COUNT = 9000, BOX = [26, 13, 26], FALL = new THREE.Vector3(0.9, -8.5, 0.5), OPEN = 1 / 75, LONG = 0.55, THIN = 0.0024, GAIN = 0.2;   /* metres; m/s; s the picture is exposed; m, the longest streak and half a drop */
const f = x => x.toFixed(4), v3 = a => `vec3(${a.map(f).join(', ')})`;

export function createRain(camera) {
  const scene = new THREE.Scene(), u = { uDrift: { value: new THREE.Vector3() }, uSpeed: { value: new THREE.Vector3(0, -1, 0) }, uMuch: { value: 0 }, uPixel: { value: 0.001 }, tDepth: { value: null }, uUnproject: { value: new THREE.Vector2() }, ...wetLight };
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = COUNT;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(COUNT * 4).map(() => Math.random()); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 seed; uniform vec3 uDrift, uSpeed; uniform float uPixel; varying float vShine, vDeep; varying vec2 vAt; ${WET_LIGHT}
      void main(){ const vec3 box = ${v3(BOX)}; vec3 from = mod(seed.xyz * box + uDrift - cameraPosition, box) - box * vec3(0.5, 0.42, 0.5), place = cameraPosition + from;
        vec3 along = mat3(viewMatrix) * uSpeed * (0.75 + 0.5 * seed.w), p = (viewMatrix * vec4(place, 1.0)).xyz + along * position.y; float wide = max(-p.z * uPixel, ${f(THIN)}), near = length(from);
        p += normalize(cross(along, p)) * position.x * wide; vAt = position.xy; vDeep = -p.z; gl_Position = projectionMatrix * vec4(p, 1.0);
        float light = 0.05; vec3 way; if (near < 13.0) for (int k = 0; k < ${LAMPS}; k++) { float e = lampAt(k, place, way); light += e * (0.35 + 3.0 * pow(max(dot(from / near, way), 0.0), 6.0)); }
        vShine = light * pow(${f(THIN)} / wide, 0.55) * smoothstep(1.0, 4.0, near) * smoothstep(13.0, 8.0, near); if (vShine <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tDepth; uniform vec2 uUnproject; uniform float uMuch; varying float vShine, vDeep; varying vec2 vAt;
      void main(){ float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0, solid = uUnproject.y / (z + uUnproject.x);
        gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * (vShine * uMuch * (1.0 - vAt.x * vAt.x) * smoothstep(0.0, 0.5, vAt.y) * smoothstep(1.0, 0.5, vAt.y) * smoothstep(0.0, 0.6, solid - vDeep)), 1.0); }`
  });
  const object = new THREE.Mesh(g, material); object.frustumCulled = false; scene.add(object);
  const eye = new THREE.Vector3(), past = new THREE.Vector3(), went = new THREE.Vector3(); let known = false;
  return {
    scene, object,
    /* called while it rains, and once while the page loads, which builds the shader. much: 0 to 1; over: the picture it falls in, depth: of the scene in it */
    render(renderer, dt, much, over, depth) {
      eye.setFromMatrixPosition(camera.matrixWorld); went.subVectors(eye, past); past.copy(eye);
      u.uDrift.value.addScaledVector(FALL, dt); for (const [k, a] of ['x', 'y', 'z'].entries()) u.uDrift.value[a] %= BOX[k];
      if (dt > 0 && known && went.length() / dt < 130) u.uSpeed.value.copy(FALL).addScaledVector(went, -1 / dt).multiplyScalar(OPEN).clampLength(0, LONG);   /* not over a cut */
      known = true;
      u.uMuch.value = much * GAIN; u.uPixel.value = 1.1 * Math.tan(camera.fov * Math.PI / 360) / innerHeight / Math.min(2, devicePixelRatio);
      const e = camera.projectionMatrix.elements; u.uUnproject.value.set(e[10], e[14]); u.tDepth.value = depth;
      const clear = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(over); renderer.render(scene, camera); renderer.autoClear = clear;
    }
  };
}

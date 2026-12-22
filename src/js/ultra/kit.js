/* ---------- the parts of the scene with shaders of their own, for the ultra mode (WebGPU, TSL) ----------
   The same interface and look as js/scene/kit.js, where it is described. */
import * as THREE from 'three/webgpu';
import { attribute, exp, float, fract, instancedBufferAttribute, max, mix, mod, normalView, positionLocal, positionViewDirection, smoothstep, uniform, vec3 } from 'three/tsl';

const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

export const kit = {
  sky() {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), h = positionLocal.normalize().y;
    const low = mix(vec3(0.20, 0.12, 0.10), vec3(0.035, 0.05, 0.11), smoothstep(-0.02, 0.12, h));
    m.colorNode = mix(low, vec3(0.006, 0.01, 0.028), smoothstep(0.12, 0.65, h));
    return m;
  },
  flow() {
    const uT = uniform(0), uA = uniform(0), u = attribute('u', 'float'), d = fract(u.mul(5).sub(uT)), tail = d.oneMinus();
    const material = new THREE.LineBasicNodeMaterial({ ...glowing, fog: false });
    material.colorNode = vec3(0.88, 1.36, 2.56);
    material.opacityNode = smoothstep(0, 0.08, d).mul(tail).mul(tail).mul(smoothstep(0, 0.08, u)).mul(smoothstep(0.85, 1, u).oneMinus()).mul(uA);
    return { material, set(t, a) { uT.value = t; uA.value = a; } };
  },
  trail(L) {
    const uS = uniform(0), uA = uniform(0), d = max(mod(uS.sub(attribute('sv', 'float')).add(L), L), 0);
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, fog: false });
    material.colorNode = mix(vec3(3.0, 0.25, 0.12), vec3(4.0, 3.4, 3.0), exp(d.div(-50)));
    material.opacityNode = exp(d.div(-900)).mul(uA);
    return { material, set(s, a) { uS.value = s; uA.value = a; } };
  },
  xray() {
    const uA = uniform(0), f = float(1).sub(normalView.dot(positionViewDirection).abs());
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, fog: false });
    material.colorNode = vec3(0.35, 0.62, 1.15);
    material.opacityNode = f.mul(f).mul(f).mul(0.5).add(0.02).mul(uA);
    return { material, set(a) { uA.value = a; } };
  },
  /* WebGPU draws real points one pixel wide, so these are instanced sprites */
  points({ positions, colors, size, color = 0xffffff, opacity = 1, additive = false }) {
    const material = new THREE.PointsNodeMaterial({ size, color, opacity, transparent: false, ...(additive ? glowing : {}) });
    const at = [positions, colors].filter(Boolean).map(a => new THREE.InstancedBufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
    material.positionNode = instancedBufferAttribute(at[0]);
    if (colors) material.colorNode = instancedBufferAttribute(at[1]);
    const object = new THREE.Sprite(material); object.count = positions.length / 3; object.frustumCulled = false;
    return { object, material, touch() { for (const a of at) a.needsUpdate = true; } };
  }
};

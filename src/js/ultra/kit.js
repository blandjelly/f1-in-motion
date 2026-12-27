/* ---------- the parts of the scene with shaders of their own, for the ultra mode (WebGPU, TSL) ----------
   The same interface and look as js/scene/kit.js, where it is described. */
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, exp, float, fog, fract, instancedBufferAttribute, max, mix, mod, modelViewMatrix, normalView, positionGeometry, positionLocal, positionView, positionViewDirection, select, smoothstep, texture, uniform, uv, varying, vec3, vec4 } from 'three/tsl';
import { AIR, SKY } from '../scene/sky.js';
import { paint, surfaces } from './surfaces.js';

const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
/* the colour of the sky in a direction (world axes, length 1), also that of the haze in front of it; see scene/sky.js. LEVEL: against the classic mode */
const LEVEL = 0.45, heaven = d => { const h = d.y.max(0); return mix(mix(vec3(...SKY.low).mul(d.x.mul(-SKY.west).add(1)), vec3(...SKY.mid), smoothstep(-0.02, 0.13, h)), vec3(...SKY.top), smoothstep(0.12, 0.65, h)).mul(LEVEL); };

export const kit = {
  speedLines: 0,   /* motion blur does this job */
  surfaces,
  paint,
  sky(clouds) {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), d = positionLocal.normalize();
    let c = heaven(d);
    if (clouds) { const at = d.xz.div(d.y.max(0).add(0.12)); c = c.add(vec3(...SKY.cloud).mul(texture(clouds, at.mul(0.16)).r).mul(texture(clouds, at.yx.mul(0.043)).r).mul(smoothstep(0.02, 0.2, d.y)).mul(smoothstep(0.25, 1, d.y).oneMinus()).mul(LEVEL)); }
    m.colorNode = c;
    return m;
  },
  air(scene) {
    const way = cameraWorldMatrix.mul(vec4(positionView, 0)).xyz, long = way.length(), up = way.y.div(AIR.layer), safe = select(up.abs().lessThan(0.001), 0.001, up), density = uniform(0).onRenderUpdate(() => scene.fog.density);
    const thick = density.mul(long.sub(AIR.from).max(0)).mul(cameraPosition.y.max(0).div(-AIR.layer).exp()).mul(safe.negate().exp().oneMinus().div(safe));
    scene.fogNode = fog(heaven(way.div(long)), thick.negate().exp().oneMinus());
  },
  glows(points) {
    const uA = uniform(0), material = new THREE.PointsNodeMaterial({ size: 11, sizeAttenuation: false, fog: false, ...glowing }), n = points.length;
    material.positionNode = instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(points.flatMap(p => p.toArray())), 3));
    const r = uv().sub(0.5).length().mul(2).min(1), edge = r.mul(r).oneMinus(), wide = r.oneMinus();
    material.colorNode = vec3(2.6, 2.35, 1.9); material.opacityNode = edge.pow(5).mul(0.75).add(wide.mul(wide).mul(0.25)).mul(uA);
    const object = new THREE.Sprite(material); object.count = n; object.frustumCulled = false;
    return { object, set(a) { uA.value = a; object.visible = a > 0.01 || !window.F1.ready3d; } };
  },
  flow() {
    const uT = uniform(0), uA = uniform(0), u = attribute('u', 'float'), d = fract(u.mul(5).sub(uT)), tail = d.oneMinus();
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, side: THREE.DoubleSide, fog: false }), edge = attribute('side', 'float');
    const p = modelViewMatrix.mul(vec4(positionGeometry, 1)).xyz, wide = p.z.negate().mul(0.001).max(0.006);
    material.vertexNode = cameraProjectionMatrix.mul(vec4(p.add(modelViewMatrix.mul(vec4(attribute('along', 'vec3'), 0)).xyz.cross(p).normalize().mul(edge).mul(wide)), 1));
    material.colorNode = vec3(0.7, 1.1, 2.1);
    material.opacityNode = smoothstep(0, 0.08, d).mul(tail).mul(tail).mul(smoothstep(0, 0.08, u)).mul(smoothstep(0.85, 1, u).oneMinus()).mul(edge.mul(edge).oneMinus()).mul(mix(0.4, 1, varying(float(0.006).div(wide)))).mul(uA);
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
  /* WebGPU draws real points one pixel wide. Glowing ones (sparks) are instanced sprites here; the others (people in the
     stand) are small solid bodies, which take light and have the exact motion the temporal effects need */
  points({ positions, colors, size, color = 0xffffff, opacity = 1, additive = false }) {
    const n = positions.length / 3;
    if (!additive) {
      const material = colors ? new THREE.MeshStandardMaterial({ roughness: 0.9 }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(4) }), r = colors ? 0.36 : 0.09;   /* a camera flash is small and bright */
      const object = new THREE.InstancedMesh(new THREE.CapsuleGeometry(size * r, size * r * 2, 2, 6), material, n), m = new THREE.Matrix4(), c = new THREE.Color(), grey = new THREE.Color();
      object.frustumCulled = false;
      const touch = () => { for (let i = 0; i < n; i++) object.setMatrixAt(i, m.makeTranslation(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])); object.instanceMatrix.needsUpdate = true; };
      touch();
      if (colors) for (let i = 0; i < n; i++) { c.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]); object.setColorAt(i, c.lerp(grey.setScalar(c.g), 0.35).multiplyScalar(0.7)); }   /* the colours are made for unlit points */
      return { object, material, touch };
    }
    const material = new THREE.PointsNodeMaterial({ size, color, opacity, fog: false, ...glowing });
    const at = [positions, colors].filter(Boolean).map(a => new THREE.InstancedBufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
    material.positionNode = instancedBufferAttribute(at[0]);
    if (colors) material.colorNode = instancedBufferAttribute(at[1]);
    const object = new THREE.Sprite(material); object.count = n; object.frustumCulled = false;
    return { object, material, touch() { for (const a of at) a.needsUpdate = true; } };
  }
};

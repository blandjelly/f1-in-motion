/* ---------- the parts of the scene with shaders of their own, for the ultra mode (WebGPU, TSL) ----------
   The same interface and look as js/scene/kit.js, where it is described. */
import * as THREE from 'three/webgpu';
import { attribute, cameraFar, cameraNear, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, exp, float, fog, fract, instancedBufferAttribute, max, mix, mod, modelViewMatrix, normalView, perspectiveDepthToViewZ, positionGeometry, positionLocal, positionView, positionViewDirection, screenUV, select, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { AIR, SKY } from '../scene/sky.js';
import { makeRnd } from '../scene/util.js';
import { paint, surfaces } from './surfaces.js';

const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
/* the colour of the sky in a direction (world axes, length 1), also that of the haze in front of it; see scene/sky.js. LEVEL: against the classic mode */
const LEVEL = 0.45, heaven = d => { const h = d.y.max(0); return mix(mix(vec3(...SKY.low).mul(d.x.mul(-SKY.west).add(1)), vec3(...SKY.mid), smoothstep(-0.02, 0.13, h)), vec3(...SKY.top), smoothstep(0.12, 0.65, h)).mul(LEVEL); };

export const kit = {
  motionBlur: true,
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
  /* puffs of smoke: pictures of a small cloud that face the camera. They fade out where they meet something solid, which the depth of the pre-pass tells
     (post.js puts it into `solid`), and take their light from `lamps`: its colour and strength, and `from`, the way it comes from (night.js) */
  sprays: 1900,
  spray: n => kit.smoke(n, true),
  smoke(n, spray = false) {
    const size = 128, c = document.createElement('canvas'), g = c.getContext('2d'), img = g.createImageData(size, size), rnd = makeRnd(77); c.width = c.height = size;
    const grid = [4, 8, 16, 32].map(m => ({ m, v: Float32Array.from({ length: m * m }, rnd) })), smooth = t => t * t * (3 - 2 * t);
    const noise = (x, y) => grid.reduce((sum, { m, v }, k) => { const u = x * m, w = y * m, i = Math.floor(u), j = Math.floor(w), f = smooth(u - i), h = smooth(w - j), at = (a, b) => v[(b % m) * m + a % m]; return sum + 0.5 ** (k + 1) * ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h); }, 0);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) img.data.set([255 * noise(x / size, y / size), 0, 0, 255], (y * size + x) * 4);
    g.putImageData(img, 0, 0);
    const cloud = new THREE.CanvasTexture(c); cloud.wrapS = cloud.wrapT = THREE.RepeatWrapping;
    const place = new Float32Array(n * 4), look = new Float32Array(n * 4), tone = new Float32Array(n * 4), at = [place, look, tone].map(a => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)), [P, K, C] = at.map(a => instancedBufferAttribute(a));
    const lamps = uniform(new THREE.Vector3(1, 1, 1)), from = uniform(new THREE.Vector3(0, 1, 0)), solid = texture(new THREE.DepthTexture(1, 1), screenUV);
    const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false }), look_ = varying(K), q = uv().sub(0.5).mul(2), r = q.length();
    material.positionNode = P.xyz; material.scaleNode = P.w; material.rotationNode = K.x;
    const n1 = texture(cloud, uv().mul(0.55).add(look_.z.mul(7))).r, n2 = texture(cloud, uv().mul(1.3).sub(look_.z.mul(3))).r, wisps = smoothstep(0.32, 0.72, n1.mul(0.65).add(n2.mul(0.35)).add(r.oneMinus().mul(0.35)).sub(0.08));
    const near = perspectiveDepthToViewZ(solid.r, cameraNear, cameraFar).sub(positionView.z).negate(), meets = smoothstep(0, spray ? 0.8 : 0.45, near).mul(spray ? smoothstep(1, 7, positionView.z.negate()) : smoothstep(0.3, 1.2, positionView.z.negate()));   /* spray right in front of the camera would hide the car */
    material.opacityNode = smoothstep(1, 0.1, r).mul(spray ? wisps.mul(0.8).add(0.2) : wisps).mul(look_.y).mul(meets);
    /* a ball of smoke: brighter on the side of the lamps */
    const s = K.x.sin(), k = K.x.cos(), up = varying(vec2(s, k)), out = vec3(q.x.mul(up.y).sub(q.y.mul(up.x)), q.x.mul(up.x).add(q.y.mul(up.y)), r.mul(r).oneMinus().max(0).sqrt()), lit = out.dot(cameraViewMatrix.mul(vec4(from, 0)).xyz).mul(spray ? 0.2 : 0.4).add(spray ? 0.8 : 0.6);
    material.colorNode = varying(C).rgb.mul(lamps).mul(lit.mul(spray ? n1.mul(1.3).add(n2.mul(0.7)) : n2.mul(0.5).add(0.75)));
    const object = new THREE.Sprite(material); object.count = n; object.frustumCulled = false;
    return { object, place, look, tone, lamps, from, solid, touch() { for (const a of at) a.needsUpdate = true; } };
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

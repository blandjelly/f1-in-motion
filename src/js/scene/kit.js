/* ---------- the parts of the scene with shaders of their own, for the classic mode (WebGL, GLSL) ----------
   js/ultra/kit.js has the same functions for WebGPU; the scene modules only use this interface:
     sky(clouds)    material of the sky dome; clouds: see cloudPicture() in sky.js, may be missing
     air(scene)     haze in all materials with fog, see sky.js; call it before the first of them is drawn
     glows(points)  { object, set(alpha) }           soft lights of a few pixels, the same size from any distance
     flow()         { material, set(time, alpha) }   airflow: ribbons that face the camera. Attributes: u, the place along
                                                     the ribbon, 0..1; along, its direction; side, -1 or 1 for its two edges
     trail(L)       { material, set(s, alpha) }      light trail behind the car at distance s on a lap of L metres;
                                                     attribute sv: distance along the lap
     xray()         { material, set(alpha) }         glowing outlines of the bodywork
     smoke(n)       only in ultra: n soft puffs lit by the lamps, { object, place, look, tone, touch() }, see smoke.js
     spray(n)       the same for the water behind the car, see spray.js; sprays: how many. In classic without `tone`: the shader works out their light
     ghostDepth()   material that is seen only by the depth buffer; missing in ultra, which has stand-ins for that
     points({ positions, colors?, size, color?, opacity?, additive? })
                    { object, material, touch() }    square points of `size` metres; call touch() after changing the arrays
     motionBlur     whether the output blurs motion: sparks are drawn longer without it. The output of the classic mode changes it
     surfaces(M, T) adds the materials of the ground to those of materials.js, and replaces any the mode wants to
     paint(map, T)  material of markings on the ground: a picture with alpha on ribbons just above it, worn like the asphalt.
                    T.wear, T.smear, T.grain and T.grime are the pictures of wear.js; ribbons carry the attribute `wear`.
                    T.pace.value: 0 for a slow camera, 1 for a fast one. What it would only see for a frame fades out;
                    T.flow.value: the same for water; T.wet.value: 0 dry, 1 wet; T.water: see water.js */
import * as THREE from 'three';
import { AIR, SKY } from './sky.js';
import { makeRnd } from './util.js';
import { SHADED } from './wear.js';
import { LAMPS, LAMP_COLOUR, WET_GROUND, WET_LIGHT, wetGround, wetLight } from './wet.js';

const PROJECT = 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);';
const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
/* the colour of the sky in a direction (world axes, length 1), also that of the haze in front of it; see sky.js */
const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(', ')})`;
const HEAVEN = `vec3 heaven(vec3 d){ float h = max(d.y, 0.0); vec3 c = mix(${v3(SKY.low)} * (1.0 - ${SKY.west.toFixed(2)} * d.x), ${v3(SKY.mid)}, smoothstep(-0.02, 0.13, h)); return mix(c, ${v3(SKY.top)}, smoothstep(0.12, 0.65, h)); }`;

/* the ground: grain, stains and cracks everywhere, and where `worn`, the marks of the tyres and dust.
   line: the white line along the edge, and the seams between the lanes of asphalt; painted: the colour comes from the map, dirty and chipped,
   and the ground shows through where it is chipped off; fade: chipped off means see-through.
   streak is dirt drawn out along the track. All other dirt is as long as it is wide: at speed it would jump about 1.4 m in every frame, so uPace
   takes it away and leaves the streaks, as a camera would */
function ground(T, { base = [0, 0, 0], rough, smooth, worn, line, painted, fade }, more = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, ...more }), key = JSON.stringify([base, rough, smooth, worn, line, painted, fade]), f = x => x.toFixed(4);
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWear: { value: T.wear }, uSmear: { value: T.smear }, uGrain: { value: T.grain }, uGrime: { value: T.grime }, uPace: T.pace, ...wetGround(T) });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 wear; varying vec3 vWear; varying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear; vGround = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uWear, uSmear, uGrain, uGrime; uniform float uPace; varying vec3 vWear; varying vec2 vGround; float groundRough, groundBump;
        ${WET_GROUND}
        float stripe(float off, float half_) { float px = fwidth(off); return clamp((half_ - abs(off)) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / px); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 grain = texture2D(uGrain, vGround / 2.6, uPace * 2.0).rgb, grime = mix(texture2D(uGrime, vGround / 9.0).rgb, vec3(0.5, 0.0, 0.5), uPace);
        float broad = texture2D(uGrime, vGround.yx / 53.0, 3.0).r, streak = texture2D(uGrime, vec2(vWear.z / 4.5, vWear.y * 10.0)).r;
        vec4 w = ${worn ? 'texture2D(uWear, vWear.xy)' : 'vec4(0.0, 0.3, 0.5, 0.0)'};${worn ? '\n        w.r = mix(w.r, texture2D(uSmear, vWear.xy).r, uPace);' : ''}
        float shaded = mix(min(1.0, w.b / ${f(SHADED)}), 1.0, 0.8 * uPace); w.b = max(w.b, ${f(SHADED)});
        float speck = grain.b - 0.5, dirt = clamp(0.95 - 0.5 * streak - 0.45 * grime.r, 0.0, 1.0);
        float chip = 1.0 - (0.03 + 0.1 * broad * broad + 0.22 * w.r); chip = smoothstep(chip - 0.05, chip + 0.05, grime.b + speck * 0.6);
        vec3 road = vec3(${base.map(f)}) * (0.72 + 0.56 * w.b) * (1.0 + speck * 1.7) * (0.86 + 0.28 * streak) * (0.91 + 0.18 * broad) * (0.92 + 0.16 * grime.r) * (1.0 + 0.42 * w.g);
        float dust = w.g * smoothstep(0.45, 0.95, 0.5 * streak + 0.5 * grime.r), oil = smoothstep(0.93, 0.99, grime.r) * smoothstep(0.6, 0.85, broad), crack = grime.g * (1.0 - 0.8 * w.r) * smoothstep(0.45, 0.8, broad);
        road = mix(road, vec3(0.062, 0.058, 0.052) * (1.0 + speck), dust * 0.25) * (1.0 - 0.35 * oil) * (1.0 - 0.6 * crack);
        ${line ? 'road *= 1.0 - (1.0 - 0.75 * uPace) * (0.32 * stripe(vWear.z - 0.03, 0.03) + 0.2 * (stripe(vWear.z - 3.6, 0.025) + stripe(vWear.z + 3.4, 0.025)));' : ''}
        groundRough = ${f(rough)} + (streak - 0.5) * 0.14 + (grime.r - 0.5) * 0.1 + w.g * 0.06 - 0.12 * smoothstep(0.52, 0.72, grain.b);
        groundRough = mix(mix(groundRough, 0.66, oil * 0.8), 0.6, crack * 0.7); groundBump = 1.2;
        float painted_ = 0.0; vec3 coat = vec3(0.0);
        ${painted ? 'painted_ = 1.0; coat = diffuseColor.rgb;' : ''}
        ${line ? 'painted_ = stripe(abs(vWear.z) - 6.85, 0.1) * w.a; coat = vec3(0.56, 0.56, 0.53);' : ''}
        coat = mix(coat * (1.0 - 0.42 * dirt) * (1.0 + speck * 0.35), vec3(0.05, 0.047, 0.042), 0.22 * dirt) * (1.0 - 0.45 * crack);
        ${fade ? 'diffuseColor.rgb = coat; diffuseColor.a *= 1.0 - 0.9 * chip;' : `painted_ *= 1.0 - 0.9 * chip; diffuseColor.rgb = mix(${painted ? 'vec3(0.075, 0.072, 0.068) * (1.0 + speck * 1.5)' : 'road'}, coat, painted_);`}
        groundRough = mix(groundRough, 0.5 + 0.4 * dirt + speck * 0.3, ${fade ? '1.0' : 'painted_'}); groundBump = mix(groundBump, 0.7, ${fade ? '1.0' : 'painted_'});
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.005) * (1.0 + speck * 1.2), ${painted ? 'w.r * 0.72' : 'min(1.0, w.r * 1.15) * 0.9'});
        groundRough = clamp(mix(groundRough, ${f(smooth)} + (streak - 0.5) * 0.08, w.r) + 0.08 * smoothstep(0.01, 0.2, length(fwidth(vGround))), 0.3, 1.0);
        /* water darkens the road and fills its grain; what it mirrors is added at the end */
        pool_ = film_ = 0.0; if (uWet > 0.0) { pool_ = wetPool(vGround, vWear, w.r)${fade ? ' * 0.7' : ''}; film_ = uWet * mix(0.75, 1.0, pool_); diffuseColor.rgb *= mix(1.0, mix(0.4, 0.28, pool_), uWet); groundBump *= 1.0 - film_ * mix(0.6, 1.0, max(pool_, uFlow)); }`)
      .replace('#include <opaque_fragment>', 'if (uWet > 0.0) outgoingLight += wetShine(vGround, vWear, grain.rg - 0.5);\noutgoingLight *= shaded;\n#include <opaque_fragment>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(grain.r - 0.5, 0.0, 0.5 - grain.g, 0.0)).xyz * groundBump * (1.0 - 0.5 * w.r));');
  };
  return m;
}

export const kit = {
  motionBlur: false,
  surfaces(M, T) {
    M.asphalt = ground(T, { base: [0.035, 0.036, 0.0385], rough: 0.94, smooth: 0.7, worn: true, line: true });
    M.runoff = ground(T, { base: [0.027, 0.0275, 0.03], rough: 0.95, smooth: 0.75, worn: true });
    M.kerb = ground(T, { rough: 0.7, smooth: 0.6, worn: true, painted: true }, { map: T.kerbT });
    M.pitlane = ground(T, { base: [0.036, 0.04, 0.05], rough: 0.88, smooth: 0.7 });
    M.apron = ground(T, { base: [0.1, 0.105, 0.115], rough: 0.92, smooth: 0.7 });   /* concrete beside the pit lane */
    /* light in the air under a floodlight: strongest at the lamp and in the middle of the cone, gone at its rim and close to the camera */
    M.beam = new THREE.ShaderMaterial({
      ...glowing,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vUp; void main(){ mat4 m = modelViewMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.0); vN = mat3(m) * normal; vV = -p.xyz; vUp = uv.y; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; varying float vUp; void main(){ float d = length(vV), f = abs(dot(normalize(vN), vV / d)); gl_FragColor = vec4(vec3(1.0, 0.93, 0.82), 0.1 * f * f * vUp * vUp * vUp * smoothstep(6.0, 40.0, d) * exp(-d / 500.0)); }'
    });
    return M;
  },
  paint: (map, T) => ground(T, { rough: 0.7, smooth: 0.6, worn: true, painted: true, fade: true }, { map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }),
  sky: clouds => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { tClouds: { value: clouds } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; ${PROJECT} }`,
    fragmentShader: `varying vec3 vP; uniform sampler2D tClouds; ${HEAVEN} void main(){ vec3 d = normalize(vP), c = heaven(d); ${clouds ? `vec2 at = d.xz / (max(d.y, 0.0) + 0.12); c += ${v3(SKY.cloud)} * texture2D(tClouds, at * 0.16).r * texture2D(tClouds, at.yx * 0.043).r * smoothstep(0.02, 0.2, d.y) * smoothstep(1.0, 0.25, d.y);` : ''} gl_FragColor = vec4(c, 1.0); }`
  }),
  /* the pieces every built-in material takes its fog from */
  air() {
    const C = THREE.ShaderChunk;
    C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAir;\n#endif';
    C.fog_vertex = '#ifdef USE_FOG\n vAir = mvPosition.xyz;\n#endif';
    C.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying vec3 vAir; ${HEAVEN}\n#endif`;
    C.fog_fragment = `#ifdef USE_FOG
      vec3 airWay = vAir * mat3(viewMatrix); float airLong = length(airWay), airUp = airWay.y / ${AIR.layer.toFixed(1)}; airUp = abs(airUp) < 0.001 ? 0.001 : airUp;
      float airThick = fogDensity * max(airLong - ${AIR.from.toFixed(1)}, 0.0) * exp(-max(cameraPosition.y, 0.0) / ${AIR.layer.toFixed(1)}) * (1.0 - exp(-airUp)) / airUp;
      gl_FragColor.rgb = mix(gl_FragColor.rgb, heaven(airWay / airLong), 1.0 - exp(-airThick));\n#endif`;
  },
  glows(points) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 32;
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); for (let k = 0; k <= 8; k++) r.addColorStop(k / 8, `rgba(255,255,255,${(1 - (k / 8) ** 2) ** 5 * 0.75 + (1 - k / 8) ** 2 * 0.25})`); g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    const material = new THREE.PointsMaterial({ size: 11, sizeAttenuation: false, map: new THREE.CanvasTexture(c), color: new THREE.Color(1.5, 1.36, 1.12), fog: false, ...glowing });
    const object = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points), material); object.frustumCulled = false;
    return { object, set(a) { material.opacity = a; object.visible = a > 0.01 || !window.F1.ready3d; } };
  },
  flow() {
    const material = new THREE.ShaderMaterial({
      ...glowing, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      /* never thinner than about two pixels: from further away it gets fainter instead */
      vertexShader: 'attribute float u; attribute vec3 along; attribute float side; varying float vU; varying float vS; varying float vK; void main(){ vU = u; vS = side; vec3 p = (modelViewMatrix * vec4(position, 1.0)).xyz; float w = max(0.006, -p.z * 0.001); vK = 0.006 / w; p += normalize(cross(mat3(modelViewMatrix) * along, p)) * side * w; gl_Position = projectionMatrix * vec4(p, 1.0); }',
      fragmentShader: 'uniform float uT; uniform float uA; varying float vU; varying float vS; varying float vK; void main(){ float d = fract(vU * 5.0 - uT); float a = smoothstep(0.0, 0.08, d) * (1.0 - d) * (1.0 - d); a *= smoothstep(0.0, 0.08, vU) * smoothstep(1.0, 0.85, vU) * (1.0 - vS * vS) * mix(0.4, 1.0, vK); gl_FragColor = vec4(vec3(0.55, 0.85, 1.6) * 1.6, a * uA); }'
    });
    return { material, set(t, a) { material.uniforms.uT.value = t; material.uniforms.uA.value = a; } };
  },
  trail(L) {
    /* max(vD, 0): with multisampling vD can be extrapolated below zero at triangle edges, and exp() would blow up */
    const material = new THREE.ShaderMaterial({
      ...glowing, uniforms: { uS: { value: 0 }, uL: { value: L }, uA: { value: 0 } },
      vertexShader: `attribute float sv; uniform float uS; uniform float uL; varying float vD; void main(){ vD = mod(uS - sv + uL, uL); ${PROJECT} }`,
      fragmentShader: 'uniform float uA; varying float vD; void main(){ float d = max(vD, 0.0); float a = exp(-d / 900.0) * uA; vec3 c = mix(vec3(3.0, 0.25, 0.12), vec3(4.0, 3.4, 3.0), exp(-d / 50.0)); gl_FragColor = vec4(c, a); }'
    });
    return { material, set(s, a) { material.uniforms.uS.value = s; material.uniforms.uA.value = a; } };
  },
  /* brighter where the surface turns away from the camera */
  xray() {
    const material = new THREE.ShaderMaterial({
      ...glowing, uniforms: { uA: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float uA; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.35, 0.62, 1.15), (0.02 + 0.5 * f * f * f) * uA); }'
    });
    return { material, set(a) { material.uniforms.uA.value = a; } };
  },
  /* puffs of water that face the camera, as smoke() of the ultra kit draws them; here the lamps light them in the shader, and near the ground they fade by their height */
  sprays: 900,
  spray(n) {
    const size = 128, c = document.createElement('canvas'), g = c.getContext('2d'), img = g.createImageData(size, size), rnd = makeRnd(77); c.width = c.height = size;
    const grid = [4, 8, 16, 32].map(m => ({ m, v: Float32Array.from({ length: m * m }, rnd) })), smooth = t => t * t * (3 - 2 * t);
    const noise = (x, y) => grid.reduce((sum, { m, v }, k) => { const u = x * m, w = y * m, i = Math.floor(u), j = Math.floor(w), f = smooth(u - i), h = smooth(w - j), at = (a, b) => v[(b % m) * m + a % m]; return sum + 0.5 ** (k + 1) * ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h); }, 0);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) img.data.set([255 * noise(x / size, y / size), 0, 0, 255], (y * size + x) * 4);
    g.putImageData(img, 0, 0);
    const cloud = new THREE.CanvasTexture(c); cloud.wrapS = cloud.wrapT = THREE.RepeatWrapping;
    const place = new Float32Array(n * 4), look = new Float32Array(n * 4), at = [place, look].map(a => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)), quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); quad.setAttribute('place', at[0]); quad.setAttribute('look', at[1]); quad.instanceCount = n;
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { tCloud: { value: cloud }, ...wetLight },
      vertexShader: `attribute vec4 place, look; varying vec2 vQ; varying vec3 vLook, vTone; varying float vHigh, vFar; ${WET_LIGHT}
        void main(){ vQ = position.xy; vLook = look.xyz; vec4 p = viewMatrix * vec4(place.xyz, 1.0); float s = sin(look.x), k = cos(look.x); vec2 turned = mat2(k, s, -s, k) * position.xy * place.w * 0.5; p.xy += turned;
          vHigh = place.y + turned.y * viewMatrix[1][1]; vFar = -p.z; gl_Position = projectionMatrix * p; if (look.y <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
          /* much brighter when it is between the camera and a lamp: water sends most light on in the way it came */
          vec3 way = normalize(place.xyz - cameraPosition), L; float sum = 0.16;
          for (int i = 0; i < ${LAMPS}; i++) { float e = lampAt(i, place.xyz, L); if (e > 0.0) sum += e * (0.5 + 2.6 * pow(max(dot(way, L), 0.0), 5.0)) * mix(0.25, 1.0, carFree(place.xyz, L)) * 0.17; }
          sum *= (0.45 + 0.55 * smoothstep(0.0, 2.4, place.y)) * (0.7 + 0.6 * look.z); vec3 q = place.xyz - uRed.xyz;
          vTone = sum * mix(${LAMP_COLOUR}, vec3(0.8, 0.9, 1.05), 0.7) + vec3(1.0, 0.05, 0.03) * (uRed.w * 0.5 / (0.5 + dot(q, q) * 1.4)); }`,
      fragmentShader: `uniform sampler2D tCloud; varying vec2 vQ; varying vec3 vLook, vTone; varying float vHigh, vFar;
        void main(){ float r = length(vQ); vec2 uv_ = vQ * 0.5 + 0.5; float a = texture2D(tCloud, uv_ * 0.55 + vLook.z * 7.0).r, b = texture2D(tCloud, uv_ * 1.3 - vLook.z * 3.0).r, wisps = smoothstep(0.32, 0.72, a * 0.65 + b * 0.35 + (1.0 - r) * 0.35 - 0.08);
          gl_FragColor = vec4(vTone * (a * 1.3 + b * 0.7), smoothstep(1.0, 0.1, r) * (wisps * 0.8 + 0.2) * vLook.y * smoothstep(-0.05, 0.6, vHigh) * smoothstep(1.0, 7.0, vFar)); }`
    });
    const object = new THREE.Mesh(quad, material); object.frustumCulled = false;
    return { object, place, look, touch() { for (const a of at) a.needsUpdate = true; } };
  },
  ghostDepth: () => new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, fog: false }),
  points({ positions, colors, size, color = 0xffffff, opacity = 1, additive = false }) {
    const g = new THREE.BufferGeometry(), at = [['position', positions]];
    if (colors) at.push(['color', colors]);
    for (const [name, array] of at) g.setAttribute(name, new THREE.BufferAttribute(array, 3));
    const material = new THREE.PointsMaterial({ size, color, opacity, vertexColors: !!colors, ...(additive ? { ...glowing, fog: false } : {}) });
    const object = new THREE.Points(g, material); object.frustumCulled = false;
    return { object, material, touch() { for (const [name] of at) g.attributes[name].needsUpdate = true; } };
  }
};

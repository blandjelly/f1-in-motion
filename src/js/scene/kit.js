/* ---------- the parts of the scene with shaders of their own, for the classic mode (WebGL, GLSL) ----------
   js/ultra/kit.js has the same functions for WebGPU; the scene modules only use this interface:
     sky()          material of the sky dome
     flow()         { material, set(time, alpha) }   airflow lines; attribute u: position along the line, 0..1
     trail(L)       { material, set(s, alpha) }      light trail behind the car at distance s on a lap of L metres;
                                                     attribute sv: distance along the lap
     xray()         { material, set(alpha) }         glowing outlines of the bodywork
     points({ positions, colors?, size, color?, opacity?, additive? })
                    { object, material, touch() }    square points of `size` metres; call touch() after changing the arrays
     speedLines     strength of the white streaks beside the fast car
     surfaces(M, T) adds the materials of the ground to those of materials.js, and replaces any the mode wants to
     paint(map, T)  material of markings on the ground: a picture with alpha on ribbons just above it, worn like the asphalt.
                    T.wear, T.smear, T.grain and T.grime are the pictures of wear.js; ribbons carry the attribute `wear`.
                    T.pace.value: 0 for a slow camera, 1 for a fast one. What it would only see for a frame fades out */
import * as THREE from 'three';

const PROJECT = 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);';
const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

/* the ground: grain, stains and cracks everywhere, and where `worn`, the marks of the tyres and dust.
   line: the white line along the edge, and the seams between the lanes of asphalt; painted: the colour comes from the map, dirty and chipped,
   and the ground shows through where it is chipped off; fade: chipped off means see-through.
   streak is dirt drawn out along the track. All other dirt is as long as it is wide: at speed it would jump about 1.4 m in every frame, so uPace
   takes it away and leaves the streaks, as a camera would */
function ground(T, { base = [0, 0, 0], rough, smooth, worn, line, painted, fade }, more = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, ...more }), key = JSON.stringify([base, rough, smooth, worn, line, painted, fade]), f = x => x.toFixed(4);
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWear: { value: T.wear }, uSmear: { value: T.smear }, uGrain: { value: T.grain }, uGrime: { value: T.grime }, uPace: T.pace });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 wear; varying vec3 vWear; varying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear; vGround = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uWear, uSmear, uGrain, uGrime; uniform float uPace; varying vec3 vWear; varying vec2 vGround; float groundRough, groundBump;
        float stripe(float off, float half_) { float px = fwidth(off); return clamp((half_ - abs(off)) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / px); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 grain = texture2D(uGrain, vGround / 2.6, uPace * 2.0).rgb, grime = mix(texture2D(uGrime, vGround / 9.0).rgb, vec3(0.5, 0.0, 0.5), uPace);
        float broad = texture2D(uGrime, vGround.yx / 53.0, 3.0).r, streak = texture2D(uGrime, vec2(vWear.z / 4.5, vWear.y * 10.0)).r;
        vec4 w = ${worn ? 'texture2D(uWear, vWear.xy)' : 'vec4(0.0, 0.3, 0.5, 0.0)'};${worn ? '\n        w.r = mix(w.r, texture2D(uSmear, vWear.xy).r, uPace);' : ''}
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
        groundRough = clamp(mix(groundRough, ${f(smooth)} + (streak - 0.5) * 0.08, w.r) + 0.08 * smoothstep(0.01, 0.2, length(fwidth(vGround))), 0.3, 1.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(grain.r - 0.5, 0.0, 0.5 - grain.g, 0.0)).xyz * groundBump * (1.0 - 0.5 * w.r));');
  };
  return m;
}

export const kit = {
  speedLines: 1,
  surfaces(M, T) {
    M.asphalt = ground(T, { base: [0.035, 0.036, 0.0385], rough: 0.94, smooth: 0.7, worn: true, line: true });
    M.runoff = ground(T, { base: [0.027, 0.0275, 0.03], rough: 0.95, smooth: 0.75, worn: true });
    M.kerb = ground(T, { rough: 0.7, smooth: 0.6, worn: true, painted: true }, { map: T.kerbT });
    M.pitlane = ground(T, { base: [0.036, 0.04, 0.05], rough: 0.88, smooth: 0.7 });
    M.apron = ground(T, { base: [0.1, 0.105, 0.115], rough: 0.92, smooth: 0.7 });   /* concrete beside the pit lane */
    return M;
  },
  paint: (map, T) => ground(T, { rough: 0.7, smooth: 0.6, worn: true, painted: true, fade: true }, { map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }),
  sky: () => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); ${PROJECT} }`,
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y; vec3 hor = vec3(0.20, 0.12, 0.10); vec3 mid = vec3(0.035, 0.05, 0.11); vec3 top = vec3(0.006, 0.01, 0.028); vec3 c = mix(hor, mid, smoothstep(-0.02, 0.12, h)); c = mix(c, top, smoothstep(0.12, 0.65, h)); gl_FragColor = vec4(c, 1.0); }'
  }),
  flow() {
    const material = new THREE.ShaderMaterial({
      ...glowing, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: `attribute float u; varying float vU; void main(){ vU = u; ${PROJECT} }`,
      fragmentShader: 'uniform float uT; uniform float uA; varying float vU; void main(){ float d = fract(vU * 5.0 - uT); float a = smoothstep(0.0, 0.08, d) * (1.0 - d) * (1.0 - d); a *= smoothstep(0.0, 0.08, vU) * smoothstep(1.0, 0.85, vU); gl_FragColor = vec4(vec3(0.55, 0.85, 1.6) * 1.6, a * uA); }'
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
  points({ positions, colors, size, color = 0xffffff, opacity = 1, additive = false }) {
    const g = new THREE.BufferGeometry(), at = [['position', positions]];
    if (colors) at.push(['color', colors]);
    for (const [name, array] of at) g.setAttribute(name, new THREE.BufferAttribute(array, 3));
    const material = new THREE.PointsMaterial({ size, color, opacity, vertexColors: !!colors, ...(additive ? glowing : {}) });
    const object = new THREE.Points(g, material); object.frustumCulled = false;
    return { object, material, touch() { for (const [name] of at) g.attributes[name].needsUpdate = true; } };
  }
};

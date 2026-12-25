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
                    T.wear and T.grain are the pictures of wear.js; ribbons carry the attribute `wear` */
import * as THREE from 'three';

const PROJECT = 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);';
const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

/* the ground: the grain of the asphalt everywhere, and where `worn`, the marks of the tyres, dust and seams.
   line: the white line along the edge; painted: the colour comes from the map, and the grain shows through where it is worn off;
   fade: worn off means see-through */
function ground(T, { base, rough, smooth, worn, line, painted, fade }, more = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, ...more }), key = JSON.stringify([base, rough, smooth, worn, line, painted, fade]), f = x => x.toFixed(4);
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uWear: { value: T.wear }, uGrain: { value: T.grain } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 wear; varying vec2 vWear; varying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear; vGround = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWear, uGrain; varying vec2 vWear; varying vec2 vGround;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 grain = texture2D(uGrain, vGround / 2.6).rgb; float broad = texture2D(uGrain, vGround.yx / 17.0).b;
        vec4 w = ${worn ? 'texture2D(uWear, vWear)' : 'vec4(0.0, 0.2, 0.5, 0.0)'};
        float speck = grain.b - 0.5, bare = smoothstep(0.62, 0.82, grain.b * 0.55 + broad * 0.45 + w.r * 0.12);
        ${painted ? `diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + speck * 0.3), ${fade ? 'diffuseColor.rgb' : 'vec3(0.05)'}, bare * 0.8); ${fade ? 'diffuseColor.a *= 1.0 - 0.75 * bare;' : ''}`
          : `diffuseColor.rgb = vec3(${base.map(f)}) * (0.72 + 0.56 * w.b) * (1.0 + speck * 1.1) * (0.88 + 0.24 * broad) * (1.0 + 0.42 * w.g);`}
        ${line ? `float side = abs((vWear.x - 0.5) * 20.48), px = fwidth(side);
        float edge = clamp((0.1 - abs(side - 6.85)) / px + 0.5, 0.0, 1.0) * min(1.0, 0.2 / px) * w.a;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.5, 0.48) * (0.85 + speck * 0.4), edge * (1.0 - 0.6 * bare));` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0075), w.r * ${painted ? '0.7' : '0.86'});`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${f(rough)}, ${f(smooth)}, w.r);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(grain.r - 0.5, 0.0, 0.5 - grain.g, 0.0)).xyz * (0.9 - 0.5 * w.r));');
  };
  return m;
}

export const kit = {
  speedLines: 1,
  surfaces(M, T) {
    M.asphalt = ground(T, { base: [0.031, 0.032, 0.0345], rough: 0.92, smooth: 0.7, worn: true, line: true });
    M.runoff = ground(T, { base: [0.027, 0.0275, 0.03], rough: 0.95, smooth: 0.75, worn: true });
    M.kerb = ground(T, { base: [1, 1, 1], rough: 0.7, smooth: 0.6, worn: true, painted: true }, { map: T.kerbT });
    M.pitlane = ground(T, { base: [0.036, 0.04, 0.05], rough: 0.88, smooth: 0.7 });
    M.apron = ground(T, { base: [0.1, 0.105, 0.115], rough: 0.92, smooth: 0.7 });   /* concrete beside the pit lane */
    return M;
  },
  paint: (map, T) => ground(T, { base: [1, 1, 1], rough: 0.7, smooth: 0.6, worn: true, painted: true, fade: true }, { map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }),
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

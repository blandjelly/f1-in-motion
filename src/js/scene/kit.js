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
     surfaces(M, T) the materials of the circuit (see materials.js), with any the mode wants to replace */
import * as THREE from 'three';

const PROJECT = 'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);';
const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

export const kit = {
  speedLines: 1,
  surfaces: M => M,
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

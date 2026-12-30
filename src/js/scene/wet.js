/* ---------- the wet road of the classic mode ----------
   Classic draws the scene once and has only two lamps, so nothing is really reflected here: the shader of the ground (kit.js) works out where a mirror would show
   the floodlights, the LED boards, the red light of the car and the sky, and draws them drawn out, as on wet asphalt. No draw call, no second picture of the scene.
   The spray and the falling rain (rain.js) take their light from the same lamps. lights.js calls lightWet() every frame. */
import * as THREE from 'three';
import { sstep } from './util.js';
import { trackEdges } from './edges.js';

export const LAMPS = 7;
const LAMP = { power: 2.6, reach: 190, colour: 'vec3(1.0, 0.93, 0.82)' }, AHEAD = 45;   /* power: as MAST_LIGHT in ultra/night.js, on the middle of the track beside a mast; the lamps around a place so many metres in front of the camera count */
export const wetLight = {
  uLamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 18, 0, 0)) },   /* place, power */
  uAims: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(0, -1, 0)) },
  uRed: { value: new THREE.Vector4(0, 0.4, 0, 0) },                                          /* the rear light: place, strength */
  uToCar: { value: new THREE.Matrix4() }
};

/* for every point of the lap: metres to the left and to the right wall, and the way to the left */
export function sidePicture(TR) {
  const { N, nrm } = TR, { wallL, wallR } = trackEdges(TR), half = THREE.DataUtils.toHalfFloat, data = new Uint16Array(N * 4);
  for (let i = 0; i < N; i++) data.set([wallL(i), wallR(i), nrm[i][0], -nrm[i][1]].map(half), i * 4);
  const t = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const eye = new THREE.Vector3(), ahead = new THREE.Vector3(); let red = 0;
export function lightWet({ dt, camera, carRoot, masts, blink }) {
  const { uLamps, uAims, uRed, uToCar } = wetLight;
  eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(ahead).setY(0); ahead.normalize().multiplyScalar(AHEAD).add(eye);
  const near = masts.map(m => ({ m, d: Math.hypot(m.p.x - ahead.x, m.p.z - ahead.z) })).sort((a, b) => a.d - b.d).slice(0, LAMPS + 1), last = Math.min(LAMP.reach, near[LAMPS].d);
  for (let k = 0; k < LAMPS; k++) {   /* the farthest ones come and go gradually */
    const { m, d } = near[k], far = Math.hypot(m.p.x - m.aim.x, m.p.z - m.aim.z) / 0.45;
    uLamps.value[k].set(m.p.x, 17.6, m.p.z, LAMP.power * Math.hypot(far, 17.6) ** 3 / 17.6 * sstep(last, last * 0.8, d));
    uAims.value[k].subVectors(m.aim, m.p).normalize();
  }
  red += ((blink ? 1 : 0) - red) * Math.min(1, dt * 2);   /* the light flashes, what it lights hardly pulses, as in ultra */
  const at = eye.set(-2.6, 0.36, 0).applyMatrix4(carRoot.matrixWorld); uRed.value.set(at.x, at.y, at.z, red);
  uToCar.value.copy(carRoot.matrixWorld).invert();
}

/* GLSL: the light of a lamp at a place, and how much of the way from a place in a direction the car leaves free, as if it were an egg */
export const WET_LIGHT = `uniform vec4 uLamps[${LAMPS}], uRed; uniform vec3 uAims[${LAMPS}]; uniform mat4 uToCar;
  float lampAt(int k, vec3 p, out vec3 way){ vec3 q = uLamps[k].xyz - p; float d2 = dot(q, q), d = sqrt(d2); way = q / d; float far = d / 120.0; far *= far; far = max(0.0, 1.0 - far * far); return uLamps[k].w / d2 * far * far * smoothstep(0.315, 0.81, dot(-way, uAims[k])); }
  float carFree(vec3 p, vec3 way){ vec3 half_ = vec3(2.75, 0.62, 1.0), e = ((uToCar * vec4(p, 1.0)).xyz - vec3(0.0, 0.42, 0.0)) / half_, r = (mat3(uToCar) * way) / half_; float t = max(0.0, -dot(e, r) / dot(r, r)); return smoothstep(0.75, 1.15, length(e + r * t)); }`;
export const LAMP_COLOUR = LAMP.colour;

/* GLSL for the fragment shader of the ground. wetPool(): how much water lies here, 0 to 1; wetShine(): what the water shows */
export const WET_GROUND = `uniform sampler2D uWater, uSide; uniform float uWet, uFlow, uClock, uLap; float pool_, film_; vec3 heaven(vec3 d); ${WET_LIGHT}
  float wetPool(vec2 at, vec3 place, float rubber){
    float still = 0.7 * texture2D(uWater, at / 24.0).r + 0.3 * texture2D(uWater, at.yx / 8.7).r, fast = texture2D(uWater, vec2(place.z / 15.0, place.y * 48.0), 1.0).r;
    float deep = mix(still, fast, uFlow) - 0.3 * (1.0 - uWet) + 0.1 * smoothstep(2.5, 7.0, abs(place.z)) - 0.14 * rubber;
    return mix(smoothstep(mix(0.6, 0.5, uFlow), mix(0.67, 0.85, uFlow), deep), 0.5, 0.6 * uFlow) * min(1.0, uWet * 3.0);
  }
  vec2 wetRing(vec2 at, float many, float off){
    vec2 p = at * many + off * 7.0, cell = floor(p); float h = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.55), beat = uClock * 1.7 + h, life = fract(beat), turn = floor(beat) * 0.618 + h * 17.0;
    vec2 to = fract(p) - vec2(fract(turn), fract(turn * 1.7)) * 0.4 - 0.3; float d = length(to), wave = (d - life * 0.3) * 42.0;
    return to / max(d, 0.01) * sin(wave) * smoothstep(3.1, 0.0, abs(wave)) * (1.0 - life);
  }
  const vec3 PANELS[4] = vec3[4](vec3(1.0, 0.12, 0.07), vec3(0.2, 0.2, 0.21), vec3(0.9, 0.78, 0.78), vec3(0.14, 0.38, 1.0));
  vec3 wetShine(vec2 at, vec3 place, vec2 rough2){
    vec3 p = vec3(at.x, 0.0, at.y), toEye = cameraPosition - p; float away = length(toEye); vec3 V = toEye / away;
    float calm = smoothstep(14.0, 5.0, away) * (1.0 - uFlow); vec2 bump = rough2 * (1.0 - uFlow) * (1.0 - pool_) * 0.03;
    if (calm > 0.0) bump += (wetRing(at, 5.3, 0.0) + wetRing(at, 7.9, 0.37)) * calm * (0.012 + 0.045 * pool_);
    vec3 N = normalize(vec3(bump.x, 1.0, bump.y)), R = reflect(-V, N); R.y = abs(R.y);
    float nv = max(V.y, 0.02), mirror = (0.02 + 0.98 * pow(1.0 - nv, 5.0)) * mix(0.35, 1.0, pool_), rough = mix(0.34, 0.13, pool_), a2 = rough * rough; a2 *= a2;
    float free = carFree(p, R); vec3 sum = heaven(R) * mirror * 0.9 * mix(0.5, 1.0, free);
    /* the floodlights and the red light: the highlight of a rough mirror, which is a long streak at this angle */
    for (int k = 0; k < ${LAMPS}; k++) {
      vec3 L; float e = lampAt(k, p, L); if (e <= 0.0) continue;
      vec3 H = normalize(L + V); float nh = dot(N, H), d = nh * nh * (a2 - 1.0) + 1.0, lh = 1.0 - max(dot(L, H), 0.0), f = 0.02 + 0.98 * lh * lh * lh * lh * lh;
      sum += ${LAMP.colour} * (e * a2 / (3.1416 * d * d) * f / (4.0 * max(max(nv, L.y), 0.12)) * mix(0.25, 1.0, carFree(p, L)));
    }
    { vec3 q = uRed.xyz - p; float d2 = dot(q, q); vec3 L = q / sqrt(d2), H = normalize(L + V); float nh = dot(N, H), d = nh * nh * (a2 - 1.0) + 1.0, lh = 1.0 - max(dot(L, H), 0.0);
      sum += vec3(1.0, 0.07, 0.03) * (uRed.w * 2.2 / (0.4 + d2) * smoothstep(6.0, 3.0, sqrt(d2)) * smoothstep(-2.3, -2.9, (uToCar * vec4(p, 1.0)).x) * a2 / (3.1416 * d * d) * (0.03 + 0.97 * lh * lh * lh * lh * lh)); }
    /* the LED boards: where the ray meets the wall, in the axes of the track. A band that is wider and fainter the farther the ray goes and the rougher the road is */
    vec4 side = texture2D(uSide, vec2(place.y, 0.5)); float across = dot(R.xz, side.zw), along = dot(R.xz, vec2(-side.w, side.z)), wall = across > 0.0 ? side.x : side.y, t = (wall - place.z) / (abs(across) < 0.001 ? 0.001 : across);
    if (t > 0.0 && t < 90.0 && place.z < side.x && place.z > side.y) {
      float high = R.y * t, soft = 0.1 + t * rough * 0.1, blur = clamp(soft * 0.5, 0.06, 0.45), band = smoothstep(1.05 - soft, 1.05 + soft, high) * smoothstep(1.42 + soft, 1.42 - soft, high), u = (place.y * uLap + along * t) / 6.0, n = floor(u);
      int i = int(mod(n, 4.0)); vec3 own = PANELS[i], next = PANELS[(i + 1) % 4];
      sum += mix(own, next, smoothstep(1.0 - 2.0 * blur, 1.0, fract(u))) * (band * 0.37 / (0.37 + soft) * mirror * 1.3 * smoothstep(90.0, 45.0, t) * free);
    }
    /* over the pit lane, behind the right wall, a row of lamps every 12 m */
    if (place.z < side.y - 1.0) for (int j = 0; j < 5; j++) {   /* those that lie beyond this place, seen from the camera */
      float s = place.y * uLap / 12.0, to = 12.0 * (V.x * side.w - V.z * side.z > 0.0 ? float(j) - fract(s) : 1.0 - float(j) - fract(s)); vec3 q = vec3(side.z, 0.0, side.w) * (-36.0 - place.z) + vec3(-side.w, 0.0, side.z) * to; q.y = 6.6; float d2 = dot(q, q); vec3 L = q / sqrt(d2), H = normalize(L + V);
      float nh = dot(N, H), d = nh * nh * (a2 - 1.0) + 1.0, lh = 1.0 - max(dot(L, H), 0.0); sum += vec3(0.93, 0.96, 1.0) * (smoothstep(47.0, 24.0, abs(to)) * 60.0 / d2 * a2 / (3.1416 * d * d) * (0.02 + 0.98 * lh * lh * lh * lh * lh) / (4.0 * max(max(nv, L.y), 0.12)) * mix(0.25, 1.0, carFree(p, L)));
    }
    return sum * uWet;
  }`;
/* the uniforms the ground needs, on top of its own */
export const wetGround = T => ({ uWater: { value: T.water }, uSide: { value: T.side }, uWet: T.wet, uFlow: T.flow, uClock: T.clock, uLap: { value: T.lap }, ...wetLight });

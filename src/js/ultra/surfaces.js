/* ---------- surfaces of the circuit in the ultra mode ----------
   They answer to real lamps, so what the classic mode paints as glowing or evenly lit is lit here by night.js. */
import * as THREE from 'three/webgpu';
import { attribute, cameraViewMatrix, fwidth, mix, normalWorldGeometry, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

/* Most lamps cast no shadow, so their light would leak under a car. underCar darkens the ground beneath the
   car: x, z, cos and sin of its heading. */
const underCar = uniform(new THREE.Vector4(1e6, 1e6, 1, 0));
export function placeCar(root) {
  const e = root.matrixWorld.elements;
  underCar.value.set(e[12], e[14], e[0], e[2]);
}
const open = () => {
  const c = underCar, d = positionWorld.xz.sub(c.xy), along = d.dot(c.zw).abs(), across = d.dot(vec2(c.w.negate(), c.z)).abs();
  return smoothstep(1.7, 2.9, along).oneMinus().mul(smoothstep(0.45, 1.05, across).oneMinus()).mul(0.92).oneMinus();
};

/* the ground, as described at ground() in js/scene/kit.js. The streaks along the track are gone from here: the picture of tyre marks has
   them. What made them calm still holds: the rubber is only a little smoother than the rest, and evenly so */
function asphalt(T, { base, rough, smooth, worn, line, map, fade }, more = {}) {
  const m = new THREE.MeshStandardNodeMaterial(more), lit = open(), at = positionWorld.xz, grain = texture(T.grain, at.div(2.6)).rgb, broad = texture(T.grain, at.yx.div(17)).b;
  const place = attribute('wear', 'vec2'), w = worn ? texture(T.wear, place) : vec4(0, 0.2, 0.5, 0), speck = grain.b.sub(0.5), bare = smoothstep(0.62, 0.82, grain.b.mul(0.55).add(broad.mul(0.45)).add(w.r.mul(0.12)));
  let color, alpha = 1;
  if (map) {
    const paint = texture(map); color = paint.rgb.mul(speck.mul(0.3).add(0.68)); if (!fade) color = mix(color, vec3(0.05), bare.mul(0.8));
    if (fade) alpha = paint.a.mul(bare.mul(0.75).oneMinus());
  } else color = vec3(...base).mul(w.b.mul(0.56).add(0.72)).mul(speck.mul(1.1).add(1)).mul(broad.mul(0.24).add(0.88)).mul(w.g.mul(0.42).add(1));
  if (line) {
    const side = place.x.sub(0.5).mul(20.48).abs(), px = fwidth(side), edge = side.sub(6.85).abs().oneMinus().sub(0.9).div(px).add(0.5).clamp(0, 1).mul(px.reciprocal().mul(0.2).min(1)).mul(w.a);
    color = mix(color, vec3(0.42, 0.42, 0.4).mul(speck.mul(0.4).add(0.85)), edge.mul(bare.mul(0.6).oneMinus()));
  }
  m.colorNode = vec4(mix(color, vec3(0.009), w.r.mul(map ? 0.7 : 0.84)).mul(lit), alpha);
  m.aoNode = lit; m.roughnessNode = mix(rough, smooth, w.r);
  m.normalNode = cameraViewMatrix.transformDirection(normalWorldGeometry.add(vec3(grain.r.sub(0.5), 0, grain.g.sub(0.5).negate()).mul(w.r.mul(-0.4).add(0.6))).normalize());
  return m;
}
export const paint = (map, T) => asphalt(T, { rough: 0.55, smooth: 0.44, worn: true, map, fade: true }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });

export function surfaces(M, T) {
  M.asphalt = asphalt(T, { base: [0.031, 0.033, 0.037], rough: 0.66, smooth: 0.42, worn: true, line: true });
  M.runoff = asphalt(T, { base: [0.026, 0.0285, 0.034], rough: 0.8, smooth: 0.5, worn: true });
  M.kerb = asphalt(T, { rough: 0.55, smooth: 0.44, worn: true, map: T.kerbT }); M.kerb.userData.map = T.kerbT;
  M.pitlane = asphalt(T, { base: [0.068, 0.075, 0.09], rough: 0.54, smooth: 0.42 });
  M.apron = asphalt(T, { base: [0.18, 0.185, 0.19], rough: 0.8, smooth: 0.6 });   /* concrete beside the pit lane */

  /* the boards' picture runs along the wall: one repeat of the texture is 24 m, four panels */
  M.led = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  M.led.colorNode = texture(T.ledT, uv().yx).rgb.mul(4.5);
  M.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 55, 47) });
  M.beam.visible = false;   /* the haze around the lamps is computed in post.js */
  return M;
}

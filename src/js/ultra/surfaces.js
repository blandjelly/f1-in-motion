/* ---------- surfaces of the circuit in the ultra mode ----------
   They answer to real lamps, so what the classic mode paints as glowing or evenly lit is lit here by night.js. */
import * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, positionWorld, smoothstep, texture, uniform, uv, vec2, vec4 } from 'three/tsl';

/* Most lamps cast no shadow, so their light would leak under a car. underCar darkens the ground beneath each of the two
   cars: x, z, cos and sin of its heading. */
export const underCar = [0, 1].map(() => uniform(new THREE.Vector4(1e6, 1e6, 1, 0)));
export function placeCar(k, root) {
  const e = root.matrixWorld.elements;
  underCar[k].value.set(e[12], e[14], e[0], e[2]);
}
const open = () => underCar.reduce((o, c) => {
  const d = positionWorld.xz.sub(c.xy), along = d.dot(c.zw).abs(), across = d.dot(vec2(c.w.negate(), c.z)).abs();
  return o.mul(smoothstep(1.7, 2.9, along).oneMinus().mul(smoothstep(0.45, 1.05, across).oneMinus()).mul(0.92).oneMinus());
}, float(1));

export function surfaces(M, T) {
  /* ground(): colour, and roughness between the polished and the coarse streaks, which run along the track. `size` is the
     width of the ribbon and the length of one texture repeat, in metres. The streaks are about a hundred metres long: a short
     polished patch catches the lamps and is gone within a frame or two at racing speed, which the eye sees as flicker. For the
     same reason `polished` and `coarse` stay close to each other */
  const ground = (color, size, polished, coarse) => {
    const m = new THREE.MeshStandardNodeMaterial(), lit = open(), at = uv().mul(size);
    const k = smoothstep(-0.45, 0.45, mx_noise_float(at.mul(vec2(0.9, 0.01))).mul(0.6));
    m.colorNode = vec4(color.mul(mix(0.82, 1.12, k)).mul(lit), 1);   /* rubber makes the polished streaks darker */
    m.aoNode = lit;
    m.roughnessNode = mix(polished, coarse, k);
    return m;
  };
  const plain = hex => uniform(new THREE.Color(hex));
  M.asphalt = ground(texture(T.asphaltT).rgb.mul(1.4).add(0.008), vec2(14, 16), 0.44, 0.62);
  M.runoff = ground(plain(0x3a3d43), vec2(13, 30), 0.66, 0.8);
  M.kerb = ground(texture(T.kerbT).rgb.mul(0.7), vec2(1.6, 4), 0.44, 0.55); M.kerb.userData.map = T.kerbT;
  M.pitlane = ground(plain(0x4a4e56), vec2(9, 16), 0.42, 0.55);
  M.apron = ground(plain(0x77787a), vec2(4, 16), 0.7, 0.82);
  M.white = ground(plain(0xa8a8a4), vec2(1, 4), 0.49, 0.6);

  /* the boards' picture runs along the wall: one repeat of the texture is 24 m, four panels */
  M.led = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  M.led.colorNode = texture(T.ledT, uv().yx).rgb.mul(4.5);
  M.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 55, 47) });
  M.beam.visible = false;   /* the haze around the lamps is computed in post.js */
  return M;
}

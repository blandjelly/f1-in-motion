/* ---------- surfaces of the circuit in the ultra mode ----------
   They answer to real lamps, so what the classic mode paints as glowing or evenly lit is lit here by night.js. */
import * as THREE from 'three/webgpu';
import { attribute, cameraViewMatrix, float, fract, fwidth, mix, normalWorldGeometry, output, positionView, positionWorld, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { SHADED } from '../scene/wear.js';
import { surroundings } from './reflections.js';

/* Most lamps cast no shadow, so their light would leak under a car. underCar darkens the ground beneath the
   car: x, z, cos and sin of its heading. It is darkest where a tyre meets the road; WHEEL: half the distances between
   the wheels. touch: 1 on its wheels, 0 on the jacks. */
const underCar = uniform(new THREE.Vector4(1e6, 1e6, 1, 0)), touch = uniform(1), WHEEL = [1.7, 0.78];
export function placeCar(root) {
  const e = root.matrixWorld.elements;
  underCar.value.set(e[12], e[14], e[0], e[2]); touch.value = Math.max(0, 1 - e[13] / 0.03);
}
/* where a point is on the car, in metres: along it (nose +), across it, above the ground */
export const onCar = () => { const c = underCar, d = positionWorld.xz.sub(c.xy); return { along: d.dot(c.zw), across: d.dot(vec2(c.w.negate(), c.z)), height: positionWorld.y }; };
const open = () => {
  const c = underCar, d = positionWorld.xz.sub(c.xy), along = d.dot(c.zw).abs(), across = d.dot(vec2(c.w.negate(), c.z)).abs();
  const under = smoothstep(1.7, 2.9, along).oneMinus().mul(smoothstep(0.45, 1.05, across).oneMinus()).mul(0.92).oneMinus();
  const tyre = vec2(along.sub(WHEEL[0]).abs().sub(0.07), across.sub(WHEEL[1]).abs().sub(0.12)).max(0).length().div(0.3).oneMinus().max(0);
  return under.mul(tyre.mul(tyre).mul(touch).mul(0.85).oneMinus());
};

/* the ground, as described at ground() in js/scene/kit.js. What keeps it calm: rubber is only a little smoother than
   the rest, and at speed only what is drawn out along the track may change the shine */
function asphalt(T, { base = [0, 0, 0], rough, smooth, worn, line, map, fade }, more = {}) {
  const m = new THREE.MeshStandardNodeMaterial(more), lit = open(), pace = uniform(0).onRenderUpdate(() => T.pace.value), at = positionWorld.xz, place = attribute('wear', 'vec3');
  const stripe = (off, half) => { const px = fwidth(off); return float(half).sub(off.abs()).div(px).add(0.5).clamp(0, 1).mul(px.reciprocal().mul(2 * half).min(1)); };
  const grain = texture(T.grain, at.div(2.6)).rgb, grime = mix(texture(T.grime, at.div(9)).rgb, vec3(0.5, 0, 0.5), pace), broad = texture(T.grime, at.yx.div(53)).bias(4).r, streak = texture(T.grime, vec2(place.z.div(4.5), place.y.mul(10))).r;
  const own = texture(T.wear, place.xy), w = worn ? vec4(mix(own.r, texture(T.smear, place.xy).r, pace), own.g, own.b.max(SHADED), own.a) : vec4(0, 0.3, 0.5, 0), shaded = worn ? mix(own.b.div(SHADED).min(1), 1, pace.mul(0.8)) : float(1), speck = grain.b.sub(0.5), dirt = float(0.95).sub(streak.mul(0.5)).sub(grime.r.mul(0.45)).clamp(0, 1);
  const firm = float(0.97).sub(broad.mul(broad).mul(0.1)).sub(w.r.mul(0.22)), chip = smoothstep(firm.sub(0.05), firm.add(0.05), grime.b.add(speck.mul(0.6)));
  const dust = w.g.mul(smoothstep(0.45, 0.95, streak.add(grime.r).mul(0.5))), oil = smoothstep(0.93, 0.99, grime.r).mul(smoothstep(0.6, 0.85, broad)), crack = grime.g.mul(w.r.mul(-0.8).add(1)).mul(smoothstep(0.45, 0.8, broad));

  let road = vec3(...base).mul(w.b.mul(0.56).add(0.72)).mul(speck.mul(1.7).add(1)).mul(streak.mul(0.28).add(0.86)).mul(broad.mul(0.18).add(0.91)).mul(grime.r.mul(0.16).add(0.92)).mul(w.g.mul(0.42).add(1));
  road = mix(road, vec3(0.062, 0.058, 0.052).mul(speck.add(1)), dust.mul(0.25)).mul(oil.mul(-0.35).add(1)).mul(crack.mul(-0.6).add(1));
  if (line) road = road.mul(stripe(place.z.sub(0.03), 0.03).mul(0.32).add(stripe(place.z.sub(3.6), 0.025).add(stripe(place.z.add(3.4), 0.025)).mul(0.2)).mul(pace.mul(0.75).oneMinus()).oneMinus());
  let shine = float(rough).add(streak.sub(0.5).mul(0.14)).add(grime.r.sub(0.5).mul(0.1)).add(w.g.mul(0.06)).sub(smoothstep(0.52, 0.72, grain.b).mul(0.12));
  shine = mix(mix(shine, 0.58, oil.mul(0.8)), 0.52, crack.mul(0.7));

  let color = road, alpha = 1, bump = float(0.85);
  if (map || line) {
    const paint = map ? texture(map) : vec4(0.48, 0.48, 0.455, 1), coat = mix(paint.rgb.mul(map ? 0.8 : 1).mul(dirt.mul(-0.42).add(1)).mul(speck.mul(0.35).add(1)), vec3(0.05, 0.047, 0.042), dirt.mul(0.22)).mul(crack.mul(-0.45).add(1));
    const there = chip.mul(-0.9).add(1).mul(line ? stripe(place.z.abs().sub(6.85), 0.1).mul(w.a) : 1), on = fade ? float(1) : there;
    if (fade) { color = coat; alpha = paint.a.mul(there); } else color = mix(map ? vec3(0.075, 0.072, 0.068).mul(speck.mul(1.5).add(1)) : road, coat, on);
    shine = mix(shine, dirt.mul(0.4).add(0.45).add(speck.mul(0.3)), on); bump = mix(bump, 0.5, on);
  }
  color = mix(color, vec3(0.005).mul(speck.mul(1.2).add(1)), map ? w.r.mul(0.72) : w.r.mul(1.15).min(1).mul(0.9));
  /* Rain: the water darkens the road and fills its grain. Where more of it lies it is a mirror (scene/water.js): less where the tyres sweep the line dry, more towards
     the edges; the pools grow while it gets wetter. As soon as the camera travels (T.flow, much sooner than T.pace) they are longer, their shores soft and
     the road between them is nearly as smooth, or the streak of a lamp jumps from one to the other and flashes */
  const wet = uniform(0).onRenderUpdate(() => T.wet.value), clock = uniform(0).onRenderUpdate(() => T.clock.value), flow = uniform(0).onRenderUpdate(() => T.flow.value);
  const still = texture(T.water, at.div(24)).r.mul(0.7).add(texture(T.water, at.yx.div(8.7)).r.mul(0.3)), fast = texture(T.water, vec2(place.z.div(15), place.y.mul(48))).bias(1).r;
  const deep = mix(still, fast, flow).add(wet.oneMinus().mul(-0.3)).add(smoothstep(2.5, 7, place.z.abs()).mul(0.1)).sub(w.r.mul(0.14));
  const pool = mix(smoothstep(mix(0.6, 0.5, flow), mix(0.67, 0.85, flow), deep), 0.5, flow.mul(0.6)).mul(fade ? 0.7 : 1).mul(wet.mul(3).min(1)), film = wet.mul(mix(0.75, 1, pool));
  /* rings of the drops, seen from close by and at rest: in every cell of a grid one drop after another, each at a place of its own */
  const calm = wet.mul(smoothstep(14, 5, positionView.z.negate())).mul(pace.oneMinus());
  const rings = [[5.3, 0], [7.9, 0.37]].map(([many, off]) => {
    const p = at.mul(many).add(off * 7), cell = p.floor(), h = fract(sin(cell.dot(vec2(12.99, 78.23))).mul(43758.55)), beat = clock.mul(1.7).add(h), life = fract(beat), turn = beat.floor().mul(0.618).add(h.mul(17)), to = fract(p).sub(vec2(fract(turn), fract(turn.mul(1.7))).mul(0.4).add(0.3)), d = to.length();
    const wave = d.sub(life.mul(0.3)).mul(42); return to.div(d.max(0.01)).mul(sin(wave)).mul(smoothstep(3.1, 0, wave.abs())).mul(life.oneMinus());
  });
  const ripple = rings[0].add(rings[1]).mul(calm).mul(pool.mul(0.045).add(0.012));
  color = color.mul(mix(1, mix(0.36, 0.26, pool), wet));
  m.colorNode = vec4(color.mul(lit), alpha);
  if (worn) m.outputNode = vec4(output.rgb.mul(shaded), output.a);
  m.envNode = surroundings(wet.mul(0.55));
  m.aoNode = lit; const dry = mix(shine, streak.sub(0.5).mul(0.08).add(smooth), w.r).add(smoothstep(0.01, 0.2, fwidth(at).length()).mul(0.08)).clamp(0.3, 1);
  m.roughnessNode = mix(dry, mix(dry.mul(0.5), 0.07, pool), film);
  m.normalNode = cameraViewMatrix.transformDirection(normalWorldGeometry.add(vec3(grain.r.sub(0.5), 0, grain.g.sub(0.5).negate()).mul(bump).mul(w.r.mul(-0.5).add(1)).mul(film.mul(mix(0.6, 1, pool.max(flow))).oneMinus()).add(vec3(ripple.x, 0, ripple.y))).normalize());
  return m;
}
export const paint = (map, T) => asphalt(T, { rough: 0.55, smooth: 0.44, worn: true, map, fade: true }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });

export function surfaces(M, T) {
  M.asphalt = asphalt(T, { base: [0.035, 0.037, 0.041], rough: 0.72, smooth: 0.42, worn: true, line: true });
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

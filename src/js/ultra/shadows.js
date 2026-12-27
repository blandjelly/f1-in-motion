/* ---------- shadows with the softness of a real lamp ----------
   A floodlight is a metre or two wide, so a shadow is sharp where the tyre stands on the ground and soft under the rear wing. For each point the
   filter first looks how far above it the things that cover the lamp are, then blurs the edge by as much as such a lamp would (PCSS). The few samples
   are turned differently in every frame, and the antialiasing over time joins them into a smooth edge. */
import { Fn, If, Loop, float, interleavedGradientNoise, ivec2, reference, renderGroup, screenCoordinate, select, texture, uniform, vogelDiskSample } from 'three/tsl';

const SEARCH = 10, SAMPLES = 14, TALL = 2.4;   /* TALL: the height in metres up to which things get the right softness */
const LEAST = 0.007;                            /* the sharpest edge in metres: about a texel and a half of the map */
const turn = uniform(0).setGroup(renderGroup);
export const turnShadows = still => { turn.value = still ? 0 : (turn.value + 1) % 64; };

/* light: a SpotLight; width: a uniform, the width of the lamp in metres */
export function softShadow(light, width) {
  const s = light.shadow, eye = s.camera, shared = (o, name) => reference(name, 'float', o).setGroup(renderGroup), near = shared(eye, 'near'), far = shared(eye, 'far'), fov = shared(eye, 'fov');
  const metres = z => near.mul(far).div(far.sub(z.mul(far.sub(near))));   /* from the depth in the map to the distance from the lamp */
  s.filterNode = Fn(({ depthTexture, shadowCoord }) => {
    const at = shadowCoord.xy, z = shadowCoord.z, d = metres(z).toVar(), size = s.mapSize.width;
    const across = fov.mul(Math.PI / 360).tan().mul(2).mul(d).toVar();   /* metres covered by the map at this distance */
    const phi = interleavedGradientNoise(screenCoordinate.xy.add(turn.mul(5.588238))).mul(Math.PI * 2).toVar();
    const reach = width.mul(TALL).div(d).div(across).toVar(), sum = float(0).toVar(), n = float(0).toVar();
    Loop(SEARCH, ({ i }) => {
      const p = at.add(vogelDiskSample(i, SEARCH, phi).mul(reach)), there = texture(depthTexture).load(ivec2(p.mul(size).clamp(0, size - 1))).r;
      If(there.lessThan(z), () => { sum.addAssign(metres(there)); n.addAssign(1); });
    });
    const gap = d.sub(sum.div(n.max(1))).max(0), soft = width.mul(0.5).mul(gap).div(d.sub(gap)).max(LEAST).div(across).toVar(), lit = float(0).toVar();
    Loop(SAMPLES, ({ i }) => { lit.addAssign(texture(depthTexture, at.add(vogelDiskSample(i, SAMPLES, phi).mul(soft))).compare(z)); });
    return select(n.equal(0), 1, lit.div(SAMPLES));
  });
}

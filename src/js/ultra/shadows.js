/* ---------- shadows with the softness of a real lamp ----------
   A floodlight is a metre or two wide, so a shadow is sharp where the tyre stands on the ground and soft under the rear wing. For each point the
   filter first looks how far above it the things that cover the lamp are, then blurs the edge by as much as such a lamp would (PCSS). The few samples
   are turned differently in every frame, and the antialiasing over time joins them into a smooth edge.
   All of this happens once, for the whole picture (screenShade), and the materials only read the result. As a part of every material, as Three.js does
   it, the filter would make the shaders so long that the page takes seconds more to start. */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, context, float, interleavedGradientNoise, ivec2, reference, renderGroup, screenCoordinate, screenUV, select, shadow, texture, uniform, vec4, vogelDiskSample } from 'three/tsl';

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

/* One picture with the shade in every pixel, drawn before the main pass: the shadows of up to three lights in r, g and b, `gaps` (ambient occlusion) in a.
   place, normal: nodes with the position and the normal of the solid surface there, in world axes; also: a pass that has to be ready by then too. The materials must read it as a plain texture:
   a node with a pass behind it, such as rtt() or ao(), is set up again for every material that uses it, which costs seconds at the start */
export function screenShade(main, lights, scene, camera, place, normal, gaps, also) {
  const at = place.add(normal.mul(0.015)), maps = lights.map(l => {
    const s = shadow(l), update = s.updateBefore; l.shadow.normalBias = 0;
    /* the map is asked for by a pass that draws a rectangle, but it must show the real scene */
    s.updateBefore = frame => update.call(s, { renderer: frame.renderer, frameId: frame.frameId, scene, camera });
    return context(s, { shadowPositionWorld: at });
  });
  const target = new THREE.RenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false }), quad = new THREE.QuadMesh(new THREE.NodeMaterial()), size = new THREE.Vector2(), shade = texture(target.texture, screenUV);
  quad.name = 'Shade'; quad.material.fragmentNode = Fn(() => vec4(maps[0], maps[1], maps[2], gaps.add(also.sample(screenUV).r.mul(0))))();
  const draw = main.updateBefore; let state;
  main.updateBefore = function (frame) {
    const { renderer } = frame; renderer.getDrawingBufferSize(size);
    if (size.x !== target.width || size.y !== target.height) target.setSize(size.x, size.y);
    state = THREE.RendererUtils.resetRendererState(renderer, state);
    renderer.setRenderTarget(target); quad.render(renderer);
    THREE.RendererUtils.restoreRendererState(renderer, state);
    return draw.call(this, frame);
  };
  /* only the main pass has `ao` in its context: the pre-pass has no use for shadows, and this picture needs the pre-pass */
  lights.forEach((l, i) => { l.shadow.shadowNode = Fn((_, builder) => (builder.context.ao ? shade.element(i) : float(1)))(); });
  return shade.a;
}

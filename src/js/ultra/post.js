/* ---------- the picture of the ultra mode ----------
   pre-pass      depth, normals, roughness and motion of every solid surface
   reflections   screen-space reflections (SSR), one random ray per pixel, cleaned up over time and by a filter; the main
                 pass uses them in place of the reflection map wherever the reflected thing is on the screen
   main pass     the lit scene, then haze around the lamps
   finish        temporal antialiasing, motion blur, glare of the lens, tone mapping and grading */
import * as THREE from 'three/webgpu';
import { Fn, Loop, atan, builtinIndirectSpecularContext, dot, float, interleavedGradientNoise, max, metalness, mix, mrt, normalView, packNormalToOctahedral, pass, perspectiveDepthToViewZ,
  renderOutput, roughness, rtt, sample, screenCoordinate, screenUV, select, smoothstep, sqrt, uniform, uniformArray, unpackOctahedralToNormal, uv, vec2, vec3, vec4, velocity, velocityViewZ } from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { reprojectedBeauty } from 'three/addons/tsl/display/ReprojectedBeautyNode.js';
import { temporalReproject } from 'three/addons/tsl/display/TemporalReprojectNode.js';
import { recurrentDenoise } from 'three/addons/tsl/display/RecurrentDenoiseNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { REAL, STAND_IN } from './stand-ins.js';
import { glare } from './glare.js';

const HAZE_N = 16, HAZE = 0.0001, SHUTTER = 1 / 125, TAPS = 16;

export function createOutput(renderer, scene, camera, night, reflections) {
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;   /* renderOutput() below does it, before the grading */

  /* ---- pre-pass ---- */
  const pre = pass(scene, camera), solid = new THREE.Layers(); pre.transparent = false;
  solid.enable(STAND_IN); pre.setLayers(solid); camera.layers.enable(REAL);
  pre.setMRT(mrt({ output: packNormalToOctahedral(normalView), surface: vec2(metalness, roughness), velocity: vec3(velocity, velocityViewZ) }));
  const normalT = pre.getTexture('output'), surfaceT = pre.getTexture('surface');
  normalT.format = THREE.RGFormat; normalT.minFilter = normalT.magFilter = THREE.NearestFilter;
  surfaceT.format = THREE.RGFormat; surfaceT.type = THREE.UnsignedByteType;
  pre.getTexture('velocity').format = THREE.RGBAFormat;
  const N = pre.getTextureNode(), D = pre.getTextureNode('depth'), motion = pre.getTextureNode('velocity'), surface = pre.getTextureNode('surface');
  const decode = v => unpackOctahedralToNormal(v.rg), normal = sample(at => decode(N.sample(at)));

  /* ---- screen-space reflections ---- */
  const main = pass(scene, camera);
  const beauty = reprojectedBeauty(main, pre), rays = ssr(beauty, D, normal, { camera, stochastic: true, roughnessNode: surface.g, binaryRefine: true });
  rays.maxDistance.value = 45; rays.thickness.value = 0.3; rays.quality.value = 0.5; rays.resolutionScale = 0.5;   /* at full size they look the same */
  const hit = rays.getHitDistanceNode();
  const steady = temporalReproject(rays, D, N, motion, camera, { mode: 'specular', accumulate: false, normalDecode: decode, hitDistance: hit });
  const clean = recurrentDenoise(steady, camera, { depth: D, normal, raw: rays, hitDistance: hit, metalRoughness: surface, mode: 'specular', accumulate: true });
  steady.setHistoryTexture(clean);
  main.contextNode = builtinIndirectSpecularContext(clean.getTextureNode().sample(screenUV));

  /* ---- haze: light scattered towards the camera along the view ray, summed exactly for each of the nearest lamps ---- */
  const view = { inv: uniform(new THREE.Matrix4()), world: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), near: uniform(0.1), far: uniform(1000) };
  const lamps = uniformArray(Array.from({ length: HAZE_N }, () => new THREE.Vector4()), 'vec4');
  const aims = uniformArray(Array.from({ length: HAZE_N }, () => new THREE.Vector4()), 'vec4');
  const haze = Fn(() => {
    const ndc = vec2(uv().x, uv().y.oneMinus()).mul(2).sub(1), p = view.inv.mul(vec4(ndc, D.sample(uv()).r, 1)), local = p.xyz.div(p.w);
    const far = local.length().min(400).toVar(), dir = view.world.mul(vec4(local.normalize(), 0)).xyz.toVar(), sum = float(0).toVar();
    Loop(HAZE_N, ({ i }) => {
      const lamp = lamps.element(i), q = lamp.xyz.sub(view.eye), along = dot(q, dir), c = sqrt(max(dot(q, q).sub(along.mul(along)), 0.4));
      /* a floodlight shines down on the track, so the air glows under it much more than above: seen where the ray passes closest */
      const under = dir.mul(along.clamp(0, far)).sub(q), cone = mix(0.14, 1, smoothstep(-0.35, 0.9, under.dot(aims.element(i).xyz).div(under.length().max(0.01))));
      sum.addAssign(lamp.w.mul(cone).mul(atan(far.sub(along).div(c)).add(atan(along.div(c)))).div(c));
    });
    return vec3(1, 0.93, 0.83).mul(sum);
  });
  const lit = main.getTextureNode('output');
  const smooth = traa(vec4(lit.rgb.add(haze()), 1), D, motion, camera);
  /* The camera is shifted by a part of a pixel in every frame, and the frames together make smooth edges. High above the track walls and
     kerbs are thinner than a pixel: they would be hit in one frame and missed in the next. Smaller shifts there: STEADY times */
  const STEADY = 5, shift = smooth.setViewOffset; let steadier = 1;
  smooth.setViewOffset = function (w, h) { shift.call(this, w * steadier, h * steadier); };

  /* ---- motion blur along each pixel's own path during the exposure. Only what lies at the same distance or moves the
          same way takes part, so the car and the background racing past it do not smear into each other ---- */
  const uShutter = uniform(0), uTaps = uniform(TAPS, 'int'), depthAt = at => perspectiveDepthToViewZ(D.sample(at).r, view.near, view.far).negate(), pathAt = at => motion.sample(at).xy.mul(vec2(0.5, -0.5)).mul(uShutter);
  const blurred = Fn(() => {
    const here = uv(), path = pathAt(here).toVar(), len = path.length().toVar();
    path.mulAssign(float(0.045).div(max(len, 0.045))); len.assign(len.min(0.045));
    const depth = depthAt(here).toVar(), mine = pathAt(here).toVar(), first = smooth.sample(here).rgb.toVar(), sum = first.toVar(), weight = float(1).toVar(), shift = interleavedGradientNoise(screenCoordinate.xy).sub(0.5);
    Loop({ start: 0, end: uTaps, type: 'int' }, ({ i }) => {
      const at = here.add(path.mul(float(i).add(0.5).add(shift).div(float(uTaps)).sub(0.5)));
      const sameThing = depthAt(at).sub(depth).abs().lessThan(depth.mul(0.04)), sameWay = pathAt(at).sub(mine).length().lessThan(mine.length().mul(0.5));
      const w = select(sameThing.or(sameWay), 1, 0);
      sum.addAssign(smooth.sample(at).rgb.mul(w)); weight.addAssign(w);
    });
    return vec4(select(len.lessThan(0.0004), first, sum.div(weight)), 1);
  });
  const picture = rtt(blurred());

  /* ---- glare (glare.js), tone mapping, grading and a little grain, which also hides steps in the dark sky ---- */
  const glow = glare(picture);
  const graded = Fn(() => {
    const c = renderOutput(vec4(picture.rgb.add(glow.rgb), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb.toVar();
    const light = dot(c, vec3(0.2126, 0.7152, 0.0722)).toVar();
    c.assign(mix(vec3(light), c, 1.3));
    c.assign(mix(c, c.mul(c).mul(vec3(3).sub(c.mul(2))), 0.6));                      /* contrast */
    c.addAssign(mix(vec3(-0.006, 0.0, 0.012), vec3(0.012, 0.004, -0.012), smoothstep(0.05, 0.7, light)));   /* cool shadows, warm lamps */
    return vec4(c.add(interleavedGradientNoise(screenCoordinate.xy).sub(0.5).mul(1.6 / 255)), 1);
  });
  pipeline.outputNode = graded();

  const eye = new THREE.Vector3(), near = [];
  function setHaze() {
    near.length = 0;
    for (const l of night.lamps) if (l.power > 1000) near.push({ l, d: l.p.distanceTo(eye) });
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < HAZE_N; i++) { const { l, d } = near[i]; lamps.array[i].set(l.p.x, l.p.y, l.p.z, l.power * HAZE / (4 * Math.PI) * THREE.MathUtils.smoothstep(420 - d, 0, 160)); aims.array[i].set(l.dir.x, l.dir.y, l.dir.z, 0); }
  }

  let level = 0;
  return {
    parts: { rays, clean, beauty, reflections, pre, main, pipeline },   /* for the console */
    render(dt) {
      camera.updateMatrixWorld();
      view.inv.value.copy(camera.projectionMatrixInverse); view.world.value.copy(camera.matrixWorld); view.near.value = camera.near; view.far.value = camera.far;
      view.eye.value.copy(eye.setFromMatrixPosition(camera.matrixWorld));
      setHaze();
      steadier = THREE.MathUtils.lerp(1, STEADY, THREE.MathUtils.smoothstep(eye.y, 300, 1200));
      uShutter.value = window.F1.reduce || dt <= 0 ? 0 : Math.min(1, SHUTTER / dt);
      pipeline.render();
    },
    resize() {},   /* the passes follow the renderer's size */
    /* these need no new shaders, so the picture does not stop */
    degrade() {
      level++;
      if (level === 1) { rays.quality.value = 0.25; reflections.rate = 15; return true; }
      if (level === 2) { rays.resolutionScale = 0.25; uTaps.value = 6; return true; }
      return false;
    },
    /* the graphics card has drawn everything it was given */
    finished: () => renderer.backend.device.queue.onSubmittedWorkDone(),
    /* compileAsync() skips what the camera does not see, so culling is off meanwhile: every chapter needs its shaders */
    async compile() {
      const culled = [];
      scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      try {
        renderer.transparent = false; const first = pre.compileAsync(renderer);   /* the pre-pass draws no see-through surfaces */
        renderer.transparent = true;
        await Promise.all([first, main.compileAsync(renderer)]);
      } finally { for (const o of culled) o.frustumCulled = true; }
    }
  };
}

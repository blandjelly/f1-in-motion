import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EVEN, GHOSTS, SPREAD, SQUARES, TAPS, WIDE, levelSizes } from './glare.js';
import { kit } from './kit.js';
import { createRain } from './rain.js';

/* ---------- post-processing of the classic mode: antialiasing, motion blur, glare around the bright lights ---------- */
const LOOK = { from: 1.05, knee: 0.7, lamp: 2.6, glow: 0.62, halo: 0.36, veil: 0.7, ghosts: 0.05 };   /* from: brightness that starts to glow; lamp: that of a floodlight, which is white: glowing brakes and red lights have no halo; then the strength of each part */
const f = x => x.toFixed(5), VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const draws = (uniforms, body, more) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: Object.fromEntries(uniforms.map(n => [n, { value: null }])), vertexShader: VERTEX, fragmentShader: `varying vec2 vUv; ${body}`, depthTest: false, depthWrite: false, ...more }));

class GlarePass extends Pass {
  constructor() {
    super(); this.needsSwap = false; this.pxWide = new THREE.Vector2();
    const target = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    this.down = levelSizes(2, 2).map(target); this.up = this.down.slice(1).map(target);
    const read = TAPS.map(([x, y], k) => `vec4 t${k} = get(vUv + px * vec2(${f(x)}, ${f(y)}));`).join(' ');
    const step = first => draws(['tSource', 'px'], `uniform sampler2D tSource; uniform vec2 px;
      float light(vec3 c){ return max(max(c.r, c.g), c.b); }
      vec4 get(vec2 at){ vec4 c = texture2D(tSource, at); ${first ? `c.rgb = min(c.rgb, 40.0); float l = light(c.rgb), lamp = max(min(c.r, min(c.g, c.b)) - ${f(LOOK.lamp)}, 0.0), k = clamp(l - ${f(LOOK.from - LOOK.knee)}, 0.0, ${f(2 * LOOK.knee)}); k = k * k / ${f(4 * LOOK.knee)};
        c = vec4(c.rgb * max(k, l - ${f(LOOK.from)}) / max(l, 1e-4), lamp);` : ''} return c; }
      void main(){ ${read} vec4 sum = vec4(0.0), s; float w, all = 0.0;
        ${SQUARES.map(([t, w]) => `s = (${t.map(k => 't' + k).join(' + ')}) * 0.25; w = ${f(w)}${first ? ' / (1.0 + light(s.rgb))' : ''}; sum += s * w; all += w;`).join('\n        ')}
        gl_FragColor = sum / all; }`);
    this.first = step(true); this.next = step(false);
    const soft = 'vec4 soft(sampler2D t, vec2 at, vec2 px){ return texture2D(t, at) * 0.25 + (texture2D(t, at + vec2(px.x, 0.0)) + texture2D(t, at - vec2(px.x, 0.0)) + texture2D(t, at + vec2(0.0, px.y)) + texture2D(t, at - vec2(0.0, px.y))) * 0.125 + (texture2D(t, at + px) + texture2D(t, at - px) + texture2D(t, at + vec2(px.x, -px.y)) + texture2D(t, at + vec2(-px.x, px.y))) * 0.0625; }';
    this.add = draws(['tOwn', 'tLarger', 'px'], `uniform sampler2D tOwn, tLarger; uniform vec2 px; ${soft} void main(){ gl_FragColor = texture2D(tOwn, vUv) + soft(tLarger, vUv, px) * ${f(SPREAD)}; }`);
    this.mix = draws(['tGlow', 'tWide', 'px', 'pxWide', ...GHOSTS.map((_, k) => 'tGhost' + k)], `uniform sampler2D tGlow, tWide, ${GHOSTS.map((_, k) => 'tGhost' + k).join(', ')}; uniform vec2 px, pxWide; ${soft}
      void main(){ vec4 near = soft(tGlow, vUv, px); vec3 c = near.rgb * ${f(LOOK.glow * EVEN)} + vec3(1.0, 0.95, 0.88) * (near.a * ${f(LOOK.halo)} + soft(tWide, vUv, pxWide).a * ${f(LOOK.veil)}); vec2 at, off = vUv - 0.5; float edge;
        ${GHOSTS.map((g, k) => `at = 0.5 + off / ${f(g.scale)}; edge = smoothstep(0.5, 0.2, abs(at.x - 0.5)) * smoothstep(0.5, 0.2, abs(at.y - 0.5)); c += vec3(${g.tint.map(f)}) * texture2D(tGhost${k}, at).a * edge * ${f(g.share * LOOK.ghosts)};`).join('\n        ')}
        gl_FragColor = vec4(c, 1.0); }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  }
  setSize(w, h) {
    levelSizes(w, h).forEach(([x, y], k) => { this.down[k].setSize(x, y); if (this.up[k]) this.up[k].setSize(x, y); });
  }
  render(renderer, write, read) {
    const { down, up } = this, clear = renderer.autoClear; renderer.autoClear = false;
    const draw = (quad, target, source, more = {}) => {
      const u = quad.material.uniforms; for (const n in more) u[n].value = more[n].texture;
      if (u.tSource) u.tSource.value = source.texture;
      (u.px.value ??= new THREE.Vector2()).set(1 / source.width, 1 / source.height); renderer.setRenderTarget(target); quad.render(renderer);
    };
    down.forEach((t, k) => draw(k ? this.next : this.first, t, k ? down[k - 1] : read));
    let larger = down[down.length - 1];
    for (let k = up.length - 1; k >= 0; k--) { draw(this.add, up[k], larger, { tOwn: down[k], tLarger: larger }); larger = up[k]; }
    const wide = up[WIDE]; this.mix.material.uniforms.pxWide.value = this.pxWide.set(1 / wide.width, 1 / wide.height);
    draw(this.mix, read, larger, { tGlow: larger, tWide: wide, ...Object.fromEntries(GHOSTS.map((g, k) => ['tGhost' + k, down[g.level]])) });
    renderer.autoClear = clear;
  }
}

/* ---------- motion blur ----------
   For every pixel the depth tells where the point is, and the camera of the frame before where it was then. The picture is averaged along the way the point
   went during the exposure. The world stands still; what is inside the box around the car moves with the car instead, so it stays sharp when the camera
   travels along, and it never smears into the road beside it. No second pass over the scene, unlike in the ultra mode, so wheels and mechanics that move by
   themselves are not blurred */
const SHUTTER = 1 / 125, STEPS = 10, LONGEST = 0.045, CUT = [140, 260];   /* seconds; samples; share of the picture; a camera faster than this (m/s) is a cut from one place to another */
class MotionBlur {
  constructor(car) {
    const [front, back] = car.ends, uniforms = ['tSource', 'tDepth', 'uView', 'uCar', 'uWorldBack', 'uCarBack', 'uShutter'], m4 = () => new THREE.Matrix4();
    this.car = car; this.quad = draws(uniforms, `uniform sampler2D tSource, tDepth; uniform mat4 uView, uCar, uWorldBack, uCarBack; uniform float uShutter;
      /* the place in camera axes; whether it is a part of the car */
      vec4 place(vec2 at){ vec4 p = uView * vec4(vec3(at, texture2D(tDepth, at).r) * 2.0 - 1.0, 1.0); return vec4(p.xyz / p.w, 1.0); }
      bool onCar(vec4 p){ vec3 c = (uCar * p).xyz; return c.x > ${f(back - 0.12)} && c.x < ${f(front + 0.12)} && abs(c.z) < 1.08 && c.y > 0.02 && c.y < 1.35; }
      void main(){
        vec4 here = place(vUv); bool car = onCar(here); vec4 was = (car ? uCarBack : uWorldBack) * here, first = texture2D(tSource, vUv);
        vec2 way = was.w > 0.0 ? (vUv - (was.xy / was.w * 0.5 + 0.5)) * uShutter : vec2(0.0); float far = length(way);
        gl_FragColor = first; if (far < 0.0005) return;
        way *= min(1.0, ${f(LONGEST)} / far);
        float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, all = 1.0; vec4 sum = first;
        for (int i = 0; i < ${STEPS}; i++) {
          vec2 at = vUv + way * ((float(i) + 0.5 + shift) / ${f(STEPS)} - 0.5);
          if (onCar(place(at)) == car) { sum += texture2D(tSource, at); all += 1.0; }
        }
        gl_FragColor = sum / all;
      }`);
    for (const n of uniforms.slice(2, 6)) this.quad.material.uniforms[n].value = m4();
    this.eye = new THREE.Vector3(); this.at = new THREE.Vector3(); this.pastView = m4(); this.pastCar = m4(); this.toCar = m4(); this.known = false;
  }
  /* the matrices start from the camera's own axes: at the far end of the circuit the numbers of the world are too large for a shader */
  render(renderer, from, to, camera, dt) {
    const u = this.quad.material.uniforms, { matrixWorld: cam } = camera, carNow = this.car.root.matrixWorld;
    const speed = this.known && dt > 0 ? this.at.setFromMatrixPosition(cam).distanceTo(this.eye) / dt : 1e9, share = 1 - THREE.MathUtils.smoothstep(speed, ...CUT);
    u.uView.value.copy(camera.projectionMatrixInverse); u.uCar.value.multiplyMatrices(this.toCar.copy(carNow).invert(), cam);
    u.uWorldBack.value.multiplyMatrices(this.pastView, cam); u.uCarBack.value.multiplyMatrices(this.pastView, this.pastCar).multiply(u.uCar.value);
    u.uShutter.value = share && Math.min(1, SHUTTER / dt) * share;
    u.tSource.value = from.texture; u.tDepth.value = from.depthTexture;
    this.eye.setFromMatrixPosition(cam); this.pastView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.pastCar.copy(carNow); this.known = true;
    renderer.setRenderTarget(to); this.quad.render(renderer);
  }
}

export function createOutput(renderer, scene, camera, { car }) {
  /* the scene is drawn into `drawn`, so the canvas's own antialiasing does not apply: 4x MSAA here. The passes after it need no such thing: `ready` */
  const half = { type: THREE.HalfFloatType }, drawn = new THREE.WebGLRenderTarget(2, 2, { ...half, samples: 4, depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedIntType) }), ready = new THREE.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false });
  const glare = new GlarePass(), blur = new MotionBlur(car), rain = createRain(camera), last = new OutputPass(); last.renderToScreen = true;
  const parts = { glare, blur, rain, moving: true }, setMoving = on => { parts.moving = kit.motionBlur = on; };
  setMoving(!window.F1.reduce);
  return {
    parts,
    render(dt, now) {
      renderer.setRenderTarget(drawn); renderer.render(scene, camera);
      let picture = drawn; const much = now.rain * (1 - now.wEra), falls = much > 0.01 || !window.F1.ready3d;
      if (parts.moving || falls) { blur.render(renderer, drawn, ready, camera, parts.moving ? dt : 0); picture = ready; }   /* the rain needs a picture whose depth it can read, blurred or not */
      if (falls) rain.render(renderer, dt, much, ready, drawn.depthTexture);
      glare.render(renderer, null, picture);
      last.render(renderer, null, picture);
    },
    finished() {},   /* WebGL waits by itself */
    compile() {
      renderer.setRenderTarget(drawn);   /* the shaders depend on the target */
      const done = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return done;
    },
    resize(pr) { const w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr); drawn.setSize(w, h); ready.setSize(w, h); glare.setSize(w, h); },
    /* first the motion blur goes, then the smooth edges */
    degrade() {
      if (parts.moving) { setMoving(false); return true; }
      if (!drawn.samples) return false;
      drawn.samples = 0; drawn.dispose();
      return true;
    }
  };
}

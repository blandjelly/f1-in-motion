import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EVEN, GHOSTS, SPIKES, SPREAD, SQUARES, TAPS, levelSizes } from './glare.js';

/* ---------- post-processing of the classic mode: antialiasing, glare around the bright lights ---------- */
const LOOK = { from: 1.05, knee: 0.7, lamp: 2.6, glow: 0.62, spikes: 0.13, ghosts: 0.09 };   /* from: brightness that starts to glow; lamp: that of a floodlight, which is white: glowing brakes and red lights have no rays; then the strength of each part */
const f = x => x.toFixed(5), VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const draws = (uniforms, body, more) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: Object.fromEntries(uniforms.map(n => [n, { value: null }])), vertexShader: VERTEX, fragmentShader: `varying vec2 vUv; ${body}`, depthTest: false, depthWrite: false, ...more }));

class GlarePass extends Pass {
  constructor() {
    super(); this.needsSwap = false;
    const target = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    this.down = levelSizes(2, 2).map(target); this.up = this.down.slice(1).map(target); this.rays = target();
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
    this.star = draws(['tSource', 'px'], `uniform sampler2D tSource; uniform vec2 px; void main(){ float sum = 0.0, w; vec2 d;
      ${SPIKES.angles.map(a => `d = px * vec2(${f(Math.cos(a) * SPIKES.step)}, ${f(Math.sin(a) * SPIKES.step)}); w = 1.0; for (int i = 1; i <= ${SPIKES.taps}; i++) { w *= ${f(SPIKES.fade)}; sum += (texture2D(tSource, vUv + d * float(i)).a + texture2D(tSource, vUv - d * float(i)).a) * w; }`).join('\n      ')}
      gl_FragColor = vec4(sum); }`);
    this.mix = draws(['tGlow', 'tRays', 'px', ...GHOSTS.map((_, k) => 'tGhost' + k)], `uniform sampler2D tGlow, tRays, ${GHOSTS.map((_, k) => 'tGhost' + k).join(', ')}; uniform vec2 px; ${soft}
      void main(){ vec3 c = soft(tGlow, vUv, px).rgb * ${f(LOOK.glow * EVEN)} + vec3(1.0, 0.95, 0.88) * soft(tRays, vUv, px * 2.0).r * ${f(LOOK.spikes)}; vec2 at, off = vUv - 0.5; float edge;
        ${GHOSTS.map((g, k) => `at = 0.5 + off / ${f(g.scale)}; edge = smoothstep(0.5, 0.2, abs(at.x - 0.5)) * smoothstep(0.5, 0.2, abs(at.y - 0.5)); c += vec3(${g.tint.map(f)}) * texture2D(tGhost${k}, at).a * edge * ${f(g.share * LOOK.ghosts)};`).join('\n        ')}
        gl_FragColor = vec4(c, 1.0); }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  }
  setSize(w, h) {
    levelSizes(w, h).forEach(([x, y], k) => { this.down[k].setSize(x, y); if (this.up[k]) this.up[k].setSize(x, y); });
    this.rays.setSize(this.down[1].width, this.down[1].height);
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
    draw(this.star, this.rays, down[1]);
    draw(this.mix, read, larger, { tGlow: larger, tRays: this.rays, ...Object.fromEntries(GHOSTS.map((g, k) => ['tGhost' + k, down[g.level]])) });
    renderer.autoClear = clear;
  }
}

export function createOutput(renderer, scene, camera) {
  /* the scene is drawn into this target, so the canvas's own antialiasing does not apply: 4x MSAA here */
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const glare = new GlarePass(); composer.addPass(glare);
  composer.addPass(new OutputPass());
  let smooth = true;
  return {
    parts: { glare },
    render: () => composer.render(),
    finished() {},   /* WebGL waits by itself */
    compile() {
      renderer.setRenderTarget(composer.renderTarget1);   /* the shaders depend on the target */
      const done = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return done;
    },
    resize(pr) { composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight); },
    degrade() {
      if (!smooth) return false;
      smooth = false;
      for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = 0; rt.dispose(); }
      return true;
    }
  };
}

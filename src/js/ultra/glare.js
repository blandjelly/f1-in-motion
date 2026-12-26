/* ---------- glare around the bright lights in the ultra mode, as described in scene/glare.js ---------- */
import * as THREE from 'three/webgpu';
import { Fn, context, float, passTexture, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { EVEN, GHOSTS, LEVELS, SPIKES, SPREAD, SQUARES, TAPS, levelSizes } from '../scene/glare.js';

const LOOK = { from: 1.2, knee: 0.8, lamp: 11, most: 60, glow: 0.42, spikes: 0.009, ghosts: 0.012 };   /* from: brightness that starts to glow; lamp: that of a floodlight; then the strength of each part */
const quad = new THREE.QuadMesh(), size = new THREE.Vector2(); let state;

class GlareNode extends THREE.Node {
  static get type() { return 'GlareNode'; }
  constructor(input) {
    super('vec4');
    this.input = input; this.updateBeforeType = THREE.NodeUpdateType.FRAME; this.steps = [];
    const target = name => { const t = new THREE.RenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }); t.texture.name = 'Glare ' + name; return t; };
    this.down = Array.from({ length: LEVELS }, (_, k) => target('down ' + k)); this.up = this.down.slice(1).map((_, k) => target('up ' + k)); this.rays = target('rays'); this.out = target('out');
    this.output = passTexture(this, this.out.texture);
  }
  setup(builder) {
    if (this.steps.length) return this.output;
    /* a step: what is drawn into `to`; px: the size of a pixel of `from` */
    const shared = context(builder.getSharedContext()), step = (to, from, make) => { const px = uniform(new THREE.Vector2()), m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.name = to.texture.name; m.contextNode = shared; m.fragmentNode = Fn(() => make(px))(); this.steps.push({ m, to, from, px }); };
    const light = c => c.r.max(c.g).max(c.b), at = t => p => texture(t.texture, p), { down, up, rays, out } = this;
    const bright = p => { const c = this.input.sample(p).rgb.max(0).min(LOOK.most).toVar(), l = light(c).toVar(), k = l.sub(LOOK.from - LOOK.knee).clamp(0, 2 * LOOK.knee); return vec4(c.mul(k.mul(k).div(4 * LOOK.knee).max(l.sub(LOOK.from))).div(l.max(1e-4)), c.r.min(c.g).min(c.b).sub(LOOK.lamp).max(0)); };
    down.forEach((to, k) => step(to, k ? down[k - 1] : null, px => {
      const read = k ? at(down[k - 1]) : bright, t = TAPS.map(([x, y]) => read(uv().add(px.mul(vec2(x, y)))).toVar()), sum = vec4(0).toVar(), all = float(0).toVar();
      for (const [four, share] of SQUARES) { const s = four.map(i => t[i]).reduce((a, b) => a.add(b)).mul(0.25).toVar(), w = k ? float(share) : float(share).div(light(s).add(1)).toVar(); sum.addAssign(s.mul(w)); all.addAssign(w); }
      return sum.div(all);
    }));
    const soft = (t, p, px) => { const g = (x, y) => texture(t.texture, p.add(px.mul(vec2(x, y)))); return g(0, 0).mul(0.25).add(g(1, 0).add(g(-1, 0)).add(g(0, 1)).add(g(0, -1)).mul(0.125)).add(g(1, 1).add(g(-1, -1)).add(g(1, -1)).add(g(-1, 1)).mul(0.0625)); };
    for (let k = up.length - 1; k >= 0; k--) { const larger = up[k + 1] || down[k + 1]; step(up[k], larger, px => texture(down[k].texture, uv()).add(soft(larger, uv(), px).mul(SPREAD))); }
    step(rays, down[1], px => {
      const sum = float(0).toVar();
      for (const a of SPIKES.angles) for (let i = 1; i <= SPIKES.taps; i++) { const d = px.mul(vec2(Math.cos(a), Math.sin(a)).mul(SPIKES.step * i)); sum.addAssign(texture(down[1].texture, uv().add(d)).a.add(texture(down[1].texture, uv().sub(d)).a).mul(SPIKES.fade ** i)); }
      return vec4(sum);
    });
    step(out, up[0], px => {
      const c = soft(up[0], uv(), px).rgb.mul(LOOK.glow * EVEN).add(vec3(1, 0.95, 0.88).mul(soft(rays, uv(), px.mul(2)).r.mul(LOOK.spikes))).toVar();
      for (const g of GHOSTS) { const p = uv().sub(0.5).div(g.scale).add(0.5).toVar(), edge = x => smoothstep(0.2, 0.5, x.sub(0.5).abs()).oneMinus(); c.addAssign(vec3(...g.tint).mul(texture(down[g.level].texture, p).a.mul(edge(p.x)).mul(edge(p.y)).mul(g.share * LOOK.ghosts))); }
      return vec4(c, 1);
    });
    return this.output;
  }
  updateBefore({ renderer }) {
    renderer.getDrawingBufferSize(size);
    if (size.x !== this.wide || size.y !== this.tall) {
      this.wide = size.x; this.tall = size.y;   /* not w and h: on a node those are parts of a vector */
      levelSizes(size.x, size.y).forEach(([x, y], k) => { this.down[k].setSize(x, y); if (this.up[k]) this.up[k].setSize(x, y); });
      this.rays.setSize(this.down[1].width, this.down[1].height); this.out.setSize(this.down[0].width, this.down[0].height);
      for (const { px, from } of this.steps) px.value.set(1 / (from ? from.width : size.x), 1 / (from ? from.height : size.y));
    }
    state = THREE.RendererUtils.resetRendererState(renderer, state);
    for (const { m, to } of this.steps) { quad.material = m; quad.name = m.name; renderer.setRenderTarget(to); quad.render(renderer); }
    THREE.RendererUtils.restoreRendererState(renderer, state);
  }
}
/* input: a texture node with the finished picture before tone mapping. The result is what the lens adds to it */
export const glare = input => new GlareNode(input);

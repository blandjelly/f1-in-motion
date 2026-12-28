/* ---------- against the softness of the temporal antialiasing ----------
   The antialiasing (TRAANode) mixes every picture with the ones before it. While the camera moves, the old picture falls between the pixels and is read again
   in every frame, so it gets softer and softer. Three remedies, each without a pass of its own:
     sharpHistory      reads the old picture with a curve through 16 points (Catmull-Rom, 5 samples) instead of the average of 4
     sharperTextures   takes finer versions of the textures than a single picture could show without flicker: many pictures together can
     crisp             raises small contrasts at the very end, less where they are already strong (after RCAS from AMD's FSR 1) */
import * as THREE from 'three/webgpu';
import { Fn, dot, max, min, vec2, vec3 } from 'three/tsl';

export function sharpHistory(smooth) {
  const old = smooth._historyTextureNode, read = at => THREE.TextureNode.prototype.sample.call(old, at);
  old.sample = Fn(([at]) => {
    const size = vec2(old.size()).toVar(), p = at.mul(size), c = p.sub(0.5).floor().add(0.5).toVar(), f = p.sub(c).toVar();
    const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)).toVar(), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1), w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)).toVar(), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar();
    const w = w1.add(w2).toVar(), a = c.sub(1).div(size).toVar(), m = c.add(w2.div(w)).div(size).toVar(), b = c.add(2).div(size).toVar();
    const parts = [[m.x, a.y, w.x.mul(w0.y)], [a.x, m.y, w0.x.mul(w.y)], [m.x, m.y, w.x.mul(w.y)], [b.x, m.y, w3.x.mul(w.y)], [m.x, b.y, w.x.mul(w3.y)]];
    return parts.map(([x, y, k]) => read(vec2(x, y)).mul(k)).reduce((s, v) => s.add(v)).div(parts.map(q => q[2]).reduce((s, v) => s.add(v))).max(0);
  });
}

export function sharperTextures(renderer, bias) {
  const { backend } = renderer, create = backend.createNodeBuilder;
  backend.createNodeBuilder = function (...a) {
    const builder = create.apply(this, a), plain = builder.generateTexture;
    builder.generateTexture = function (map, name, at, layer, offset, stage = this.shaderStage) {
      const fine = stage === 'fragment' && map.minFilter === THREE.LinearMipmapLinearFilter && !map.isCubeTexture && !map.isRenderTargetTexture && !map.isDepthTexture && !this.isUnfilterable(map);
      return fine ? this.generateTextureBias(map, name, at, String(bias), layer, offset, stage) : plain.call(this, map, name, at, layer, offset, stage);
    };
    return builder;
  };
}

/* by how much to brighten the pixel at `at`. Brightness is squeezed below 1 first, or the lamps would get dark rings */
export const crisp = (picture, at, pixel, amount) => {
  const light = (x, y) => { const l = dot(picture.sample(at.add(pixel.mul(vec2(x, y)))).rgb, vec3(0.2126, 0.7152, 0.0722)); return l.div(l.add(1)).toVar(); };
  const e = light(0, 0), ring = [light(0, -1), light(-1, 0), light(1, 0), light(0, 1)], lo = ring.reduce((a, b) => min(a, b)).toVar(), hi = ring.reduce((a, b) => max(a, b)).toVar();
  const lobe = max(min(lo, e).div(max(hi, 1e-4).mul(4)).negate(), max(hi, e).oneMinus().div(lo.oneMinus().mul(-4))).clamp(-0.1875, 0).mul(amount).toVar();
  const s = ring.reduce((a, b) => a.add(b)).mul(lobe).add(e).div(lobe.mul(4).add(1)).clamp(0, 0.999);
  return s.div(s.oneMinus()).div(e.div(e.oneMinus()).max(1e-5)).clamp(0.5, 2);
};

/* ---------- depth of field and hot air ----------
   One pass over the finished picture, before the glare:
     focus     what is nearer or farther than the car is spread over a small disc, as in a lens with a wide aperture. Only on the grid, before the car moves: cameras this close
               to a racing car see everything sharp. The samples
               lie on a spiral; each counts only if its own disc reaches this pixel, and something behind never spreads over something sharp in front of it
     hot air   behind the exhaust and over hot brakes the picture trembles: a tube and four balls of moving air, where the view ray passes through them the
               pixel is taken from a little to the side
   With both off the pass only copies the picture. */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, float, max, mix, mx_noise_vec3, perspectiveDepthToViewZ, rtt, screenSize, select, smoothstep, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { V3, clamp, lerp, sstep } from '../scene/util.js';

const FOCUS = 0.0032, TAPS = 54, WIDEST = 1.6;   /* FOCUS: radius of the disc for things infinitely far away, as a share of the picture's height; WIDEST: the largest disc, against that one */
const EXHAUST = [-1.95, 0.57, 0], PLUME = 0.024, BRAKE = 0.015;   /* PLUME, BRAKE: how far the air shifts the picture, in metres */
const spiral = Array.from({ length: TAPS }, (_, i) => { const r = Math.sqrt((i + 0.5) / TAPS), a = i * 2.399963; return new THREE.Vector4(Math.cos(a) * r, Math.sin(a) * r, r, 0); });

/* picture: a texture node; D: the depth of the pre-pass; view: the uniforms of the camera in post.js. Returns the texture node of the result and update() */
export function createLens(picture, D, view, camera, car) {
  const uDisc = uniform(0), uSharp = uniform(0), uFocus = uniform(10), uAir = uniform(0), uTime = uniform(0), points = uniformArray(spiral, 'vec4');
  const uFrom = uniform(new V3()), uTo = uniform(new V3()), uFlow = uniform(new V3()), uTan = uniform(1), balls = uniformArray(Array.from({ length: 4 }, () => new THREE.Vector4()), 'vec4'), ballR = 0.3;
  const wide = screenSize.y.div(screenSize.x), away = at => perspectiveDepthToViewZ(D.sample(at).r, view.near, view.far).negate();
  const disc = z => uDisc.mul(z.sub(uFocus).abs().sub(uSharp).max(0)).div(z).min(uDisc.mul(WIDEST));

  /* where the picture is really seen through the hot air */
  const bend = Fn(([here]) => {
    const p = view.inv.mul(vec4(vec2(here.x, here.y.oneMinus()).mul(2).sub(1), 0.5, 1)), d = p.xyz.div(p.w).normalize().toVar(), solid = away(here).div(d.z.negate()).toVar();
    /* the point of the plume's middle line that is nearest to the ray: t along the line, s along the ray */
    const u = uTo.sub(uFrom).toVar(), b = d.dot(u), c = u.dot(u), t = b.mul(d.dot(uFrom)).sub(u.dot(uFrom)).div(max(c.sub(b.mul(b)), 1e-3)).clamp(0, 1).toVar(), on = uFrom.add(u.mul(t)).toVar(), s = on.dot(d).toVar();
    const wideAt = t.mul(0.42).add(0.1), off = d.mul(s).sub(on).length().div(wideAt), much = smoothstep(1, 0.15, off).mul(t.oneMinus()).mul(smoothstep(0, 0.06, t)).mul(smoothstep(0.3, 0.8, s)).mul(smoothstep(s, s.add(0.25), solid)).mul(uAir).div(s.max(0.5)).toVar();
    const at = d.mul(s).toVar();
    Loop(4, ({ i }) => {
      const q = balls.element(i), l = q.xyz.dot(d), m = smoothstep(1, 0.1, d.mul(l).sub(q.xyz).length().div(ballR)).mul(smoothstep(l.sub(0.1), l.add(0.2), solid)).mul(q.w).div(l.max(0.5)).toVar();
      If(m.greaterThan(much), () => { much.assign(m); at.assign(d.mul(l)); });
    });
    const shift = vec2(0).toVar();
    If(much.greaterThan(1e-6), () => {
      const n = mx_noise_vec3(at.mul(11).sub(uFlow.mul(uTime.mul(11)))).add(mx_noise_vec3(at.mul(26).sub(uFlow.mul(uTime.mul(31)))).mul(0.45));
      shift.assign(n.xy.mul(much).div(uTan.mul(2)).mul(vec2(wide, 1)));
    });
    return here.add(shift);
  });

  const lens = Fn(() => {
    const here = uv().toVar();
    If(uAir.greaterThan(0), () => { here.assign(bend(here)); });
    const sum = picture.sample(here).level(0).rgb.toVar();
    If(uDisc.greaterThan(0), () => {
      const z = away(here).toVar(), mine = disc(z).toVar(), most = uDisc.mul(WIDEST).toVar(), soft = float(0.7).div(screenSize.y).toVar(), all = float(1).toVar();
      Loop(TAPS, ({ i }) => {
        const p = points.element(i), at = here.add(p.xy.mul(most).mul(vec2(wide, 1))).toVar(), there = away(at).toVar(), own = disc(there).toVar(), r = p.z.mul(most);
        const reach = select(there.greaterThan(z), own.min(mine.mul(1.5)), own);
        sum.addAssign(mix(sum.div(all), picture.sample(at).level(0).rgb, smoothstep(r.sub(soft), r.add(soft), reach))); all.addAssign(1);
      });
      sum.divAssign(all);
    });
    return vec4(sum, 1);
  });

  const inv = new THREE.Matrix4(), a = new V3(), b = new V3(), o = new V3(), flow = new V3();
  let saved = false;
  return {
    node: rtt(lens()),
    save() { saved = true; },
    /* w(id): the weight of a chapter; v: the car's speed; temps: of the brake discs */
    update(dt, { w, v, temps, wEra }) {
      const rooms = window.F1.rooms, part = rooms && rooms.on ? rooms.focus : null;   /* in the garage the lens is set to the part on show */
      const r = part ? part.disc : FOCUS * w('start') * sstep(6, 0.5, v); uDisc.value = saved || r < 1e-5 ? 0 : r;
      inv.copy(camera.matrixWorldInverse).multiply(car.root.matrixWorld);
      uSharp.value = part ? part.sharp : 0;
      uFocus.value = lerp(uFocus.value, Math.max(0.5, -(part ? o.copy(part.p).applyMatrix4(camera.matrixWorldInverse) : o.set(0.4, 0.4, 0).applyMatrix4(inv)).z), dt > 0 ? 1 : 0);
      uTan.value = Math.tan(camera.fov * Math.PI / 360);
      /* standing still the hot air rises, at speed it is drawn out behind the car and thins */
      const fast = sstep(2, 40, v);
      uFrom.value.copy(a.set(...EXHAUST).applyMatrix4(inv)); uTo.value.copy(b.set(EXHAUST[0] - lerp(1.5, 3.4, fast), EXHAUST[1] + lerp(0.95, 0.5, fast), 0).applyMatrix4(inv));
      flow.copy(b).sub(a).normalize(); uFlow.value.copy(flow);
      uTime.value = (uTime.value + dt * lerp(1.1, 3.2, fast)) % 1000;
      const air = saved || window.F1.reduce || wEra > 0.02 || (window.F1.rooms && window.F1.rooms.on) ? 0 : 1; uAir.value = air * PLUME * lerp(1, 0.6, fast);
      car.wheelPos.forEach(([x, z], k) => { o.set(x - 0.45 * fast, 0.62 - 0.1 * fast, z * 0.98).applyMatrix4(inv); balls.array[k].set(o.x, o.y, o.z, air * BRAKE * clamp((temps[k] - 330) / 200, 0, 1) * lerp(1, 0.5, fast)); });
    }
  };
}

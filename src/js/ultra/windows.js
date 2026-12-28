/* ---------- rooms behind the windows of the city in the ultra mode ----------
   rooms(material) gives the facade (M_Env_Facade) an inside: every window looks into a box with a ceiling lamp, walls and furniture, which
   shifts as the camera passes. There is no geometry: the shader follows the view behind the pane until it meets a side of the box.
   Which windows are lit, and in what colour, still comes from the picture, 32 x 32 windows of 4.8 m; so the city looks the same from far away,
   and there, where a window is only a few pixels, the plain picture takes over (NEAR, AWAY). */
import * as THREE from 'three/webgpu';
import { Fn, abs, cameraPosition, dFdx, dFdy, float, floor, fract, fwidth, materialEmissive, max, min, mix, normalWorldGeometry, positionWorld, select, sign, sin, smoothstep, step, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { nodes } from './car-surfaces.js';

const N = 32, PANE = { left: 4 / 32, right: 28 / 32, low: 9 / 32, high: 25 / 32 };   /* as drawn by _facade() in track model/lib/mats.py */
const NEAR = 0.09, AWAY = 0.24;   /* windows per pixel: below NEAR the rooms, above AWAY only the picture */
const FLOOR = 0.14, CEILING = 0.86, GAIN = 1.5;   /* GAIN: makes a room on average as bright as the plain window */

const chance = (cell, k) => fract(sin(cell.dot(vec2(12.9898, 78.233)).add(k * 37.719)).mul(43758.5453));
const inside = (x, a, b, soft) => smoothstep(float(a).sub(soft), float(a).add(soft), x).mul(smoothstep(float(b).add(soft), float(b).sub(soft), x));

export function rooms(m) {
  const n = nodes(m, THREE.MeshStandardNodeMaterial), level = uniform(1).onRenderUpdate(() => n.emissiveIntensity);
  n.emissiveNode = Fn(() => {
    const at = uv().mul(N).toVar(), px = max(fwidth(at.x), fwidth(at.y)).toVar(), cell = floor(at).toVar(), own = cell.mod(N).toVar();
    /* the wall's own axes. The picture runs to the left on half of the walls */
    const out = normalWorldGeometry, right = vec3(out.z, 0, out.x.negate()).normalize().toVar(), way = sign(dFdx(positionWorld).dot(right).mul(dFdx(at.x)).add(dFdy(positionWorld).dot(right).mul(dFdy(at.x)))).toVar();
    const f = fract(at), x = select(way.greaterThan(0), f.x, f.x.oneMinus()).toVar(), y = f.y.oneMinus().toVar(), soft = px.mul(0.6).max(0.004).toVar();
    const pane = inside(x, PANE.left, PANE.right, soft).mul(inside(y, PANE.low, PANE.high, soft)).toVar();
    const r = [1, 2, 3, 4, 5].map(k => chance(own, k).toVar());

    /* where the view meets the room: x to the right, y up, z into the building, in windows */
    const look = positionWorld.sub(cameraPosition).normalize().toVar(), across = look.dot(right), rise = look.y, into = look.dot(out).negate().max(0.02), deep = r[0].mul(0.9).add(0.8).toVar();
    const safe = v => select(abs(v).lessThan(1e-4), 1e-4, v).toVar(), a = safe(across), u = safe(rise);
    const tx = select(a.greaterThan(0), x.oneMinus(), x.negate()).div(a).toVar(), ty = select(u.greaterThan(0), float(CEILING).sub(y), float(FLOOR).sub(y)).div(u).max(0).toVar(), tz = deep.div(into).toVar(), t = min(tx, min(ty, tz)).toVar();
    const hit = vec3(x.add(a.mul(t)), y.add(u.mul(t)), into.mul(t)).toVar(), dim = hit.z.mul(0.55).add(1).reciprocal();

    const lamp = inside(hit.x, 0.16, 0.84, 0.03).mul(inside(fract(hit.z.mul(2.6)), 0.3, 0.62, 0.06));
    const above = mix(0.36, 2.9, lamp), below = float(0.2);
    const shelf = floor(hit.x.mul(4).add(r[1].mul(3))), tall = chance(own.add(shelf.mul(7)), 6), back = mix(float(0.75), 0.3, step(hit.y, tall.mul(0.5).add(0.16)).mul(step(0.45, chance(own.add(shelf), 7))));
    const wall = hit.y.sub(FLOOR).mul(0.7).add(0.35);
    const shade = select(tz.lessThanEqual(min(tx, ty)), back.mul(wall.add(0.25)), select(ty.lessThan(tx), select(u.greaterThan(0), above, below), wall)).mul(dim).toVar();
    /* desks, plants and people stand half way into the room, dark against the light */
    const tm = deep.mul(0.4).div(into), mx = x.add(a.mul(tm)), my = y.add(u.mul(tm)), item = floor(mx.mul(7)), size = chance(own.add(item.mul(3)), 8);
    shade.mulAssign(mix(1, 0.3, step(my, size.mul(size).mul(0.24).add(0.27)).mul(step(tm, t)).mul(step(0.3, size))));
    /* a blind in one window of three, let down more or less; light shines through it evenly */
    const blind = step(0.66, r[2]).mul(smoothstep(soft.negate(), soft, y.sub(mix(PANE.high, PANE.low, r[3].mul(0.85).add(0.1)))));
    shade.assign(mix(shade, 0.5, blind));
    /* the frame: a bar in the middle, thinner than a pixel from far away */
    const bar = float(0.011).sub(abs(x.sub(0.5))).div(px).add(0.5).clamp(0, 1).mul(min(1, float(0.022).div(px)));

    /* no two lamps are alike: some rooms are only half lit, some warmer, some colder, and in a few dark ones light comes in from the corridor */
    const picture = texture(m.emissiveMap, cell.add(0.5).div(N)).level(1).rgb, power = r[4].mul(r[4]).mul(1.25).add(0.45), tone = mix(vec3(1.12, 0.94, 0.72), vec3(0.93, 1.02, 1.16), chance(own, 9));
    const lit = picture.mul(tone).add(vec3(0.1, 0.075, 0.045).mul(step(0.8, chance(own, 10))).mul(step(picture.g, 0.01)));
    const glass = vec3(0.0035, 0.005, 0.0095).mul(into.oneMinus().pow(3).mul(5).add(1));   /* the sky in dark panes */
    const room = lit.mul(shade).mul(power).mul(GAIN).mul(level).add(glass).mul(bar.mul(0.85).oneMinus()).mul(pane);
    return mix(room, materialEmissive, smoothstep(NEAR, AWAY, px));
  })();
  return n;
}

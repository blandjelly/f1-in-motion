/* ---------- tyres, paint and carbon of the car in the ultra mode ----------
   dress(material) gives a material of the model its close-up detail: a used tread, a clear coat that is not quite flat, dust thrown up by the
   wheels, a weave that catches the light. The patterns are calculated in metres on the car, so they need no pictures. Detail finer than a pixel
   fades out, and on a turning tyre only the rings around it stay: the rest would flicker. */
import * as THREE from 'three/webgpu';
import { Fn, atan, dFdx, dFdy, float, fract, fwidth, materialColor, materialNormal, materialRoughness, max, mix, mx_noise_float, mx_noise_vec3, normalView, normalize, output, positionGeometry, positionView, positionViewDirection, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { onCar } from './surfaces.js';

const DUST = vec3(0.06, 0.056, 0.05), WAVE = 0.011;   /* WAVE: how uneven the clear coat is */
const px = () => fwidth(positionGeometry).length();   /* metres per pixel */
const fine = size => smoothstep(size * 0.7, size * 0.2, px());   /* 1 when details of this size can be seen, 0 when they are thinner than two pixels */

/* the same material for the node renderer, as Three.js would make it, so that its parts can be replaced */
export function nodes(m, Type) {
  const n = new Type();
  for (const k in m) if (k !== 'uuid' && k !== 'type') n[k] = m[k];
  return n;
}

/* scene/car-model.js keeps the round parts of a wheel still and stores how far it has turned, and how blurred it is */
function tyre(m) {
  const own = name => uniform(0).onObjectUpdate(({ object }) => object.userData[name] || 0), turn = own('turn'), still = own('blur').oneMinus();
  const p = positionGeometry, c = turn.cos(), s = turn.sin(), q = vec3(p.x, p.y.mul(c).add(p.z.mul(s)), p.z.mul(c).sub(p.y.mul(s)));   /* turns with the wheel; x runs along the axle */
  const r = p.yz.length(), drop = float(0.3535).sub(r), tread = smoothstep(0.034, 0.02, drop), flat = smoothstep(0.012, 0.003, drop), shoulder = tread.mul(flat.oneMinus());
  const rings = mx_noise_float(vec2(p.x.mul(70), 3.1)).add(mx_noise_float(vec2(p.x.mul(210), 7.7)).mul(0.6).mul(fine(0.006))).mul(tread);
  const grain = mx_noise_float(vec3(q.x.mul(28), q.yz.mul(170))).mul(fine(0.007)).mul(still).mul(tread);          /* ridges across the way it rolls */
  const crumbs = smoothstep(0.38, 0.5, mx_noise_float(q.mul(75))).mul(fine(0.012)).mul(still).mul(tread).mul(shoulder.mul(0.7).add(0.3));   /* rubber picked up from the track */
  const patch = mx_noise_float(q.mul(9)).mul(still).mul(0.5).add(0.5), dust = shoulder.mul(patch.mul(0.5).add(0.45));
  /* the grooves of an intermediate, cut from the middle to the shoulders, a row on each side; on a turning tyre the two rings stay and the rest is a shade */
  const PITCH = 34, step = 2.22 / PITCH, line = (off, half) => smoothstep(half + 0.0012, half - 0.0012, off.abs()), x = p.x.abs(), round = atan(q.z, q.y).mul(PITCH / (2 * Math.PI)), saw = f => fract(f).sub(0.5);
  const across = line(saw(round.add(x.mul(7)).add(smoothstep(-0.001, 0.001, p.x).mul(0.5))).mul(step), 0.0045).mul(smoothstep(0.018, 0.022, x)).mul(fine(0.016)), zigzag = line(p.x.sub(saw(round).abs().sub(0.25).mul(0.03)), 0.004).mul(fine(0.014));
  const cut = max(max(across, zigzag).mul(still), max(line(x.sub(0.052), 0.004).mul(fine(0.014)), still.oneMinus().mul(0.2))).mul(tread).mul(own('grooves'));
  const base = mix(vec3(0.0065, 0.0065, 0.007), vec3(0.0135, 0.013, 0.0125), tread).mul(rings.mul(0.34).add(grain.mul(0.7)).add(1).max(0.3));
  const n = nodes(m, THREE.MeshStandardNodeMaterial);
  n.colorNode = mix(mix(base, DUST, dust.mul(0.3)), vec3(0.006), crumbs.mul(0.8));
  n.roughnessNode = mix(mix(float(0.78), 0.66, flat), 0.95, dust).add(rings.mul(0.14)).add(grain.mul(0.2)).add(crumbs.mul(0.15)).clamp(0.45, 1);
  n.normalNode = materialNormal.add(mx_noise_vec3(vec3(q.x.mul(28), q.yz.mul(170))).mul(0.16).mul(fine(0.007)).mul(still).mul(tread)).add(mx_noise_vec3(q.mul(75)).mul(crumbs).mul(0.35)).normalize();
  n.outputNode = vec4(output.rgb.mul(cut.mul(0.88).oneMinus()), output.a);
  return n;
}

/* dust and rubber: low down, behind the wheels and on the front wing, drawn out along the car */
const dirt = Fn(() => {
  const { along, across, height } = onCar(), a = across.abs(), low = smoothstep(0.42, 0.08, height).mul(0.55);
  const behind = (from, to, up) => smoothstep(to, from, along).mul(smoothstep(from + 0.15, from, along)).mul(smoothstep(0.35, 0.6, a)).mul(smoothstep(up, up * 0.4, height));
  const where = low.add(behind(1.35, -0.3, 0.7)).add(behind(-1.95, -3.2, 0.95).mul(0.8)).add(smoothstep(2.2, 2.6, along).mul(0.25)).min(1);
  const streaks = mx_noise_float(vec3(along.mul(2.5), height.mul(16), across.mul(16))).mul(0.5).add(0.5), specks = mx_noise_float(vec3(along.mul(40), height.mul(60), across.mul(60))).mul(fine(0.02)).mul(0.5).add(0.5);
  return where.mul(streaks.mul(0.75).add(specks.mul(0.35))).clamp(0, 1);
});

function coat(m, carbon) {
  const n = nodes(m, THREE.MeshPhysicalNodeMaterial), d = dirt().toVar(), p = positionGeometry;
  let color = materialColor;
  if (carbon) {
    /* the threads of a weave run two ways: those along the view are dark, those across it shine, so the squares change places as the car turns */
    const at = uv(), dx = dFdx(positionView), dy = dFdy(positionView), ux = dFdx(at), uy = dFdy(at), U = normalize(dx.mul(uy.y).sub(dy.mul(ux.y)).add(1e-9)), V = normalize(dy.mul(ux.x).sub(dx.mul(uy.x)).add(1e-9));
    const thread = texture(m.normalMap, at).xy.mul(2).sub(1).abs(), way = smoothstep(-0.12, 0.12, thread.y.sub(thread.x)).mul(2).sub(1), cu = U.dot(positionViewDirection), cv = V.dot(positionViewDirection);
    color = color.mul(way.mul(cv.mul(cv).sub(cu.mul(cu))).mul(0.9).mul(fine(0.006)).add(1).max(0.2));
  }
  n.colorNode = mix(color, DUST, d.mul(0.3));
  n.roughnessNode = materialRoughness.add(d.mul(0.25)).min(1);
  if (m.clearcoat > 0) {
    n.clearcoatNode = float(m.clearcoat).mul(d.mul(0.55).oneMinus()); n.clearcoatRoughnessNode = float(m.clearcoatRoughness).max(0.02).add(d.mul(0.3));
    n.clearcoatNormalNode = normalView.add(mx_noise_vec3(p.mul(110)).mul(fine(0.01)).add(mx_noise_vec3(p.mul(24)).mul(0.7).mul(fine(0.05))).mul(WAVE)).normalize();
  }
  return n;
}

export function dress(m) {
  if (m.name === 'M_Tyre') return tyre(m);
  if (/^M_(Paint_|Carbon_)/.test(m.name)) return coat(m, m.name.startsWith('M_Carbon'));
  return m;
}

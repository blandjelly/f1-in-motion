/* ---------- the parts of the scene with shaders of their own, for the ultra mode (WebGPU, TSL) ----------
   The same interface and look as js/scene/kit.js, where it is described. */
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, bool, cameraFar, cameraNear, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, exp, float, fog, fract, instancedBufferAttribute, int, max, mix, mod, modelViewMatrix, normalView, perspectiveDepthToViewZ, positionGeometry, positionLocal, positionView, positionViewDirection, screenUV, select, smoothstep, texture, uniform, uniformArray, uv, varying, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { AIR, SKY, puffPicture } from '../scene/sky.js';
import { BODY, BURN, GOLD, JOINTS, POOL, TALL } from '../scene/fountains.js';
import { FLASH, GLOW, HOT, NIGHT, RIBBON, RISE, THIN, WIND } from '../scene/fireworks.js';
import { onTop } from '../scene/util.js';
import { paint, surfaces } from './surfaces.js';

const glowing = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
/* the colour of the sky in a direction (world axes, length 1), also that of the haze in front of it; see scene/sky.js. LEVEL: against the classic mode */
const LEVEL = 0.45, heaven = d => { const h = d.y.max(0); return mix(mix(vec3(...SKY.low).mul(d.x.mul(-SKY.west).add(1)), vec3(...SKY.mid), smoothstep(-0.02, 0.13, h)), vec3(...SKY.top), smoothstep(0.12, 0.65, h)).mul(LEVEL); };

export const kit = {
  motionBlur: true,
  surfaces,
  paint,
  sky(clouds) {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), d = positionLocal.normalize();
    let c = heaven(d);
    if (clouds) { const at = d.xz.div(d.y.max(0).add(0.12)); c = c.add(vec3(...SKY.cloud).mul(texture(clouds, at.mul(0.16)).r).mul(texture(clouds, at.yx.mul(0.043)).r).mul(smoothstep(0.02, 0.2, d.y)).mul(smoothstep(0.25, 1, d.y).oneMinus()).mul(LEVEL)); }
    m.colorNode = c;
    return m;
  },
  air(scene) {
    const way = cameraWorldMatrix.mul(vec4(positionView, 0)).xyz, long = way.length(), up = way.y.div(AIR.layer), safe = select(up.abs().lessThan(0.001), 0.001, up), density = uniform(0).onRenderUpdate(() => scene.fog.density);
    const thick = density.mul(long.sub(AIR.from).max(0)).mul(cameraPosition.y.max(0).div(-AIR.layer).exp()).mul(safe.negate().exp().oneMinus().div(safe));
    scene.fogNode = fog(heaven(way.div(long)), thick.negate().exp().oneMinus());
  },
  glows(points) {
    const uA = uniform(0), material = new THREE.PointsNodeMaterial({ size: 11, sizeAttenuation: false, fog: false, ...glowing }), n = points.length;
    material.positionNode = instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(points.flatMap(p => p.toArray())), 3));
    const r = uv().sub(0.5).length().mul(2).min(1), edge = r.mul(r).oneMinus(), wide = r.oneMinus();
    material.colorNode = vec3(2.6, 2.35, 1.9); material.opacityNode = edge.pow(5).mul(0.75).add(wide.mul(wide).mul(0.25)).mul(uA);
    const object = new THREE.Sprite(material); object.count = n; object.frustumCulled = false;
    return { object, set(a) { uA.value = a; object.visible = a > 0.01 || !window.F1.ready3d; } };
  },
  flow() {
    const uT = uniform(0), uA = uniform(0), u = attribute('u', 'float'), d = fract(u.mul(5).sub(uT)), tail = d.oneMinus();
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, side: THREE.DoubleSide, fog: false }), edge = attribute('side', 'float');
    const p = modelViewMatrix.mul(vec4(positionGeometry, 1)).xyz, wide = p.z.negate().mul(0.001).max(0.006);
    material.vertexNode = cameraProjectionMatrix.mul(vec4(p.add(modelViewMatrix.mul(vec4(attribute('along', 'vec3'), 0)).xyz.cross(p).normalize().mul(edge).mul(wide)), 1));
    material.colorNode = vec3(0.7, 1.1, 2.1);
    material.opacityNode = smoothstep(0, 0.08, d).mul(tail).mul(tail).mul(smoothstep(0, 0.08, u)).mul(smoothstep(0.85, 1, u).oneMinus()).mul(edge.mul(edge).oneMinus()).mul(mix(0.4, 1, varying(float(0.006).div(wide)))).mul(uA);
    return { material, set(t, a) { uT.value = t; uA.value = a; } };
  },
  streams() {
    const uT = uniform(0), uA = uniform(0), uC = uniform(0), uIn = uniform(0), tone = attribute('tone', 'vec3'), v = tone.x, edge = attribute('side', 'float'), own = attribute('wide', 'float'), d = attribute('run', 'float').sub(uT);
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, side: THREE.DoubleSide, fog: false }), p = modelViewMatrix.mul(vec4(positionGeometry, 1)).xyz, wide = p.z.negate().mul(0.0011).max(own);
    material.vertexNode = cameraProjectionMatrix.mul(vec4(p.add(modelViewMatrix.mul(vec4(attribute('along', 'vec3'), 0)).xyz.cross(p).normalize().mul(edge).mul(wide)), 1));
    let c = mix(vec3(0.05, 0.16, 1), vec3(0.05, 0.8, 0.95), smoothstep(0.35, 0.8, v)); c = mix(c, vec3(0.25, 1, 0.3), smoothstep(0.8, 1, v)); c = mix(c, vec3(1, 0.75, 0.08), smoothstep(1.02, 1.2, v)); c = mix(c, vec3(1, 0.16, 0.04), smoothstep(1.2, 1.45, v));
    material.colorNode = mix(vec3(0.62, 0.7, 0.82), c.mul(1.25), uC);
    material.opacityNode = tone.y.mul(edge.mul(edge).oneMinus()).mul(varying(own.div(wide))).mul(uA).mul(d.mul(2.1).sin().mul(d.mul(0.83).add(1.3).sin()).mul(0.38).add(0.62)).mul(mix(0.6, 0.8, uC)).mul(mix(1, mix(0.13, 1.25, tone.z), uIn));
    return { material, set(t, a, k, only = 0) { uT.value = t; uA.value = a; uC.value = k; uIn.value = only; } };
  },
  trail(L, tail, head) {
    const uS = uniform(0), uA = uniform(0), uLong = uniform(2 * L), uFade = uniform(900), d = max(mod(uS.sub(attribute('sv', 'float')).add(L), L), 0);
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, fog: false });
    material.colorNode = mix(vec3(...tail), vec3(...head), exp(d.div(-50)));
    material.opacityNode = exp(d.div(uFade).negate()).mul(uA).mul(smoothstep(0, 60, uLong.sub(d)));
    return { material, set(s, a, fade = 900, long = 2 * L) { uFade.value = fade; uS.value = s; uA.value = a; uLong.value = long < L ? long : 2 * L; } };
  },
  xray() {
    const uA = uniform(0), f = float(1).sub(normalView.dot(positionViewDirection).abs());
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, fog: false });
    material.colorNode = vec3(0.35, 0.62, 1.15);
    material.opacityNode = f.mul(f).mul(f).mul(0.5).add(0.02).mul(uA);
    return { material, set(a) { uA.value = a; } };
  },
  /* puffs of smoke: pictures of a small cloud that face the camera. They fade out where they meet something solid, which the depth of the pre-pass tells
     (post.js puts it into `solid`), and take their light from `lamps`: its colour and strength, and `from`, the way it comes from (night.js) */
  sprays: 1900,
  spray: n => kit.smoke(n, true),
  smoke(n, spray = false) {
    const cloud = puffPicture();
    const place = new Float32Array(n * 4), look = new Float32Array(n * 4), tone = new Float32Array(n * 4), at = [place, look, tone].map(a => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)), [P, K, C] = at.map(a => instancedBufferAttribute(a));
    const lamps = uniform(new THREE.Vector3(1, 1, 1)), from = uniform(new THREE.Vector3(0, 1, 0)), solid = texture(new THREE.DepthTexture(1, 1), screenUV);
    const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false }), look_ = varying(K), q = uv().sub(0.5).mul(2), r = q.length();
    material.positionNode = P.xyz; material.scaleNode = P.w; material.rotationNode = K.x;
    const n1 = texture(cloud, uv().mul(0.55).add(look_.z.mul(7))).r, n2 = texture(cloud, uv().mul(1.3).sub(look_.z.mul(3))).r, wisps = smoothstep(0.32, 0.72, n1.mul(0.65).add(n2.mul(0.35)).add(r.oneMinus().mul(0.35)).sub(0.08));
    const near = perspectiveDepthToViewZ(solid.r, cameraNear, cameraFar).sub(positionView.z).negate(), meets = smoothstep(0, spray ? 0.8 : 0.45, near).mul(spray ? smoothstep(1, 7, positionView.z.negate()) : smoothstep(0.3, 1.2, positionView.z.negate()));   /* spray right in front of the camera would hide the car */
    material.opacityNode = smoothstep(1, 0.1, r).mul(spray ? wisps.mul(0.8).add(0.2) : wisps).mul(look_.y).mul(meets);
    /* a ball of smoke: brighter on the side of the lamps */
    const s = K.x.sin(), k = K.x.cos(), up = varying(vec2(s, k)), out = vec3(q.x.mul(up.y).sub(q.y.mul(up.x)), q.x.mul(up.x).add(q.y.mul(up.y)), r.mul(r).oneMinus().max(0).sqrt()), lit = out.dot(cameraViewMatrix.mul(vec4(from, 0)).xyz).mul(spray ? 0.2 : 0.4).add(spray ? 0.8 : 0.6);
    material.colorNode = varying(C).rgb.mul(lamps).mul(lit.mul(spray ? n1.mul(1.3).add(n2.mul(0.7)) : n2.mul(0.5).add(0.75)));
    const object = new THREE.Sprite(material); object.count = n; object.frustumCulled = false;
    return { object, place, look, tone, lamps, from, solid, touch() { for (const a of at) a.needsUpdate = true; } };
  },
  bursts(way, who, count) {
    const data = Array.from({ length: count * 5 }, () => new THREE.Vector4(0, 0, 0, -9)), shell = uniformArray(data, 'vec4'), ribbon = new THREE.InstancedBufferGeometry(), at = [], index = [];
    for (let k = 0; k < RIBBON; k++) { at.push(-1, k - 1, 0, 1, k - 1, 0); if (k) index.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1); }
    ribbon.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); ribbon.setIndex(index); ribbon.setAttribute('way', new THREE.InstancedBufferAttribute(way, 4)); ribbon.setAttribute('who', new THREE.InstancedBufferAttribute(who, 4)); ribbon.instanceCount = who.length / 4;
    const tint = varyingProperty('vec3', 'vTint'), on_ = varyingProperty('vec3', 'vAt'), hot = vec3(...HOT), P = cameraProjectionMatrix, V = cameraViewMatrix;
    const material = new THREE.MeshBasicNodeMaterial({ ...glowing, side: THREE.DoubleSide, fog: false });
    material.vertexNode = Fn(() => {
      const W = attribute('way', 'vec4'), Q = attribute('who', 'vec4'), i = int(Q.x).mul(5).toVar(), [A, B, C, D, E] = [0, 1, 2, 3, 4].map(k => shell.element(i.add(k)).toVar()), side = positionGeometry.x, row = positionGeometry.y;
      const t = A.w, v = row.div(RIBBON - 2).clamp(0, 1).toVar(), seed = Q.z, seed2 = fract(seed.mul(17.31)).toVar(), wide = V.mul(vec4(A.xyz, 1)).z.negate().mul(THIN).div(P.element(1).element(1)).toVar(), p = A.xyz.toVar(), go = vec3(0, 1, 0).toVar(), out = vec4(0, 0, 2, 1).toVar(), drawn = bool(false).toVar();
      on_.assign(vec3(side, 1, 0)); tint.assign(vec3(0));
      If(Q.w.greaterThan(2.5), () => {              /* on its way up */
        If(t.lessThan(0).and(t.greaterThan(-RISE)), () => { const u = t.add(RISE).sub(v.mul(0.3)).div(RISE).clamp(0, 1).oneMinus().toVar(); p.y.mulAssign(u.mul(u).oneMinus()); tint.assign(hot.mul(1.5).mul(v.oneMinus().pow(2))); wide.mulAssign(0.8); drawn.assign(true); });
      }).ElseIf(Q.w.greaterThan(1.5), () => {       /* the flash in the middle */
        If(t.greaterThanEqual(0).and(t.lessThan(0.8)), () => { const q = vec2(side, v.mul(2).sub(1)).toVar(), c = V.mul(vec4(p, 1)).toVar(); c.xy.addAssign(q.mul(B.x).mul(exp(t.mul(-10)).mul(-0.3).add(0.5))); on_.assign(vec3(q, 1)); tint.assign(vec3(...FLASH).mul(exp(t.mul(-9))).mul(smoothstep(0.5, 0.8, t).oneMinus())); out.assign(P.mul(c)); });
      }).Else(() => {
        const life = B.y.mul(Q.y).toVar();
        If(t.greaterThanEqual(0).and(t.lessThan(life)), () => {
          const heart = Q.w.greaterThan(0.5), d = select(heart, W.xyz, W.xyz.mul(vec3(1, E.x, 1)).normalize()).toVar(), s = E.w.sin().toVar(), k = E.w.cos().toVar();
          d.assign(vec3(d.x, k.mul(d.y).sub(s.mul(d.z)), s.mul(d.y).add(k.mul(d.z)))); s.assign(C.w.sin()); k.assign(C.w.cos()); d.assign(vec3(k.mul(d.x).sub(s.mul(d.z)), d.y, s.mul(d.x).add(k.mul(d.z))));
          const reach = B.x.mul(W.w).mul(select(heart, D.w, 1)).toVar(), a = t.sub(v.mul(B.w.mul(seed2.mul(0.6).add(0.7)).min(t))).toVar(), slow = exp(E.y.negate().mul(a)).toVar();
          p.addAssign(d.mul(reach).mul(slow.oneMinus()).add(vec3(...WIND).mul(a))); p.y.subAssign(B.z.mul(a.sub(slow.oneMinus().div(E.y)))); go.assign(d.mul(reach).mul(E.y).mul(slow)); go.y.subAssign(B.z.mul(slow.oneMinus()));
          const left = t.div(life).oneMinus().toVar(), open = exp(E.y.negate().mul(t)).oneMinus().mul(2).min(1).pow(2).mul(smoothstep(0, 0.14, a));
          const level = left.pow(0.8).mul(GLOW).mul(smoothstep(0, 0.3, left)).add(exp(t.mul(-6)).mul(3)).mul(open).mul(seed.mul(1.1).add(0.45)).mul(v.oneMinus().pow(1.6)).mul(E.z.mul(smoothstep(0.3, 0.55, left).oneMinus()).mul(t.mul(seed2.mul(10).add(14)).add(seed.mul(60)).sin().mul(0.5).add(0.5)).oneMinus());
          tint.assign(mix(select(heart, D.xyz, C.xyz), hot, exp(a.mul(-6))).mul(level)); wide.mulAssign(seed.mul(0.4).add(0.8).mul(v.mul(0.6).oneMinus())); drawn.assign(true);
        });
      });
      If(drawn, () => {
        const c = V.mul(vec4(p, 1)).xyz.toVar(), to = V.mul(vec4(go, 0)).xyz.toVar(), way_ = to.xy.div(c.z).sub(c.xy.mul(to.z).div(c.z.mul(c.z))).toVar(); way_.assign(select(way_.length().greaterThan(1e-6), way_.normalize().negate(), vec2(0, 1)));   /* its way on the screen */
        If(row.lessThan(0), () => { c.xy.addAssign(way_.mul(wide)); on_.y.assign(0); });
        c.xy.addAssign(vec2(way_.y.negate(), way_.x).mul(side).mul(wide)); out.assign(P.mul(vec4(c, 1)));
      });
      return out;
    })();
    const r = select(on_.z.greaterThan(0.5), on_.xy.length().oneMinus().max(0).pow(2.4), on_.x.mul(on_.x).oneMinus().mul(on_.y));
    material.colorNode = tint.mul(r.mul(r));
    const object = new THREE.Mesh(ribbon, material); object.frustumCulled = false;
    return { object, data };
  },
  fountains(who, count) {
    const data = Array.from({ length: count }, () => new THREE.Vector4(0, 0, 0, -1)), jet = uniformArray(data, 'vec4'), ribbon = new THREE.InstancedBufferGeometry(), at = [], index = [];
    for (let k = 0; k < JOINTS; k++) { at.push(-1, k, 0, 1, k, 0); if (k) index.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1); }
    ribbon.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); ribbon.setIndex(index); ribbon.setAttribute('who', new THREE.InstancedBufferAttribute(who, 4)); ribbon.instanceCount = who.length / 4;
    const tint = varyingProperty('vec3', 'vTint'), on_ = varyingProperty('vec3', 'vAt'), rise = varyingProperty('float', 'vRise'), P = cameraProjectionMatrix, V = cameraViewMatrix, dice = (a, b) => fract(a.mul(127.1).add(float(b).mul(311.7)).sin().mul(4375.85));
    const material = onTop(new THREE.MeshBasicNodeMaterial({ ...glowing, side: THREE.DoubleSide, fog: false }));
    material.vertexNode = Fn(() => {
      const Q = attribute('who', 'vec4'), A = jet.element(int(Q.x)).toVar(), t = A.w, side = positionGeometry.x, v = positionGeometry.y.div(JOINTS - 1).toVar(), p = A.xyz.toVar(), out = vec4(0, 0, 2, 1).toVar();
      on_.assign(vec3(side, v, Q.w)); tint.assign(vec3(0)); rise.assign(t.mul(2.6).add(Q.y.mul(9)));
      const lit = smoothstep(0, 0.12, t).mul(smoothstep(BURN - 0.5, BURN, t).oneMinus()).mul(t.mul(41).add(Q.y.mul(40)).sin().mul(0.12).add(0.88)).toVar();
      If(t.greaterThanEqual(0), () => {
        If(Q.w.greaterThan(1.5), () => {              /* its light on the ground */
          If(lit.greaterThan(0), () => { out.assign(P.mul(V).mul(vec4(p.x.add(side.mul(POOL)), 0.03, p.z.add(v.mul(2).sub(1).mul(POOL)), 1))); tint.assign(vec3(...BODY).mul(0.03).mul(lit)); });
        }).ElseIf(Q.w.greaterThan(0.5), () => {       /* the body, a leaf of light that turns to the camera */
          If(lit.greaterThan(0), () => {
            const to = cameraPosition.sub(p).toVar(); p.addAssign(vec3(to.z, 0, to.x.negate()).normalize().mul(side).mul(0.85)); p.y.addAssign(v.mul(TALL).mul(exp(t.mul(-8)).oneMinus()).mul(Q.y.mul(0.16).add(0.92)));
            tint.assign(vec3(...BODY).mul(lit)); out.assign(P.mul(V).mul(vec4(p, 1)));
          });
        }).Else(() => {                               /* a spark flies again and again, every time another way */
          const life = Q.y.mul(Q.y).mul(0.9).add(0.7).toVar(), turn = t.div(life).add(Q.z.mul(7)).toVar(), cycle = turn.floor().toVar(), age = turn.sub(cycle).mul(life).toVar(), born = t.sub(age);
          If(born.greaterThanEqual(0).and(born.lessThanEqual(BURN)), () => {
            const a1 = dice(Q.y, cycle).mul(6.2832).toVar(), spread = dice(Q.z, cycle.add(3)).sqrt().mul(0.21).toVar(), reach = dice(Q.y.add(2), cycle).mul(0.5).add(0.7).mul(TALL).toVar(), a = age.sub(v.mul(age.min(0.09))).toVar(), slow = exp(a.mul(-4.2)).toVar();
            const d = vec3(a1.cos().mul(spread), 1, a1.sin().mul(spread)).toVar(), go = d.mul(reach).mul(4.2).mul(slow).toVar(); p.addAssign(d.mul(reach).mul(slow.oneMinus())); p.y.assign(p.y.sub(a.sub(slow.oneMinus().div(4.2)).mul(2.6)).max(0.02)); go.y.subAssign(slow.oneMinus().mul(2.6));
            const left = age.div(life).oneMinus().max(0).toVar(), blink = smoothstep(0.35, 0.7, left).oneMinus().mul(0.8).mul(t.mul(47).add(Q.z.mul(60)).sin().mul(0.5).add(0.5)).oneMinus();
            tint.assign(vec3(...GOLD).mul(left.pow(0.7).mul(smoothstep(0, 0.1, age)).mul(v.oneMinus().max(0).pow(1.3)).mul(blink).mul(Q.z.add(0.5))));
            const c = V.mul(vec4(p, 1)).xyz.toVar(), w = V.mul(vec4(go, 0)).xyz.toVar(), wide = c.z.negate().mul(THIN * 0.6).div(P.element(1).element(1)).max(0.012), way = w.xy.div(c.z).sub(c.xy.mul(w.z).div(c.z.mul(c.z))).toVar(); way.assign(select(way.length().greaterThan(1e-6), way.normalize(), vec2(0, 1)));
            c.xy.addAssign(vec2(way.y.negate(), way.x).mul(side).mul(wide)); out.assign(P.mul(vec4(c, 1)));
          });
        });
      });
      return out;
    })();
    const x = on_.x, y = on_.y, round = vec2(x, y.mul(2).sub(1)).length().oneMinus().max(0), slim = x.div(mix(0.1, 0.62, smoothstep(0, 0.6, y)).mul(smoothstep(0.6, 1, y).mul(0.75).oneMinus())),
      ray = slim.mul(9).add(rise.mul(1.7).sin().mul(3)).sin().mul(slim.mul(17).sub(rise.mul(3)).add(y.mul(4)).sin()).mul(0.5).add(0.5),
      leaf = exp(slim.mul(slim).mul(-2.5)).mul(smoothstep(0.3, 1, y).oneMinus()).mul(smoothstep(0.8, 1, x.abs()).oneMinus()).mul(mix(1, ray.mul(1.3), smoothstep(0.1, 0.7, y)));
    material.colorNode = tint.mul(select(on_.z.greaterThan(1.5), round.mul(round), select(on_.z.greaterThan(0.5), leaf, x.mul(x).oneMinus())));
    const object = new THREE.Mesh(ribbon, material); object.frustumCulled = false;
    return { object, data };
  },
  haze(n) {
    const place = new Float32Array(n * 4), look = new Float32Array(n * 4), tone = new Float32Array(n * 4), at = [place, look, tone].map(a => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)), [P, K, C] = at.map(a => instancedBufferAttribute(a)), cloud = puffPicture();
    const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false }), look_ = varying(K), r = uv().sub(0.5).mul(2).length();
    material.positionNode = P.xyz; material.scaleNode = P.w; material.rotationNode = K.x;
    const a = texture(cloud, uv().mul(0.5).add(look_.z.mul(7))).r, b = texture(cloud, uv().mul(1.2).sub(look_.z.mul(3))).r, wisps = smoothstep(0.3, 0.75, a.mul(0.6).add(b.mul(0.4)).add(r.oneMinus().mul(0.3)).sub(0.1));
    material.opacityNode = smoothstep(0, 1, r).oneMinus().mul(wisps).mul(look_.y);
    material.colorNode = varying(C).rgb.mul(0.8).add(vec3(...NIGHT).mul(LEVEL * 1.3)).mul(b.mul(0.8).add(0.6));
    const object = new THREE.Sprite(material); object.count = n; object.frustumCulled = false;
    return { object, place, look, tone, touch() { for (const a of at) a.needsUpdate = true; } };
  },
  /* WebGPU draws real points one pixel wide. Glowing ones (sparks) are instanced sprites here; the others (people in the
     stand) are small solid bodies, which take light and have the exact motion the temporal effects need */
  points({ positions, colors, size, color = 0xffffff, opacity = 1, additive = false }) {
    const n = positions.length / 3;
    if (!additive) {
      const material = colors ? new THREE.MeshStandardMaterial({ roughness: 0.9 }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(4) }), r = colors ? 0.36 : 0.09;   /* a camera flash is small and bright */
      const object = new THREE.InstancedMesh(new THREE.CapsuleGeometry(size * r, size * r * 2, 2, 6), material, n), m = new THREE.Matrix4(), c = new THREE.Color(), grey = new THREE.Color();
      object.frustumCulled = false;
      const touch = () => { for (let i = 0; i < n; i++) object.setMatrixAt(i, m.makeTranslation(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])); object.instanceMatrix.needsUpdate = true; };
      touch();
      if (colors) for (let i = 0; i < n; i++) { c.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]); object.setColorAt(i, c.lerp(grey.setScalar(c.g), 0.35).multiplyScalar(0.7)); }   /* the colours are made for unlit points */
      return { object, material, touch };
    }
    const material = new THREE.PointsNodeMaterial({ size, color, opacity, fog: false, ...glowing });
    const at = [positions, colors].filter(Boolean).map(a => new THREE.InstancedBufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
    material.positionNode = instancedBufferAttribute(at[0]);
    if (colors) material.colorNode = instancedBufferAttribute(at[1]);
    const object = new THREE.Sprite(material); object.count = n; object.frustumCulled = false;
    return { object, material, touch() { for (const a of at) a.needsUpdate = true; } };
  }
};

import * as THREE from 'three';
import { V3, clamp } from './util.js';

/* ---------- effects: airflow, speed streaks, sparks, light trail, beacon ---------- */
export function buildEffects(scene, carRoot, TR, T, rnd, air) {
  const { N, R, nrm, cum, L } = TR;
  const { glowT } = T;
  const flowMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float u; varying float vU; void main(){ vU = u; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uT; uniform float uA; varying float vU; void main(){ float d = fract(vU * 5.0 - uT); float a = smoothstep(0.0, 0.08, d) * (1.0 - d) * (1.0 - d); a *= smoothstep(0.0, 0.08, vU) * smoothstep(1.0, 0.85, vU); gl_FragColor = vec4(vec3(0.55, 0.85, 1.6) * 1.6, a * uA); }'
  });
  const flowGroup = new THREE.Group(); carRoot.add(flowGroup);
  {
    const lines = [];
    for (const z of [0, 0.22, -0.22]) lines.push([[4.5, 0.34], [2.8, 0.36], [1.9, 0.58 - Math.abs(z) * 0.2], [0.6, 0.78 - Math.abs(z) * 0.3], [-0.2, z ? air.top - 0.22 : air.top], [-0.9, z ? air.top - 0.28 : air.top - 0.08], [-2.1, 1.05], [-2.7, 1.3], [-4.6, 1.75]].map(p => [p[0], p[1], z]));
    for (const sg of [1, -1]) {
      lines.push([[4.5, 0.24, 0.62], [1.2, 0.34, 0.66], [0.45, 0.6, 0.62], [-0.5, 0.58, 0.58], [-1.5, 0.38, 0.45], [-2.4, 0.45, 0.4], [-4.6, 0.7, 0.42]].map(p => [p[0], p[1], p[2] * sg]));
      lines.push([[4.5, 0.12, 0.4], [1.4, 0.05, 0.42], [-1.0, 0.04, 0.45], [-1.95, 0.14, 0.4], [-3.6, 0.55, 0.38], [-4.6, 0.8, 0.36]].map(p => [p[0], p[1], p[2] * sg]));
      lines.push([[4.5, 0.45, 1.0], [1.8, 0.5, 1.02], [0, 0.42, 1.0], [-2.0, 0.5, 0.95], [-4.6, 0.55, 0.92]].map(p => [p[0], p[1], p[2] * sg]));
      const vt = [], vt2 = [];
      for (let k = 0; k <= 60; k++) { const t = k / 60, a = t * Math.PI * 9; vt.push([2.8 - t * 7.4, 0.2 + Math.sin(a) * 0.1 * t + t * 0.08, sg * (0.95 + Math.cos(a) * 0.1 * t + t * 0.08)]); vt2.push([air.tip[0] - t * 3.6, air.tip[1] + Math.sin(a) * 0.12 * t + t * 0.18, sg * (air.tip[2] + Math.cos(a) * 0.12 * t)]); }
      lines.push(vt, vt2);
    }
    for (const ln of lines) {
      const curve = new THREE.CatmullRomCurve3(ln.map(p => new V3(...p))), n = 90, pos = new Float32Array(n * 3), u = new Float32Array(n);
      curve.getSpacedPoints(n - 1).forEach((p, k) => { pos.set([p.x, p.y, p.z], k * 3); u[k] = k / (n - 1); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('u', new THREE.BufferAttribute(u, 1));
      const line = new THREE.Line(g, flowMat); line.frustumCulled = false; flowGroup.add(line);
    }
  }
  const streakN = 160, streakPos = new Float32Array(streakN * 6), streakSeed = [];
  for (let k = 0; k < streakN; k++) { let z; do { z = (rnd() - 0.5) * 22; } while (Math.abs(z) < 2.4); streakSeed.push([rnd() * 70 - 30, 0.1 + rnd() ** 2 * 2.4, z]); }
  const streakG = new THREE.BufferGeometry(); streakG.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const streakM = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const streaks = new THREE.LineSegments(streakG, streakM); streaks.frustumCulled = false; carRoot.add(streaks);
  const SPN = 500, spPos = new Float32Array(SPN * 3), spCol = new Float32Array(SPN * 3), spVel = new Float32Array(SPN * 3), spLife = new Float32Array(SPN);
  const spG = new THREE.BufferGeometry(); spG.setAttribute('position', new THREE.BufferAttribute(spPos, 3)); spG.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
  const sparks = new THREE.Points(spG, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  let spNext = 0, spAcc = 0;
  /* max(vD, 0): with multisampling vD can be extrapolated below zero at triangle edges, and exp() would blow up */
  const trailMat = new THREE.ShaderMaterial({
    uniforms: { uS: { value: 0 }, uL: { value: L }, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float sv; uniform float uS; uniform float uL; varying float vD; void main(){ vD = mod(uS - sv + uL, uL); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uA; varying float vD; void main(){ float d = max(vD, 0.0); float a = exp(-d / 900.0) * uA; vec3 c = mix(vec3(3.0, 0.25, 0.12), vec3(4.0, 3.4, 3.0), exp(-d / 50.0)); gl_FragColor = vec4(c, a); }'
  });
  {
    const pos = new Float32Array((N + 1) * 6), sv = new Float32Array((N + 1) * 2), idx = [];
    for (let k = 0; k <= N; k++) {
      const i = k % N, p = R[i], n = nrm[i];
      pos.set([p[0] - n[0] * 3.5, 0.5, -(p[1] - n[1] * 3.5), p[0] + n[0] * 3.5, 0.5, -(p[1] + n[1] * 3.5)], k * 6);
      sv.set([cum[k], cum[k]], k * 2);
      if (k) { const q = (k - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sv', new THREE.BufferAttribute(sv, 1)); g.setIndex(idx);
    const trail = new THREE.Mesh(g, trailMat); trail.frustumCulled = false; scene.add(trail);
  }
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: new THREE.Color(3, 1.2, 0.9), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  beacon.scale.set(40, 40, 1); beacon.position.y = 2; carRoot.add(beacon);

  /* per frame. w: chapter weights (1 when the chapter is on screen), Fw: the car's forward direction */
  const tmpV = new V3();
  function update(dt, t, car, w, Fw) {
    const { wLaunch, wStr, wCor, wEra, wOnb } = w;
    /* speed streaks */
    const sOp = (wStr * 0.32 + wOnb * 0.22 + wLaunch * 0.15) * clamp((car.v - 25) / 50, 0, 1);
    streakM.opacity = sOp; streaks.visible = sOp > 0.01;
    if (streaks.visible) {
      const len = car.v * 0.035;
      streakSeed.forEach((s, k) => { s[0] -= car.v * dt; if (s[0] < -30) s[0] += 70; streakPos.set([s[0], s[1], s[2], s[0] + len, s[1], s[2]], k * 6); });
      streakG.attributes.position.needsUpdate = true;
    }
    /* sparks from the skid blocks */
    const rate = car.v > 72 ? (20 + wStr * 520) * (Math.sin(t * 7.3) + Math.sin(t * 3.1) > 0.4 ? 1 : 0.15) : 0;
    spAcc += rate * dt;
    while (spAcc >= 1) {
      spAcc -= 1;
      const k = spNext; spNext = (spNext + 1) % SPN;
      tmpV.set(-1.2 - Math.random() * 0.6, 0.02, (Math.random() - 0.5) * 0.5).applyMatrix4(carRoot.matrixWorld);
      spPos.set([tmpV.x, tmpV.y, tmpV.z], k * 3);
      const sp = car.v * (0.55 + Math.random() * 0.3);
      spVel.set([Fw.x * sp + (Math.random() - 0.5) * 3, 0.6 + Math.random() * 2.6, Fw.z * sp + (Math.random() - 0.5) * 3], k * 3);
      spLife[k] = 0.25 + Math.random() * 0.35;
    }
    for (let k = 0; k < SPN; k++) {
      if (spLife[k] <= 0) { spCol[k * 3] = spCol[k * 3 + 1] = spCol[k * 3 + 2] = 0; continue; }
      spLife[k] -= dt;
      spVel[k * 3] *= 1 - dt * 2.5; spVel[k * 3 + 2] *= 1 - dt * 2.5; spVel[k * 3 + 1] -= 9.8 * dt;
      spPos[k * 3] += spVel[k * 3] * dt; spPos[k * 3 + 1] = Math.max(0.01, spPos[k * 3 + 1] + spVel[k * 3 + 1] * dt); spPos[k * 3 + 2] += spVel[k * 3 + 2] * dt;
      const b = clamp(spLife[k] * 5, 0, 1) * 3;
      spCol.set([b * 1.6, b * 0.75, b * 0.25], k * 3);
    }
    spG.attributes.position.needsUpdate = true; spG.attributes.color.needsUpdate = true;
    /* airflow, light trail, beacon (the x-ray view is driven from index.js) */
    flowMat.uniforms.uA.value = wCor; flowGroup.visible = wCor > 0.01;
    flowMat.uniforms.uT.value += dt * (0.4 + car.v / 45);
    trailMat.uniforms.uS.value = car.s; trailMat.uniforms.uA.value = wEra;
    beacon.material.opacity = wEra; beacon.visible = wEra > 0.01;
  }
  return { update };
}

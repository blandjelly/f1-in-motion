import * as THREE from 'three';
import { V3, clamp, sstep } from './util.js';

/* ---------- effects: airflow, speed streaks, sparks, light trail, beacon ---------- */
export function buildEffects(scene, camera, carRoot, TR, T, rnd, air, kit) {
  const { N, R, nrm, cum, L } = TR;
  const { glowT } = T;
  const flow = kit.flow();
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
    /* one mesh of thin ribbons, which the shader turns to the camera */
    const n = 120, pos = [], along = [], u = [], side = [], idx = [];
    for (const ln of lines) {
      const at = new THREE.CatmullRomCurve3(ln.map(p => new V3(...p))).getSpacedPoints(n - 1), way = new V3();
      at.forEach((p, k) => {
        way.subVectors(at[Math.min(k + 1, n - 1)], at[Math.max(k - 1, 0)]).normalize();
        for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); along.push(way.x, way.y, way.z); u.push(k / (n - 1)); side.push(s); }
        const a = side.length - 2; if (k < n - 1) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      });
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    for (const [name, a, size] of [['position', pos, 3], ['along', along, 3], ['u', u, 1], ['side', side, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
    const ribbons = new THREE.Mesh(g, flow.material); ribbons.frustumCulled = false; flowGroup.add(ribbons);
  }
  const streakN = 160, streakPos = new Float32Array(streakN * 6), streakSeed = [];
  for (let k = 0; k < streakN; k++) { let z; do { z = (rnd() - 0.5) * 22; } while (Math.abs(z) < 2.4); streakSeed.push([rnd() * 70 - 30, 0.1 + rnd() ** 2 * 2.4, z]); }
  const streakG = new THREE.BufferGeometry(); streakG.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const streakM = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const streaks = new THREE.LineSegments(streakG, streakM); streaks.frustumCulled = false; carRoot.add(streaks);
  /* sparks: thin strips turned to the camera, each as long as the way it flies during the exposure. Hot ones are almost white, then they cool to orange
     and dark red. Never enough blue for the rays of the glare, which belong to the lamps */
  const SPN = 900, WIDE = 0.004, tailTime = () => (kit.speedLines === 1 ? 1 / 60 : 1 / 160);   /* half the width in metres; with motion blur the picture adds the rest of the length */
  const HOT = [[0.5, 0.03, 0.005], [4.5, 1.1, 0.12], [9, 5.2, 1.9]];
  const spPos = new Float32Array(SPN * 3), spVel = new Float32Array(SPN * 3), spLife = new Float32Array(SPN), spAge = new Float32Array(SPN), spAt = new Float32Array(SPN * 12), spCol = new Float32Array(SPN * 12);
  const sparkG = new THREE.BufferGeometry(), sparkUv = new Float32Array(SPN * 8), sparkIx = [];
  for (let k = 0; k < SPN; k++) { sparkUv.set([0, 0, 0, 1, 1, 0, 1, 1], k * 8); sparkIx.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4 + 1, k * 4 + 2, k * 4 + 3); }
  sparkG.setAttribute('position', new THREE.BufferAttribute(spAt, 3).setUsage(THREE.DynamicDrawUsage)); sparkG.setAttribute('color', new THREE.BufferAttribute(spCol, 3).setUsage(THREE.DynamicDrawUsage));
  sparkG.setAttribute('uv', new THREE.BufferAttribute(sparkUv, 2)); sparkG.setIndex(sparkIx);
  const strip = document.createElement('canvas'), stripG = strip.getContext('2d'), stripD = stripG.createImageData(32, 16); strip.width = 32; strip.height = 16;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) { const v = 255 * Math.min(1, (32 - x) / 26) * Math.sin(Math.PI * (y + 0.5) / 16); stripD.data.set([v, v, v, 255], (y * 32 + x) * 4); }   /* bright in front, soft at the sides, fading to the tail */
  stripG.putImageData(stripD, 0, 0);
  const sparks = new THREE.Mesh(sparkG, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(strip), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  let spNext = 0, spAcc = 0;
  const lightTrail = kit.trail(L);
  let trail, flowT = 0;
  {
    const pos = new Float32Array((N + 1) * 6), sv = new Float32Array((N + 1) * 2), idx = [];
    for (let k = 0; k <= N; k++) {
      const i = k % N, p = R[i], n = nrm[i];
      pos.set([p[0] - n[0] * 3.5, 0.5, -(p[1] - n[1] * 3.5), p[0] + n[0] * 3.5, 0.5, -(p[1] + n[1] * 3.5)], k * 6);
      sv.set([cum[k], cum[k]], k * 2);
      if (k) { const q = (k - 1) * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sv', new THREE.BufferAttribute(sv, 1)); g.setIndex(idx);
    trail = new THREE.Mesh(g, lightTrail.material); trail.frustumCulled = false; scene.add(trail);
  }
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: new THREE.Color(3, 1.2, 0.9), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  beacon.scale.set(40, 40, 1); beacon.position.y = 2; carRoot.add(beacon);

  /* per frame. w: chapter weights (1 when the chapter is on screen), Fw: the car's forward direction */
  const tmpV = new V3(), tail = new V3(), side = new V3();
  function update(dt, t, car, w, Fw) {
    const { wLaunch, wStr, wCor, wEra, wOnb } = w;
    /* speed streaks */
    const sOp = (wStr * 0.32 + wOnb * 0.22 + wLaunch * 0.15) * kit.speedLines * clamp((car.v - 25) / 50, 0, 1);
    streakM.opacity = sOp; streaks.visible = sOp > 0.01;
    if (streaks.visible) {
      const len = car.v * 0.035;
      streakSeed.forEach((s, k) => { s[0] -= car.v * dt; if (s[0] < -30) s[0] += 70; streakPos.set([s[0], s[1], s[2], s[0] + len, s[1], s[2]], k * 6); });
      streakG.attributes.position.needsUpdate = true;
    }
    /* sparks from the skid blocks */
    const rate = car.v > 72 ? (30 + wStr * 900) * (Math.sin(t * 7.3) + Math.sin(t * 3.1) > 0.4 ? 1 : 0.12) : 0;
    spAcc += rate * dt;
    while (spAcc >= 1) {
      spAcc -= 1;
      const k = spNext; spNext = (spNext + 1) % SPN;
      tmpV.set(-1.2 - Math.random() * 0.6, 0.02, (Math.random() - 0.5) * 0.5).applyMatrix4(carRoot.matrixWorld);
      spPos.set([tmpV.x, tmpV.y, tmpV.z], k * 3);
      const sp = car.v * (0.5 + Math.random() * 0.4), wild = Math.random() ** 3;   /* a few fly high and far */
      spVel.set([Fw.x * sp + (Math.random() - 0.5) * (2 + wild * 5), 0.3 + Math.random() * 1.6 + wild * 3.5, Fw.z * sp + (Math.random() - 0.5) * (2 + wild * 5)], k * 3);
      spLife[k] = spAge[k] = 0.18 + Math.random() ** 2 * 0.7;
    }
    let any = false; const shown = tailTime();
    for (let k = 0; k < SPN; k++) {
      if (spLife[k] <= 0) continue;
      any = true; spLife[k] -= dt;
      const i = k * 3, slow = 1 - Math.min(0.5, dt * 1.8);
      spVel[i] *= slow; spVel[i + 2] *= slow; spVel[i + 1] -= 9.8 * dt;
      for (let j = 0; j < 3; j++) spPos[i + j] += spVel[i + j] * dt;
      if (spPos[i + 1] < 0.012) { spPos[i + 1] = 0.012; spVel[i + 1] = Math.abs(spVel[i + 1]) * 0.45; }   /* it bounces */
      /* the tail: where the spark was, as seen from the car, with which the camera travels */
      tail.set(spVel[i] - Fw.x * car.v, spVel[i + 1], spVel[i + 2] - Fw.z * car.v).multiplyScalar(-shown); tmpV.fromArray(spPos, i);
      const d = tmpV.distanceTo(camera.position); side.copy(tmpV).sub(camera.position).cross(tail).setLength(Math.max(WIDE, d * 0.0006));   /* never thinner than a pixel */
      const life = Math.max(0, spLife[k] / spAge[k]), heat = life * 2, c = heat > 1 ? 1 : 0, f = Math.min(1, heat - c), fade = Math.min(1, life * 6);
      for (let j = 0; j < 4; j++) {
        const at = k * 12 + j * 3, back = j > 1 ? 1 : 0, s = j % 2 ? 1 : -1;
        spAt[at] = tmpV.x + tail.x * back + side.x * s; spAt[at + 1] = Math.max(0.006, tmpV.y + tail.y * back + side.y * s); spAt[at + 2] = tmpV.z + tail.z * back + side.z * s;
        for (let q = 0; q < 3; q++) spCol[at + q] = (HOT[c][q] + (HOT[c + 1][q] - HOT[c][q]) * f) * fade;
      }
    }
    if (any) sparkG.attributes.position.needsUpdate = sparkG.attributes.color.needsUpdate = true;
    sparks.visible = any || !window.F1.ready3d;   /* its shader is built while the page loads */
    /* airflow, light trail, beacon (the x-ray view is driven from world.js) */
    flowT += dt * (0.4 + car.v / 45);
    flow.set(flowT, wCor); flowGroup.visible = wCor > 0.01;
    lightTrail.set(car.s, wEra); trail.visible = wEra > 0.01;
    const far = sstep(0.45, 1, wEra);   /* the marker is for the overview: from close by it would fill the picture */
    beacon.material.opacity = far; beacon.visible = far > 0.01;
  }
  return { update };
}

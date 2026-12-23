import * as THREE from 'three';
import { V3, W3, clamp, lerp, sstep } from './util.js';
import { CAMERA as PIT } from './pit-layout.js';

/* ---------- camera rig: one pose per chapter, blended while scrolling ---------- */
export function createCameraRig(camera, TR, car, mainCar, pit, F1) {
  const { C } = TR;
  const { BOX, BOXF, BOXL } = pit;
  const bbC = C.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  const span = Math.max(bbC[2] - bbC[0], bbC[3] - bbC[1]), ccx = (bbC[0] + bbC[2]) / 2, ccy = (bbC[1] + bbC[3]) / 2;
  const OVER = { p: W3(ccx, ccy - span * 1.3, span * 0.98), t: W3(ccx, ccy + span * 0.02, 0) };
  /* the Eras overview: pull back and shift so the whole circuit sits in the space left of the wide panel */
  const ERA = { p: OVER.p.clone(), sh: 0.23, sv: 0 };
  function fitEras() {
    const Wd = innerWidth, Hd = innerHeight, pan = document.querySelector('#eras .pan');
    const free = clamp(((pan ? pan.getBoundingClientRect().left : Wd * 0.55) - 20) / Wd, 0.3, 0.75);
    const top = 70 * (F1.uiS || 1) / Hd, cam = new THREE.PerspectiveCamera(45, Wd / Hd, 1, 1e5), v = new V3(), dir = OVER.p.clone().sub(OVER.t);
    const pts = C.filter((_, i) => i % 12 === 0);
    let k = 1, box = null;
    for (let it = 0; it < 5; it++) {
      cam.position.copy(OVER.t).addScaledVector(dir, k); cam.lookAt(OVER.t); cam.updateMatrixWorld();
      box = [1, 1, 0, 0];
      for (const q of pts) { v.copy(W3(q[0], q[1], 0)).project(cam); const x = (v.x + 1) / 2, y = (1 - v.y) / 2; box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]; }
      k *= Math.max((box[2] - box[0]) / (free * 0.86), (box[3] - box[1]) / ((1 - top) * 0.8), 0.6);
    }
    ERA.p.copy(OVER.t).addScaledVector(dir, k);
    ERA.sh = (box[0] + box[2]) / 2 - free / 2;
    ERA.sv = (box[1] + box[3]) / 2 - (top + 1) / 2;
  }
  const P = new V3(), Fw = new V3(), Lw = new V3(), Up = new V3(0, 1, 0);
  const rel = (o, f, l, u) => o.copy(P).addScaledVector(Fw, f).addScaledVector(Lw, l).addScaledVector(Up, u);
  const heroSave = new V3();
  let heroOk = false;
  function pose(k, o, t) {
    o.sh = 0.17; o.sv = 0;
    switch (k) {
      case 0: {
        const sw = Math.sin(t * 0.25) * 0.6;
        const short = innerHeight <= 720, m = short ? 1.14 : 1, shG = short ? 0.19 : 0.17;
        if (car.mode === 'grid') { rel(o.p, 5.9 * m, (-3.7 + sw) * m, 1.1 * m); o.sh = shG; rel(o.t, 0.2, 0.25, 0.42); o.fov = 40; heroSave.copy(o.p); heroOk = true; }
        else { const k2 = sstep(0.8, 3.8, car.t); rel(o.p, -7.4, 1.2, 2.0); if (heroOk) o.p.lerpVectors(heroSave, o.p, k2); rel(o.t, lerp(0.2, 5, k2), 0, lerp(0.42, 0.6, k2)); o.fov = lerp(40, 50, k2); o.sh = lerp(shG, 0.17, k2); }
        break;
      }
      case 1: rel(o.p, 0.2, -8.8, 1.1); rel(o.t, 0.05, 0, 0.45); o.fov = 40; break;
      case 2: rel(o.p, -5.6, 0, 1.18); rel(o.t, 8, 0, 0.8); o.fov = 62; break;
      case 3: rel(o.p, 6.4, 2.6, 0.55); rel(o.t, -0.2, 0, 0.35); o.fov = 38; break;
      case 4: rel(o.p, -8.2, 0, 5.4); rel(o.t, 5, 0, 0.2); o.fov = 50; o.sv = 0.1; break;
      case 5: rel(o.p, 0.4, -6.4, 2.7); rel(o.t, -0.5, 0, 0.4); o.fov = 38; break;
      case 6: for (const v of ['p', 't']) o[v].copy(BOX).addScaledVector(BOXF, PIT[v][0]).addScaledVector(BOXL, -PIT[v][2]).setY(PIT[v][1]); o.fov = PIT.fov; o.sh = PIT.shift; break;
      case 7: o.p.copy(ERA.p); o.t.copy(OVER.t); o.fov = 45; o.sh = ERA.sh; o.sv = ERA.sv; break;
      case 8: mainCar.body.updateMatrixWorld(); o.p.set(...mainCar.onboard.p); mainCar.body.localToWorld(o.p); o.t.set(...mainCar.onboard.t); mainCar.body.localToWorld(o.t); o.fov = 72; break;
      default: { const a = t * 0.16; o.p.copy(P).addScaledVector(Fw, Math.cos(a) * 12).addScaledVector(Lw, Math.sin(a) * 12).addScaledVector(Up, 4.2); rel(o.t, 0, 0, 0.5); o.fov = 38; }
    }
  }
  const PA = { p: new V3(), t: new V3(), fov: 50, sh: 0.17, sv: 0 }, PB = { p: new V3(), t: new V3(), fov: 50, sh: 0.17, sv: 0 };

  /* per frame: place the camera between the poses of the chapters around scroll position ps (0..n-1);
     sides[k] is -1/1 for a panel on the left/right, so the car is shifted to the other side */
  function update(ps, n, sides, t, shake) {   /* shake: 0..1, camera vibration at speed */
    const i = Math.min(Math.floor(ps), n - 1), f = sstep(0.15, 0.85, ps - i);
    pose(i, PA, t);
    let offX = sides[i] * PA.sh, offY = PA.sv;
    if (f > 0.0001 && i + 1 < n) { pose(i + 1, PB, t); PA.p.lerp(PB.p, f); PA.t.lerp(PB.t, f); PA.fov = lerp(PA.fov, PB.fov, f); offX = lerp(offX, sides[i + 1] * PB.sh, f); offY = lerp(offY, PB.sv, f); }
    /* test shots: F1.shot = { p: [x, y, z], t: [x, y, z], fov } in car axes (nose +x) replaces the chapter's camera */
    const shot = F1.shot;
    if (shot) { rel(PA.p, shot.p[0], -shot.p[2], shot.p[1]); rel(PA.t, shot.t[0], -shot.t[2], shot.t[1]); PA.fov = shot.fov || 35; offX = offY = 0; }
    camera.position.copy(PA.p);
    camera.position.y += (Math.sin(t * 37) * 0.012 + Math.sin(t * 23.7) * 0.009) * shake;
    camera.position.addScaledVector(Lw, Math.sin(t * 29.3) * 0.008 * shake);
    camera.lookAt(PA.t);
    camera.fov = PA.fov;
    camera.near = clamp(PA.p.distanceTo(PA.t) * 0.004, 0.08, 40);
    const Wd = innerWidth, Hd = innerHeight;
    camera.setViewOffset(Wd, Hd, offX * Wd, offY * Hd, Wd, Hd);
  }
  return { P, Fw, Lw, fitEras, update };
}

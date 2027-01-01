import * as THREE from 'three';
import { V3, W3, clamp, lerp, sstep } from './util.js';
import { CAMERA as PIT } from './pit-layout.js';
import { SHIFT, SHOTS } from './shots.js';
import { endingShots } from './ending-shots.js';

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
  const still = (o, { p, t, fov }) => { rel(o.p, ...p); rel(o.t, ...t); o.fov = fov; };
  const heroSave = new V3();
  let heroOk = false;
  /* Pit stop, told by the car: the camera waits at the box and pans with the car coming down the lane, rises over the crew for
     the stop, then goes after the car as it leaves and stays behind it, also on the track */
  const inBox = (o, [x, y, z]) => o.copy(BOX).addScaledVector(BOXF, x).addScaledVector(BOXL, -z).setY(y);
  const chase = o => { rel(o.p, -8.2, 1.4, 2.3); rel(o.t, 7, 0, 0.7); };
  const Q = { p: new V3(), t: new V3() }, rig = { follow: 1 };
  function pitShot(o) {
    const s = F1.pit, rise = sstep(-30, -4, s.d), go = rig.follow = s.on || s.gone < 10 ? sstep(0.3, 3.6, s.gone) : 1;
    o.sh = PIT.shift;
    chase(o); o.fov = 50;
    if (go === 1) return;
    inBox(Q.p, PIT.wait).lerp(inBox(Q.t, PIT.p), rise);
    const near = clamp(2 * Math.atan(2.6 / Q.p.distanceTo(P)) * 180 / Math.PI, 9, PIT.fov);   /* a long lens while the car is far away */
    o.p.lerpVectors(Q.p, o.p, go);
    inBox(Q.t, PIT.t); rel(Q.p, 0, 0, 0.5).lerp(Q.t, sstep(-10, -0.5, s.d));
    o.t.lerpVectors(Q.p, o.t, sstep(0, 1.8, s.gone));
    o.fov = lerp(lerp(near, PIT.fov, rise), 50, go);
  }
  /* From the car to the overview and back: the distance grows by the same factor in every step, so the car stays in the picture
     until it is small, and the camera climbs over the buildings before it turns */
  const da = new V3(), db = new V3();
  function crane(a, b, f) {
    a.t.lerp(P, sstep(0, 0.35, f));
    const A = da.copy(a.p).sub(a.t).length(), B = db.copy(b.p).sub(b.t).length(), D = A * (B / A) ** f;
    da.divideScalar(A).lerp(db.divideScalar(B), f).addScaledVector(Up, 0.9 * Math.sin(Math.PI * f ** 0.75)).normalize();
    a.t.lerp(b.t, (D - A) / (B - A)); a.p.copy(a.t).addScaledVector(da, D);
  }
  /* Between two shots that travel with the car: around it, never through it. The angle, the distance and the height change separately, and at
     the car's side the way is narrower than a circle, so that the camera keeps clear of the walls. Returns how far it goes round, 0..1 */
  function around(a, b, f) {
    const at = p => { da.copy(p).sub(P); return [da.dot(Fw), da.dot(Lw), da.y]; }, [f0, l0, h0] = at(a), [f1, l1, h1] = at(b);
    const a0 = Math.atan2(l0, f0), turn = Math.atan2(l1, f1) - a0, by = Math.atan2(Math.sin(turn), Math.cos(turn)), ang = a0 + by * f, far = Math.abs(by) / Math.PI;
    const d = lerp(Math.hypot(f0, l0), Math.hypot(f1, l1), f) * (1 - 0.3 * Math.sin(Math.PI * f) * far);
    rel(a, Math.cos(ang) * d, Math.sin(ang) * d, lerp(h0, h1, f));
    return far;
  }
  /* Into the cockpit and out of it: first around the car to a place behind and above it, then forward over the engine cover (f from 0, outside, to 1) */
  const VIA = { p: new V3(), t: new V3() };
  function cockpit(out, eye, f) {
    const g = sstep(0, 0.68, f), k = sstep(0.36, 1, f);
    rel(VIA.p, -5, 0, 2.5).lerp(eye.p, k); rel(VIA.t, 6, 0, 0.8).lerp(eye.t, k);
    around(out.p, VIA.p, g); out.t.lerp(VIA.t, g);
  }
  const finish = endingShots({ TR, F1, P, rel, around, mainCar });
  function pose(id, o, t) {
    o.sh = SHIFT; o.sv = 0;
    switch (id) {
      case 'start': case 'tunnel': {   /* seen only without the garage and the wind tunnel (rooms.js), and on the way from there to the cockpit */
        const { p, t: aim, fov } = SHOTS.start, sw = Math.sin(t * 0.25) * 0.6;
        const short = innerHeight <= 720, m = short ? 1.14 : 1, shG = short ? 0.19 : 0.17;
        if (car.mode === 'grid') { rel(o.p, p[0] * m, (p[1] + sw) * m, p[2] * m); o.sh = shG; rel(o.t, ...aim); o.fov = fov; heroSave.copy(o.p); heroOk = true; }
        else { const k2 = sstep(0.8, 3.8, car.t); rel(o.p, -7.4, 1.2, 2.0); if (heroOk) o.p.lerpVectors(heroSave, o.p, k2); rel(o.t, lerp(aim[0], 5, k2), 0, lerp(aim[2], 0.6, k2)); o.fov = lerp(fov, 50, k2); o.sh = lerp(shG, 0.17, k2); }
        break;
      }
      case 'launch': still(o, SHOTS.launch); break;
      case 'straight': still(o, SHOTS.straight); break;
      case 'braking': still(o, SHOTS.braking); break;
      case 'corners': still(o, SHOTS.corners); o.sv = 0.1; break;
      case 'power': still(o, SHOTS.power); break;
      case 'pit': pitShot(o); break;
      case 'rain': still(o, SHOTS.rain); break;
      case 'eras': o.p.copy(ERA.p); o.t.copy(OVER.t); o.fov = 45; o.sh = ERA.sh; o.sv = ERA.sv; break;
      case 'reflex': mainCar.body.updateMatrixWorld(); o.p.set(...mainCar.onboard.p); mainCar.body.localToWorld(o.p); o.t.set(...mainCar.onboard.t); o.t.y = lerp(SHOTS.reflex.grid, o.t.y, car.mode === 'grid' ? 0 : sstep(0, 2.5, car.t)); mainCar.body.localToWorld(o.t); o.fov = 72; break;
      default: {   /* finish: the ending; without it (while the page loads) around the car */
        if (F1.ending.on) { rig.follow = finish(o); o.sh = SHIFT * o.shift; break; }
        const a = t * 0.16; o.p.copy(P).addScaledVector(Fw, Math.cos(a) * 12).addScaledVector(Lw, Math.sin(a) * 12).addScaledVector(Up, 4.2); rel(o.t, 0, 0, 0.5); o.fov = 38; }
    }
  }
  let cutIn = 0, tLast = 0;
  const PA = { p: new V3(), t: new V3(), fov: 50, sh: 0.17, sv: 0 }, PB = { p: new V3(), t: new V3(), fov: 50, sh: 0.17, sv: 0 };

  /* per frame: place the camera between the poses of the chapters around scroll position ps (0..n-1). ids: the chapters in their order;
     sides[k] is -1/1 for a panel on the left/right, so the car is shifted to the other side */
  function update(ps, { n, ids, sides }, t, shake) {   /* shake: 0..1, camera vibration at speed */
    const i = Math.min(Math.floor(ps), n - 1), id = ids[i], next = ids[i + 1], up = next === 'eras';   /* up: from the car to the overview */
    let f = up || id === 'eras' ? sstep(0.02, 0.98, ps - i) : sstep(0.15, 0.85, ps - i);
    /* once the car is in the pit lane, the picture has cut to it: no way back towards the shot of Power until it is out */
    cutIn = F1.pit.on ? 1 : F1.pit.gone > 100 ? 0 : Math.max(0, cutIn - Math.max(0, t - tLast) / 1.5); tLast = t;
    if (next === 'pit') f = Math.max(f, sstep(0, 1, cutIn));
    /* the way from Eras to Finish is a cut (endingChapter() in ui/scroll.js): until then the camera only begins to come down */
    if (next === 'finish') f = F1.ending.on ? 1 : 0;
    pose(id, PA, t);
    if (next === 'finish' && !f) PA.p.lerp(PA.t, 0.16 * sstep(0, 0.6, ps - i));
    let offX = sides[i] * PA.sh, offY = PA.sv;
    if (f > 0.0001 && i + 1 < n) {
      pose(next, PB, t);
      if (next === 'finish') { PA.p.copy(PB.p); PA.t.copy(PB.t); }
      else if (up) crane(PA, PB, f);
      else if (id === 'eras') { crane(PB, PA, 1 - f); PA.p.copy(PB.p); PA.t.copy(PB.t); }
      else if (next === 'reflex') cockpit(PA, PB, f);
      else if (id === 'reflex') { cockpit(PB, PA, 1 - f); PA.p.copy(PB.p); PA.t.copy(PB.t); }
      else if (next === 'pit' || (id === 'pit' && rig.follow < 1)) { PA.p.lerp(PB.p, f); PA.t.lerp(PB.t, f); }
      else { const far = around(PA.p, PB.p, f); PA.t.lerp(PB.t, f).lerp(rel(Q.t, 0, 0, 0.45), 0.8 * far * Math.sin(Math.PI * f)); }   /* on the way it looks at the car, or the car would leave the picture */
      PA.fov = lerp(PA.fov, PB.fov, f); offX = lerp(offX, sides[i + 1] * PB.sh, f); offY = lerp(offY, PB.sv, f);
    }
    /* test shots: F1.shot = { p: [x, y, z], t: [x, y, z], fov } in car axes (nose +x) replaces the chapter's camera */
    const shot = F1.shot;
    if (shot) { rel(PA.p, shot.p[0], -shot.p[2], shot.p[1]); rel(PA.t, shot.t[0], -shot.t[2], shot.t[1]); PA.fov = shot.fov || 35; offX = shot.sh || 0; offY = 0; }
    camera.position.copy(PA.p);
    camera.position.y += (Math.sin(t * 37) * 0.012 + Math.sin(t * 23.7) * 0.009) * shake;
    camera.position.addScaledVector(Lw, Math.sin(t * 29.3) * 0.008 * shake);
    camera.lookAt(PA.t);
    camera.fov = PA.fov;
    /* the closer the near plane, the coarser the depth far away, and what lies close together there flickers: so it keeps away from the
       camera as far as the car and the ground allow, and is close only in the cockpit, where 0.2 m still cuts nothing off */
    const dx = camera.position.x - P.x, dz = camera.position.z - P.z, f1 = Math.abs(dx * Fw.x + dz * Fw.z), l1 = Math.abs(dx * Lw.x + dz * Lw.z);
    const room = Math.hypot(Math.max(0, f1 - 3.2), Math.max(0, l1 - 1.1), Math.max(0, camera.position.y - 1.25));
    const lens = clamp(0.5 / Math.tan(camera.fov * Math.PI / 360), 1, 5);   /* a long lens sees nothing beside it */
    camera.near = Math.max(clamp(Math.min(room, camera.position.y) * 0.4, 0.2, 0.5) * (room ? lens : 1), Math.min(40, PA.p.distanceTo(PA.t) * 0.004));
    if (shot && shot.near) camera.near = shot.near;
    const Wd = innerWidth, Hd = innerHeight;
    camera.setViewOffset(Wd, Hd, offX * Wd, offY * Hd, Wd, Hd);
  }
  return Object.assign(rig, { P, Fw, Lw, fitEras, update });   /* follow: 0 while the camera of Pit stop stands still, 1 when it travels with the car */
}

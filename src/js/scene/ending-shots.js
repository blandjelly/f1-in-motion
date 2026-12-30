import { V3, W3, clamp, lerp, sstep } from './util.js';
import { onTrack } from './env-layout.js';

/* ---------- the cameras of the ending (Finish) ----------
   On the helmet through the last corner, beside the track while the car crosses the line, behind the car as the fireworks go up, then slowly around its back once it stands.
   rel(o, forwards, left, up) puts o at a place in metres from the car, P is the car, around() leads from one shot to another around it (camera.js) */
const PARKED = 4.6, OVER = 3.4;             /* seconds after the line: the last shot begins, and the time it takes to get there */
const STAND = { s: 44, o: -9.2, y: 1.5 };   /* the camera beside the track behind the line */
export function endingShots({ TR, F1, P, rel, around, mainCar }) {
  const { L } = TR, pose = () => ({ p: new V3(), t: new V3(), fov: 50 }), A = pose(), B = pose(), look = new V3();
  const q = onTrack(TR, STAND.s, STAND.o), stand = W3(q.x, q.y, STAND.y);
  /* metres from the line, negative before it */
  const toLine = () => (F1.car.s > L / 2 ? F1.car.s - L : F1.car.s);

  const chase = (o, line) => {   /* low behind the car, falls back and looks up to the fireworks */
    const k = sstep(0.4, 4.5, line);
    rel(o.p, lerp(-6.6, -9.5, k), lerp(0.55, 1.6, k), lerp(1.35, 2.3, k)); rel(o.t, lerp(9, 24, k), 0, lerp(1.05, 5.2, k)); o.fov = lerp(60, 52, k);
  };
  const helmet = o => {   /* the head turns a little towards where the road goes */
    mainCar.body.updateMatrixWorld(); mainCar.body.localToWorld(o.p.set(-0.5, 1.33, 0)); mainCar.body.localToWorld(o.t.set(14, 0.75, 0));
    const q = TR.at(F1.car.s + 26); look.set(q.x, P.y + 0.9, -q.y); o.t.lerp(look, 0.55); o.fov = 76;
  };
  const beside = (o, d) => {
    o.p.copy(stand); rel(o.t, 0, 0, 0.6); o.t.y = Math.max(o.t.y, 0.6 + 1.1 * sstep(120, 30, Math.abs(d)));
    o.fov = clamp(2 * Math.atan(5.2 / stand.distanceTo(P)) * 180 / Math.PI, 7, 58);
  };
  const parked = (o, line) => { const a = Math.PI + 0.26 * Math.sin((line - PARKED) * 0.13 + 0.5); rel(o.p, Math.cos(a) * 9.2, Math.sin(a) * 9.2, 1.2); rel(o.t, 1, 0, 1.75); o.fov = 44; };
  /* returns how far the camera travels with the car: 0 stands, 1 travels. shift: the place it makes for the panel comes with the panel */
  return o => {
    const { line } = F1.ending, d = toLine(), go = sstep(PARKED, PARKED + OVER, line);
    o.shift = 1.12 * sstep(5.6, 9, line);
    if (d < -300) { helmet(o); return 1; }
    if (d <= 74 && line <= 3) { beside(o, d); return 0; }
    if (go === 1) { parked(o, line); return 1; }
    chase(o, line);
    if (go > 0) { A.p.copy(o.p); parked(B, line); around(A.p, B.p, go); o.p.copy(A.p); o.t.lerp(B.t, go); o.fov = lerp(o.fov, B.fov, go); }
    return 1;
  };
}

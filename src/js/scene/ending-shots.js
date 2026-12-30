import { V3, W3, clamp, lerp, sstep } from './util.js';
import { onTrack } from './env-layout.js';

/* ---------- the cameras of the ending (Finish) ----------
   F1.ending says which one: shot up to the line and a few seconds after it, then last. All of them are being compared (?end=test); the ones that lose go.
   rel(o, forwards, left, up) puts o at a place in metres from the car, P is the car, around() leads from one shot to another around it (camera.js) */
const LAST = { rise: 2.6, orbit: 4.6, parked: 4.6 }, OVER = 3.4;      /* seconds after the line: the last shot begins, and the time it takes to get there */
const STAND = { s: 44, o: -9.2, y: 1.5 };   /* the camera beside the track behind the line */
export function endingShots({ TR, F1, P, rel, around, mainCar }) {
  const { L } = TR, pose = () => ({ p: new V3(), t: new V3(), fov: 50 }), A = pose(), B = pose(), look = new V3();
  const at = (s, o, y) => { const q = onTrack(TR, s, o); return W3(q.x, q.y, y); };
  const stand = at(STAND.s, STAND.o, STAND.y), crane = { p: at(222, 2, 9.5), t: W3(760, 14, 48) };
  /* metres from the line, negative before it */
  const toLine = () => (F1.car.s > L / 2 ? F1.car.s - L : F1.car.s);

  const chase = (o, line) => {   /* low behind the car; after the line it falls back and looks up to the fireworks */
    const k = sstep(0.4, 4.5, line);
    rel(o.p, lerp(-6.6, -9.5, k), lerp(0.55, 1.6, k), lerp(1.35, 2.3, k)); rel(o.t, lerp(9, 24, k), 0, lerp(1.05, 5.2, k)); o.fov = lerp(60, 52, k);
  };
  /* on the car: x, y in its axes. The head turns a little towards where the road goes */
  const onCar = (o, x, y, far, high, fov) => {
    mainCar.body.updateMatrixWorld(); mainCar.body.localToWorld(o.p.set(x, y, 0)); mainCar.body.localToWorld(o.t.set(far, high, 0));
    const q = TR.at(F1.car.s + 26); look.set(q.x, P.y + 0.9, -q.y); o.t.lerp(look, 0.55); o.fov = fov;
  };
  const SHOT = {
    chase,
    helmet: o => onCar(o, -0.5, 1.33, 14, 0.75, 76),
    onboard: o => onCar(o, -1.02, 1.56, 14, 0.2, 70),
    /* on the helmet through the last corner, beside the track while the car crosses the line, then behind it */
    tv(o, line) {
      const d = toLine();
      if (d < -300) { SHOT.helmet(o); return 1; }
      if (d > 74 || line > 3) { chase(o, line); return 1; }
      o.p.copy(stand); rel(o.t, 0, 0, 0.6); o.t.y = Math.max(o.t.y, 0.6 + 1.1 * sstep(120, 30, Math.abs(d)));
      o.fov = clamp(2 * Math.atan(5.2 / stand.distanceTo(P)) * 180 / Math.PI, 7, 58);
      return 0;
    }
  };
  const FINAL = {
    rise(o) { o.p.copy(crane.p); o.t.copy(crane.t); o.fov = 52; return 0; },
    orbit(o, line) { const a = Math.PI - 0.25 - (line - LAST.orbit) * 0.12; rel(o.p, Math.cos(a) * 9.5, Math.sin(a) * 7.5, 1.9); rel(o.t, 0, 0, 1.25); o.fov = 46; return 1; },
    parked(o, line) { const a = Math.PI + 0.26 * Math.sin((line - LAST.parked) * 0.13 + 0.5); rel(o.p, Math.cos(a) * 9.2, Math.sin(a) * 9.2, 1.2); rel(o.t, 1, 0, 1.75); o.fov = 44; return 1; }
  };
  /* returns how far the camera travels with the car: 0 stands, 1 travels. shift: the place it makes for the panel comes with the panel */
  return o => {
    const { shot, last, line } = F1.ending, from = LAST[last], go = sstep(from, from + OVER, line), cut = shot === 'helmet' || shot === 'onboard';
    o.shift = 1.12 * sstep(5.6, 9, line);
    if (line >= from && (cut || go === 1)) return FINAL[last](o, line);
    const rides = SHOT[shot](o, line); if (go === 0) return rides;
    A.p.copy(o.p); const ends = FINAL[last](B, line);
    if (ends) around(A.p, B.p, go); else A.p.lerp(B.p, go);
    o.p.copy(A.p); o.t.lerp(B.t, go); o.fov = lerp(o.fov, B.fov, go);
    return lerp(rides, ends, go);
  };
}

import { clamp, lerp, sstep } from './util.js';

/* ---------- the camera of the garage and the wind tunnel ----------
   Calm by construction: a view is a chain of places joined by slow moves (`way` in rooms-film.js); from one view to the next the camera goes back a little, around the
   car and forward again in one movement; and a critically damped spring follows the result, so that even a click in the middle of a move never makes a jolt.
   Everything in car axes: nose +x, up +y, the driver's right +z. */
const ease = x => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };   /* starts and ends without a jolt in speed or in acceleration */
const mix3 = (a, b, f) => a.map((x, i) => lerp(x, b[i], f));
/* how far from the middle of the car the way around it leads, in front, behind and at the sides */
const WAY = { garage: [4.3, 3.35, 1.72], tunnel: [6.4, 6.4, 5.2] };
const SPRING = 5.5;       /* 1/s: the larger, the closer it follows */

const angle = p => Math.atan2(p[2], p[0]);
const turnOf = (a, b) => { const d = angle(b.p) - angle(a.p); return Math.atan2(Math.sin(d), Math.cos(d)); };

/* f: 0..1, already eased */
function around(a, b, f, room) {
  const by = turnOf(a, b), far = Math.abs(by), g = angle(a.p) + by * f, c = Math.cos(g), s = Math.sin(g), [front, back, side] = WAY[room];
  const out = 1 / Math.hypot(c / (c > 0 ? front : back), s / side), arch = Math.sin(Math.PI * f) ** 2, k = arch * sstep(0.25, 1.1, far);
  const d = lerp(lerp(Math.hypot(a.p[0], a.p[2]), Math.hypot(b.p[0], b.p[2]), f), out, k);
  return { p: [c * d, lerp(a.p[1], b.p[1], f) + arch * Math.min(0.55, 0.12 + 0.3 * far), s * d], t: mix3(mix3(a.t, b.t, f), [0.2, 0.72, 0], 0.45 * k), fov: lerp(a.fov, b.fov, f) + 5 * k, sh: lerp(a.sh, b.sh, f) };
}

/* the place on the way of a view, s seconds after it was reached */
export function placeOn(view, s, room) {
  const sh = view.sh ?? -0.1; let at = { sh, ...view.way[0] }, t = Math.max(0, s);
  for (const next of view.way.slice(1)) { t -= next.wait || 0; if (t <= 0) break; at = around(at, { sh, ...next }, ease(t / next.move), room); t -= next.move; if (t <= 0) break; }
  return at;
}
/* seconds for the way from a to b: never in a hurry, and longer when it leads around the car */
export const travel = (a, b) => { const far = p => Math.hypot(p[0], p[2]), A = far(a.p), B = far(b.p); return 2.2 + 0.42 * Math.min(8, Math.hypot(turnOf(a, b) * (A + B) / 2, B - A, b.p[1] - a.p[1])); };

export function createRoomCamera() {
  const now = { p: [0, 0, 0], t: [0, 0, 0], fov: 40, sh: -0.1 }, vel = { p: [0, 0, 0], t: [0, 0, 0], fov: 0, sh: 0 };
  const shot = { p: now.p, t: now.t, fov: 40, sh: 0, near: 0.12 }, drag = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
  /* the exact solution of the damped spring for one step: stable for any dt */
  const pull = (x, v, to, dt) => { const d = x - to, e = Math.exp(-SPRING * dt), q = (v + SPRING * d) * dt; return [to + (d + q) * e, (v - SPRING * q) * e]; };
  let fresh = true;
  return {
    shot,
    get fresh() { return fresh; },   /* it has no place yet: the next one is a cut */
    get now() { return { p: [...now.p], t: [...now.t], fov: now.fov, sh: now.sh }; },
    cut() { fresh = true; drag.yaw = drag.pitch = drag.toYaw = drag.toPitch = 0; },
    /* the visitor turns the camera a little around what it looks at */
    turn(x, y) { drag.toYaw = clamp(drag.toYaw + x, -0.75, 0.75); drag.toPitch = clamp(drag.toPitch + y, -0.16, 0.4); },
    release() { drag.toYaw = drag.toPitch = 0; },
    follow(to, dt, room) {
      if (fresh) { for (const k of ['p', 't']) for (let i = 0; i < 3; i++) { now[k][i] = to[k][i]; vel[k][i] = 0; } now.fov = to.fov; now.sh = to.sh; vel.fov = vel.sh = 0; fresh = false; }
      else {
        for (const k of ['p', 't']) for (let i = 0; i < 3; i++) [now[k][i], vel[k][i]] = pull(now[k][i], vel[k][i], to[k][i], dt);
        [now.fov, vel.fov] = pull(now.fov, vel.fov, to.fov, dt); [now.sh, vel.sh] = pull(now.sh, vel.sh, to.sh, dt);
      }
      const f = Math.min(1, dt * 7); drag.yaw += (drag.toYaw - drag.yaw) * f; drag.pitch += (drag.toPitch - drag.pitch) * f;
      const [x, y, z] = [0, 1, 2].map(i => now.p[i] - now.t[i]), far = Math.hypot(x, z), a = Math.atan2(z, x) + drag.yaw, up = Math.atan2(y, far) + drag.pitch, r = Math.hypot(x, y, z);
      shot.p = Math.abs(drag.yaw) + Math.abs(drag.pitch) < 1e-4 ? now.p : [now.t[0] + Math.cos(a) * Math.cos(up) * r, Math.max(0.16, now.t[1] + Math.sin(up) * r), now.t[2] + Math.sin(a) * Math.cos(up) * r];
      if (room === 'garage') shot.p = [shot.p[0], shot.p[1], clamp(shot.p[2], -2.7, 3.4)];   /* the walls */
      shot.fov = now.fov; shot.sh = now.sh;
      return shot;
    }
  };
}
export { around, ease };

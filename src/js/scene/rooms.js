import * as THREE from 'three';
import { V3, clamp, lerp, sstep } from './util.js';
import { FIRST, MODULE, ZONES } from './pit-layout.js';
import { FILM, HOME, MOVE, PLACES, TUNNEL_VIEWS, startOf } from './rooms-film.js';
import { around, createRoomCamera, ease, placeOn, travel } from './rooms-camera.js';
import { HALL, buildTunnel } from './tunnel.js';
import { buildAirflow } from './airflow.js';

/* ---------- the garage and the wind tunnel: the way into the page ----------
   The first two chapters; ?garage=off leaves them out. The page's one car stands in the left bay of the
   team's garage in the pit building, up on the trestles of its mat, or on the road of a wind tunnel (tunnel.js) far outside the circuit.
   A tour (FILM in rooms-film.js) goes through both; the visitor can leave it at any time and look at single parts. ui/rooms.js ties them to the scrolling. What the rest of the scene asks for:
     on             'garage', 'tunnel', or null: then everything is as on the page
     where(), car   in place of F1.where() and F1.car; lift, roll: how high the car stands, and how far it has turned over on its way to the ceiling
     lamps          lights of both rooms for the ultra mode, each with `level` 0..1 and `moved` when its place has changed; level: all of them together
     focus          for the lens of the ultra mode: { p: point in the world, sharp: metres around it that are fully sharp, disc: how much the rest is blurred }
   and the page logic:
     play(t, tour)        the film from second t: the whole tour, or (tour: false) only the opening of this room, which ends at the whole car
     resume(), pause()    the tour goes on from the part on show, or stops there;   show(room, k)  view k of a room, null: the whole car
     enter(room, how)     the lamps go out and come on again in that room; how: 'tour', 'opening' or nothing (the whole car);   off()  back to the track;   left()  seconds of the tour in this room
     moved(room), ended() set by the page logic: the tour has gone on to the next room by itself, or is over
     film, tour, t, caption, title, at (the view on show: a number, or null), speed and target (m/s), colours, camera.turn(), anchor(mark, v) */
const BAY = { x: FIRST + MODULE - 3, z: ZONES.front + 4.1 }, LIFT = 0.232;      /* the middle of the mat and the height of the trestles: see garage_kit/build.py */
/* what stands in the way of the cameras, as [x from, x to, z from, z to] in car axes: two fans, a stool, a screen and an engine cover. Cut out of the
   merged meshes here; if the garage becomes a chapter, garage_kit/build.py has to move them */
const AWAY = [[1.6, 2.8, -2.03, -1.19], [0.6, 2.3, 1.19, 2.6], [-0.3, 0.5, 1.19, 1.8], [-1.95, -0.8, -2.0, -1.19], [-3.3, -2.4, -1.0, 1.0], [1.9, 2.5, -1.25, -0.6]];
const TOP = 300 / 3.6, AIR = 9;                 /* speed of the tour; how fast the smoke is seen to move at that speed, m/s: the real one would only flicker */
const WHITE = new THREE.Color(1, 0.97, 0.92), COOL = new THREE.Color(0.9, 0.95, 1);
export const LIFTS = Math.sqrt(850 * 9.81 / (0.5 * 1.225 * 3.9));   /* m/s from which the downforce is greater than the weight; the numbers of sim/physics.js */
const BLUR = 0.0042;                            /* of the lens behind the part on show, see FOCUS in ultra/lens.js */

export async function buildRooms(scene, { TR, kit, pit, car: model, F1, aniso }) {
  const classic = F1.gfx.mode !== 'ultra';
  /* the garage: places in the axes of pit-layout.js */
  pit.root.updateMatrixWorld(true);
  const inPit = (x, y, z) => new V3(x, y, z).applyMatrix4(pit.root.matrixWorld);
  const at = inPit(BAY.x, 0, BAY.z), nose = inPit(BAY.x, 0, 0).sub(at).normalize(), right = new V3(-nose.z, 0, nose.x);
  const inBay = ([x, y, z]) => at.clone().addScaledVector(nose, x).addScaledVector(right, z).setY(y);
  /* the tunnel: beyond everything that is lit or seen from the circuit */
  const east = Math.max(...TR.C.map(p => p[0])) + 900, mid = new V3(east, 0, 0), inHall = (x, y, z) => mid.clone().add(new V3(x, y, z));
  const [hall, lines] = await Promise.all([buildTunnel(mid, { classic, aniso }), buildAirflow(kit, 'assets/airflow.json')]);
  scene.add(hall.group); if (lines) scene.add(lines.mesh);

  const lamp = (room, k, p, aim, color, full, more) => ({ room, k, p, aim, color, full, penumbra: 1, level: 0, ...more });
  const lamps = [
    ...[-2.9, -1, 1, 2.9].map((x, k) => lamp('garage', k, inBay([x, 3.36, 0]), inBay([x, 0, 0]), WHITE, 30, { angle: 1.2, penumbra: 0.9, reach: 9, width: 1.1 })),
    ...HALL.lamps.map((x, k) => lamp('tunnel', k, inHall(x, HALL.high - 0.35, k % 2 ? HALL.row : -HALL.row), inHall(x * 0.8, 0, 0), COOL, 190, { angle: 1.0, penumbra: 0.85, reach: 17, width: 1.5 })),
    /* and those that belong to no row: `k` is a word. work: a lamp on a stand, only for some views; wall: along the wall behind the car; up: from the floor, for the car on the ceiling; desk: in the control room */
    lamp('garage', 'work', inBay([-3.3, 1.5, 1.9]), inBay([-2, 0.35, 0]), WHITE, 18, { angle: 0.8, reach: 6, width: 0.6 }),
    ...[-9, -3, 3, 9].map(x => lamp('tunnel', 'wall', inHall(x, HALL.high - 0.4, -HALL.wide + 2.3), inHall(x, 1.6, -HALL.wide), COOL, 62, { angle: 1.05, reach: 12, width: 1 })),
    lamp('tunnel', 'fan', inHall(-10.4, 3.3, 1.3), inHall(-13, 1.8, 0), COOL, 26, { angle: 0.8, reach: 8, width: 0.6 }),
    ...[-2.6, 2.6].map(x => lamp('tunnel', 'up', inHall(x, 0.3, 4.2), inHall(x * 0.4, HALL.high - 0.6, 0), COOL, 120, { angle: 0.9, reach: 14, width: 1 })),
    lamp('tunnel', 'desk', inHall(HALL.room.x, HALL.room.top + 0.1, HALL.room.z - 1.5), inHall(HALL.room.x, 0, HALL.room.z - 1.9), COOL, 11, { angle: 1.3, reach: 7, width: 1 })
  ], work = lamps.find(l => l.k === 'work'), row = on => lamps.filter(l => l.room === on && typeof l.k === 'number');

  /* what the car reflects gets darker with the room: the strength is in its materials */
  const skins = new Map(); model.root.traverse(o => { if (o.isMesh && o.material.envMapIntensity !== undefined) skins.set(o.material, o.material.envMapIntensity); });
  let shine = 1;
  const setShine = x => { if (Math.abs(x - shine) < 0.002 && x !== 1) return; shine = x; for (const [m, own] of skins) m.envMapIntensity = own * x; };
  clear(scene, at, nose);
  let strips = null; pit.site && scene.traverse(o => { if (o.isMesh && o.material.name === 'M_Pit_Palette' && o.material.emissiveIntensity > 1 && !inside(o, hall.group)) strips = o.material; });
  const stripLight = strips ? strips.emissiveIntensity : 0;

  const camera = createRoomCamera(), rest = on => ({ name: '', ...(on === 'tunnel' && { name: TUNNEL_VIEWS[0].name, text: TUNNEL_VIEWS[0].text }), whole: true, way: [HOME[on]], sh: HOME[on].sh, mark: on === 'garage' ? [0.3, 0.7, 0] : [0.2, 0.62, 0.75] });
  const opens = (on, t) => t < startOf(on) + FILM.find(q => q.on === on).time;   /* is second t in the opening of the room? */
  const room = {
    on: 'garage', film: !F1.reduce, tour: false, t: 0, seg: null, view: null, at: null, speed: 0, target: TOP, colours: 1, lamps, hall, lines, level: 0, lift: LIFT, roll: 0, up: 0, ceiling: false, xray: 0, turn: 0, caption: null, title: 0, done: false,
    camera, car: Object.create(F1.car), hidden: [], focus: { p: new V3(), sharp: 2.6, disc: 0 },
    where() { return room.on === 'tunnel' ? { x: mid.x, y: -mid.z, tx: 1, ty: 0, k: room.turn, i: 0 } : { x: at.x, y: -at.z, tx: nose.x, ty: -nose.z, k: room.turn, i: pit.at }; },
    play(t = 0, tour = true) { Object.assign(room, { film: true, tour, done: false, t, seg: null, view: null, next: null, from: null, speed: 0, settle: true }); camera.cut(); },
    pause() { if (room.film && opens(room.on, room.t)) room.tour = false; else if (room.film) room.show(room.on, room.at); },   /* an opening goes on to its end, or the lamps would jump */
    resume() {
      if (room.at !== null) { let end = 0; for (const q of FILM) { const from = end; end += q.time; if (q.view === room.view?.view) { if (room.t < from || room.t >= end) room.t = end; break; } } }   /* the visitor has gone on by hand: from there */
      let t = 0, k = 0; while (t + FILM[k].time <= room.t) t += FILM[k++].time; if (FILM[k].on !== room.on || !k) { k = FILM.findIndex(q => q.on === room.on) + 1; t = FILM.slice(0, k).reduce((a, q) => a + q.time, 0); } Object.assign(room, { film: true, tour: true, done: false, t, from: camera.fresh ? null : camera.now, seg: null, view: null, ceiling: false }); },
    enter(on, how) { const t = how && !F1.reduce ? startOf(on) : undefined, tour = how === 'tour'; if (room.on && room.on !== on) room.next = { t: 0, on, k: null, film: t, tour }; else if (t !== undefined) room.play(t, tour); else { room.show(on, null); room.speed = on === 'tunnel' ? room.target * 0.5 : 0; } },
    left() { let end = 0; for (let k = 0; FILM[k].on; k++) { end += FILM[k].time; if (end > room.t && FILM[k + 1].on !== FILM[k].on) break; } return end - room.t; },
    show(on, k = null) {
      if (room.on && room.on !== on) { room.next = { t: 0, on, k }; return; }
      if (room.film) room.target = TOP;   /* the wind of the opening may still have been rising */
      const view = k === null ? rest(on) : (on === 'garage' ? PLACES : TUNNEL_VIEWS)[k], from = room.on && !room.done && !camera.fresh ? camera.now : null, to = placeOn(view, 0, on);
      Object.assign(room, { film: false, done: false, on, at: k, ceiling: !!view.ceiling, view: { view, t: 0, from, still: room.title > 0.9 || (k === null && !!room.caption?.whole), move: !from ? 0 : F1.reduce ? 0.01 : travel(from, to) } }); camera.release(); if (!from) camera.cut();
    },
    off, moved: null, ended: null, anchor: (mark, v) => v.set(...mark).applyMatrix4(model.root.parent.matrixWorld)
  };
  Object.defineProperties(room.car, Object.fromEntries(['v', 'aL', 'aT', 'aeroOpen', 'partial', 'temps', 'light', 'mode'].map(k => [k, { value: k === 'temps' ? [90, 90, 90, 90] : k === 'mode' ? 'grid' : 0, writable: true }])));
  let lit = 1;
  if (F1.reduce) room.show('garage', null);

  /* per frame, before anything asks where the car is. dt in seconds of the page */
  room.update = dt => {
    if (room.done) return;
    const c = room.car; let view, s, pose, light = null, colours = room.colours;
    /* to the other room: the lamps go out, a cut, the lamps come on again */
    lit = Math.min(1, lit + dt * 1.1);
    if (room.next) {
      room.next.t += dt; lit = 1 - sstep(0, 0.5, room.next.t);
      if (room.next.t > 0.6) { const n = room.next; room.next = null; room.on = null; lit = 0; if (n.film !== undefined) room.play(n.film, n.tour); else { room.show(n.on, n.k); room.speed = n.on === 'tunnel' ? room.target * 0.5 : 0; } }
    }
    if (room.film && !room.tour && !room.next && !opens(room.on, room.t + dt)) room.show(room.on, null);
    if (room.film) {
      if (!room.next) room.t += dt; let t = room.t, k = 0; while (k < FILM.length - 1 && t >= FILM[k].time) t -= FILM[k++].time;
      const q = FILM[k], last = FILM[k - 1];
      if (q.on === null) { off(); if (room.ended) room.ended(); return; }
      if (room.seg !== q) { if (room.seg) room.from = null; if (room.seg && room.seg.on !== q.on) { camera.cut(); room.speed = 0; if (room.moved) room.moved(q.on); } room.seg = q; room.held = q.view.stay && !camera.fresh ? camera.now : null; }
      room.on = q.on; view = q.view.stay ? last.view : q.view;
      const from = room.from || (q.move ? { ...placeOn(last.view, last.time - (last.move || 0), q.on) } : null), move = room.from ? Math.max(q.move || 0, MOVE) : q.move || 0;
      pose = q.view.stay ? room.held || placeOn(view, 1e3, q.on) : from && t < move ? around(from, placeOn(view, 0, q.on), ease(t / move), q.on) : placeOn(view, t - move, q.on);
      s = q.view.stay ? 10 : t - move * 0.85;
      light = q.light ? n => q.light(t, n) : null; room.caption = !room.next && !q.view.stay && view.name && t > move * 0.55 && (t < q.time - 0.2 || !room.tour) ? view : null; room.title = q.title ? q.title(t, room.tour) : 0;
      room.target = (q.speed ? q.speed(t) : 0) * TOP || (q.on === 'garage' ? TOP : 0); colours = q.colours ? q.colours(t) : 1; if (room.settle) { room.settle = false; room.speed = room.target; } room.at = (q.on === 'garage' ? PLACES : TUNNEL_VIEWS).indexOf(view); if (room.at < 0) room.at = null; room.ceiling = !!view.ceiling && s > 0.3;
    } else {
      const v = room.view; v.t += dt; view = v.view; s = v.t - v.move * 0.85;
      pose = v.from && v.t < v.move ? around(v.from, placeOn(view, 0, room.on), ease(v.t / v.move), room.on) : placeOn(view, v.t - v.move, room.on);
      room.caption = view.name && (v.still || v.t > v.move * 0.55) && !room.next ? view : null;
      const titled = room.on === 'garage' && room.at === null && !room.next && (v.still || v.t > v.move * 0.55); room.title = clamp(room.title + (titled ? dt : -dt) / 0.45, 0, 1);
    }
    F1.shot = camera.follow(pose, dt, room.on);
    const act = view.act && s > 0 ? view.act(s) : {}, garage = room.on === 'garage';
    c.aeroOpen = !!act.open; c.partial = act.open === 'front'; room.turn = act.turn || 0; c.temps.fill(90 + 470 * (act.hot || 0));
    /* speed; and up to the ceiling only while the air presses harder than the car weighs */
    if (garage) room.speed = 0; else room.speed += clamp(room.target - room.speed, -45 * dt, 32 * dt);
    c.v = room.speed; const holds = room.speed > LIFTS;
    room.up = garage ? 0 : clamp(room.up + (room.ceiling && holds && (room.film || s > 0) ? dt / 4.2 : -dt / 2.6), 0, 1);
    const rise = ease(room.up); room.lift = garage ? LIFT : rise * HALL.high; room.roll = rise * Math.PI;
    /* light */
    const base = light || (() => 1); for (const l of lamps) l.level = l.room !== room.on ? 0 : typeof l.k === 'number' ? clamp(base(l.k), 0, 1) * lit : 1;
    const own = row(room.on); room.level = own.reduce((a, l) => a + l.level, 0) / own.length;
    for (const l of lamps) if (l.room === room.on && typeof l.k !== 'number') l.level = l.k === 'work' ? workLight(view, s, dt) : l.k === 'up' ? rise * room.level : l.k === 'desk' ? 0.25 + 0.75 * room.level : room.level;
    if (!classic) scene.environmentIntensity = garage ? lerp(0.05, 1, room.level) : 1;
    setShine(lerp(0.02, classic ? 0.35 : garage ? 1 : 0.9, room.level));   /* in classic the car reflects the floodlights outside, far too bright for a room */
    if (strips) strips.emissiveIntensity = garage ? stripLight * room.level ** 2 : stripLight;
    hall.update(dt, room.speed, garage ? null : own);
    if (lines) {
      const share = room.speed / TOP; lines.time = (lines.time || 0) + dt * AIR * Math.min(1.15, share); lines.set(lines.time, garage ? 0 : sstep(0.06, 0.3, share) * sstep(0, 0.6, room.level), colours, lines.only = (lines.only || 0) + ((view.inlets && s > 0 ? 1 : 0) - (lines.only || 0)) * Math.min(1, dt * 1.6)); lines.mesh.visible = (!garage && share > 0.05) || !F1.ready3d;
      lines.mesh.position.set(mid.x, room.on === 'tunnel' ? room.lift : 0, mid.z); lines.mesh.rotation.x = garage ? 0 : room.roll;   /* the air belongs to the car: it turns over with it */
    }
    /* the lens follows from part to part */
    const f = room.focus, to = room.anchor(view.mark || [0.3, 0.7, 0], tmp), quick = Math.min(1, dt * 2.6); if (f.p.distanceToSquared(to) > 400) f.p.copy(to); else f.p.lerp(to, quick);
    f.sharp += ((view.sharp || 2.6) - f.sharp) * quick; f.disc = garage ? BLUR : 0;
    /* in the tunnel nothing else can be seen, so nothing else is drawn; the lights stay, they only reach nothing */
    const alone = !garage && F1.ready3d;
    if (alone && !room.hidden.length) { for (const o of scene.children) { let light = false; o.traverse(q => { light ||= q.isLight; }); if (o.visible && !light && o !== model.root.parent && o !== hall.group && o !== lines?.mesh) { o.visible = false; room.hidden.push(o); } } }
    if (!alone) show();
    hall.group.visible = !garage || !F1.ready3d;
  };
  const tmp = new V3(); let stand = null;
  /* the one lamp on a stand: it goes out, is carried to the next place and comes on again */
  function workLight(view, s, dt) {
    const want = view.lamp && s > -1.2 ? view.lamp : null;
    if (want && want !== stand && work.glow < 0.02) { stand = want; work.p.copy(inBay(want.p)); work.aim.copy(inBay(want.aim)); work.full = want.full; work.moved = true; }
    work.glow = clamp((work.glow || 0) + (want && want === stand ? dt / 0.9 : -dt / 0.5), 0, 1);
    return sstep(0, 1, work.glow) * room.level;
  }
  const show = () => { for (const o of room.hidden) o.visible = true; room.hidden.length = 0; };
  /* back to the track: everything as if these rooms did not exist */
  function off() {
    if (room.done) return;
    Object.assign(room, { done: true, film: false, on: null, next: null, xray: 0, roll: 0, up: 0, caption: null, title: 0 }); F1.shot = null; if (!classic) scene.environmentIntensity = 1; setShine(1); if (strips) strips.emissiveIntensity = stripLight; if (lines) lines.mesh.visible = false; hall.group.visible = false; show(); for (const l of lamps) l.level = 0;
  }
  return room;
}
const inside = (o, group) => { for (let q = o; q; q = q.parent) if (q === group) return true; return false; };
/* takes the things of AWAY out of the garage: every triangle that lies inside one of the boxes, above the floor and its paint */
function clear(scene, at, nose) {
  const v = new V3(), right = new V3(-nose.z, 0, nose.x);
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !/^M_Pit_(Palette|Decal|Screen|Fabric)$/.test(o.material.name) || !o.geometry.index) return;
    o.updateWorldMatrix(true, false);
    const pos = o.geometry.attributes.position, own = new Int8Array(pos.count).fill(-1), high = new Uint8Array(pos.count), idx = o.geometry.index, keep = [];
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); high[i] = v.y > 0.036; v.sub(at); const x = v.dot(nose), z = v.dot(right); own[i] = AWAY.findIndex(([a, b, c, d]) => x > a && x < b && z > c && z < d); }
    for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (!t.every(k => own[k] >= 0) || !t.some(k => high[k])) keep.push(...t); }
    if (keep.length < idx.count) { o.geometry = o.geometry.clone(); o.geometry.setIndex(keep); }
  });
}

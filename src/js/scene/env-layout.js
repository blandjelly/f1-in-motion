/* ---------- where everything around the track stands ----------
   Plain data and pure functions, also read by the Blender tools (specs/env.json is made from it), so it imports nothing.

   A slot is a place for one copy of a model:
     { s, o }          s: metres along the centre line from the start line, in the driving direction (a lap is 3840 m);
                       o: metres to the left of the centre line (negative: right)
     { s, L } { s, R } the same, but metres behind the left or the right wall, wherever the wall is there (negative: in front of it)
     { x, y, face }    far from the track: metres on the circuit's map (x east, y north, the start straight runs along y = 0);
                       face: the compass angle the front looks at, in degrees counter-clockwise from east
   A model's front faces the track at yaw 0; yaw turns it further. h: height above the ground. */
const PI = Math.PI;
export const ONCOMING = { L: -PI / 2, R: PI / 2 };   /* yaw that turns the front towards the cars coming, on either side */

/* The main stand: 49 modules along the start straight. A tier is rows of seats: d metres behind the stand's front edge and h metres
   up is where the feet of the first row are, every further row is dd deeper and dh higher */
export const STAND = {
  module: 12, count: 49, first: -154, front: 25, near: 45,      /* near: metres from the camera up to which the detailed module and people are used */
  group: 7,                                                       /* modules that change between near and far together, 84 m */
  tiers: [{ rows: 10, d: 0.9, h: 2.0, dd: 0.8, dh: 0.42 }, { rows: 10, d: 9.4, h: 8.6, dd: 0.8, dh: 0.5 }],
  aisle: 1.2, seat: 0.5, roof: { front: 2.5, back: 18.5, low: 17.4, high: 19.2 }
};
export const SCAFFOLD = { module: 24, tiers: [{ rows: 9, d: 0.8, h: 2.2, dd: 0.8, dh: 0.4 }], aisle: 1.2, seat: 0.5 };
export const PEOPLE = { taken: 0.86, empty: 0.1, up: 0.16, variants: 4 };   /* shares: of the seats taken, of the blocks of seats that stay nearly empty, of the people on their feet; different modules full of people */

/* the starting grid. slot(k): where the front line of the k-th box is, metres along the lap (negative: before the start line), and its
   middle, metres left of the centre line. The first is around the page's car, which starts 8 m before the line; its nose is 2.9 m ahead of
   that. rear: from the front line back to the rear wheels */
export const GRID = { count: 20, every: 8, width: 2.7, rear: 4.75, slot: k => ({ s: -4.9 - 8 * k, o: k % 2 ? 3.7 : -4.87 }) };

/* rows of equal things that follow the walls: side, from and to in metres along the centre line, every: metres between two along
   the wall itself, d: metres behind it. The debris fence stays off the pit wall */
export const RUNS = {
  fence_post: [{ side: 'L', from: 0, to: 3840, every: 4, d: 0.3 }, { side: 'R', from: 440, to: 3684, every: 4, d: 0.3 }],
  barrier: [{ side: 'L', from: 566, to: 632 }, { side: 'L', from: 1472, to: 1524 }, { side: 'R', from: 2276, to: 2308 }, { side: 'L', from: 2320, to: 2364 }].map(r => ({ ...r, every: 1.5, d: -0.7 })),
  tyre_stack: [{ side: 'L', from: 2548, to: 2620 }, { side: 'L', from: 2738, to: 2800 }, { side: 'R', from: 2930, to: 2992 }, { side: 'L', from: 3076, to: 3132 }].map(r => ({ ...r, every: 1.24, d: -0.65 })),
  palm: [{ side: 'L', from: 1610, to: 2230 }, { side: 'L', from: 2400, to: 2530 }, { side: 'R', from: 690, to: 880 }, { side: 'L', from: 2830, to: 2930 }, { side: 'R', from: 3170, to: 3420 }].map(r => ({ ...r, every: 14, d: 7 }))
};
export const FENCE = { low: 1.42, high: 4.1 };                    /* the mesh above the boards */

/* braking boards: metres to the corner, and where the corner is; they stand on the outside of it */
const CORNERS = [[576, 'L'], [1484, 'L'], [2286, 'R'], [2758, 'L']];
const boards = CORNERS.flatMap(([s, side]) => [100, 200, 300].map(n => ({ s: s - 40 - n, o: side === 'L' ? 12 : -12, yaw: ONCOMING[side], n })));

export const SLOTS = {
  stand_near: Array.from({ length: STAND.count }, (_, k) => ({ s: STAND.first + STAND.module * k, o: STAND.front })),
  stand_far: [],                          /* the same places as stand_near */
  stand_end: [STAND.first - STAND.module / 2, STAND.first + STAND.module * (STAND.count - 0.5)].map(s => ({ s, o: STAND.front })),   /* the side walls of the row */
  fans: [],                               /* on the seats, see seats() */
  start_gantry: [{ s: 1.8, o: 0, yaw: 0 }],     /* next to a mast that stands beside the line */
  timing_tower: [{ s: 34, o: -22.2 }],
  bridge: [{ s: 1876, o: 0, yaw: 0 }, { s: 3444, o: 0, yaw: 0 }],
  fence_post: [], barrier: [], tyre_stack: [], palm: [],            /* see RUNS */
  mast: [],                               /* circuit.js sets them: every 56 m, on alternating sides, 2.6 m behind the wall */
  brake_board: boards,
  marshal_post: [{ s: 560, L: 3.4 }, { s: 728, R: 3.4 }, { s: 1008, L: 3.4 }, { s: 1176, R: 3.4 }, { s: 1456, L: 3.4 }, { s: 1624, R: 3.4 }, { s: 1960, R: 3.4 },
    { s: 2240, L: 3.4 }, { s: 2464, L: 3.4 }, { s: 2632, R: 3.4 }, { s: 2800, L: 3.4 }, { s: 3080, R: 3.4 }, { s: 3360, L: 3.4 }].map(p => ({ ...p, yaw: p.L ? -0.35 : 0.35 })),   /* turned a little towards the cars coming, for the light panel */
  screen: [{ x: 616, y: 2, face: 180 }, { x: -238, y: -856, face: 0 }, { x: -430, y: -516, face: 240 }],
  scaffold_stand: [{ s: 2118, R: 5.5 }, { s: 2142, R: 5.5 }, { s: 2166, R: 5.5 }, { s: 2190, R: 5.5 }, { s: 656, L: 5.5 }, { s: 680, L: 5.5 }, { s: 1548, L: 5.5 }, { s: 1572, L: 5.5 }, { s: 3012, R: 5.5 }, { s: 3036, R: 5.5 }],
  tv_tower: [{ s: 1500, L: 9 }, { s: 2408, L: 9 }, { s: 3130, L: 9 }],
  vehicle: [{ s: 742, R: 3.6 }, { s: 1022, L: 6 }, { s: 1190, R: 6 }, { s: 2646, R: 6 }, { s: 3094, R: 6 }],      /* the marshals' pick-ups, parked beside their posts */
  city_block: [], city_block_b: [], city_block_c: [], city_slab: [], city_slab_b: [], city_slab_c: [],                  /* see CITY */
  city_tower: [], city_tower_b: [], city_tower_c: [], city_spire: [], city_spire_b: [],
  ferris_wheel: [{ x: -900, y: -985, face: 8 }],
  dome: [{ x: 1010, y: 60, face: 180 }],
  hotel: [{ x: -690, y: 95, face: -10 }]
};

/* the skyline: buildings in a ring around the circuit, higher towards the west, where the long straight points */
export const CITY = {
  count: 300, seed: 23, centre: [84, -449], from: 1050, to: 2100, clear: 130,      /* clear: metres kept free around the landmarks */
  mix: { city_block: 0.15, city_block_b: 0.11, city_block_c: 0.14, city_slab: 0.08, city_slab_b: 0.1, city_slab_c: 0.07,     /* shares; the first six, 0.65 together, are the low ones: */
    city_tower: 0.09, city_tower_b: 0.09, city_tower_c: 0.07, city_spire: 0.05, city_spire_b: 0.05 },                      /* the west gets more of the others */
  scale: [0.8, 1.35]
};
/* the streets of the city (ground.js): square blocks with streets between them, turned a little against the start straight.
   size: metres from one street to the next; clear: metres from the centre line of the track to the ring roads */
export const BLOCKS = { size: 150, street: 22, turn: 0.14, centre: [84, -449], reach: 2250, clear: 82 };
export const LANDMARKS = ['ferris_wheel', 'dome', 'hotel'];

/* the chapters whose cameras (shots.js) judge a model, the most important first; with a number: the car is there, not where the chapter starts */
export const VIEWS = {
  stand_near: ['launch', 'start'], stand_far: ['start', 'finish'], stand_end: ['start', 'finish'], start_gantry: [['reflex', 3790]], timing_tower: [['reflex', 3790]], bridge: ['straight', ['reflex', 3380]],
  fence_post: ['straight', 'power'], mast: ['straight', 'start'], barrier: ['reflex'], tyre_stack: [['reflex', 2500]], brake_board: ['reflex', 'braking'],
  marshal_post: ['straight', 'braking'], screen: ['reflex', 'straight'], scaffold_stand: ['braking', 'straight'], tv_tower: ['straight'], palm: ['straight'], vehicle: [['reflex', 710], ['reflex', 2610]],
  city_block: ['straight'], city_slab: ['straight'], city_tower: ['straight'], city_spire: ['straight'], city_block_b: ['straight'], city_block_c: ['straight'], city_slab_b: ['straight'], city_slab_c: ['straight'], city_tower_b: ['straight'], city_tower_c: ['straight'], city_spire_b: ['straight'],
  ferris_wheel: ['straight'], dome: ['reflex'], hotel: ['start']
};

/* the models that are finished: all of them. One left out here would show only with ?env=mockup in the address, as a grey box under construction */
export const READY = Object.keys(SLOTS);

/* ---------- from slots to the scene ---------- TR: F1.track, edges: trackEdges(TR) */
/* a place on the circuit's map, with the heading of the track there */
export function onTrack(TR, s, o) {
  const { C, N, nrm, tan } = TR, u = s / TR.stepC, i = Math.floor(u), f = u - i, a = ((i % N) + N) % N, b = (a + 1) % N, mix = (p, k) => p[a][k] * (1 - f) + p[b][k] * f;
  const O = typeof o === 'function' ? o(a) * (1 - f) + o(b) * f : o;
  return { x: mix(C, 0) + mix(nrm, 0) * O, y: mix(C, 1) + mix(nrm, 1) * O, heading: Math.atan2(mix(tan, 1), mix(tan, 0)) };
}
/* the matrix of a slot as { x, y, z, yaw } in the axes of the scene: x east, y up, z south; yaw around y */
export function place(TR, edges, slot) {
  if (slot.x !== undefined) return { x: slot.x, y: slot.h || 0, z: -slot.y, yaw: (slot.face || 0) * PI / 180 + PI / 2 + (slot.yaw || 0), k: slot.k || 1 };
  const left = slot.L !== undefined || slot.o > 0;
  const at = onTrack(TR, slot.s, slot.L !== undefined ? i => edges.wallL(i) + slot.L : slot.R !== undefined ? i => edges.lastR(i) - slot.R : slot.o);
  return { x: at.x, y: slot.h || 0, z: -at.y, yaw: at.heading + (slot.o === 0 || left ? 0 : PI) + (slot.yaw || 0), k: 1 };
}
/* the places of a row that follows a wall, evenly spaced along the wall itself; `along`: metres from the start of the row */
export function placeRun(TR, edges, { side, from, to, every, d }) {
  const off = side === 'L' ? i => edges.wallL(i) + d : i => edges.lastR(i) - d, out = [], step = 0.5;
  let last = null, gone = 0, next = 0;
  for (let s = from; s <= to; s += step) {
    const p = onTrack(TR, s, off);
    if (last) {
      const l = Math.hypot(p.x - last.x, p.y - last.y), heading = Math.atan2(p.y - last.y, p.x - last.x);
      while (next <= gone + l) { const f = (next - gone) / (l || 1); out.push({ x: last.x + (p.x - last.x) * f, y: 0, z: -(last.y + (p.y - last.y) * f), yaw: heading + (side === 'L' ? 0 : PI), k: 1, s, side }); next += every; }
      gone += l;
    }
    last = p;
  }
  return out;
}
/* every building: { type, x, y, z, yaw, k }, k being its size; each stands on a block of its own. rnd: numbers 0..1 of a sequence of its own */
export function placeCity(rnd) {
  const { centre: [cx, cy], from, to, clear, mix, scale, count } = CITY, names = Object.keys(mix), out = [], taken = new Set(), { size: block, turn } = BLOCKS, cos = Math.cos(turn), sin = Math.sin(turn), keep = LANDMARKS.flatMap(n => SLOTS[n]);
  for (let tries = 0; out.length < count && tries < 5000; tries++) {
    const a = rnd() * PI * 2, r = from + rnd() * (to - from), u0 = Math.round((Math.cos(a) * cos + Math.sin(a) * sin) * r / block), v0 = Math.round((Math.sin(a) * cos - Math.cos(a) * sin) * r / block);
    const x = cx + (u0 * cos - v0 * sin) * block, y = cy + (u0 * sin + v0 * cos) * block, west = Math.max(0, -Math.cos(a)) ** 2;
    let u = rnd() * (1 + west), type = names[0]; const size = scale[0] + rnd() * (scale[1] - scale[0]) * (1 + 0.3 * west), yaw = Math.floor(rnd() * 4) * PI / 2 + turn;
    if (u > 1) u = 0.65 + rnd() * 0.35;
    for (const n of names) { type = n; if ((u -= mix[n]) < 0) break; }
    if (taken.has(u0 + ' ' + v0) || Math.hypot(x - cx, y - cy) < from) continue;
    /* no building in front of a landmark or in it, seen from the circuit */
    if (keep.some(l => { const lx = l.x - cx, ly = l.y - cy, d = Math.hypot(lx, ly), side = Math.abs((x - cx) * ly - (y - cy) * lx) / d, along = ((x - cx) * lx + (y - cy) * ly) / d; return side < clear && along > 0 && along < d + clear; })) continue;
    taken.add(u0 + ' ' + v0); out.push({ type, x, y: 0, z: -y, yaw, k: Math.min(size, 1.45) });
  }
  return out;
}
/* the people of a stand in the axes of its model (x along the track, y up, z towards it): { x, y, z }, plus the row and the block of seats */
export function seats({ module, tiers, aisle, seat }) {
  const out = [], half = (module - aisle) / 2, n = Math.floor(half / seat);
  tiers.forEach((t, tier) => {
    for (let row = 0; row < t.rows; row++) for (const block of [0, 1]) for (let k = 0; k < n; k++)
      out.push({ x: (block ? 1 : -1) * (aisle / 2 + (k + 0.5) * (half / n)), y: t.h + row * t.dh, z: -(t.d + row * t.dd + 0.25), tier, row, block });
  });
  return out;
}

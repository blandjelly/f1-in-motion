/* ---------- where the walls stand ----------
   Metres left of the centre line at a centre-line point (negative: right). Computed from the circuit's shape only, so it imports
   nothing: the Blender tools (track model/lib/env_slots.mjs) use it too. */
export function trackEdges({ C, N, kapC, pit }) {
  function sideLim(sg) {
    const raw = new Float64Array(N);
    for (let i = 0; i < N; i++) raw[i] = kapC[i] * sg > 0 ? 0.8 / Math.abs(kapC[i]) : 1e9;
    let o = new Float64Array(N);
    for (let i = 0; i < N; i++) { let m = 1e9; for (let k = -40; k <= 40; k++) m = Math.min(m, raw[(i + k + N) % N]); o[i] = Math.min(20, m); }
    for (let r = 0; r < 6; r++) { const q = new Float64Array(N); for (let i = 0; i < N; i++) q[i] = (o[(i - 1 + N) % N] + 2 * o[i] + o[(i + 1) % N]) / 4; o = q; }
    return o;
  }
  const limL = sideLim(1), limR = sideLim(-1);
  const wallL = i => limL[i], innerR = i => -limR[i];
  /* the road out of the pit lane crosses the right wall: there is a gap in the wall, and another wall goes around the outside.
     The ends are multiples of 12 points, one repeat of the LED boards' picture */
  const out0 = Math.floor(pit.from / 12) * 12, outer = i => Math.min(innerR(i), pit.right(i) - 0.6);
  let gap0 = pit.from, gap1 = pit.to;
  while (pit.left(gap0) < innerR(gap0)) gap0++;
  while (pit.right(gap1 - 1) > innerR(gap1 - 1)) gap1--;
  gap1 = Math.ceil(gap1 / 12) * 12;
  return {
    wallL, innerR, outer, out0, gap0, gap1,
    wallR: i => (i >= gap0 && i < gap1 ? outer(i) : innerR(i)),    /* the wall the car sees on its right */
    lastR: i => (i >= out0 && i < gap1 ? outer(i) : innerR(i))     /* the outermost wall: things behind it are clear of the pit exit */
  };
}

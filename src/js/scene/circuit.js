import * as THREE from 'three';
import { V3, W3 } from './util.js';
import { trackEdges } from './edges.js';
import { join, mergeByMaterial } from './merge.js';

/* ---------- the circuit: asphalt, run-off, kerbs, walls with LED boards, floodlights, start gantry, braking boards ---------- */
export function buildCircuit(scene, TR, M, T, { strip, add }) {
  const { C, N, nrm, tan, kapC, L } = TR, old = {};   /* old: what the models of environment.js replace */
  const { boardT } = T;
  const { pit } = TR, { wallL, innerR: wallR, outer, out0, gap0, gap1, wallR: seenR, lastR } = trackEdges(TR);
  add(strip(outer, wallR, -0.012, -0.012, out0, gap1, 30), M.runoff, true);
  add(strip(pit.right, pit.left, 0.004, 0.004, pit.from, pit.to, 16), M.pitlane, true);
  add(strip(-7, 7, 0, 0, 0, N, 16), M.asphalt, true);
  /* the run-off lies 12 mm lower and reaches a little under the asphalt, or a dark gap shows along the edge */
  add(strip(wallR, -6.7, -0.012, -0.012, 0, N, 30), M.runoff, true);
  add(strip(6.7, wallL, -0.012, -0.012, 0, N, 30), M.runoff, true);
  {
    const mark = Array.from({ length: N }, (_, i) => Math.abs(kapC[i]) > 1 / 260);
    const dil = mark.map((_, i) => { for (let k = -7; k <= 7; k++) if (mark[(i + k + N) % N]) return true; return false; });
    const kerbs = [];
    let i = 0;
    while (dil[i]) i++;
    const start = i;
    for (let k = 0; k < N; k++) {
      const a = (start + k) % N;
      if (dil[a] && !dil[(a - 1 + N) % N]) {
        let e = a; while (dil[(e + 1) % N]) e++;
        const end = e >= a ? e : e + N;
        for (const [o0, o1, y0, y1] of [[6.96, 7.18, 0, 0.035], [7.18, 8.3, 0.035, 0.055], [8.3, 8.6, 0.055, -0.012]]) kerbs.push(strip(o0, o1, y0, y1, a, end, 4), strip(-o1, -o0, y1, y0, a, end, 4));   /* up from the road, and down behind */
      }
    }
    add(join(kerbs), M.kerb, true);
  }
  old.led = []; old.ledRight = [[wallR, gap1, N], [wallR, 0, gap0], [outer, out0, gap1]];
  /* concrete blocks, 4 m each: a sloping foot, the face, and the top behind the boards. [metres behind the face, height] */
  const PROFILE = [[-0.26, -0.02], [-0.22, 0.09], [-0.05, 0.36], [0, 1.05], [0.3, 1.05]], concrete = [];
  for (const [side, a, b, out] of [[wallL, 0, N, 1], ...old.ledRight.map(r => [...r, -1])]) PROFILE.slice(1).forEach(([d1, y1], k) => {
    const [d0, y0] = PROFILE[k], g = strip(i => side(i) + out * d0, i => side(i) + out * d1, y0, y1, a, b, 8), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 4);
    concrete.push(g);
  });
  add(join(concrete), M.wall, true);
  for (const [side, a, b] of old.ledRight) {
    old.led.push(add(strip(side, side, 1.05, 1.42, a, b, 24), M.led));
  }
  old.led.push(add(strip(wallL, wallL, 1.05, 1.42, 0, N, 24), M.led));

  /* floodlight poles, lamp heads and soft light cones; masts: where each lamp hangs and what it points at */
  const masts = [];
  {
    const idx = []; for (let i = 0; i < N; i += 28) idx.push(i);
    const poleG = new THREE.CylinderGeometry(0.16, 0.26, 18, 8); poleG.translate(0, 9, 0);
    const headG = new THREE.BoxGeometry(3.2, 0.45, 0.6);
    const coneG = new THREE.ConeGeometry(5.5, 17.5, 20, 1, true); coneG.translate(0, -8.75, 0);
    const poles = new THREE.InstancedMesh(poleG, M.pole, idx.length), heads = new THREE.InstancedMesh(headG, M.lamp, idx.length), cones = new THREE.InstancedMesh(coneG, M.beam, idx.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new V3(1, 1, 1), e = new THREE.Euler();
    idx.forEach((i, k) => {
      const sg = k % 2 ? 1 : -1, o = sg > 0 ? wallL(i) + 2.6 : lastR(i) - 2.6;   /* beside the road out of the pit lane, not on it */
      const p = W3(C[i][0] + nrm[i][0] * o, C[i][1] + nrm[i][1] * o);
      const yaw = Math.atan2(tan[i][1], tan[i][0]);
      poles.setMatrixAt(k, m4.compose(p, q.identity(), one));
      e.set(sg > 0 ? -0.45 : 0.45, yaw, 0, 'YXZ');
      heads.setMatrixAt(k, m4.compose(p.clone().setY(18), q.setFromEuler(e), one));
      const toward = W3(C[i][0] + nrm[i][0] * o * 0.55, C[i][1] + nrm[i][1] * o * 0.55);
      const ap = p.clone().setY(18), dir = toward.clone().setY(0).sub(ap).normalize();
      q.setFromUnitVectors(new V3(0, -1, 0), dir);
      cones.setMatrixAt(k, m4.compose(ap, q, new V3(1, ap.distanceTo(toward.setY(0)) / 17.5, 1)));
      masts.push({ p: ap, aim: toward, i, side: sg });
    });
    cones.renderOrder = 2;
    scene.add(poles, heads, cones); old.masts = [poles, heads];
  }

  /* start gantry over the line */
  const gantryLamps = [];
  const lampOff = new THREE.MeshBasicMaterial({ color: 0x2a0503 }), lampOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.5, 0.25), toneMapped: false });
  {
    const g = new THREE.Group(), i = 0;
    g.position.copy(W3(C[i][0], C[i][1]));
    g.rotation.y = Math.atan2(tan[i][1], tan[i][0]);
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.5, metalness: 0.6 }); old.gantry = [];
    for (const z of [-9.6, 9.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 7.2, 10), dark); p.position.set(0, 3.6, z); g.add(p); old.gantry.push(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 19.6), dark); beam.position.set(0, 6.9, 0); g.add(beam);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.15, 2.8), dark); panel.position.set(-0.1, 6.05, 0); g.add(panel); old.gantry.push(beam, panel);
    const lg = new THREE.CircleGeometry(0.17, 20);
    for (let c = 0; c < 5; c++) {
      const col = [];
      for (const y of [5.8, 6.3]) { const m = new THREE.Mesh(lg, lampOff); m.position.set(-0.31, y, (c - 2) * 0.52); m.rotation.y = -Math.PI / 2; g.add(m); col.push(m); }
      gantryLamps.push(col);
    }
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 14), M.white); line.rotation.x = -Math.PI / 2; line.position.y = 0.012; g.add(line);
    scene.add(g);
  }

  /* braking boards before the slowest corners */
  {
    const env = []; const vmin = [];
    for (let i = 0; i < N; i++) env.push(Math.abs(TR.kap[i]));
    const apexes = [];
    for (let i = 0; i < N; i++) { const k = env[i]; if (k > 1 / 60) { let best = true; for (let d = -40; d <= 40; d++) if (env[(i + d + N) % N] > k) { best = false; break; } if (best) apexes.push(i); } }
    const stepR = L / N;
    const post = new THREE.MeshStandardMaterial({ color: 0x444851 }), boards = old.boards = new THREE.Group(); scene.add(boards);
    const face = {}; for (const d of [100, 200, 300]) { const map = boardT(d); face[d] = new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }); }
    apexes.forEach(ai => {
      const sideSign = TR.kap[ai] < 0 ? 1 : -1;
      for (const d of [100, 200, 300]) {
        const i = ((ai - Math.round((d + 40) / stepR)) % N + N) % N;
        const o = sideSign * 10.5;
        const p = W3(C[i][0] + nrm[i][0] * o, C[i][1] + nrm[i][1] * o);
        const board = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.95), face[d]);
        board.position.copy(p).setY(1.9);
        board.rotation.y = Math.atan2(tan[i][1], tan[i][0]) - Math.PI / 2;
        const pst = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), post); pst.position.copy(p).setY(0.5);
        boards.add(board, pst);
      }
    });
    mergeByMaterial(boards);
  }
  return { gantryLamps, lampOn, lampOff, masts, wallL, wallR: seenR, lastR, old };
}

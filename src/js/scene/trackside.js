import * as THREE from 'three';
import { V3, W3 } from './util.js';

/* ---------- around the track: grandstand and crowd, pit buildings, distant city ---------- */
export function buildTrackside(scene, TR, M, rnd, { strip, add }, kit) {
  const { C, N, nrm } = TR;
  /* grandstand, crowd and the pit complex along the main straight */
  const i0 = N - Math.round(160 / TR.stepC), i1 = N + Math.round(430 / TR.stepC), old = [];   /* old: what the models of environment.js replace */
  for (let j = 0; j < 8; j++) {
    const a = 25 + j * 1.7, y = 1.0 + j * 1.15;
    old.push(add(strip(a, a + 1.7, y, y, i0, i1, 10), M.stand));
    old.push(add(strip(a, a, y - 1.15, y, i0, i1, 10), M.stand));
  }
  old.push(add(strip(38.6, 38.6, 0, 12.5, i0, i1, 10), M.stand));
  let crowdN = 4200, crowdPos = new Float32Array(crowdN * 3), crowdCol = new Float32Array(crowdN * 3);
  {
    const pal = [[0.9, 0.9, 0.88], [0.9, 0.15, 0.1], [0.95, 0.8, 0.2], [0.2, 0.4, 0.9], [0.25, 0.25, 0.28], [0.6, 0.6, 0.62]];
    for (let k = 0; k < crowdN; k++) {
      const i = (i0 + Math.floor(rnd() * (i1 - i0))) % N, j = Math.floor(rnd() * 8), o = 25.5 + j * 1.7 + rnd() * 0.7;
      crowdPos.set([C[i][0] + nrm[i][0] * o + (rnd() - 0.5) * 1.5, 1.45 + j * 1.15, -(C[i][1] + nrm[i][1] * o)], k * 3);
      const c = pal[Math.floor(rnd() * pal.length)];
      crowdCol.set(c.map(x => x * (0.35 + rnd() * 0.4)), k * 3);
    }
  }
  { const crowd = kit.points({ positions: crowdPos, colors: crowdCol, size: 0.5 }).object; scene.add(crowd); old.push(crowd); }
  const flashN = 60, flashPos = new Float32Array(flashN * 3).fill(-50), flashes = kit.points({ positions: flashPos, size: 0.7, color: new THREE.Color(6, 6, 6) });
  scene.add(flashes.object);
  add(strip(-33, -24, 0.004, 0.004, i0, i1, 16), M.pitlane, true);
  add(strip(-24.45, -24.2, 0.01, 0.01, i0, i1, 4), M.white);
  /* pit-lane.js takes these away when it has the building from Blender */
  const oldPit = [add(strip(-37, -37, 0, 7.5, i0, i1, 12), M.garage), add(strip(-50, -37, 7.5, 7.5, i0, i1, 20), M.roof)];

  /* distant city */
  let cityM;
  {
    const n = 300, m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    cityM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.city, n);
    const bb = C.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    for (let k = 0; k < n; k++) {
      const a = rnd() * Math.PI * 2, r = 1050 + rnd() * 900, h = 25 + rnd() ** 2 * 210, w = 30 + rnd() * 60;
      q.setFromAxisAngle(new V3(0, 1, 0), rnd() * 3);
      cityM.setMatrixAt(k, m4.compose(W3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, h / 2), q, new V3(w, h, 30 + rnd() * 60)));
    }
    scene.add(cityM); old.push(cityM);
  }

  /* per frame: the city dims in the Eras overview; camera flashes pop in the crowd */
  let flashT = 0;
  function updateCity(wEra) {
    M.city.emissiveIntensity = 1.25 * (1 - wEra); cityM.visible = wEra < 0.9;
  }
  function updateFlashes(dt) {
    flashT += dt;
    if (flashT > 0.05) { flashT = 0; for (let k = 0; k < 6; k++) { const j = Math.floor(Math.random() * flashN), c = Math.floor(Math.random() * crowdN); flashPos.set([crowdPos[c * 3], crowdPos[c * 3 + 1] + 0.1, crowdPos[c * 3 + 2]], j * 3); } for (let k = 0; k < 6; k++) flashPos[Math.floor(Math.random() * flashN) * 3 + 1] = -50; flashes.touch(); }
  }
  /* where the camera flashes come from: x, y, z of heads */
  const setSeats = heads => { crowdPos = heads; crowdN = heads.length / 3; };
  return { updateCity, updateFlashes, setSeats, old, oldPit, pitSpan: { i0, i1 } };
}

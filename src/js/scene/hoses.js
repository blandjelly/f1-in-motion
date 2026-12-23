import * as THREE from 'three';

/* ---------- the air hoses of the wheel guns ----------
   From the reels on the gantry to the guns in the hands, so they are drawn anew in every frame. A hose is a smooth curve
   (B-spline) through the air over the people's heads, down behind the man with the gun, over the ground and up to the grip.
   The curve never leaves the hull of its points, so it cannot dip into the ground. The reel takes up the slack.
   Each is a row of short tubes in one InstancedMesh: a tube bent in a vertex shader would smear in ultra. */
const R = 0.014, PARTS = 30, POINTS = 9;
const REEL = { x: 2.94, y: 3.25, z: [1.89, -0.91] };                 /* the guides under the reels, track model/assets/gantry/build.py */
const END = new THREE.Vector3(0, -0.14, -0.034), OUT = new THREE.Vector3(0, -0.975, -0.222);   /* the coupling under the grip, in the gun's own axes */

/* the share of every point in every joint, for a cubic B-spline that starts and ends in its outer points */
const SHARES = Array.from({ length: PARTS + 1 }, (_, k) => {
  const deg = 3, spans = POINTS - deg, knots = Array.from({ length: POINTS + deg + 1 }, (_, i) => Math.min(Math.max(i - deg, 0), spans));
  const u = Math.min(k / PARTS * spans, spans - 1e-9), N = (i, p) => {
    if (!p) return u >= knots[i] && u < knots[i + 1] ? 1 : 0;
    const a = knots[i + p] - knots[i], b = knots[i + p + 1] - knots[i + 1];
    return (a ? (u - knots[i]) / a * N(i, p - 1) : 0) + (b ? (knots[i + p + 1] - u) / b * N(i + 1, p - 1) : 0);
  };
  return Array.from({ length: POINTS }, (_, i) => N(i, deg));
});

/* root: the pit box; guns: the figures of buildCrew() that hold one */
export function buildHoses(root, guns) {
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(R, R, 1, 6, 1, true), new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.7 }), guns.length * PARTS);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), line = Array.from({ length: PARTS + 1 }, () => V());
  const hoses = guns.map(g => {
    const x = g.x, s = Math.sign(g.z), side = g.x - 0.34 * Math.sign(g.x), a = V(Math.sign(g.x) * REEL.x, REEL.y, REEL.z[s > 0 ? 0 : 1]);
    return { gun: g.prop, points: [a, a.clone().setY(a.y - 0.25), V(x + 0.35 * Math.sign(x), 1.9, s * 2.65), V(x, 1.0, s * 3.0), V(side, R, s * 2.9), V(side, R, s * 2.45), V(side, R, s * 2.05), V(), V()] };
  });
  const inv = new THREE.Matrix4(), local = new THREE.Matrix4(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), d = V(), size = V(1, 1, 1), mid = V();
  return {
    update() {
      inv.copy(root.matrixWorld).invert();
      hoses.forEach(({ gun, points }, h) => {
        const end = points[POINTS - 1], near = points[POINTS - 2];
        local.multiplyMatrices(inv, gun.matrixWorld); end.copy(END).applyMatrix4(local);
        near.copy(OUT).transformDirection(local).multiplyScalar(0.3).add(end); near.y = Math.max(near.y, R);
        line.forEach((p, k) => { p.set(0, 0, 0); points.forEach((c, i) => p.addScaledVector(c, SHARES[k][i])); });
        for (let k = 0; k < PARTS; k++) {
          const a = line[k], b = line[k + 1], length = d.subVectors(b, a).length();
          size.y = length + R * 0.4;                                   /* covers the gap on the outside of a bend */
          mesh.setMatrixAt(h * PARTS + k, m.compose(mid.addVectors(a, b).multiplyScalar(0.5), q.setFromUnitVectors(up, d.divideScalar(length)), size));
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

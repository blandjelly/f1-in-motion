import * as THREE from 'three';

/* ---------- night sky and the ground plane, in both graphics modes ---------- */
export function addSky(scene, M, kit) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), kit.sky());
  sky.renderOrder = -1;
  scene.add(sky);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true;
  scene.add(ground);
  return { sky, ground };
}

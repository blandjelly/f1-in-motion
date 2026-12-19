import * as THREE from 'three';

/* ---------- lights, night sky and the ground plane ---------- */
export function addLightsAndSky(scene, M) {
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x2a2018, 0.6));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 140 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0x9db8ff, 0.9);
  scene.add(fill, fill.target);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y; vec3 hor = vec3(0.20, 0.12, 0.10); vec3 mid = vec3(0.035, 0.05, 0.11); vec3 top = vec3(0.006, 0.01, 0.028); vec3 c = mix(hor, mid, smoothstep(-0.02, 0.12, h)); c = mix(c, top, smoothstep(0.12, 0.65, h)); gl_FragColor = vec4(c, 1.0); }'
  }));
  sky.renderOrder = -1;
  scene.add(sky);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), M.grass);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true;
  scene.add(ground);
  return { key, fill, sky, ground };
}

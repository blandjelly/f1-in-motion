/* ---------- renderer, scene, camera and image-based lighting of the classic mode ---------- */
import * as THREE from 'three';
import { AIR } from './sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* pixel ratio of the 3D buffer: a budget of about 5 million pixels. perfWatch() in world.js lowers quality.prCut when the
   frame rate stays low. Shared with the ultra mode. */
export function makeQuality() {
  const quality = { prCut: 1 };
  return { quality, targetPR: () => Math.max(0.5, Math.min(devicePixelRatio, 1.5, Math.sqrt(5e6 / (innerWidth * innerHeight))) * quality.prCut) };
}
/* fog and camera, shared with the ultra mode */
export function makeScene() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b0e18, AIR.density);   /* only its density counts: air() of the kits draws the haze */
  return { scene, camera: new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.08, 12000) };
}

export function createStage() {
  const canvas = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const { quality, targetPR } = makeQuality();
  renderer.setPixelRatio(targetPR());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const { scene, camera } = makeScene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  return { renderer, scene, camera, aniso, quality, targetPR, minFps: 40 };
}

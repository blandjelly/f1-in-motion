/* ---------- renderer, scene, camera and image-based lighting ---------- */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createStage() {
  const canvas = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  /* quality.prCut is lowered by perfWatch() in index.js when the frame rate stays low */
  const quality = { prCut: 1 };
  /* 3D buffer budget: about 5 million pixels */
  const targetPR = () => Math.max(0.5, Math.min(devicePixelRatio, 1.5, Math.sqrt(5e6 / (innerWidth * innerHeight))) * quality.prCut);
  renderer.setPixelRatio(targetPR());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b0e18, 0.0011);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.08, 12000);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  return { renderer, scene, camera, aniso, quality, targetPR };
}

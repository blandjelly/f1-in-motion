/* ---------- renderer, scene, camera and image-based lighting of the ultra mode ---------- */
import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeQuality, makeScene } from '../scene/stage.js';

export async function createStage() {
  const { quality, targetPR } = makeQuality();
  const renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('stage'), powerPreference: 'high-performance' });
  renderer.setPixelRatio(targetPR());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) throw new Error('the renderer fell back to WebGL');
  /* the graphics card was reset or taken away: carry on in the classic mode */
  renderer.onDeviceLost = info => { console.error('WebGPU device lost:', info.message); window.F1.gfx.choose('classic', 'The graphics card stopped ultra graphics, so classic graphics are on'); };
  const { scene, camera } = makeScene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  return { renderer, scene, camera, aniso: Math.min(16, renderer.getMaxAnisotropy()), quality, targetPR, shadowSize: 4096 };
}

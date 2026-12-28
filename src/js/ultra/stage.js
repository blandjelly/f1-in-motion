/* ---------- renderer, scene, camera and reflections of the ultra mode ---------- */
import * as THREE from 'three/webgpu';
import { makeQuality, makeScene } from '../scene/stage.js';
import { ShiftedClusteredLighting } from './lighting.js';
import { createReflections } from './reflections.js';
import { sharperTextures } from './sharp.js';

export async function createStage() {
  const { quality, targetPR } = makeQuality();
  const renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('stage'), powerPreference: 'high-performance' });
  renderer.setPixelRatio(targetPR());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMappingExposure = 1.1;   /* the tone mapping itself is in post.js */
  renderer.lighting = new ShiftedClusteredLighting(512);   /* about two hundred lamps, see night.js */
  renderer.shadowMap.enabled = true;
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) throw new Error('the renderer fell back to WebGL');
  sharperTextures(renderer, -0.5);
  /* the graphics card was reset or taken away: carry on in the classic mode */
  renderer.onDeviceLost = info => { console.error('WebGPU device lost:', info.message); window.F1.gfx.choose('classic', 'The graphics card stopped ultra graphics, so classic graphics are on'); };
  const { scene, camera } = makeScene();
  const reflections = createReflections(renderer);
  scene.environment = reflections.texture;
  return { renderer, scene, camera, aniso: Math.min(16, renderer.getMaxAnisotropy()), quality, targetPR, minFps: 54, reflections };
}

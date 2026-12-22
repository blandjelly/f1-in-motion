/* ---------- post-processing of the ultra mode ---------- */
import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

export function createOutput(renderer, scene, camera) {
  const pipeline = new THREE.RenderPipeline(renderer), scenePass = pass(scene, camera, { samples: 4 }), color = scenePass.getTextureNode();
  pipeline.outputNode = color.add(bloom(color, 0.75, 0.45, 1.8));
  return {
    render: () => pipeline.render(),
    resize() {},   /* the passes follow the renderer's size */
    degrade: () => false,
    /* compileAsync() skips what the camera does not see, so culling is off meanwhile: every chapter needs its shaders */
    async compile() {
      const culled = [];
      scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      try { await scenePass.compileAsync(renderer); } finally { for (const o of culled) o.frustumCulled = true; }
    }
  };
}

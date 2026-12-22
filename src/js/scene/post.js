import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ---------- post-processing of the classic mode: antialiasing, bloom on the bright lights ---------- */
export function createOutput(renderer, scene, camera) {
  /* the scene is drawn into this target, so the canvas's own antialiasing does not apply: 4x MSAA here */
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.75, 0.45, 1.8);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let smooth = true;
  return {
    render: () => composer.render(),
    finished() {},   /* WebGL waits by itself */
    compile() {
      renderer.setRenderTarget(composer.renderTarget1);   /* the shaders depend on the target */
      const done = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return done;
    },
    resize(pr) { composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight); },
    degrade() {
      if (!smooth) return false;
      smooth = false;
      for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = 0; rt.dispose(); }
      return true;
    }
  };
}

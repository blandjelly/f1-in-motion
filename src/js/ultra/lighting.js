/* ---------- clustered lights for a camera with a shifted picture ----------
   ClusteredLighting sorts the lamps into boxes of the view as if the camera looked through the middle of the screen. The page
   shifts the picture sideways to make room for the text panels (setViewOffset in scene/camera.js), and Three.js 0.188 ignores
   that: lamps end up in the wrong boxes and parts of the track stay dark. Here the lamps are slanted by the same amount before
   the sorting, which puts them back. */
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
import ClusteredLightsNode from 'three/addons/tsl/lighting/ClusteredLightsNode.js';
import { mix, vec2, vec3 } from 'three/tsl';

class ShiftedLightsNode extends ClusteredLightsNode {
  static get type() { return 'ShiftedLightsNode'; }
  setupDirectLight(builder, node, data) {
    const { ao } = builder.context;
    if (ao && !node.light?.castShadow && !builder.material.transparent) data = { ...data, lightColor: data.lightColor.mul(mix(1, ao, LEAK)) };
    super.setupDirectLight(builder, node, data);
  }
  _getLightBounds(index) {
    const { center, radius } = super._getLightBounds(index), P = this._cameraProjectionMatrix;
    const slant = vec2(P.element(2).element(0).div(P.element(0).element(0)), P.element(2).element(1).div(P.element(1).element(1)));
    return { center: vec3(center.xy.add(slant.mul(center.z)), center.z), radius: radius.mul(slant.length().add(1)) };
  }
}

/* how much of the light of the lamps without shadows is lost in corners and gaps, where post.js finds that little of the surroundings is seen */
const LEAK = 0.75;

export class ShiftedClusteredLighting extends ClusteredLighting {
  createNode(lights = []) { return new ShiftedLightsNode(this.maxLights, this.tileSize, this.zSlices, this.maxLightsPerCluster).setLights(lights); }
}

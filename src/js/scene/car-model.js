import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { V3, clamp, lerp, sstep } from './util.js';
import { COMPOUND } from './car.js';
import { makeInternals } from './internals.js';

/* ---------- the car from a GLB file ----------
   loadCarModel(url) prepares the shared asset once; makeModelCar(asset, opt) builds a car from it with the
   interface described in car.js. The file's own axes are nose +z, left +x, up +y, origin on the ground between
   the axles. Moving parts are found by node name:
     Wheel_FL|FR|RL|RR          steering pivot, with the upright and caliper
     Wheel_*_Spin               rotating wheel
     SteeringRack, SteeringWheel, Driver_Arms (morph targets L1..L4, R1..R4)
     RearWing_Flap_Pivot, FrontWing_Flaps_Pivot                                                        */
const TAGS = ['FL', 'FR', 'RL', 'RR'];
const WHEEL_R = { F: 0.3525, R: 0.355 }, WHEEL_W = { F: 0.28, R: 0.375 };
const STEER_MAX = 0.35, ARM_STEP = 0.0875, ARM_KEYS = 4;
const FLAP_OPEN = { rear: -0.42, front: -0.17 };

/* tune(material) adapts the file's materials to the graphics mode, or returns another one to use instead; onProgress gets the download's ProgressEvents */
/* the loader gives every material its own copy of a picture they share, and WebGPU stores each copy on the graphics card: the
   occlusion map alone would take 3 GB. Copies with the same settings become one texture again */
function shareTextures(material, textures) {
  for (const slot in material) {
    const t = material[slot]; if (!t || !t.isTexture) continue;
    const key = [t.source.uuid, t.channel, t.colorSpace, t.flipY, t.wrapS, t.wrapT, t.minFilter, t.magFilter, t.offset.toArray(), t.repeat.toArray(), t.rotation].join();
    if (!textures.has(key)) textures.set(key, t);
    material[slot] = textures.get(key);
  }
}

export async function loadCarModel(url, tune = () => {}, onProgress) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, onProgress);
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  for (const tag of TAGS) splitRim(model, tag);
  const seen = new Map(), textures = new Map();
  model.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material; if (!seen.has(m)) { shareTextures(m, textures); seen.set(m, tune(m) || m); }
    o.material = seen.get(m);
  });
  const plainTyre = [...seen.keys()].find(m => m.name === 'M_Tyre');
  return { model, plainTyre, tyreMaps: tyreMaps(model) };
}
const materialOf = (o, name, except) => { let r = null; o.traverse(m => { if (m.isMesh && m.material.name === name && m.name !== except) r = m; }); return r; };

/* the spokes become their own mesh, so they can give way to a blurred disc at speed; barrel and hub stay */
function splitRim(model, tag) {
  const spin = model.getObjectByName(`Wheel_${tag}_Spin`), rim = materialOf(spin, 'M_Rim'), g = rim.geometry;
  const toSpin = new THREE.Matrix4().copy(spin.matrixWorld).invert().multiply(rim.matrixWorld), v = new V3(), pos = g.attributes.position, idx = g.index;
  const rad = Float32Array.from({ length: pos.count }, (_, i) => { v.fromBufferAttribute(pos, i).applyMatrix4(toSpin); return Math.hypot(v.y, v.z); });
  const keep = [], spokes = [];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)], r = (rad[t[0]] + rad[t[1]] + rad[t[2]]) / 3, far = Math.max(rad[t[0]], rad[t[1]], rad[t[2]]);
    (r < 0.207 && far > 0.081 ? spokes : keep).push(...t);   /* also the roots of the spokes, or they stay behind on the hub as thorns */
  }
  const part = ix => { const p = new THREE.BufferGeometry(); for (const k in g.attributes) p.setAttribute(k, g.attributes[k]); p.setIndex(ix); return p; };
  const sp = new THREE.Mesh(part(spokes), rim.material); sp.name = 'Spokes';
  sp.position.copy(rim.position); sp.quaternion.copy(rim.quaternion); sp.scale.copy(rim.scale);
  rim.geometry = part(keep); rim.parent.add(sp);
}

/* a hot disc: the band where the pads touch it is orange, its rim and its bell stay dark red, and fine rings show the worn carbon, so that it looks hot and not
   molten. Only rings: anything else would have to turn with the wheel. The places in the picture go by the distance from the axle */
let heat = null;
function heatMap(disc, spin, material) {
  const g = disc.geometry;
  if (!g.attributes.uv3) {
    const pos = g.attributes.position, v = new V3(), to = new THREE.Matrix4().copy(spin.matrixWorld).invert().multiply(disc.matrixWorld);
    const r = Float32Array.from({ length: pos.count }, (_, i) => { v.fromBufferAttribute(pos, i).applyMatrix4(to); return Math.hypot(v.y, v.z); }), most = r.reduce((a, b) => Math.max(a, b)), least = r.reduce((a, b) => Math.min(a, b)), uv = new Float32Array(pos.count * 2).fill(0.5);
    r.forEach((x, i) => { uv[i * 2] = (x - least) / (most - least); });
    g.setAttribute('uv3', new THREE.BufferAttribute(uv, 2));
  }
  if (!heat) {
    const n = 256, c = document.createElement('canvas'), q = c.getContext('2d'), row = q.createImageData(n, 1), srgb = x => 255 * (x <= 0.0031 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055); c.width = n; c.height = 1;
    for (let k = 0; k < n; k++) {
      const at = k / (n - 1), worn = 0.5 + 0.5 * Math.sin(at * 61) * Math.sin(at * 23 + 1.7), hot = Math.exp(-(((at - 0.64) / 0.27) ** 2)) * (0.74 + 0.26 * worn);
      row.data.set([hot ** 1.4, 0.36 * hot ** 2.6, 0.05 * hot ** 4].map(x => srgb(x)).concat(255), k * 4);
    }
    q.putImageData(row, 0, 0);
    heat = new THREE.CanvasTexture(c); heat.colorSpace = THREE.SRGBColorSpace; heat.channel = 3;
  }
  material.emissiveMap = heat; material.emissiveIntensity = 0;
}

/* ten spokes at speed: a dished ring whose opacity is the share of each radius the spokes cover */
function blurRing(w, side) {
  const face = w / 2 - 0.055, prof = [[0.07, -0.034], [0.11, -0.022], [0.14, -0.016], [0.17, -0.01], [0.209, -0.012]], seg = 48;
  const pos = [], col = [], idx = [];
  for (const [r, a] of prof) for (let j = 0; j <= seg; j++) {
    const t = j / seg * Math.PI * 2;
    pos.push(side * (face + a), Math.cos(t) * r, Math.sin(t) * r);
    col.push(1, 1, 1, Math.min(0.85, 10 * 0.026 * (1.2 - r * 2) / (2 * Math.PI * r) * 1.25));
  }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* sidewall lettering per compound. The atlas has the soft tyre only, so the others are drawn over a copy of
   its two tyre strips (x, y, w, h in the 4096 x 2048 atlas). */
const STRIP = { x: 8, y: 317, w: 1448, h: 404 }, LABEL = { x: 16, y: 325, w: 1426, h: 158 };
const GRADE = { Soft: 'S3', Medium: 'S2', Hard: 'S1', Intermediate: '' };   /* the slicks have a number too */
function tyreMaps(model) {
  const atlas = materialOf(model.getObjectByName('Wheel_FL_Spin'), 'M_Decal').material.map, img = atlas.image, k = img.width / 4096, out = {};
  for (const name in GRADE) {
    const c = document.createElement('canvas'); c.width = Math.round(STRIP.w * k); c.height = Math.round(STRIP.h * k);
    const g = c.getContext('2d');
    g.drawImage(img, STRIP.x * k, STRIP.y * k, STRIP.w * k, STRIP.h * k, 0, 0, c.width, c.height);
    if (name !== 'Soft') {
      g.scale(c.width / STRIP.w, c.height / STRIP.h); g.translate(LABEL.x - STRIP.x, LABEL.y - STRIP.y);
      g.clearRect(-4, -4, LABEL.w + 8, LABEL.h + 8);
      g.font = 'italic 800 150px "Barlow Condensed", Impact, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#eef1f4';
      const mid = LABEL.h / 2 + 8, put = (s, x, w) => { const m = g.measureText(s).width; g.save(); g.translate(x, 0); g.scale(w / m, 1); g.fillText(s, 0, mid); g.restore(); };
      put('GRIPLINE', 30, 640);
      if (!GRADE[name]) put(name.toUpperCase(), 730, 660);
      else {
        g.beginPath(); g.moveTo(752, 14); g.lineTo(962, 14); g.lineTo(930, 144); g.lineTo(720, 144); g.fill();
        put(name.toUpperCase(), 1010, name === 'Hard' ? 330 : 390);
        g.globalCompositeOperation = 'destination-out'; put(GRADE[name], 782, 120);
      }
    }
    const t = out[name] = new THREE.CanvasTexture(c);
    t.colorSpace = atlas.colorSpace; t.flipY = false; t.anisotropy = 8; t.channel = atlas.channel;
    t.repeat.set(4096 / STRIP.w, 2048 / STRIP.h); t.offset.set(-STRIP.x / STRIP.w, -STRIP.y / STRIP.h);
  }
  return out;
}

export function makeModelCar(asset, opt = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), model = asset.model.clone(true), get = n => model.getObjectByName(n);
  /* own copies of the materials that change while driving; the rest are shared between the cars */
  const own = new Map();
  body.name = 'Body';
  const ownMat = (m, key = m) => { if (!own.has(key)) own.set(key, m.clone()); return own.get(key); };
  const bodyMeshes = [];

  /* wheels: steering pivot > (hub: disc, stays on the car in a pit stop) + (spin: tyre and rim) + upright */
  const wheelAxes = new THREE.Group(); wheelAxes.rotation.y = Math.PI / 2; root.add(wheelAxes);
  model.updateMatrixWorld(true);
  const bandM = ownMat(materialOf(model, 'M_Tyre_Band').material), textM = ownMat(materialOf(get('Wheel_FL_Spin'), 'M_Decal').material, 'tyre text');
  const wheels = TAGS.map((tag, k) => {
    const steer = get('Wheel_' + tag), spin = get(`Wheel_${tag}_Spin`), side = tag[1] === 'L' ? 1 : -1;
    const hub = new THREE.Group(); hub.position.copy(spin.position); steer.add(hub); hub.updateMatrixWorld(true);
    const discMesh = materialOf(spin, 'M_Brake_Disc'), bell = materialOf(spin, 'M_Titanium');
    for (const o of [discMesh, bell]) if (o) hub.attach(o);
    const discM = discMesh.material = ownMat(discMesh.material, 'disc' + k);
    heatMap(discMesh, spin, discM);
    materialOf(spin, 'M_Tyre_Band').material = bandM;
    const text = materialOf(spin, 'M_Decal'); text.material = textM;
    const blurM = new THREE.MeshStandardMaterial({ color: 0x1d2026, metalness: 0.8, roughness: 0.42, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const blur = new THREE.Mesh(blurRing(WHEEL_W[tag[0]], side), blurM); blur.name = 'SpokesBlur'; spin.add(blur);
    /* the round parts look the same at any angle: they stay still, so motion blur does not take their spin for movement */
    const still = new THREE.Group(); still.name = `Wheel_${tag}_Still`; spin.add(still);
    for (const name of ['M_Tyre', 'M_Tyre_Band', 'M_Rim', 'M_Rim_Lip']) { const o = materialOf(spin, name, 'Spokes'); if (o) still.attach(o); }
    let spokes = null; spin.traverse(o => { if (o.name === 'Spokes') spokes = o; });
    wheelAxes.add(steer);
    return { steer, spin, still, solid: null, tyre: materialOf(still, 'M_Tyre'), hub, spokes, blur, discM, side, r: WHEEL_R[tag[0]], x0: spin.position.x, front: tag[0] === 'F' };
  });

  /* everything that is left pitches and rolls with the body */
  const bodyAxes = new THREE.Group(); bodyAxes.rotation.y = Math.PI / 2; bodyAxes.add(model); body.add(bodyAxes); root.add(body);
  const lightM = ownMat(materialOf(model, 'M_Light_Red').material), lightOn = lightM.emissiveIntensity * 1.6, rainMats = [lightM];
  model.traverse(o => {
    if (!o.isMesh) return;
    if (own.has(o.material)) o.material = ownMat(o.material);
    bodyMeshes.push(o);
  });
  root.traverse(o => {
    if (!o.isMesh || o.name === 'SpokesBlur') return;
    const flat = o.material.name === 'M_Decal' || o.material.name === 'M_Gap';   /* thin skins just above the surface */
    o.castShadow = !flat; o.receiveShadow = true;
    if (flat) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -1; o.material.polygonOffsetUnits = -40; }
    if (o.material.map) o.material.map.anisotropy = 8;
  });
  const arms = []; get('Driver_Arms').traverse(o => { if (o.morphTargetInfluences) { o.frustumCulled = false; arms.push(o); } });
  const rack = get('SteeringRack'), steeringWheel = get('SteeringWheel'), rearFlap = get('RearWing_Flap_Pivot'), frontFlaps = get('FrontWing_Flaps_Pivot');

  /* the arms' poses are baked every ARM_STEP rad of steering: blend the two neighbours */
  function setArms(steer) {
    const side = steer >= 0 ? 'L' : 'R', f = Math.abs(steer) / ARM_STEP, k = Math.min(Math.floor(f), ARM_KEYS - 1), t = f - k;
    for (const m of arms) { const inf = m.morphTargetInfluences, d = m.morphTargetDictionary; inf.fill(0); if (k > 0) inf[d[side + k]] = 1 - t; inf[d[side + (k + 1)]] = t; }
  }

  const api = {
    root, body, wheels,
    onboard: { p: [-0.36, 1.27, 0], t: [14, 0.62, 0] },
    wheelPos: [[1.7, 0.8], [1.7, -0.8], [-1.7, 0.755], [-1.7, -0.755]], ends: [2.93, -2.5],
    air: { top: 1.2, tip: [-2.42, 0.97, 0.59] },
    setCompound(name) { bandM.color.set(COMPOUND[name]); textM.map = asset.tyreMaps[name]; for (const w of wheels) w.tyre.userData.grooves = name === 'Intermediate' ? 1 : 0; },
    setRain(on) { for (const m of rainMats) m.emissiveIntensity = on ? lightOn : 0.05; },
    slideWheels(out, shown = true) { for (const w of wheels) { w.spin.visible = shown; w.spin.position.x = w.x0 + w.side * out; } },
    spareWheel() {
      const band = bandM.clone(), text = textM.clone(); text.opacity = 1;
      return {
        material: name => (name === 'M_Tyre_Band' ? band : name === 'M_Decal' ? text : name === 'M_Tyre' ? asset.plainTyre : materialOf(wheels[0].spin, name, 'Spokes').material),
        setCompound(name) { band.color.set(COMPOUND[name]); text.map = asset.tyreMaps[name]; }
      };
    }
  };
  api.setCompound('Medium'); api.setRain(false);

  let flap = 0, flapF = 0;
  api.update = (dt, v, steer, pitch, roll, flapOpen, glow, lock) => {
    /* a stiff ground-effect car: small angles, or the floor would dip into the track */
    body.rotation.z = pitch * 0.35; body.rotation.x = roll * 0.5;
    steer = clamp(steer, -STEER_MAX, STEER_MAX);
    wheels.forEach((w, k) => {
      const own = v * (1 - (lock ? lock[k] : 0)), blurK = clamp((own - 3) / 6, 0, 1);   /* ten spokes: above 9 m/s a camera sees no single one any more */
      w.spin.rotation.x = (w.spin.rotation.x + own / w.r * dt) % (Math.PI * 2); w.still.rotation.x = -w.spin.rotation.x; if (blurK < 1) w.hub.rotation.x = w.spin.rotation.x;
      w.tyre.userData.turn = w.spin.rotation.x; w.tyre.userData.blur = blurK;   /* for the tread, see ultra/car-surfaces.js */
      if (w.front) w.steer.rotation.y = steer;
      w.blur.visible = blurK > 0; w.blur.material.opacity = blurK; w.spokes.visible = blurK < 0.98; if (w.solid) w.solid.visible = w.spokes.visible;
if (glow) { const g = glow[k]; w.discM.emissiveIntensity = g * 4.2; w.discM.emissive.setRGB(1, lerp(0.3, 1, g), g); }   /* redder while it is less hot */
    });
    textM.opacity = lerp(1, 0.12, clamp((v - 3) / 6, 0, 1));
    rack.position.x = 0.09 * Math.sin(steer); steeringWheel.rotation.z = -steer * 4; setArms(steer);
    flap += ((flapOpen === true ? 1 : 0) - flap) * Math.min(1, dt * 7); flapF += ((flapOpen ? 1 : 0) - flapF) * Math.min(1, dt * 7);
    rearFlap.rotation.x = FLAP_OPEN.rear * flap; frontFlaps.rotation.x = FLAP_OPEN.front * flapF;
  };

  /* x-ray: the body fades to a ghost with glowing outlines (opt.xray is the shader kit). Each material gets two see-through
     copies, one for each half of the fade, and the meshes switch between them: changing `transparent` or `depthWrite` on a
     material in use would rebuild its shader and stop the picture */
  if (opt.xray) {
    const outline = opt.xray.xray(), looks = new Map();
    for (const { material: m } of bodyMeshes) {
      if (looks.has(m)) continue;
      const fade = m.clone(), ghost = m.clone(); fade.transparent = ghost.transparent = true; ghost.depthWrite = false;
      looks.set(m, [m, fade, ghost]);
      if (m === lightM) rainMats.push(fade, ghost);
    }
    const skins = bodyMeshes.map(o => ({ o, looks: looks.get(o.material) }));
    const shells = bodyMeshes.filter(o => !o.morphTargetInfluences && o.material.name !== 'M_Decal' && o.material.name !== 'M_Gap').map(o => {
      const s = new THREE.Mesh(o.geometry, outline.material); s.visible = false; o.add(s); return s;
    });
    /* drawn last and only into the depth, or the motion blur of the classic mode would take the ghost for the road behind it */
    const depth = opt.xray.ghostDepth ? opt.xray.ghostDepth() : null, solids = depth ? bodyMeshes.filter(o => !o.morphTargetInfluences && o.material.name !== 'M_Decal' && o.material.name !== 'M_Gap').map(o => {
      const s = new THREE.Mesh(o.geometry, depth); s.visible = false; s.renderOrder = 100; o.add(s); return s;
    }) : [];
    const inside = makeInternals(body, opt.xray, -0.05);
    let look = 0;
    api.setXray = (x, dt, mode) => {
      const next = x <= 0.01 ? 0 : x < 0.45 ? 1 : 2;
      if (next !== look) { look = next; for (const s of skins) s.o.material = s.looks[look]; for (const s of shells) s.visible = look > 0; for (const s of solids) s.visible = look === 2; }
      if (look) for (const l of looks.values()) l[look].opacity = l[0].opacity * (1 - x * 0.9);
      outline.set(x);
      inside.set(x, dt, mode);
    };
  }
  return api;
}

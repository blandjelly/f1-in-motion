import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { V3, download, makeRnd, onTop } from './util.js';
import { join, mergeByMaterial } from './merge.js';
import { copies } from './pit-lane.js';
import { buildGround } from './ground.js';
import { CITY, FENCE, LANDMARKS, PEOPLE, READY, RUNS, SCAFFOLD, SLOTS, STAND, place, placeCity, placeRun, seats } from './env-layout.js';

/* ---------- everything around the track, from Blender models ----------
   They replace the ones built in code (circuit.js and trackside.js), which stay when the file does not load. Models that are still grey
   boxes show only with ?env=mockup in the address, see READY in env-layout.js.
   One file per graphics mode (environment.glb, environment_lite.glb) with one node per model, named as in SLOTS of env-layout.js,
   which also says where the copies stand. Materials: M_Env_Palette holds all plain colours; the page draws the pictures for
   M_Env_Screen and M_Env_Show, gives M_Env_Lamp the brightness of the mode's floodlights and colours M_Env_Cloth person by person.
   look: how bright the mode shows things that glow: { glow, windows, boards, screens, show, fence, ground } */
export async function loadEnvironment({ file, look, progress }) {
  try {
    const gltf = await download(p => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(file, p), { progress });
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if (!o.isMesh) return; if (o.material.name === 'M_Env_Sign') onTop(o.material); for (const t of [o.material.map, o.material.emissiveMap]) if (t && /signs/.test(t.name)) t.anisotropy = 8; });   /* not the windows of the city: sharper from the side means more flicker */
    return { models: new Map(gltf.scene.children.map(n => [n.name, n])), look };
  } catch (e) { console.warn('Models of the surroundings not loaded, using the built-in ones:', e.message); return null; }
}

const FENCE_TILE = 0.5;
/* the boards on the walls: 6 m each, the colours of the lamps in ultra/night.js. Pictures cut from the atlas of signs: x, y, width, height */
const BRANDS = { heliova: [0, 228, 627, 178], vectrail: [417, 564, 687, 138], nimbryx: [0, 722, 728, 128], torvane: [728, 722, 728, 128] };
const CLOTHES = [0xc9cbce, 0xc9cbce, 0xc9cbce, 0x8d939c, 0x8d939c, 0x23262d, 0x23262d, 0x23262d, 0x1c3a78, 0x1c3a78, 0xd9602f, 0x9c3a34, 0x5b83b0, 0xb79c5a, 0x5f7260].map(c => new THREE.Color(c));

export function buildEnvironment(scene, TR, env, { circuit, trackside, ribbons, M, T, aniso, F1 }) {
  const { models, look } = env, { strip } = ribbons, edges = { wallL: circuit.wallL, lastR: circuit.lastR };
  const rnd = makeRnd(CITY.seed), people = makeRnd(41), windows = makeRnd(77);
  const has = name => F1.gfx.env === 'mockup' || READY.includes(name), start = has('start_gantry');
  for (const o of [...circuit.old.masts, ...(start ? circuit.old.gantry : []), ...circuit.old.led, circuit.old.boards, ...trackside.old]) o.removeFromParent();

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0);
  const matrixOf = p => new THREE.Matrix4().compose(new V3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), new V3(p.k, p.k, p.k));
  const spots = name => (!has(name) ? [] : RUNS[name] ? RUNS[name].flatMap(r => placeRun(TR, edges, r)) : SLOTS[name].map(s => place(TR, edges, s)));

  /* ---- materials ---- */
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  /* flip: false for the UVs of a model, true for those of a ribbon */
  const picture = (c, level, flip = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = flip; return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(level, level, level), toneMapped: false }); };
  /* models with baked shade in their vertices bring a palette of their own: the loader copies the material for them */
  let palette = null, facade = null, sign = null;
  for (const g of models.values()) g.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.name === 'M_Env_Palette') { m.emissiveIntensity = look.glow * 6; if (!palette || !m.vertexColors) palette = m; } if (m.name === 'M_Env_Facade') facade = m; if (m.name === 'M_Env_Sign') sign = m; });
  facade.emissiveIntensity = look.windows;
  const font = '"Barlow Condensed", Impact, sans-serif';
  const screens = {
    screen: picture(canvas(1024, 576, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0b1e46'); gr.addColorStop(1, '#173a86'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff5a1f'; g.fillRect(0, h - 90, w, 90); g.fillStyle = '#fff'; g.font = `italic 800 190px ${font}`; g.fillText('27', 60, 230); g.font = `800 150px ${font}`; g.fillText('342 km/h', 330, 330); g.font = `700 64px ${font}`; g.fillText('LAP 12   1:04.874', 60, h - 24);
    }), look.screens),
    timing_tower: picture(canvas(128, 1088, (g, w, h) => {
      g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.font = `800 62px ${font}`; g.fillStyle = '#ff5a1f'; g.fillText('LAP', 22, 40); g.fillStyle = '#fff'; g.fillText('12', 40, 104);
      [27, 4, 63, 16, 81, 1, 44, 14, 55, 23, 10, 31, 22, 18].forEach((n, k) => { g.fillStyle = '#7f8da3'; g.fillText(k + 1, 8, 190 + k * 64); g.fillStyle = k ? '#ffd27a' : '#ff5a1f'; g.fillText(n, 70, 190 + k * 64); });
    }), look.screens),
    marshal_post: picture(canvas(8, 8, (g, w, h) => { g.fillStyle = '#18c05a'; g.fillRect(0, 0, w, h); }), look.screens)
  };
  Object.values(screens).forEach(onTop);
  const show = picture(canvas(1024, 256, (g, w, h) => {
    g.fillStyle = '#0b1140'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 8; k++) { g.fillStyle = ['#ff5a1f', '#2a62ff', '#c02a8c', '#12306e'][k % 4]; g.beginPath(); for (let y = 0; y <= h; y += 8) g.lineTo(k * 128 + 40 * Math.sin(y / h * 5) + y * 0.5, y); for (let y = h; y >= 0; y -= 8) g.lineTo(k * 128 + 62 + 40 * Math.sin(y / h * 5) + y * 0.5, y); g.fill(); }
    g.globalCompositeOperation = 'copy'; g.filter = 'blur(6px)'; g.drawImage(g.canvas, 0, 0);
  }), look.show);
  show.map.wrapS = THREE.RepeatWrapping; show.map.repeat.set(2, 1);
  const dressed = name => (material, own) => ({ M_Env_Screen: screens[name], M_Env_Lamp: M.lamp, M_Env_Show: show }[material] || own);

  /* ---- placing ---- */
  const small = new THREE.Group(), far = new THREE.Group(), mirror = new THREE.Group(); scene.add(small, far);
  const many = (name, at, root, model = models.get(name)) => {
    const c = copies(model, at.length, dressed(name)); at.forEach((p, k) => c.move(k, p.isMatrix4 ? p : matrixOf(p)));
    for (const i of c.meshes) i.castShadow = i.receiveShadow = false;
    root.add(c.group); return c;
  };
  /* rows along the lap in pieces, so that what is behind the camera is not drawn */
  const pieces = (name, length) => { const by = new Map(); for (const p of spots(name)) { const k = `${Math.floor(p.s / length)} ${p.side}`; if (!by.has(k)) by.set(k, []); by.get(k).push(p); } for (const at of by.values()) many(name, at, small); };
  /* one mesh per material, without the empty groups that stay behind: three.js visits every object in every frame */
  const joined = g => { mergeByMaterial(g); const flat = new THREE.Group(), list = []; g.traverse(o => { if (o.isMesh) list.push(o); }); for (const o of list) { o.updateWorldMatrix(true, false); const own = o.matrixWorld.clone(); flat.add(o); own.decompose(o.position, o.quaternion, o.scale); } return flat; };
  const once = new THREE.Group();
  const single = (name, p, root = once) => { const g = models.get(name).clone(), change = dressed(name); g.applyMatrix4(matrixOf(p)); g.traverse(o => { if (o.isMesh) { o.material = change(o.material.name, o.material); o.castShadow = o.receiveShadow = false; } }); root.add(g); return g; };

  pieces('fence_post', 480); pieces('barrier', 1000); pieces('tyre_stack', 1000); pieces('palm', 700);
  many('mast', circuit.masts.map(m => place(TR, edges, { s: m.i * TR.stepC, [m.side > 0 ? 'L' : 'R']: 2.6 })), small);
  for (const name of ['stand_end', 'start_gantry', 'timing_tower', 'bridge', 'screen', 'tv_tower', 'marshal_post']) for (const p of spots(name)) single(name, p);
  /* one board per distance: same model, another picture */
  for (const n of [100, 200, 300]) { const map = T.boardT(n); map.flipY = false; screens.brake_board = onTop(new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.75, 0.75, 0.75) })); for (const s of SLOTS.brake_board) if (s.n === n) single('brake_board', place(TR, edges, s)); }
  small.add(joined(once));
  /* the start lights hang under the new gantry */
  if (start) for (const m of circuit.gantryLamps.flat()) m.position.x += SLOTS.start_gantry[0].s - 0.13;

  /* ---- people: every seat of a stand; cloth in many colours, blocks of seats that stay empty ----
     What costs time is the number of draws, not of triangles. So the people of a whole module are one mesh with one material, their
     colours in its vertices, in a few variants that take turns along the stand */
  const names = models.get('fans').children.map(n => n.name).sort(), SIT = names.filter(n => /^sit_/.test(n)).flatMap(n => (/_[cef]$/.test(n) ? [n] : [n, n, n])),   /* fewer phones, flags and raised arms */
    UP = names.filter(n => /^stand_/.test(n)), FULL = 0xffff, any = list => list[Math.floor(people() * list.length)];
  const swatches = (() => { const i = palette.map.image, c = canvas(i.width, i.height, g => g.drawImage(i, 0, 0)), d = c.getContext('2d').getImageData(0, 0, i.width, i.height).data; return (u, v) => { const k = (Math.min(i.height - 1, Math.floor(v * i.height)) * i.width + Math.min(i.width - 1, Math.floor(u * i.width))) * 4; return new THREE.Color().setRGB(d[k] / 255, d[k + 1] / 255, d[k + 2] / 255, THREE.SRGBColorSpace); }; })();
  const crowdLook = palette.clone(); crowdLook.map = null; crowdLook.color.set(0xffffff); crowdLook.vertexColors = true;
  /* a figure as plain numbers: positions, normals, places on the palette, colours; cloth: which points take the colour of the person */
  const figure = Object.fromEntries(models.get('fans').children.map(n => {
    const f = { pos: [], nor: [], uv: [], col: [], cloth: [], index: [] }, own = new V3(), turn = new THREE.Matrix3();
    let calm = null;   /* cloth has no place on the palette: it borrows one that does not glow */
    n.traverse(o => { if (o.isMesh && o.material.name === 'M_Env_Palette' && !calm) calm = [o.geometry.attributes.uv.getX(0), o.geometry.attributes.uv.getY(0)]; });
    n.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry, { position, normal, uv } = g.attributes, first = f.pos.length / 3, cloth = o.material.name === 'M_Env_Cloth'; turn.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < position.count; i++) {
        f.pos.push(...own.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)); f.nor.push(...own.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize());
        const at = cloth ? calm : [uv.getX(i), uv.getY(i)]; f.uv.push(...at); f.cloth.push(cloth); f.col.push(...(cloth ? [1, 1, 1] : swatches(...at)));
      }
      for (let i = 0; i < g.index.count; i++) f.index.push(first + g.index.getX(i));
    });
    return [n.name, f];
  }));
  function bake(list) {
    const all = list.reduce((s, p) => s + p.f.cloth.length, 0), pos = new Float32Array(all * 3), nor = new Float32Array(all * 3), uv = new Float32Array(all * 2), col = new Uint16Array(all * 4), index = new Uint32Array(list.reduce((s, p) => s + p.f.index.length, 0));
    let n = 0, at = 0; const v = new V3();
    for (const { f, m, c } of list) {
      const tint = [c.r, c.g, c.b], n0 = n;
      for (let i = 0; i < f.cloth.length; i++, n++) {
        v.fromArray(f.pos, i * 3).applyMatrix4(m).toArray(pos, n * 3); v.fromArray(f.nor, i * 3).transformDirection(m).toArray(nor, n * 3);
        uv[n * 2] = f.uv[i * 2]; uv[n * 2 + 1] = f.uv[i * 2 + 1];
        for (let k = 0; k < 3; k++) col[n * 4 + k] = Math.min(1, f.col[i * 3 + k] * (f.cloth[i] ? tint[k] : 1)) * FULL;
        col[n * 4 + 3] = FULL;
      }
      for (const i of f.index) index[at++] = n0 + i;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(g, crowdLook); mesh.updateMatrixWorld(); return mesh;
  }
  /* the people of one module, in its own axes: detailed, simple, and how many; `phones`: where flashes go off */
  function audience(profile) {
    const near = [], away = [], phones = [], gaps = Array.from({ length: 8 }, () => people() < PEOPLE.empty), turn = new THREE.Quaternion(), size = new V3(), v = new V3();
    for (const s of seats(profile)) {
      if (people() > (gaps[s.tier * 4 + s.block * 2 + (s.row > 4 ? 1 : 0)] ? 0.2 : PEOPLE.taken)) continue;
      const k = 0.93 + people() * 0.14, m = new THREE.Matrix4().compose(v.set(s.x + (people() - 0.5) * 0.12, s.y, s.z + (people() - 0.5) * 0.08), turn.setFromAxisAngle(up, (people() - 0.5) * 0.7), size.set(k, k, k));
      const type = any(people() < PEOPLE.up ? UP : SIT), c = any(CLOTHES).clone().multiplyScalar(0.75 + people() * 0.35);
      near.push({ f: figure[type], m, c }); away.push({ f: figure.far, m, c }); if (people() < 0.1) phones.push(new V3(s.x, s.y + 1.35, s.z));
    }
    return { near: bake(near), away: bake(away), phones, count: near.length };
  }
  const heads = [], v = new V3();
  /* two of the variants per piece of a stand, other two in the next */
  function crowd(modules, variants, first, root) {
    const near = new THREE.Group(), away = new THREE.Group(); root.add(near, away); let count = 0;
    for (const turn of [0, 1]) {
      const own = variants[(first + turn) % variants.length], at = modules.filter((_, k) => k % 2 === turn); if (!at.length) continue;
      many('fans', at, near, own.near); many('fans', at, away, own.away); count += own.count * at.length;
      for (const p of at) { const m = matrixOf(p); for (const h of own.phones) heads.push(...v.copy(h).applyMatrix4(m)); }
    }
    return { near, away, count };
  }
  /* pieces of a stand that change together between the detailed and the simple look. Both stay in place and only one is visible:
     moving the copies of one InstancedMesh instead would leave wrong motion behind them in ultra */
  const ranges = []; let count = 0;
  const add = (modules, profile, variants, detailed, simple) => {
    const g = new THREE.Group(); small.add(g); const c = crowd(modules, variants, ranges.length, g); count += c.count;
    many(detailed, modules, simple ? c.near : g); if (simple) many(simple, modules, c.away);
    const mid = modules.reduce((s, p) => s.add(v.set(p.x, 5, p.z)), new V3()).divideScalar(modules.length);
    ranges.push({ ...c, mid: mid.clone(), half: modules.length * profile.module / 2, on: null });
  };
  const stands = spots('stand_near'), full = Array.from({ length: PEOPLE.variants }, () => audience(STAND)), light = Array.from({ length: PEOPLE.variants }, () => audience(SCAFFOLD));
  for (let k = 0; k < stands.length; k += STAND.group) add(stands.slice(k, k + STAND.group), STAND, full, 'stand_near', 'stand_far');
  const others = spots('scaffold_stand');
  for (let k = 0; k < others.length;) { let e = k + 1; while (e < others.length && Math.hypot(others[e].x - others[e - 1].x, others[e].z - others[e - 1].z) < SCAFFOLD.module * 1.5) e++; add(others.slice(k, e), SCAFFOLD, light, 'scaffold_stand'); k = e; }
  trackside.setSeats(new Float32Array(heads));

  /* ---- boards on the walls, 6 m per picture ---- */
  const boards = picture(canvas(4096, 64, (g, w, h) => {
    const atlas = sign.map.image, all = [['#ff3a1c', 'heliova', '#fff'], ['#0b0d12', 'nimbryx', '#fff'], ['#eceef1', 'vectrail', '#0b1e46'], ['#2f6fff', 'torvane', '#fff']];
    all.forEach(([back, brand, ink], k) => {
      const x0 = k * w / 4, [x, y, bw, bh] = BRANDS[brand], full = atlas.width / 2048, tall = h * 0.72, wide = Math.min(tall * bw / bh, w / 9);
      g.fillStyle = '#07080b'; g.fillRect(x0, 0, w / 4, h); g.fillStyle = back; g.fillRect(x0 + 8, 2, w / 4 - 16, h - 4);
      /* the light parts of the sign as a stencil in one colour */
      const ghost = canvas(bw, bh, c => { c.drawImage(atlas, x * full, y * full, bw * full, bh * full, 0, 0, bw, bh); const d = c.getImageData(0, 0, bw, bh); for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = Math.max(0, Math.min(255, (d.data[i] - 60) * 2)); c.putImageData(d, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = ink; c.fillRect(0, 0, bw, bh); });
      for (const f of [0.27, 0.73]) g.drawImage(ghost, x0 + w / 4 * f - wide / 2, (h - tall) / 2, wide, tall);
    });
  }), look.boards, true);
  boards.map.wrapS = THREE.RepeatWrapping;
  const facing = boards.clone(); facing.side = THREE.BackSide;   /* seen from the track only; the backs are plain */
  /* a ribbon whose picture runs along the wall and reads the right way from the track: to the driver's left it goes with him, on the right against him */
  const along = (side, y0, y1, a, b, left) => { const g = strip(side, side, y0, y1, a, b, 24), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * (left ? 1 : -1), uv.getX(i)); return g; };
  const { N } = TR, right = circuit.old.ledRight, led = [[along(edges.wallL, 1.05, 1.42, 0, N, true), boards], [join(right.map(([side, a, b]) => along(side, 1.05, 1.42, a, b, false))), facing]];
  for (const [g, m] of led) { scene.add(new THREE.Mesh(g, m)); mirror.add(new THREE.Mesh(g, m)); }
  scene.add(new THREE.Mesh(join([strip(i => edges.wallL(i) + 0.04, i => edges.wallL(i) + 0.04, 1.05, 1.42, 0, N, 8), ...right.map(([side, a, b]) => strip(i => side(i) - 0.04, i => side(i) - 0.04, 1.05, 1.42, a, b, 8))]), M.wall));

  /* ---- the fence: the mesh is a see-through picture that averages to an even veil in the distance, so nothing flickers there ---- */
  const wire = new THREE.CanvasTexture(canvas(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3.4; const step = w / 9;
    for (let k = -9; k < 18; k++) for (const d of [1, -1]) { g.beginPath(); g.moveTo(k * step, 0); g.lineTo(k * step + d * w, h); g.stroke(); }
    g.lineWidth = 15; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();   /* a cable; u runs up the fence */
  }));
  wire.wrapS = wire.wrapT = THREE.RepeatWrapping; wire.anisotropy = aniso;
  const mesh = new THREE.MeshBasicMaterial({ map: wire, color: new THREE.Color(look.fence, look.fence, look.fence * 1.04), transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });   /* otherwise three.js draws both sides one after the other and prepares the material again each time */
  const fence = [];
  for (const { side, from, to, d } of RUNS.fence_post) {
    const wall = side === 'L' ? edges.wallL : edges.lastR, sg = side === 'L' ? 1 : -1, a = Math.round(from / TR.stepC), b = Math.round(to / TR.stepC), BEND = 3.4;
    for (const [d0, d1, y0, y1] of [[d, d, FENCE.low, BEND], [d, d - 0.5, BEND, FENCE.high]]) {
      const g = strip(i => wall(i) + sg * d0, i => wall(i) + sg * d1, y0, y1, a, b, FENCE_TILE), uv = g.attributes.uv, high = Math.hypot(y1 - y0, d1 - d0) / FENCE_TILE;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * high);
      const o = new THREE.Mesh(g, mesh); o.renderOrder = 1; small.add(o); fence.push(o);
    }
  }

  /* ---- the city and its landmarks ---- */
  /* one mesh per material for all of it: few triangles, so drawing what is behind the camera costs less than more draws */
  const skyline = new THREE.Group(); let wheel = null;
  for (const at of placeCity(rnd)) single(at.type, at, skyline).traverse(o => {   /* other windows are lit in every building and around its corners: whole windows further in the picture of 32 */
    if (!o.isMesh || o.material !== facade) return;
    const { uv, normal: n } = (o.geometry = o.geometry.clone()).attributes, own = [windows(), windows()].map(x => Math.floor(x * 32) / 32);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + own[0] + (Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? 13 / 32 : 0), uv.getY(i) + own[1]);
  });
  for (const n of LANDMARKS) for (const p of spots(n)) { const g = single(n, p, n === 'ferris_wheel' ? far : skyline); if (n === 'ferris_wheel') { single(n, p, mirror); g.traverse(o => { if (o.name === 'wheel') wheel = o; }); } }
  far.add(buildGround(TR, { aniso, level: look.ground }));
  const city = joined(skyline); far.add(city); mirror.add(city.clone());
  many('stand_far', stands, mirror); for (const p of spots('screen')) single('screen', p, mirror); for (const p of spots('bridge')) single('bridge', p, mirror);
  mirror.updateMatrixWorld(true);
  for (const g of [small, far]) { g.updateMatrixWorld(true); g.traverse(o => { if (o !== wheel) o.matrixAutoUpdate = false; }); }   /* nothing here moves but the wheel */

  /* camera: where the picture is taken from; wEra: 0..1 in the overview of Eras */
  function update(dt, camera, wEra) {
    const p = camera.position, warm = !F1.ready3d;   /* while loading everything is on, so that all shaders get built */
    for (const r of ranges) {
      const d = Math.max(0, p.distanceTo(r.mid) - r.half), near = warm || d < STAND.near * (r.on ? 1.08 : 1);
      if (near === r.on && !warm) continue;
      r.on = near; r.near.visible = near; r.away.visible = warm || !near;
    }
    if (!F1.reduce) { if (wheel) wheel.rotation.z += dt * 0.03; show.map.offset.x = (show.map.offset.x + dt * 0.006) % 1; }
  }
  return { update, mirror, parts: { small, far, fence, ranges, boards, mesh, facade, palette }, people: count };
}

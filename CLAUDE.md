# CLAUDE.md

"Formula 1 in motion": a scroll-driven page about F1 dynamics with a 3D car (Three.js from a CDN) and a physics model.
Page content is in British English (tyres, metres, colour). Code and all documentation are in English,
also the files outside this repository (`../handoff.md`, `../pit-lane-plan.md`, `../track model/`, `../bolid model/`).
**Talk to the user in Polish.**

## Where to look

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): npm commands, repo layout, "I want to… → where" table, publishing the artifact
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): load order, the `window.F1` object, module map of `sim/`, `ui/`, `scene/`, chapters, CSS
- [docs/TESTING.md](docs/TESTING.md): Playwright tests and console handles
- `../handoff.md`: what comes next and the problems that can come back; read it before starting a new part

## Commands

- `npm run dev`: serves `src/` at http://localhost:8080
- `npm test`: build + `layout`, `interactions`, `model`, `pit`, `autopilot`, `eras`, `ending` tests, run in parallel (~1.5 min)
- `npm run test:gpu`: screenshots and fps of every chapter on the real graphics card (~30 s), from `dist/` or, with `-- src`, from `src/`
- `npm run test:gpu -- ultra`: the same in the ultra graphics mode; `npm run test:graphics`: the mode switch and its fallbacks
- `npm run test:motion -- <chapter id> [ultra] [env=mockup]`: consecutive frames of a chapter, finds flicker
- `npm run test:depth -- src env=mockup`: finds surfaces that lie too close together and flicker from far away
- `npm run test:start`: the car waits on the grid until the visitor comes to Launch or the autopilot starts the lights
- `npm run test:sound`: the car sound (`-- 3d`, `-- ultra`, `-- file` for the other ways to run the page)
- `npm run test:rooms`: the garage and the wind tunnel (`-- ultra` for the ultra mode)
- `npm run build`: `dist/index.html` (CSS and classic JS inside) + `dist/ultra.js` + `dist/assets/` (the models)
- `npm run car:lite`: rebuilds `src/assets/f1_car_lite.glb` from `f1_car.glb`
- `npm run pit:pack`: puts the pit lane models from `../track model/` into `src/assets/`: the full ones for ultra, the light ones (`..._lite.glb`) for classic; `-- --env` packs only the surroundings, `-- --tunnel` only the wind tunnel, `-- --marshal` only the marshal of the ending

## Rules

- Edit only `src/`. `dist/` is generated and not committed.
- After code changes run `npm test` and read the output: apart from `layout`, `pit` and `autopilot`, the tests do not check results themselves.
- `src/js/ui/*` import each other in a cycle: top-level code may use only `core`, `state`, `sim/`; the rest only inside functions.
- The 3D scene (`src/js/scene/`) imports nothing from the page logic, it only reads `window.F1`. The page must work without 3D.
- Values written by several modules live in `state.js`, not in an exported `let`.
- Two graphics modes, chosen in `src/js/gfx.js`: classic (`scene/index.js`, Three.js 0.170, WebGL) and ultra (`ultra/index.js`, Three.js 0.188, WebGPU). They share `scene/world.js` and the modules it builds (each brings its own lights and output), so that code imports only `three` and `three/addons/` and must work with both versions: check both modes after changing it.
- Shaders of the shared scene live only in the two kits, `scene/kit.js` (GLSL) and `ultra/kit.js` (TSL), with the same interface: change them together. No `ShaderMaterial` or `THREE.Points` elsewhere in `scene/`, except in what only classic loads: `post.js`, `rain.js`, and the shader pieces in `wet.js`. What only ultra has is in `ultra/`: `surfaces.js`, `car-surfaces.js`, `windows.js`, `lighting.js`, `shadows.js`, `lens.js`, `sharp.js`, `post.js`. A kit may leave out `smoke()`: then `scene/smoke.js` does nothing (classic). `spray()`, the water behind the car, exists in both.
- The car sound (`src/js/audio/`) plays the dashboard's gear and revs: `drivetrain.js` repeats the `car.rpm` formula of `sim/physics.js`, change them together. A chapter whose camera does not travel with the car needs `RIDE` in `ui/sound.js`. The V6 and the V10 of the 2004 ghost share one synthesizer (`ENGINES`): the user has accepted the V6, so after changing it compare its samples with the old ones.
- Do not toggle `transparent` or `depthWrite` on a material in use: it rebuilds the shader and freezes the picture. Switch between prepared materials instead (see the x-ray view in `scene/car-model.js`).
- Both cars (`scene/car-model.js` from the GLB, `scene/car.js` as the fallback) share one interface, described at the top of `car.js`: change them together.
- There is one car: in Pit stop `sim/physics.js` drives it through the pit lane once per visit (`F1.pit`), and the scene only follows. Take its place from `F1.where()`, not from `F1.track.at(car.s)`.
- Ultra draws the cars as `REAL` and as `STAND_IN` layers (`ultra/stand-ins.js`): a new moving part must be in `MOVERS` in `ultra/night.js`, or its shadow stays still.
- The pit lane comes from models (`scene/pit-lane.js`, `crew.js`, `hoses.js`); when a file fails, `pit.js` and `trackside.js` build a simpler one in code. Keep both working. Every model has a full and a light version with the same nodes, places and clips: change them together. Positions live only in `scene/pit-layout.js`, which Blender reads too: plain data, no imports.
- Rain (`sim/weather.js`) lasts from the drive into the pit lane to the climb to Eras. It changes the grip, so it may switch only where nobody sees a jump: `weatherChapter()` in `ui/scroll.js`. Whatever uses the grip of the car takes it from `gripAt`.
- The ghosts in Eras (`sim/ghost.js`, `F1.ghost`) only look up where they are on a lap worked out once; they never touch the page's car, its laps or best times. The data of the cars are estimates, fitted to pole laps in Monaco: the panel says so.
- The ending (`sim/ending.js`, `F1.ending`) begins with a cut into Finish. Its cameras are in `scene/ending-shots.js`; the user chose them, do not change them without asking.
- The marshal of the ending (`scene/marshal.js`): the length of the pole and the clip belong together with `../track model/lib/marshal.py`; after changing him run `pit.py marshal`, then `npm run pit:pack -- --marshal`.
- The garage and the wind tunnel (`scene/rooms.js`) are the first two chapters, `#start` and `#tunnel`; `?garage=off` leaves them out, and the page must also work without them (no 3D, files missing). Views, texts and the tour are plain data in `scene/rooms-film.js`. The tour belongs to the autopilot, without a button of its own; a visitor gets only the opening of each room. A part hidden from the front needs a `spot` for its button. There is no mobile layout and none is planned. After a change run `npm run test:rooms` (also `-- ultra`).
- The landing page (`ui/loading.js`) covers the page while it loads. New work during loading belongs into the shares of `F1.loading()` (`filesProgress()`, `STEPS` in `scene/world.js`), or the bar stands still.
- The crew's clips fit the times in `scene/pit.js` and the places in `CREW` exactly: change them only together with `../track model/lib/crew.py`.
- Classic blurs motion from the depth buffer (`MotionBlur` in `scene/post.js`): a see-through part of the car needs `kit.ghostDepth`, or it smears like the road behind it.
- Objects moved in a vertex shader smear in ultra (wrong motion vectors): use `InstancedMesh`. Skinned meshes are fine; they stay on layer 0.
- Surroundings from Blender (`scene/environment.js`, models `environment.glb`): all finished; a new grey box stays out of `READY` in `scene/env-layout.js` and shows only with `?env=mockup`; the ones built in code in `circuit.js` and `trackside.js` stay as the fallback. Positions live only in `scene/env-layout.js`, the chapters' cameras in `scene/shots.js`, both read by Blender: plain data, no imports. After changing them run `python "../track model/lib/pit.py" layout --check`.
- A sign, screen or decal on a board flickers from far away unless its material goes through `onTop()` (`scene/util.js`). Layers inside one material cannot use it: they need a real gap or no layer at all. Check with `npm run test:depth -- src env=mockup`.
- Live screens (`scene/screens.js`) show the page's own car: draw a canvas only when it can be read, and never read pixels back while the page runs.
- The glare is our own in both modes (numbers in `scene/glare.js`): its alpha channel is the brightness of white lamps only, do not use it for anything else. The haze has the colour of the sky (`scene/sky.js`).
- In ultra a material may read the result of a pass only as a plain `texture()`, never as the node of the pass (`rtt()`, `ao()`, `getTextureNode()`): Three.js sets the pass up again for every material, and the page starts twice as slowly. See `screenShade` in `ultra/shadows.js`.
- In a TSL `Node` class never name a field `w`, `h`, `x`, `r`…: those are setters of the shader language.
- The ground is one shader in both kits. Tyre marks go into the picture of `scene/wear.js`, paint into the one mesh of `scene/markings.js`: no separate bands on the road, they flicker and cost draw calls. Detail that is not drawn out along the track must fade with `T.pace` (camera speed), or it flickers at speed.
- The start lights begin in Reflexes (the visitor's click or the autopilot) or on coming to Launch, never by themselves and never before the page is loaded (`ui/start-lights.js`).
- Draw calls are the limit in both modes, not triangles: merge by material, bake the crowd, leave no empty groups behind.
- The build order in `scene/world.js` fixes the seeded `rnd()` sequence: add new random elements at the end.
- Ask for a chapter by its `id` (`F1.view.ids`, `chapter(id)` in `ui/scroll.js`), never by its number: the order is decided in `index.html` alone, together with `data-from` and `data-dwell` (run `npm run test:autopilot` after changing them). What belongs to single chapters is listed in docs/ARCHITECTURE.md.
- CSS dimensions always as `calc(Npx*var(--s))`.
- Changing `PH` in `sim/physics.js` → `npm run test:model` and fix the numbers in the chapter texts.
- Changing the page content → update `<meta name="claude:search">` in `src/index.html`.

## Publishing

Artifact: https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb. Leave it alone until the user asks: it still holds the version
without the car model, and how to publish the page with `dist/assets/` is not decided yet.

## Git

Repo: https://github.com/blandjelly/f1-in-motion. The original single file is in the tag `v0-single-file`.
Each part of the work gets its own branch and a pull request to `main`; the user merges it. Never push to `main` directly.
The commit author is set locally to the GitHub noreply address.

## Roadmap

1. Done: the car from the Blender model (light version) in the classic mode.
2. Done: the ultra graphics mode on WebGPU with the full car model.
3. Done: night lighting and post-processing for ultra (floodlights as real lights, reflections, temporal antialiasing, motion blur).
4. Done: the pit lane from Blender models with an animated crew, and light versions of all of it for classic.
5. Done: grandstands, trackside, city and landmarks (`../surroundings-plan.md`), with live screens, glare, sky and haze.
6. Done: a new order of the chapters without jumps (`../chapters-plan.md`) and the rain chapter (`../rain-plan.md`).
7. Done: the ending with the finish line, a marshal with the chequered flag, fireworks and their sound. Perhaps later: a rostrum for the marshal.
8. Later: publishing.

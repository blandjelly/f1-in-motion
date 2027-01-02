# Development

The source is split into modules (HTML, 6 CSS files, ES modules). The build step joins them back into one page,
`dist/index.html`, with the ultra scene in `dist/ultra.js` and the car models in `dist/assets/`. The original single-file version is kept in the tag
[`v0-single-file`](https://github.com/blandjelly/f1-in-motion/tree/v0-single-file).

Related documents: [ARCHITECTURE.md](ARCHITECTURE.md) (modules, data flow, rules),
[TESTING.md](TESTING.md) (tests and console handles).

## Quick start

Requires Node.js 20.9+.

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:8080. Edit files in `src/` and reload the browser (no build needed).

```powershell
npm run build
```

Creates `dist/index.html` with the CSS and the JavaScript of the classic mode inside, `dist/ultra.js` and `dist/assets/` with
the car models. Put the whole `dist/` folder on a web server; the ultra mode also needs https (or localhost), because
browsers offer WebGPU only there. `index.html` also opens with a double click, but a browser does not load the models from
`file://`, so the page then shows the simpler car built in code and has no ultra mode.

| Command | What it does |
|---|---|
| `npm run dev` | serves `src/` at http://localhost:8080 (ES modules do not load from `file://`) |
| `npm run build` | builds `dist/index.html` and `dist/ultra.js` (esbuild) and copies the car models into `dist/assets/` |
| `npm run preview` | serves `dist/` at http://localhost:8080 to preview the build |
| `npm test` | builds and runs the `layout`, `interactions` and `model` tests in parallel (about 1 min) |
| `npm run test:gpu` | screenshots and frame rate of every chapter on the real graphics card (~30 s); `-- ultra` for the ultra mode |
| `npm run test:graphics` | the graphics mode switch and its fallbacks (~30 s) |
| `npm run test:start` | the car waits on the grid until the visitor comes to Launch or the autopilot starts the lights (~40 s) |
| `npm run test:sound` | the car sound (~30 s) |
| `npm run test:rooms` | the garage and the wind tunnel, the first two chapters: landing page, openings, clicks, nothing on top of something else, wind, tour, sound, draw calls, scrolling, autopilot, the page without them (~50 s); `-- ultra` for the ultra mode, `-- page` for one part |
| `npm run test:autopilot` | the whole autopilot run on a clock of its own (~30 s) |
| `npm run screenshots -- 1920x1080` | the same pictures without a graphics card, in several minutes |
| `npm run car:lite` | makes the light car model from the full one (see [Car model](#car-model)) |
| `npm run pit:pack` | puts the pit lane models and those of the surroundings on the page (see [Pit lane models](#pit-lane-models)); `-- --env` only the surroundings, `-- --tunnel` only the wind tunnel |
| `npm run test:motion -- straight ultra` | looks for flicker in a chapter, frame by frame (~15 s) |
| `npm run test:depth -- src env=mockup` | finds signs and boards that lie too close together and flicker from far away (~20 s) |

An internet connection is needed: Three.js (0.170 for classic, 0.188 for ultra) loads from `cdn.jsdelivr.net` (through the
import map that `js/gfx.js` inserts),
and the Barlow and Barlow Condensed fonts from Google Fonts. Offline, the page falls back to 2D: the telemetry works,
the 3D scene does not.

`npm install` may warn about esbuild's install scripts ("install-scripts"). This can be ignored: esbuild works
without them.

## Graphics modes

The page starts in **classic**. The **Ultra off/on** button in the top bar stores the choice in the browser and reloads the
page; `?gfx=ultra` or `?gfx=classic` in the address overrides the stored choice, which is handy during development. If
ultra cannot run (no WebGPU, no suitable graphics card, a failed download, a lost device), the page goes back to classic and
says so. How it works: [ARCHITECTURE.md](ARCHITECTURE.md#graphics-modes).

`?rain=1` makes it rain in every chapter: [ARCHITECTURE.md](ARCHITECTURE.md#rain).

`?garage=off` opens the page on the grid, without the garage and the wind tunnel: [ARCHITECTURE.md](ARCHITECTURE.md#the-garage-and-the-wind-tunnel).

## Adding a model to the surroundings

The surroundings are finished. A new model can start as a grey box: leave it out of `READY` in `env-layout.js`, and it shows only with
`?env=mockup` in the address, which goes together with `gfx=ultra`. How it works: [ARCHITECTURE.md](ARCHITECTURE.md#surroundings).

## Repository layout

```
├─ src/                       page source (edit this)
│  ├─ index.html              all the HTML: top bar, 11 chapters, HUD; links to the CSS and the two scripts
│  ├─ assets/                 f1_car.glb (full car model, ultra), f1_car_lite.glb (light one, classic);
│  │                          pit_lane.glb, pit_crew.glb, flag_marshal.glb, environment.glb, asphalt.webp, grime.webp and their _lite versions in the same way
│  ├─ css/                    styles, in cascade order
│  │  ├─ base.css             colour variables (:root), scale --s, backdrop, stage
│  │  ├─ topbar.css           top bar, chapter menu, buttons (.ghost, .go)
│  │  ├─ chapters.css         chapters and panels: hero, .pan, charts, eras, game, Finish
│  │  ├─ hud.css              telemetry (bottom left) and timing with minimap (bottom right)
│  │  ├─ overlays.css         toast, body.cutaway
│  │  ├─ loading.css          landing page while everything loads, message without 3D
│  │  └─ responsive.css       @media breakpoints for narrow and short windows, reduced motion
│  └─ js/
│     ├─ main.js              page logic entry: 2D fallback and frame loop
│     ├─ gfx.js               graphics mode: picks it, inserts the import map, starts its scene
│     ├─ core.js              window.F1, $, $$, clamp, lerp, reduce
│     ├─ state.js             shared flags (ui.lapsDirty)
│     ├─ sim/                 model: circuit, physics, event prediction
│     ├─ audio/               car sound: synthesizer, drivetrain, link to the camera
│     ├─ ui/                  HUD, scrolling, autopilot, lights, game, sound, chart, eras
│     ├─ scene/               3D scene shared by both modes (world.js) and the classic entry (index.js)
│     └─ ultra/               what the ultra mode does differently (entry: index.js)
├─ tools/
│  ├─ build.mjs               src/ → dist/index.html, dist/ultra.js, dist/assets/
│  ├─ car-lite.mjs            f1_car.glb → f1_car_lite.glb
│  ├─ ground-maps.mjs         draws grime.webp and grime_lite.webp: stains, cracks, chipped paint
│  ├─ pit-pack.mjs            pit lane models from Blender → pit_lane.glb, pit_crew.glb and the _lite ones
│  └─ serve.mjs               small static file server with no dependencies
├─ tests/                     Playwright tests (serve and open dist/)
├─ docs/                      technical documentation
├─ CLAUDE.md                  guidance for Claude Code sessions
└─ dist/                      build output (not committed)
```

## Common changes

| I want to… | Where |
|---|---|
| change a chapter's text | `src/index.html`, the matching `<section id="…">` |
| change a ghost or add one | `CARS` in `src/js/sim/ghost.js`, `GHOSTS` in `src/js/ui/eras.js`, then `npm run test:eras` |
| add an era to the history | the `ERAS` array in `src/js/ui/eras.js` |
| change how long autopilot stays on a chapter, or where on the lap a chapter begins | the section's `data-dwell` and `data-from` in `src/index.html`, then `npm run test:autopilot` |
| change the car's performance | the `PH` object in `src/js/sim/physics.js`; then `npm run test:model` and fix the numbers in the texts |
| change the circuit's shape | the `SEGS` array in `src/js/sim/track.js` |
| change a chapter's camera shot | `SHOTS` in `src/js/scene/shots.js`; how the camera moves: `pose()` in `src/js/scene/camera.js` |
| change the interface colours | variables in `:root` in `src/css/base.css` |
| change the circuit and surroundings colours | materials `M` in `src/js/scene/materials.js` |
| change the car's look | the Blender model, then [Car model](#car-model); its reflections in `tune` in `src/js/scene/index.js` (classic) and `src/js/ultra/index.js` |
| change the night light in ultra | the values at the top of `src/js/ultra/night.js`; exposure in `src/js/ultra/stage.js`; colours in `src/js/ultra/post.js` |
| change the asphalt: colour, shine, grain | both `ground()` in `src/js/scene/kit.js` and `asphalt()` in `src/js/ultra/surfaces.js` |
| change the stains, cracks or chipped paint | `tools/ground-maps.mjs`, then `node tools/ground-maps.mjs`; how strong they are: the two shaders above |
| change the tyre marks | `src/js/scene/wear.js` |
| change the shadow of the gantry | `src/js/scene/shade.js` |
| change what is painted on the ground | `src/js/scene/markings.js`; the places of the grid: `GRID` in `src/js/scene/env-layout.js` |
| change a shader | both `src/js/scene/kit.js` (GLSL) and `src/js/ultra/kit.js` (TSL) |
| change the car's sound | voices and levels at the top of `src/js/audio/f1-audio.js`; the synthesis and the engines (`ENGINES`: V6, V10) in `src/js/audio/engine.worklet.js` |
| move something in the pit lane | `src/js/scene/pit-layout.js` |
| change what the screens around the track show | `src/js/scene/screens.js` |
| change the glow and the halo of lamps, the haze, the sky | `LOOK` in `src/js/scene/post.js` and `src/js/ultra/glare.js`; `AIR` and `SKY` in `src/js/scene/sky.js` |
| change the depth of field or the hot air in ultra | `FOCUS`, `PLUME`, `BRAKE` in `src/js/ultra/lens.js` |
| make the picture of ultra sharper or softer | `CRISP` in `src/js/ultra/post.js`, the number given to `sharperTextures()` in `src/js/ultra/stage.js` |
| change the start lights | the glass, hoods and glow in `src/js/scene/start-lamps.js`; the housings in `../track model/assets/start_gantry/build.py`; their light on the surroundings: `start` in `src/js/ultra/night.js` |
| change the rooms behind the city's windows in ultra | `src/js/ultra/windows.js` |
| change the driver's helmet | the painting in `../bolid model/scripts/make_helmet.py`, the shape in `helmet_shape.py` and `p_helmet.py`, then `pipeline.py` and [Car model](#car-model) |
| change the logos on the crew's overalls | the table in `../track model/lib/suit.py`, then `pit.py crew` and `pit.py pack` |
| change the tyre smoke in ultra | `START` and `LOCK` in `src/js/scene/smoke.js` |
| change the shape and number of the pools | `src/js/scene/water.js`, and `still`, `fast` and `pool` in `asphalt()` in `src/js/ultra/surfaces.js` |
| change when it rains, the grip on a wet road | `weatherChapter()` in `src/js/ui/scroll.js`; the top of `src/js/sim/weather.js`, then `npm run test:model` |
| change the spray, its light, the falling rain | `FROM` in `src/js/scene/spray.js`, `SPRAY` in `src/js/ultra/night.js`, the top of `src/js/ultra/rain.js`; in classic `spray()` in `src/js/scene/kit.js` and the top of `src/js/scene/rain.js` |
| change what a wet road reflects in classic | `src/js/scene/wet.js` |
| change how loud rain and spray are | `rain` and `spray` in `DEFAULTS` in `src/js/audio/f1-audio.js` |
| change how hot the brake discs look | `discGlow()` in `src/js/scene/car.js` (how strong, in Braking and elsewhere), `heatMap()` in `src/js/scene/car-model.js` (colours) |
| move something around the track, release a finished model (`READY`) | `src/js/scene/env-layout.js` |
| change the pit stop: speed, how long it takes | `LANE` in `src/js/sim/physics.js`; the way the car takes in `src/js/sim/pit-lane.js`; the camera in `pitShot()` in `src/js/scene/camera.js` |
| change the fallback car | `makeCar()` in `src/js/scene/car.js` |
| change the landing page | `src/js/ui/loading.js`, `src/css/loading.css`; the picture: `node "../track model/lib/landing.cjs" .` |
| add a file the page loads by address | `src/assets/` + the `ASSETS` list in `tools/build.mjs` |
| add a chapter | a new `<section>` in `src/index.html` + a `case` in `pose()` (+ `data-from` if it needs a place of the lap) |

To reorder the chapters, move the `<section>`s: the code knows them by `id`, not by number. What is tied to single chapters is listed in
[ARCHITECTURE.md](ARCHITECTURE.md#chapters).

**When adding a new dimension in CSS, write it as `calc(Npx*var(--s))`**, or it will not scale on large monitors
(see [Styles and scaling](ARCHITECTURE.md#styles-and-scaling)).

## Car model

The car is modelled in Blender outside this repository; only its export `src/assets/f1_car.glb` is kept here (about 400,000
triangles, 12 MB). The ultra mode loads it as it is. The classic mode
loads the light version `f1_car_lite.glb` (about 88,000 triangles, 2 MB). After replacing the
export, run:

```powershell
npm run car:lite
```

`tools/car-lite.mjs` simplifies every material with its own maximum error in millimetres (the `MM` table), lifts the decals
slightly off the paint so that they do not flicker, and shrinks the textures. The node names (`Wheel_FL_Spin`, `SteeringWheel`,
`RearWing_Flap_Pivot`…) are what `src/js/scene/car-model.js` animates, so a new export has to keep them.

## Pit lane models

The models come from Blender scripts outside this repository (`../track model/`): one GLB file per model there, each with a light
version for the classic mode. When a file does not load, the page builds a simpler pit lane in code (`pit.js`, `trackside.js`). To
put new exports on the page, run

```powershell
npm run pit:pack
```

| | Ultra | Classic |
|---|---|---|
| garages, gantry, tyres, tools, helmet | `pit_lane.glb` | `pit_lane_lite.glb`: the light versions, textures up to 512 pixels (the signs keep theirs) |
| the mechanic with the clips | `pit_crew.glb`, 10,786 triangles | `pit_crew_lite.glb`, made by `../track model/lib/crew_lite.py` |
| the marshal of the ending (alone: `-- --marshal`) | `flag_marshal.glb`, 13,538 triangles | `flag_marshal_lite.glb`, 3,752 triangles; both made by `../track model/lib/marshal.py` |

Both sets have the same node names, places and clips, so the same code uses them. Each model is a node, named as in `SLOTS` in `src/js/scene/pit-layout.js`. All plain colours share the material
`M_Pit_Palette`, a texture of a few pixels that must not be resized or blurred; shading in corners is in the vertex colours. The
same command adds `car_wheel`, the wheel the mechanics carry, taken from `f1_car_lite.glb`: run it again after `npm run car:lite`.

The mechanic has a Mixamo skeleton with three clips per role, for example `Crew_Gun_Wait` (loop),
`Crew_Gun_Change` (once, from 1.5 s before the car stands to 3.5 s after) and `Crew_Gun_After` (loop). The bone `Prop` is the place
of the wheel or wheel gun in the hands. The clips are made for the times and distances at the top of `src/js/scene/pit.js` and for
`CREW` in `pit-layout.js`: change them together with `../track model/lib/crew.py`, or hands and feet will slide.

## Publishing as a Claude artifact

Published version: https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb

The published version is older than the car model. A future publish has to include the whole `dist/` folder;
whether the artifact frame can load the model and use WebGPU has not been checked yet. The page follows the artifact rules: libraries only from an allowed CDN, a
`claude:search` meta tag in `<head>`, links open in a new tab, `localStorage` wrapped in `try/catch`. If you change the
page's content, also update the description in `<meta name="claude:search">` in `src/index.html`.

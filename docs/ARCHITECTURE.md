# Architecture

The page has three layers: **HTML + CSS** (content and look), the **page logic** (`src/js/main.js` and what it
imports: the model, HUD, scrolling, autopilot) and the **3D scene** (`src/js/scene/index.js`). The logic and the
scene are two separate entry points that talk to each other only through the global object `window.F1`.

## Contents

- [Load order and the `F1` object](#load-order-and-the-f1-object)
- [Chapters](#chapters)
- [Page logic (`src/js`)](#page-logic-srcjs)
- [3D scene (`src/js/scene`)](#3d-scene-srcjsscene)
- [Styles and scaling](#styles-and-scaling)
- [Build (`tools/build.mjs`)](#build-toolsbuildmjs)
- [Rules for further work](#rules-for-further-work)

## Load order and the `F1` object

```
index.html
 ├─ <script type="importmap">     three → cdn.jsdelivr.net (Three.js 0.170)
 ├─ <script type="module" src="js/main.js">         logic: creates window.F1, starts the frame loop
 └─ <script type="module" src="js/scene/index.js">  3D scene: builds the world, sets F1.render
```

1. `main.js` runs first. `core.js` creates `window.F1`, the `sim/` modules compute the circuit and the model, the
   `ui/` modules attach their event handlers, and finally `main.js` starts the start-lights sequence and the
   `requestAnimationFrame` loop.
2. `scene/index.js` reads the circuit (`F1.track`), the car state (`F1.car`) and the scroll position (`F1.view`) from
   `F1`, builds the scene and sets `F1.render(dt, t)`. The loop in `main.js` calls it every frame once it exists.
3. `scene/index.js` waits for the car model `assets/f1_car_lite.glb`. If it cannot load (`file://`, blocked download) or takes
   over 10 s, the scene uses the car built in code and logs a warning.
4. When the scene is ready: `F1.ready3d = true`, class `body.ready` (the canvas fades in) and `F1.onReady()`.
5. If Three.js fails to load (no network, older browser), only `scene/index.js` fails. After 20 s, or on a build
   error, `F1.no3d()` adds class `body.no3d` and changes the loading message; the telemetry keeps running.

`F1` fields:

| Field | Set by | Read by |
|---|---|---|
| `F1.track` | `sim/track.js` | scene (circuit geometry), tests |
| `F1.phys` | `sim/physics.js` | console |
| `F1.car` | `sim/physics.js` | scene (position, pitch/roll, brake disc temperatures, ERS), tests |
| `F1.view` (`p`, `ps`, `n`, `sides`) | `ui/scroll.js` | scene (camera, effect weights) |
| `F1.lights`, `F1.lightsOut` | `ui/start-lights.js` | scene (start gantry), autopilot |
| `F1.uiS` | `ui/scroll.js` (`uiScale()`) | launch chart, scene (`fitEras()`) |
| `F1.reduce` | `core.js` | scene (no camera shake) |
| `F1.pit` | `scene/pit.js` | `ui/hud.js` (Pit stop panel) |
| `F1.render`, `F1.ready3d` | `scene/index.js` | `main.js` |
| `F1.stage` (`renderer`, `scene`, `camera`, `car`, `pit`) | `scene/index.js` | console, tests |
| `F1.shot` (`p`, `t`, `fov`, in car axes) | console, tests | `scene/camera.js`: replaces the chapter's camera |
| `F1.no3d`, `F1.onReady` | `main.js`, `ui/start-lights.js` | scene |
| `F1.simStep`, `F1.warp`, `F1.restart`, `F1.longStraight`, `F1.bigStops`, `F1.hardCorner`, `F1.launchData` | `sim/` and `ui/` modules | tests, console |

## Chapters

Each chapter is a `<section class="ch" …>` inside `<main>` in `src/index.html`. Attributes control its behaviour:

| Attribute | Meaning |
|---|---|
| `id` | technical name (`start`, `launch`, `straight`, `braking`, `corners`, `power`, `pit`, `eras`, `reflex`, `finish`) |
| `data-name` | label in the top menu (generated in `ui/scroll.js`) |
| `data-side="l"` / `"r"` | which side the panel is on; the camera shifts the car to the other side |
| `data-dwell="11"` | how many seconds autopilot stays on the chapter |
| `data-event="straight"` / `"brake"` / `"corner"` | a broadcast-style cut: on entering the chapter the simulation fast-forwards to that moment of the lap |
| `class="ch wide"` | wide panel (Eras); the HUD is hidden |

The chapter number (its order in `<main>`, from 0) is used in several places:

- `scene/camera.js`, `pose(k, …)`: `case 0` … `case 8`, with the default orbiting camera for Finish;
- `scene/index.js`, effect weights: `w(1)` Launch (streaks), `w(2)` Straight (streaks, sparks, shake), `w(4)` Corners
  (airflow), `w(5)` Power (x-ray), `w(7)` Eras (racing-line trail, overhead view), `w(8)` Reflexes (cockpit
  camera); the lights follow the pit box in Pit stop (`ps` between 5.5 and 6.5);
- `ui/hud.js`: the "Next braking zone / corner" predictions only run in chapters 2–4.

**When adding or reordering a chapter, update these numbers too.**

## Page logic (`src/js`)

| Module | Contents |
|---|---|
| `core.js` | `window.F1` and the helpers `$`, `$$`, `clamp`, `lerp`, `reduce` (prefers-reduced-motion) |
| `state.js` | the `ui` object with flags written by several modules (`ui.lapsDirty`) |
| `main.js` | entry point; 2D fallback (`F1.no3d`), frame loop: `simStep` → `updateView` → `apStep` → `hud` → `sndStep` → `F1.render` |

### `sim/` – the model

- **`track.js`** – the circuit is built by a "turtle" from the `SEGS` array (straights `S` and arcs `A`), closed
  automatically and smoothed; curvature `kapC`. The **racing line** `R` is an elastic band pulled tight inside the
  track limits (±5.2 m). `at(s)` and `idxAt(s)` turn distance travelled into a point on the circuit.
- **`physics.js`** – point-mass model. Constants in `PH`: mass 850 kg, `CdA` 1.32 (drag), `ClA` 3.9 (downforce),
  grip `mu` 1.62, power 760 kW. Speed envelope with braking computed backwards, 8 gears (`GV`), brake disc
  temperatures, ERS, active aero (Straight/Corner Mode) and a random change of sector grip every lap. The simulation
  step is `simStep(h)`; the car state lives in `car` (`F1.car`).
- **`lookahead.js`** – `predict()` estimates when an event will happen; `STR` finds the start of the longest straight,
  `BRKZ` the big stops, `CORZ` the hardest flat-out corner; `warp()` fast-forwards the simulation so the event lands
  1–2 s after the cut (with a black flash on `#cut`).

### `ui/` – the interface

- **`launch-chart.js`** – 0–300 km/h chart from the same model (SVG, redrawn on resize).
- **`eras.js`** – the `ERAS` array (year, description, power) and its list in the Eras chapter.
- **`hud.js`** – speed, gear, rev LEDs, g-meter, pedals, minimap, sector times, the "Live from the car" panels, the
  lap table on Finish. Updates every 40 ms.
- **`start-lights.js`** – start-lights sequence (`startSequence()`, `F1.restart`), the "Watch the start again" button.
- **`scroll.js`** – chapter menu; `measure()` computes chapter anchors; `view.p` is the continuous chapter number the
  camera reads (`view.ps` is the smoothed version); `uiScale()` sets the UI scale `--s`; `updateView()` switches the
  active chapter and triggers the `data-event` cuts.
- **`autopilot.js`** – the `AP` object with modes `launch` (waits for lights out), `dwell`, `glide` (smooth eased
  scroll) and `relaunch`. Mouse wheel, arrow keys or a click on the scrollbar take back control; the **A** key toggles
  autopilot. Also `toast()` and keyboard handling.
- **`reaction-game.js`** – reaction test; the best time is stored in `localStorage` (`f1m-rx-best`).
- **`sound.js`** – synthesised engine sound with WebAudio, off by default.

Dependencies (arrow = imports):

```
main ─► core, sim/*, ui/*
sim/track ─► core
sim/physics ─► core, state, sim/track
sim/lookahead ─► core, sim/track, sim/physics
ui/* ─► core, state, sim/*   and each other (a cycle):
   hud ─► scroll        scroll ─► autopilot, reaction-game
   autopilot ─► scroll, start-lights, reaction-game
   start-lights ─► scroll, autopilot      reaction-game ─► autopilot      sound ─► autopilot
```

The `ui/` modules import each other in a cycle because they are intertwined (autopilot drives the start lights,
scrolling aborts the game, and so on). ES modules handle this with one condition: **top-level code of a `ui/` module
may only use `core.js`, `state.js` and `sim/`**. Anything from another `ui/` module may only be used inside functions
(event handlers, the frame loop). Otherwise a module can run before the one it reads from has initialised
(`ReferenceError: Cannot access … before initialization`).

An exported `let` is read-only for other modules (they see the current value but cannot assign it). Keep values that
several modules write on an object, such as `ui` in `state.js`.

## 3D scene (`src/js/scene`)

`index.js` builds the scene in a fixed order and defines `F1.render`:

| Module | Contents |
|---|---|
| `util.js` | `V3`, `clamp`, `lerp`, `sstep`, `W3(x, y, h)` (circuit coordinates → Three.js world), `makeRnd(seed)`, `bbox` |
| `stage.js` | renderer, scene with fog, camera, environment lighting; `targetPR()` – a budget of ~5 million pixels for the 3D buffer |
| `textures.js` | textures drawn on `<canvas>` (asphalt, kerbs, LED boards, city windows, grass, carbon weave, garages, car number, boards). The only image files are inside the car model |
| `materials.js` | shared materials `M` for the circuit and its surroundings |
| `sky.js` | lights (hemisphere, key light with shadows, fill), sky (shader), ground |
| `ribbons.js` | `strip()` – ribbons swept along the centre line; `add()` adds a mesh to the scene |
| `circuit.js` | asphalt, run-off, kerbs, barriers with LED boards, floodlight masts, start gantry, braking boards |
| `trackside.js` | grandstand with crowd and camera flashes, pit lane and garages, distant city |
| `car-model.js` | the car from the GLB: `loadCarModel()` loads it once, `makeModelCar()` makes a car from it (main car, pit car). Steering with the driver's arms, wheels with blurred spokes, tyre lettering per compound, brake discs glowing with temperature, moving flaps, rain light |
| `car.js` | the fallback car built in code from lofted sections (`loft`) and NACA-profile wings (`foil`). The comment at its top describes the interface both cars share |
| `internals.js` | power-unit blocks and energy flow shown inside either car in Power |
| `xray.js` | outline material for the bodywork in the x-ray view |
| `effects.js` | airflow lines (Corners), speed streaks, sparks from the floor, racing-line light trail and beacon (Eras) |
| `pit.js` | pit box with a second car and the pit crew, an 8.2 s looping stop; state in `F1.pit`. Places the crew by the car's `wheelPos` and `ends` |
| `camera.js` | `pose(k)` – the shot for chapter `k`; smooth blends between chapters; `setViewOffset` moves the car away from the panel (`o.sh` horizontal, `o.sv` vertical); `fitEras()` fits the overhead view into the space beside the wide panel |
| `post.js` | post-processing: 4x multisampling and bloom (`UnrealBloomPass`) |
| `index.js` | assembly, `resize()`, `perfWatch()` (if the page stays below 40 fps for ~4 s, first drops the antialiasing, then lowers the 3D resolution), `F1.render` |

**Randomness is deterministic.** Textures, crowd, city and streaks share one `rnd` generator (seed 11). The build
order in `index.js` decides which numbers each element gets, so changing it (or adding a new `rnd()` call in the
middle) changes the textures and where objects are placed. Build new random elements at the end, or give them their
own `makeRnd(…)`.

## Styles and scaling

- **Colour variables** are in `:root` in `css/base.css`: `--bg`, `--ink`, `--red`, `--panel`, `--line`, timing
  colours (`--pur` purple, `--grn` green, `--yel` yellow), `--blue`. The top of that file also has a short
  description of the page's visual style.
- **Scale `--s`**: every dimension in CSS has the form `calc(Npx*var(--s))`.
  - `uiScale()` sets `--s` = 1 up to 1920×1080 and grows proportionally above that, up to 2. So 1440p at 100% gets a
    scale of 1.33 and 4K at 100% a scale of 2. Every screen looks like the Full HD layout.
  - **When adding a new px dimension, write it as `calc(Npx*var(--s))`**.
- **Breakpoints for short windows** (e.g. a preview frame on a laptop) in `css/responsive.css`:
  `@media (max-height:900px)`, `(max-height:760px)` and `(max-height:720px)` shrink the panels, chart and HUD; at
  ≤720 px the lap table shows only 3 rows.
- **`body.cutaway`** hides the HUD in the Eras and Finish chapters.
- CSS files are loaded and concatenated in the order of `src/index.html`; that order is the cascade order.

## Build (`tools/build.mjs`)

`npm run build` creates `dist/index.html` and `dist/assets/`:

1. every local `<link rel="stylesheet" href="css/…">` becomes one `<style>` (in the same order);
2. `js/main.js` and its imports are bundled (esbuild) into one classic `<script>` (IIFE), as in the original version;
3. `js/scene/index.js` is bundled into one `<script type="module">`; Three.js stays external and still loads from
   the CDN through the `importmap`;
4. the files in the `ASSETS` list are copied from `src/assets/` to `dist/assets/`.

The output is not minified, so the built page stays readable. A new CSS file only needs a link in
`src/index.html`; a new JS module only needs to be imported – the build finds it.

## Rules for further work

- Work in `src/` with `npm run dev`; `dist/` is generated and not committed.
- Run `npm test` before committing (it builds and checks layout, interactions and the model).
- Import cycle in `ui/`: top level of a module uses only `core`, `state`, `sim/` (see above).
- The 3D scene imports nothing from the page logic – it only reads `window.F1`. That keeps the page working without 3D.
- Add new scene elements that use `rnd()` at the end of the build order.
- When changing chapter numbers or order, update `pose()` and the `w(k)` weights (see [Chapters](#chapters)).
- When changing the model in `sim/physics.js`, run `npm run test:model` and fix the numbers in the chapter texts.

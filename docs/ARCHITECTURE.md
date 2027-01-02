# Architecture

The page has three layers: **HTML + CSS** (content and look), the **page logic** (`src/js/main.js` and what it
imports: the model, HUD, scrolling, autopilot) and the **3D scene** (`src/js/scene`, and `src/js/ultra` for the ultra graphics mode). The logic and the
scene are separate entry points that talk to each other only through the global object `window.F1`.

## Contents

- [Load order and the `F1` object](#load-order-and-the-f1-object)
- [Graphics modes](#graphics-modes)
- [Chapters](#chapters)
- [Page logic (`src/js`)](#page-logic-srcjs)
- [3D scene (`src/js/scene`)](#3d-scene-srcjsscene)
- [Ultra mode (`src/js/ultra`)](#ultra-mode-srcjsultra)
- [Styles and scaling](#styles-and-scaling)
- [Build (`tools/build.mjs`)](#build-toolsbuildmjs)
- [Rules for further work](#rules-for-further-work)

## Load order and the `F1` object

```
index.html
 ├─ <script src="js/gfx.js">                             graphics mode: creates window.F1, inserts the import map
 ├─ <script type="module" src="js/main.js">              logic: fills F1, starts the frame loop
 ├─ <script type="gfx/classic" src="js/scene/index.js">  one of the two 3D scenes, started by gfx.js:
 └─ <script type="gfx/ultra" src="js/ultra/index.js">    builds the world, sets F1.render
```

1. `gfx.js` runs first and picks the mode (see [Graphics modes](#graphics-modes)). Then `main.js` runs: the `sim/` modules compute the circuit and the model, the
   `ui/` modules attach their event handlers, and finally `main.js` starts the `requestAnimationFrame` loop. The car stands on the grid: the start lights begin in Reflexes (a click or
   the autopilot) or on coming to Launch, and never before the 3D view is there or has failed (`loaded()` in `ui/start-lights.js`).
2. `scene/world.js` reads the circuit (`F1.track`), the car state (`F1.car`) and the scroll position (`F1.view`) from
   `F1`, builds the scene and sets `F1.render(dt, t)`. The loop in `main.js` calls it every frame once it exists.
3. The scene waits for the car model. In classic, if `assets/f1_car_lite.glb` cannot load (`file://`, blocked download) or
   takes over 10 s, the scene uses the car built in code and logs a warning.
   Meanwhile the **landing page** (`#landing`, `ui/loading.js`, `css/loading.css`) covers everything: title, a picture of the car (`assets/landing.webp`), progress. `gfx.js` puts it up with the class
   `loading` on `<html>`. Both modes report through `F1.loading(text, share)`, which also restarts the 20 s limit below: the files are the first 40 % (`filesProgress()` in `scene/util.js`), the rest is
   building the scene, which takes longer than a fast download (`STEPS` in `world.js`, by measured times); while the shaders compile the bar creeps on, for up to a minute.
4. When the scene is ready: `F1.ready3d = true`, class `body.ready` (the canvas fades in) and `F1.onReady()`. In the next frame, after the garage has taken the place of the page's own text, the landing page fades out (`loadingStep()`).
5. If Three.js fails to load (no network, older browser), only the scene fails. After 20 s, or on a build
   error, `F1.no3d()` goes back from ultra to classic, or in classic adds class `body.no3d`, takes the landing page away and shows a message (`#load`); the telemetry keeps running.

`F1` fields:

| Field | Set by | Read by |
|---|---|---|
| `F1.gfx` (`mode`, `supported`, `choose()`) | `gfx.js` | `ui/graphics.js`, `main.js`, ultra scene |
| `F1.track` | `sim/track.js` | scene (circuit geometry), tests |
| `F1.phys` | `sim/physics.js` | console |
| `F1.car` | `sim/physics.js` | scene (position, pitch/roll, brake disc temperatures, ERS), tests |
| `F1.view` (`p`, `ps`, `n`, `ids`, `sides`) | `ui/scroll.js` | scene (camera, effect weights) |
| `F1.lights`, `F1.lightsOut` | `ui/start-lights.js` | scene (start gantry), autopilot |
| `F1.uiS` | `ui/scroll.js` (`uiScale()`) | launch chart, scene (`fitEras()`) |
| `F1.reduce` | `core.js` | scene (no camera shake), both outputs (no motion blur) |
| `F1.weather` (`wet`, `rain`, 0 to 1; `on`, `always`) | `sim/weather.js` | `sim/`, `ui/hud.js`, scene: [rain](#rain) |
| `F1.pit` (`on`, `d`, `stat`, `gone`, `phase`, `tyre`) | `sim/physics.js` | `ui/hud.js` (Pit stop panel), scene (crew, camera, lights), tests |
| `F1.ghost` (`on`, `going`, `year`, `s`, `v`, `far`, `gap`, `late`) | `sim/ghost.js` | `ui/eras.js` (the panel), `scene/effects.js` (its light), tests |
| `F1.ending` (`on`, `line`, `run`) | `sim/ending.js` | `sim/physics.js`, scene (cameras, flags, fireworks), `ui/`, tests: [the ending](#the-ending) |
| `F1.where()` | `sim/physics.js` | scene: where the car is, on the track or in the pit lane |
| `F1.render`, `F1.ready3d` | `scene/world.js` | `main.js` |
| `F1.stage` (`renderer`, `scene`, `camera`, `car`, `pit`, `rig`, `output`, `perf`) | `scene/world.js` | console, tests |
| `F1.sound` | `ui/sound.js` | console, tests |
| `F1.shot` (`p`, `t`, `fov`, in car axes) | console, tests | `scene/camera.js`: replaces the chapter's camera |
| `F1.no3d`, `F1.loading`, `F1.onReady` | `ui/loading.js`, `ui/start-lights.js` | scene |
| `F1.simStep`, `F1.arrive`, `F1.pitStop`, `F1.restart`, `F1.longStraight`, `F1.bigStops`, `F1.launchData` | `sim/` and `ui/` modules | tests, console |

## Graphics modes

| | classic | ultra |
|---|---|---|
| for | every browser | browsers with WebGPU on a strong graphics card |
| Three.js | 0.170, WebGL | 0.188, `WebGPURenderer` |
| entry point | `scene/index.js` | `ultra/index.js` |
| car model | `f1_car_lite.glb` | `f1_car.glb` |
| surroundings | `environment_lite.glb`, `asphalt_lite.webp`, `grime_lite.webp` | `environment.glb`, `asphalt.webp`, `grime.webp` |
| pit lane and crew | `pit_lane_lite.glb`, `pit_crew_lite.glb` | `pit_lane.glb`, `pit_crew.glb` |
| marshal of the ending | `flag_marshal_lite.glb` | `flag_marshal.glb` |
| shaders | `scene/kit.js` (GLSL) | `ultra/kit.js` (TSL) |
| lights | `scene/lights.js`: one key light that follows the car | `ultra/night.js`: every floodlight and LED board |
| output | `scene/post.js` | `ultra/post.js` (`RenderPipeline`) |

Both entry points call `startScene()` in `scene/world.js` and hand it their renderer, shader kit, lights, car model, pit lane models and
post-processing (the interfaces are described at the top of `world.js`); the circuit, the cars, the pit stop, the effects, the camera and the frame update are the same code. The
shared modules import `three` and `three/addons/`, and the import map decides which version that is. A page can hold only one version, so
`gfx.js` fixes the mode before any 3D module loads, and the button in the top bar reloads the page.

`gfx.js` picks the mode from `?gfx=` in the address, then from `localStorage` (`f1m-gfx`), then classic. For ultra it first
asks the browser for a graphics card; without one the page starts in classic. If ultra fails later (an error while
building, no progress for 20 s, a lost device), `F1.gfx.choose('classic', message)` stores classic, reloads the page and shows
the message there.

**Shaders are built while the page loads.** Building one in the middle of a chapter stops the picture, for up to a second or more for
the car's materials. So `startScene()` compiles and draws every look of the car before the scene appears, and the x-ray
view switches between prepared materials instead of changing `transparent` on one.

## Chapters

Each chapter is a `<section class="ch" …>` inside `<main>` in `src/index.html`. Attributes control its behaviour:

| Attribute | Meaning |
|---|---|
| `id` | technical name (`start`, `reflex`, `launch`, `corners`, `straight`, `braking`, `power`, `pit`, `rain`, `eras`, `finish`) |
| `data-name` | label in the top menu (generated in `ui/scroll.js`) |
| `data-side="l"` / `"r"` | which side the panel is on; the camera shifts the car to the other side |
| `data-dwell="42"` | how many seconds autopilot stays at least: the time to read the text |
| `data-from="2420"` | where the car is (metres of the lap) when the chapter begins on autopilot; without it any place will do |
| `data-hand="3200"` | the same for a visitor who scrolls, when it differs |
| `data-glide="5200"` | how many milliseconds autopilot takes to scroll to the chapter, instead of a time worked out from the distance |
| `class="ch wide"` | wide panel (Eras); the HUD is hidden |

The order of the chapters is the order of the sections in `index.html` and nothing else: the code asks for a chapter by its `id`
(`F1.view.ids` holds them in order, `chapter(id)` in `ui/scroll.js` gives the place). What belongs to single chapters:

- `scene/camera.js`, `pose(id, …)`: one `case` per chapter, Finish has its own, see [The ending](#the-ending); the crane shot leads into
  Eras and out of it, `cockpit()` into Reflexes and out of it, and the chapter before Pit stop does not get the picture back while the car is in the pit lane;
- `scene/world.js`, effect weights: `w('straight')` (sparks, shake), `w('corners')` (airflow),
  `w('power')` (x-ray), `w('eras')` (racing-line trail, overhead view), `w('reflex')` (cockpit camera); the lights and reflections follow
  the car and widen to the whole box around the pit stop;
- `ui/scroll.js`: Pit stop, Rain and the way from it to Eras (`weatherChapter()`), Launch, which starts the lights when the car still waits, and the chapters after it, which do not wait for them;
  `ui/autopilot.js`, `ui/start-lights.js` and `ui/reaction-game.js`: Reflexes and Launch around the start;
- `sim/lookahead.js`: `EV`, the moment that Corners, Straight, Braking and Rain are about;
- `ui/sound.js`: `RIDE`, for a camera that does not travel with the car; `ui/hud.js`: `PREDICTS`, the chapters with the
  "Next Straight Mode / braking zone / corner" lines;
- `tests/depth.cjs`: which chapters follow the car, and Pit stop.

The chapters next to each other still matter for the picture: the camera goes around the car from one shot to the next (`around()`), never through
it, so check the new pairs after reordering (`npm run test:depth` looks at the steps between them). `data-from` and `data-dwell` depend on the order too.

### The car and the chapters

The car never jumps between two shots that travel with it.

- **Autopilot** leaves a chapter when its text can have been read *and* the car comes to `data-from` of the next one (`leaveAt()` in
  `ui/autopilot.js`). So a chapter is about two thirds of a lap long, and whatever happened before evens out. A `data-dwell` that ends just
  after the car has passed the place costs a whole lap: keep about 3 s to spare and check with `npm run test:autopilot`.
- **A visitor who scrolls** comes at any time of the lap. Halfway through the scroll, while the camera is on its way, `arrive()` in
  `sim/lookahead.js` looks when the moment of the chapter comes (`EV`). Within 12 s the car just drives on; otherwise the lap is
  fast-forwarded to `data-from` (or `data-hand`) under a short dark wipe. Once per visit, never after the camera has settled, and not when
  the chapter only passes by (`arrivals()` in `ui/scroll.js`).
- **Pit stop** keeps its own cut. On autopilot the car is at the pit entry just then.

### The ending

Coming to Finish cuts to 3,130 m of the lap, before the last corner (`endingChapter()` in `ui/scroll.js`, `finishLap()` in `sim/lookahead.js`), once per visit. The car takes the
corner, crosses the line in slow motion beside a marshal who waves the chequered flag (`tempo()` in `sim/ending.js` slows the clock of the whole page), and fireworks go up behind the dome.
The panel stays away until 8.5 s after the line (`body.film`), so nothing covers the picture. The car brakes and stands on the straight, 335 m after the line. Leaving the chapter lets it
race again; the lap with the parked car in it is not recorded.

The shots, chosen by the user from seven: on the helmet through the corner, a standing camera at the line, behind the car as the fireworks begin, then slowly around the back of the parked
car, with the dome and the fireworks ahead. They are in `scene/ending-shots.js`, the place of the marshal in `scene/ending.js`, he and his flag in `scene/marshal.js`, the fireworks in `scene/fireworks.js`.

The marshal (`flag_marshal.glb`, light version for classic) is the user's figure, prepared by `../track model/lib/marshal.py`: one skinned mesh, one material and one clip, `Marshal_Wave`, a loop of three
figures of eight. He stands with his back to the camera at the line; code turns his head after the car. The bone `Prop` is the lower end of the pole. The flag, 1.20 x 0.95 m, is a small cloth simulation (a net
of 14 x 11 points in steps of 1/120 s): it hangs on the pole, the air pushes across it, and it runs on the page's clock, so it slows down with everything else. A light wind blows it away from the
track, so it does not hide the car. A soft picture under his shoes stands in for his shadow, because the shadow maps follow the car. If the file does not load, two flags wave by themselves, as in the first version.

The fireworks have three parts. Two are drawn once while the page loads, so that no shader is built during the ending:

- **Sparks** (`kit.bursts()`), one draw call for all shells. Every spark is a thin ribbon along the way it went; the shader works it out from the age of the shell, so
  the processor only sends the ages. The same draw has the flash in the middle and the shell on its way up. Kinds: round, round with a heart, ring, long
  trails, willow. Their colours have little blue and sparks close together are dimmed, because white light would get the halo of a floodlight.
- **Smoke** (`kit.haze()`), one draw call, up to 60 puffs. They stay where a shell burst, drift with the wind (`WIND`), spread for about 13 s, and shine with the bursts near them; otherwise they are
  a little brighter than the night sky.
- **Light on the track and the car** (`FLARE`: colour and direction, smoothed so that many bursts make a swell and not a strobe). Ultra has one more lamp among the clustered ones, which reaches nothing
  outside the ending. Classic has no new lamp: the light of the sky takes the colour and leans towards the bursts, and the ground's shader adds a sheen.

Every burst is written into `F1.ending.bursts` for the sound.

**Fountains of sparks** (`scene/fountains.js`) stand in two rows in front of the walls, from 64 to 424 m after the line, a pair every 7 m. A pair goes off 45 m ahead of the car (90 m when it has nearly
stopped, so that the last one goes off too) and burns for 2.3 s, so they run ahead of the car at its own pace. `kit.fountains()` draws all of them in one call: sparks, the bright body, and a pool of
light on the ground; a second `kit.haze()` is their smoke. They add a little to `FLARE`.

### The start

There is one set of lights: the panels in Start (only without the garage) and Reflexes, the gantry and the dome show `F1.lights`. In Reflexes a click (or Space) on the panel, or
the autopilot after the reading time, starts them. After lights out the car waits up to 1 s for the visitor's click, which starts it; too early is a
jump start and the lights begin again. Then the page goes on to Launch by itself, where the result is shown as well. Outside Reflexes the car
leaves at lights out. Whoever scrolls past the game sees the lights and the launch from Launch.

## Page logic (`src/js`)

| Module | Contents |
|---|---|
| `core.js` | `window.F1` and the helpers `$`, `$$`, `clamp`, `lerp`, `reduce` (prefers-reduced-motion) |
| `state.js` | the `ui` object with flags written by several modules (`ui.lapsDirty`) |
| `main.js` | entry point; 2D fallback (`F1.no3d`), frame loop: `simStep` → `updateView` → `apStep` → `hud` → `F1.render` → `sndStep` |

### `sim/` – the model

- **`track.js`** – the circuit is built by a "turtle" from the `SEGS` array (straights `S` and arcs `A`), closed
  automatically and smoothed; curvature `kapC`. The **racing line** `R` is an elastic band pulled tight inside the
  track limits (±5.2 m). `at(s)` and `idxAt(s)` turn distance travelled into a point on the circuit.
- **`pit-lane.js`** – the way through the pit lane: past the garages, into our box, out through a gap in the wall and onto the
  racing line before the first corner. `lane.at(d)` works like `at(s)`; `F1.track.pit` has the edges of the exit road for the scene.
- **`physics.js`** – point-mass model. Constants in `PH`: mass 850 kg, `CdA` 1.32 (drag), `ClA` 3.9 (downforce),
  grip `mu` 1.62, power 760 kW. Speed envelope with braking computed backwards, 8 gears (`GV`), brake disc
  temperatures, active aero (Straight/Corner Mode) and a random change of sector grip every lap. The energy store charges under braking and in
  the corners and gives up to 350 kW, less above 290 km/h (`DRAIN`, `LIFT`): it swings between about 37 and 72% on every lap. The simulation
  step is `simStep(h)`; the car state lives in `car` (`F1.car`).
- **`ghost.js`** – the ghosts of Eras: `CARS` (mass, power, downforce, drag, grip of 1950, 1986, 2004), `lap(year)`, the speeds and times of a flying lap, worked out once in under a millisecond with the rules of
  `physics.js`, and `ghostStep()`, which looks up the place for the time since the start. A ghost waits until the page's car is at racing speed, starts beside it, and starts again when that car is put somewhere else.
  `late` is the time since the page's car was where the ghost is now, as in the timing of a race.
- **`weather.js`** – how wet the road is and what that does to the grip, see [Rain](#rain).
- **`ending.js`** – the state of the ending, how the car brakes after the flag, slow motion, see [The ending](#the-ending).
- **`lookahead.js`** – `predict()` estimates when an event will happen; `STR` finds the start of the longest straight,
  `BRKZ` the big stops; `timeTo()` says when the car passes a place; `arrive()` fast-forwards the lap for a chapter reached by hand
  (with a black flash on `#cut`), see [The car and the chapters](#the-car-and-the-chapters).

### `ui/` – the interface

- **`launch-chart.js`** – 0–300 km/h chart from the same model (SVG, redrawn on resize).
- **`eras.js`** – the `ERAS` array (year, description, power) and its list in the Eras chapter. Three rows are buttons that send a ghost (`GHOSTS`: name and one sentence); `erasStep()` starts 1950 when
  the visitor arrives, on autopilot changes to the next one after a third of `data-dwell`, writes the gap, and takes a car that was left in the pit lane back to the track.
- **`hud.js`** – speed, gear, rev LEDs, g-meter, pedals, minimap, sector times, the "Live from the car" panels, the
  lap table on Finish. Updates every 40 ms.
- **`start-lights.js`** – start-lights sequence (`startSequence()`, `F1.restart`), its state `start.st`, jump start, the "Watch the start again" button.
- **`scroll.js`** – chapter menu; `measure()` computes chapter anchors; `view.p` is the continuous chapter number the
  camera reads (`view.ps` is the smoothed version); `uiScale()` sets the UI scale `--s`; `updateView()` switches the
  active chapter; `arrivals()` and `pitChapter()` decide about the cuts.
- **`autopilot.js`** – the `AP` object with modes `lights` (waits for the car to start), `dwell` and `glide` (smooth eased
  scroll). Mouse wheel, arrow keys or a click on the scrollbar take back control; the **A** key toggles
  autopilot. Also `toast()` and keyboard handling.
- **`reaction-game.js`** – the click that starts the car and its time; the best time is stored in `localStorage` (`f1m-rx-best`).
- **`sound.js`** – the Sound button (off by default) and the link between the page and `audio/`: where the car is, which
  camera listens, whether it travels with the car.

### `audio/` – the car sound

Everything is computed, there are no recordings.

```
F1.car ─► Drivetrain ─► EngineSynth ─► Propagation ─► HRTF + reverb ─► limiter ─► speakers
                                            ▲              ▲
                        distance, Doppler ──┘              └── direction from the camera
```

- **`drivetrain.js`** – gear and revs of the dashboard, plus what it does not show: the ignition cut and the throttle blip of a gear
  change, turbo boost, energy recovery.
- **`engine.worklet.js`** – runs on the audio thread, so a slow frame does not interrupt the sound. `EngineSynth` makes the
  firing of the cylinders, exhaust, turbo, MGU-K, gearbox, tyres and air; `Propagation` delays it by distance / 343 m/s, which gives the
  Doppler effect. It is not imported: `index.html` names it in `<script type="audio/worklet">` and the build puts it inline. `ENGINES` holds what makes an engine: the angles at which its cylinders fire, pipes, resonances. A voice names one (`engine`, else the V6), and another engine comes in after a fade of 50 ms.
- **`f1-audio.js`** – `F1Audio`: `start()`, `stop()`, `set(options)`, `play(voice, box)` for another car, `reset(car)`, `update(dt, state)`; the voices and the levels.
- **`fireworks.js`** – the distant fireworks of the ending, see below.

`ride` is 1 while the camera travels with the car (no Doppler) and 0 in Pit stop until the car leaves the box, because the camera stands there. In Eras the
camera is kilometres away, so the sound is played as from 400 m (`rideMax`). When the car jumps (a chapter cut, a restart),
`sound.js` calls `reset()`. `sndStep` runs after `F1.render`, because it needs the camera of the current frame.

**The V10** is heard in Eras while the ghost of 2004 drives, in place of the page's car: `sndStep()` takes the place from the ghost and gear, revs and load from `ghostDash()` in `sim/ghost.js`, with the gearbox in its `CARS`
(7 gears, 19,000 rpm). It is played as from 28 m (`V10_AWAY`): from 400 m the air would swallow its high notes. "Hear the V10" in the panel turns the sound on. The other ghosts keep the sound of the page's car.

**Rain** (`F1.weather`, passed by `ui/sound.js`, which makes the rain quieter while the car is in the pit box, `BOX_RAIN`) adds two sounds, both exactly 0 and not computed on a dry page:

- The **spray** belongs to the car. `EngineSynth` makes a band of noise from `wet` and the speed, so it gets the same distance, direction, Doppler effect and echo. About 13 dB under the engine at 250 km/h.
- The **falling rain** belongs to the listener. The class `Rain` makes two independent hisses with faint drops, about 21 dB under the engine heard from just behind the car. It leaves the worklet through its own stereo output, with no direction, distance or echo.

The worklet smooths both, so the weather may switch at once under a cut. Volumes: `spray` and `rain` in `DEFAULTS`.

**Fireworks** (`fireworks.js`, class `Fireworks`, `F1.sound.fireworks`) are the only part outside the worklet: Web Audio nodes into `F1Audio`'s master, with a little of its reverb. `ui/sound.js`
calls `update()` every frame; it takes the bursts out of `F1.ending.bursts` (with the sound off they are thrown away). A bang is one of four noise buffers, computed once, played late
by half of what sound needs in life (or the first one would come when the car has almost stopped), lower and longer for a bigger shell, panned by the camera's matrix; a willow adds a crackle 16 dB under it. Together they are about as loud as the car that coasts
to a stop (`LEVEL`, `MOVING`). The fountains (`jet: true`, one of each pair) hiss close by (`HISS`). At most 16 bangs and 24 fountains sound at a time. All are dropped when the ending stops or begins again, the sound is switched off or the tab is hidden.

### The pit stop

There is one car. When the page scrolls halfway into Pit stop, from either side, `pitChapter()` in `ui/scroll.js` fast-forwards the lap
until the car passes the garages and puts it in the pit lane instead (`pitStop()` in `sim/lookahead.js`), with a cut of the picture.
`laneStep()` in `sim/physics.js` then drives it: 80 km/h, 2.1 s in the box, back onto the track, where the lap goes on. So the
dashboard, the map, the lap time and the sound all tell the same story. It happens once per visit; leaving the chapter by more than
0.8 of its length arms it again, and going back to Power, or on to a later chapter, before the end cuts to the track. A glide that only passes the chapter starts nothing.
The car always comes in on Medium and leaves on Intermediate, because the rain begins as it drives into the pit lane.

Dependencies (arrow = imports):

```
main ─► core, sim/*, ui/*
sim/track ─► core
sim/pit-lane ─► core, sim/track
sim/weather ─► core
sim/ending ─► core
sim/physics ─► core, state, sim/track, sim/pit-lane, sim/weather, sim/ending
sim/lookahead ─► core, sim/track, sim/pit-lane, sim/physics, sim/ending
ui/* ─► core, state, sim/*   and each other (a cycle):
   hud ─► scroll        scroll ─► autopilot, reaction-game, start-lights
   autopilot ─► scroll, start-lights, reaction-game
   start-lights ─► scroll, autopilot, reaction-game      reaction-game ─► scroll, autopilot, start-lights      sound ─► autopilot, audio/*
audio/drivetrain ─► sim/physics
```

The `ui/` modules import each other in a cycle because they are intertwined (autopilot drives the start lights,
the game starts the car and scrolls on, and so on). ES modules handle this with one condition: **top-level code of a `ui/` module
may only use `core.js`, `state.js` and `sim/`**. Anything from another `ui/` module may only be used inside functions
(event handlers, the frame loop). Otherwise a module can run before the one it reads from has initialised
(`ReferenceError: Cannot access … before initialization`).

An exported `let` is read-only for other modules (they see the current value but cannot assign it). Keep values that
several modules write on an object, such as `ui` in `state.js`.

## 3D scene (`src/js/scene`)

`world.js` builds the scene in a fixed order and defines `F1.render`:

| Module | Contents |
|---|---|
| `util.js` | `V3`, `clamp`, `lerp`, `sstep`, `W3(x, y, h)` (circuit coordinates → Three.js world), `makeRnd(seed)`, `bbox`, `onTop(material)` for signs that lie on a board |
| `kit.js` | the shaders: sky, haze, airflow, light cones, glows of the masts, light trail, x-ray outline, points. The comment at its top describes the interface shared with `ultra/kit.js` |
| `stage.js` | classic renderer and environment lighting; shared: scene with fog, camera, `targetPR()` – a budget of ~5 million pixels for the 3D buffer |
| `textures.js` | textures drawn on `<canvas>` (concrete wall, kerbs, LED boards, city windows, grass, carbon weave, garages, car number, boards). Image files are only those inside the models and the two of the ground (`wear.js`) |
| `materials.js` | shared materials `M` for the circuit and its surroundings; those of the ground come from the kits' `surfaces()` |
| `wear.js` | what the cars leave on the asphalt: one picture of the whole lap with rubber, dust, patches and the edge line, drawn from the racing line and the speeds of the model, and the rubber once more, smeared for a fast camera. `wearAt()` gives a place in it. Also loads the pictures of grain and grime |
| `water.js` | where the water lies on a wet road: a repeating picture in which every depth covers the same area. See [Rain](#rain) |
| `wet.js` | the wet road of the classic mode: the reflections drawn by the shader of the ground, and the lamps that light spray and rain. See [Rain](#rain) |
| `rain.js` | falling rain in the classic mode, drawn by `post.js`; ultra has its own |
| `markings.js` | what is painted on the ground: the grid, start line and chequered band, the circuit's name, run-off areas, corner numbers, pit exit, Straight Mode line. One mesh, one draw |
| `ground.js` | the streets and dark blocks between the track and the skyline; one mesh |
| `sky.js` | the colours of the sky (`SKY`), the picture of its clouds, how thick the haze is (`AIR`), ground |
| `lights.js` | the classic lights: hemisphere, key light with shadows, fill |
| `merge.js` | joins still meshes with the same material into one, which saves draw calls |
| `shade.js` | the shadows of the start gantry and the two bridges on the road, worked out once from the floodlights' places and drawn into the picture of `wear.js`. The bridges stand halfway between two masts, so theirs is faint |
| `ribbons.js` | `strip()` – ribbons swept along the centre line, each point with its place in the picture of `wear.js`; `add()` adds a mesh to the scene |
| `edges.js` | where the kerbs, run-off and walls are along the lap; no imports, so the Blender tools use it too |
| `circuit.js` | asphalt, run-off, kerbs, barriers with LED boards, floodlight masts, start gantry, braking boards. Returns where the masts and walls stand |
| `start-lamps.js` | the ten lamps of the start lights: LEDs behind glass, their hoods, and the two pictures for on and off; one mesh per column. The housings belong to the model `start_gantry` |
| `trackside.js` | camera flashes, and the grandstand, crowd, pit lane, garages and distant city that show when the models do not load |
| `environment.js` | the surroundings from Blender models instead of the masts, boards, stand and city of the two modules above, which stay when the file does not load. See [Surroundings](#surroundings) |
| `screens.js` | the live pictures on the screens around the track. See [Surroundings](#surroundings) |
| `env-layout.js` | where every model of the surroundings stands, the rows of seats, the city; plain data and pure functions, no imports, read by the Blender tools too |
| `shots.js` | the cameras of the chapters that look at the car on the track, used by `camera.js` and by the Blender check renders |
| `car-model.js` | the car from the GLB: `loadCarModel()` loads it once, `makeModelCar()` makes a car from it. Steering with the driver's arms, wheels with blurred spokes, tyre lettering per compound, brake discs glowing with temperature (`discGlow()` in `car.js`: strong only in Braking, a dull red elsewhere; the picture of the heat goes by the distance from the axle, in the attribute `uv3`), moving flaps, rain light |
| `car.js` | the fallback car built in code from lofted sections (`loft`) and NACA-profile wings (`foil`). The comment at its top describes the interface both cars share |
| `internals.js` | power-unit blocks and energy flow shown inside either car in Power |
| `effects.js` | airflow (Corners; one mesh of thin ribbons that the shader turns to the camera), sparks from the floor (thin strips turned to the camera, which cool from white to red), racing-line light trails and beacons of the page's car (red) and of the ghost (blue, 9 m to the right) in Eras; both trails get shorter while a ghost drives, because red and blue on top of each other make white |
| `smoke.js` | smoke of the tyres: in the start, and from a front wheel that locks for a moment under heavy braking; only where the kit has `smoke()`, which is ultra |
| `spray.js` | the water behind the car on a wet road, puffs like those of `smoke.js`. See [Rain](#rain) |
| `ending-shots.js`, `ending.js`, `marshal.js`, `fireworks.js`, `fountains.js` | the cameras of Finish; what happens at the line; the marshal with his flag; the fireworks; the sparks beside the track. See [The ending](#the-ending) |
| `pit.js` | the pit box and its crew; moves the crew, the jacks and the car's wheels to match `F1.pit`. Places the crew by the car's `wheelPos` and `ends`. Hidden when the camera is over 350 m away |
| `pit-lane.js` | the pit lane from Blender models: loads the two files it is given, puts up the garages, gantry, tyres and pit wall, takes away the building made in code, which stays when a file does not load. Things that stand still are merged by material, repeated ones are `InstancedMesh` |
| `pit-layout.js` | where everything in the pit lane stands, and the camera of Pit stop; plain data, read by the Blender scripts too |
| `crew.js` | the crew with skeletons: one mechanic cloned 16 times, three clips per role (waiting, the stop by the clock of `F1.pit`, afterwards), and the helmets, wheel guns and wheels that follow the bones |
| `hoses.js` | the air hoses from the gantry to the wheel guns, a curve that follows the hands |
| `camera.js` | `pose(id)` – the shot for a chapter; smooth blends between chapters, around the car, a crane shot into Eras and out of it, through a place behind the car into the cockpit; `pitShot()` follows the car through the pit stop; `setViewOffset` moves the car away from the panel (`o.sh` horizontal, `o.sv` vertical); `fitEras()` fits the overhead view into the space beside the wide panel. `camera.near` is as far out as the car and the ground allow, because it decides how fine the depth is far away |
| `glare.js` | the numbers of the glare, shared with `ultra/glare.js`. See [Glare and haze](#glare-and-haze) |
| `post.js` | classic post-processing: 4x multisampling, [motion blur](#motion-blur-in-classic) and the glare |
| `index.js` | entry point of the classic mode, loads the light models of the car and the pit lane |
| `world.js` | assembly, `resize()`, `perfWatch()` (if the page stays below the mode's limit for ~4 s, first gives up half of the spray if it rains, then asks the output to give up an effect with `degrade()`, then lowers the 3D resolution; the limit is 40 fps in classic and 54 in ultra, less on a screen under 60 Hz), `F1.render` |

**Randomness is deterministic.** Textures, crowd and city share one `rnd` generator (seed 11). The build
order in `world.js` decides which numbers each element gets, so changing it (or adding a new `rnd()` call in the
middle) changes the textures and where objects are placed. Build new random elements at the end, or give them their
own `makeRnd(…)`.

### Surroundings

`environment.js` loads one file per mode, `environment_lite.glb` or `environment.glb`, with one node per model, and places the copies from
`env-layout.js`. All models are finished. A new one can start as a grey box: leave it out of `READY` there and it shows only with
`?env=mockup`. What the tests settled:

- **Draw calls are the limit in both modes**, not triangles: at half the resolution the page is not faster. Single things are joined by
  material, the city is two meshes, rows along the track come in long pieces. Merging leaves empty groups behind and three.js visits every
  object in every frame, so `joined()` drops them and the matrices of still things are frozen.
- **The crowd** (about 15,000 people): all the people of a stand module are baked into one mesh with their colours in the vertices, in
  `PEOPLE.variants` variants. Two draws per piece of a stand, whatever the number of figures in `fans`.
- **Near and far:** pieces of `STAND.group` modules switch between the detailed and the simple look `STAND.near` metres from the camera. Both
  stay in place and only `visible` changes: moving copies would leave wrong motion behind them in ultra.
- **The fence mesh** is a see-through picture whose smaller versions average to an even veil, so it does not flicker in the distance.
- **Baked shade:** the stand's models have it in the colours of their vertices. The loader gives such meshes a copy of the material, so
  compare materials by name, not by object.
- **The city** stands on square blocks (`BLOCKS`), with streets between them that `ground.js` draws. Every building shows another part of the
  windows picture, so copies of a model do not look alike.
- **Windows** are 4.8 m apart; smaller ones flicker in Straight. For the same reason their texture has no anisotropic filtering.
  In ultra (`ultra/windows.js`) the shader follows the view behind the pane into a box with ceiling lamps, walls, furniture and sometimes a blind; the
  picture still decides which windows are lit. From about 11 pixels per window the plain picture takes over step by step (`NEAR`, `AWAY`), so nothing gets finer far away.
- Ultra gets a simple copy of the large things for its reflections (`mirror`).
- **High above the track** (Eras) single pixels of light flicker. There `world.js` hides the people, dims the boards and lamps, and draws every mast
  as a soft point (`kit.glows`); ultra also makes the jitter of its antialiasing smaller (`STEADY` in `ultra/post.js`).

**Live screens** (`screens.js`). Each is a canvas on one material, named after the model that wears it, and shows the page's own car (`F1.car`):

| Screen | Shows |
|---|---|
| big screens (`screen`) | the lap with the car on it, speed, gear, lap, lap time |
| timing tower | the lap and the order; neighbours change places from lap to lap |
| start gantry | the circuit's name, the lap, the lap time |
| bridges | the circuit's name and a speed trap |
| marshal posts | red while the start lights are on, flashing green for 6 s when the race begins, then a faint glow: a bright panel draws the eye away from the car |
| dome | four scenes in turn, 7 s each: running bands, the car's number, rising rings, bars that follow the revs. The race comes first: start lights, a green wave, a chequered flag for 8 s after the line |

A canvas is drawn again only when it is near and in front of the camera, a few times a second (the dome 20 times, also in Eras), and never two in one frame.
The dome's picture goes round it three times, so a scene has to fit together at its left and right edge. Drawing is cheap, reading pixels back
(`getImageData`) is not: the logos are cut out of the atlas once and kept.

### The garage and the wind tunnel

The first two chapters, `#start` and `#tunnel`: the team's garage and a wind tunnel, where the visitor clicks single parts of the car.
Coming to a room for the first time plays its **opening** (12 s), which ends at the whole car with a button on every part. The **tour** of about 2:10 through all parts
belongs to the autopilot: there is no second button for it. `?garage=off` (`F1.gfx.garage`) leaves both out; the page then opens on the grid.

| File | What it does |
|---|---|
| `scene/rooms-film.js` | the views, their texts, lamps and camera ways, and the tour; plain data, also read by the page logic, so it imports nothing |
| `scene/rooms.js` | `F1.rooms`: puts the car into a room, runs the tour or a single view, the lamps, the wind, the way to the ceiling; takes things out of the cameras' way in the garage (`AWAY`) |
| `scene/rooms-camera.js` | the camera: round the car instead of through it, slow at both ends, and a damped spring over everything, so a click in the middle of a move never jerks |
| `scene/tunnel.js` | the hall from Blender (`wind_tunnel.glb`, in classic `_lite`), moving belts, the fan, the screens of the control room; without the file a bare room |
| `scene/airflow.js`, `streams()` in both kits | the lines of air from `assets/airflow.json`, white or coloured by speed; calculated in `../track model/airflow/` |
| `ui/rooms.js`, `css/rooms.css` | title, buttons on the car, the card with its line to the part and its two buttons, the panel of the wind, the ways to the next chapters; `&bare` hides everything to click |
| `audio/rooms.js` | lamps, hum, fan and wind, in place of the car's sound |

- `F1.rooms.on` is `'garage'`, `'tunnel'` or `null`. While it is set, `world.js` takes the place and the state of the car from `rooms.where()` and `rooms.car`
  instead of `F1.where()` and `F1.car`, and the camera from `F1.shot`. The simulation goes on untouched: the car waits on the grid.
- A view has a `mark`, a point of the car: there sits its button, there ends the line of the card, and there the lens of the ultra mode focuses (`rooms.focus`, read by `ultra/lens.js`).
  `sharp` is how many metres around it are fully sharp. A part that is hidden while the whole car is on show has a `spot` for its button, so that all parts can always be reached from there.
- **The ways through a room:** a card leads back ("Whole car") or on ("Next: …", from the last part to the next chapter); the arrow keys do the same, Esc shows the whole car. Parts already seen get a grey ring.
- **The slider of the wind** has a handle with arrows that pulses, and a line that says so, until it has been used. "Drive on the ceiling" raises the wind by itself when it is too slow.
- The garage is the one of the pit building. The car stands on the trestles that are part of its mat. Cabinets, benches and stands leave the cameras little room: try a new place with `../track model/lib/rooms_shots.cjs`.
- The tunnel stands 900 m beyond the circuit, where no lamp of the circuit reaches. Everything else is hidden while the camera is in it, except groups with lights: taking
  lights away would build all shaders again.
- The lamps of both rooms are in `rooms.lamps`, each with its own `level`. In ultra they are real lights and share the three shadow maps (`dimRooms()` in `ultra/night.js`); the floodlights
  are off meanwhile, because the roof of the garage casts no shadow. Classic has one lamp above the car, a weaker one and the lamp on a stand (`scene/lights.js`).
- Downforce and drag in the panel use the numbers of `sim/physics.js`. The car goes to the ceiling only above 213 km/h, where the downforce is greater than its weight, and comes down when the wind drops.
- The colour of the air is its speed: blue slower than the wind, green equal, yellow and red faster. Lines with `to` go into the sidepods, the airbox and the brakes, or come out at the
  tail; how much air goes in was assumed, not calculated. A view with `inlets` fades all other lines.
- **Scrolling** (`follow()` in `ui/rooms.js`): halfway between the two sections the lamps go out and come on again in the other room; halfway to Reflexes the picture cuts to the track (`flash()`).
  A glide that only passes by goes straight to where it leads. The first visit to a room gets its opening, later ones show the whole car; on autopilot it is the tour.
- **The tour takes the page along**: `rooms.moved` and `rooms.ended` move the scroll position with `jumpTo()`, in the dark. It ends at the eyes of the driver on the grid, the chapter Reflexes.
- **The autopilot** leaves these two chapters to the tour (`AP.mode` is `tour`), so their `data-dwell` counts only without the rooms. Stopping it in any way stops the tour (`rooms.pause()`; an opening goes on to its end), and it goes on from the part on show (`rooms.resume()`). "Back to the grid" in Finish leads to Reflexes.
- **Without 3D**, or if the rooms could not be built, the two sections show their own texts and the first is called Start again. While the page loads, the landing page covers everything.
- With reduced motion the tour does not start by itself and the camera cuts from view to view.

### Motion blur in classic

`MotionBlur` in `scene/post.js` needs one full-screen pass: the depth says where each point is, the camera of the frame before where it was. Whatever is inside a
box around the car moves with the car, so the car stays sharp and does not smear into the road. What follows from this:

- something see-through is blurred like the solid thing behind it. The ghost of the car in Power is therefore drawn once more, only into the depth (`kit.ghostDepth`);
- things that move by themselves (mechanics, flags, spinning wheels) are not blurred;
- a camera faster than 140 m/s fades the blur out, so a cut leaves no smear, and `reduce motion` switches it off;
- sparks are drawn longer without it (`kit.motionBlur`). `degrade()` gives up the blur first, before the multisampling.

### Glare and haze

**Glare** is what a lens does with very bright light. The picture is made smaller seven times and added back from the smallest one up, so the glow falls off
evenly; the bloom that comes with Three.js adds a few blurs of fixed size, which show as discs. The alpha channel carries only what is as bright as
a floodlight and *white*: the round halo and the lens ghosts come from it, so glowing brakes and red lights get none. There are no star-shaped rays on purpose: a head of ten lamps turns them into a hedgehog. Numbers for both modes are in `scene/glare.js`,
strengths in `LOOK` in `scene/post.js` and `ultra/glare.js`.

**Haze** takes the colour of the sky behind it, so buildings fade into the glow over the horizon instead of into one grey. It is thick near the ground and
thin at the tops (`AIR` in `sky.js`). Classic changes the fog chunks of Three.js (`air()` in `scene/kit.js`), ultra sets `scene.fogNode`. In Eras it is thinner.

### The ground

Asphalt, run-off, kerbs, pit lane and paint are one shader with different settings: `ground()` in `scene/kit.js` and `asphalt()` in
`ultra/surfaces.js`, with the same interface. It mixes four things:

- the **grain**, a photographed asphalt repeated every 2.6 m;
- the **grime**, a picture made by `tools/ground-maps.mjs`: stains, cracks, and where paint chips off first. It is used three times: at 9 m, at 53 m for
  large patches, and drawn out along the track for streaks. It changes the colour and, more important, the roughness: an even shine looks like plastic;
- the **wear picture** of `wear.js`, which follows the racing line. Tyre marks drawn into a picture cost no draw call, blend with each other and blur in the distance instead
  of flickering. Rubber is only a little smoother than bare asphalt: a shiny patch catches a lamp for a frame or two, which looks like flicker;
- the **paint** of `markings.js` or the kerb, which is dirty, and chipped where the grime says so.

**At speed** the ground must lose detail or it flickers. A camera at 83 m/s moves 1.4 m in a frame, so a stain is somewhere else every time, and
tyre marks that cross the road at an angle swap places with their neighbours. `T.pace` (0..1, set in `world.js` from the speed of the camera)
fades out everything that is not drawn out along the track and replaces the marks with a copy smeared about 4 m along the lap (`T.smear`).
What a new layer of the ground does at speed: check with `npm run test:motion -- corners ultra s=1040 v=75`.

The grain is "Asphalt032" from [ambientCG](https://ambientcg.com/view?id=Asphalt032), CC0. Without the files the ground is plain.

## Ultra mode (`src/js/ultra`)

The same scene as in classic, with physically based lighting and a picture built in several passes.

| Module | Contents |
|---|---|
| `index.js` | entry point: hands `world.js` the modules below and loads the full models of the car and the pit lane |
| `stage.js` | WebGPU renderer, exposure, `minFps` |
| `kit.js` | the shaders of `scene/kit.js` written in TSL; people and dust are small lit bodies instead of glowing points |
| `surfaces.js` | shine of the asphalt, kerbs and pit lane, brightness of the LED boards and lamps, the dark ground under the cars |
| `night.js` | the lights: 69 masts, pit lane, grandstand, the 64 nearest LED panels, rain light, start lights, hot brake discs, and a weak soft light from the camera's side (`SOFT`), without which the side of the car we see is black |
| `car-surfaces.js` | close-up detail of the car, calculated in the shader without pictures: used tread, dust, an uneven clear coat, the shine of the weave. What is finer than a pixel fades out; on a turning tyre only the rings around it stay |
| `windows.js` | rooms behind the windows of the city, see [Surroundings](#surroundings) |
| `lighting.js` | less light from the lamps without shadows in corners and gaps; clustered lighting that also works when the camera's picture is shifted aside (`setViewOffset`); Three.js 0.188 ignores the shift |
| `reflections.js` | the surroundings as seen from the car, in a cube texture: what paint and ground reflect |
| `shadows.js` | the filter of the shadow maps: sharp where things touch the ground, softer the further they are from it, by the width of the lamp (PCSS) |
| `stand-ins.js` | one simple mesh for each moving part of a car, for the shadows and the pre-pass |
| `glare.js` | the glare of `scene/glare.js` in TSL |
| `sharp.js` | three remedies against the softness of the temporal antialiasing, see [Antialiasing](#antialiasing) |
| `lens.js` | [depth of field and hot air](#depth-of-field-hot-air-and-smoke) |
| `rain.js` | [falling rain](#rain) |
| `post.js` | the passes and the colours |

**Lights.** All lamps are always in the scene; the clustered lighting works out which of them reach a part of the screen. Three
spot lights with shadow maps take over from the lamps that light the car the most, gradually, so that shadows swing
past without a jump. Everything that depends on brightness (`MAST_LIGHT`, `PIT`, `STAND`, `LED_POWER`) is at the top of
`night.js`; exposure is in `stage.js`.

**A frame**, in order (`post.js`):

1. the shadow maps, and 30 times a second the reflections around the car;
2. the pre-pass: depth, normals, roughness and motion of all solid surfaces;
3. screen-space reflections at half size, smoothed over time and space. Where a ray finds nothing, the cube texture is used;
4. the shade of every pixel in one texture: the soft shadows of three lamps and the ambient occlusion;
5. the picture itself, lit by all lamps and the reflections;
6. haze around the lamps, temporal antialiasing, motion blur, depth of field with hot air, glare, tone mapping, colour grading, and what a lens adds: darker corners, faint colour fringes, grain (`LENS`), after a light sharpening (`CRISP`).

**Start-up.** The materials read the shade and the reflections as plain textures (`screenShade` in `shadows.js`). A node with a pass behind it, such as `rtt()`,
`ao()` or `getTextureNode()` of an effect, is set up again for every material that uses it: that used to take half of the 14 seconds of loading. While the
page loads, everything is also drawn once, so that the first look at an object does not stop the picture.

**Corners and gaps.** Most lamps cast no shadow, so their light would leak everywhere. `post.js` finds how much of its surroundings each point sees
(GTAO, half a metre around); the materials take less light from all sides there, and `lighting.js` takes less from the lamps without shadows (`LEAK`).
The ground also darkens under the car and where its tyres touch it (`underCar` in `surfaces.js`), but not while it stands on the jacks.

**Layers.** The main camera sees layer 0 and `REAL`; the shadow cameras and the pre-pass see layer 0 and `STAND_IN`. A new
moving object needs to be on layer 0 or to have both. An object that moves in its shader (not by its matrix) has no
correct motion in the pre-pass, so it smears: use an `InstancedMesh`. Skinned meshes have correct motion and stay on layer 0.

**Motion blur** mixes only points that move the same way, checked at four points around each sample too, or the bright edges of the car leave dots on the road.

**Ground.** At speed the shine of the ground may change only slowly along the track (`asphalt()` in `surfaces.js`). A patch a few metres
long with low roughness catches the lamps and passes the onboard camera in a frame or two, which looks like flicker.

**Speed.** Most of a frame goes to the processor, about 20 µs for each draw call, so joining meshes helps more than simpler
shaders. When the page is slow, `degrade()` first saves on the reflections and then on the motion blur and the lens (`lens.save()`), without building new shaders; after
that `perfWatch()` lowers the resolution.

### Antialiasing

Temporal (`TRAANode` of Three.js): the camera is shifted by a part of a pixel in every frame and the frames are mixed. It also calms the shine of the asphalt, windows
and fences, which multisampling or a filter for edges (SMAA) would not. Its price is a soft picture in motion, so `sharp.js` reads the old picture with a sharper curve
(Catmull-Rom), takes textures half a step finer (`sharperTextures`, for every texture with smaller versions) and sharpens the finished picture a little (`CRISP` in `post.js`).
After raising any of them check `test:motion`: sharper also means more flicker. `sharpHistory` replaces a private field of `TRAANode`.

**The moving car.** Three.js decides whether the old picture of a point is still valid by its depth, as if the world stood still. The car travels
with the camera, so the old picture was thrown away and its edges were jagged. `post.js` replaces that comparison (`past.getPreviousDepth`) with one that
uses the real movement from the pre-pass. It reaches into `TRAANode._reprojection`: check it after a new version of Three.js.

### Depth of field, hot air and smoke

`lens.js` is one pass after the motion blur. **Depth of field** (`FOCUS`): on the grid in Start (`?garage=off`) the car is sharp and what is far behind or in front of it goes soft.
It fades out as soon as the car moves: cameras this close to a racing car see everything sharp, and motion blur is soft enough. **Hot air** behind the exhaust
and over hot brakes shifts the picture by a moving noise, only behind the hot place, never in front of it. It stops with `F1.reduce`.

`scene/smoke.js` keeps up to 240 puffs in one instanced draw. They stay in the world while the car drives on, fade where they touch solid things (depth of the
pre-pass) and take the light of the lamps around the car from `night.js`. `lock` tells the car how much of its speed each wheel has lost, so a locked
wheel really stands still. In Braking a wheel locks every time, elsewhere in about every third heavy braking zone.

### Rain

It rains from the drive into the pit lane to the end of Rain. `F1.weather.wet` and `.rain` drive all of it, and at 0 everything looks and drives as in the dry. `?rain=1` makes every chapter wet.
Both modes have the wet road, the rain and the spray; [classic](#rain-in-classic) draws them in a simpler way.

- **When** (`weatherChapter()` in `ui/scroll.js`): it begins as the car drives into the pit lane, so the road is wet with pools before the car leaves the box, and fades while the camera climbs to Eras. A visitor who comes or leaves another way gets it
  at once, under the dark wipe. Nowhere else may it change: the grip changes with it.
- **The car** (`sim/physics.js`): `gripIn(wet)`, 0.77 on a wet road, goes into the speed envelope, the braking and the traction, and `predict()` counts with it. A lap takes about 116% of a dry one.
  Wet laps are marked in the table of Finish and are never the best. Only the front wing opens (`car.partial`), and the rear light flashes all the time.
- **The tyres**: green band and lettering in both modes, grooves only in ultra (`car-surfaces.js`); they fade into rings when the wheel is fast.
- **The camera** stays close to the car, low and in front: from far away the wet road still flickers a little, most of all in Corners with `?rain=1`.

- **Ground** (`asphalt()` in `ultra/surfaces.js`, uniform `T.wet`): darker, smoother, and pools that mirror, where the picture of `scene/water.js` is
  deepest. Rings of the drops show only close by and when the camera is slow.
- **What keeps the wet road calm.** These flashed or shimmered before; check them again after every change, over a whole braking zone, the pit entry and the way out of the pits behind the car, not in one place:
  - at speed (`T.flow`, from 3 to 18 m/s of the camera) the pools are longer and the road between them is nearly as smooth, or the streak of a floodlight jumps from one to the other;
  - the lamps of the LED boards go out at speed (`rush` in `ultra/night.js`): a row of bright spots on the water is a strobe. The boards themselves are still reflected;
  - the ground never sees the reflection map sharp (`surroundings()` in `ultra/reflections.js`): its few bright points jump with every new picture of it;
  - screen reflections on water use the exact ray of a mirror instead of a random one (`uWet` in `ultra/post.js`), or a standing pool is full of noise. At speed the whole road does (`uFlow`), and the
    brightest reflections are capped (`rays.maxLuminance`), or the LED boards leave dashes;
  - the red light flashes four times a second, but what it lights on the water hardly pulses (`redness` in `ultra/night.js`).
- **Falling rain** (`ultra/rain.js`): 14,000 streaks in a box around the camera, worked out on the graphics card. A pass of its own, added after antialiasing and motion blur:
  the first would wipe out what is there for one frame only, the second would smear it with the road.
- **Spray** (`scene/spray.js`): up to 1,900 puffs from the rear tyres, the diffuser and the front tyres, in one instanced draw. It is drawn after everything else that is see-through
  (`renderOrder`), or the paint on the road shows through it. Right in front of the camera it fades, so that it does not hide the car.
- **Light in the spray** (`lightSpray()` in `ultra/night.js`): worked out for every puff on the processor. Bright against a floodlight, red near the rear light, less where the car
  stands between a puff and the lamp. The car counts as an egg there; no shadow map is read.

#### Rain in classic

Classic has no real lamps and no picture of the scene to reflect, and no draw calls to spare, so `scene/wet.js` works the reflections out in the shader of the ground (`ground()` in `scene/kit.js`):

- **Lamps, rear light:** the highlight of a rough mirror for the 7 nearest masts, a row of lamps over the pit lane, and the red light. At a low angle that is a long streak.
- **LED boards:** where the mirrored ray meets the wall (`sidePicture()` holds the walls' distance for every point of the lap), a band in the four colours of the boards. It is not the picture of the board itself.
- **The car** is not reflected, it only hides what is behind it, as an egg.
- **Spray:** the same `scene/spray.js` with 900 puffs instead of 1,900, lit in the shader. **Falling rain:** `scene/rain.js`, 9,000 streaks, drawn over the picture after the motion blur.

It costs two draw calls and about 9% of the frame rate of Straight. On a dry road the shader skips all of it.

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
- **`body.cutaway`** hides the HUD in the Eras and Finish chapters; **`body.film`** hides the panel of Finish while the ending plays.
- CSS files are loaded and concatenated in the order of `src/index.html`; that order is the cascade order.

## Build (`tools/build.mjs`)

`npm run build` creates `dist/index.html`, `dist/ultra.js` and `dist/assets/`:

1. every local `<link rel="stylesheet" href="css/…">` becomes one `<style>` (in the same order);
2. `js/gfx.js` goes inline into `<head>`; `js/main.js` and its imports are bundled (esbuild) into one classic `<script>` (IIFE), as in the original version;
   `js/audio/engine.worklet.js` goes inline into `<script type="audio/worklet">`;
3. `js/scene/index.js` is bundled into the inline `<script type="gfx/classic">` and `js/ultra/index.js` into `ultra.js`;
   Three.js stays external and still loads from the CDN through the import map;
4. the files in the `ASSETS` list are copied from `src/assets/` to `dist/assets/`.

The output is not minified, so the built page stays readable. A new CSS file only needs a link in
`src/index.html`; a new JS module only needs to be imported – the build finds it.

## Rules for further work

- Work in `src/` with `npm run dev`; `dist/` is generated and not committed.
- Run `npm test` before committing (it builds and checks layout, interactions and the model).
- Import cycle in `ui/`: top level of a module uses only `core`, `state`, `sim/` (see above).
- The 3D scene imports nothing from the page logic – it only reads `window.F1`. That keeps the page working without 3D.
- Add new scene elements that use `rnd()` at the end of the build order.
- When adding or renaming a chapter, go through the places listed under [Chapters](#chapters); a new order needs only `index.html`.
- When changing the model in `sim/physics.js`, run `npm run test:model` and fix the numbers in the chapter texts.

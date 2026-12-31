# Testing

The tests serve the built `dist/` folder on a local port and open it in Chromium (Playwright). The first time, download the browser:

```powershell
npx playwright install chromium
```

```powershell
npm test
```

`npm test` builds the page and runs `layout`, `interactions`, `model`, `pit`, `autopilot` and `ending` at the same time. Single scripts can also be run directly,
e.g. `node tests/screenshots.cjs 2560x1440 1.5` (4K at 150%). To test the `src/` version, run `npm run dev` and set
the `F1_PAGE` variable:

```powershell
$env:F1_PAGE = "http://localhost:8080/"; node tests/interactions.cjs
```

## 3D on the real graphics card

```powershell
npm run test:gpu -- 2560x1440 name=after only=straight,pit
```

`gpu.cjs` runs Chromium on the computer's graphics card without vsync, saves a picture of every chapter as
`tests/out/<name>-<number>-<id>.jpg` and prints the frame rate. All arguments are optional; `src` tests the source without a
build, `ultra` runs the ultra graphics mode, `cpu=4` slows the processor down four times, closer to a laptop's, `env=mockup` adds the surroundings that are still under construction. The car drives on while the pictures are taken, so to compare two versions
keep it in one place with `at=1700` (metres of the lap, a list like `only`), and run the versions in turns: the frame rate drifts. `do=code` runs JavaScript first, to switch something off and see what it costs,
e.g. `"do=F1.stage.env.parts.live.update = () => {}"` for the live screens. Next to the frame rate it prints the draw calls and triangles of
one frame, all passes together. Any console error, or a car model that did not load, is listed on the last line.

```powershell
npm run test:motion -- straight ultra env=mockup s=1700 v=85 crop=0,300,1920,260
```

`motion.cjs` stops the page's clock and steps it at 60 frames per second, so it sees what a fast screen would show. It saves consecutive frames
as one picture and prints how restless each part of it is. Compare two versions with the same arguments; things that pass by raise the numbers too, so look at
the picture as well. All arguments are described at the top of the file.

```powershell
npm run test:depth -- src env=mockup every=120
```

`depth.cjs` finds surfaces that flicker because they lie too close together (about 20 s). The depth buffer has 24 bits: with the near plane at 0.08 m
it cannot tell two surfaces 4 cm apart from each other at 240 m. The test draws the views of the page twice, once with a much finer depth, and lists the
materials that change places, with the worst view and the place in the scene. A few dozen pixels a kilometre away are normal, hundreds are a mistake. It also
checks that the page's near plane cuts nothing off, and exits with 1 if it does. Run it after changing models, places or cameras.

```powershell
npm run test:graphics
```

`graphics.cjs` checks the mode switch: classic by default, the button, the stored choice, and the way back to classic when
WebGPU, the graphics card or the car model is missing or the graphics card stops. It also checks that each mode loads its own files of the pit lane and of the surroundings, and what happens when one is missing or never arrives. It exits with 1 if a check fails.
All of it takes about 2 minutes; `only=surroundings,ground` runs a part (the names are those of the cases in the file).

`screenshots.cjs` uses a software renderer (SwiftShader) instead, for computers without a graphics card: it is slow and the
simulation runs in slow motion, which says nothing about real performance.

## Files

| File | What it checks |
|---|---|
| `tests/layout.cjs` | panels and the top bar fit on screen and stay clear of the HUD (from 1200×610 to 3840×2160) |
| `tests/interactions.cjs` | keyboard and mouse: autopilot, chapters reached by hand, the reaction game that starts the car, links, the no-3D message |
| `tests/model.cjs` | lap times, top speed, g-forces, how long a visitor who scrolls waits for the moment of a chapter |
| `tests/eras.cjs` | the ghosts on a clock of its own: lap times, start on arrival and by a click, gap, waiting for the car, all three on autopilot |
| `tests/autopilot.cjs` | the whole autopilot run on a clock of its own: order, reading times, where each chapter begins, no jumps except the cut into Finish |
| `tests/ending.cjs` | the ending in Finish: once per visit, across the line, parked, the car races again afterwards, the lap with the parked car does not count |
| `tests/pit.cjs` | the pit stop: once per visit, 2.1 s, speed limit, dashboard, back to the track, what cancels it; the rain that begins there: when it starts and ends, tyres, grip |
| `tests/gpu.cjs` | screenshots and frame rate of every chapter on the graphics card |
| `tests/motion.cjs` | flicker and smearing in motion, frame by frame, on the graphics card |
| `tests/depth.cjs` | surfaces too close together that flicker from far away, and whether the near plane cuts something off, on the graphics card |
| `tests/graphics.cjs` | the graphics mode switch and its fallbacks, on the graphics card |
| `tests/start.cjs` | the car stays on the grid until the visitor comes to Launch or the autopilot has left time to read Reflexes, and the lights wait for the 3D view; on the graphics card |
| `tests/sound.cjs` | the car sound: button, loudness in every chapter, revs equal to the dashboard, chapter cuts, the V10 of the ghost in Eras, levels of rain and spray (rendered offline), the fireworks of the ending (delay, level against the car, what drops them; without 3D on bursts pushed by hand). `3d` and `ultra` use the scene's camera, `file` opens `dist/index.html` from disk |
| `tests/screenshots.cjs` | 3D screenshots of every chapter with the software renderer |
| `tests/all.cjs` | runs `layout`, `interactions`, `model`, `pit`, `autopilot` and `ending` in parallel for `npm test` |
| `tests/_page.cjs` | shared helpers: local server, page address (`F1_PAGE`), launching the 2D, 3D and GPU browser |

Apart from the exit codes of `layout`, `pit`, `autopilot`, `ending`, `model` (waiting times only), `gpu`, `graphics`, `start` and `sound`, the tests do not compare against expected values: they print results that
have to be read. Lap times vary by fractions of a second between runs because sector grip is randomised.

## Console handles (F12)

| Call | What it does |
|---|---|
| `F1.car` | car state |
| `F1.simStep(0.02)` | one simulation step |
| `F1.arrive('braking', 1030)` | what happens when a visitor scrolls to Braking: fast-forwards to 1030 m if the next big stop is far away; `true` if it did |
| `F1.pitStop()` | send the car through the pit lane; `F1.pit.hold = true` keeps it in the box |
| `F1.restart()` | restart from the start lights |
| `F1.view` | scroll position |
| `F1.shot = { p: [5, 1.2, 3], t: [0, 0.4, 0], fov: 35 }` | camera at `p` looking at `t`, in metres from the car (nose +x, up +y); `null` returns to the chapter's shot |
| `F1.stage` | renderer, scene, camera, the car (`car`), the pit box (`pit`), the surroundings (`env`, with `parts` to switch off), the camera's shots (`rig`), the post-processing (`output`) |
| `F1.stage.output.degrade()` | the next step of saving quality; `false` when there is none left |
| `F1.sound.set({ voice: 'deep', volume: 0.5 })` | tunes the car sound live; voices `raw`, `sharp`, `deep`, `classic`, `v10`, all options in `DEFAULTS` in `src/js/audio/f1-audio.js` |
| `F1.stage.perf.min = 0` | stops the automatic lowering of quality |
| `F1.stage.output.parts` | ultra: reflections and passes, e.g. `parts.rays.intensity.value = 0` turns off the screen-space reflections; classic: `parts.moving = false` turns off the motion blur |
| `F1.longStraight`, `F1.bigStops` | where the longest straight and the big stops begin, in metres of the lap |

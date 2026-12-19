# Testing

The tests open the built `dist/index.html` in Chromium (Playwright). The first time, download the browser:

```powershell
npx playwright install chromium
```

```powershell
npm test
```

`npm test` builds the page and runs `layout`, `interactions` and `model`. Single scripts can also be run directly,
e.g. `node tests/screenshots.cjs 2560x1440 1.5` (4K at 150%). To test the `src/` version, run `npm run dev` and set
the `F1_PAGE` variable:

```powershell
$env:F1_PAGE = "http://localhost:8080/"; node tests/interactions.cjs
```

The 3D tests use a software renderer (SwiftShader), so they are slow and the simulation runs in slow motion. This is
normal and says nothing about the page's performance on a real graphics card.

| File | What it checks |
|---|---|
| `tests/layout.cjs` | panels fit on screen and stay clear of the HUD (from 1200×610 to 3840×2160) |
| `tests/interactions.cjs` | keyboard and mouse: autopilot, reaction test, links, the no-3D message |
| `tests/model.cjs` | lap times, top speed, g-forces, where the chapter cuts land |
| `tests/autopilot.cjs` | a full real-time autopilot run with a log |
| `tests/screenshots.cjs` | 3D screenshots of every chapter into `tests/out/` |
| `tests/_page.cjs` | shared helpers: page address (`F1_PAGE`), launching the 2D/3D browser |

Apart from the exit code of `layout`, the tests do not compare against expected values: they print results that
have to be read. Lap times vary by fractions of a second between runs because sector grip is randomised.

## Console handles (F12)

| Call | What it does |
|---|---|
| `F1.car` | car state |
| `F1.simStep(0.02)` | one simulation step |
| `F1.warp('brake')` | cut to the next big braking zone |
| `F1.restart()` | restart from the start lights |
| `F1.view` | scroll position |
| `F1.longStraight`, `F1.bigStops`, `F1.hardCorner` | targets of the chapter cuts |

# CLAUDE.md

"Formula 1 in motion": a scroll-driven page about F1 dynamics with a 3D car (Three.js from a CDN) and a physics model.
Page content is in British English (tyres, metres, colour). Code and docs are in English.
**Talk to the user in Polish.**

## Where to look

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): npm commands, repo layout, "I want to… → where" table, publishing the artifact
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): load order, the `window.F1` object, module map of `sim/`, `ui/`, `scene/`, chapters, CSS
- [docs/TESTING.md](docs/TESTING.md): Playwright tests and console handles

## Commands

- `npm run dev`: serves `src/` at http://localhost:8080
- `npm test`: build + `layout`, `interactions`, `model` tests, run in parallel (~1 min)
- `npm run test:gpu`: screenshots and fps of every chapter on the real graphics card (~30 s), from `dist/` or, with `-- src`, from `src/`
- `npm run build`: `dist/index.html` (all CSS and JS inside) + `dist/assets/` (the car model)
- `npm run car:lite`: rebuilds `src/assets/f1_car_lite.glb` from `f1_car.glb`

## Rules

- Edit only `src/`. `dist/` is generated and not committed.
- After code changes run `npm test` and read the output: apart from `layout`, the tests do not check results themselves.
- `src/js/ui/*` import each other in a cycle: top-level code may use only `core`, `state`, `sim/`; the rest only inside functions.
- The 3D scene (`src/js/scene/`) imports nothing from the page logic, it only reads `window.F1`. The page must work without 3D.
- Values written by several modules live in `state.js`, not in an exported `let`.
- Both cars (`scene/car-model.js` from the GLB, `scene/car.js` as the fallback) share one interface, described at the top of `car.js`: change them together.
- The build order in `scene/index.js` fixes the seeded `rnd()` sequence: add new random elements at the end.
- The chapter number (order of `<section>` in `<main>`) ties together `pose()` in `scene/camera.js` and the `w(k)` weights in `scene/index.js`.
- CSS dimensions always as `calc(Npx*var(--s))`.
- Changing `PH` in `sim/physics.js` → `npm run test:model` and fix the numbers in the chapter texts.
- Changing the page content → update `<meta name="claude:search">` in `src/index.html`.

## Publishing

Artifact: https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb. Leave it alone until the user asks: it still holds the version
without the car model, and how to publish the page with `dist/assets/` is decided at the end of the ultra mode work.

## Git

Repo: https://github.com/blandjelly/f1-in-motion. The original single file is in the tag `v0-single-file`.
Each part of the work gets its own branch and a pull request to `main`; the user merges it. Never push to `main` directly.
The commit author is set locally to the GitHub noreply address.

## Roadmap

1. Done: the car from the Blender model (light version) in the classic mode.
2. "Ultra" graphics mode on WebGPU: a mode switch, Three.js r188 next to r170, the full car model (`src/assets/f1_car.glb`).
3. Night lighting and post-processing for ultra: floodlights as real lights, reflections, temporal antialiasing, motion blur.
4. Later: better materials and objects around the circuit, publishing.

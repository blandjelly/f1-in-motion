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
- `npm test`: build + `layout`, `interactions`, `model` tests (~1 min); 3D (`npm run screenshots`) takes several minutes
- `npm run build`: `dist/index.html`, one self-contained file

## Rules

- Edit only `src/`. `dist/` is generated and not committed.
- After code changes run `npm test` and read the output: apart from `layout`, the tests do not check results themselves.
- `src/js/ui/*` import each other in a cycle: top-level code may use only `core`, `state`, `sim/`; the rest only inside functions.
- The 3D scene (`src/js/scene/`) imports nothing from the page logic, it only reads `window.F1`. The page must work without 3D.
- Values written by several modules live in `state.js`, not in an exported `let`.
- The build order in `scene/index.js` fixes the seeded `rnd()` sequence: add new random elements at the end.
- The chapter number (order of `<section>` in `<main>`) ties together `pose()` in `scene/camera.js` and the `w(k)` weights in `scene/index.js`.
- CSS dimensions always as `calc(Npx*var(--s))`.
- Changing `PH` in `sim/physics.js` → `npm run test:model` and fix the numbers in the chapter texts.
- Changing the page content → update `<meta name="claude:search">` in `src/index.html`.

## Publishing

Artifact: https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb. Publish `dist/index.html` after `npm run build`,
only when the user asks.

## Git

Repo: https://github.com/blandjelly/f1-in-motion. The original single file is in the tag `v0-single-file`.
Work directly on `main`, no branches or pull requests. Commit and push only when the user asks.
The commit author is set locally to the GitHub noreply address.

## Roadmap

1. "Ultra" graphics mode: a better car model, more advanced lighting and materials.

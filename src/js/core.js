/* ---------- shared helpers and the global F1 object ----------
   window.F1 is the bridge between the page logic (js/main.js and everything it imports)
   and the 3D scene (js/scene/world.js), which is loaded as a separate module so the page
   keeps working in 2D when Three.js cannot load. It also exposes handles for the console
   and the Playwright tests (F1.car, F1.simStep, F1.arrive, ...). */
export const F1 = window.F1;   /* created by js/gfx.js, which runs first */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
F1.reduce = reduce;

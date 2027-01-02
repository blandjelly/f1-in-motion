/* ---------- graphics mode ----------
   classic: Three.js 0.170 on WebGL, for every browser (js/scene/index.js)
   ultra:   Three.js 0.188 on WebGPU with the full car model, for strong graphics cards (js/ultra/index.js)

   Both modes import Three.js under the same name, so the shared scene modules work with either version. That is why
   the mode is fixed before any 3D module loads, and changing it reloads the page. Order of choice: ?gfx=ultra|classic
   in the address, the choice stored in this browser, classic. Without WebGPU the page runs in classic.

   This is a classic script in <head>. It creates window.F1 with F1.gfx, inserts the import map of the chosen mode and
   starts its scene: the <script type="gfx/classic|ultra"> at the end of <body>, once js/main.js has run. */
(() => {
  const KEY = 'f1m-gfx', NOTE = 'f1m-gfx-note', TOLD = 'f1m-gfx-told', npm = 'https://cdn.jsdelivr.net/npm/three@';
  const IMPORTS = {
    classic: { three: npm + '0.170.0/build/three.module.js', 'three/addons/': npm + '0.170.0/examples/jsm/' },
    ultra: { three: npm + '0.188.0/build/three.webgpu.min.js', 'three/webgpu': npm + '0.188.0/build/three.webgpu.min.js', 'three/tsl': npm + '0.188.0/build/three.tsl.min.js', 'three/addons/': npm + '0.188.0/examples/jsm/' }
  };
  const get = (store, k) => { try { return window[store].getItem(k); } catch (e) { return null; } };
  const set = (store, k, v) => { try { window[store].setItem(k, v); return true; } catch (e) { return false; } };
  const url = new URL(location.href), known = m => (m === 'ultra' || m === 'classic' ? m : null);

  document.documentElement.classList.add('loading');   /* the landing page, until ui/loading.js takes it away */

  const gfx = {
    mode: known(url.searchParams.get('gfx')) || known(get('localStorage', KEY)) || 'classic',
    supported: !!navigator.gpu && location.protocol !== 'file:',   /* file:// cannot load the model and the ultra script */
    env: url.searchParams.get('env'),                                 /* ?env=mockup: also the grey boxes of the surroundings, see scene/environment.js */
    garage: url.searchParams.get('garage') !== 'off',                  /* the page opens in the garage and the wind tunnel, see scene/rooms.js; ?garage=off: on the grid, as without 3D */
    note: get('sessionStorage', NOTE) || '',                          /* a message for the visitor, shown by ui/graphics.js */
    /* stores the choice and reloads the page in that mode */
    choose(mode, note = '') {
      const stored = set('localStorage', KEY, mode);
      set('sessionStorage', NOTE, note);
      url.searchParams.delete('gfx');
      if (!stored) url.searchParams.set('gfx', mode);
      history.replaceState(null, '', url.href);
      location.reload();   /* unlike opening an address, this keeps the scroll position */
    }
  };
  set('sessionStorage', NOTE, '');
  window.F1 = { gfx };

  const within = (ms, p) => Promise.race([p, new Promise(r => setTimeout(r, ms, null))]);
  const parsed = new Promise(r => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r, { once: true }) : r()));
  (async () => {
    if (gfx.mode === 'ultra' && !(gfx.supported && await within(4000, navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null)))) {
      gfx.mode = 'classic'; gfx.supported = false;
      if (!get('sessionStorage', TOLD)) gfx.note = 'Ultra graphics need WebGPU, which is not available here';   /* once per visit; the choice stays stored */
      set('sessionStorage', TOLD, '1');
    }
    await parsed;
    document.documentElement.dataset.gfx = gfx.mode;
    const map = document.createElement('script');
    map.type = 'importmap'; map.textContent = JSON.stringify({ imports: IMPORTS[gfx.mode] });
    document.head.append(map);
    const tag = document.querySelector(`script[type="gfx/${gfx.mode}"]`), scene = document.createElement('script');
    scene.type = 'module';
    if (tag.src) scene.src = tag.src; else scene.textContent = tag.textContent;   /* the build puts the classic scene inline */
    scene.onerror = () => window.F1.no3d();   /* Three.js did not load */
    document.body.append(scene);
    if (gfx.onMode) gfx.onMode();
  })();
})();

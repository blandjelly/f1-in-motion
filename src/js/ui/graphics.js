/* ---------- graphics mode switch in the top bar (the mode itself is handled in js/gfx.js) ---------- */
import { F1, $ } from '../core.js';
import { toast } from './autopilot.js';

const gfx = F1.gfx, gfxBtn = $('#gfx');
function gfxUI() {
  const ultra = gfx.mode === 'ultra';
  gfxBtn.setAttribute('aria-pressed', ultra ? 'true' : 'false');
  gfxBtn.textContent = ultra ? 'Ultra on' : 'Ultra off';
  gfxBtn.disabled = !gfx.supported;
  gfxBtn.title = gfx.supported ? 'Ultra graphics for strong graphics cards; the page reloads' : 'Ultra graphics need a browser with WebGPU';
  if (gfx.note) { toast(gfx.note, 5000); gfx.note = ''; }
}
gfxBtn.addEventListener('click', () => gfx.choose(gfx.mode === 'ultra' ? 'classic' : 'ultra'));
/* the mode can still change to classic while the page checks for a graphics card */
gfx.onMode = gfxUI;
setTimeout(gfxUI);

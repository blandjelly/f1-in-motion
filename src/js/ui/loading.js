/* ---------- the landing page: title, picture of the car and progress, over everything until the page is ready ----------
   The markup is #landing in index.html, shown by the class `loading` that js/gfx.js puts on <html>. The scene reports through F1.loading(text, share): share 0..1 of the
   whole way, or none to say only that it is still at work. Every report restarts the limit after which the page goes on without 3D. */
import { F1, $ } from '../core.js';
import { loaded } from './start-lights.js';

const LIMIT = 20000, page = document.documentElement, meter = $('#landing [role=progressbar]'), behind = [$('header.top'), $('main')];
let share = 0, over = false, limit = setTimeout(() => F1.no3d(), LIMIT);
for (const el of behind) el.inert = true;   /* nothing behind the landing page can be reached with the keyboard */

F1.loading = (text, to = share) => {
  clearTimeout(limit); limit = setTimeout(() => F1.no3d(), LIMIT);
  share = Math.max(share, Math.min(1, to)); const percent = Math.round(share * 100);   /* never back, also when another file turns up */
  $('#landing .what').textContent = text; $('#landing .much').textContent = percent + '%';
  meter.setAttribute('aria-valuenow', percent); meter.style.setProperty('--f', share.toFixed(3));
};
F1.no3d = () => {
  if (F1.ready3d || document.body.classList.contains('no3d')) return;
  if (F1.gfx.mode === 'ultra') { F1.gfx.choose('classic', 'Ultra graphics could not start, so classic graphics are on'); return; }
  document.body.classList.add('no3d'); $('#load').textContent = 'The 3D view could not start in this browser; the live data still runs.';
  F1.onReady();
};
/* last in the frame: by now the garage has taken the place of the page's own text */
export function loadingStep() {
  if (over || !loaded()) return;
  over = true; clearTimeout(limit); page.classList.remove('loading'); for (const el of behind) el.inert = false;
}

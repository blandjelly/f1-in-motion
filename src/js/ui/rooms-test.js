/* ---------- buttons and captions of the test of the garage and the wind tunnel ----------
   Only with ?garage=test; the scene is in scene/rooms.js (F1.rooms). The page's own text stays hidden until the film ends on the grid. */
import { F1, $ } from '../core.js';
import { PLACES, TUNNEL_VIEWS } from '../scene/rooms-film.js';

const on = F1.gfx.garage;
let box, name, text, title, speed, colours, play, seen;
if (on) {
  const style = document.createElement('style');
  style.textContent = `
    body.rooms>*:not(#stage):not(#rooms):not(#load):not(script){visibility:hidden} body.rooms{overflow:hidden}
    #rooms{position:fixed;inset:0;z-index:50;pointer-events:none;color:#fff;font:400 calc(20px*var(--s))/1.42 Barlow,sans-serif;visibility:visible}
    #rooms h1{position:absolute;left:calc(70px*var(--s));bottom:calc(150px*var(--s));margin:0;font:700 calc(104px*var(--s))/.92 "Barlow Condensed",sans-serif;max-width:6em;opacity:0;text-shadow:0 2px 30px #000a}
    #rooms .card{position:absolute;left:calc(70px*var(--s));bottom:calc(120px*var(--s));width:calc(430px*var(--s));opacity:0;transition:opacity .45s;text-shadow:0 1px 12px #000c}
    #rooms .card::before{content:'';position:absolute;z-index:-1;inset:calc(-90px*var(--s)) calc(-160px*var(--s)) calc(-160px*var(--s)) calc(-160px*var(--s));background:radial-gradient(closest-side,#05070dd0,#05070d80 55%,#0000)} #rooms .card.on{opacity:1} #rooms .card h2{margin:0 0 .25em;font:700 calc(40px*var(--s))/1 "Barlow Condensed",sans-serif} #rooms .card p{margin:0}
    #rooms .card b{display:block;margin-top:.5em;font:600 calc(24px*var(--s))/1.25 "Barlow Condensed",sans-serif;font-variant-numeric:tabular-nums}
    #rooms nav{position:absolute;left:0;right:0;bottom:0;padding:calc(12px*var(--s));display:flex;flex-wrap:wrap;gap:calc(6px*var(--s));justify-content:center;align-items:center;pointer-events:auto;background:linear-gradient(#0000,#000c)}
    #rooms button{font:600 calc(15px*var(--s)) "Barlow Condensed",sans-serif;color:#fff;background:#10131cd0;border:1px solid #fff4;border-radius:6px;padding:.45em .8em;cursor:pointer} #rooms button[aria-pressed=true]{background:#e8501c;border-color:#e8501c}
    #rooms label{display:flex;gap:.5em;align-items:center;font-size:calc(14px*var(--s))}`;
  document.head.append(style); document.body.classList.add('rooms');
  box = document.createElement('div'); box.id = 'rooms';
  box.innerHTML = `<h1>Formula 1 in motion</h1><div class="card"><h2></h2><p></p><b></b></div><nav aria-label="Test of the garage and the wind tunnel"><button data-film="0">▶ Film</button>${PLACES.map((p, k) => `<button data-garage="${k}">${k + 1}. ${p.name}</button>`).join('')}<button data-film="56">▶ Tunnel</button>${TUNNEL_VIEWS.map((p, k) => `<button data-tunnel="${k}">${p.name}</button>`).join('')}<label>Air <input type="range" min="0" max="350" value="300"><span>300 km/h</span></label><button data-colours aria-pressed="false">Colours: speed</button></nav>`;
  document.body.append(box);
  title = $('#rooms h1'); name = $('#rooms h2'); text = $('#rooms p'); speed = $('#rooms input'); colours = $('#rooms [data-colours]'); play = $('#rooms .card');
  const set = () => { F1.rooms.target = speed.value / 3.6; speed.nextElementSibling.textContent = speed.value + ' km/h'; };
  speed.addEventListener('input', () => { const r = F1.rooms; if (!r || !F1.ready3d) return; if (r.film || r.on !== 'tunnel') { document.body.classList.add('rooms'); r.show('tunnel', 0); } set(); });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'), r = F1.rooms; if (!b || !r || !F1.ready3d) return;
    document.body.classList.add('rooms');
    if (b.dataset.film) r.play(+b.dataset.film);
    else if (b.dataset.garage) r.show('garage', +b.dataset.garage);
    else if (b.dataset.tunnel) { const was = r.on === 'tunnel'; r.show('tunnel', +b.dataset.tunnel); set(); if (!was) r.speed = r.target; }
    else if ('colours' in b.dataset) r.colours = r.colours > 0.5 ? 0 : 1;
  });
  if (new URLSearchParams(location.search).has('bare')) box.querySelector('nav').hidden = true, box.querySelector('nav').style.display = 'none';
}
/* downforce and drag at v m/s with the wings as on the track, as in sim/physics.js */
const forces = v => { const q = 0.5 * 1.225 * v * v / 9.81; return [q * 3.9, q * 1.32]; };
export function roomsStep() {
  const r = on && F1.rooms; if (!r) return;
  if (r.done) { document.body.classList.remove('rooms'); play.classList.remove('on'); title.style.opacity = 0; seen = null; return; }
  title.style.opacity = r.title;
  const c = r.caption; play.classList.toggle('on', !!(c && c.name) && !r.title);
  if (c && c.name && c !== seen) { seen = c; name.textContent = c.name || ''; text.textContent = c.text || ''; }
  const b = play.querySelector('b'), [down, drag] = forces(r.speed); b.textContent = c && c.air ? `${Math.round(r.speed * 3.6)} km/h · downforce ${Math.round(down / 10) * 10} kg · drag ${Math.round(drag / 10) * 10} kg` : '';
  colours.setAttribute('aria-pressed', r.colours > 0.5);
}

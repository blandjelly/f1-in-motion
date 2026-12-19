import { $ } from '../core.js';

/* ---------- eras ---------- */
const ERAS = [
  [1950, 'First championship race, at Silverstone. Giuseppe Farina wins in an Alfa Romeo 158.', 350],
  [1959, 'Cooper wins with the engine behind the driver; soon every car follows.', 240],
  [1968, 'Wings arrive, and air starts pressing the car into the track.', 420],
  [1978, 'The Lotus 79 turns its whole underside into a wing: ground effect.', 500],
  [1986, 'Turbo peak: qualifying engines estimated at well over 1,200 hp.', 1300],
  [1989, 'Turbos banned; naturally aspirated V8, V10 and V12 engines take over.', 650],
  [2004, 'V10s rev to about 19,000 rpm, setting lap records that stand for years.', 900],
  [2014, '1.6-litre V6 turbo hybrids recover energy from braking and exhaust heat.', 900],
  [2022, 'Ground effect returns, and the Halo (since 2018) guards every cockpit.', 1000],
  [2026, 'Active aero, nearly half the power electric. Kimi Antonelli and Mercedes win the new era\'s first titles.', 1000]
];
$('#eraList').innerHTML = ERAS.map(([y, t, hp]) => `<div class="era"><div class="eh"><b>${y}</b><span>≈${hp.toLocaleString('en-US')} hp</span></div><i style="--w:${(hp / 1300 * 100).toFixed(0)}%"></i><p>${t}</p></div>`).join('');

export { ERAS };

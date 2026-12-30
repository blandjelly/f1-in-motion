import { F1 } from '../core.js';

/* ---------- the weather ----------
   wet: how wet the ground is, rain: how hard it rains, both 0 to 1. For now only ?rain=1 in the address makes it rain, in every chapter, and only the
   ultra picture shows it; the car drives as in the dry. */
const always = new URLSearchParams(location.search).get('rain') === '1';
F1.weather = { wet: always ? 1 : 0, rain: always ? 1 : 0 };

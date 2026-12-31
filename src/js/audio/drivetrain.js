// Turns the simulation's car into what the synthesizer needs: rpm, load, boost and energy recovery.
// Gear, revs and throttle are the ones on the page's dashboard; gear changes get their ignition cut and throttle blip here.
import { GV, aAcc, kD } from '../sim/physics.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* a gearbox: top speed of every gear in km/h, the revs there, the lowest revs while driving, how long the ignition is cut for a gear change (seconds) */
const PAGE = { gears: GV, revs: 11800, low: 5200, cut: 0.035 };

export class Drivetrain {
  constructor() { this.box = PAGE; this.reset({ v: 0, gear: 1, rpm: 4200, thr: 0, mode: 'grid' }); }
  /* another car drives: its gearbox, or none for the page's own */
  use(box) { this.box = box || PAGE; }
  reset(car) {
    this.speed = car.v; this.gear = Math.max(1, car.gear); this.rpm = car.rpm; this.throttle = car.thr;
    this.boost = 0; this.harvest = 0; this.cut = 0; this.blip = 0; this.wait = 0;
  }
  /* the same formula as car.rpm in sim/physics.js, for the gear that is engaged here */
  wheelRpm(g, v) { return Math.max(this.box.low, this.box.revs * v * 3.6 / this.box.gears[g - 1]); }

  /* The dashboard's throttle follows the acceleration, so it drops at a steady 300 km/h, where a real engine still works hard
     against the drag. The sound uses the share of the engine's force that is really needed, if that is more. */
  load(car) {
    if (car.mode === 'grid' || car.brk > 0 || this.box !== PAGE) return car.thr;   /* a ghost knows its own load, see sim/ghost.js */
    const drag = kD * car.v * car.v;
    return clamp((car.aL + drag) / (aAcc(car.v) + drag), car.thr, 1);
  }

  update(dt, car) {
    if (dt <= 0) return this;
    this.speed = car.v;
    this.throttle += (this.load(car) - this.throttle) * (1 - Math.exp(-dt / 0.035));

    this.wait -= dt; this.cut -= dt; this.blip -= dt;
    const want = Math.max(1, car.gear);
    const free = car.mode === 'grid' || car.clutch;   /* clutch open: the revs are the driver's, not the wheels' */
    if (free) this.gear = want;
    else if (this.wait <= 0 && want !== this.gear) {   /* one gear at a time */
      if (want > this.gear) { this.gear++; this.cut = this.box.cut; this.wait = 0.16; }
      else { this.gear--; this.blip = 0.075; this.wait = 0.13; }
    }
    const target = free ? car.rpm : this.wheelRpm(this.gear, car.v) * (this.blip > 0 ? 1.04 : 1);
    this.rpm += (target - this.rpm) * (1 - Math.exp(-dt / 0.014));

    const spool = this.throttle * clamp(this.rpm / 10500, 0.3, 1);
    this.boost += (spool - this.boost) * (1 - Math.exp(-dt / (spool > this.boost ? 0.35 : 0.55)));
    /* braking = full recovery; end of a straight, where the electric power fades = some at full throttle */
    this.harvest = car.ers === 'Harvest' ? 1 : car.light ? 0.45 : 0;
    return this;
  }
  get engine() {
    return { rpm: this.rpm, load: this.blip > 0 ? Math.max(0.6, this.throttle) : this.throttle, boost: this.boost,
      harvest: this.harvest, speed: this.speed, cut: this.cut > 0 ? 1 : 0 };
  }
}

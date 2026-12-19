import { BALANCE } from '../../config/balance';
import { MAP, perMap } from '../../maps';
import type { Helicopter } from '../facilities/helicopter';
import { ringPath } from '../traffic/roadGraph';
import type { AirSystem } from '../air/air';
import type { RailwaySystem } from '../rail/railway';
import type { RopewaySystem } from '../rail/ropeway';
import type { SeaSystem } from '../sea/sea';
import type { TrafficSystem, Vehicle } from '../traffic/traffic';

let ring: ReturnType<typeof ringPath>;
perMap(() => { ring = ringPath(MAP.paradeRing); });

/** 勝利パレード。交通の仕組みを使わず、輪になった道の上に隊列を直接置く。 */
export class Parade {
  t = 0;
  private s: number;
  private readonly start: number;
  private readonly line: Vehicle[];
  private readonly floats: Vehicle[];
  finished = false;

  constructor(private readonly traffic: TrafficSystem, service: readonly Vehicle[], private readonly helis: readonly Helicopter[], private readonly sea: SeaSystem | null = null, private readonly air: AirSystem | null = null, private readonly railway: RailwaySystem | null = null, private readonly ropeway: RopewaySystem | null = null) {
    this.floats = MAP.paradeFloats.map((k) => traffic.create(k, 'parade'));
    // 山車のあいだに、働く車をはさむ
    const line: Vehicle[] = [], per = Math.ceil(service.length / this.floats.length) || 1;
    this.floats.forEach((f, i) => { line.push(f, ...service.slice(i * per, (i + 1) * per)); });
    this.line = line;
    for (const v of line) { v.scripted = true; v.parked = false; v.hidden = false; v.priority = true; v.appear = 1; }
    this.start = this.s = ring.length * 0.18;
    for (const h of helis) h.scripted = true;
    sea?.startParade();
    air?.startShow((ring.length * this.laps) / BALANCE.parade.speed);
    railway?.startParade();
    if (ropeway) ropeway.festive = true;
    this.place(0);
  }
  private readonly laps = MAP.paradeLaps ?? 1;
  get lead() { return this.line[0]!; }
  get vehicles(): readonly Vehicle[] { return this.line; }
  get progress() { return (this.s - this.start) / (ring.length * this.laps); }

  private place(ds: number) {
    this.line.forEach((v, i) => this.traffic.placeOn(v, ring, this.s - i * BALANCE.parade.spacing, ds));
    this.helis.forEach((h, i) => {
      const a = this.t * 0.42 + i * 0.55, r = 12, [cx, cz] = MAP.tour;
      h.x = cx + Math.cos(a) * r; h.z = cz + Math.sin(a) * r * 0.75; h.y = 8 + i * 0.7 + Math.sin(this.t * 1.5 + i) * 0.3;
      h.heading = Math.atan2(-Math.sin(a) * r, Math.cos(a) * r * 0.75); h.tilt = 0.14;
    });
  }
  update(dt: number) {
    this.t += dt;
    const ds = BALANCE.parade.speed * Math.min(1, this.t / 2) * dt;
    this.s += ds;
    this.place(ds);
    this.sea?.moveParade(this.progress);
    if (this.progress >= 1 || this.t > BALANCE.parade.maxTime) this.finished = true;
  }
  end() { for (const f of this.floats) this.traffic.remove(f); for (const v of this.line) v.scripted = false; for (const h of this.helis) h.scripted = false; this.sea?.endParade(); this.air?.endShow(); this.railway?.endParade(); this.ropeway?.reset(); }
}
/** 沿道の人の立ち位置。輪の外がわに、等間隔で */
export function roadside(n: number): { x: number; z: number; heading: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const p = ring.sample(((i + 0.5) / n) * ring.length);
    const ox = Math.cos(p.heading), oz = -Math.sin(p.heading);
    return { x: p.x + ox * 1.75, z: p.z + oz * 1.75, heading: Math.atan2(-ox, -oz) };
  });
}

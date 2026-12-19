import { BALANCE } from '../../config/balance';
import type { PersonDef, WorkAct } from '../../maps/types';
import { dampAngle, type Rng } from '../../../utils/math';
import { nearestWalk, onRoad, walkPath, walkPoints, type Pt } from './walkways';

export type PersonState = 'idle' | 'walk' | 'work' | 'down' | 'up' | 'cheer' | 'hide';
export interface Person {
  id: number;
  x: number; y: number; z: number;
  heading: number;
  shirt: string; pants: string; hair: string;
  /** 施設の人なら、施設のidと帽子の色 */
  staff: string | null; hat: string | null;
  home: Pt;
  state: PersonState;
  t: number;
  path: Pt[];
  speed: number;
  gait: number;
  act: WorkAct | null;
  look: Pt | null;
  hop: number;
  /** 受け持っている事件 */
  task: string | null;
  /** 歩き終わったら */
  then: (() => void) | null;
}

/** 街の人。転ぶ・起きる・歩く・働く・喜ぶ。道順は歩道の網から引く。 */
export class PeopleSystem {
  readonly list: Person[] = [];
  /** 街の人ではない、通りすがり（いたずら者）。事件の担当にはならない */
  readonly guests: Person[] = [];
  private timers: { p: Person; t: number; then: () => void }[] = [];
  /** 平和なときは、ぶらぶら散歩する */
  stroll = true;
  onListChange: () => void = () => {};
  /** そこへ踏み出さずに待つか（閉まっている踏切） */
  wait: (x: number, z: number, nx: number, nz: number) => boolean = () => false;
  private nextId = 0;

  constructor(defs: readonly PersonDef[], private readonly rng: Rng) { for (const d of defs) this.add(d); }

  add(d: PersonDef, staff: string | null = null, hat: string | null = null): Person {
    const p = this.make(d, staff, hat);
    this.list.push(p);
    this.onListChange();
    return p;
  }
  addGuest(d: PersonDef, hat: string): Person { const p = this.make(d, null, hat); this.guests.push(p); return p; }
  /** sec 秒後に、その人に何かさせる */
  later(p: Person, sec: number, then: () => void) { this.timers.push({ p, t: sec, then }); }
  release(p: Person) { p.task = null; p.act = null; p.look = null; this.set(p, 'idle'); }
  private make(d: PersonDef, staff: string | null, hat: string | null): Person {
    return {
      id: this.nextId++, x: d.x, y: 0, z: d.z, heading: 0.6, shirt: d.shirt, pants: d.pants, hair: d.hair, staff, hat, home: { x: d.x, z: d.z },
      state: 'idle', t: this.rng.range(0, 6), path: [], speed: 0, gait: 0, act: null, look: null, hop: 0, task: null, then: null,
    };
  }
  get(id: number) { return this.list.find((p) => p.id === id); }

  set(p: Person, state: PersonState) { p.state = state; p.t = 0; }
  fall(p: Person, instant = false) {
    if (p.state === 'down') return;
    p.path = []; p.then = null; p.task = null; p.act = null;
    this.set(p, 'down');
    if (instant) p.t = 9;
  }
  getUp(p: Person) { p.y = 0; this.set(p, 'up'); }
  cheer(p: Person) { if (p.state === 'idle' || p.state === 'work' || p.state === 'walk') { p.path = []; p.then = null; this.set(p, 'cheer'); } }

  walkTo(p: Person, to: Pt, run: boolean, then: (() => void) | null = null) {
    p.path = walkPath(p, to);
    p.speed = run ? BALANCE.people.run : BALANCE.people.walk;
    p.then = then;
    this.set(p, 'walk');
  }
  work(p: Person, act: WorkAct, look: Pt) { p.act = act; p.look = look; this.set(p, 'work'); }
  /** 仕事が終わった */
  free(p: Person) { p.task = null; p.act = null; p.look = null; this.cheer(p); if (p.state !== 'cheer') this.set(p, 'idle'); }
  goHome(p: Person) { if (Math.hypot(p.x - p.home.x, p.z - p.home.z) > 0.6) this.walkTo(p, p.home, false); }

  /** 手があいている人を、近い順に */
  available(x: number, z: number, staffOf: string | null): Person[] {
    const far = (p: Person) => Math.hypot(p.x - x, p.z - z) - (p.staff && p.staff === staffOf ? 6 : 0);
    return this.list.filter((p) => !p.task && (p.state === 'idle' || p.state === 'walk' || p.state === 'cheer') && (!p.staff || p.staff === staffOf))
      .sort((a, b) => far(a) - far(b));
  }
  /** 現場の、歩道がわの立ち位置 */
  static spot(x: number, z: number, reach: number, slot: number, stand?: readonly [number, number]): Pt {
    if (stand) return { x: stand[0] + (slot === 1 ? 0.7 : 0), z: stand[1] + (slot === 2 ? 0.8 : 0) };
    const w = nearestWalk(x, z), d = Math.hypot(w.x - x, w.z - z) || 1;
    const ux = (w.x - x) / d, uz = (w.z - z) / d, side = slot === 0 ? 0 : slot % 2 ? 1 : -1;
    // 海の上など、近づけない場所。いちばん近い道の上に並んで立つ
    if (reach > 50) return { x: w.x - uz * side * 0.95, z: w.z + ux * side * 0.95 };
    return { x: x + ux * reach - uz * side * 0.95, z: z + uz * reach + ux * side * 0.95 };
  }

  /** 車がよける、道路を横切っている人 */
  crossing(): Pt[] { return [...this.list, ...this.guests].filter((p) => p.state === 'walk' && onRoad(p.x, p.z)); }

  update(dt: number) {
    for (const t of this.timers) t.t -= dt;
    const due = this.timers.filter((t) => t.t <= 0);
    if (due.length) { this.timers = this.timers.filter((t) => t.t > 0); for (const t of due) t.then(); }
    for (const p of this.guests) {
      p.t += dt; p.hop = Math.max(0, p.hop - dt * 1.1);
      if (p.state === 'walk') this.move(p, dt);
      else if (p.look) p.heading = dampAngle(p.heading, Math.atan2(p.look.x - p.x, p.look.z - p.z), 8, dt);
    }
    for (const p of this.list) {
      p.t += dt;
      p.hop = Math.max(0, p.hop - dt * 1.1);
      if (p.state === 'walk') this.move(p, dt);
      else if (p.state === 'up' && p.t > 0.7) this.set(p, 'cheer');
      else if (p.state === 'cheer' && p.t > 1.8) { this.set(p, 'idle'); p.t = -this.rng.range(0, 3); }
      else if (p.state === 'work' && p.look) p.heading = dampAngle(p.heading, Math.atan2(p.look.x - p.x, p.look.z - p.z), 8, dt);
      else if (p.state === 'idle' && !p.task && p.t > 5) {
        p.t = -this.rng.range(0, 6);
        if (!this.stroll) continue;
        if (p.staff || this.rng.chance(0.45)) this.goHome(p);
        else {
          const near = walkPoints.filter((w) => Math.hypot(w.x - p.x, w.z - p.z) < 15);
          if (near.length) this.walkTo(p, this.rng.pick(near), false);
        }
      }
    }
  }

  private move(p: Person, dt: number) {
    let left = p.speed * dt;
    const to = p.path[0], far = to ? Math.hypot(to.x - p.x, to.z - p.z) : 0;
    if (to && far > 0.1 && this.wait(p.x, p.z, p.x + ((to.x - p.x) / far) * 0.3, p.z + ((to.z - p.z) / far) * 0.3)) { p.heading = dampAngle(p.heading, Math.atan2(to.x - p.x, to.z - p.z), 12, dt); return; }
    p.gait += left * 3.4;
    while (left > 0 && p.path.length) {
      const n = p.path[0]!, dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz);
      if (d > 0.02) p.heading = dampAngle(p.heading, Math.atan2(dx, dz), 12, dt);
      if (d <= left) { p.x = n.x; p.z = n.z; left -= d; p.path.shift(); } else { p.x += (dx / d) * left; p.z += (dz / d) * left; left = 0; }
    }
    if (!p.path.length) { this.set(p, 'idle'); const f = p.then; p.then = null; f?.(); }
  }
}

import { SHIP_SPECS, type ShipKind, type ShipRole } from '../../config/vehicles';
import type { SeaDef } from '../../maps/types';
import { damp, dampAngle, type Rng } from '../../../utils/math';
import { dirOf, Path, type P2 } from '../traffic/path';
import { Ship } from './ship';

/** 角を2回切り落として、なめらかな航路にする。元の折れ線の内がわを通るので、岸に近づかない */
export function smoothCourse(pts: readonly P2[], closed = false): Path {
  let out = [...pts];
  for (let n = 0; n < 3; n++) {
    const next: P2[] = closed ? [] : [out[0]!];
    const last = closed ? out.length : out.length - 1;
    for (let i = 0; i < last; i++) {
      const a = out[i]!, b = out[(i + 1) % out.length]!;
      next.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    if (!closed) next.push(out[out.length - 1]!);
    out = next;
  }
  if (closed) out.push(out[0]!);
  return new Path(out.filter((p, i) => !i || Math.hypot(p.x - out[i - 1]!.x, p.z - out[i - 1]!.z) > 1e-4));
}

/** ボスなど、船がよけて通る大きなもの */
export interface SeaObstacle { x: number; z: number; radius: number }

/**
 * 海の上の船を全部動かす。一般の船は、決まった向きの輪を回って桟橋に泊まる。
 * 働く船は、航路の点をたどって現場へ行き、桟橋へ帰る。物理演算は使わない。
 */
export class SeaSystem {
  readonly ships: Ship[] = [];
  obstacles: readonly SeaObstacle[] = [];
  /** 浮かべてある小舟など、動かないもの */
  moored: readonly SeaObstacle[] = [];
  onListChange: () => void = () => {};
  /** 桟橋を出る・着く */
  onHorn: (s: Ship) => void = () => {};
  onDock: (s: Ship) => void = () => {};
  private nextId = 1;
  private readonly near = new Map<string, string[]>();
  private parade: { path: Path; line: Ship[]; extra: Ship[] } | null = null;

  constructor(readonly def: SeaDef, private readonly rng: Rng) {
    for (const [a, b] of def.edges) { this.near.set(a, [...(this.near.get(a) ?? []), b]); this.near.set(b, [...(this.near.get(b) ?? []), a]); }
    for (const c of def.ships) {
      const s = this.create(c.kind, 'civil', c.color, c.berth);
      s.wait = this.rng.in(c.wait) * 0.4;
      // はじめから、海のあちこちを走っているように置く
      if (!c.berth || s.id % 2) this.voyage(s, c.start);
    }
  }
  private civil(s: Ship) { return this.def.ships[s.id - 1]!; }

  create(kind: ShipKind, role: ShipRole, color: string, berth: string | null): Ship {
    const s = new Ship(this.nextId++, kind, role, color);
    s.berth = berth;
    this.ships.push(s);
    if (berth) this.park(s);
    this.onListChange();
    return s;
  }
  remove(s: Ship) { const i = this.ships.indexOf(s); if (i >= 0) { this.ships.splice(i, 1); this.onListChange(); } }
  /** 演出なしで桟橋に戻す */
  park(s: Ship) {
    const b = s.berth ? this.def.berths[s.berth]! : null;
    if (b) s.moveTo({ x: b.at[0], z: b.at[1] }, b.heading);
    Object.assign(s, { state: 'dock', path: null, onArrive: null, speed: 0, t: 0, priority: false, goal: null, workAt: null, scripted: false, hidden: false, stuck: 0 });
  }

  // ───────── 水と陸 ─────────

  /** 水の上か。inset は岸からの余裕 */
  inWater(x: number, z: number, inset = 0): boolean {
    return this.def.water.some(([x0, z0, x1, z1]) => x >= x0 + inset && x <= x1 - inset && z >= z0 + inset && z <= z1 - inset);
  }
  /** いちばん近い、船が止まれる水の上 */
  shore(x: number, z: number, inset = 1.5): P2 {
    let best = { x, z, d: Infinity };
    for (const [x0, z0, x1, z1] of this.def.water) {
      const px = Math.min(x1 - inset, Math.max(x0 + inset, x)), pz = Math.min(z1 - inset, Math.max(z0 + inset, z)), d = Math.hypot(px - x, pz - z);
      if (d < best.d) best = { x: px, z: pz, d };
    }
    return { x: best.x, z: best.z };
  }
  /** 船から手が届くか。岸の近くなら、陸の現場も手伝える */
  canReach(x: number, z: number) { const p = this.shore(x, z, 0); return Math.hypot(p.x - x, p.z - z) <= this.def.reach; }
  private clear(a: P2, b: P2) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
    for (let i = 1; i < n; i++) if (!this.inWater(a.x + (b.x - a.x) * (i / n), a.z + (b.z - a.z) * (i / n), 0.5)) return false;
    return true;
  }

  /** まっすぐ行くと、泊まっている船にぶつかるか */
  private blocked(s: Ship, a: P2, b: P2) {
    return this.ships.some((o) => {
      if (o === s || o.state === 'sail') return false;
      const dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a.x + dx * u - o.x, a.z + dz * u - o.z) < o.spec.length * 0.4 + s.spec.width * 0.5;
    });
  }

  // ───────── 航路 ─────────

  private node(id: string): P2 { const n = this.def.nodes[id]; if (!n) throw new Error(`no sea node ${id}`); return { x: n[0], z: n[1] }; }
  /** 桟橋に平行に入って、平行に出るための点 */
  private gates(id: string, len: number) {
    const b = this.def.berths[id]!, d = dirOf(b.heading), at = { x: b.at[0], z: b.at[1] }, k = len * 0.55;
    const pick = (s: number) => { const p = { x: at.x + d.x * k * s, z: at.z + d.z * k * s }; return this.inWater(p.x, p.z, 0.4) ? [p] : []; };
    return { at, before: pick(-1), after: pick(1) };
  }
  /** 一般の船の、次の1回の航海。桟橋を出て、輪を回り、同じ桟橋へ帰る */
  private voyage(s: Ship, from?: number) {
    const c = this.civil(s), ring = this.def.ring, n = ring.length, pts: P2[] = [];
    const mid = (i: number) => { const a = this.node(ring[i % n]!), b = this.node(ring[(i + 1) % n]!); return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; };
    if (!c.berth) {
      const i = from ?? c.start;
      pts.push(mid(i)); for (let k = 1; k <= n; k++) pts.push(this.node(ring[(i + k) % n]!)); pts.push(mid(i));
      const p = smoothCourse(pts);
      if (from !== undefined) s.moveTo(pts[0]!, p.sample(0).heading);
      s.follow(p, () => this.voyage(s));
      return;
    }
    const b = this.def.berths[c.berth]!, g = this.gates(c.berth, s.spec.length);
    let i: number;
    if (from !== undefined) { i = from; pts.push(mid(i)); i++; } else {
      pts.push(g.at, ...g.after, ...b.out.slice(0, -1).map((o) => this.node(o)));
      i = ring.indexOf(b.out[b.out.length - 1]!);
    }
    const goal = ring.indexOf(b.in[0]!), hops = ((goal - i) % n + n) % n + (from === undefined ? Math.max(0, c.laps - 1) * n : 0);
    for (let k = 0; k <= hops; k++) pts.push(this.node(ring[(i + k) % n]!));
    pts.push(...b.in.slice(1).map((o) => this.node(o)), ...g.before, g.at);
    const p = smoothCourse(pts);
    if (from !== undefined) s.moveTo(pts[0]!, p.sample(0).heading);
    s.follow(p, () => { s.state = 'dock'; s.t = 0; s.wait = this.rng.in(c.wait); s.ox = s.oz = 0; this.onDock(s); });
  }

  /** 働く船の道すじ。いまの場所から見通せる点に乗り、いちばん短い道をたどる */
  private course(s: Ship, dest: P2, tail: P2[]): Path {
    const here = { x: s.x, z: s.z }, end = tail[0] ?? dest, pts: P2[] = [here];
    if (Math.hypot(here.x - end.x, here.z - end.z) > 7 || !this.clear(here, end) || this.blocked(s, here, end)) {
      const ids = Object.keys(this.def.nodes);
      const cost = new Map<string, number>(), prev = new Map<string, string>(), done = new Set<string>();
      const seen = (p: P2) => { const v = ids.filter((i) => this.clear(p, this.node(i))); return v.length ? v : ids; };
      for (const i of seen(here)) { const n = this.node(i); cost.set(i, Math.hypot(n.x - here.x, n.z - here.z)); }
      for (;;) {
        let u: string | null = null;
        for (const [i, c] of cost) if (!done.has(i) && (u === null || c < cost.get(u)!)) u = i;
        if (u === null) break;
        done.add(u);
        for (const v of this.near.get(u) ?? []) {
          const a = this.node(u), b = this.node(v), c = cost.get(u)! + Math.hypot(a.x - b.x, a.z - b.z);
          if (c < (cost.get(v) ?? Infinity) - 1e-9) { cost.set(v, c); prev.set(v, u); }
        }
      }
      let best = '', bc = Infinity;
      for (const i of seen(end)) { const n = this.node(i), c = (cost.get(i) ?? Infinity) + Math.hypot(n.x - end.x, n.z - end.z); if (c < bc) { bc = c; best = i; } }
      const mid: P2[] = [];
      for (let i: string | undefined = best; i; i = prev.get(i)) mid.unshift(this.node(i));
      pts.push(...mid);
    }
    pts.push(...tail, dest);
    return smoothCourse(pts.filter((p, i) => !i || i === pts.length - 1 || Math.hypot(p.x - pts[i - 1]!.x, p.z - pts[i - 1]!.z) > 0.2));
  }
  /** 現場へ向かう。陸の現場なら、いちばん近い岸につける */
  dispatch(s: Ship, to: P2, onArrive: () => void) {
    let at = this.shore(to.x, to.z, s.spec.width * 0.5 + 0.3);
    if (Math.hypot(at.x - to.x, at.z - to.z) < 0.5) {
      // 海の上の現場には、ぶつからない手前で止まる
      const dx = s.x - to.x, dz = s.z - to.z, d = Math.hypot(dx, dz) || 1, k = s.spec.length * 0.5 + 1.2;
      at = this.shore(to.x + (dx / d) * k, to.z + (dz / d) * k, 0.9);
    }
    at = this.vacant(s, at);
    s.priority = true;
    s.goal = at;
    s.follow(this.course(s, at, []), () => { s.state = 'hold'; onArrive(); });
  }
  /** 桟橋や、ほかの船の仕事場と重ならない、いちばん近い水の上 */
  private vacant(s: Ship, at: P2): P2 {
    const half = s.spec.length / 2, taken: { x: number; z: number; h: number; l: number; w: number }[] = [];
    for (const o of this.ships) {
      if (o === s) continue;
      const b = o.berth && this.def.berths[o.berth];
      if (b) taken.push({ x: b.at[0], z: b.at[1], h: b.heading, l: o.spec.length / 2, w: o.spec.width / 2 });
      if (o.goal) taken.push({ x: o.goal.x, z: o.goal.z, h: 0, l: o.spec.length / 2, w: o.spec.length / 2 });
    }
    for (const o of this.moored) taken.push({ x: o.x, z: o.z, h: 0, l: o.radius, w: o.radius });
    const free = (p: P2) => this.inWater(p.x, p.z, s.spec.width * 0.5) && taken.every((t) => {
      const dx = p.x - t.x, dz = p.z - t.z, f = dirOf(t.h), a = Math.abs(dx * f.x + dz * f.z), r = Math.abs(dx * f.z - dz * f.x);
      return a > t.l + half * 0.8 || r > t.w + half * 0.8;
    });
    if (free(at)) return at;
    for (let r = 0.75; r < 6; r += 0.75) for (let i = 0; i < 16; i++) {
      const p = { x: at.x + Math.sin(i * Math.PI / 8) * r, z: at.z + Math.cos(i * Math.PI / 8) * r };
      if (free(p)) return p;
    }
    return at;
  }
  goHome(s: Ship, onArrive: () => void) {
    const g = this.gates(s.berth!, s.spec.length);
    s.priority = false; s.goal = null;
    s.follow(this.course(s, g.at, g.before), () => { this.park(s); onArrive(); });
  }

  // ───────── 更新 ─────────

  update(dt: number) {
    for (const s of this.ships) {
      s.t += dt; s.hop = Math.max(0, s.hop - dt * 1.4); s.boost = Math.max(0, s.boost - dt); s.ghost = Math.max(0, s.ghost - dt); s.appear = Math.min(1, s.appear + dt * 0.8);
      if (s.scripted || s.hidden) continue;
      if (s.state === 'dock') {
        s.speed = damp(s.speed, 0, 4, dt);
        const b = s.berth && this.def.berths[s.berth];
        if (b) { s.x = damp(s.x, b.at[0], 2, dt); s.z = damp(s.z, b.at[1], 2, dt); s.heading = dampAngle(s.heading, b.heading, 1.6, dt); }
        if (s.role === 'civil' && s.berth && !s.frozen && s.t > s.wait && this.mayLeave(s)) { this.voyage(s); this.onHorn(s); }
        continue;
      }
      if (s.state === 'hold') {
        s.speed = damp(s.speed, 0, 3, dt);
        if (s.workAt) s.heading = dampAngle(s.heading, Math.atan2(s.workAt.x - s.x, s.workAt.z - s.z) + (s.kind === 'craneship' ? Math.PI / 2 : 0.35), 0.9, dt);
        continue;
      }
      if (s.frozen) { s.speed = damp(s.speed, 0, 2, dt); continue; }
      const limit = this.limit(s);
      if (limit < 0.1) s.stuck += dt; else s.stuck = 0;
      // にらみ合いになったら、少しのあいだ気にせず通りぬける
      if (s.stuck > 7) { s.ghost = 5; s.stuck = 0; }
      this.avoid(s, dt);
      s.advance(dt, limit);
    }
  }
  private mayLeave(s: Ship) {
    const b = this.def.berths[s.berth!]!, o = this.node(b.out[0]!);
    return this.ships.every((x) => x === s || x.hidden || x.state === 'dock' || Math.hypot(x.x - o.x, x.z - o.z) > 4.5)
      && this.obstacles.every((x) => Math.hypot(x.x - b.at[0], x.z - b.at[1]) > x.radius + 5);
  }
  /** 前がつまっていたら、ゆっくりになる。働く船には、一般の船が道をゆずる */
  private limit(s: Ship): number {
    let max = s.cruise * (s.boost > 0 ? 1.4 : 1);
    if (s.ghost > 0) return max;
    const f = dirOf(s.heading);
    for (const o of this.ships) {
      if (o === s || o.hidden || o.state === 'dock') continue;
      const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz);
      if (d > 11) continue;
      const soft = s.priority && !o.priority;
      if (o.priority && !s.priority && d < s.radius + o.radius + 2.2) return 0;
      const a = dx * f.x + dz * f.z, l = Math.abs(dx * f.z - dz * f.x), gap = a - (s.spec.length + o.spec.length) / 2;
      if (a <= 0 || l > (s.spec.width + o.spec.width) / 2 + 0.3) continue;
      if (Math.cos(o.heading - s.heading) < -0.3 && s.id < o.id) continue;
      // 働く船は止まらないが、よける間をとるためにゆっくりになる
      max = Math.min(max, Math.max(soft ? s.cruise * 0.35 : 0, (gap - 0.8) * 0.8));
    }
    for (const o of this.obstacles) {
      const dx = o.x - s.x, dz = o.z - s.z, a = dx * f.x + dz * f.z, l = Math.abs(dx * f.z - dz * f.x);
      if (s.role === 'civil' && a > 0 && l < o.radius + 0.4) max = Math.min(max, Math.max(0, (a - o.radius - s.spec.length / 2 - 1) * 0.7));
    }
    return max;
  }
  /** すれ違うとき、ふわっと横へよける。岸へは寄らない */
  private avoid(s: Ship, dt: number) {
    let px = 0, pz = 0;
    const push = (x: number, z: number, r: number) => {
      const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz) || 1, k = r - d;
      if (k > 0) { px += (dx / d) * k; pz += (dz / d) * k; }
    };
    for (const o of this.ships) if (o !== s && !o.hidden) push(o.x, o.z, (s.radius + o.radius) * 1.5);
    for (const o of [...this.obstacles, ...this.moored]) push(o.x, o.z, o.radius + s.radius);
    const len = Math.hypot(px, pz), cap = 3.4;
    if (len > cap) { px *= cap / len; pz *= cap / len; }
    // 桟橋の近くでは、ずれを消して、まっすぐ着ける
    const left = s.path ? s.path.length - s.s : 0, k = Math.min(1, left / 4);
    const bx = s.x - s.ox, bz = s.z - s.oz;
    // 岸に寄りすぎるときは、入る分だけよける
    for (let n = 0; n < 3 && !this.inWater(bx + px, bz + pz, s.spec.width * 0.5); n++) { px *= 0.5; pz *= 0.5; if (n === 2) { px = 0; pz = 0; } }
    s.ox = damp(s.ox, px * k, 3, dt); s.oz = damp(s.oz, pz * k, 3, dt);
    for (let n = 0; n < 8 && !this.inWater(bx + s.ox, bz + s.oz, s.spec.width * 0.3); n++) { s.ox *= 0.93; s.oz *= 0.93; }
  }
  /** 襲来のあと。港が直るにつれて、止まっていた船が動きだす */
  freeze(life: number | null) {
    const list = this.ships.filter((s) => s.role === 'civil');
    list.forEach((s, i) => { const stop = life !== null && life * 1.6 <= (i + 0.5) / list.length; if (s.frozen && !stop) s.hop = 1; s.frozen = stop; });
  }

  // ───────── 海上パレード ─────────

  startParade() {
    const extra = this.def.paradeShips.map((k) => this.create(k, 'parade', '#ffffff', null));
    const service = this.ships.filter((s) => s.role === 'service'), line: Ship[] = [], per = Math.ceil(service.length / (extra.length || 1)) || 1;
    extra.forEach((e, i) => line.push(e, ...service.slice(i * per, (i + 1) * per)));
    for (const s of this.ships) { s.scripted = line.includes(s); s.hidden = !s.scripted; s.path = null; s.onArrive = null; s.workAt = null; s.ox = s.oz = 0; s.appear = 1; }
    this.parade = { path: smoothCourse(this.def.ring.map((n) => this.node(n)), true), line, extra };
    this.moveParade(0);
  }
  get paradeLine(): readonly Ship[] { return this.parade?.line ?? []; }
  moveParade(u: number) {
    const p = this.parade;
    if (!p) return;
    const L = p.path.length, gap = Math.min(7.2, L / (p.line.length + 1));
    p.line.forEach((s, i) => {
      const at = (d: number) => p.path.sample((((u * L + L * 0.55 - i * gap + d) % L) + L) % L), a = at(s.spec.length * 0.3), b = at(-s.spec.length * 0.3);
      s.x = (a.x + b.x) / 2; s.z = (a.z + b.z) / 2; s.heading = Math.atan2(a.x - b.x, a.z - b.z); s.speed = 1.9;
    });
  }
  endParade() {
    if (!this.parade) return;
    const extra = this.parade.extra;
    this.parade = null;
    for (const e of extra) this.remove(e);
    for (const s of this.ships) { s.scripted = false; s.hidden = false; }
    this.reset();
  }
  /** 全部の船を、ふだんの位置に戻す */
  reset() {
    for (const s of this.ships) {
      if (s.berth) this.park(s);
      if (s.role === 'civil') { s.frozen = false; s.hidden = false; s.scripted = false; s.wait = s.berth ? this.rng.in(this.civil(s).wait) * 0.5 : 0; if (!s.berth) this.voyage(s, this.civil(s).start); }
    }
  }
}
export { SHIP_SPECS };

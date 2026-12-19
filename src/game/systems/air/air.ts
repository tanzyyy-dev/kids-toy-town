import { AIRCRAFT_SPECS, type AircraftKind } from '../../config/vehicles';
import type { AirDef, AirPoint } from '../../maps/types';
import { clamp01, damp, dampAngle, type Rng } from '../../../utils/math';
import { dirOf } from '../traffic/path';
import { Aircraft, type AirRole } from './aircraft';
import { Course, type P3 } from './course';
import { AirShow } from './show';
import { Squad } from './squad';

export interface AirBlock { x: number; z: number; radius: number }
/** 外から毎回わたす、空港のようす */
export interface AirField {
  /** 滑走路と誘導路が使えるか（ひび・落とし物・小鳥） */
  runway: boolean; taxi: boolean;
  /** 管制の設備がそろっているか。なくても手旗で動くが、間隔があく */
  control: boolean;
  /** 管制の施設のレベル。育つと、間隔が短くなる */
  level: number;
  /** 地面にいる車や人。飛行機が止まって待つ */
  blocks: readonly AirBlock[];
}
export type AirNews = 'push' | 'takeoff' | 'landing' | 'touch' | 'around' | 'reopen';

const at = ([x, y, z]: AirPoint): P3 => ({ x, y, z });
const TAXI = 3.3;

/**
 * 空港の飛行機を全部動かす。滑走路は1機ずつ予約して使い、駐機場も着陸の前に予約する。
 * 誘導路は一方通行なので、向かい合って動けなくなることがない。操縦も管制も、すべて自動。
 */
export class AirSystem {
  readonly planes: Aircraft[] = [];
  /** 滑走路を使っている飛行機と、降りてくる飛行機 */
  runway: number | null = null;
  lander: number | null = null;
  field: AirField = { runway: true, taxi: true, control: true, level: 0, blocks: [] };
  /** 襲来中は、だれも飛ばない */
  evacuated = false;
  show: AirShow | null = null;
  /** 再戦のあいだだけの編隊 */
  squad: Squad | null = null;
  onListChange: () => void = () => {};
  onNews: (n: AirNews, a: Aircraft) => void = () => {};
  /** 止まっていた空港で、最初に飛び立つ1機を知らせる */
  private closed = false;
  private life: number | null = null;
  private gap = 0;
  private nextId = 0;

  constructor(readonly def: AirDef, private readonly rng: Rng, calm: boolean) {
    for (const p of def.planes) this.create(p.kind, 'civil', p.color);
    this.reset(calm);
  }
  create(kind: AircraftKind, role: AirRole, color: string): Aircraft {
    const a = new Aircraft(this.nextId++, kind, role, color);
    this.planes.push(a); this.onListChange();
    return a;
  }
  remove(a: Aircraft) { const i = this.planes.indexOf(a); if (i >= 0) { this.planes.splice(i, 1); this.onListChange(); } }
  get civil() { return this.planes.filter((a) => a.role === 'civil'); }
  get(id: number) { return this.planes.find((a) => a.id === id); }

  // ───────── 場所 ─────────

  private inRunway(x: number, z: number, pad = 0) { const [x0, z0, x1, z1] = this.def.runway; return x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad; }
  /** 滑走路と誘導路の上か。仕事の終わった人は、ここに立ち止まらない */
  onField(x: number, z: number) { return this.inRunway(x, z, 0.8) || (Math.abs(z - this.def.taxi) < 1.9 && x > this.def.runway[0] && x < this.def.runway[2]); }
  /** 飛行機が走っていて、いま事件を起こすと危ない場所か */
  busyNear(x: number, z: number) {
    if (this.inRunway(x, z, 0.5) && (this.runway !== null || this.lander !== null)) return true;
    return this.planes.some((a) => a.rolling && Math.hypot(a.x - x, a.z - z) < 7);
  }
  /** 使われていない駐機場。大きな飛行機は、大きな場所だけ */
  private vacant(a: Aircraft): number | null {
    const ok = this.def.stands.flatMap((s, i) => ((a.spec.size === 'S' || s.size === 'L') && !this.planes.some((b) => b !== a && b.stand === i) ? [i] : []));
    // 小さな飛行機は、小さな場所から使う
    ok.sort((p, q) => Number(a.spec.size === 'S' && this.def.stands[p]!.size === 'L') - Number(a.spec.size === 'S' && this.def.stands[q]!.size === 'L'));
    return ok[0] ?? null;
  }
  standAt(a: Aircraft): { x: number; z: number } { const s = this.def.stands[a.stand ?? a.id] ?? this.def.stands[0]!; return { x: s.at[0], z: s.at[1] }; }

  // ───────── 並べる ─────────

  private park(a: Aircraft, stand: number, wait: number) {
    const s = this.def.stands[stand]!;
    Object.assign(a, { x: s.at[0], y: 0, z: s.at[1], heading: s.heading, pitch: 0, roll: 0, speed: 0, s: 0, course: null, back: false, stand, gear: 1, hidden: false, smoke: false, ghost: 0, wait });
    a.set('SERVICING');
  }
  /** 全部の飛行機を、決まった位置に置き直す。calm なら全機が駐機、そうでなければ、飛んでいるところから始める */
  reset(calm: boolean) {
    this.endSquad();
    this.runway = this.lander = null; this.evacuated = false; this.gap = 0; this.closed = calm;
    this.civil.forEach((a, i) => { a.broken = false; this.park(a, i, calm ? 4 + i * 2.5 : 20 + i * 3); });
    const [first, , third, , fifth] = this.civil;
    if (calm || !first || !third) return;
    // 1機目は滑走路から飛び立つところ、3機目は降りてくるところ、5機目は誘導路を走っているところ
    this.depart(first); first.s = first.mark.roll; first.place(first.course!.sample(first.s)); first.set('TAKEOFF');
    this.descend(third, third.stand!); this.lander = third.id; third.s = Math.max(0, third.mark.gate - 12); third.place(third.course!.sample(third.s)); third.speed = third.spec.speed; third.gear = 0;
    if (fifth) { this.arrive(fifth, fifth.stand!); fifth.place(fifth.course!.sample(0)); }
  }

  // ───────── 道 ─────────

  private depart(a: Aircraft) {
    const c = Course.through(this.def.climb.map(at));
    a.follow(c, 'LINEUP');
    const z = (this.def.runway[1] + this.def.runway[3]) / 2, line = c.find((p) => Math.abs(p.z - z) < 0.15);
    a.mark = { roll: line, gate: 0, touch: 0, exit: c.length };
    this.runway = a.id;
  }
  private descend(a: Aircraft, stand: number) {
    const s = this.def.stands[stand]!, c = Course.through([...this.def.approach.map(at), ...this.def.pull.map(([dx, z]) => ({ x: s.at[0] + dx, y: 0, z })), { x: s.at[0], y: 0, z: s.at[1] }]);
    a.follow(c, 'APPROACH'); a.stand = stand; this.land(a, c);
  }
  private land(a: Aircraft, c: Course) {
    const far = this.def.gate, gate = c.find((p) => p.x > far), touch = c.find((p) => p.y < 0.02, gate);
    a.mark = { roll: 0, gate: c.find((p) => p.x < far, gate), touch, exit: c.find((p) => p.z < this.def.runway[1] - 0.6, touch) };
  }
  /** 誘導路の西のはしから、駐機場へ */
  private arrive(a: Aircraft, stand: number) {
    const s = this.def.stands[stand]!, x = this.def.runway[0] + 3;
    a.stand = stand;
    a.follow(Course.through([{ x, y: 0, z: this.def.taxi }, ...this.def.pull.map(([dx, z]) => ({ x: s.at[0] + dx, y: 0, z })), { x: s.at[0], y: 0, z: s.at[1] }]), 'TAXI_IN');
  }
  private pushback(a: Aircraft) {
    const s = this.def.stands[a.stand!]!;
    a.follow(Course.through([{ x: s.at[0], y: 0, z: s.at[1] }, ...this.def.push.map(([dx, z]) => ({ x: s.at[0] + dx, y: 0, z }))]), 'PUSHBACK', true);
    this.onNews('push', a);
  }
  /** 着陸をやめて、滑走路の上を通りすぎ、もう一度空をまわる */
  private around(a: Aircraft) {
    const f = dirOf(a.heading), y = Math.max(a.y, 3), rest = this.def.climb.slice(this.def.rejoin).map(at).filter((p) => p.x < a.x - 12 || p.y > 11);
    this.release(a); a.stand = null;
    a.follow(Course.through([{ x: a.x, y: a.y, z: a.z }, { x: a.x + f.x * 5, y: y + 0.6, z: a.z + f.z * 5 }, ...rest]), 'CLIMB');
    this.onNews('around', a);
  }
  private release(a: Aircraft) { if (this.runway === a.id) this.runway = null; if (this.lander === a.id) this.lander = null; }

  // ───────── 予約 ─────────

  /** 復興のあいだは、街が直った分だけ、飛べる飛行機がふえる */
  private allowed(a: Aircraft) { const n = this.civil.length; return !this.evacuated && !a.broken && (this.life === null || this.life * 1.6 > (this.civil.indexOf(a) + 0.5) / n); }
  private runwayBusy() { return this.field.blocks.some((b) => this.inRunway(b.x, b.z, 0.4)); }
  /** 誘導路がこわれて、滑走路の出口（西のはし）に止まったままの飛行機がいるか */
  private exitBlocked() { return !this.field.taxi && this.planes.some((b) => (b.state === 'TAXI_OUT' || b.state === 'PUSHBACK') && b.x < this.def.runway[0] + 10); }
  /** 駐機場のうしろの誘導路が空いていて、押し出してよいか */
  private mayPush(a: Aircraft) {
    if (!this.field.runway || !this.field.taxi || !this.allowed(a)) return false;
    const x = this.def.stands[a.stand!]!.at[0];
    if (this.planes.filter((b) => b.state === 'TAXI_OUT' || b.state === 'HOLD' || b.state === 'PUSHBACK').length >= 2) return false;
    // 誘導路は東向きの一方通行。西から来る飛行機が通りすぎるまで、押し出さない（向かい合って動けなくなるのを防ぐ）
    const coming = (b: Aircraft) => {
      if (b === a || b.hidden || b.parked) return false;
      // 滑走路の手前で待つ機も、押し出す先に尾が届くうちは待つ
      if (b.state === 'TAXI_OUT' || b.state === 'HOLD' || b.state === 'PUSHBACK' || b.state === 'RETREAT' || (b.state === 'LINEUP' && b.z < this.def.taxi + 1)) return b.x < x + 5.5;
      const inbound = b.state === 'TAXI_IN' || b.state === 'LANDING' || (b.state === 'APPROACH' && this.runway === b.id);
      return inbound && b.stand !== null && this.def.stands[b.stand]!.at[0] > x - 10 && (b.state !== 'TAXI_IN' || b.x < x + 5.5);
    };
    return !this.planes.some(coming)
      && this.field.blocks.every((b) => Math.abs(b.x - x) > 2.6 || b.z < this.def.stands[a.stand!]!.at[1] || b.z > this.def.taxi + 1);
  }
  private mayTakeoff() { return !this.evacuated && this.field.runway && this.runway === null && this.lander === null && this.gap <= 0 && !this.runwayBusy(); }
  private mayLand(a: Aircraft): number | null {
    if (this.evacuated || !this.field.runway || !this.field.taxi || this.lander !== null) return null;
    // 滑走路の手前で長く待っている飛行機があれば、先に飛ばす
    if (this.planes.some((b) => b.state === 'HOLD' && b.t > 11)) return null;
    return this.vacant(a);
  }

  // ───────── 更新 ─────────

  update(dt: number) {
    this.gap -= dt;
    for (const a of this.planes) {
      a.t += dt; a.hop = Math.max(0, a.hop - dt * 1.4); a.ghost = Math.max(0, a.ghost - dt);
      const run = a.state === 'SHOW' || (!a.parked && a.state !== 'AWAY') || (a.state === 'PARKED' && a.t < 1);
      a.spin = damp(a.spin, run ? 1 : 0, 1.8, dt); a.prop += a.spin * 15 * dt;
      a.gear = damp(a.gear, a.y > 2.4 && a.state !== 'APPROACH' || (a.state === 'APPROACH' && a.s < a.mark.gate) ? 0 : 1, 3, dt);
      if (a.state !== 'SHOW') this.step(a, dt);
    }
    this.show?.update(dt);
  }

  private step(a: Aircraft, dt: number) {
    switch (a.state) {
      case 'SERVICING': if (a.t > a.wait && !this.evacuated && !a.broken) a.set('PARKED'); a.speed = 0; return;
      case 'PARKED': if (a.t > 1 && this.mayPush(a)) this.pushback(a); a.speed = 0; return;
      case 'AWAY': this.comeBack(a); return;
      case 'HOLD':
        a.speed = damp(a.speed, 0, 5, dt);
        if (this.mayTakeoff()) { this.depart(a); this.gap = (this.field.control ? 2.6 - this.field.level * 0.4 : 8); }
        return;
    }
    const c = a.course!, ground = !a.flying, left = c.length - a.s;
    let want = a.spec.speed, accel = 2.6, brake = 3;
    if (ground) {
      const fast = a.state === 'TAKEOFF' || (a.state === 'LANDING' && a.s < a.mark.exit);
      if (a.state === 'LANDING') { const d = Math.max(0, a.mark.exit - a.s); want = Math.min(want, Math.sqrt(TAXI * TAXI * 0.85 + 1.7 * d)); if (d > 4 && this.exitBlocked()) want = Math.min(want, Math.sqrt(4 * Math.max(0, d - 7))); } else if (a.state !== 'TAKEOFF') want = a.back ? 1.8 + Math.min(1, this.field.level * 0.2) : a.state === 'RETREAT' ? 5 : TAXI;
      accel = a.state === 'TAKEOFF' ? 2.5 : 2; brake = 4;
      if (a.state !== 'TAKEOFF' && a.state !== 'LANDING' && a.state !== 'LINEUP') want = Math.min(want, 0.35 + Math.sqrt(1.5 * left));
      if (!fast) want = Math.min(want, this.limit(a)); else a.behind = null;
      // 順番を待っているだけの機は、動けないとは数えない。数えると、列の前の機を通りぬけてしまう
      if (want < 0.15 && !this.waiting(a)) a.stuck += dt; else a.stuck = 0;
      if (a.stuck > 8) { a.stuck = 0; a.ghost = 3; a.pass = a.behind; }
    } else {
      // 空では、前の飛行機に近づきすぎないように、ゆっくりになる
      for (const b of this.planes) if (b !== a && b.flying && !b.hidden && b.state !== 'SHOW') {
        const f = dirOf(a.heading), dx = b.x - a.x, dz = b.z - a.z, ahead = dx * f.x + dz * f.z;
        if (ahead > 0 && ahead < 13 && Math.abs(dx * f.z - dz * f.x) < 4 && Math.abs(b.y - a.y) < 2.5) want = Math.min(want, a.spec.speed * (ahead < 7 ? 0.45 : 0.75));
      }
    }
    a.speed = want > a.speed ? Math.min(want, a.speed + accel * dt) : Math.max(want, a.speed - brake * dt);
    a.advance(a.speed * dt, dt);
    this.progress(a);
  }

  /** 道の目印を通ったら、次の状態へ */
  private progress(a: Aircraft) {
    const c = a.course!, end = a.s >= c.length - 0.03;
    switch (a.state) {
      case 'PUSHBACK':
        if (end) { const h = this.def.hold; a.follow(Course.through([{ x: a.x, y: 0, z: a.z }, { x: (a.x + h[0]) / 2, y: 0, z: h[2] }, at(h)]), 'TAXI_OUT'); a.speed = 0; }
        break;
      case 'TAXI_OUT': if (end) a.set('HOLD'); break;
      case 'LINEUP':
        if (a.s >= a.mark.roll) { a.set('TAKEOFF'); this.onNews('takeoff', a); if (this.closed) { this.closed = false; this.onNews('reopen', a); } }
        break;
      case 'TAKEOFF': if (a.y > 1.8) { this.release(a); a.stand = null; if (this.evacuated) this.leave(a); else a.set('CLIMB'); } break;
      case 'CLIMB': case 'CRUISE': {
        if (a.state === 'CLIMB' && a.y > 11) a.set('CRUISE');
        if (!end) break;
        const stand = this.mayLand(a);
        if (stand === null) { const w = Course.through(this.def.wait.map(at)); a.course = w; a.s = 0; break; }
        this.lander = a.id; this.descend(a, stand); a.gear = 0;
        break;
      }
      case 'APPROACH': {
        const held = this.runway === a.id;
        if (!held && a.s >= a.mark.gate) { if (this.runway !== null || !this.field.runway || this.runwayBusy() || this.exitBlocked()) { this.around(a); break; } this.runway = a.id; this.onNews('landing', a); }
        if (held && a.y > 1.4 && (!this.field.runway || this.runwayBusy() || this.exitBlocked())) { this.around(a); break; }
        if (a.s >= a.mark.touch) { a.set('LANDING'); if (this.closed) this.closed = false; this.onNews('touch', a); }
        break;
      }
      case 'LANDING': if (a.s >= a.mark.exit) { this.release(a); this.gap = 0.6; a.set('TAXI_IN'); } break;
      case 'TAXI_IN': case 'RETREAT': if (end) this.settle(a); break;
      case 'LEAVE': if (end) { a.set('AWAY'); a.hidden = true; a.stand = null; a.course = null; } break;
    }
  }
  private settle(a: Aircraft) { this.park(a, a.stand!, this.rng.in(this.def.planes[this.civil.indexOf(a)]?.wait ?? [14, 20])); if (this.evacuated) a.wait = 3; }

  /** 滑走路の順番か、誘導路の修理を待つ列にいるか。前の機を順にたどって確かめる */
  private waiting(a: Aircraft): boolean {
    if (!this.field.taxi && a.state === 'TAXI_OUT') return true;
    let b = a.behind;
    for (let n = 0; b && n < this.planes.length; n++) {
      if (b.state === 'HOLD' || b.state === 'LINEUP' || (!this.field.taxi && b.state === 'TAXI_OUT')) return true;
      b = b.behind;
    }
    return false;
  }
  /** 進む先に、ほかの飛行機・車・人がいたら、手前で止まる。動けなくなったときの通りぬけは、その相手だけ */
  private limit(a: Aircraft): number {
    const f = dirOf(a.heading + (a.back ? Math.PI : 0)), half = a.spec.length / 2;
    let max = Infinity;
    const stop = (x: number, z: number, r: number, side: number) => {
      const dx = x - a.x, dz = z - a.z, d = dx * f.x + dz * f.z;
      if (d <= 0 || Math.abs(dx * f.z - dz * f.x) >= side) return false;
      const v = Math.max(0, (d - half - r - 0.5) * 1.6);
      if (v >= max) return false;
      max = v; return true;
    };
    a.behind = null;
    for (const b of this.planes) if (b !== a && !b.hidden && !b.flying && !(a.ghost > 0 && b === a.pass) && stop(b.x, b.z, b.spec.length / 2, b.parked ? 1.9 : 2.9)) a.behind = b;
    if (a.ghost <= 0) for (const b of this.field.blocks) if (Math.abs(b.x - a.x) < 8 && Math.abs(b.z - a.z) < 8 && stop(b.x, b.z, b.radius, 1.1 + b.radius * 0.5)) a.behind = null;
    if (!this.field.taxi && a.state === 'TAXI_OUT') return 0;
    return max;
  }

  // ───────── 襲来と復興 ─────────

  private leave(a: Aircraft) {
    const f = dirOf(a.heading);
    this.release(a); a.stand = null;
    a.follow(Course.through([{ x: a.x, y: a.y, z: a.z }, { x: a.x + f.x * 12, y: Math.max(a.y + 3, 6), z: a.z + f.z * 12 }, { x: a.x + f.x * 24, y: 13, z: a.z + f.z * 24 - 8 }, ...this.def.away.map(at)]), 'LEAVE');
  }
  /** みんな、安全なところへ。飛んでいる飛行機は遠くの空へ、地面の飛行機は駐機場へ */
  evacuate() {
    this.evacuated = true; this.closed = true;
    for (const a of this.planes) {
      if (a.parked) { if (a.state === 'PARKED') a.set('SERVICING'); a.wait = 3; continue; }
      if (a.flying && a.state !== 'LEAVE') { this.leave(a); continue; }
      if (a.state === 'PUSHBACK' || a.state === 'TAXI_OUT' || a.state === 'HOLD' || (a.state === 'LINEUP' && a.z < this.def.runway[1])) {
        const s = this.def.stands[a.stand!]!, back = a.state === 'PUSHBACK';
        this.release(a);
        // その場でくるっと回って、自分の場所へ帰る
        a.follow(Course.through(back ? [{ x: a.x, y: 0, z: a.z }, { x: s.at[0], y: 0, z: s.at[1] + 2.4 }, { x: s.at[0], y: 0, z: s.at[1] }]
          : [{ x: a.x, y: 0, z: a.z }, { x: Math.max(s.at[0], a.x - 3), y: 0, z: this.def.taxi }, { x: s.at[0] + 0.6, y: 0, z: this.def.taxi }, { x: s.at[0], y: 0, z: this.def.taxi - 2.2 }, { x: s.at[0], y: 0, z: s.at[1] }]), 'RETREAT');
      } else if (a.state === 'TAXI_IN') a.set('RETREAT');
      // 離陸の途中と、着陸した直後は、そのまま走りきる
    }
  }
  /** 襲来が終わった。地面に残っている飛行機は、駐機場に落ち着く */
  calmDown() {
    this.evacuated = false; this.closed = true;
    for (const a of this.planes) if (!a.parked && a.state !== 'AWAY') { if (a.flying) { this.release(a); a.stand = null; a.set('AWAY'); a.hidden = true; a.course = null; } else if (a.stand !== null) { this.release(a); this.park(a, a.stand, 3); } }
  }
  /** 空が開いたら、遠くの空から1機ずつ戻ってくる */
  private comeBack(a: Aircraft) {
    if (!this.allowed(a) || a.t < 3) return;
    const stand = this.mayLand(a);
    if (stand === null || this.runway !== null) return;
    const s = this.def.stands[stand]!, i = this.def.approach.findIndex((p) => p[0] >= this.def.gate);
    const c = Course.through([...this.def.inbound.map(at), ...this.def.approach.slice(i).map(at), ...this.def.pull.map(([dx, z]) => ({ x: s.at[0] + dx, y: 0, z })), { x: s.at[0], y: 0, z: s.at[1] }]);
    this.lander = a.id; a.hidden = false; a.gear = 0; a.speed = a.spec.speed;
    a.follow(c, 'APPROACH'); a.stand = stand;
    const touch = c.find((p) => p.y < 0.02), far = this.def.gate;
    a.mark = { roll: 0, gate: Math.max(0, c.find((p) => p.x < far)), touch, exit: c.find((p) => p.z < this.def.runway[1] - 0.6, touch) };
    a.place(c.sample(0));
  }
  freeze(life: number | null) { this.life = life; if (life !== null && life < 1 && !this.field.runway) this.closed = true; }

  /** その飛行機をこわれた状態にする。空にいたら、駐機場に置き直す */
  breakDown(id: number, instant: boolean) {
    const a = this.get(id);
    if (!a) return;
    if (!a.parked) { this.release(a); const free = a.stand ?? this.vacant(a); if (free === null) return; this.park(a, free, 3); }
    a.broken = true; if (!instant) a.hop = 1;
  }
  repair(id: number) { const a = this.get(id); if (a) { a.broken = false; a.hop = 1; a.wait = 2.5; a.set('SERVICING'); } }

  // ───────── 航空ショー ─────────

  startShow(length: number) { this.endShow(); this.show = new AirShow(this, length); }
  startSquad() { this.endSquad(); this.squad = new Squad(this); }
  endSquad() { this.squad?.remove(); this.squad = null; }
  endShow() { if (!this.show) return; this.show.end(); this.show = null; this.reset(false); }
  /** 見た目のための、駐機中の世話の進みぐあい 0〜1 */
  service(a: Aircraft) { return a.state === 'SERVICING' ? clamp01(a.t / Math.max(1, a.wait)) : a.state === 'PARKED' ? 1 : 0; }
  face(a: Aircraft, heading: number, dt: number) { a.heading = dampAngle(a.heading, heading, 4, dt); }
}
export { AIRCRAFT_SPECS };

import { BALANCE } from '../../config/balance';
import { RAIL_SPECS, TRAIN_SPECS, type RailKind, type TrainKind } from '../../config/vehicles';
import type { RailPoint, RailwayDef } from '../../maps/types';
import { clamp01, damp } from '../../../utils/math';
import type { Course } from '../air/course';
import { loopOf, nearestOn, trackOf } from './track';

type Sec = 0 | 1;
export interface CarPose { x: number; y: number; z: number; heading: number; pitch: number }
/** 出発・到着・線路が直って最初の出発・踏切が閉まりはじめた */
export type RailNews = 'depart' | 'arrive' | 'reopen' | 'bell';

/** 1編成の列車。s は、自分の輪の上での、先頭車のまんなかの位置 */
export class Train {
  s = 0; speed = 0; wheel = 0; hop = 0;
  /** いまいる駅。走っているあいだは null */
  at: Sec | null = null;
  /** 走っている区間と向き。ふだんは 1。片方の区間がこわれているときだけ、来た道を戻る */
  sec: Sec = 0; dir: 1 | -1 = 1;
  t = 0;
  readonly stops: readonly [number, number];
  /** パレードのときだけ、先頭の列車と同じ輪を走る */
  loop: Course;
  constructor(readonly id: number, readonly kind: TrainKind, readonly own: Course, stops: readonly [number, number]) { this.stops = stops; this.loop = own; }
  get spec() { return TRAIN_SPECS[this.kind]; }
  mod(s: number) { const L = this.loop.length; return ((s % L) + L) % L; }
  pose(offset: number): CarPose { return poseOn((s) => this.loop.sample(this.mod(s)), this.s - offset, 0.75); }
  /** 次に止まる駅 */
  get next(): Sec { return this.dir > 0 ? (this.sec === 0 ? 1 : 0) : this.sec; }
  /** 次の停車位置までの、残りの長さ */
  get left() { const to = this.stops[this.next]; return this.dir > 0 ? this.mod(to - this.s) : this.mod(this.s - to); }
}
/** 2つの台車の位置から、車体の位置と向きを決める。どの車両も、線路からはみ出さない */
function poseOn(at: (s: number) => { x: number; y: number; z: number }, s: number, half: number): CarPose {
  const a = at(s + half), b = at(s - half), flat = Math.hypot(a.x - b.x, a.z - b.z);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, heading: Math.atan2(a.x - b.x, a.z - b.z), pitch: Math.atan2(a.y - b.y, flat || 1e-6) };
}

/** home: 車庫 / wait: 区間があくのを車庫で待つ / out: 現場へ / work: 現場 / back: 車庫へ */
export type RailCarState = 'home' | 'wait' | 'out' | 'work' | 'back';
/** 線路の作業車。車庫から区間の中まで、1本の線を行って、同じ線をバックで帰る */
export class RailCar {
  state: RailCarState = 'home';
  sec: Sec = 0;
  s = HOME; to = HOME; speed = 0; wheel = 0; hop = 0; appear = 1; cruise = 5;
  priority = false;
  workAt: { x: number; z: number } | null = null;
  onArrive: (() => void) | null = null;
  /** パレードのときだけ、輪の上の位置 */
  parade: CarPose | null = null;
  constructor(readonly id: number, readonly kind: RailKind, readonly bay: number, readonly lines: readonly [Course, Course], readonly yard: readonly [number, number]) {}
  get spec() { return RAIL_SPECS[this.kind]; }
  /** どちらの区間へ行くときも、車体の向きは変えない。区間1へは、うしろ向きに出ていく */
  get pose(): CarPose {
    if (this.parade) return this.parade;
    const p = poseOn((s) => this.lines[this.sec].sample(s), this.s, this.spec.length * 0.3);
    return this.sec === 0 ? p : { ...p, heading: p.heading + Math.PI, pitch: -p.pitch };
  }
  get x() { return this.pose.x; } get y() { return this.pose.y; } get z() { return this.pose.z; }
}
/** 車庫の中で止まる位置（線の始まりからの長さ） */
const HOME = 1.8;
/** 現場の手前で止まる間合い */
const GAP = 2.3;
/** 道路ではなく線路から、手が届く距離 */
const REACH = 6.2;

/** 車庫 bay から、区間 0・1 へ出ていく線 */
export const yardLines = (D: RailwayDef, bay: number) => { const out = D.bays[bay]!.out; return [trackOf(joined(out[0], D.sections[0]), 3), trackOf(joined(out[1], [...D.sections[1]].reverse()), 3)] as const; };

export class RailwaySystem {
  readonly trains: Train[];
  readonly cars: RailCar[] = [];
  /** 区間ごとの予約。1つの区間には、列車か作業車が1つだけ入る */
  readonly holder: [Train | RailCar | null, Train | RailCar | null] = [null, null];
  /** 車庫の前の線を使っている作業車 */
  private yard: RailCar | null = null;
  /** 外から毎フレーム渡す、線路のようす */
  field = { open: [true, true] as [boolean, boolean], /** 踏切の上に、車や動物がいる */ jam: [] as boolean[], /** 線路の上にいる人 */ people: [] as { x: number; z: number }[] };
  /** 線路に人や車がいて、待っている時間。ずっとは待たない */
  readonly shy = new Map<Train | RailCar, number>();
  /** 避難。走っている列車は次の駅まで急ぎ、そこで待つ */
  hold = false;
  festive = false;
  /** 遮断機 0: 開いている 〜 1: 閉じている */
  readonly gates: number[];
  readonly closing: boolean[];
  /** 通れなくなっていた区間。直って最初の列車が、お祝いの合図になる */
  private readonly shut: [boolean, boolean];
  private run = 0;
  private readonly sectionPts: { x: number; z: number; sec: Sec }[] = [];
  private nextId = 0;
  onNews: (n: RailNews, at: { x: number; y: number; z: number; pitch: number }) => void = () => {};

  constructor(readonly def: RailwayDef, stopped = false) {
    const [A, B] = def.stations, [S0, S1] = def.sections;
    this.trains = def.trains.map((t, i) => {
      const loop = loopOf([...A.tracks[i]!, ...S0, ...B.tracks[i]!, ...S1]), stop = (k: 0 | 1) => nearestOn(loop, ...def.stations[k].stop[i]!).s;
      const tr = new Train(i, t.kind, loop, [stop(0), stop(1)]);
      tr.at = (i % 2) as Sec; tr.s = tr.stops[tr.at]; tr.t = i * 2.5;
      return tr;
    });
    def.sections.forEach((pts, sec) => { const c = trackOf(pts); for (let s = 0; s < c.length; s += 0.5) { const p = c.sample(s); this.sectionPts.push({ x: p.x, z: p.z, sec: sec as Sec }); } });
    this.gates = def.crossings.map(() => 0); this.closing = def.crossings.map(() => false);
    this.shut = [stopped, stopped];
  }
  /** 平和な町を開いたとき。1本は、もう走っている */
  opening() {
    const o = this.def.opening, t = o && this.trains[o.train];
    if (!t) return;
    t.at = null; t.sec = 0; t.dir = 1; t.s = nearestOn(t.loop, ...o.at).s; t.speed = t.spec.speed; this.holder[0] = t;
  }

  // ───────── 作業車 ─────────

  create(kind: RailKind, bay: number): RailCar {
    const lines = yardLines(this.def, bay);
    // 車庫の線が、区間の線路に近づくところ。ここより先は、区間を予約してから入る
    const yard = lines.map((l, sec) => l.find((p) => this.sectionPts.some((q) => q.sec === sec && Math.hypot(q.x - p.x, q.z - p.z) < 1.3)));
    const c = new RailCar(this.nextId++, kind, bay, lines, yard as unknown as [number, number]);
    this.cars.push(c);
    return c;
  }
  /** こわれている場所。作業車は、ここを越えない */
  blocks: { x: number; z: number }[] = [];
  /** どの区間を通って、どこまで行けば手が届くか。行けなければ null */
  plan(c: RailCar, at: { x: number; z: number }): { sec: Sec; s: number } | null {
    let best: { sec: Sec; s: number; cost: number } | null = null;
    for (const sec of [0, 1] as const) {
      if (c.state !== 'home' && c.sec !== sec) continue;
      const h = this.holder[sec];
      // 走っている列車は、もうすぐ出ていくときだけ待つ
      if (h && h !== c && !(h instanceof Train && h.at === null && h.left < 22)) continue;
      const line = c.lines[sec], n = nearestOn(line, at.x, at.z), s = n.d < 1.3 ? n.s - GAP : n.s;
      if (n.d > REACH || s < c.yard[sec] * 0.4) continue;
      const bar = this.blocks.some((b) => { if (Math.hypot(b.x - at.x, b.z - at.z) < 0.5) return false; const k = nearestOn(line, b.x, b.z); return k.d < 1.5 && k.s < s + 1.5; });
      if (bar) continue;
      if (!best || s < best.cost) best = { sec, s, cost: s };
    }
    return best;
  }
  canReach(c: RailCar, at: { x: number; z: number }) { return this.plan(c, at) !== null; }
  dispatch(c: RailCar, at: { x: number; z: number }, onArrive: () => void): boolean {
    const p = this.plan(c, at);
    if (!p) return false;
    c.onArrive = onArrive; c.to = p.s; c.workAt = null; c.priority = true;
    if (c.state === 'home') { c.sec = p.sec; c.state = 'wait'; } else c.state = 'out';
    return true;
  }
  goHome(c: RailCar, then: () => void = () => {}) {
    c.workAt = null; c.onArrive = then; c.priority = false;
    if (c.state === 'home' || c.state === 'wait') { this.park(c); then(); return; }
    c.state = 'back'; c.to = HOME;
  }
  /** 見回り。あいている区間の途中まで行って、帰ってくる */
  tour(c: RailCar, k: number, then: () => void): boolean {
    const sec = ([0, 1] as const).find((x) => this.free(x));
    if (sec === undefined || c.state !== 'home') return false;
    const p = c.lines[sec].sample(c.yard[sec] + 5 + k * 12), ok = this.dispatch(c, p, () => this.goHome(c, then));
    c.priority = false;
    return ok;
  }
  /** その場所がこわれると、通れなくなる区間 */
  sectionOf(on: 'road' | 'prop', target: string): Sec | null { const i = this.def.closes.findIndex((c) => (on === 'road' ? c.road.includes(Number(target)) : c.props.includes(target))); return i < 0 ? null : (i as Sec); }
  private park(c: RailCar) {
    c.state = 'home'; c.s = c.to = HOME; c.speed = 0; c.workAt = null; c.priority = false;
    for (const k of [0, 1] as const) if (this.holder[k] === c) this.holder[k] = null;
    if (this.yard === c) this.yard = null;
  }

  // ───────── 更新 ─────────

  evacuate() { this.hold = true; for (const c of this.cars) if (c.state !== 'home') this.goHome(c, () => {}); }
  calmDown() { this.hold = false; }
  /** みんなを駅と車庫に戻す。画面が隠れているあいだだけ使う */
  reset() {
    this.hold = this.festive = false; this.holder[0] = this.holder[1] = null; this.yard = null;
    this.trains.forEach((t, i) => { t.loop = t.own; t.at = (i % 2) as Sec; t.s = t.stops[t.at]; t.speed = 0; t.t = i * 2.5; t.dir = 1; });
    for (const c of this.cars) { c.parade = null; c.onArrive = null; this.park(c); }
    this.gates.fill(0); this.closing.fill(false);
  }

  update(dt: number) {
    for (const o of [...this.trains, ...this.cars]) o.hop = Math.max(0, o.hop - dt * 1.6);
    for (const c of this.cars) c.appear = Math.min(1, c.appear + dt * 0.9);
    if (this.festive) { this.stepParade(dt); this.stepGates(dt); return; }
    for (const k of [0, 1] as const) if (!this.field.open[k]) this.shut[k] = true;
    for (const c of this.cars) this.stepCar(c, dt);
    for (const t of this.trains) this.stepTrain(t, dt);
    this.stepGates(dt);
  }
  private wanted(sec: Sec) { return this.cars.some((c) => c.state === 'wait' && c.sec === sec); }
  private free(sec: Sec) { return this.field.open[sec] && !this.holder[sec] && !this.wanted(sec); }
  /** 線路の上に、人が残っていないか */
  private clear(sec: Sec) { return !this.field.people.some((p) => this.sectionPts.some((q) => q.sec === sec && Math.abs(q.x - p.x) < 1.3 && Math.abs(q.z - p.z) < 1.3)); }

  private stepTrain(t: Train, dt: number) {
    t.t += dt;
    if (t.at !== null) {
      t.speed = damp(t.speed, 0, 6, dt);
      const R = BALANCE.railway;
      if (this.hold || t.t < R.dwell) return;
      // 駅の先（A なら区間0、B なら区間1）へ。先がこわれているときだけ、来た道を戻って行き来する
      const fwd = t.at, back: Sec = t.at === 0 ? 1 : 0;
      const go = this.free(fwd) ? fwd : !this.field.open[fwd] && this.free(back) ? back : null;
      if (go === null || (!this.clear(go) && t.t < R.dwell + R.patience)) return;
      this.holder[go] = t; t.sec = go; t.dir = go === fwd ? 1 : -1; t.at = null; t.t = 0;
      const p = t.pose(0);
      this.onNews(this.shut[go] ? 'reopen' : 'depart', { ...p, pitch: t.spec.pitch });
      this.shut[go] = false;
      return;
    }
    const left = t.left, max = t.spec.speed * (this.hold ? 2 : 1);
    let want = Math.min(max, Math.sqrt(left) * 1.5 + 0.12);
    const nose = t.dir > 0 ? 1.3 : -this.tail(t);
    want = this.careful(t, (d) => t.loop.sample(t.mod(t.s + nose + d * t.dir)), want, dt);
    t.speed = damp(t.speed, want, want < t.speed ? 5 : 1.1, dt);
    const ds = Math.min(t.speed * dt, left);
    t.s = t.mod(t.s + ds * t.dir); t.wheel += (ds * t.dir) / 0.32;
    if (left - ds < 0.06) {
      const here = t.next;
      this.holder[t.sec] = null; t.at = here; t.s = t.stops[here]; t.t = 0;
      this.onNews('arrive', { ...t.pose(0), pitch: t.spec.pitch });
    }
  }
  private tail(t: Train) { return t.spec.cars[t.spec.cars.length - 1]! + 1.2; }
  /** 踏切に車が残っていたり、線路に人がいたりしたら、手前で待つ。ahead(d) は、先頭から d 先の点 */
  private careful(who: Train | RailCar, ahead: (d: number) => { x: number; z: number }, want: number, dt: number) {
    const C = this.def.crossings, jam = C.filter((_, i) => this.field.jam[i]), people = this.field.people, shy = this.shy.get(who) ?? 0;
    let v = want, met = false;
    if (jam.length || people.length) for (let d = 0.4; d < 6.4; d += 0.6) {
      const p = ahead(d), car = shy < BALANCE.railway.jam && jam.some((c) => Math.hypot(p.x - c.at[0], p.z - c.at[1]) < 2.1), man = shy < BALANCE.railway.patience && people.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 1);
      if (!car && !man) continue;
      met = true; v = Math.min(v, Math.max(0, (d - 1) * 1.2)); break;
    }
    this.shy.set(who, met && who.speed < 0.3 ? shy + dt : Math.max(0, met ? shy : shy - dt * 0.5));
    return v;
  }

  private stepCar(c: RailCar, dt: number) {
    if (c.state === 'home' || c.state === 'work') { c.speed = damp(c.speed, 0, 8, dt); return; }
    if (c.state === 'wait') {
      if (this.holder[c.sec] || this.yard || c.appear < 1) return;
      this.holder[c.sec] = c; this.yard = c; c.state = 'out';
    }
    const yard = c.yard[c.sec], way = c.to >= c.s ? 1 : -1, left = Math.abs(c.to - c.s);
    let want = Math.min(c.s < yard ? Math.min(c.cruise, 4.2) : c.cruise, Math.sqrt(left) * 2.6 + 0.15);
    // 車庫の前がふさがっていたら、区間の中で待つ
    if (way < 0 && this.yard !== c && c.s < yard + 4) { if (this.yard) want = Math.min(want, Math.max(0, c.s - yard - 1.2)); else if (c.s < yard + 2) this.yard = c; }
    want = this.careful(c, (d) => c.lines[c.sec].sample(c.s + way * (d + c.spec.length / 2)), want, dt);
    c.speed = damp(c.speed, want, want < c.speed ? 7 : 2.4, dt);
    const ds = Math.min(c.speed * dt, left) * way;
    c.s += ds; c.wheel += ds / 0.26;
    if (way > 0 && this.yard === c && c.s > yard + 2.4) this.yard = null;
    if (way < 0 && this.holder[c.sec] === c && c.s < yard - 2) this.holder[c.sec] = null;
    if (Math.abs(c.to - c.s) < 0.08) {
      const f = c.onArrive; c.onArrive = null;
      if (c.state === 'back') this.park(c); else { c.state = 'work'; c.speed = 0; }
      f?.();
    }
  }

  /** 列車や作業車が近づいたら、遮断機を閉める */
  private stepGates(dt: number) {
    const near = this.def.crossings.map(() => false);
    const mark = (p: { x: number; z: number }, r: number) => this.def.crossings.forEach((c, i) => { if (Math.hypot(p.x - c.at[0], p.z - c.at[1]) < r) near[i] = true; });
    const look = (body: { x: number; z: number }[], ahead: ((d: number) => { x: number; z: number }) | null) => { for (const b of body) mark(b, 2.5); if (ahead) for (let d = 1; d < 11; d += 1.2) mark(ahead(d), 0.8); };
    for (const t of this.trains) if (this.festive || t.at === null) { const way = this.festive ? 1 : t.dir, head = way > 0 ? 1.3 : -this.tail(t); look(t.spec.cars.map((o) => t.pose(o)), (d) => t.loop.sample(t.mod(t.s + head + d * way))); }
    for (const c of this.cars) {
      if (c.parade) look([c.parade], null);
      else if (c.state !== 'home' && c.state !== 'wait') { const way = c.to >= c.s ? 1 : -1, end = Math.abs(c.to - c.s); look([c.pose], c.state === 'work' ? null : (d) => c.lines[c.sec].sample(c.s + way * Math.min(d, end))); }
    }
    near.forEach((on, i) => {
      if (on && !this.closing[i]) { const c = this.def.crossings[i]!.at; this.onNews('bell', { x: c[0], y: 0, z: c[1], pitch: 1 }); }
      this.closing[i] = on; this.gates[i] = damp(this.gates[i]!, on ? 1 : 0, 4, dt);
    });
  }

  // ───────── パレード ─────────

  startParade() { this.reset(); this.festive = true; this.run = this.trains[0]!.stops[0] + 9; this.stepParade(0); }
  endParade() { this.reset(); }
  /** 記念列車、貨物列車、働く作業車の順に、同じ輪をゆっくり進む */
  private stepParade(dt: number) {
    const lead = this.trains[0]!;
    lead.speed = damp(lead.speed, 3.3, 1, dt); this.run += lead.speed * dt;
    let s = this.run;
    for (const t of this.trains) {
      t.loop = lead.own; t.s = t.mod(s); t.at = null; t.speed = lead.speed; t.wheel += (lead.speed * dt) / 0.32; s -= this.tail(t) + 2.6;
    }
    for (const c of this.cars) { c.parade = poseOn((v) => lead.loop.sample(lead.mod(v)), s, c.spec.length * 0.3); c.wheel += (lead.speed * dt) / 0.26; s -= 4; }
  }

  // ───────── 外から聞くこと ─────────

  /** その区間に、列車や作業車がいるか */
  busy(sec: Sec) { return this.holder[sec] !== null; }
  /** 列車の車両が、その場所の近くにいるか */
  nearTrain(x: number, z: number, r = 2) { return this.trains.some((t) => t.spec.cars.some((o) => { const p = t.pose(o); return Math.hypot(p.x - x, p.z - z) < r; })); }
  /** 線路の上か（人がどく目安） */
  onTrack(x: number, z: number) { return this.sectionPts.some((q) => Math.abs(q.x - x) < 1.2 && Math.abs(q.z - z) < 1.2); }
}
/** 車庫の線を、区間の線路につなぐ。つなぎ目の近くの点は、カーブがきつくなるので使わない */
function joined(out: readonly RailPoint[], section: readonly RailPoint[]): RailPoint[] {
  const e = out[out.length - 1]!;
  let from = 0, best = Infinity;
  for (let i = 0; i + 1 < section.length; i++) {
    const a = section[i]!, b = section[i + 1]!, dx = b[0] - a[0], dz = b[2] - a[2], t = clamp01(((e[0] - a[0]) * dx + (e[2] - a[2]) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(a[0] + dx * t - e[0], a[2] + dz * t - e[2]);
    if (d < best - 1e-6) { best = d; from = i + 1; }
  }
  return [...out, ...section.slice(from).filter((p) => Math.hypot(p[0] - e[0], p[2] - e[2]) > 5)];
}

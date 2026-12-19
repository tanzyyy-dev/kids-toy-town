import { BALANCE } from '../../config/balance';
import { annex, groundY, nodeDef, TRAY, type NodeId } from '../../config/layout';
import { MAP } from '../../maps';
import type { IncidentKind } from '../../maps/types';
import { VEHICLE_SPECS, type VehicleKind, type VehicleRole } from '../../config/vehicles';
import { clamp, clamp01, damp, dampAngle, wrapAngle, type Rng } from '../../../utils/math';
import { dirOf, type Path } from './path';
import { findRoute, getLane, getPoi, LANES, laneId, neighbors, POI_MAP, turnPath, type LaneId, type Poi } from './roadGraph';
import { createSignals } from './signals';

export interface Leg {
  path: Path;
  kind: 'lane' | 'turn' | 'poi' | 'wait';
  from?: NodeId;
  to?: NodeId;
  node?: NodeId;
  laneId?: LaneId;
  /** lane を途中で分けたとき、この区間が車線のどこから始まるか */
  laneStart?: number;
  /** この区間の終わりが交差点の入口かどうか */
  endsAtNode?: boolean;
  poi?: Poi;
  reverse?: boolean;
  /** 発進前に合流先があくまで待つ */
  needsClear?: boolean;
  /** wait 用 */
  duration?: number;
  spin?: boolean;
}

export interface Vehicle {
  id: number;
  kind: VehicleKind;
  role: VehicleRole;
  color: string;
  legs: Leg[];
  /** 通り過ぎた直前の区間。後輪の位置を引くのに使う */
  prev: Leg | null;
  s: number;
  speed: number;
  cruise: number;
  x: number; y: number; z: number;
  heading: number;
  /** 坂での、車体のかたむき。正なら上り */
  pitch: number;
  /** 見た目だけの動き */
  fixX: number; fixZ: number;
  nudge: number;
  hop: number;
  wobble: number;
  wheel: number;
  steer: number;
  appear: number;
  blink: number;
  waitT: number;
  stuck: number;
  ghost: number;
  boost: number;
  /** サイレンを鳴らして優先走行中 */
  priority: boolean;
  /** 車庫の中など、止めておく */
  parked: boolean;
  hidden: boolean;
  /** 動物に追いかけられている */
  chased: boolean;
  onArrive: (() => void) | null;
  currentPoi: string | null;
  /** 襲来のあと、道のわきで止まっている */
  frozen: boolean;
  /** パレード中。位置は外から決める */
  scripted: boolean;
  /** 働く車が、いま向いている現場 */
  workAt: { x: number; z: number; kind: IncidentKind } | null;
}

export interface Obstacle { x: number; z: number; radius: number; ignoreId: number | null; /** ふだんの車だけが待つ。働く車は、わきを通る */ civil?: boolean }
/** 踏切。shut のあいだ、車は線路の手前で待つ */
export interface Crossing { x: number; z: number; road: 'x' | 'z'; shut: boolean }
/** 踏切のまんなかから、車が止まる線まで */
const STOP_LINE = 2.3;

const WAIT_LIMIT = 0.02;

/** 道路網の上の全車両を、経路追従と簡単なゆずり合いだけで動かす。物理演算は使わない。 */
export class TrafficSystem {
  readonly vehicles: Vehicle[] = [];
  readonly signals = createSignals();
  /** 交差点の中にいる車 */
  private readonly inside = new Map<NodeId, Map<number, { from: NodeId; to: NodeId }>>();
  private readonly poiUsers = new Map<string, number>();
  obstacles: Obstacle[] = [];
  crossings: Crossing[] = [];
  /** 道路を横切っている人 */
  walkers: readonly { x: number; z: number }[] = [];
  /** 渋滞の事件で、一般車が進めなくなっている交差点 */
  readonly held = new Set<NodeId>();
  private nextId = 1;
  /** 車の増減を描画側に知らせる */
  onListChange: () => void = () => {};
  onHonk: (v: Vehicle) => void = () => {};

  constructor(private readonly rng: Rng) {}

  create(kind: VehicleKind, role: VehicleRole, color = '#ffffff'): Vehicle {
    const v: Vehicle = {
      id: this.nextId++, kind, role, color, legs: [], prev: null, s: 0, speed: 0,
      cruise: this.rng.in(BALANCE.traffic.cruise) * (kind === 'bus' || kind === 'dump' ? 0.85 : 1),
      x: 0, y: 0, z: 0, heading: 0, pitch: 0, fixX: 0, fixZ: 0, nudge: 0, hop: 0, wobble: 0, wheel: 0, steer: 0, appear: 1, blink: 0,
      waitT: 0, stuck: 0, ghost: 0, boost: 0, priority: false, parked: false, hidden: false, chased: false,
      onArrive: null, currentPoi: null, frozen: false, scripted: false, workAt: null,
    };
    this.vehicles.push(v);
    this.onListChange();
    return v;
  }

  remove(v: Vehicle) {
    const i = this.vehicles.indexOf(v);
    if (i < 0) return;
    this.vehicles.splice(i, 1);
    this.releaseAll(v);
    this.onListChange();
  }

  /** 空いている車線に一般車を置く */
  spawnCivil(kind: VehicleKind, color: string, preferred?: LaneId): Vehicle {
    const lanes = [...LANES.values()].filter((l) => !l.outside && !l.service);
    const order = [...lanes].sort(() => this.rng.next() - 0.5);
    if (preferred) order.unshift(LANES.get(preferred)!);
    const spot = order.map((l) => ({ l, p: l.path.sample(l.path.length * 0.45) }))
      .find(({ p }) => this.vehicles.every((o) => o.hidden || Math.hypot(o.x - p.x, o.z - p.z) > 3.6)
        && !this.onCrossing(p) && this.obstacles.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.radius + 2)) ?? { l: order[0]! };
    const v = this.create(kind, 'civil', color);
    v.legs = [this.laneLeg(spot.l.id)];
    v.s = spot.l.path.length * 0.45;
    this.place(v);
    return v;
  }

  /** 車庫（ターンテーブル）に、出口を向いて停める */
  parkAt(v: Vehicle, poiId: string) {
    const poi = getPoi(poiId);
    v.legs = [];
    v.s = 0; v.speed = 0;
    v.x = poi.stop[0]; v.z = poi.stop[1];
    v.heading = poi.stopHeading + (poi.exit === 'turntable' ? Math.PI : 0);
    v.parked = true; v.currentPoi = poiId; v.onArrive = null; v.prev = null;
    v.nudge = v.fixX = v.fixZ = v.pitch = 0; v.y = groundY(v.x, v.z);
  }

  /** 車庫から出て、指定した車線の位置まで走る */
  dispatch(v: Vehicle, dest: LaneId, at: number, onArrive: () => void, avoid?: ReadonlySet<LaneId>) {
    const poi = getPoi(v.currentPoi!);
    const start = getLane(...poi.lane);
    v.prev = null;
    v.legs = [{ path: poi.leave, kind: 'poi', poi }];
    v.s = 0; v.parked = false; v.currentPoi = null;
    if (dest === start.id && at > poi.rejoinAt + 0.5) {
      v.legs.push(this.partLane(start.id, poi.rejoinAt, at, false));
    } else {
      v.legs.push(this.partLane(start.id, poi.rejoinAt, start.path.length, true));
      this.appendRoute(v, start.id, dest, at, avoid);
    }
    v.onArrive = onArrive;
  }

  /** 今いる車線から、別の車線の位置まで続けて走る */
  travel(v: Vehicle, here: LaneId, at: number, dest: LaneId, destAt: number, onArrive: () => void) {
    v.prev = null;
    v.legs = []; v.s = 0;
    if (here === dest && destAt > at) v.legs.push(this.partLane(here, at, destAt, false));
    else {
      v.legs.push(this.partLane(here, at, LANES.get(here)!.path.length, true));
      this.appendRoute(v, here, dest, destAt);
    }
    v.onArrive = onArrive;
  }

  /** 今いる車線から車庫まで戻る */
  returnTo(v: Vehicle, here: LaneId, at: number, poiId: string, onArrive: () => void) {
    const poi = getPoi(poiId);
    v.prev = null;
    v.legs = []; v.s = 0;
    if (here === poi.laneId && at < poi.leaveAt - 0.1) v.legs.push(this.partLane(here, at, poi.leaveAt, false));
    else {
      v.legs.push(this.partLane(here, at, LANES.get(here)!.path.length, true));
      this.appendRoute(v, here, poi.laneId, Math.max(0.05, poi.leaveAt));
    }
    v.legs.push({ path: poi.enter, kind: 'poi', poi });
    v.legs.push({ path: poi.enter, kind: 'wait', poi, duration: 1.1, spin: true });
    v.onArrive = () => { this.parkAt(v, poiId); onArrive(); };
  }

  /** 道に沿った位置へ、車体を直接置く（パレード用） */
  placeOn(v: Vehicle, path: Path, s: number, ds: number) {
    const L = path.length, half = VEHICLE_SPECS[v.kind].length * 0.32, at = (d: number) => path.sample((((s + d) % L) + L) % L);
    const a = at(half), b = at(-half);
    v.x = (a.x + b.x) / 2; v.z = (a.z + b.z) / 2;
    v.heading = Math.atan2(a.x - b.x, a.z - b.z); this.level(v, half);
    v.wheel += ds / 0.3; v.speed = 2; v.nudge = v.steer = 0;
  }

  private laneLeg(id: LaneId): Leg {
    const l = LANES.get(id)!;
    return { path: l.path, kind: 'lane', from: l.from, to: l.to, laneId: id, laneStart: 0, endsAtNode: true };
  }
  private partLane(id: LaneId, a: number, b: number, endsAtNode: boolean): Leg {
    const l = LANES.get(id)!;
    const end = Math.max(b, a + 0.05);
    return { path: l.path.slice(a, end), kind: 'lane', from: l.from, to: l.to, laneId: id, laneStart: a, endsAtNode };
  }
  private turnLeg(a: NodeId, b: NodeId, c: NodeId): Leg {
    return { path: turnPath(a, b, c), kind: 'turn', from: a, node: b, to: c };
  }

  private appendRoute(v: Vehicle, from: LaneId, dest: LaneId, at: number, avoid?: ReadonlySet<LaneId>) {
    const nodes = findRoute(from, dest, avoid) ?? findRoute(from, dest)!;
    for (let i = 1; i < nodes.length - 1; i++) {
      v.legs.push(this.turnLeg(nodes[i - 1]!, nodes[i]!, nodes[i + 1]!));
      const last = i === nodes.length - 2;
      v.legs.push(last ? this.partLane(dest, 0, at, false) : this.laneLeg(laneId(nodes[i]!, nodes[i + 1]!)));
    }
  }

  /** 一般車の行き先を、少し先まで決めておく */
  private plan(v: Vehicle) {
    while (v.legs.length < 4) {
      const last = [...v.legs].reverse().find((l) => l.kind === 'lane')!;
      const b = last.to!;
      const options = neighbors(b).filter((n) => n !== last.from && !nodeDef(n).service);
      const c = this.rng.pick(options);
      v.legs.push(this.turnLeg(last.from!, b, c));
      this.pushLaneWithPoi(v, laneId(b, c));
    }
  }

  private poiAllowed(v: Vehicle, poi: Poi) {
    if (this.poiUsers.has(poi.id)) return false;
    return poi.kind !== 'station' && v.kind !== 'bus';
  }

  private pushLaneWithPoi(v: Vehicle, id: LaneId) {
    const options = [...POI_MAP.values()].filter((p) => p.laneId === id && this.poiAllowed(v, p));
    const chance = BALANCE.traffic.poiChance;
    if (!options.length || !this.rng.chance(chance)) { v.legs.push(this.laneLeg(id)); return; }
    const poi = this.rng.pick(options);
    this.poiUsers.set(poi.id, v.id);
    const lane = LANES.get(id)!;
    v.legs.push(
      this.partLane(id, 0, poi.leaveAt, false),
      { path: poi.enter, kind: 'poi', poi },
      { path: poi.enter, kind: 'wait', poi, duration: this.rng.in(poi.wait) },
      { path: poi.leave, kind: 'poi', poi, reverse: poi.exit === 'back', needsClear: true },
      this.partLane(id, poi.rejoinAt, lane.path.length, true),
    );
  }

  private releaseAll(v: Vehicle) {
    for (const m of this.inside.values()) m.delete(v.id);
    for (const [k, id] of this.poiUsers) if (id === v.id) this.poiUsers.delete(k);
  }

  private occupants(n: NodeId) {
    let m = this.inside.get(n);
    if (!m) this.inside.set(n, (m = new Map()));
    return m;
  }

  /** 交差点に入ってよいか */
  private mayEnter(v: Vehicle, turn: Leg): boolean {
    const node = turn.node!, from = turn.from!, to = turn.to!;
    if (v.priority) return true;
    if (this.held.has(node) && v.role === 'civil' && v.ghost <= 0) return false;
    if (neighbors(node, true).length <= 2) return true;
    const sig = this.signals.get(node);
    if (sig?.working && v.ghost <= 0 && sig.lampFor(from) !== 'green') return false;
    if (v.ghost > 0) return true;
    for (const [id, o] of this.occupants(node)) {
      if (id === v.id || o.from === from) continue;
      if (o.from === to && o.to === from) continue; // 対向の直進どうし
      return false;
    }
    // 出口がつまっていたら入らない
    const exit = getLane(node, to).path.sample(1.4);
    return !this.vehicles.some((o) => o !== v && !o.hidden && !o.parked && !o.frozen && o.speed < 0.6 && Math.hypot(o.x - exit.x, o.z - exit.z) < 1.9);
  }

  private limit(dist: number) {
    return dist <= WAIT_LIMIT ? 0 : Math.sqrt(2 * BALANCE.traffic.brake * 0.55 * dist);
  }

  private allowedSpeed(v: Vehicle, leg: Leg): number {
    const T = BALANCE.traffic;
    let max = v.cruise;
    if (v.boost > 0) max *= 1.5;
    if (v.chased) max = Math.max(max, 4.3);
    if (leg.kind === 'turn') max *= 0.72;
    if (leg.kind === 'poi') max = Math.min(max, leg.reverse ? 1.3 : v.role === 'service' ? 3.4 : 1.9);
    const len = VEHICLE_SPECS[v.kind].length;
    const remain = leg.path.length - v.s;
    const next = v.legs[1];
    if (leg.kind === 'lane' && leg.endsAtNode && next?.kind === 'turn') {
      // 車の先頭を停止線に合わせる
      const toLine = remain - len / 2 + 0.35;
      if (toLine > -0.4 && !this.occupants(next.node!).has(v.id)) {
        if (this.mayEnter(v, next)) {
          if (toLine < 0.5) this.occupants(next.node!).set(v.id, { from: next.from!, to: next.to! });
        } else max = Math.min(max, this.limit(Math.max(0, toLine)));
      }
    }
    if (!next || next.kind === 'wait') max = Math.min(max, Math.max(0.35, this.limit(remain)));

    const fwd = dirOf(v.heading + (leg.reverse ? Math.PI : 0));
    for (const o of this.obstacles) {
      if (o.ignoreId === v.id) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      const f = dx * fwd.x + dz * fwd.z, l = Math.abs(dx * fwd.z - dz * fwd.x);
      if (o.civil && (v.role !== 'civil' || v.priority)) continue;
      if (f > 0 && l < (o.civil ? o.radius + 0.5 : o.radius * 0.8)) max = Math.min(max, this.limit(f - o.radius - len / 2 - (o.civil ? 0.2 : 0.5)));
    }
    for (const c of this.crossings) max = Math.min(max, this.atCrossing(v, c, fwd, len));
    if (v.ghost > 0) return max;
    if (v.role === 'civil') for (const o of this.walkers) {
      const dx = o.x - v.x, dz = o.z - v.z, f = dx * fwd.x + dz * fwd.z;
      if (f > 0 && f < 6 && Math.abs(dx * fwd.z - dz * fwd.x) < 1) max = Math.min(max, this.limit(f - len / 2 - 0.9));
    }
    for (const o of this.vehicles) {
      if (o === v || o.hidden || o.parked || o.frozen) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      if (Math.abs(dx) > 8 || Math.abs(dz) > 8) continue;
      // 優先車は、ほかの優先車だけを気にする。一般車が道をゆずる。
      if (v.priority) { if (!o.priority) continue; }
      else if (o.priority && v.role === 'civil' && leg.kind === 'lane' && !v.chased && Math.hypot(dx, dz) < 6.5) { max = 0; v.blink = 0.3; continue; }
      const f = dx * fwd.x + dz * fwd.z;
      const l = Math.abs(dx * fwd.z - dz * fwd.x);
      if (f <= 0 || f > 7 || l > 1.05) continue;
      if (Math.cos(o.heading - v.heading) < -0.2) continue;
      max = Math.min(max, this.limit(f - (len + VEHICLE_SPECS[o.kind].length) / 2 - T.gap));
    }
    return max;
  }

  /** 車庫から出てくる道の先が、すぐ踏切か */
  exits(v: Vehicle): Crossing | null {
    const leg = v.legs[0];
    if (leg?.kind !== 'poi' || v.legs[1]?.kind !== 'lane' || !this.crossings.length) return null;
    const e = leg.path.sample(leg.path.length), h = dirOf(e.heading);
    return this.crossings.find((c) => { const f = (c.x - e.x) * h.x + (c.z - e.z) * h.z; return f > -2 && f < STOP_LINE + 1.8 && Math.hypot(c.x - e.x, c.z - e.z) < 5; }) ?? null;
  }
  /** 踏切の線路の上にいるか */
  onCrossing(v: { x: number; z: number }, r = 2.6) { return this.crossings.some((c) => Math.hypot(v.x - c.x, v.z - c.z) < r + (c.road === 'x' ? 0.4 : 0)); }
  /** 遮断機が下りているとき、または渡った先がつまっているときは、線の手前で待つ */
  private atCrossing(v: Vehicle, c: Crossing, fwd: { x: number; z: number }, len: number): number {
    const x = c.road === 'x', dx = c.x - v.x, dz = c.z - v.z, f = x ? dx * fwd.x : dz * fwd.z;
    if (Math.abs(x ? dz : dx) > 2 || Math.abs(x ? fwd.x : fwd.z) < 0.8 || f < 0 || f > 12) return Infinity;
    const toLine = f - STOP_LINE - len / 2;
    // もう線路にかかっている車は、そのまま渡りきる
    if (toLine < -0.5) return Infinity;
    const full = () => this.vehicles.some((o) => {
      if (o === v || o.hidden || o.parked || o.frozen || o.speed > 0.6 || (v.priority && !o.priority) || Math.cos(o.heading - v.heading) < 0.2) return false;
      const ahead = x ? (o.x - c.x) * fwd.x : (o.z - c.z) * fwd.z;
      return Math.abs(x ? o.z - v.z : o.x - v.x) < 1.2 && ahead > -STOP_LINE && ahead < 1.9 + len + VEHICLE_SPECS[o.kind].length / 2;
    });
    return c.shut || (toLine < 2 && full()) ? this.limit(Math.max(0, toLine)) : Infinity;
  }
  private mergeClear(v: Vehicle, leg: Leg) {
    const end = leg.path.sample(leg.path.length);
    return !this.vehicles.some((o) => o !== v && !o.hidden && !o.parked && !o.frozen && o.legs[0]?.kind !== 'wait' && Math.hypot(o.x - end.x, o.z - end.z) < 4.2)
      && this.obstacles.every((o) => Math.hypot(o.x - end.x, o.z - end.z) > o.radius + 2.5);
  }

  private finishLeg(v: Vehicle) {
    const leg = v.legs.shift()!;
    v.prev = leg;
    v.s = Math.max(0, v.s - leg.path.length);
    v.waitT = 0;
    if (leg.kind === 'turn') this.occupants(leg.node!).delete(v.id);
    if (leg.kind === 'poi' && v.legs[0]?.kind === 'lane' && leg.poi) {
      if (this.poiUsers.get(leg.poi.id) === v.id) this.poiUsers.delete(leg.poi.id);
    }
    if (v.legs[0]?.kind === 'wait') { v.s = 0; v.speed = 0; }
    if (!v.legs.length && v.role !== 'civil') {
      v.speed = 0;
      const cb = v.onArrive;
      v.onArrive = null;
      cb?.();
    }
  }

  update(dt: number) {
    for (const s of this.signals.values()) s.update(dt);
    for (const v of [...this.vehicles]) this.step(v, dt);
  }

  private step(v: Vehicle, dt: number) {
    v.hop = Math.max(0, v.hop - dt * 2.2);
    v.wobble = Math.max(0, v.wobble - dt * 1.4);
    v.appear = Math.min(1, v.appear + dt * 0.9);
    v.blink = Math.max(0, v.blink - dt);
    v.boost = Math.max(0, v.boost - dt);
    v.ghost = Math.max(0, v.ghost - dt);
    if (v.scripted) return;
    if (v.frozen) { v.speed = 0; v.nudge = damp(v.nudge, 0.75, 4, dt); return; }
    if (v.parked || v.hidden || v.appear < 1) return;
    if (v.role === 'civil') this.plan(v);
    const leg = v.legs[0];
    if (!leg) return;

    if (leg.kind === 'wait') {
      v.waitT += dt;
      if (leg.spin) v.heading += (Math.PI / leg.duration!) * dt;
      if (v.waitT >= leg.duration!) {
        const next = v.legs[1];
        if (next?.needsClear && !this.mergeClear(v, next)) return;
        v.s = leg.path.length;
        this.finishLeg(v);
      }
      return;
    }

    // 車庫を出てすぐ踏切のとき、遮断機が上がるまで車庫で待つ
    if (leg.kind === 'poi' && v.s < leg.path.length * 0.5 && v.legs[1]?.kind === 'lane' && this.exits(v)?.shut) { v.speed = 0; return; }
    const target = this.allowedSpeed(v, leg);
    const T = BALANCE.traffic;
    v.speed = target > v.speed ? Math.min(target, v.speed + T.accel * dt) : Math.max(target, v.speed - T.brake * 2 * dt);

    const shut = v.speed < 0.08 && this.crossings.some((c) => c.shut && Math.hypot(c.x - v.x, c.z - v.z) < 9);
    const atRed = leg.kind === 'lane' && leg.path.length - v.s < 3 && v.legs[1]?.kind === 'turn';
    const nearAnimal = this.obstacles.some((o) => !(o.civil && v.role !== 'civil') && Math.hypot(o.x - v.x, o.z - v.z) < o.radius + 5);
    if (v.speed < 0.08) v.stuck += shut ? 0 : dt; else v.stuck = 0;
    if (nearAnimal && v.stuck > 2.5 && v.role === 'civil' && this.rng.chance(dt * 0.12)) { v.hop = 1; this.onHonk(v); }
    if (v.stuck > T.stuckAfter && !nearAnimal) { v.ghost = atRed ? 1.2 : 2.2; v.stuck = 0; }

    const ds = v.speed * dt;
    v.s += ds;
    v.wheel += (leg.reverse ? -ds : ds) / 0.3;
    while (v.legs.length && v.legs[0]!.kind !== 'wait' && v.s >= v.legs[0]!.path.length - 1e-4) {
      this.finishLeg(v);
    }
    if (this.vehicles.includes(v) && v.legs.length && v.legs[0]!.kind !== 'wait') this.place(v, dt);
    this.updateNudge(v, dt);
  }

  /** 前後輪それぞれの位置を経路から引いて、車体の位置と向きを決める */
  private place(v: Vehicle, dt = 0) {
    const half = VEHICLE_SPECS[v.kind].length * 0.32;
    const a = this.sampleTrack(v, v.s + half), b = this.sampleTrack(v, v.s - half);
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    if (dt > 0) {
      // 短い区間のつなぎ目で位置がとんだ分は、少しずつなじませる
      const ex = v.x - x, ez = v.z - z;
      if (Math.hypot(ex - v.fixX, ez - v.fixZ) > v.speed * dt + 0.06 && Math.hypot(ex, ez) < 1) { v.fixX = ex; v.fixZ = ez; }
      v.fixX = damp(v.fixX, 0, 5, dt); v.fixZ = damp(v.fixZ, 0, 5, dt);
    } else v.fixX = v.fixZ = 0;
    v.x = x + v.fixX;
    v.z = z + v.fixZ;
    let h = Math.hypot(a.x - b.x, a.z - b.z) > 0.05 ? Math.atan2(a.x - b.x, a.z - b.z) : v.heading;
    if (v.legs[0]?.reverse) h += Math.PI;
    if (dt > 0) {
      const turn = wrapAngle(h - v.heading);
      v.steer = damp(v.steer, clamp((turn / Math.max(v.speed * dt, 0.01)) * 1.1, -0.55, 0.55), 10, dt);
      // 区間の境目で向きが飛ばないように、少しだけならす
      v.heading = dampAngle(v.heading, h, 18, dt);
    } else v.heading = h;
    this.level(v, half);
  }
  /** 坂では、前と後ろの車輪の高さに合わせる */
  private level(v: Vehicle, half: number) {
    const s = Math.sin(v.heading) * half, c = Math.cos(v.heading) * half, a = landY(v.x + s, v.z + c), b = landY(v.x - s, v.z - c);
    v.y = MAP.ground ? (a + b) / 2 : elevation(v.x, v.z); v.pitch = MAP.ground ? Math.atan2(a - b, half * 2) : 0;
  }

  private sampleTrack(v: Vehicle, s: number) {
    const first = v.legs[0]!;
    if (s < 0 && v.prev && !v.prev.reverse && !first.reverse) return v.prev.path.sample(v.prev.path.length + s);
    let i = 0;
    let d = s;
    while (d > v.legs[i]!.path.length) {
      const next = v.legs[i + 1];
      if (!next || next.kind === 'wait' || next.reverse || v.legs[i]!.reverse) break;
      d -= v.legs[i]!.path.length;
      i++;
    }
    return v.legs[i]!.path.sample(d);
  }

  /** 巨大動物や優先車が近いとき、車をひょいと横へよける（見た目だけ） */
  private updateNudge(v: Vehicle, dt: number) {
    let want = 0;
    const left = { x: Math.cos(v.heading), z: -Math.sin(v.heading) };
    for (const o of this.obstacles) {
      const d = Math.hypot(o.x - v.x, o.z - v.z);
      if (d > o.radius + 1.5) continue;
      const side = (v.x - o.x) * left.x + (v.z - o.z) * left.z;
      want = (side >= -0.6 ? 1 : -1) * 1.5 * clamp01((o.radius + 1.5 - d) / 1.2);
      if (Math.abs(v.nudge) < 0.1 && Math.abs(want) > 0.4) v.wobble = 1;
    }
    if (!want && v.role === 'civil' && v.legs[0]?.kind !== 'poi'
      && this.vehicles.some((o) => o.priority && !o.parked && Math.hypot(o.x - v.x, o.z - v.z) < 5.5)) want = 0.55;
    if (!want && v.priority && v.legs[0]?.kind === 'lane'
      && this.vehicles.some((o) => o.role === 'civil' && !o.hidden && Math.hypot(o.x - v.x, o.z - v.z) < 4)) want = -0.85;
    v.nudge = damp(v.nudge, want, 7, dt);
  }
}

/** その場所の、地面の高さ。台のはしと坂を合わせる */
export const landY = (x: number, z: number) => elevation(x, z) + groundY(x, z);
/** トレイの外（テーブルの上）から街へ、ぴょんと上がる高さ */
export function elevation(x: number, z: number): number {
  const a = annex.area;
  if (a && x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) return 0;
  const d = TRAY.halfX - Math.abs(x); // 正ならトレイの上
  const t = clamp01((d + 1.2) / 1.6);
  const base = TRAY.tableY * (1 - t * t * (3 - 2 * t));
  return base + Math.sin(t * Math.PI) * 0.9;
}

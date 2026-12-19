import { BALANCE } from '../../config/balance';
import { MAP } from '../../maps';
import type { Rng } from '../../../utils/math';
import { FacilitySystem, type Unit } from '../facilities/facilities';
import type { Incident, IncidentSystem } from '../incidents/incidents';
import { PeopleSystem, type Person } from '../population/people';
import { isBig, isSmall, type Prop } from '../repair/props';
import type { RailwaySystem } from '../rail/railway';
import type { SeaSystem } from '../sea/sea';
import { findRoute, getPoi, laneId, LANES, neighbors, type LaneId } from '../traffic/roadGraph';
import type { TrafficSystem } from '../traffic/traffic';

export interface DispatchHooks {
  /** 作業が終わった。街を元に戻し、報酬を渡す */
  onSolved(i: Incident, unit: Unit | null): void;
  onDepart(u: Unit): void;
  onStart(i: Incident): void;
  /** 動物やボスがいて、通りたくない車線 */
  avoid(): ReadonlySet<LaneId>;
  /** 事件の相手が物なら、その物 */
  prop(i: Incident): Prop | undefined;
}

/** 道路から、これより遠い現場には車で行かない */
const ROAD_REACH = 10.2;

/**
 * 現場に横づけする車線を選ぶ。反対車線でも水やクレーンは届くので、
 * 近い車線が2つあれば、いまの場所から早く着くほうにする。
 */
export function nearestLane(x: number, z: number, from?: { lane: LaneId; at: number }, avoid?: ReadonlySet<LaneId>) {
  const spots: { lane: LaneId; at: number; d: number }[] = [];
  for (const l of LANES.values()) {
    if (l.outside) continue;
    let best = { lane: l.id, at: 1, d: Infinity };
    for (let s = 0.6; s <= l.path.length - 0.6; s += 0.4) {
      const p = l.path.sample(s), d = Math.hypot(p.x - x, p.z - z);
      if (d < best.d) best = { lane: l.id, at: s, d };
    }
    spots.push(best);
  }
  spots.sort((a, b) => a.d - b.d);
  const first = spots[0]!;
  if (!from) return first;
  const cost = (t: typeof first) => {
    if (t.lane === from.lane && t.at > from.at + 0.5) return t.at - from.at;
    const way = findRoute(from.lane, t.lane, avoid);
    if (!way) return Infinity;
    let sum = LANES.get(from.lane)!.path.length - from.at + t.at;
    for (let n = 1; n < way.length - 2; n++) sum += LANES.get(laneId(way[n]!, way[n + 1]!))!.path.length;
    return sum;
  };
  return spots.filter((t) => t.d < first.d + 2.4).map((t) => ({ t, c: cost(t) })).reduce((a, b) => (b.c < a.c ? b : a)).t;
}

/**
 * 事件に、働く車か街の人を割り当てる。
 * 専門の車 → 少し待つ → 街の人、の順に探すので、施設がなくても必ずだれかが直す。
 */
export class DispatchSystem {
  constructor(
    private readonly incidents: IncidentSystem, private readonly facilities: FacilitySystem, private readonly people: PeopleSystem,
    private readonly traffic: TrafficSystem, private readonly rng: Rng, private readonly hooks: DispatchHooks, private readonly sea: SeaSystem | null = null, private readonly railway: RailwaySystem | null = null,
  ) {}
  private turn = 0;
  /** 海の上の現場か。人は岸から、車は行けない */
  private wet(i: Incident) { return !!this.sea && (this.sea.inWater(i.x, i.z) || this.hooks.prop(i)?.kind === 'pier'); }
  /** 人が作業するときの、現場からの距離 */
  private reach(i: Incident) {
    if (this.wet(i)) return 99;
    switch (i.def.on) {
      case 'animal': return 3.4;
      case 'facility': return 4;
      case 'person': case 'road': return 1;
      case 'node': return 0.4;
      case 'job': return 2.3;
      default: { const p = this.hooks.prop(i); return p && isBig(p) ? 2.5 : 1.3; }
    }
  }
  /** その現場で働けるか。車は道路の近く、船は岸の近く、ヘリはどこでも */
  canServe(u: Unit, i: Incident) {
    if (u.heli) return true;
    if (u.ship) return !!this.sea?.canReach(i.x, i.z);
    if (u.rail) return !!this.railway?.canReach(u.rail, i);
    // 海のあるマップには、道路が届かない桟橋や防波堤がある
    return !this.sea || (!this.wet(i) && nearestLane(i.x, i.z).d < ROAD_REACH);
  }
  /** 待ち時間の長い順の、作業待ちの列 */
  get queue() { return this.incidents.list.filter((i) => i.state === 'queued').sort((a, b) => b.t - a.t); }

  update(dt: number) {
    for (const i of this.queue) this.assign(i);
    for (const i of this.incidents.list) {
      if (i.state === 'going' && this.canStart(i)) this.start(i);
      if (i.state !== 'working') continue;
      i.progress = Math.min(1, i.progress + dt / i.duration);
      if (i.progress >= 1) this.finish(i);
    }
    for (const u of this.facilities.units) if (u.state === 'work' && !u.incident && u.arrived) this.next(u);
  }

  private assign(i: Incident) {
    const fid = i.def.facility, level = this.facilities.active(fid);
    if (level > 0) {
      const able = this.facilities.get(fid!).units.filter((u) => this.canServe(u, i)), idle = able.filter((u) => this.facilities.ready(u));
      if (idle.length) { this.send(idle[this.turn++ % idle.length]!, i); return; }
      if (able.length && i.t < BALANCE.dispatch.waitForUnit) return;
    }
    const free = this.people.available(i.x, i.z, i.kind === 'facility' ? i.target : fid).filter((p) => !(i.def.on === 'person' && String(p.id) === i.target));
    if (!free.length) return;
    // ほかにも待っている事件があれば、1人ずつに分かれる
    const share = Math.max(1, Math.floor(free.length / Math.max(1, this.queue.length + this.incidents.open.length * 0.15)));
    const team = free.slice(0, Math.min(i.def.maxPeople, share));
    i.people = team.map((p) => p.id);
    i.unit = null;
    i.duration = i.def.humanWork * BALANCE.facilities.workRate[0]! / (1 + (team.length - 1) * BALANCE.dispatch.helperBonus) * (this.small(i) ? 0.6 : 1);
    const reach = this.reach(i), stand = this.hooks.prop(i)?.stand;
    team.forEach((p, n) => {
      p.task = i.id;
      this.people.walkTo(p, PeopleSystem.spot(i.x, i.z, reach, n, stand), true, () => { if (p.task === i.id) this.people.work(p, i.def.act, i); });
    });
    this.incidents.set(i, 'going');
  }
  /** 信号や街灯は、家より早く直る */
  private small(i: Incident) { const p = this.hooks.prop(i); return !!p && isSmall(p); }

  private send(u: Unit, i: Incident, fromHere = false) {
    const level = this.facilities.get(u.facility).level;
    i.unit = u.id; i.people = [];
    i.duration = i.def.humanWork * BALANCE.facilities.workRate[level]! * (this.small(i) ? 0.6 : 1);
    this.incidents.set(i, 'going');
    u.incident = i.id; u.state = 'go'; u.t = 0; u.arrived = false;
    this.hooks.onDepart(u);
    if (u.heli) { u.heli.fly(i, () => { u.arrived = true; }); return; }
    if (u.ship) { u.ship.workAt = null; this.sea!.dispatch(u.ship, i, () => { u.arrived = true; }); return; }
    if (u.rail) { this.railway!.dispatch(u.rail, i, () => { u.arrived = true; }); return; }
    const v = u.v!, poi = getPoi(u.poi), avoid = this.hooks.avoid();
    const t = nearestLane(i.x, i.z, fromHere ? { lane: u.lane as LaneId, at: u.at } : { lane: poi.laneId, at: poi.rejoinAt }, avoid), arrive = () => { u.arrived = true; v.speed = 0; };
    v.priority = true; v.workAt = null;
    if (fromHere) this.traffic.travel(v, u.lane as LaneId, u.at, t.lane, t.at, arrive);
    else this.traffic.dispatch(v, t.lane, t.at, arrive, avoid);
    u.lane = t.lane; u.at = t.at;
  }

  private unitOf(i: Incident) { return i.unit ? this.facilities.units.find((u) => u.id === i.unit) ?? null : null; }
  private team(i: Incident) { return i.people.flatMap((id) => this.people.get(id) ?? []); }

  private canStart(i: Incident): boolean {
    const u = this.unitOf(i);
    // 線路の作業車は、列車が通りすぎるのを待つことがあるので、長めに見る
    if (i.t > BALANCE.dispatch.travelTimeout * (u?.rail ? 2.5 : 1)) return true;
    if (u) return u.arrived || (!!u.ship && i.t > 2 && u.ship.speed < 0.3 && Math.hypot(u.ship.x - i.x, u.ship.z - i.z) < 6) || (!!u.v && i.t > 2 && u.v.speed < 0.4 && Math.hypot(u.v.x - i.x, u.v.z - i.z) < 6.5);
    const team = this.team(i);
    // 途中で転んだりして、だれもいなくなったら、列に戻す
    if (!team.some((p) => p.task === i.id)) { i.people = []; this.incidents.set(i, 'queued'); return false; }
    return team.some((p) => p.task === i.id && p.state === 'work');
  }
  private start(i: Incident) {
    this.incidents.set(i, 'working');
    const u = this.unitOf(i);
    if (u) { u.state = 'work'; u.t = 0; if (u.v) u.v.workAt = { x: i.x, z: i.z, kind: i.kind }; const o = u.ship ?? u.rail; if (o) o.workAt = { x: i.x, z: i.z }; }
    this.hooks.onStart(i);
  }
  private finish(i: Incident) {
    const u = this.unitOf(i);
    for (const p of this.team(i)) if (p.task === i.id) this.people.free(p);
    if (u) { u.incident = null; u.state = 'work'; const o = FacilitySystem.body(u); if (o) o.workAt = null; }
    this.incidents.remove(i);
    this.hooks.onSolved(i, u);
  }
  /** 事件がなくなった（猫が帰ったなど）。向かっていた人と車を放す */
  cancel(i: Incident) {
    const u = this.unitOf(i);
    for (const p of this.team(i)) if (p.task === i.id) { p.task = null; this.people.set(p, 'idle'); p.path = []; p.then = null; }
    if (u) { u.incident = null; u.state = 'work'; const o = FacilitySystem.body(u); if (o) o.workAt = null; }
    this.incidents.remove(i);
  }

  /** 現場が終わった車は、次の現場へ直接向かうか、車庫へ帰る */
  private next(u: Unit) {
    const want = this.queue.find((i) => i.def.facility === u.facility && this.canServe(u, i));
    if (want) { this.send(u, want, true); return; }
    this.sendHome(u);
  }
  private sendHome(u: Unit) {
    u.state = 'back'; u.t = 0;
    if (u.heli) { u.heli.goHome(); return; }
    if (u.ship) { this.sea!.goHome(u.ship, () => { u.state = 'home'; }); return; }
    if (u.rail) { this.railway!.goHome(u.rail, () => { u.state = 'home'; }); return; }
    u.v!.priority = false;
    this.traffic.returnTo(u.v!, u.lane as LaneId, u.at, u.poi, () => { u.state = 'home'; u.v!.priority = false; });
  }
  /** ヘリは、降りたら次に出られる */
  settle() { for (const u of this.facilities.units) if (u.heli && (u.state === 'back' || u.state === 'patrol') && u.heli.mode === 'home') u.state = 'home'; }

  /** 平和なときの見回り */
  patrol(): Unit | null {
    const idle = this.facilities.units.filter((u) => u.state === 'home' && this.facilities.active(u.facility) && this.facilities.ready(u));
    if (!idle.length) return null;
    const u = this.rng.pick(idle);
    u.state = 'patrol'; u.t = 0;
    if (u.heli) { u.heli.tour(); return u; }
    if (u.ship) { const [x, z] = this.rng.pick(this.sea!.def.rally); this.cruise(u, { x, z }); u.ship.priority = false; return u; }
    if (u.rail) { if (!this.railway!.tour(u.rail, this.rng.next(), () => { u.state = 'home'; })) u.state = 'home'; return u; }
    const lanes = [...LANES.values()].filter((l) => !l.outside), l = this.rng.pick(lanes), at = l.path.length * 0.6;
    u.lane = l.id; u.at = at;
    this.traffic.dispatch(u.v!, l.id, at, () => { if (u.state === 'patrol') this.sendHome(u); }, this.hooks.avoid());
    return u;
  }
  /** 船を出して、着いたら帰る */
  cruise(u: Unit, to: { x: number; z: number }) {
    u.state = 'patrol'; u.t = 0;
    this.sea!.dispatch(u.ship!, to, () => { if (u.state === 'patrol') this.sendHome(u); });
  }
  /** いたずら者を追って、街の出口のほうへ走る。追いつけないので、着いたら帰る */
  pursue(u: Unit, side: 1 | -1) {
    const l = [...LANES.values()].filter((x) => !x.outside && x.to === neighbors(MAP.entries[side < 0 ? 0 : 1], true)[0])[0];
    if (!l || !u.v) return;
    u.state = 'patrol'; u.t = 0; u.lane = l.id; u.at = l.path.length * 0.8; u.v.priority = true;
    this.hooks.onDepart(u);
    this.traffic.dispatch(u.v, l.id, u.at, () => { if (u.state === 'patrol') this.sendHome(u); }, this.hooks.avoid());
  }
  /** 人の受け持ちを、すべて外す（場面の切り替え） */
  release(list: readonly Person[]) { for (const p of list) { p.task = null; p.act = null; p.look = null; p.path = []; p.then = null; } }
}

import { Rng, clamp01, damp } from '../utils/math';
import { BALANCE } from './config/balance';
import { nodeDef } from './config/layout';
import { VEHICLE_SPECS } from './config/vehicles';
import { canGo, resumePhase, type Phase } from './core/phase';
import { MAP } from './maps';
import type { IncidentKind } from './maps/types';
import { Encounter } from './systems/boss/encounter';
import { DispatchSystem } from './systems/dispatch/dispatch';
import { Animal, type AnimalJob, type AnimalKind } from './systems/events/animal';
import { dashWay, Rascal } from './systems/events/prank';
import { FacilitySystem, type Unit } from './systems/facilities/facilities';
import { IncidentSystem, parseIncidentId, type Incident } from './systems/incidents/incidents';
import { Parade, roadside } from './systems/parade/parade';
import { PeopleSystem, type Person } from './systems/population/people';
import { isBig, PropSystem } from './systems/repair/props';
import { LANES, type LaneId } from './systems/traffic/roadGraph';
import { TrafficSystem, type Vehicle } from './systems/traffic/traffic';
import { railPosition, TrainSystem } from './systems/traffic/train';
import type { MapSave } from '../persistence/save';

export type SfxName = 'engine' | 'horn' | 'siren' | 'construction' | 'cat' | 'dog' | 'topple' | 'repair' | 'coin' | 'powerup' | 'tap' | 'hammer' | 'helicopter' | 'train' | 'duck' | 'splash'
  | 'roar' | 'stomp' | 'tumble' | 'getup' | 'cheer' | 'fire' | 'bucket' | 'rescue' | 'buildstart' | 'builddone' | 'surrender' | 'fanfare' | 'rest';
export type FxKind = 'star' | 'heart' | 'puff' | 'confetti' | 'note' | 'water' | 'zzz' | 'leaf' | 'smoke';
export type Mood = 'town' | 'invasion' | 'recovery' | 'battle' | 'parade';
export type SimEvent =
  | { type: 'sfx'; name: SfxName; rate?: number; volume?: number }
  | { type: 'fx'; kind: FxKind; x: number; y: number; z: number; n: number; tx?: number; tz?: number }
  | { type: 'mood'; mood: Mood }
  | { type: 'structure' }
  | { type: 'phase'; phase: Phase }
  /** 報酬のコインが、画面の残高へ飛んでいく */
  | { type: 'reward'; amount: number; x: number; y: number; z: number }
  /** 施設の画面を開いてほしい */
  | { type: 'facility'; id: string }
  /** 場面の切り替え。画面が隠れているあいだに、街を並べ替える */
  | { type: 'wipe' };

/** 保存データとのやりとり。シミュレーションは、保存のしかたを知らない。 */
export interface GameBridge {
  coins(): number;
  /** 初回の襲来を記録し、起きる事件の番号を受け取る */
  beginInvasion(): string[];
  /** 報酬を渡す。渡し済みなら 0 */
  reward(id: string, amount: number): number;
  save(p: Partial<MapSave>): void;
}
export interface Goal { type: 'rescue' | 'repair' | 'build' | 'boss' | 'cheer'; id: string; kind?: IncidentKind; x: number; y: number; z: number }
export interface Tappable { id: string; x: number; y: number; z: number; r: number; /** 小さいほど選ばれやすい */ bias?: number }

const WIPE = 0.75;
type Stats = MapSave['stats'];

/**
 * 街のすべての状態。React にも Three.js にも依存しない。
 * 描画側は毎フレーム update() を呼び、値を読むだけ。音やパーティクルは on() で受け取る。
 */
export class ToyTownSim {
  readonly rng: Rng;
  readonly traffic: TrafficSystem;
  readonly props = new PropSystem();
  readonly train = new TrainSystem();
  readonly people: PeopleSystem;
  readonly incidents = new IncidentSystem();
  readonly facilities: FacilitySystem;
  readonly dispatch: DispatchSystem;
  phase: Phase;
  phaseT = 0;
  time = 0;
  speed = 1;
  encounter: Encounter | null = null;
  parade: Parade | null = null;
  animal: Animal | null = null;
  rascal: Rascal | null = null;
  readonly toy = { visible: false, x: 0, y: 0, z: 0, t: 0, kind: 'cat' as AnimalKind };
  /** 道路のひび 0〜1 */
  readonly cracks: number[] = MAP.roadSpots.map(() => 0);
  readonly gifts = new Set<string>();
  readonly stats: Stats;
  bossWins: number;
  /** 街の元気 0〜1。直した割合。光と空の色、車や電車の動きに使う */
  life = 1;
  /** 画面の揺れ 0〜1 */
  quake = 0;
  /** 操作のない時間 */
  idle = 0;
  playHop = 0; duckHop = 0; fountain = 0; gasHop = 0; ferrisBoost = 0;
  /** 終了時の襲来が終わり、休憩に入ってよい */
  ended = false;
  private epoch: number;
  private seq: number;
  private damage: number;
  private trickleIn = 5;
  private patrolIn = 6;
  private assistIn = 0;
  private selfIn = new Map<string, number>();
  private bits = 0;
  private wipe: { t: number; then: () => void } | null = null;
  private plan: { target: string; x: number; z: number }[] = [];
  private session = false;
  private goalNow: Goal | null = null;
  private goalT = 0;
  private lastKind: IncidentKind | null = null;
  /** 前の建設から直した数。続けて建てず、働く車の活躍をはさむ */
  private sinceBuild = 9;
  private listeners = new Set<(e: SimEvent) => void>();

  constructor(private readonly bridge: GameBridge, start: MapSave, seed?: number) {
    this.rng = new Rng(seed);
    this.traffic = new TrafficSystem(this.rng);
    this.traffic.onHonk = (v) => this.sfx('horn', VEHICLE_SPECS[v.kind].pitch, 0.3);
    this.people = new PeopleSystem(MAP.people, this.rng);
    this.facilities = new FacilitySystem(this.traffic, this.people);
    this.dispatch = new DispatchSystem(this.incidents, this.facilities, this.people, this.traffic, this.rng, {
      onSolved: (i, u) => this.solved(i, u),
      onStart: (i) => this.started(i),
      onDepart: (u) => {
        const f = this.facilities.get(u.facility); f.hop = 1;
        if (u.heli) this.sfx('helicopter', 1, 0.4);
        else this.sfx(u.facility === 'works' ? 'engine' : 'siren', u.facility === 'hospital' ? 1.15 : u.facility === 'police' ? 1.25 : 1, 0.45);
      },
      avoid: () => this.avoidLanes(),
    });
    for (const c of MAP.cars) this.traffic.spawnCivil(c.kind, c.color, c.lane as LaneId);
    this.props.onLanded = (p) => {
      this.sfx('topple', isBig(p) ? 0.85 : 1.15, 0.7);
      this.fx('puff', p.x + Math.sin(p.fall) * 1.6, 0.4, p.z + Math.cos(p.fall) * 1.6, 7);
      this.syncSignals();
    };
    this.train.onDepart = () => this.sfx('train', 1, 0.25);
    this.facilities.onBuilt = (f) => {
      this.sfx('builddone');
      this.fx('confetti', f.def.x, 3.5, f.def.z, 30); this.fx('star', f.def.x, 2.5, f.def.z, 14);
      for (const p of this.people.list) if (p.state === 'idle' && !p.task) this.people.cheer(p);
      this.emit({ type: 'structure' });
    };

    this.stats = { ...start.stats };
    this.bossWins = start.bossWins; this.epoch = start.epoch; this.seq = start.seq; this.damage = Math.max(start.damage, start.open.length);
    for (const g of start.gifts) this.addGift(g);
    for (const [id, n] of Object.entries(start.facilities)) this.facilities.setLevel(id, n, false);
    this.phase = resumePhase(start.phase);
    if (this.phase === 'COOLDOWN') this.phase = 'DEVASTATED';
    for (const id of start.open) this.restore(id);
    this.syncSignals();
    this.syncLife();
    if (this.phase !== start.phase) bridge.save({ phase: this.phase });
  }

  on(fn: (e: SimEvent) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit(e: SimEvent) { for (const l of this.listeners) l(e); }
  private sfx(name: SfxName, rate = 1, volume = 1) { this.emit({ type: 'sfx', name, rate, volume }); }
  private fx(kind: FxKind, x: number, y: number, z: number, n: number, tx?: number, tz?: number) { this.emit({ type: 'fx', kind, x, y, z, n, tx, tz }); }
  get mood(): Mood {
    switch (this.phase) {
      case 'BOSS_INVASION': case 'SESSION_END_INVASION': return 'invasion';
      case 'DEVASTATED': case 'RECOVERY': return 'recovery';
      case 'BOSS_READY': case 'BOSS_BATTLE': return 'battle';
      case 'VICTORY_PARADE': return 'parade';
      default: return 'town';
    }
  }

  // ───────── 更新 ─────────

  update(frameDt: number) {
    // 処理落ちしても大きく飛ばないように、細かく分けて進める
    let left = Math.min(frameDt, 0.2) * this.speed;
    while (left > 1e-5) {
      const dt = Math.min(left, 1 / 30);
      this.step(dt);
      left -= dt;
    }
  }

  private step(dt: number) {
    this.time += dt; this.phaseT += dt; this.idle += dt; this.goalT -= dt;
    if (this.wipe) { this.wipe.t -= dt; if (this.wipe.t <= 0) { const f = this.wipe.then; this.wipe = null; f(); } }
    this.stepPhase(dt);
    this.updateAnimal(dt);
    if (this.rascal) { this.rascal.update(dt); if (this.rascal.stage === 'gone' && !this.rascal.officer) this.dropRascal(); }
    this.encounter?.update(dt);
    const b = this.encounter?.boss, a = this.animal;
    this.traffic.obstacles = [
      ...(a && Math.abs(a.x) < 24 ? [{ x: a.x, z: a.z, radius: a.radius, ignoreId: null }] : []),
      ...(b && Math.abs(b.x) < 24 ? [{ x: b.x, z: b.z, radius: b.def.radius, ignoreId: null }] : []),
    ];
    this.traffic.walkers = this.people.crossing();
    this.traffic.update(dt);
    this.train.update(dt, [this.crossingBusy(1), this.crossingBusy(-1)], this.railBlocks());
    this.people.update(dt);
    this.facilities.update(dt);
    this.props.update(dt);
    this.incidents.update(dt);
    if (!this.session) this.dispatch.update(dt);
    this.dispatch.settle();
    this.syncWork(dt);
    this.parade?.update(dt);
    const fade = (v: number, r: number) => Math.max(0, v - dt * r);
    this.ferrisBoost = fade(this.ferrisBoost, 0.2); this.playHop = fade(this.playHop, 0.8); this.duckHop = fade(this.duckHop, 0.7);
    this.fountain = fade(this.fountain, 0.3); this.gasHop = fade(this.gasHop, 1.2); this.quake = fade(this.quake, 1.6);
  }

  private crossingBusy(side: 1 | -1) {
    const near = (o: { x: number; z: number }) => o.x * side > 16.5 && Math.abs(o.z) < 5;
    return (!!this.animal && near(this.animal)) || (!!this.encounter && near(this.encounter.boss));
  }
  /** 線路の上に倒れている建物。片づくまで電車は手前で待つ */
  private railBlocks() { return this.props.broken.filter(isBig).map((p) => railPosition(p.x, p.z)); }
  private syncSignals() {
    for (const [node, s] of this.traffic.signals) {
      s.working = !this.traffic.held.has(node) && ![...this.props.props.values()].some((p) => p.kind === 'signal' && p.node === node && p.state !== 'standing');
    }
  }
  private avoidLanes(): Set<LaneId> {
    const out = new Set<LaneId>(), at = [this.animal, this.encounter?.boss].filter((o) => o != null);
    for (const o of at) for (const l of LANES.values()) {
      const p = l.path.sample(l.path.length / 2);
      if (Math.hypot(p.x - o.x, p.z - o.z) < 8) out.add(l.id);
    }
    return out;
  }

  // ───────── フェーズ ─────────

  private go(to: Phase) {
    if (!canGo(this.phase, to)) throw new Error(`phase ${this.phase} → ${to}`);
    this.phase = to; this.phaseT = 0; this.goalNow = null; this.goalT = 0;
    this.emit({ type: 'phase', phase: to });
    this.emit({ type: 'mood', mood: this.mood });
  }
  private advance(to: Phase, p: Partial<MapSave> = {}) { this.go(to); this.bridge.save({ phase: to, ...p }); }

  private stepPhase(dt: number) {
    switch (this.phase) {
      case 'INTRO': if (this.phaseT > BALANCE.intro.bossAfter) this.startInvasion(); break;
      case 'DEVASTATED': case 'RECOVERY': {
        this.syncLife();
        this.assist(dt);
        this.selfStart(dt);
        if (!this.facilities.allMax) this.trickle(dt, BALANCE.recovery.keepOpen, BALANCE.recovery.trickle);
        else if (this.phase === 'RECOVERY' && !this.incidents.pending.length && this.facilities.list.every((f) => !f.halted && f.build > 4)) {
          this.advance('BOSS_READY');
          this.sfx('roar', 0.8, 0.4);
        }
        if (this.phase === 'DEVASTATED' && (this.incidents.list.some((i) => i.state !== 'open') || !this.incidents.list.length)) this.advance('RECOVERY');
        break;
      }
      case 'BOSS_READY': if (this.phaseT > BALANCE.ready.autoStart) this.startBattle(); break;
      case 'BOSS_BATTLE': this.stepBattle(dt); break;
      case 'VICTORY_PARADE': this.stepParade(dt); break;
      case 'PEACEFUL': {
        this.trickle(dt, BALANCE.peace.maxOpen, BALANCE.peace.trickle);
        for (const i of this.incidents.open) if (i.t > BALANCE.peace.autoAfter) this.incidents.request(i.id, 'auto');
        this.patrolIn -= dt;
        if (this.patrolIn < 0) { this.patrolIn = this.rng.in(BALANCE.peace.patrolEvery); this.dispatch.patrol(); }
        break;
      }
    }
  }

  /** 街の活気。直るにつれて、止まっていた車・電車・散歩が戻る */
  private syncLife() {
    const left = this.incidents.pending.length, life = this.damage ? clamp01(1 - left / this.damage) : 1;
    this.life = life;
    const broken = this.phase === 'DEVASTATED' || this.phase === 'RECOVERY' || this.phase === 'SESSION_END_INVASION';
    const cars = this.traffic.vehicles.filter((v) => v.role === 'civil');
    cars.forEach((v, i) => { const stop = broken && life * 1.7 <= (i + 0.5) / cars.length; if (v.frozen && !stop) { v.hop = 1; v.wobble = 1; } v.frozen = stop; });
    this.train.halt = broken && life < 0.4;
    this.people.stroll = !broken || life > 0.5;
  }

  // ───────── 襲来 ─────────

  private startInvasion() {
    const open = this.bridge.beginInvasion();
    this.go('BOSS_INVASION');
    this.epoch = open.length ? parseIncidentId(open[0]!).epoch : this.epoch + 1;
    this.seq = open.length; this.damage = open.length;
    this.beginPlan(open);
  }
  /** 30分の終わり。施設が強くても止められない、終わりの合図 */
  startSessionEnd(open: readonly string[]) {
    if (!canGo(this.phase, 'SESSION_END_INVASION')) return;
    this.go('SESSION_END_INVASION');
    this.session = true;
    this.parade?.end(); this.parade = null; this.wipe = null;
    for (const u of this.facilities.units) if (u.v) { u.v.priority = false; u.v.workAt = null; u.v.scripted = false; u.v.parked = true; } else u.heli!.goHome();
    for (const v of this.traffic.vehicles) v.hidden = false;
    this.dispatch.release(this.people.list);
    for (const i of this.incidents.list) this.incidents.remove(i);
    this.traffic.held.clear();
    if (this.animal) this.animal.startLeaving();
    this.rascal?.flee();
    // みんなは、先に安全なところへ
    const down = new Set(open.map(parseIncidentId).filter((p) => p.kind === 'rescue').map((p) => Number(p.target)));
    for (const p of this.people.list) if (!down.has(p.id) && p.state !== 'down') {
      p.y = 0;
      const f = this.rng.pick(MAP.facilities);
      this.people.walkTo(p, { x: f.x + this.rng.range(-3, 3), z: f.z + 2.6 }, true, () => this.people.set(p, 'hide'));
    }
    this.beginPlan(open);
  }
  private beginPlan(open: readonly string[]) {
    this.plan = open.map((id) => { const { kind, target } = parseIncidentId(id); return { target: id, ...this.locate(kind, target) }; });
    this.encounter = new Encounter('invasion', MAP.boss, {
      smash: (x, z, r) => {
        const hit = this.plan.filter((p) => Math.hypot(p.x - x, p.z - z) < r);
        if (!hit.length) return;
        this.plan = this.plan.filter((p) => !hit.includes(p));
        for (const p of hit) this.smash(p.target);
      },
      roar: () => { this.sfx('roar'); this.quake = 0.6; },
      step: (b) => { this.quake = Math.max(this.quake, 0.5); if (b.onTray) { this.sfx('stomp', 0.9 + this.rng.next() * 0.2, 0.7); this.fx('puff', b.x, 0.3, b.z, 4); } for (const v of this.traffic.vehicles) if (!v.parked && Math.hypot(v.x - b.x, v.z - b.z) < 12) { v.hop = Math.max(v.hop, 0.7); if (v.role === 'civil') { v.frozen = true; v.wobble = 1; } } },
      wave: () => {}, surrender: () => {},
      done: () => {
        this.encounter = null;
        if (this.session) { this.go('COOLDOWN'); this.ended = true; return; }
        this.advance('DEVASTATED');
        for (const v of this.traffic.vehicles) if (v.role === 'civil') v.frozen = true;
        this.idle = 10;
      },
    });
  }
  /** 襲来で1つ壊れる */
  private smash(id: string) {
    const { kind, target } = parseIncidentId(id);
    this.breakThing(kind, target, false);
    if (!this.session) this.incidents.add(id, this.locate(kind, target));
  }
  private breakThing(kind: IncidentKind, target: string, instant: boolean) {
    const at = this.locate(kind, target);
    switch (kind) {
      case 'rescue': { const p = this.people.get(Number(target)); if (p) { this.people.fall(p, instant); if (!instant) { this.sfx('tumble', 0.9 + this.rng.next() * 0.3, 0.5); this.fx('star', p.x, 1.4, p.z, 3); } } break; }
      case 'building': case 'tree': if (instant) this.props.restore(target, 'fallen'); else if (this.props.topple(target) && kind === 'tree') this.fx('leaf', at.x, 2.4, at.z, 6); break;
      case 'fire': if (instant) this.props.restore(target, 'burning'); else if (this.props.ignite(target)) { this.sfx('fire', 1, 0.5); this.fx('puff', at.x, 3, at.z, 5); } break;
      case 'road': this.cracks[Number(target)] = 1; if (!instant) this.fx('puff', at.x, 0.3, at.z, 5); break;
      case 'facility': { const f = this.facilities.all.get(target); if (f) { f.halted = true; f.hop = 1; if (!instant) this.fx('puff', at.x, 2, at.z, 10); } break; }
      case 'jam': this.traffic.held.add(target); this.syncSignals(); break;
      default:
    }
  }
  private locate(kind: IncidentKind, target: string): { x: number; y: number; z: number } {
    if (kind === 'rescue') { const p = this.people.get(Number(target)); return { x: p?.x ?? 0, y: 0, z: p?.z ?? 0 }; }
    if (kind === 'road') { const r = MAP.roadSpots[Number(target)] ?? [0, 0]; return { x: r[0], y: 0, z: r[1] }; }
    if (kind === 'facility') { const f = this.facilities.all.get(target); return { x: f?.def.x ?? 0, y: 1, z: f?.def.z ?? 0 }; }
    if (kind === 'jam') { const n = nodeDef(target); return { x: n.x + 2.5, y: 0, z: n.z + 2.5 }; }
    if (kind === 'animal') return { x: this.animal?.x ?? 0, y: 1, z: this.animal?.z ?? 0 };
    const p = this.props.get(target);
    return { x: p?.x ?? 0, y: 1, z: p?.z ?? 0 };
  }
  /** 保存してあった事件を、演出なしで街に戻す */
  private restore(id: string) {
    const { kind, target } = parseIncidentId(id);
    const known = kind === 'rescue' ? !!this.people.get(Number(target)) : kind === 'road' ? this.cracks[Number(target)] !== undefined : kind === 'facility' ? this.facilities.all.has(target) : !!this.props.get(target);
    if (!known) { this.bridge.save({ open: this.savedOpen() }); return; }
    this.breakThing(kind, target, true);
    this.incidents.add(id, this.locate(kind, target));
  }

  // ───────── 事件 ─────────

  private savedOpen() { return this.incidents.pending.map((i) => i.id); }
  /** 事件を1件起こす。起こせなければ null */
  raise(kind: IncidentKind, want?: string, temp = kind === 'animal' || kind === 'jam'): Incident | null {
    const target = want ?? this.pickTarget(kind);
    if (target === null || this.incidents.at(target)) return null;
    if (kind === 'animal' && !this.startAnimal(target as AnimalKind)) return null;
    const i = this.incidents.add(`${this.epoch}|${this.seq}|${kind}|${target}`, this.locate(kind, target), temp);
    if (!i) return null;
    this.seq++;
    this.breakThing(kind, target, false);
    this.bridge.save({ seq: this.seq, ...(temp ? {} : { open: this.savedOpen() }) });
    return i;
  }
  private pickTarget(kind: IncidentKind): string | null {
    const props = (ok: (p: ReturnType<PropSystem['get']> & object) => boolean) => [...this.props.props.values()].filter((p) => p.state === 'standing' && !p.burning && !this.incidents.at(p.id) && ok(p)).map((p) => p.id);
    const list = kind === 'tree' ? props((p) => p.kind === 'tree')
      : kind === 'fire' || kind === 'rooftop' ? props((p) => p.kind === 'house')
      : kind === 'building' ? props((p) => p.kind !== 'tree' && !(isBig(p) && this.train.near(railPosition(p.x, p.z))))
      : kind === 'road' ? this.cracks.flatMap((c, i) => (c === 0 ? [String(i)] : []))
      : kind === 'jam' ? [...this.traffic.signals].filter(([n, s]) => s.working && !this.traffic.held.has(n)).map(([n]) => n)
      : kind === 'animal' ? (this.animal || this.encounter ? [] : ['cat', 'dog'])
      : kind === 'rescue' ? this.people.list.filter((p) => !p.staff && !p.task && (p.state === 'idle' || p.state === 'walk') && this.people.available(0, 0, null).length > 1).map((p) => String(p.id))
      : [];
    const b = this.encounter?.boss, clear = b ? list.filter((t) => { const p = this.locate(kind, t); return Math.hypot(p.x - b.x, p.z - b.z) > 7; }) : list;
    return clear.length ? this.rng.pick(clear) : null;
  }
  private trickle(dt: number, keep: number, every: readonly [number, number]) {
    if (this.incidents.list.length + (this.animal?.phase === 'dash' ? 1 : 0) + (this.rascal ? 1 : 0) >= keep) return;
    this.trickleIn -= dt;
    if (this.trickleIn > 0) return;
    const pool = MAP.trickle.filter((t) => this.facilities.levels >= (t.minLevels ?? 0));
    let r = this.rng.next() * pool.reduce((a, t) => a + t.weight, 0);
    const kind = pool.find((t) => (r -= t.weight) <= 0)?.kind ?? 'tree';
    this.trickleIn = this.stage(kind) ? this.rng.in(every) : 1;
  }
  /** 事件を、だれかのいたずらから始める。役者がふさがっていれば false（あとで別の事件を選び直す） */
  stage(kind: IncidentKind): boolean {
    const byAnimal = kind === 'tree' || kind === 'building' || kind === 'road';
    if (!byAnimal && kind !== 'fire' && !(kind === 'rescue' && this.rng.chance(BALANCE.pranks.boo))) return !!this.raise(kind);
    if (this.encounter || (byAnimal ? this.animal : this.rascal)) return false;
    const target = this.pickTarget(kind);
    if (target === null) return false;
    const at = this.locate(kind, target);
    if (byAnimal) {
      this.enter(this.rng.chance(0.5) ? 'cat' : 'dog', { id: `${kind}|${target}`, x: at.x, z: at.z, way: dashWay(at.x, at.z, kind === 'road' ? 2.4 : 3.6) });
      return true;
    }
    const who = kind === 'rescue' ? this.people.get(Number(target))! : null;
    // おどかされる人は、気づかずに立っている
    if (who) { who.path = []; who.then = null; this.people.set(who, 'idle'); who.t = -20; }
    this.rascal = new Rascal({ kind: kind as 'fire' | 'rescue', target, x: at.x, z: at.z }, this.people, this.rng, {
      act: () => (!who || (!who.task && who.state !== 'down' && Math.hypot(who.x - at.x, who.z - at.z) < 2)) && this.prank(kind, target),
      police: (r) => {
        const near = (o: { x: number; z: number }) => Math.hypot(o.x - r.body.x, o.z - r.body.z) < BALANCE.pranks.notice;
        if (!this.facilities.all.has('police') || !this.facilities.active('police')) return { officer: null, unit: null };
        const busy = this.incidents.pending.some((i) => i.def.facility === 'police');
        return {
          officer: this.people.list.find((p) => p.staff === 'police' && !p.task && p.state !== 'down' && near(p)) ?? null,
          unit: busy ? null : this.facilities.units.find((u) => u.facility === 'police' && u.state === 'home' && !!u.v?.parked && u.v.appear >= 1 && near(u.v)) ?? null,
        };
      },
      pursue: (u, side) => this.dispatch.pursue(u, side),
      emit: (k, p) => {
        if (k === 'peek') this.sfx('tap', 0.7, 0.4);
        else if (k === 'laugh') { this.sfx('getup', 0.8, 0.6); this.fx('note', p.x, 2, p.z, 3); }
        else if (k === 'whistle') { this.sfx('horn', 1.7, 0.4); this.fx('star', p.x, 2.2, p.z, 3); }
        else if (k === 'startled') { this.sfx('tumble', 1.4, 0.5); this.fx('star', p.x, 2.2, p.z, 6); }
        else if (k === 'dodge') this.fx('star', p.x, 1.6, p.z, 4);
        else this.fx('puff', p.x, 0.3, p.z, 1);
      },
    });
    return true;
  }
  /** いたずらの瞬間。復興中か平和なときだけ、事件になる */
  private prank(kind: IncidentKind, target: string): boolean {
    if (this.phase !== 'DEVASTATED' && this.phase !== 'RECOVERY' && this.phase !== 'PEACEFUL') return false;
    const p = this.props.get(target);
    if (p && (p.state !== 'standing' || p.burning || (kind === 'building' && isBig(p) && this.train.near(railPosition(p.x, p.z))))) return false;
    return !!this.raise(kind, target);
  }
  private dropRascal() { const r = this.rascal; if (r) this.people.guests.splice(this.people.guests.indexOf(r.body), 1); this.rascal = null; }

  /** しばらく操作がなければ、街の人が自分から少しずつ直す */
  private assist(dt: number) {
    if (this.idle < BALANCE.recovery.assistAfter) { this.assistIn = 0; return; }
    this.assistIn -= dt;
    if (this.assistIn > 0) return;
    this.assistIn = BALANCE.recovery.assistEvery;
    const g = this.nextIncident();
    if (g) this.incidents.request(g.id, 'auto');
  }

  /** 施設の人は、まず自分の施設を直す。最大まで育った施設は、手があけば自分から出動する */
  private selfStart(dt: number) {
    if (this.phaseT > BALANCE.recovery.restartAfter) for (const i of this.incidents.open) if (i.kind === 'facility') this.incidents.request(i.id, 'auto');
    for (const f of this.facilities.list) {
      if (this.facilities.active(f.def.id) < f.def.levels.length) continue;
      const left = (this.selfIn.get(f.def.id) ?? BALANCE.recovery.selfStartEvery) - dt;
      this.selfIn.set(f.def.id, left);
      if (left > 0 || !f.units.some((u) => u.state === 'home')) continue;
      const i = this.incidents.open.find((x) => x.def.facility === f.def.id && x.id !== this.goalNow?.id);
      if (i) { this.incidents.request(i.id, 'auto'); this.selfIn.set(f.def.id, BALANCE.recovery.selfStartEvery); }
    }
  }

  private started(i: Incident) {
    const s: Partial<Record<IncidentKind, SfxName>> = { building: 'hammer', road: 'hammer', tree: 'hammer', facility: 'hammer', fire: i.unit ? 'splash' : 'bucket', animal: 'tap', jam: 'tap' };
    const n = s[i.kind];
    if (n) this.sfx(i.unit && n === 'hammer' ? 'construction' : n, 1, 0.6);
    if (i.kind === 'animal' && this.animal) this.animal.sit();
    // 初めての修理は、待たせずに「なおった！」まで見せる
    if (this.stats.repaired === 0 && i.kind !== 'rescue') i.duration *= 0.4;
  }

  /** 作業中の見た目：進み具合、しぶき、ほこり */
  private syncWork(dt: number) {
    this.bits -= dt;
    const spark = this.bits < 0;
    if (spark) {
      this.bits = 0.07;
      for (const p of this.props.props.values()) if (p.burning && this.rng.chance(0.1)) this.fx('smoke', p.x + this.rng.range(-0.5, 0.5), 4.4, p.z, 1);
    }
    for (const i of this.incidents.list) {
      if (i.kind === 'animal' && this.animal) { i.x = this.animal.x; i.z = this.animal.z; }
      if (i.state !== 'working') continue;
      if (i.kind === 'building' || i.kind === 'tree' || i.kind === 'fire') this.props.work(i.target, i.progress);
      if (i.kind === 'road') this.cracks[Number(i.target)] = 1 - i.progress * 0.9;
      if (!spark) continue;
      const u = this.facilities.units.find((x) => x.id === i.unit), from = u ? (u.v ?? u.heli!) : null;
      if (i.kind === 'fire') {
        if (from) this.fx('water', from.x, u!.heli ? u!.heli.y - 0.5 : u!.v!.kind === 'ladder' ? 3.8 : 1.8, from.z, 2, i.x, i.z);
        else for (const id of i.people) { const p = this.people.get(id); if (p?.state === 'work' && Math.sin(this.time * 5 + id) > 0.85) this.fx('water', p.x, 1.3, p.z, 3, i.x, i.z); }
      } else if (i.kind === 'rescue' || i.kind === 'rooftop' || i.kind === 'animal') { if (this.rng.chance(0.14)) this.fx('heart', i.x, i.y + 1.6, i.z, 1); }
      else if (i.kind === 'jam') { if (this.rng.chance(0.1)) this.fx('note', i.x, 2, i.z, 1); }
      else if (this.rng.chance(u ? 0.4 : 0.2)) this.fx('puff', i.x + this.rng.range(-1.2, 1.2), 0.5, i.z + this.rng.range(-1.2, 1.2), 1);
    }
  }

  private solved(i: Incident, u: Unit | null) {
    const { x, z } = i;
    switch (i.kind) {
      case 'rescue': { const p = this.people.get(Number(i.target)); if (p) { this.people.getUp(p); this.sfx('getup'); this.fx('heart', x, 1.8, z, 6); } this.sfx('rescue', 1, 0.8); break; }
      case 'rooftop': { const p = this.people.list.find((q) => q.task === i.id); if (p) { p.task = null; p.act = null; const h = this.props.get(i.target)!; p.x = h.x + Math.sin(h.heading) * 2.4; p.z = h.z + Math.cos(h.heading) * 2.4; this.people.getUp(p); } this.sfx('rescue'); this.fx('heart', x, 3, z, 6); break; }
      case 'building': case 'tree': case 'fire': this.props.fix(i.target); this.sfx('repair'); this.fx('star', x, 2.6, z, 12); this.syncSignals(); break;
      case 'road': this.cracks[Number(i.target)] = 0; this.sfx('repair', 1.1); this.fx('star', x, 0.8, z, 8); break;
      case 'facility': { const f = this.facilities.get(i.target); f.halted = false; f.hop = 1; this.sfx('builddone'); this.fx('confetti', x, 3, z, 20); this.emit({ type: 'structure' }); break; }
      case 'jam': this.traffic.held.delete(i.target); this.syncSignals(); this.sfx('rescue', 1.1, 0.7); this.fx('star', x, 1.5, z, 6); break;
      case 'animal': if (this.animal) { const a = this.animal; Object.assign(this.toy, { visible: true, kind: a.kind, x: a.x + Math.sin(a.heading) * 2.6, z: a.z + Math.cos(a.heading) * 2.6, y: u?.heli ? 6 : 2.4, t: 0 }); a.giveToy(); } break;
    }
    this.sinceBuild++;
    if (i.kind === 'rescue' || i.kind === 'rooftop') this.stats.rescued++; else this.stats.repaired++;
    const paid = this.bridge.reward(i.id, i.def.reward);
    if (paid) this.emit({ type: 'reward', amount: paid, x, y: i.y + 2, z });
    this.encounter?.solved();
  }

  // ───────── 施設 ─────────

  /** 購入が済んだあとに呼ぶ。建設の演出が終わると、車が出てくる */
  build(id: string, level: number) {
    const f = this.facilities.get(id);
    this.facilities.setLevel(id, level, true);
    this.stats.built++;
    this.sinceBuild = 0;
    this.sfx('buildstart'); this.sfx('powerup', 1, 0.6);
    this.fx('puff', f.def.x, 0.6, f.def.z, 14);
    this.goalT = 0;
    this.emit({ type: 'structure' });
  }
  canBuild(id: string) { const f = this.facilities.get(id); return !f.halted && f.level < f.def.levels.length && f.build >= BALANCE.facilities.buildTime && (this.phase === 'DEVASTATED' || this.phase === 'RECOVERY' || this.phase === 'PEACEFUL'); }

  // ───────── 次にすること ─────────

  /** 次に直すとよい事件。同じことが続きすぎないように選ぶ */
  private nextIncident(): Incident | null {
    // 頼んだばかりのことも、体験したと数える。最初の「たすける」の次は、必ず「なおす」になる
    const tried = (kind: string) => this.incidents.list.some((i) => i.kind === kind && i.state !== 'open');
    const first = this.stats.rescued === 0 && !tried('rescue') ? 'rescue' : this.stats.repaired === 0 && !tried('building') ? 'building' : null;
    let best: Incident | null = null, bs = Infinity;
    for (const i of this.incidents.open) {
      const s = i.def.priority + (i.kind === this.lastKind && i.kind !== 'facility' ? 3.5 : 0) + Math.hypot(i.x, i.z) / 14 - (i.kind === first ? 50 : 0);
      if (s < bs) { bs = s; best = i; }
    }
    return best;
  }
  /** いま勧めることを1つだけ選ぶ。数字が動くたびに目移りしないよう、しばらく同じものを勧める */
  goal(): Goal | null {
    const g = this.goalNow;
    if (g && this.goalT > 0 && (g.type !== 'rescue' && g.type !== 'repair' || this.incidents.all.get(g.id)?.state === 'open')) return g;
    this.goalT = 0.4;
    return (this.goalNow = this.pickGoal());
  }
  private pickGoal(): Goal | null {
    if (this.phase === 'BOSS_READY') return { type: 'boss', id: 'boss', x: 0, y: 0, z: 0 };
    if (this.phase === 'BOSS_BATTLE') return this.encounter && !this.encounter.surrendered ? { type: 'cheer', id: 'cheer', x: 0, y: 0, z: 0 } : null;
    if (this.phase !== 'DEVASTATED' && this.phase !== 'RECOVERY' && this.phase !== 'PEACEFUL') return null;
    const learned = (this.stats.rescued > 0 || !this.incidents.open.some((i) => i.kind === 'rescue')) && (this.stats.repaired > 0 || !this.incidents.open.some((i) => i.kind === 'building'));
    if (learned && (this.sinceBuild >= 2 || !this.incidents.open.length)) {
      const coins = this.bridge.coins();
      const f = this.facilities.list.filter((x) => this.canBuild(x.def.id) && x.def.levels[x.level]!.price <= coins)
        .sort((a, b) => a.level - b.level || this.demand(b.def.id) - this.demand(a.def.id))[0];
      if (f) return { type: 'build', id: f.def.id, x: f.def.x, y: 1.5 + f.level * 0.9, z: f.def.z };
    }
    const keep = this.goalNow && this.incidents.all.get(this.goalNow.id);
    const i = keep?.state === 'open' ? keep : this.nextIncident();
    return i && { type: i.def.act === 'help' ? 'rescue' : 'repair', id: i.id, kind: i.kind, x: i.x, y: i.y, z: i.z };
  }
  private demand(id: string) { return this.incidents.list.filter((i) => i.def.facility === id).length; }
  /** 初めて触る人か。指のヒントを、ずっと出しておく */
  get learning() { return this.stats.rescued === 0 || this.stats.repaired === 0 || this.stats.built === 0; }
  /** 指のヒントを出すとき */
  get hint() { return (this.learning ? this.idle > 1.2 : this.idle > BALANCE.recovery.hintAfter) && this.phase !== 'PEACEFUL'; }

  /** 画面の大きなボタン。いま勧めていることを、そのまま実行する */
  doGoal(): Goal | null {
    const g = this.goal();
    if (!g) return null;
    this.idle = 0;
    if (g.type === 'boss') this.startBattle();
    else if (g.type === 'cheer') this.cheer();
    else if (g.type === 'build') this.emit({ type: 'facility', id: g.id });
    else this.ask(g.id);
    return g;
  }
  ask(id: string): boolean {
    const i = this.incidents.all.get(id);
    if (!i || this.phase === 'COOLDOWN' || this.session) return false;
    if (!this.incidents.request(id, 'user')) { this.sfx('tap', 1.1, 0.6); return false; }
    this.lastKind = i.kind;
    this.goalT = 0;
    this.sfx('tap', 1.3);
    this.fx('star', i.x, i.y + 1.6, i.z, 5);
    if (i.kind !== 'rescue' && this.props.get(i.target)) this.props.get(i.target)!.wiggle = 1;
    return true;
  }

  // ───────── 再戦 ─────────

  startBattle() {
    if (this.phase !== 'BOSS_READY') return;
    this.advance('BOSS_BATTLE');
    this.encounter = new Encounter('battle', MAP.boss, {
      smash: () => {},
      roar: () => { this.sfx('roar', 1, 0.9); this.quake = 0.5; },
      step: (b) => { this.quake = Math.max(this.quake, 0.35); if (b.onTray) { this.sfx('stomp', 1, 0.6); this.fx('puff', b.x, 0.3, b.z, 4); } },
      wave: (n) => this.wave(n),
      surrender: () => { this.sfx('surrender'); this.sfx('cheer', 1, 0.8); const b = this.encounter!.boss; this.fx('star', b.x, 7, b.z, 20); this.goalNow = null; for (const p of this.people.list) if (!p.task) this.people.cheer(p); },
      done: () => { this.encounter = null; this.startParade(); },
    });
  }
  private wave(n: number) {
    const kinds: IncidentKind[][] = [['fire', 'rescue', 'tree', 'building'], ['rooftop', 'fire', 'rescue', 'road'], ['rooftop', 'building', 'rescue', 'tree']];
    for (const k of kinds[(n - 1) % kinds.length]!) {
      const i = this.raise(k, undefined, true);
      if (!i) continue;
      if (k === 'rooftop') {
        const p = this.people.available(i.x, i.z, null)[0], h = this.props.get(i.target)!;
        if (!p) { this.incidents.remove(i); continue; }
        Object.assign(p, { x: h.x, y: 3.5, z: h.z, path: [], then: null });
        i.y = 3.5;
        this.people.work(p, 'guide', { x: h.x + 5, z: h.z + 6 });
        p.task = i.id;
      }
      this.incidents.request(i.id, 'auto');
    }
  }
  cheer() {
    const e = this.encounter;
    if (!e || this.phase !== 'BOSS_BATTLE') return;
    if (e.cheer()) { this.sfx('cheer', 0.95 + this.rng.next() * 0.15, 0.6); this.fx(this.rng.chance(0.5) ? 'heart' : 'star', e.boss.x, 6, e.boss.z, 5); }
    for (const p of this.people.list) if (p.state === 'idle' && !p.task) this.people.cheer(p);
  }
  private rally = 0;
  private stepBattle(dt: number) {
    const e = this.encounter;
    if (!e || e.surrendered) return;
    // 手があいた車とヘリは、ボスのまわりに集まって応援に加わる
    this.rally -= dt;
    if (e.t > 9 && this.rally < 0) {
      this.rally = 1.1;
      const u = this.facilities.units.find((x) => x.state === 'home' && (x.heli || x.v!.parked));
      if (u) this.gather(u);
    }
    if (this.bits < 0.02 && e.boss.act !== 'walk') for (const u of this.facilities.units) {
      if (u.state !== 'patrol') continue;
      if (u.heli?.mode === 'work' && this.rng.chance(0.2)) this.fx(u.facility === 'fire' ? 'water' : u.facility === 'hospital' ? 'heart' : 'star', u.heli.x, u.heli.y - 0.6, u.heli.z, 1, e.boss.x, e.boss.z);
      if (u.v?.workAt && u.facility === 'fire') this.fx('water', u.v.x, 2.4, u.v.z, 1, e.boss.x, e.boss.z);
      else if (u.v?.workAt && this.rng.chance(0.05)) this.fx('note', u.v.x, 2.4, u.v.z, 1);
    }
  }
  private gather(u: Unit) {
    const b = this.encounter!.boss, n = this.facilities.units.filter((x) => x.state === 'patrol').length;
    u.state = 'patrol'; u.t = 0; u.arrived = false;
    if (u.heli) { const a = this.facilities.helis.indexOf(u.heli) * 2.1; u.heli.fly({ x: b.x + Math.cos(a) * 4, z: b.z + Math.sin(a) * 4 }, () => {}); return; }
    const inbound = [...LANES.values()].filter((l) => l.to === MAP.boss.stand && !l.outside), l = inbound[n % inbound.length]!, at = Math.max(0.6, l.path.length - 2.6 - Math.floor(n / inbound.length) * 3.8);
    u.lane = l.id; u.at = at; u.v!.priority = true;
    this.traffic.dispatch(u.v!, l.id, at, () => { u.arrived = true; if (this.encounter) u.v!.workAt = { x: this.encounter.boss.x, z: this.encounter.boss.z, kind: 'animal' }; }, this.avoidLanes());
  }

  // ───────── パレード ─────────

  private transition(then: () => void) { this.emit({ type: 'wipe' }); this.wipe = { t: WIPE, then }; }
  private startParade() {
    this.bossWins++;
    this.advance('VICTORY_PARADE', { bossWins: this.bossWins, gifts: [...MAP.gifts], open: [], paradeDone: false });
    this.sfx('fanfare');
    this.transition(() => {
      this.clearStage();
      for (const g of MAP.gifts) this.addGift(g);
      for (const v of this.traffic.vehicles) if (v.role === 'civil') v.hidden = true;
      this.parade = new Parade(this.traffic, this.facilities.units.flatMap((u) => (u.v ? [u.v] : [])), this.facilities.helis);
      const spots = roadside(this.people.list.length);
      this.people.stroll = false;
      this.people.list.forEach((p, i) => { Object.assign(p, spots[i]); p.y = 0; this.people.set(p, 'cheer'); p.t = -i * 0.13; });
    });
  }
  /** 事件も車も人も、いったん全部片づける（画面が隠れているあいだ） */
  private clearStage() {
    for (const i of this.incidents.list) this.incidents.remove(i);
    for (const p of [...this.props.props.values()]) if (p.state !== 'standing' || p.burning) this.props.fix(p.id);
    this.cracks.fill(0); this.traffic.held.clear(); this.syncSignals();
    this.dispatch.release(this.people.list);
    for (const p of this.people.list) { p.y = 0; this.people.set(p, 'idle'); }
    this.facilities.allHome();
    this.animal = null; this.toy.visible = false; this.dropRascal();
  }
  private stepParade(dt: number) {
    const p = this.parade;
    if (!p) return;
    for (const q of this.people.list) {
      if (q.state !== 'idle') continue;
      const near = p.vehicles.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < 7);
      this.people.set(q, 'cheer'); if (near) q.hop = 1;
    }
    if (this.rng.chance(dt * 4)) { const v = this.rng.pick(p.vehicles); this.fx(this.rng.chance(0.7) ? 'confetti' : 'note', v.x, 3, v.z, 5); }
    if (this.rng.chance(dt * 3.4)) this.fx('confetti', this.rng.range(-15, 15), 8, this.rng.range(-12, 12), 16);
    if (this.rng.chance(dt * 0.22)) this.sfx('cheer', 1, 0.4);
    if (p.finished && !this.wipe) {
      this.transition(() => {
        p.end(); this.parade = null;
        this.clearStage();
        for (const q of this.people.list) { q.x = q.home.x; q.z = q.home.z; }
        for (const v of this.traffic.vehicles) { v.hidden = false; v.frozen = false; }
        this.people.stroll = true; this.trickleIn = 12; this.damage = 0;
        this.advance('PEACEFUL', { paradeDone: true });
        this.syncLife();
      });
    }
  }
  private addGift(id: string) {
    if (this.gifts.has(id)) return;
    this.gifts.add(id);
    if (id === 'bus') this.traffic.spawnCivil('bus', '#ff7043', 'w>c');
    if (id === 'icecream') this.traffic.spawnCivil('icecream', '#fff4f8', 'c>e');
    this.emit({ type: 'structure' });
  }

  // ───────── 動物 ─────────

  private startAnimal(kind: AnimalKind): boolean {
    if (this.animal || this.encounter) return false;
    this.enter(kind, null);
    return true;
  }
  private enter(kind: AnimalKind, job: AnimalJob | null) {
    this.animal = new Animal(kind, this.rng.chance(0.5) ? 'wo' : 'eo', {
      rng: this.rng,
      findToppleTarget: (x, z, r) => {
        if (this.incidents.list.length >= 5) return null;
        const near = [...this.props.props.values()].filter((p) => p.state === 'standing' && !p.burning && !this.incidents.at(p.id) && Math.hypot(p.x - x, p.z - z) < r && !(isBig(p) && this.train.near(railPosition(p.x, p.z))));
        return near.length ? this.rng.pick(near) : null;
      },
      topple: (id) => {
        if (job) { const [k, t] = id.split('|') as [IncidentKind, string]; this.prank(k, t); return; }
        this.raise(this.props.get(id)!.kind === 'tree' ? 'tree' : 'building', id);
      },
      chaseNode: () => this.chaseNode(),
      emit: (k, a) => {
        if (k === 'meow') this.sfx('cat', 0.82 + this.rng.next() * 0.12, 0.8);
        if (k === 'bark') this.sfx('dog', 0.82 + this.rng.next() * 0.12, 0.7);
        if (k === 'love') this.fx('heart', a.x, 4.4, a.z, 9);
        if (k === 'zzz') this.fx('zzz', a.x + Math.sin(a.heading) * 1.8, 3, a.z + Math.cos(a.heading) * 1.8, 3);
      },
    }, job);
  }
  private chaseNode(): string | null {
    const a = this.animal;
    if (!a) return null;
    let target = this.traffic.vehicles.find((v) => v.chased);
    if (!target || Math.hypot(target.x - a.x, target.z - a.z) > 16 || target.legs[0]?.kind === 'wait') {
      if (target) target.chased = false;
      target = this.traffic.vehicles.filter((v) => v.role === 'civil' && !v.frozen && v.legs[0]?.kind === 'lane')
        .sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
      if (target) { target.chased = true; target.hop = 1; this.sfx('horn', VEHICLE_SPECS[target.kind].pitch, 0.4); }
    }
    return target?.legs.find((l) => l.kind === 'lane')?.to ?? null;
  }
  private updateAnimal(dt: number) {
    const a = this.animal;
    if (!a) return;
    a.update(dt);
    // 駆けぬけるときは、そばの車がびっくりしてはねる
    if (a.phase === 'dash' || a.phase === 'flee') for (const v of this.traffic.vehicles) if (!v.parked && v.hop <= 0 && Math.hypot(v.x - a.x, v.z - a.z) < 3.4) { v.hop = 0.8; this.sfx('horn', VEHICLE_SPECS[v.kind].pitch, 0.25); }
    const toy = this.toy;
    if (toy.visible) {
      const rest = toy.kind === 'cat' ? 0.75 : 0.45;
      toy.t += dt;
      if (toy.y > rest) toy.y = Math.max(rest, toy.y - (2 + toy.t * 9) * dt);
      const want = a.phase === 'play' ? 3 + Math.sin(toy.t * 5) * 0.5 : 3.1;
      toy.x = damp(toy.x, a.x + Math.sin(a.heading) * want, 8, dt); toy.z = damp(toy.z, a.z + Math.cos(a.heading) * want, 8, dt);
    }
    const i = this.incidents.find('animal', a.kind);
    // 迎えが決まったら、そこで待つ。自分から帰ったら、事件は消える
    if (i && (i.state === 'going' || i.state === 'working') && a.onTray) a.sit();
    if (i && (a.phase === 'leave' || a.phase === 'gone')) this.dispatch.cancel(i);
    if (a.phase === 'gone') { for (const v of this.traffic.vehicles) v.chased = false; this.animal = null; toy.visible = false; }
  }

  // ───────── タップ ─────────

  tappables(): Tappable[] {
    const out: Tappable[] = [];
    if (this.phase === 'COOLDOWN' || this.session) return out;
    const a = this.animal, b = this.encounter?.boss;
    for (const i of this.incidents.list) if (i.state === 'open' && !this.encounter) {
      const p = this.props.get(i.target), k = p && p.state !== 'standing' ? 1.6 : 0, big = p ? isBig(p) : i.kind === 'facility' || i.kind === 'animal';
      out.push({ id: `inc:${i.id}`, x: i.x + (p ? Math.sin(p.fall) * k : 0), y: i.kind === 'rescue' ? 0.4 : i.kind === 'road' ? 0.2 : i.kind === 'animal' ? 2 : 1, z: i.z + (p ? Math.cos(p.fall) * k : 0), r: big ? 2.8 : 1.7, bias: 0.6 });
    }
    for (const f of this.facilities.list) if (!f.halted) out.push({ id: `fac:${f.def.id}`, x: f.def.x, y: f.level ? 1.6 : 0.3, z: f.def.z - 0.6, r: 3.6 });
    if (b) out.push({ id: 'boss', x: b.x, y: 3 + b.y, z: b.z, r: 3.6, bias: 0.8 });
    const r = this.rascal?.body;
    if (r && Math.abs(r.x) < 24) out.push({ id: 'rascal', x: r.x, y: r.y + 0.9, z: r.z, r: 1.6, bias: 0.5 });
    if (a) out.push({ id: 'animal', x: a.x, y: 2 + a.y, z: a.z, r: 2.8 });
    for (const v of this.traffic.vehicles) if (!v.hidden && !v.parked) out.push({ id: `car:${v.id}`, x: v.x, y: 0.8 + v.y, z: v.z, r: 1.4 });
    for (const p of this.props.props.values()) if (p.state === 'standing' && !this.incidents.at(p.id)) out.push({ id: `prop:${p.id}`, x: p.x, y: p.kind === 'signal' || p.kind === 'lamp' ? 2.5 : 1.6, z: p.z, r: isBig(p) ? 2.2 : 1 });
    out.push({ id: 'gas', x: 7.4, y: 1.8, z: 14.4, r: 2.6 }, { id: 'ducks', x: 17.3, y: 0.3, z: 9.1, r: 2 }, { id: 'fountain', x: -8.2, y: 0.8, z: 15.4, r: 1.4 }, { id: 'play', x: -4.9, y: 1, z: 15.6, r: 1.8 });
    if (this.gifts.has('ferris')) out.push({ id: 'ferris', x: -15.6, y: 4, z: 15, r: 2.8 });
    this.facilities.helis.forEach((h, i) => { if (h.mode !== 'home') out.push({ id: `heli:${i}`, x: h.x, y: h.y + 0.7, z: h.z, r: 1.6 }); });
    for (const o of [0, 4.4]) { const t = this.train.sample(o); out.push({ id: 'train', x: t.x, y: 0.9, z: t.z, r: 1.9 }); }
    for (const p of this.people.list) if (p.state !== 'down' && p.state !== 'hide') out.push({ id: `person:${p.id}`, x: p.x, y: p.y + 0.8, z: p.z, r: 0.75 });
    return out;
  }

  tap(id: string) {
    this.idle = 0;
    if (this.phase === 'COOLDOWN' || this.session) return;
    const cut = id.indexOf(':'), kind = cut < 0 ? id : id.slice(0, cut), key = cut < 0 ? '' : id.slice(cut + 1);
    switch (kind) {
      case 'inc': this.ask(key); break;
      case 'fac': {
        const f = this.facilities.get(key); f.hop = 1; this.sfx('tap', 0.9);
        if (this.canBuild(key)) this.emit({ type: 'facility', id: key }); else this.fx('star', f.def.x, 3, f.def.z, 5);
        break;
      }
      case 'boss': { const b = this.encounter?.boss; if (!b) break; if (this.phase === 'BOSS_BATTLE') this.cheer(); else { b.tickle = 1; this.sfx('roar', 1.4, 0.4); this.fx('star', b.x, 6, b.z, 4); } break; }
      case 'rascal': this.rascal?.caughtLooking(); break;
      case 'animal': this.animal?.pet(); { const i = this.animal && this.incidents.find('animal', this.animal.kind); if (i) this.incidents.request(i.id, 'user'); } break;
      case 'car': { const v = this.traffic.vehicles.find((c) => c.id === Number(key)); if (v) this.tapCar(v); break; }
      case 'person': { const p = this.people.get(Number(key)); if (p) this.tapPerson(p); break; }
      case 'prop': this.tapProp(key); break;
      case 'gas': this.gasHop = 1; this.sfx('coin', 0.8, 0.5); this.fx('star', 7.4, 3.6, 14, 4); break;
      case 'ducks': this.duckHop = 1; this.sfx('duck', 1.1); this.fx('note', 17.3, 1, 9.1, 3); break;
      case 'fountain': this.fountain = 1; this.sfx('splash', 1.2, 0.5); break;
      case 'play': this.playHop = 1; this.sfx('tap', 1.2); this.fx('star', -4.9, 2.4, 15.6, 5); break;
      case 'ferris': this.ferrisBoost = 1; this.sfx('powerup', 1.15, 0.45); this.fx('note', -15.6, 7, 15, 5); break;
      case 'heli': this.sfx('helicopter', 1, 0.6); { const h = this.facilities.helis[Number(key)]; if (h) this.fx('star', h.x, h.y, h.z, 4); } break;
      case 'train': this.train.hop = 1; this.sfx('train'); { const t = this.train.sample(0); this.fx('puff', t.x, 2.2, t.z, 5); } break;
    }
  }
  private tapCar(v: Vehicle) {
    v.hop = 1; v.boost = v.frozen ? 0 : 1.4; v.blink = 1;
    if (v.role === 'service' && v.kind !== 'dump' && v.kind !== 'excavator' && v.kind !== 'crane') this.sfx('siren', 1.05, 0.5); else this.sfx('horn', VEHICLE_SPECS[v.kind].pitch);
    this.fx(v.kind === 'icecream' ? 'heart' : 'note', v.x, 2.2, v.z, 3);
  }
  private tapPerson(p: Person) { p.hop = 1; this.sfx('tap', 1.4); this.fx('heart', p.x, p.y + 2, p.z, 2); if (!p.task) this.people.cheer(p); }
  tapGround(x: number, z: number) { this.idle = Math.min(this.idle, 3); this.sfx('tap', 1.15, 0.5); this.fx('star', x, 0.4, z, 2); }
  private tapProp(id: string) {
    const p = this.props.get(id);
    if (!p) return;
    p.wiggle = 1;
    if (p.kind === 'signal') { this.traffic.signals.get(p.node!)?.press(); this.sfx('tap', 1.3); this.fx('star', p.x, 3, p.z, 2); }
    else if (p.kind === 'tree') { this.sfx('tap', 0.75); this.fx('leaf', p.x, 2.4, p.z, 7); }
    else if (p.kind === 'clock') { this.sfx('coin', 0.7, 0.7); this.fx('note', p.x, 5, p.z, 4); }
    else if (p.kind === 'shop') { this.sfx('coin', 1, 0.6); this.fx('heart', p.x, 3.4, p.z, 5); }
    else { this.sfx('tap', 0.9 + clamp01((p.variant ?? 0) / 6) * 0.5); this.fx(p.kind === 'house' ? 'note' : 'star', p.x, 3.4, p.z, 3); }
  }

  // ───────── 開発用 ─────────

  /** デバッグ専用。フェーズを飛ばす（ふだんの遷移の決まりを通らない） */
  debugPhase(to: 'INTRO' | 'BOSS_INVASION' | 'DEVASTATED' | 'BOSS_READY' | 'BOSS_BATTLE' | 'VICTORY_PARADE' | 'PEACEFUL') {
    this.parade?.end(); this.parade = null; this.encounter = null; this.wipe = null;
    this.clearStage();
    for (const v of this.traffic.vehicles) { v.hidden = false; v.frozen = false; }
    if (to === 'DEVASTATED') {
      const open = this.bridge.beginInvasion();
      this.epoch = parseIncidentId(open[0]!).epoch; this.seq = this.damage = open.length;
      for (const id of open) this.restore(id);
      this.syncSignals();
    }
    this.phase = to === 'BOSS_INVASION' ? 'INTRO' : to === 'BOSS_BATTLE' ? 'BOSS_READY' : to;
    this.phaseT = 0; this.goalNow = null;
    this.bridge.save({ phase: this.phase, ...(to === 'DEVASTATED' ? {} : { open: [] }) });
    this.syncLife();
    this.emit({ type: 'phase', phase: this.phase }); this.emit({ type: 'mood', mood: this.mood });
    if (to === 'BOSS_INVASION') this.startInvasion();
    if (to === 'BOSS_BATTLE') this.startBattle();
    if (to === 'VICTORY_PARADE') { this.phase = 'BOSS_BATTLE'; this.startParade(); }
  }
  /** デバッグ専用。施設のレベルを、演出なしで上げる */
  debugLevel(id: string, level: number) { this.facilities.setLevel(id, level, false); this.emit({ type: 'structure' }); }
  /** 動作確認用の要約 */
  snapshot() {
    const b = this.encounter?.boss;
    return {
      time: this.time, phase: this.phase, idle: this.idle, goal: this.goal(), vehicles: this.traffic.vehicles.length, epoch: this.epoch, bossWins: this.bossWins,
      boss: b ? { act: b.act, x: b.x, power: this.encounter!.power } : null, parade: this.parade?.progress ?? null, animal: this.animal?.phase ?? null, rascal: this.rascal?.stage ?? null, chasing: !!this.rascal?.officer,
      levels: Object.fromEntries(this.facilities.list.map((f) => [f.def.id, f.level])), halted: this.facilities.list.filter((f) => f.halted).map((f) => f.def.id),
      standing: this.people.list.filter((p) => p.state !== 'down').length,
      incidents: this.incidents.list.map((i) => ({ id: i.id, kind: i.kind, state: i.state, progress: i.progress, unit: i.unit, people: i.people })),
      queue: this.dispatch.queue.map((i) => i.id), units: this.facilities.units.map((u) => ({ id: u.id, state: u.state })),
    };
  }
}

import { Rng, clamp01, damp } from '../utils/math';
import { BALANCE } from './config/balance';
import { groundY, nodeDef } from './config/layout';
import { VEHICLE_SPECS } from './config/vehicles';
import { canGo, resumeFrom, type Phase } from './core/phase';
import { MAP } from './maps';
import type { IncidentKind, IncidentOn, Mood, Prankster, PropKind } from './maps/types';
import type { SfxName } from '../audio/names';
import type { Aircraft } from './systems/air/aircraft';
import { AirSystem, type AirBlock, type AirNews } from './systems/air/air';
import type { Boss } from './systems/boss/boss';
import { Encounter } from './systems/boss/encounter';
import { metalBoss } from './systems/boss/metal';
import { DispatchSystem } from './systems/dispatch/dispatch';
import { Animal, type AnimalJob, type AnimalKind } from './systems/events/animal';
import { dashWay, Rascal } from './systems/events/prank';
import { FacilitySystem, type Unit } from './systems/facilities/facilities';
import { incidentDef, IncidentSystem, isMetal, isRaid, parseIncidentId, type Incident } from './systems/incidents/incidents';
import { Parade, roadside } from './systems/parade/parade';
import { PeopleSystem, type Person } from './systems/population/people';
import { nearestWalk } from './systems/population/walkways';
import { isBig, PropSystem, type Prop } from './systems/repair/props';
import { RailwaySystem, type RailCar, type RailNews, type Train } from './systems/rail/railway';
import { RopewaySystem } from './systems/rail/ropeway';
import { SeaSystem } from './systems/sea/sea';
import type { Ship } from './systems/sea/ship';
import { Squirt } from './systems/sea/squirt';
import { LANES, type LaneId } from './systems/traffic/roadGraph';
import { TrafficSystem, type Vehicle } from './systems/traffic/traffic';
import { railPosition, TrainSystem } from './systems/traffic/train';
import { ALLIES, ARMS, BATTLE, type Arm } from './config/battle';
import { Battle, type Source } from './systems/boss/battle';
import type { MapSave } from '../persistence/save';

export type FxKind = 'star' | 'heart' | 'puff' | 'confetti' | 'note' | 'water' | 'zzz' | 'leaf' | 'smoke';
export type SimEvent =
  | { type: 'sfx'; name: SfxName; rate?: number; volume?: number }
  | { type: 'fx'; kind: FxKind; x: number; y: number; z: number; n: number; tx?: number; tz?: number }
  | { type: 'mood'; mood: Mood }
  | { type: 'structure' }
  | { type: 'phase'; phase: Phase }
  /** 報酬のコインが、画面の残高へ飛んでいく。big は、枚数を大きく見せるごほうび */
  | { type: 'reward'; amount: number; x: number; y: number; z: number; big?: boolean }
  /** 施設の画面を開いてほしい */
  | { type: 'facility'; id: string }
  /** 場面の切り替え。画面が隠れているあいだに、街を並べ替える */
  | { type: 'wipe' }
  /** 声で伝えられる出来事。声にするかどうかは、受け手が決める */
  | { type: 'news'; news: News };
export type News =
  | { what: 'solved'; kind: IncidentKind; on: IncidentOn; person: boolean }
  /** おてつだいの仕事が来た */
  | { what: 'job' }
  /** 滑走路や線路が直って、最初の1つが動きだした */
  | { what: 'reopen' }
  | { what: 'surrender' }
  /** 再戦の実況 */
  | { what: 'battle'; at: 'attack' | 'nice' | 'almost' | 'special' | 'go' }
  /** いたずらの前に、追い返した */
  | { what: 'shoo' }
  /** パレードのごほうびがあることを知らせる / もらった */
  | { what: 'parade'; amount: number } | { what: 'bonus'; amount: number }
  /** 必殺技が始まった */
  | { what: 'finale' }
  /** 働く車や船の出動。by は施設の番号か、船なら ship */
  | { what: 'depart'; by: string }
  /** 施設ができあがった。cars は、道を走る車が加わったか */
  | { what: 'built'; level: number; cars: boolean };

/** 保存データとのやりとり。シミュレーションは、保存のしかたを知らない。 */
export interface GameBridge {
  coins(): number;
  /** 初回の襲来を記録し、起きる事件の番号を受け取る */
  beginInvasion(): string[];
  /** 再襲来（休憩明け・全マップクリア後の予定）を記録する。約束がもうなければ、空 */
  beginReturn(): string[];
  /** 報酬を渡す。渡し済みなら 0 */
  reward(id: string, amount: number): number;
  /** 事件ではないごほうびを渡す。渡し済みなら 0 */
  bonus(id: string, amount: number): number;
  /** もう渡したごほうびか */
  given(id: string): boolean;
  /** 前に渡しそびれていたコインを、まとめて渡す */
  collect(): number;
  save(p: Partial<MapSave>): void;
}
export interface Goal { type: 'rescue' | 'repair' | 'job' | 'build' | 'boss' | 'attack' | 'special'; id: string; kind?: IncidentKind; x: number; y: number; z: number }
export interface Tappable { id: string; x: number; y: number; z: number; r: number; /** 小さいほど選ばれやすい */ bias?: number }

const WIPE = 0.75;
/** その場かぎりの事件 */
const TEMP: readonly IncidentOn[] = ['animal', 'node', 'job'];
/** 倒れたときの音。ほかは積み木の音 */
const LANDED: Partial<Record<PropKind, SfxName>> = { container: 'container', boat: 'splashdown', pier: 'splashdown' };
/** 海に浮かぶものや、地面の落とし物・小鳥。k は 0（ない）〜1（ある） */
export interface Float { kind: IncidentKind | null; k: number; on: boolean; who: Person | null; fromX: number; fromZ: number }
/** 「おてつだい」の場所。before: 仕事の前に置いてあるもの / after: できあがったもの。どちらも 0〜1 */
export interface Job { before: number; after: number; /** できあがりを見せる、残りの秒数 */ stay: number }
type Stats = MapSave['stats'];

/**
 * 街のすべての状態。React にも Three.js にも依存しない。
 * 描画側は毎フレーム update() を呼び、値を読むだけ。音やパーティクルは on() で受け取る。
 */
let count = 0;
export class ToyTownSim {
  /** 作った順の番号。画面を作り直すための目印 */
  readonly uid = ++count;
  readonly rng: Rng;
  readonly traffic: TrafficSystem;
  readonly props = new PropSystem();
  /** 線路のあるマップだけ */
  readonly train: TrainSystem | null = MAP.rail ? new TrainSystem() : null;
  /** 海のあるマップだけ */
  readonly sea: SeaSystem | null;
  /** 空港のあるマップだけ */
  readonly air: AirSystem | null;
  /** 山の鉄道とロープウェイのあるマップだけ */
  readonly railway: RailwaySystem | null;
  readonly ropeway: RopewaySystem | null = MAP.ropeway ? new RopewaySystem(MAP.ropeway) : null;
  /** 海の上、または地面で、物が現れる場所 */
  readonly spots = MAP.sea?.spots ?? MAP.spots ?? [];
  readonly floats: Float[] = this.spots.map(() => ({ kind: null, k: 0, on: false, who: null, fromX: 0, fromZ: 0 }));
  readonly jobs: Job[] = MAP.jobs.map(() => ({ before: 0, after: 0, stay: 0 }));
  squirt: Squirt | null = null;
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
  /** 触って遊べるものの、揺れ 0〜1 */
  readonly toys: Record<string, number> = Object.fromEntries(MAP.toys.map((t) => [t.id, 0]));
  /** 休憩明けの再襲来が、まだ残っている */
  back: boolean;
  private jobIn: number;
  private jobNext: number;
  /** いまの被害と再戦が、メタルボスのもの */
  metal: boolean;
  /** ボスが、街へ来る前から待っていた。着いたら、すぐに始める */
  private rush: boolean;
  /** 壊す途中を保存しながら進む襲来（初回と終わりの襲来は、途中から続けない） */
  private tracked = false;
  /** 再戦の勝ちを、もう保存した */
  private won = false;
  /** パレードのごほうびを渡してから、幕が下りるまで。まだなら null */
  private outro: number | null = null;
  /** 渡しそびれていたコインを、街が見えてから渡すまで */
  private dueIn: number | null;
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
    this.sea = MAP.sea ? new SeaSystem(MAP.sea, this.rng) : null;
    if (this.sea) this.sea.moored = MAP.props.filter((p) => p.kind === 'boat').map((p) => ({ x: p.x, z: p.z, radius: 1.2 }));
    if (this.sea) this.sea.onHorn = (v) => { if (!this.encounter) this.sfx('shiphorn', v.spec.pitch, 0.22); };
    if (this.sea) this.sea.onDock = () => { if (!this.encounter) this.sfx('dock', 1, 0.3); };
    const calm = resumeFrom(start), hurt = calm === 'DEVASTATED' || calm === 'RECOVERY' || calm === 'COOLDOWN';
    this.air = MAP.air ? new AirSystem(MAP.air, this.rng, hurt) : null;
    if (this.air) this.air.onNews = (n, a) => this.airNews(n, a);
    this.railway = MAP.railway ? new RailwaySystem(MAP.railway, hurt) : null;
    if (this.railway) {
      if (!hurt) this.railway.opening();
      this.railway.onNews = (n, p) => this.railNews(n, p);
      this.traffic.crossings = this.railway.def.crossings.map((c) => ({ x: c.at[0], z: c.at[1], road: c.road, shut: false }));
      this.people.wait = (x, z, nx, nz) => this.traffic.crossings.some((c) => c.shut && this.onRails(c, nx, nz) && !this.onRails(c, x, z));
    }
    if (this.ropeway) this.ropeway.onDepart = () => { if (!this.encounter) this.sfx('ropeway', this.rng.range(0.95, 1.05), 0.14); };
    this.facilities = new FacilitySystem(this.traffic, this.people, this.sea, this.railway);
    this.dispatch = new DispatchSystem(this.incidents, this.facilities, this.people, this.traffic, this.rng, {
      onSolved: (i, u) => this.solved(i, u),
      onStart: (i) => this.started(i),
      onDepart: (u) => {
        const f = this.facilities.get(u.facility); f.hop = 1;
        if (u.heli) this.sfx('helicopter', 1, 0.4);
        else if (u.ship) { this.sfx('shiphorn', u.ship.spec.pitch, 0.45); this.sfx('shipengine', u.ship.spec.pitch, 0.3); this.fx('water', u.ship.x, 0, u.ship.z, 6); }
        else if (u.rail) { this.sfx(f.def.call.name, f.def.call.rate, 0.35); this.sfx('engine', 1, 0.4); }
        else this.sfx(f.def.call.name, f.def.call.rate, 0.45);
        if (u.ship || u.v) this.news({ what: 'depart', by: u.ship ? 'ship' : u.facility });
      },
      avoid: () => this.avoidLanes(),
      prop: (i) => this.propOf(i),
    }, this.sea, this.railway);
    for (const c of MAP.cars) this.traffic.spawnCivil(c.kind, c.color, c.lane as LaneId);
    this.props.onLanded = (p) => {
      this.sfx(LANDED[p.kind] ?? 'topple', isBig(p) ? 0.85 : 1.15, 0.7);
      if (p.kind === 'boat' || p.kind === 'pier') { this.fx('water', p.x, 0, p.z, 10); return; }
      this.fx('puff', p.x + Math.sin(p.fall) * 1.6, 0.4, p.z + Math.cos(p.fall) * 1.6, 7);
      this.syncSignals();
    };
    if (this.train) this.train.onDepart = () => this.sfx('train', 1, 0.25);
    this.facilities.onBuilt = (f) => {
      this.sfx('builddone');
      this.fx('confetti', f.def.x, 3.5, f.def.z, 30); this.fx('star', f.def.x, 2.5, f.def.z, 14);
      for (const p of this.people.list) if (p.state === 'idle' && !p.task) this.people.cheer(p);
      this.emit({ type: 'structure' });
      this.news({ what: 'built', level: f.level, cars: !!f.def.levels[f.level - 1]?.units.length });
    };

    this.stats = { ...start.stats };
    this.bossWins = start.bossWins; this.epoch = start.epoch; this.seq = start.seq; this.damage = Math.max(start.damage, start.open.length);
    this.back = start.back || !!start.raid; this.rush = !!start.raid && calm === 'PEACEFUL'; this.metal = start.metal; this.dueIn = start.due.length ? 1.6 : null; this.jobIn = Math.max(start.jobIn, BALANCE.peace.job.first); this.jobNext = start.seq;
    for (const g of start.gifts) this.addGift(g);
    for (const [id, n] of Object.entries(start.facilities)) this.facilities.setLevel(id, n, false);
    this.phase = calm;
    if (this.phase === 'COOLDOWN') this.phase = 'DEVASTATED';
    const lost = start.open.filter((id) => (calm !== 'BOSS_INVASION' || !start.left.includes(id)) && !this.restore(id));
    // 中断したときに進んでいた作業は、進み具合はそのまま、担当を決めるところから続ける
    start.work.forEach(([id, progress], n) => { const i = this.incidents.all.get(id); if (i && this.request(id, 'auto')) { i.progress = progress; i.t = (start.work.length - n) * 0.01; } });
    this.syncSignals();
    this.syncLife();
    if (this.phase !== start.phase) bridge.save({ phase: this.phase });
    // 暴れている途中で閉じていたら、まだ壊していないものだけを、登場からもう一度
    if (calm === 'BOSS_INVASION') { this.tracked = true; this.beginPlan(start.left); }
    // 知らない事件が残っていたら、記録からも消す
    if (lost.length) bridge.save({ open: this.savedOpen() });
  }

  on(fn: (e: SimEvent) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit(e: SimEvent) { for (const l of this.listeners) l(e); }
  private news(news: News) { this.emit({ type: 'news', news }); }
  private sfx(name: SfxName, rate = 1, volume = 1) { this.emit({ type: 'sfx', name, rate, volume }); }
  private fx(kind: FxKind, x: number, y: number, z: number, n: number, tx?: number, tz?: number) { this.emit({ type: 'fx', kind, x, y: y + groundY(x, z), z, n, tx, tz }); }
  /** メタルボスが来ているか、これから再戦する */
  get shiny() { return this.metal && (this.phase === 'BOSS_INVASION' || this.phase === 'BOSS_READY' || this.phase === 'BOSS_BATTLE'); }
  /** 見せ場の途中。終わるまで、ほかの街やTOPへは移らない */
  get locked() { return this.phase === 'BOSS_BATTLE' || this.phase === 'VICTORY_PARADE'; }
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
    if (this.dueIn !== null && (this.dueIn -= dt) < 0) this.payDue();
    this.updateAnimal(dt);
    if (this.rascal) { this.rascal.update(dt); if (this.rascal.stage === 'gone' && !this.rascal.officer) this.dropRascal(); }
    this.encounter?.update(dt);
    if (this.encounter?.metal && this.encounter.boss.onTray && this.rng.chance(dt * 1.5)) { const m = this.encounter.boss; this.emit({ type: 'fx', kind: 'star', x: m.x + this.rng.range(-2.4, 2.4), y: m.y + this.rng.range(2, 6.5), z: m.z + this.rng.range(-1, 2), n: 1 }); }
    const b = this.encounter?.boss, a = this.animal;
    this.traffic.obstacles = [
      ...(a && Math.abs(a.x) < 24 ? [{ x: a.x, z: a.z, radius: a.radius, ignoreId: null }] : []),
      ...(b && b.grounded && Math.abs(b.x) < 24 ? [{ x: b.x, z: b.z, radius: b.def.radius, ignoreId: null }] : []),
      // 飛行機が通るあいだ、働く車は手前で待つ
      ...(this.air?.planes.flatMap((p) => (p.rolling && p.speed > 0.1 ? [{ x: p.x, z: p.z, radius: 1.5, ignoreId: null }] : [])) ?? []),
      // 道に落ちている岩
      ...this.floats.flatMap((f, n) => (f.on && f.kind && incidentDef(f.kind).blocks ? [{ x: this.spots[n]![0], z: this.spots[n]![1], radius: 1, ignoreId: null, civil: true }] : [])),
    ];
    if (this.railway) { this.syncRail(dt); this.railway.update(dt); this.railway.closing.forEach((on, n) => { this.traffic.crossings[n]!.shut = on; }); }
    if (this.ropeway) { this.ropeway.open = this.props.get(this.ropeway.def.prop)?.state === 'standing'; this.ropeway.hold = !!this.encounter; this.ropeway.update(dt); }
    this.traffic.walkers = this.people.crossing();
    this.traffic.update(dt);
    if (this.sea) { this.sea.obstacles = b && b.def.medium === 'sea' && b.onTray ? [{ x: b.x, z: b.z, radius: b.def.radius }] : []; this.sea.update(dt); }
    if (this.floats.length) this.updateFloats(dt);
    if (this.air) { this.syncAir(dt); this.air.update(dt); }
    this.updateJobs(dt);
    if (this.sea) this.ambience(dt);
    if (this.squirt) { this.squirt.update(dt); if (this.squirt.stage === 'gone') this.squirt = null; }
    this.train?.update(dt, [this.crossingBusy(1), this.crossingBusy(-1)], this.railBlocks());
    this.people.update(dt);
    this.facilities.update(dt);
    this.props.update(dt);
    this.incidents.update(dt);
    if (!this.session) this.dispatch.update(dt);
    this.dispatch.settle();
    this.syncWork(dt);
    this.parade?.update(dt);
    const fade = (v: number, r: number) => Math.max(0, v - dt * r);
    for (const t of MAP.toys) this.toys[t.id] = fade(this.toys[t.id]!, t.fade);
    this.quake = fade(this.quake, 1.6);
  }

  private crossingBusy(side: 1 | -1) {
    const near = (o: { x: number; z: number }) => o.x * side > 16.5 && Math.abs(o.z) < 5;
    return (!!this.animal && near(this.animal)) || (!!this.encounter && near(this.encounter.boss));
  }
  /** 線路の上に倒れている建物。片づくまで電車は手前で待つ */
  private railBlocks() { return this.props.broken.filter(isBig).map((p) => railPosition(p.x, p.z)); }
  /** 電車が近くを走っていて、いま倒すと危ない建物か */
  private byTrain(p: Prop) { return !!this.train && isBig(p) && this.train.near(railPosition(p.x, p.z)); }
  private propOf(i: Incident) { return i.def.on === 'prop' || i.def.on === 'roof' ? this.props.get(i.target) : undefined; }
  /** 海の上か */
  private wet(x: number, z: number) { return !!this.sea?.inWater(x, z); }
  private syncSignals() {
    for (const [node, s] of this.traffic.signals) {
      s.working = !this.traffic.held.has(node) && ![...this.props.props.values()].some((p) => p.kind === 'signal' && p.node === node && p.state !== 'standing');
    }
  }
  private avoidLanes(): Set<LaneId> {
    const out = new Set<LaneId>(), at = [this.animal, this.encounter?.boss.grounded ? this.encounter.boss : null].filter((o) => o != null);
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
          this.sfx(MAP.boss.voice, 0.8, 0.4);
        }
        if (this.phase === 'DEVASTATED' && (this.incidents.list.some((i) => i.state !== 'open') || !this.incidents.list.length)) this.advance('RECOVERY');
        break;
      }
      case 'BOSS_READY': if (this.phaseT > BALANCE.ready.autoStart) this.startBattle(); break;
      case 'BOSS_BATTLE': this.stepBattle(dt); break;
      case 'VICTORY_PARADE': this.stepParade(dt); break;
      case 'PEACEFUL': {
        for (const i of this.incidents.open) if (i.def.on !== 'job' && i.t > BALANCE.peace.autoAfter) this.request(i.id, 'auto');
        // ボスが来るまでは、新しいことを始めない。残っていた用事が片づいてから来る
        if (this.back) { this.offerJob(dt, false); if (this.rush ? this.phaseT > BALANCE.visits.arrive : this.phaseT > BALANCE.peace.returnAfter && !this.incidents.list.length && !this.animal && !this.rascal && !this.squirt) this.startReturn(); break; }
        this.trickle(dt, BALANCE.peace.maxOpen, BALANCE.peace.trickle);
        this.offerJob(dt);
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
    cars.forEach((v, i) => { const stop = broken && life * 1.7 <= (i + 0.5) / cars.length; if (v.frozen && !stop) { v.hop = 1; v.wobble = 1; } v.frozen = stop && (v.frozen || !this.traffic.onCrossing(v)); });
    if (this.train) this.train.halt = broken && life < 0.4;
    this.sea?.freeze(broken ? life : null);
    this.air?.freeze(broken ? life : null);
    this.people.stroll = !broken || life > 0.5;
  }

  // ───────── 襲来 ─────────

  private startReturn() {
    this.back = this.rush = false;
    const open = this.bridge.beginReturn();
    if (!open.length) return;
    this.metal = open.some(isMetal); this.tracked = true;
    this.invade(open);
  }
  private startInvasion() { this.invade(this.bridge.beginInvasion()); }
  private invade(open: readonly string[]) {
    for (const j of this.jobs) j.stay = 0;
    this.go('BOSS_INVASION');
    this.epoch = open.length ? parseIncidentId(open[0]!).epoch : this.epoch + 1;
    this.seq = open.length; this.damage = open.length;
    // 前からこわれていて、まだ直していない物は、そのまま
    this.beginPlan(open.filter((id) => !this.incidents.all.has(id)));
  }
  /** 30分の終わり。施設が強くても止められない、終わりの合図 */
  startSessionEnd(open: readonly string[]) {
    if (!canGo(this.phase, 'SESSION_END_INVASION')) return;
    this.go('SESSION_END_INVASION');
    this.session = true;
    this.parade?.end(); this.parade = null; this.wipe = null; this.tracked = false; this.metal = false;
    for (const u of this.facilities.units) if (u.v) { u.v.priority = false; u.v.workAt = null; u.v.scripted = false; u.v.parked = true; } else if (u.ship) this.sea!.goHome(u.ship, () => {}); else u.heli?.goHome();
    for (const v of this.traffic.vehicles) v.hidden = false;
    this.dispatch.release(this.people.list);
    for (const i of this.incidents.list) this.incidents.remove(i);
    this.traffic.held.clear();
    if (this.animal) this.animal.startLeaving();
    this.rascal?.flee(); this.squirt = null;
    for (const f of this.floats) this.unfloat(f);
    for (const j of this.jobs) j.stay = 0;
    // みんなは、先に安全なところへ
    const down = new Set(open.map(parseIncidentId).filter((p) => incidentDef(p.kind).on === 'person').map((p) => Number(p.target)));
    for (const p of this.people.list) if (!down.has(p.id) && p.state !== 'down') {
      p.y = 0;
      const f = this.rng.pick(MAP.facilities);
      this.people.walkTo(p, { x: f.x + this.rng.range(-3, 3), z: f.z + 2.6 }, true, () => this.people.set(p, 'hide'));
    }
    this.beginPlan(open);
  }
  private beginPlan(open: readonly string[]) {
    this.air?.endSquad();
    this.air?.evacuate(); this.railway?.evacuate();
    this.plan = open.map((id) => { const { kind, target } = parseIncidentId(id); return { target: id, ...this.locate(kind, target) }; });
    this.encounter = new Encounter('invasion', MAP.boss, {
      smash: (x, z, r) => {
        // 列車が通りすぎるまでは、その線路をこわさない
        const hit = this.plan.filter((p) => { const { kind, target } = parseIncidentId(p.target); return Math.hypot(p.x - x, p.z - z) < r && !this.trainOn(kind, target); });
        if (!hit.length) return;
        this.plan = this.plan.filter((p) => !hit.includes(p));
        for (const p of hit) this.encounter?.hit(p.x, p.z);
        for (const p of hit) this.smash(p.target);
        if (this.metal) { this.sfx('clang', 0.9 + this.rng.next() * 0.2, 0.6); this.quake = Math.max(this.quake, 0.5); for (const p of hit) this.fx('star', p.x, 2, p.z, 4); }
        if (this.tracked) this.bridge.save({ left: this.plan.map((p) => p.target) });
      },
      roar: () => { if (this.metal) this.shine(1); this.sfx(MAP.boss.voice); if (MAP.boss.beat) this.sfx(MAP.boss.beat); this.quake = 0.6; this.sea?.freeze(0); },
      step: (b) => { this.footstep(b, 0.5, 0.9 + (b.onTray ? this.rng.next() * 0.2 : 0)); for (const v of this.traffic.vehicles) if (!v.parked && Math.hypot(v.x - b.x, v.z - b.z) < 12) { v.hop = Math.max(v.hop, 0.7); if (v.role === 'civil' && !this.traffic.onCrossing(v)) { v.frozen = true; v.wobble = 1; } } },
      wave: () => {}, ready: () => {}, surrender: () => {},
      done: () => {
        this.encounter = null;
        this.air?.calmDown(); this.railway?.calmDown();
        for (const p of this.plan) this.smash(p.target);
        this.plan = [];
        if (this.session) { this.go('COOLDOWN'); this.ended = true; return; }
        this.tracked = false;
        this.advance('DEVASTATED', { left: [] });
        for (const v of this.traffic.vehicles) if (v.role === 'civil' && !this.traffic.onCrossing(v)) v.frozen = true;
        this.idle = 10;
      },
    }, this.metal);
  }
  /** メタルボスの、金属の響きと光 */
  private shine(k: number) {
    const b = this.encounter?.boss;
    if (!b) return;
    this.sfx('clang', 0.8, k); this.sfx('shockwave', 0.9, 0.6 * k); this.quake = Math.max(this.quake, 0.9 * k);
    this.emit({ type: 'fx', kind: 'star', x: b.x, y: b.y + 5, z: b.z, n: Math.round(26 * k) });
  }
  /** 襲来で1つ壊れる */
  private smash(id: string) {
    const { kind, target } = parseIncidentId(id);
    this.breakThing(kind, target, false);
    if (!this.session) this.incidents.add(id, this.locate(kind, target));
  }
  private breakThing(kind: IncidentKind, target: string, instant: boolean) {
    const at = this.locate(kind, target), def = incidentDef(kind), prop = def.on === 'prop' ? this.props.get(target)?.kind : null;
    if (!instant && (prop === 'station' || prop === 'ropeway')) this.fx('puff', at.x, 1.4, at.z, 8);
    switch (def.on) {
      case 'person': { const p = this.people.get(Number(target)); if (p) { this.people.fall(p, instant); if (!instant) { this.sfx('tumble', 0.9 + this.rng.next() * 0.3, 0.5); this.fx('star', p.x, 1.4, p.z, 3); } } break; }
      case 'prop':
        if (!def.burns) { if (instant) this.props.restore(target, 'fallen'); else if (this.props.topple(target) && this.props.get(target)!.kind === 'tree') this.fx('leaf', at.x, 2.4, at.z, 6); break; }
        if (instant) this.props.restore(target, 'burning'); else if (this.props.ignite(target)) { this.sfx('fire', 1, 0.5); this.fx('puff', at.x, 3, at.z, 5); } break;
      case 'road': this.cracks[Number(target)] = 1; if (!instant) this.fx('puff', at.x, 0.3, at.z, 5); break;
      case 'facility': { const f = this.facilities.all.get(target); if (f) { f.halted = true; f.hop = 1; if (!instant) this.fx('puff', at.x, 2, at.z, 10); } break; }
      case 'node': this.traffic.held.add(target); this.syncSignals(); break;
      case 'float': this.float(Number(target), kind, instant); break;
      case 'plane': this.air?.breakDown(Number(target), instant); if (!instant) { const a = this.locate(kind, target); this.sfx('container', 1.15, 0.6); this.fx('puff', a.x, 1, a.z, 8); } break;
      default:
    }
  }
  private locate(kind: IncidentKind, target: string): { x: number; y: number; z: number } {
    const on = incidentDef(kind).on;
    if (on === 'person') { const p = this.people.get(Number(target)); return { x: p?.x ?? 0, y: 0, z: p?.z ?? 0 }; }
    if (on === 'float') { const r = this.spots[Number(target)] ?? [0, 0]; return { x: r[0], y: 0, z: r[1] }; }
    if (on === 'plane') { const a = this.air?.get(Number(target)); return a ? { ...(a.parked ? { x: a.x, z: a.z } : this.air!.standAt(a)), y: 0 } : { x: 0, y: 0, z: 0 }; }
    if (on === 'job') { const r = MAP.jobs[Number(target)]?.at ?? [0, 0]; return { x: r[0], y: 0, z: r[1] }; }
    if (on === 'road') { const r = MAP.roadSpots[Number(target)] ?? [0, 0]; return { x: r[0], y: 0, z: r[1] }; }
    if (on === 'facility') { const f = this.facilities.all.get(target); return { x: f?.def.x ?? 0, y: 1, z: f?.def.z ?? 0 }; }
    if (on === 'node') { const n = nodeDef(target); return { x: n.x + 2.5, y: 0, z: n.z + 2.5 }; }
    if (on === 'animal') return { x: this.animal?.x ?? 0, y: 1, z: this.animal?.z ?? 0 };
    const p = this.props.get(target);
    return { x: p?.x ?? 0, y: 1, z: p?.z ?? 0 };
  }
  /** 線路や駅のように、こわれると列車が通れなくなる場所に、いま列車か作業車がいるか */
  private trainOn(kind: IncidentKind, target: string) {
    const on = incidentDef(kind).on, sec = this.railway && (on === 'road' || on === 'prop') ? this.railway.sectionOf(on, target) : null;
    return sec !== null && this.railway!.busy(sec);
  }
  /** 保存してあった事件を、演出なしで街に戻す */
  private restore(id: string): boolean {
    const { kind, target } = parseIncidentId(id);
    const on = MAP.incidents[kind]?.on;
    const known = on === 'job' ? MAP.jobs[Number(target)]?.kind === kind : on === 'node' ? this.traffic.signals.has(target) : on === 'animal' ? !this.animal && (target === 'cat' || target === 'dog') : on === 'person' ? !!this.people.get(Number(target)) : on === 'road' ? this.cracks[Number(target)] !== undefined : on === 'float' ? !!this.floats[Number(target)] : on === 'facility' ? this.facilities.all.has(target) : on === 'plane' ? !!this.air?.get(Number(target)) : on === 'prop' && !!this.props.get(target);
    if (!known) return false;
    // 頼んだあとに離れた動物は、街のまんなかで座って待っている
    if (on === 'animal') { this.enter(target as AnimalKind, null); this.animal!.waitAt(this.middle()); }
    this.breakThing(kind, target, true);
    this.incidents.add(id, this.locate(kind, target), TEMP.includes(on!));
    return true;
  }

  // ───────── 事件 ─────────

  /** 保存する事件。その場かぎりのもの（おてつだい・渋滞・動物）も、頼んだあとは、報酬をなくさないように残す。まだ壊していないものも入れる */
  private savedOpen() { return [...this.incidents.list.filter((i) => !i.temp || (i.state !== 'open' && !isRaid(i.id))).map((i) => i.id), ...(this.tracked ? this.plan.map((p) => p.target) : [])]; }
  /** 事件を、直す人の列に入れる。その場かぎりのものは、ここから先は保存する */
  private request(id: string, by: 'user' | 'auto') {
    if (!this.incidents.request(id, by)) return false;
    const i = this.incidents.all.get(id)!;
    if (i.temp && !isRaid(id) && !this.session) this.bridge.save({ open: this.savedOpen() });
    return true;
  }
  /** 街のまんなかに、いちばん近い交差点 */
  private middle() {
    const [x, z] = MAP.hub ?? [0, 0], far = (id: string) => { const n = nodeDef(id); return Math.hypot(n.x - x, n.z - z); };
    return Object.keys(MAP.nodes).filter((id) => !nodeDef(id).outside && !nodeDef(id).service).reduce((a, b) => (far(b) < far(a) ? b : a));
  }
  /** 事件を1件起こす。起こせなければ null */
  raise(kind: IncidentKind, want?: string, temp = TEMP.includes(incidentDef(kind).on), tag?: string): Incident | null {
    const target = want ?? this.pickTarget(kind);
    const on = incidentDef(kind).on;
    if (target === null || ((on === 'prop' || on === 'roof') && this.incidents.at(target))) return null;
    if (on === 'animal' && !this.startAnimal(target as AnimalKind)) return null;
    const i = this.incidents.add(`${this.epoch}|${tag ?? this.seq}|${kind}|${target}`, this.locate(kind, target), temp);
    if (!i) return null;
    this.seq++;
    this.breakThing(kind, target, false);
    this.bridge.save({ seq: this.seq, ...(temp ? {} : { open: this.savedOpen() }) });
    return i;
  }
  private pickTarget(kind: IncidentKind): string | null {
    const props = (ok: (p: ReturnType<PropSystem['get']> & object) => boolean) => [...this.props.props.values()].filter((p) => p.state === 'standing' && !p.burning && !this.incidents.at(p.id) && ok(p)).map((p) => p.id);
    const def = incidentDef(kind), kinds = def.props ?? [];
    const spot = (i: number) => !def.spots || def.spots.includes(i), calm = (p: readonly [number, number]) => !this.air?.busyNear(p[0], p[1]);
    const pick = (): string[] => {
      switch (def.on) {
        case 'prop': return props((p) => kinds.includes(p.kind) && (!!def.burns || !this.byTrain(p)));
        case 'roof': return props((p) => kinds.includes(p.kind));
        case 'road': return this.cracks.flatMap((c, i) => (c === 0 && spot(i) && calm(MAP.roadSpots[i]!) ? [String(i)] : []));
        case 'float': return this.floats.flatMap((f, i) => (!f.on && f.k === 0 && spot(i) && calm(this.spots[i]!) ? [String(i)] : []));
        case 'job': return MAP.jobs.flatMap((j, i) => (j.kind === kind && !this.incidents.find(kind, String(i)) && this.jobs[i]!.after < 0.02 ? [String(i)] : []));
        case 'plane': return this.air?.civil.flatMap((a) => (a.parked && !a.broken ? [String(a.id)] : [])) ?? [];
        case 'node': return [...this.traffic.signals].filter(([n, s]) => s.working && !this.traffic.held.has(n)).map(([n]) => n);
        case 'animal': return this.animal || this.encounter ? [] : ['cat', 'dog'];
        case 'person': return this.people.list.filter((p) => !p.staff && !p.task && (p.state === 'idle' || p.state === 'walk') && this.people.available(0, 0, null).length > 1).map((p) => String(p.id));
        default: return [];
      }
    };
    const list = pick().filter((t) => !this.trainOn(kind, t));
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
  stage(kind: IncidentKind, only?: 'cat' | 'dog' | 'rascal'): boolean {
    const def = incidentDef(kind);
    if (!def.prank || (!only && def.person && !this.rng.chance(BALANCE.pranks.boo))) return !!this.raise(kind);
    if (this.encounter) return false;
    const target = this.pickTarget(kind);
    if (target === null) return false;
    const at = this.locate(kind, target), busy: Record<Prankster, boolean> = { dash: !!this.animal, rascal: !!this.rascal, squirt: !!this.squirt, peck: !!this.squirt };
    // 海の上へは、猫も人も行けない。海から遠い所へは、こだこの腕が届かない
    const able = def.prank.filter((k) => (k === 'squirt' ? !!this.sea?.canReach(at.x, at.z) : !this.wet(at.x, at.z) && this.props.get(target)?.kind !== 'pier'));
    if (!able.length) return !!this.raise(kind, target);
    const free = able.filter((k) => !busy[k] && (!only || k === (only === 'rascal' ? 'rascal' : 'dash'))), by = free.length > 1 ? this.rng.pick(free) : free[0];
    if (!by) return false;
    if (by === 'squirt') {
      const spot = this.sea!.shore(at.x, at.z, 1.4), far = Math.hypot(spot.x - at.x, spot.z - at.z) < 1;
      this.squirt = new Squirt(far ? this.sea!.shore(at.x + 1.8, at.z + 1.8, 1) : spot, at, () => this.prank(kind, target), (k) => {
        if (k === 'rise' || k === 'dive') { this.sfx('splashdown', 1.5, 0.4); this.fx('water', spot.x, 0, spot.z, 8); }
        else if (k === 'laugh') { this.sfx('octopus', 1.6, 0.5); this.fx('note', spot.x, 2, spot.z, 3); this.patrolSea(spot); }
        else { this.sfx('tumble', 1.4, 0.5); this.fx('star', spot.x, 2, spot.z, 6); }
      });
      return true;
    }
    if (by === 'peck') {
      // 空から小さな鳥がおりてきて、つん。驚かすと、何もしないで飛んでいく
      const spot = { x: at.x + 1.5, z: at.z + 1.3 };
      this.squirt = new Squirt(spot, at, () => this.prank(kind, target), (k) => {
        if (k === 'startled') { this.sfx('tumble', 1.4, 0.5); this.fx('star', spot.x, 2, spot.z, 6); return; }
        this.sfx(k === 'laugh' ? MAP.boss.voice : MAP.boss.little ?? 'getup', k === 'laugh' ? 1.5 : 1, 0.5);
        if (k === 'laugh') this.fx('note', spot.x, 2, spot.z, 3); else this.fx('leaf', spot.x, 1, spot.z, 2);
      });
      return true;
    }
    if (by === 'dash') {
      this.enter(only === 'cat' || only === 'dog' ? only : this.rng.chance(0.5) ? 'cat' : 'dog', { id: `${kind}|${target}`, x: at.x, z: at.z, way: dashWay(at.x, at.z, def.on === 'road' ? 2.4 : 3.6) });
      return true;
    }
    const who = def.on === 'person' ? this.people.get(Number(target))! : null;
    // おどかされる人は、気づかずに立っている
    if (who) { who.path = []; who.then = null; this.people.set(who, 'idle'); who.t = -20; }
    this.rascal = new Rascal({ kind: kind as 'fire' | 'rescue', target, x: at.x, z: at.z }, this.people, this.rng, {
      act: () => (!who || (!who.task && who.state !== 'down' && Math.hypot(who.x - at.x, who.z - at.z) < 2)) && this.prank(kind, target),
      police: (r) => {
        const near = (o: { x: number; z: number }) => Math.hypot(o.x - r.body.x, o.z - r.body.z) < BALANCE.pranks.notice;
        if (!this.facilities.active(MAP.police)) return { officer: null, unit: null };
        const busy = this.incidents.pending.some((i) => i.def.facility === MAP.police);
        return {
          officer: this.people.list.find((p) => p.staff === MAP.police && !p.task && p.state !== 'down' && near(p)) ?? null,
          unit: busy ? null : this.facilities.units.find((u) => u.facility === MAP.police && u.state === 'home' && !!u.v?.parked && u.v.appear >= 1 && near(u.v)) ?? null,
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
  /** 近くにいた警備の船が、こだこを見に行く。着くころには、もういない */
  private patrolSea(at: { x: number; z: number }) {
    if (this.incidents.pending.some((i) => i.def.facility === MAP.police)) return;
    const u = this.facilities.units.find((x) => x.facility === MAP.police && x.ship && this.facilities.active(x.facility) && this.facilities.ready(x));
    if (u) { this.dispatch.cruise(u, at); this.sfx('shiphorn', 1.2, 0.4); }
  }
  /** いたずらの瞬間。復興中か平和なときだけ、事件になる */
  private prank(kind: IncidentKind, target: string): boolean {
    if (this.phase !== 'DEVASTATED' && this.phase !== 'RECOVERY' && this.phase !== 'PEACEFUL') return false;
    const p = this.props.get(target);
    if (p && (p.state !== 'standing' || p.burning || (!incidentDef(kind).burns && this.byTrain(p)))) return false;
    if (this.trainOn(kind, target)) return false;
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
    if (g) this.request(g.id, 'auto');
  }

  /** 施設の人は、まず自分の施設を直す。最大まで育った施設は、手があけば自分から出動する */
  private selfStart(dt: number) {
    if (this.phaseT > BALANCE.recovery.restartAfter) for (const i of this.incidents.open) if (i.kind === 'facility') this.request(i.id, 'auto');
    for (const f of this.facilities.list) {
      if (this.facilities.active(f.def.id) < f.def.levels.length) continue;
      const left = (this.selfIn.get(f.def.id) ?? BALANCE.recovery.selfStartEvery) - dt;
      this.selfIn.set(f.def.id, left);
      if (left > 0 || !f.units.some((u) => u.state === 'home')) continue;
      const i = this.incidents.open.find((x) => x.def.facility === f.def.id && x.id !== this.goalNow?.id);
      if (i) { this.request(i.id, 'auto'); this.selfIn.set(f.def.id, BALANCE.recovery.selfStartEvery); }
    }
  }

  private started(i: Incident) {
    const n: SfxName | null = i.def.act === 'bucket' ? (i.unit ? 'splash' : 'bucket') : i.def.person ? null : i.kind === 'container' || i.kind === 'boat' || i.kind === 'plane' ? 'winch' : i.def.act === 'hammer' || i.def.act === 'sweep' ? 'hammer' : 'tap';
    if (n) this.sfx(i.unit && n === 'hammer' ? 'construction' : n, 1, 0.6);
    if (i.def.on === 'animal' && this.animal) this.animal.sit();
    // 初めての修理は、待たせずに「なおった！」まで見せる
    if (this.stats.repaired === 0 && !i.def.person) i.duration *= 0.4;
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
      if (i.def.on === 'prop') this.props.work(i.target, i.progress);
      if (i.def.on === 'road') this.cracks[Number(i.target)] = 1 - i.progress * 0.9;
      if (!spark) continue;
      const u = this.facilities.units.find((x) => x.id === i.unit), from = u ? (FacilitySystem.body(u) ?? u.heli!) : null;
      if (i.def.act === 'bucket') {
        if (from) this.fx('water', from.x, u!.heli ? u!.heli.y - 0.5 : u!.v?.kind === 'ladder' ? 3.8 : 1.8, from.z, u!.ship ? 3 : 2, i.x, i.z);
        else for (const id of i.people) { const p = this.people.get(id); if (p?.state === 'work' && Math.sin(this.time * 5 + id) > 0.85) this.fx('water', p.x, 1.3, p.z, 3, i.x, i.z); }
      } else if (i.def.person || i.def.on === 'animal' || i.kind === 'seal') { if (this.rng.chance(0.14)) this.fx('heart', i.x, i.y + 1.6, i.z, 1); }
      else if (i.def.on === 'job' && this.rng.chance(0.12)) this.fx(this.rng.chance(0.5) ? 'note' : 'star', i.x + this.rng.range(-1, 1), 1.6, i.z, 1);
      else if (this.wet(i.x, i.z)) { if (this.rng.chance(0.3)) this.fx('water', i.x + this.rng.range(-1, 1), 0, i.z + this.rng.range(-1, 1), 2); }
      else if (i.def.on === 'node') { if (this.rng.chance(0.1)) this.fx('note', i.x, 2, i.z, 1); }
      else if (this.rng.chance(u ? 0.4 : 0.2)) this.fx('puff', i.x + this.rng.range(-1.2, 1.2), 0.5, i.z + this.rng.range(-1.2, 1.2), 1);
    }
  }

  private solved(i: Incident, u: Unit | null) {
    const { x, z } = i;
    switch (i.def.on) {
      case 'person': { const p = this.people.get(Number(i.target)); if (p) { this.people.getUp(p); this.sfx('getup'); this.fx('heart', x, 1.8, z, 6); } this.sfx('rescue', 1, 0.8); break; }
      case 'roof': { const p = this.people.list.find((q) => q.task === i.id); if (p) { p.task = null; p.act = null; const h = this.props.get(i.target)!; p.x = h.x + Math.sin(h.heading) * 2.4; p.z = h.z + Math.cos(h.heading) * 2.4; this.people.getUp(p); } this.sfx('rescue'); this.fx('heart', x, 3, z, 6); break; }
      case 'prop': this.props.fix(i.target); this.sfx('repair'); this.fx('star', x, 2.6, z, 12); this.syncSignals(); break;
      case 'road': this.cracks[Number(i.target)] = 0; this.sfx('repair', 1.1); this.fx('star', x, 0.8, z, 8); break;
      case 'facility': { const f = this.facilities.get(i.target); f.halted = false; f.hop = 1; this.sfx('builddone'); this.fx('confetti', x, 3, z, 20); this.emit({ type: 'structure' }); break; }
      case 'float': this.unfloat(this.floats[Number(i.target)]!); this.sfx(i.def.person ? 'rescue' : 'repair'); this.fx(i.def.person || i.kind === 'seal' || i.kind === 'flock' ? 'heart' : 'star', x, 1, z, 8); break;
      case 'plane': this.air?.repair(Number(i.target)); this.sfx('repair'); this.fx('star', x, 2, z, 14); break;
      case 'job': {
        // できあがり。街のみんなが、うれしくて手をふる
        this.jobs[Number(i.target)]!.stay = BALANCE.peace.job.stay;
        this.sfx('fanfare', 1.15, 0.5); this.sfx('cheer', 1.05, 0.5);
        this.fx('confetti', x, 3, z, 26); this.fx('star', x, 1.6, z, 10); this.fx('heart', x, 1.8, z, 5);
        for (const p of this.people.list) if (p.state === 'idle' && !p.task) this.people.cheer(p);
        // 次までの時間を先に書く。報酬のあとでページを開き直しても、すぐには次が来ない
        this.restJob();
        break;
      }
      case 'node': this.traffic.held.delete(i.target); this.syncSignals(); this.sfx('rescue', 1.1, 0.7); this.fx('star', x, 1.5, z, 6); break;
      case 'animal': if (this.animal) { const a = this.animal; Object.assign(this.toy, { visible: true, kind: a.kind, x: a.x + Math.sin(a.heading) * 2.6, z: a.z + Math.cos(a.heading) * 2.6, y: u?.heli ? 6 : 2.4, t: 0 }); a.giveToy(); } break;
    }
    this.sinceBuild++;
    if (i.def.person) this.stats.rescued++; else this.stats.repaired++;
    const shiny = isMetal(i.id), paid = this.bridge.reward(i.id, i.def.reward * (shiny ? BALANCE.economy.metal : 1));
    if (paid) this.emit({ type: 'reward', amount: paid, x, y: i.y + 2, z, ...(shiny ? { big: true } : {}) });
    this.encounter?.solved();
    this.news({ what: 'solved', kind: i.kind, on: i.def.on, person: !!i.def.person });
  }

  // ───────── ごほうび ─────────

  /** いたずらの前に追い返した。1ぴきにつき1回だけ（番号は、追い返すたびに新しくする） */
  private shoo(x: number, y: number, z: number) {
    const id = `${this.epoch}|${this.seq++}|shoo`;
    this.bridge.save({ seq: this.seq });
    const paid = this.bridge.bonus(id, BALANCE.economy.shoo);
    if (!paid) return;
    this.emit({ type: 'reward', amount: paid, x, y: y + groundY(x, z) + 1, z, big: true });
    this.sfx('powerup', 1.25, 0.5); this.fx('star', x, y + 1, z, 10);
    this.news({ what: 'shoo' });
  }
  /** 前に渡しそびれていたコイン */
  private payDue() {
    this.dueIn = null;
    const paid = this.bridge.collect();
    if (!paid) return;
    const [x, z] = MAP.hub ?? [0, 0];
    this.emit({ type: 'reward', amount: paid, x, y: 4, z, big: true });
    this.sfx('bonus'); this.fx('confetti', x, 6, z, 30);
  }

  // ───────── おてつだい ─────────

  /** 平和なときだけ、うれしい仕事を1件ずつ持ちこむ。頼まれなければ、責めずに引き上げる */
  /** fresh が false なら、出ているものを引き上げるだけ */
  private offerJob(dt: number, fresh = true) {
    const now = this.incidents.list.find((i) => i.def.on === 'job');
    if (now) {
      if (now.state === 'open' && now.t > BALANCE.peace.job.offer) { this.incidents.remove(now); this.restJob(); this.bridge.save({ open: this.savedOpen() }); }
      return;
    }
    if (!fresh) return;
    this.jobIn -= dt;
    if (this.jobIn > 0) return;
    const n = this.jobNext++ % this.jobs.length, job = this.raise(MAP.jobs[n]!.kind, this.jobs[n]!.after < 0.02 ? String(n) : undefined);
    this.jobIn = job ? 0 : 5;
    if (job) this.news({ what: 'job' });
  }
  private restJob() { this.jobIn = this.rng.in(BALANCE.peace.job.every); this.bridge.save({ jobIn: Math.ceil(this.jobIn) }); }
  private updateJobs(dt: number) {
    this.jobs.forEach((j, n) => {
      const i = this.incidents.find(MAP.jobs[n]!.kind, String(n));
      j.stay = Math.max(0, j.stay - dt);
      const p = i?.state === 'working' ? i.progress : 0;
      j.before = damp(j.before, i ? 1 - p : 0, 5, dt); j.after = damp(j.after, i ? p : j.stay > 0 ? 1 : 0, 5, dt);
    });
  }

  // ───────── 海に浮かぶもの ─────────

  private surf = 3;
  /** ときどき聞こえる、波とカモメ */
  private ambience(dt: number) {
    this.surf -= dt;
    if (this.surf > 0) return;
    this.surf = this.rng.range(9, 15);
    if (this.rng.chance(0.3) && !this.encounter) this.sfx('gull', this.rng.range(0.9, 1.1), 0.16); else this.sfx('waves', this.rng.range(0.9, 1.05), 0.22);
  }

  // ───────── 山の鉄道 ─────────

  private railTidy = 0;
  /** 踏切の上で、線路にかかっているか */
  private onRails(c: { x: number; z: number; road: 'x' | 'z' }, x: number, z: number) { const along = c.road === 'x' ? x - c.x : z - c.z, over = c.road === 'x' ? z - c.z : x - c.x; return Math.abs(along) < 1.5 && Math.abs(over) < 3.4; }
  /** 山の中や、後ろにいて見えないか */
  private hidden(p: { x: number; y: number; z: number }) { return groundY(p.x, p.z) > p.y + 1.6; }
  /** 線路が使えるか、踏切や線路にだれがいるかを、鉄道に伝える */
  private syncRail(dt: number) {
    const R = this.railway!, b = this.encounter?.boss;
    R.field.open = R.def.closes.map((c) => c.road.every((i) => this.cracks[i] === 0) && c.props.every((id) => this.props.get(id)?.state === 'standing')) as [boolean, boolean];
    const near = (o: { x: number; z: number } | null | undefined, c: { at: readonly [number, number] }, r: number) => !!o && Math.hypot(o.x - c.at[0], o.z - c.at[1]) < r;
    const leaving = new Set(this.traffic.vehicles.flatMap((v) => (v.parked || v.hidden || v.speed < 0.3 || !v.legs[0] || v.s < v.legs[0].path.length * 0.5 ? [] : this.traffic.exits(v) ?? [])));
    R.field.jam = R.def.crossings.map((c, n) => leaving.has(this.traffic.crossings[n]!) || near(this.animal, c, 3.4) || near(b, c, 4) || this.traffic.vehicles.some((v) => !v.hidden && !v.parked && near(v, c, 2.2 + VEHICLE_SPECS[v.kind].length * 0.2)));
    R.field.people = [...this.people.list, ...this.people.guests].filter((p) => p.state !== 'hide');
    R.blocks = [...this.cracks.flatMap((k, i) => (k > 0 && R.sectionOf('road', String(i)) !== null ? [{ x: MAP.roadSpots[i]![0], z: MAP.roadSpots[i]![1] }] : [])), ...this.props.broken.filter((p) => p.kind === 'bridge')];
    // 仕事のすんだ人は、線路から離れる
    this.railTidy -= dt;
    if (this.railTidy > 0) return;
    this.railTidy = 0.8;
    for (const p of this.people.list) if (p.state === 'idle' && !p.task && R.onTrack(p.x, p.z)) this.people.goHome(p);
  }
  private railNews(n: RailNews, p: { x: number; y: number; z: number; pitch: number }) {
    if (this.encounter || this.parade) return;
    if (n === 'bell') { this.sfx('crossing', 1, 0.16); return; }
    if (n === 'depart') { this.sfx('train', p.pitch, 0.22); this.sfx('railrun', p.pitch, 0.2); return; }
    if (n !== 'reopen') return;
    // 直した線路を、列車がまた走りだす。みんなが喜ぶ
    this.sfx('train', p.pitch, 0.9); this.sfx('cheer', 1.05, 0.8); this.sfx('railrun', p.pitch, 0.4);
    this.fx('confetti', p.x, 4, p.z, 30); this.fx('star', p.x, 2.6, p.z, 12); this.fx('puff', p.x, 2.4, p.z, 6);
    for (const t of this.railway!.trains) t.hop = 1;
    for (const q of this.people.list) if (q.state === 'idle' && !q.task) this.people.cheer(q);
    this.news({ what: 'reopen' });
  }

  // ───────── 空港 ─────────

  private tidy = 0;
  /** 滑走路と誘導路が使えるか、だれがいるかを、航空交通に伝える */
  private syncAir(dt: number) {
    const air = this.air!, D = air.def, back = Math.min(...D.stands.map((s) => s.at[1])) + 1.5;
    const open = (c: { road: readonly number[]; spot: readonly number[] }) => c.road.every((i) => this.cracks[i] === 0) && c.spot.every((i) => !this.floats[i]?.on);
    const blocks: AirBlock[] = [];
    for (const v of this.traffic.vehicles) if (!v.hidden && !v.parked && v.z > back) blocks.push({ x: v.x, z: v.z, radius: 1.1 });
    for (const p of this.people.list) if (p.z > back) blocks.push({ x: p.x, z: p.z, radius: 0.5 });
    air.field = {
      runway: !this.encounter && open(D.closes.runway), taxi: open(D.closes.taxi),
      control: D.control.every((id) => this.props.get(id)?.state === 'standing'), level: this.facilities.active(MAP.incidents.control?.facility ?? null), blocks,
    };
    // 仕事のすんだ人は、飛行機の通り道から離れる
    this.tidy -= dt;
    if (this.tidy > 0) return;
    this.tidy = 0.8;
    for (const p of this.people.list) if (p.state === 'idle' && !p.task && air.onField(p.x, p.z)) this.people.goHome(p);
  }
  private airNews(n: AirNews, a: Aircraft) {
    if (this.encounter) return;
    if (n === 'takeoff') { this.sfx(a.kind === 'prop' ? 'propeller' : 'takeoff', a.spec.pitch, 0.5); return; }
    if (n === 'touch') { this.sfx('landing', a.spec.pitch, 0.45); this.fx('puff', a.x, 0.2, a.z, 4); return; }
    if (n === 'push') { this.sfx('planetug', 1, 0.22); return; }
    if (n !== 'reopen') return;
    // 直した滑走路から、最初の1機が飛び立つ。空港のみんなが喜ぶ
    this.sfx('cheer', 1.05, 0.8); this.sfx('rescue', 1.2, 0.6);
    this.fx('confetti', a.x, 4, a.z, 30); this.fx('star', a.x - 4, 2, a.z, 12);
    for (const p of this.people.list) if (p.state === 'idle' && !p.task) this.people.cheer(p);
    this.news({ what: 'reopen' });
  }
  /** ボスの足音。空を飛んでいるあいだは、羽ばたきの音だけ */
  private footstep(b: Boss, quake: number, rate = 1) {
    const sea = b.def.medium === 'sea';
    if (this.encounter?.metal) { quake *= 1.5; if (b.onTray) { this.sfx('metalstep', rate, 0.7); this.emit({ type: 'fx', kind: 'star', x: b.x, y: b.y + 3, z: b.z, n: 3 }); } }
    if (sea || b.grounded) this.quake = Math.max(this.quake, quake);
    if (!b.onTray) return;
    this.sfx(MAP.boss.step, rate, 0.65);
    if (sea || b.grounded) this.fx(sea ? 'water' : 'puff', b.x, 0.3, b.z, sea ? 10 : 4);
  }

  private float(n: number, kind: IncidentKind, instant: boolean) {
    const f = this.floats[n], at = this.spots[n]!;
    if (!f) return;
    f.kind = kind; f.on = true; f.k = instant ? 1 : 0;
    if (incidentDef(kind).person) {
      // 岸の近くにいた人が、つるっとすべって、ぽちゃん。浮き輪につかまって待つ
      const p = this.people.available(at[0], at[1], null).find((q) => !q.staff);
      if (p) { f.who = p; f.fromX = p.x; f.fromZ = p.z; p.path = []; p.then = null; p.task = `float|${n}`; this.people.work(p, 'float', { x: p.x, z: p.z }); }
    }
    if (instant) return;
    if (this.sea) { this.sfx(kind === 'seal' ? 'seal' : 'splashdown', 1, 0.6); this.fx('water', at[0], 0, at[1], 8); } else { this.sfx(kind === 'flock' ? 'chirp' : incidentDef(kind).sfx ?? 'container', 1.1, 0.6); this.fx('puff', at[0], 0.4, at[1], 5); }
  }
  /** 片づいた。人は岸へ上がり、アザラシは海へ帰る */
  private unfloat(f: Float, quiet = false) {
    const p = f.who;
    f.on = false; f.who = null;
    if (quiet) { f.k = 0; f.kind = null; }
    if (!p) return;
    const w = nearestWalk(p.x, p.z);
    Object.assign(p, { x: w.x, z: w.z, y: 0, task: null, act: null, look: null });
    if (quiet) this.people.set(p, 'idle'); else this.people.getUp(p);
  }
  private updateFloats(dt: number) {
    this.floats.forEach((f, n) => {
      f.k = damp(f.k, f.on ? 1 : 0, f.on ? 4 : 3, dt);
      if (!f.on && f.k < 0.02) { f.k = 0; f.kind = null; }
      const p = f.who, at = this.spots[n]!;
      if (!p) return;
      const k = Math.min(1, f.k * 1.02);
      p.x = f.fromX + (at[0] - f.fromX) * k; p.z = f.fromZ + (at[1] - f.fromZ) * k;
      p.y = (this.sea ? MAP.sea!.y * k - 0.35 * k + Math.sin(this.time * 1.8 + n) * 0.06 * k : 0.22 * k) + Math.sin(k * Math.PI) * 1.6;
    });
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
    const [help, fix] = MAP.first, [hx, hz] = MAP.hub ?? [0, 0];
    const first = this.stats.rescued === 0 && !tried(help) ? help : this.stats.repaired === 0 && !tried(fix) ? fix : null;
    let best: Incident | null = null, bs = Infinity;
    for (const i of this.incidents.open) {
      const s = i.def.priority + (i.kind === this.lastKind && i.kind !== 'facility' ? 3.5 : 0) + Math.hypot(i.x - hx, i.z - hz) / 14 - (i.kind === first ? 50 : 0);
      if (s < bs) { bs = s; best = i; }
    }
    return best;
  }
  /** いま勧めることを1つだけ選ぶ。数字が動くたびに目移りしないよう、しばらく同じものを勧める */
  goal(): Goal | null {
    const g = this.goalNow;
    if (g && this.goalT > 0 && (g.type !== 'rescue' && g.type !== 'repair' && g.type !== 'job' || this.incidents.all.get(g.id)?.state === 'open')) return g;
    this.goalT = 0.4;
    return (this.goalNow = this.pickGoal());
  }
  private pickGoal(): Goal | null {
    if (this.phase === 'BOSS_READY') return { type: 'boss', id: 'boss', x: 0, y: 0, z: 0 };
    if (this.phase === 'BOSS_BATTLE') {
      const e = this.encounter;
      if (!e || e.surrendered || e.finishing) return null;
      return { type: e.specialReady ? 'special' : 'attack', id: e.specialReady ? 'special' : 'attack', x: e.boss.x, y: 3, z: e.boss.z };
    }
    if (this.phase !== 'DEVASTATED' && this.phase !== 'RECOVERY' && this.phase !== 'PEACEFUL') return null;
    const learned = (this.stats.rescued > 0 || !this.incidents.open.some((i) => i.kind === MAP.first[0])) && (this.stats.repaired > 0 || !this.incidents.open.some((i) => i.kind === MAP.first[1]));
    if (learned && (this.sinceBuild >= 2 || !this.incidents.open.length)) {
      const coins = this.bridge.coins();
      const f = this.facilities.list.filter((x) => this.canBuild(x.def.id) && x.def.levels[x.level]!.price <= coins)
        .sort((a, b) => a.level - b.level || this.demand(b.def.id) - this.demand(a.def.id))[0];
      if (f) return { type: 'build', id: f.def.id, x: f.def.x, y: 1.5 + f.level * 0.9, z: f.def.z };
    }
    const keep = this.goalNow && this.incidents.all.get(this.goalNow.id);
    const i = keep?.state === 'open' ? keep : this.nextIncident();
    return i && { type: i.def.on === 'job' ? 'job' : i.def.person ? 'rescue' : 'repair', id: i.id, kind: i.kind, x: i.x, y: i.y, z: i.z };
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
    else if (g.type === 'attack') this.attack();
    else if (g.type === 'special') this.special();
    else if (g.type === 'build') this.emit({ type: 'facility', id: g.id });
    else this.ask(g.id);
    return g;
  }
  ask(id: string): boolean {
    const i = this.incidents.all.get(id);
    if (!i || this.phase === 'COOLDOWN' || this.session) return false;
    if (!this.request(id, 'user')) { this.sfx('tap', 1.1, 0.6); return false; }
    this.lastKind = i.kind;
    this.goalT = 0;
    this.sfx('tap', 1.3);
    this.fx('star', i.x, i.y + 1.6, i.z, 5);
    const p = this.propOf(i);
    if (p) p.wiggle = 1;
    return true;
  }

  // ───────── 再戦 ─────────

  startBattle() {
    if (this.phase !== 'BOSS_READY') return;
    this.advance('BOSS_BATTLE');
    this.won = false;
    this.air?.evacuate(); this.railway?.evacuate();
    const def = this.metal ? metalBoss(MAP.boss) : MAP.boss;
    this.encounter = new Encounter('battle', def, {
      smash: () => {},
      won: () => this.win(),
      roar: () => { if (this.metal) this.shine(1); this.sfx(MAP.boss.voice, 1, 0.9); if (MAP.boss.beat) this.sfx(MAP.boss.beat, 1, 0.9); this.quake = 0.5; },
      step: (b) => this.footstep(b, 0.35),
      wave: (n) => this.wave(n),
      ready: () => { this.news({ what: 'battle', at: 'special' }); this.sfx('powerup', 1.1, 0.8); this.goalNow = null; for (const p of this.people.list) if (!p.task) this.people.cheer(p); },
      surrender: () => { this.news({ what: 'surrender' }); this.sfx('surrender'); this.sfx('fanfare', 1.05, 0.7); this.sfx('cheer', 1, 0.8); const b = this.encounter!.boss; this.fx('star', b.x, 7, b.z, 20); this.fx('confetti', b.x, 8, b.z, 40); this.goalNow = null; for (const p of this.people.list) if (!p.task) this.people.cheer(p); },
      done: () => { this.encounter = null; this.air?.endSquad(); this.startParade(); },
    }, this.metal);
    this.encounter.battle = new Battle(this.encounter, def, {
      sources: () => this.sources(),
      sfx: (name, rate, volume) => this.sfx(name, rate, volume),
      // 高さは battle が決めているので、地面の高さは足さない
      fx: (kind, x, y, z, n) => this.emit({ type: 'fx', kind, x, y, z, n }),
      shake: (k) => { this.quake = Math.max(this.quake, k); },
      say: (at) => this.news({ what: 'battle', at }),
      finale: (on) => { if (on) this.news({ what: 'finale' }); if (this.air?.squad) { this.air.squad.dive = on; if (on) this.sfx('flyby', 1.1, 0.7); } },
    }, Math.floor(this.rng.next() * 2 ** 31));
    this.air?.startSquad();
  }
  get battle() { return this.encounter?.battle ?? null; }
  /** 再戦で攻撃できるもの。施設の車・船・ヘリと、マップの乗り物 */
  private sources(): Source[] {
    const out: Source[] = [];
    for (const u of this.facilities.units) {
      if (u.heli) { const h = u.heli; if (h.mode === 'work' || h.mode === 'go') out.push({ id: u.id, x: h.x, y: h.y + ALLIES.heli.up, z: h.z, arm: ALLIES.heli, body: null, mount: false, near: h.mode === 'work' }); continue; }
      // 車庫の中からは撃たない
      const o = FacilitySystem.body(u)!, arm = ARMS[o.kind];
      if (!arm || u.state === 'home' || (u.v && (u.v.hidden || u.v.parked))) continue;
      const y = u.v ? u.v.y : u.rail ? u.rail.y : this.sea!.def.y;
      out.push({ id: u.id, x: o.x, y: y + arm.up, z: o.z, arm, body: o, mount: true, near: u.state === 'patrol' && u.arrived, ...(u.ship ? { call: 'shiphorn' as const } : {}) });
    }
    const ally = (id: string, p: { x: number; y: number; z: number }, arm: Arm, body: Source['body'], mount: boolean, call?: SfxName) => out.push({ id, x: p.x, y: p.y + arm.up, z: p.z, arm, body, mount, near: true, ...(call ? { call } : {}) });
    if (this.train) { const t = this.train.sample(0); ally('train', { x: t.x, y: 0, z: t.z }, ALLIES.train, this.train, true, 'train'); }
    for (const t of this.railway?.trains ?? []) { const p = t.pose(0); if (!this.hidden(p)) ally(`train-${t.id}`, p, ALLIES.train, t, true, 'train'); }
    this.ropeway?.gondolas.forEach((g, i) => ally(`gondola-${i}`, g, ALLIES.gondola, g, false));
    for (const p of this.props.props.values()) if (p.kind === 'crane' && p.state === 'standing') ally(p.id, { x: p.x, y: 0, z: p.z }, ALLIES.crane, null, true, 'winch');
    if (this.air?.squad?.ready) for (const a of this.air.squad.planes) ally(`plane-${a.id}`, a, ALLIES.plane, a, false);
    return out;
  }
  private wave(n: number) {
    const raids = MAP.boss.battle.raids;
    for (const [slot, k] of raids[(n - 1) % raids.length]!.entries()) {
      // 閉じて再戦をやり直しても、同じ回の同じ順番のいたずらでは、コインは1回だけ
      const i = this.raise(k, undefined, true, `${this.metal ? 'm' : ''}w${n}.${slot}`);
      if (!i) continue;
      if (i.def.on === 'roof') {
        const p = this.people.available(i.x, i.z, null)[0], h = this.props.get(i.target)!;
        if (!p) { this.incidents.remove(i); continue; }
        Object.assign(p, { x: h.x, y: 3.5, z: h.z, path: [], then: null });
        i.y = 3.5;
        this.people.work(p, 'guide', { x: h.x + 5, z: h.z + 6 });
        p.task = i.id;
      }
      this.request(i.id, 'auto');
    }
  }
  /** 「こうげき！」。押すと、車が1台すぐに撃つ */
  attack() { if (this.phase === 'BOSS_BATTLE') this.encounter?.attack(); }
  /** 「ひっさつわざ！」。使えるときに1回だけ */
  special() {
    if (this.phase !== 'BOSS_BATTLE' || !this.encounter?.special()) return false;
    this.goalNow = null;
    return true;
  }
  private rally = 0;
  private stepBattle(dt: number) {
    const e = this.encounter;
    if (!e) return;
    this.air?.squad?.update(dt, e.boss.x, e.boss.z);
    e.battle?.update(dt);
    if (e.surrendered) return;
    // 先に何台かが迎えうち、そのあと、手があいた車とヘリも加わる
    this.rally -= dt;
    if (e.t > BATTLE.vanguardAt && this.rally < 0 && (e.t > 9 || this.facilities.units.filter((u) => u.state === 'patrol').length < BATTLE.vanguard)) {
      this.rally = e.t > 9 ? 1.1 : 0.5;
      const u = this.facilities.units.find((x) => x.state === 'home' && this.facilities.ready(x));
      if (u) this.gather(u);
    }
  }
  private gather(u: Unit) {
    const b = this.encounter!.boss, n = this.facilities.units.filter((x) => x.state === 'patrol').length;
    u.state = 'patrol'; u.t = 0; u.arrived = false;
    if (u.heli) { const a = this.facilities.helis.indexOf(u.heli) * 2.1; u.heli.fly({ x: b.x + Math.cos(a) * 4, z: b.z + Math.sin(a) * 4 }, () => {}); return; }
    if (u.ship) {
      const list = MAP.sea!.rally, [x, z] = list[this.facilities.units.filter((q) => q.ship && q.state === 'patrol').length % list.length]!, s = u.ship;
      this.sea!.dispatch(s, { x, z }, () => { if (this.encounter) s.workAt = { x: this.encounter.boss.x, z: this.encounter.boss.z }; });
      return;
    }
    if (u.rail) {
      const list = this.railway!.def.rally, [x, z] = list[this.facilities.units.filter((q) => q.rail && q.state === 'patrol').length % list.length]!, r = u.rail;
      if (this.railway!.dispatch(r, { x, z }, () => { if (this.encounter) r.workAt = { x: this.encounter.boss.x, z: this.encounter.boss.z }; })) this.sfx('train', 1.3, 0.3); else u.state = 'home';
      return;
    }
    const inbound = [...LANES.values()].filter((l) => l.to === MAP.boss.rally && !l.outside), l = inbound[n % inbound.length]!, at = Math.max(0.6, l.path.length - 2.6 - Math.floor(n / inbound.length) * 3.8);
    u.lane = l.id; u.at = at; u.v!.priority = true;
    this.traffic.dispatch(u.v!, l.id, at, () => { u.arrived = true; if (this.encounter) u.v!.workAt = { x: this.encounter.boss.x, z: this.encounter.boss.z, kind: 'animal' }; }, this.avoidLanes());
  }

  // ───────── パレード ─────────

  private transition(then: () => void) { this.emit({ type: 'wipe' }); this.wipe = { t: WIPE, then }; }
  /** 大爆発の瞬間に、勝ちを保存する。このあとの演出の途中で閉じても、もう同じボスとは戦わず、パレードから続く */
  private win() {
    if (this.won || this.phase !== 'BOSS_BATTLE') return;
    this.won = true; this.bossWins++;
    this.bridge.save({ phase: 'VICTORY_PARADE', bossWins: this.bossWins, gifts: [...MAP.gifts], open: [], work: [], paradeDone: false });
  }
  private startParade() {
    this.win(); this.won = false;
    this.go('VICTORY_PARADE');
    this.sfx('fanfare');
    this.transition(() => this.stageParade());
  }
  get paradePrize() { return BALANCE.economy.parade * (this.metal ? BALANCE.economy.metal : 1); }
  /** パレードを最後まで見たときのごほうび。got は、もう渡したか */
  get prize() { return this.phase === 'VICTORY_PARADE' ? { amount: this.paradePrize, got: this.bridge.given(`${this.epoch}|parade`) } : null; }
  private stageParade() {
    this.clearStage(); this.outro = null;
    for (const g of MAP.gifts) this.addGift(g);
    for (const v of this.traffic.vehicles) if (v.role === 'civil') v.hidden = true;
    this.parade = new Parade(this.traffic, this.facilities.units.flatMap((u) => (u.v ? [u.v] : [])), this.facilities.helis, this.sea, this.air, this.railway, this.ropeway);
    const spots = roadside(this.people.list.length);
    this.people.stroll = false;
    this.people.list.forEach((p, i) => { Object.assign(p, spots[i]); p.y = 0; this.people.set(p, 'cheer'); p.t = -i * 0.13; });
    if (!this.prize?.got) this.news({ what: 'parade', amount: this.paradePrize });
  }
  /** 事件も車も人も、いったん全部片づける（画面が隠れているあいだ） */
  private clearStage() {
    for (const i of this.incidents.list) this.incidents.remove(i);
    for (const p of [...this.props.props.values()]) if (p.state !== 'standing' || p.burning) this.props.fix(p.id);
    this.cracks.fill(0); this.traffic.held.clear(); this.syncSignals();
    this.dispatch.release(this.people.list);
    for (const p of this.people.list) { p.y = 0; this.people.set(p, 'idle'); }
    for (const f of this.floats) this.unfloat(f, true);
    for (const j of this.jobs) j.before = j.after = j.stay = 0;
    this.squirt = null;
    this.sea?.reset();
    this.air?.reset(false);
    this.railway?.reset(); this.ropeway?.reset();
    this.facilities.allHome();
    this.animal = null; this.toy.visible = false; this.dropRascal();
  }
  private stepParade(dt: number) {
    const p = this.parade;
    // 途中で閉じていたら、はじめから見せる
    if (!p) { if (!this.wipe) this.stageParade(); return; }
    for (const q of this.people.list) {
      if (q.state !== 'idle') continue;
      const near = p.vehicles.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < 7);
      this.people.set(q, 'cheer'); if (near) q.hop = 1;
    }
    if (this.rng.chance(dt * 4)) { const v = this.rng.pick(p.vehicles); this.fx(this.rng.chance(0.7) ? 'confetti' : 'note', v.x, 3, v.z, 5); }
    const ships = this.sea?.paradeLine;
    if (ships?.length) {
      if (this.rng.chance(dt * 5)) { const s = this.rng.pick(ships); this.fx(this.rng.chance(0.75) ? 'confetti' : 'heart', s.x, 2.5, s.z, 5); }
      // 消防の船は、お祝いの水を空へ
      for (const s of ships) if ((s.kind === 'fireboat' || s.kind === 'fireship') && this.rng.chance(dt * 22)) for (const k of [2.6, -2.6]) this.fx('water', s.x, 1.8, s.z, 1, s.x + Math.cos(s.heading) * k, s.z - Math.sin(s.heading) * k);
      if (this.rng.chance(dt * 0.3)) this.sfx('shiphorn', this.rng.range(0.8, 1.25), 0.35);
    }
    if (this.railway) {
      if (this.rng.chance(dt * 6)) { const t = this.rng.pick(this.railway.trains), c = t.pose(this.rng.pick(t.spec.cars)); this.emit({ type: 'fx', kind: this.rng.chance(0.7) ? 'confetti' : 'star', x: c.x, y: c.y + 2.6, z: c.z, n: 4 }); }
      if (this.rng.chance(dt * 0.3)) this.sfx('train', this.rng.range(0.85, 1.2), 0.4);
    }
    const fly = this.air?.show;
    if (fly) {
      for (const a of this.air!.planes) if (a.smoke && this.rng.chance(dt * 0.5)) this.fx(this.rng.chance(0.6) ? 'star' : 'heart', a.x, a.y - 0.4, a.z, 1);
      if (this.rng.chance(dt * 0.35)) this.sfx('flyby', this.rng.range(0.9, 1.15), 0.4);
    }
    if (this.rng.chance(dt * 3.4)) this.fx('confetti', this.rng.range(-15, 15), 8, this.rng.range(-12, 12), 16);
    if (this.rng.chance(dt * 0.22)) this.sfx('cheer', 1, 0.4);
    if (p.finished && this.outro === null) this.endParade(p);
    if (this.outro !== null && (this.outro -= dt) < 0 && !this.wipe) {
      this.transition(() => {
        p.end(); this.parade = null;
        this.clearStage();
        for (const q of this.people.list) { q.x = q.home.x; q.z = q.home.z; }
        for (const v of this.traffic.vehicles) { v.hidden = false; v.frozen = false; }
        this.people.stroll = true; this.trickleIn = 12; this.damage = 0; this.metal = false; this.outro = null; this.jobIn = Math.max(this.jobIn, BALANCE.peace.job.first);
        this.advance('PEACEFUL', { paradeDone: true, metal: false });
        this.syncLife();
      });
    }
  }
  /** 最後まで見てくれた、ごほうび。渡したあとに閉じて、もう一度見ても、2回目はない */
  private endParade(p: Parade) {
    this.outro = BALANCE.parade.outro;
    const paid = this.bridge.bonus(`${this.epoch}|parade`, this.paradePrize), { x, z } = p.lead;
    if (!paid) return;
    this.emit({ type: 'reward', amount: paid, x, y: 4, z, big: true });
    this.sfx('bonus'); this.sfx('cheer', 1.05, 0.8);
    for (const v of p.vehicles) this.fx('confetti', v.x, 4, v.z, 12);
    this.fx('star', x, 5, z, 24);
    this.news({ what: 'bonus', amount: paid });
  }
  private addGift(id: string) {
    if (this.gifts.has(id)) return;
    this.gifts.add(id);
    const c = MAP.giftCars[id];
    if (c) this.traffic.spawnCivil(c.kind, c.color, c.lane as LaneId);
    this.emit({ type: 'structure' });
  }

  // ───────── 動物 ─────────

  private startAnimal(kind: AnimalKind): boolean {
    if (this.animal || this.encounter) return false;
    this.enter(kind, null);
    return true;
  }
  private enter(kind: AnimalKind, job: AnimalJob | null) {
    this.animal = new Animal(kind, MAP.entries[this.rng.chance(0.5) ? 0 : 1], {
      rng: this.rng,
      findToppleTarget: (x, z, r) => {
        if (this.incidents.list.length >= 5) return null;
        const near = [...this.props.props.values()].filter((p) => p.state === 'standing' && !p.burning && !this.incidents.at(p.id) && Math.hypot(p.x - x, p.z - z) < r && !this.wet(p.x, p.z) && p.kind !== 'pier' && !this.byTrain(p));
        return near.length ? this.rng.pick(near) : null;
      },
      topple: (id) => {
        if (job) { const [k, t] = id.split('|') as [IncidentKind, string]; this.prank(k, t); return; }
        const kind = this.props.get(id)!.kind, k = (Object.keys(MAP.incidents) as IncidentKind[]).find((x) => { const d = MAP.incidents[x]!; return d.on === 'prop' && !d.burns && d.props!.includes(kind); });
        if (k) this.raise(k, id);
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
    if (i && (a.phase === 'leave' || a.phase === 'gone')) { this.dispatch.cancel(i); if (!this.session) this.bridge.save({ open: this.savedOpen() }); }
    if (a.phase === 'gone') { for (const v of this.traffic.vehicles) v.chased = false; this.animal = null; toy.visible = false; }
  }

  // ───────── 中断と再開 ─────────

  /** ほかのマップへ移る前や、ページが隠れるときに呼ぶ。途中の作業を、進み具合ごと保存する */
  suspend() {
    const keep = new Set(this.savedOpen()), busy = this.incidents.list.filter((i) => i.state !== 'open' && keep.has(i.id)).sort((a, b) => b.progress - a.progress || b.t - a.t);
    this.bridge.save({ jobIn: Math.ceil(Math.max(0, this.jobIn)), ...(this.phase === 'PEACEFUL' || this.phase === 'RECOVERY' || this.phase === 'DEVASTATED' ? { open: this.savedOpen() } : {}), work: busy.map((i) => [i.id, Math.round(i.progress * 100) / 100] as const) });
  }

  // ───────── タップ ─────────

  tappables(): Tappable[] {
    const out: Tappable[] = [];
    if (this.phase === 'COOLDOWN' || this.session) return out;
    const a = this.animal, b = this.encounter?.boss;
    for (const i of this.incidents.list) if (i.state === 'open' && !this.encounter) {
      const p = this.propOf(i), on = i.def.on, sea = p?.kind === 'boat' || p?.kind === 'pier', k = p && p.state !== 'standing' && !sea ? 1.6 : 0, big = p ? isBig(p) : on === 'facility' || on === 'animal';
      out.push({ id: `inc:${i.id}`, x: i.x + (p ? Math.sin(p.fall) * k : 0), y: on === 'person' || on === 'float' || on === 'job' ? 0.4 : on === 'road' ? 0.2 : on === 'animal' ? 2 : 1, z: i.z + (p ? Math.cos(p.fall) * k : 0), r: big ? 2.8 : sea || on === 'float' || on === 'job' ? 2.1 : 1.7, bias: 0.6 });
    }
    for (const f of this.facilities.list) if (!f.halted) out.push({ id: `fac:${f.def.id}`, x: f.def.x, y: f.level ? 1.6 : 0.3, z: f.def.z - 0.6, r: 3.6 });
    const q = this.squirt;
    if (q && q.up > 0.4) out.push({ id: 'squirt', x: q.at.x, y: 0.8, z: q.at.z, r: 1.8, bias: 0.5 });
    for (const a of this.air?.planes ?? []) if (!a.hidden && !a.broken) out.push({ id: `plane:${a.id}`, x: a.x, y: a.y + 0.9, z: a.z, r: 0.9 + a.spec.length * 0.28 });
    for (const v of this.sea?.ships ?? []) if (!v.hidden && v.appear >= 1) out.push({ id: `ship:${v.id}`, x: v.x, y: 0.7, z: v.z, r: 1 + v.spec.length * 0.22 });
    if (b) out.push({ id: 'boss', x: b.x, y: 3 + b.y, z: b.z, r: 3.6, bias: 0.8 });
    const r = this.rascal?.body;
    if (r && Math.abs(r.x) < 24) out.push({ id: 'rascal', x: r.x, y: r.y + 0.9, z: r.z, r: 1.6, bias: 0.5 });
    if (a) out.push({ id: 'animal', x: a.x, y: 2 + a.y, z: a.z, r: 2.8 });
    for (const v of this.traffic.vehicles) if (!v.hidden && !v.parked) out.push({ id: `car:${v.id}`, x: v.x, y: 0.8 + v.y, z: v.z, r: 1.4 });
    for (const p of this.props.props.values()) if (p.state === 'standing' && !this.incidents.at(p.id)) out.push({ id: `prop:${p.id}`, x: p.x, y: p.kind === 'signal' || p.kind === 'lamp' ? 2.5 : 1.6, z: p.z, r: isBig(p) ? 2.2 : 1 });
    for (const t of MAP.toys) if (!t.gift || this.gifts.has(t.gift)) out.push({ id: t.id, x: t.x, y: t.y, z: t.z, r: t.r });
    this.facilities.helis.forEach((h, i) => { if (h.mode !== 'home') out.push({ id: `heli:${i}`, x: h.x, y: h.y + 0.7, z: h.z, r: 1.6 }); });
    for (const t of this.railway?.trains ?? []) for (const o of t.spec.cars) { const p = t.pose(o); if (!this.hidden(p)) out.push({ id: `rail:${t.id}`, x: p.x, y: p.y + 0.9, z: p.z, r: 1.6 }); }
    this.railway?.cars.forEach((c, n) => { if (c.state !== 'home') out.push({ id: `work:${n}`, x: c.x, y: c.y + 0.8, z: c.z, r: 1.4 }); });
    this.ropeway?.gondolas.forEach((g, n) => out.push({ id: `gondola:${n}`, x: g.x, y: g.y - 1.1, z: g.z, r: 1.3 }));
    if (this.train) for (const o of [0, 4.4]) { const t = this.train.sample(o); out.push({ id: 'train', x: t.x, y: 0.9, z: t.z, r: 1.9 }); }
    for (const p of this.people.list) if (p.state !== 'down' && p.state !== 'hide') out.push({ id: `person:${p.id}`, x: p.x, y: p.y + 0.8, z: p.z, r: 0.75 });
    return MAP.ground ? out.map((t) => (/^(rail|work|gondola|heli|boss|car):?/.test(t.id) ? t : { ...t, y: t.y + groundY(t.x, t.z) })) : out;
  }

  tap(id: string) {
    this.idle = 0;
    if (this.phase === 'COOLDOWN' || this.session) return;
    const cut = id.indexOf(':'), kind = cut < 0 ? id : id.slice(0, cut), key = cut < 0 ? '' : id.slice(cut + 1);
    const toy = MAP.toys.find((t) => t.id === id);
    if (toy) { this.toys[id] = 1; this.sfx(...toy.sfx); if (toy.fx) this.fx(toy.fx.kind, toy.fx.x, toy.fx.y, toy.fx.z, toy.fx.n); return; }
    switch (kind) {
      case 'inc': this.ask(key); break;
      case 'fac': {
        const f = this.facilities.get(key); f.hop = 1; this.sfx('tap', 0.9);
        if (this.canBuild(key)) this.emit({ type: 'facility', id: key }); else this.fx('star', f.def.x, 3, f.def.z, 5);
        break;
      }
      case 'boss': { const b = this.encounter?.boss; if (!b) break; if (this.phase === 'BOSS_BATTLE') { if (!this.special()) this.attack(); } else { b.tickle = 1; this.sfx(MAP.boss.voice, 1.4, 0.4); this.fx('star', b.x, 6, b.z, 4); } break; }
      case 'rascal': { const r = this.rascal; if (r?.caughtLooking()) this.shoo(r.body.x, 1.6, r.body.z); break; }
      case 'squirt': { const q = this.squirt; if (q?.startle()) this.shoo(q.at.x, 1.4, q.at.z); break; }
      case 'plane': { const a = this.air?.get(Number(key)); if (a) this.tapPlane(a); break; }
      case 'ship': { const s = this.sea?.ships.find((c) => c.id === Number(key)); if (s) this.tapShip(s); break; }
      case 'animal': { const a = this.animal; if (a?.pet()) this.shoo(a.x, 4, a.z); } { const i = this.animal && this.incidents.find('animal', this.animal.kind); if (i) this.request(i.id, 'user'); } break;
      case 'car': { const v = this.traffic.vehicles.find((c) => c.id === Number(key)); if (v) this.tapCar(v); break; }
      case 'person': { const p = this.people.get(Number(key)); if (p) this.tapPerson(p); break; }
      case 'prop': this.tapProp(key); break;
      case 'heli': this.sfx('helicopter', 1, 0.6); { const h = this.facilities.helis[Number(key)]; if (h) this.fx('star', h.x, h.y, h.z, 4); } break;
      case 'rail': { const t = this.railway?.trains[Number(key)]; if (t) this.tapRail(t); break; }
      case 'work': { const c = this.railway?.cars[Number(key)]; if (c) this.tapRail(c); break; }
      case 'gondola': { const g = this.ropeway?.gondolas[Number(key)]; if (g) { g.hop = 1; this.sfx('bell', 1.4, 0.5); this.emit({ type: 'fx', kind: 'heart', x: g.x, y: g.y, z: g.z, n: 3 }); } break; }
      case 'train': if (!this.train) break; this.train.hop = 1; this.sfx('train'); { const t = this.train.sample(0); this.fx('puff', t.x, 2.2, t.z, 5); } break;
    }
  }
  private tapRail(o: Train | RailCar) {
    const p = 'kind' in o && 'loop' in o ? o.pose(0) : o;
    o.hop = 1;
    this.sfx('train', o.spec.pitch);
    for (const kind of ['puff', 'note'] as const) this.emit({ type: 'fx', kind, x: p.x, y: p.y + 2.2, z: p.z, n: 3 });
  }
  private tapPlane(a: Aircraft) {
    a.hop = 1; a.spin = 1;
    this.sfx(a.kind === 'prop' ? 'propeller' : 'chirp', a.spec.pitch, 0.6);
    this.fx('note', a.x, a.y + 2.4, a.z, 3); this.fx('star', a.x, a.y + 1.6, a.z, 3);
  }
  private tapShip(s: Ship) {
    s.hop = 1; if (!s.frozen) s.boost = 1.6;
    this.sfx('shiphorn', s.spec.pitch, 0.6);
    this.fx('note', s.x, 2.4, s.z, 3); this.fx('water', s.x, 0, s.z, 5);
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
    else if (p.kind === 'boat') { this.sfx('shiphorn', 1.4, 0.4); this.fx('water', p.x, 0, p.z, 5); }
    else if (p.kind === 'lighthouse') { this.sfx('bell', 1, 0.6); this.fx('star', p.x, 5, p.z, 5); }
    else if (p.kind === 'clock') { this.sfx('coin', 0.7, 0.7); this.fx('note', p.x, 5, p.z, 4); }
    else if (p.kind === 'shop') { this.sfx('coin', 1, 0.6); this.fx('heart', p.x, 3.4, p.z, 5); }
    else { this.sfx('tap', 0.9 + clamp01((p.variant ?? 0) / 6) * 0.5); this.fx(p.kind === 'house' ? 'note' : 'star', p.x, 3.4, p.z, 3); }
  }

  // ───────── 開発用 ─────────

  /** デバッグ専用。フェーズを飛ばす（ふだんの遷移の決まりを通らない） */
  /** いたずら者を、いますぐ呼ぶ。呼べる的がなければ false */
  debugCaller(who: 'cat' | 'dog' | 'rascal'): boolean {
    return (Object.keys(MAP.incidents) as IncidentKind[]).filter((k) => incidentDef(k).prank?.includes(who === 'rascal' ? 'rascal' : 'dash')).some((k) => this.stage(k, who));
  }
  debugPhase(to: 'INTRO' | 'BOSS_INVASION' | 'DEVASTATED' | 'BOSS_READY' | 'BOSS_BATTLE' | 'VICTORY_PARADE' | 'PEACEFUL') {
    this.parade?.end(); this.parade = null; this.encounter = null; this.air?.endSquad(); this.wipe = null;
    this.clearStage();
    for (const v of this.traffic.vehicles) { v.hidden = false; v.frozen = false; }
    if (to === 'DEVASTATED') {
      const open = this.bridge.beginInvasion();
      this.epoch = parseIncidentId(open[0]!).epoch; this.seq = this.damage = open.length;
      this.air?.reset(true);
      for (const id of open) this.restore(id);
      this.syncSignals();
    }
    this.phase = to === 'BOSS_INVASION' ? 'INTRO' : to === 'BOSS_BATTLE' ? 'BOSS_READY' : to;
    this.phaseT = 0; this.goalNow = null; this.won = this.tracked = false; this.outro = null;
    // 同じ場面をくり返し試しても報酬が出るように、番号を新しくする
    if (to === 'BOSS_BATTLE' || to === 'VICTORY_PARADE') this.epoch++;
    this.bridge.save({ phase: this.phase, epoch: this.epoch, left: [], metal: this.metal, ...(to === 'DEVASTATED' ? {} : { open: [] }) });
    this.syncLife();
    this.emit({ type: 'phase', phase: this.phase }); this.emit({ type: 'mood', mood: this.mood });
    if (to === 'BOSS_INVASION') this.startInvasion();
    if (to === 'BOSS_BATTLE') this.startBattle();
    if (to === 'VICTORY_PARADE') { this.phase = 'BOSS_BATTLE'; this.startParade(); }
  }
  /** デバッグ専用。再戦の見せ場を、すぐに確かめる */
  debugBattle(what: 'attack' | 'counter' | 'ready' | 'special') {
    const e = this.encounter;
    if (!e?.battle) return;
    if (what === 'attack') this.attack(); else if (what === 'counter') e.battle.counter();
    else { e.debugReady(); this.goalNow = null; if (what === 'special') this.special(); }
  }
  /** デバッグ専用。施設のレベルを、演出なしで上げる */
  debugLevel(id: string, level: number) { this.facilities.setLevel(id, level, false); this.emit({ type: 'structure' }); }
  /** 動作確認用の要約 */
  snapshot() {
    const b = this.encounter?.boss;
    return {
      time: this.time, phase: this.phase, idle: this.idle, goal: this.goal(), vehicles: this.traffic.vehicles.length, map: MAP.id, epoch: this.epoch, bossWins: this.bossWins,
      boss: b ? { act: b.act, x: b.x, power: this.encounter!.power, fighters: this.battle?.fighters.length ?? 0 } : null, parade: this.parade?.progress ?? null, animal: this.animal?.phase ?? null, rascal: this.rascal?.stage ?? null, squirt: this.squirt?.stage ?? null, chasing: !!this.rascal?.officer,
      levels: Object.fromEntries(this.facilities.list.map((f) => [f.def.id, f.level])), halted: this.facilities.list.filter((f) => f.halted).map((f) => f.def.id),
      standing: this.people.list.filter((p) => p.state !== 'down').length,
      incidents: this.incidents.list.map((i) => ({ id: i.id, kind: i.kind, state: i.state, progress: i.progress, unit: i.unit, people: i.people })),
      rail: this.railway && { open: this.railway.field.open, gates: this.railway.closing, trains: this.railway.trains.map((t) => ({ at: t.at, sec: t.at === null ? t.sec : null, dir: t.dir, speed: Math.round(t.speed * 10) / 10 })), cars: this.railway.cars.map((c) => ({ kind: c.kind, state: c.state, sec: c.sec })) },
      ropeway: this.ropeway && { open: this.ropeway.open, moving: this.ropeway.moving, k: Math.round(this.ropeway.k * 100) / 100 },
      air: this.air && { runway: this.air.runway, lander: this.air.lander, open: this.air.field.runway, taxi: this.air.field.taxi, planes: this.air.planes.map((a) => ({ id: a.id, kind: a.kind, state: a.state, stand: a.stand, y: Math.round(a.y * 10) / 10 })) },
      queue: this.dispatch.queue.map((i) => i.id), units: this.facilities.units.map((u) => ({ id: u.id, state: u.state })),
    };
  }
}

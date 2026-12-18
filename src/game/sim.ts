import { Rng, clamp01, damp } from '../utils/math';
import { BALANCE, type EventKind } from './config/balance';
import { nodeDef, PEOPLE, WATER_SPOTS, type NodeId } from './config/layout';
import { getUpgrade, type UpgradeId } from './config/upgrades';
import { INITIAL_CARS, PARADE_FLOATS, VEHICLE_SPECS } from './config/vehicles';
import { Animal, type AnimalKind } from './systems/events/animal';
import { EventDirector } from './systems/events/director';
import { Helicopter, HELI_PAD } from './systems/fire/helicopter';
import { PropSystem } from './systems/repair/props';
import { laneId, LANES, type LaneId } from './systems/traffic/roadGraph';
import { TrafficSystem, type Vehicle } from './systems/traffic/traffic';
import { railPosition, TrainSystem } from './systems/traffic/train';

export type SfxName = 'engine' | 'horn' | 'siren' | 'construction' | 'cat' | 'dog' | 'topple' | 'repair' | 'coin'
  | 'powerup' | 'tap' | 'hammer' | 'helicopter' | 'train' | 'duck' | 'splash';
export type FxKind = 'star' | 'heart' | 'puff' | 'confetti' | 'note' | 'water' | 'zzz' | 'leaf';
export type SimEvent =
  | { type: 'sfx'; name: SfxName; rate?: number; volume?: number }
  | { type: 'fx'; kind: FxKind; x: number; y: number; z: number; n: number; tx?: number; tz?: number }
  | { type: 'mood'; mood: 'town' | 'animal' | 'parade' }
  | { type: 'structure' };

export interface Tappable { id: string; x: number; y: number; z: number; r: number }
export const SITE = { x: 8, z: 6.2 };
const SITE_FLOORS = 4;

interface Truck { v: Vehicle; poi: string; door: number; open: boolean }
interface Mission { spot: (typeof WATER_SPOTS)[number]; trucks: Truck[]; pending: number; t: number; phase: 'opening' | 'out' | 'back'; arrived: Set<Truck>; workT: number; started: number }

/**
 * 街のすべての状態。React にも Three.js にも依存しない。
 * 描画側は毎フレーム update() を呼び、値を読むだけ。音やパーティクルは on() で受け取る。
 */
export class ToyTownSim {
  readonly rng: Rng;
  readonly traffic: TrafficSystem;
  readonly props = new PropSystem();
  readonly train = new TrainSystem();
  readonly director: EventDirector;
  readonly upgrades = new Set<UpgradeId>();
  readonly people = PEOPLE.map(([x, z, color]) => ({ x, z, color, hop: 0, phase: x * 1.7 + z }));
  time = 0;
  animal: Animal | null = null;
  heli: Helicopter | null = null;
  toy = { visible: false, x: 0, y: 0, z: 0, t: 0, kind: 'cat' as AnimalKind };
  fire: Truck;
  ladder: Truck | null = null;
  crew: Vehicle;
  mission: Mission | null = null;
  rainbow = { x: 0, z: 0, level: 0 };
  site = { floors: 2, work: 0, pop: 1, done: 0 };
  ferrisBoost = 0;
  playHop = 0;
  duckHop = 0;
  fountain = 0;
  stationHop = 0;
  gasHop = 0;
  /** 解放演出。id ごとの経過時間 */
  readonly reveal = new Map<UpgradeId, number>();
  private queue: string[] = [];
  private job: { id: string; lane: LaneId; at: number; phase: 'go' | 'work' } | null = null;
  private crewHome = true;
  private parade: Vehicle[] = [];
  private paradeLeft = 0;
  private paradeSpawn = 0;
  private heliT = Infinity;
  private bits = 0;
  private listeners = new Set<(e: SimEvent) => void>();

  constructor(seed?: number, upgrades: readonly UpgradeId[] = []) {
    this.rng = new Rng(seed);
    this.traffic = new TrafficSystem(this.rng);
    this.traffic.onHonk = (v) => this.sfx('horn', VEHICLE_SPECS[v.kind].pitch, 0.35);
    this.director = new EventDirector(this.rng, { start: (k) => this.startEvent(k) });
    const starts: LaneId[] = ['nw>n', 'c>w', 'sw>s', 'ne>n', 'n>c', 'se>e', 'e>c', 'w>nw', 's>c'];
    INITIAL_CARS.forEach((c, i) => this.traffic.spawnCivil(c.kind, c.color, starts[i]));
    const fire = this.traffic.create('fire', 'service');
    this.traffic.parkAt(fire, 'bayFire');
    this.fire = { v: fire, poi: 'bayFire', door: 0, open: false };
    this.crew = this.traffic.create('repair', 'service');
    this.traffic.parkAt(this.crew, 'bayRepair');
    for (const id of upgrades) this.applyUpgrade(id, false);

    this.props.onLanded = (p) => {
      this.sfx('topple', p.kind === 'house' || p.kind === 'shop' || p.kind === 'clock' ? 0.85 : 1.15);
      this.fx('puff', p.x + Math.sin(p.fall) * 1.6, 0.4, p.z + Math.cos(p.fall) * 1.6, 9);
      this.fx('star', p.x, 2, p.z, 4);
      this.syncSignals();
    };
    this.props.onNeglected = (p) => this.askRepair(p.id);
    this.props.onRepaired = (p) => {
      this.sfx('repair');
      this.fx('star', p.x, 2.6, p.z, 14);
      p.wiggle = 1;
      this.syncSignals();
      if (this.job?.id === p.id && this.job.phase === 'work') this.nextJob();
    };
    this.train.onDepart = () => { this.sfx('train', 1, 0.25); };
  }

  on(fn: (e: SimEvent) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit(e: SimEvent) { for (const l of this.listeners) l(e); }
  private sfx(name: SfxName, rate = 1, volume = 1) { this.emit({ type: 'sfx', name, rate, volume }); }
  private fx(kind: FxKind, x: number, y: number, z: number, n: number, tx?: number, tz?: number) {
    this.emit({ type: 'fx', kind, x, y, z, n, tx, tz });
  }

  // ───────── 更新 ─────────

  update(frameDt: number) {
    // 処理落ちしても大きく飛ばないように、細かく分けて進める
    let left = Math.min(frameDt, 0.2);
    while (left > 1e-5) {
      const dt = Math.min(left, 1 / 30);
      this.step(dt);
      left -= dt;
    }
  }

  private step(dt: number) {
    this.time += dt;
    this.director.update(dt);
    this.updateAnimal(dt);
    this.traffic.obstacles = this.animal && Math.abs(this.animal.x) < 24
      ? [{ x: this.animal.x, z: this.animal.z, radius: this.animal.radius, ignoreId: null }] : [];
    this.traffic.update(dt);
    this.train.update(dt, [this.crossingBusy(1), this.crossingBusy(-1)], this.railBlocks());
    this.props.workDuration = this.upgrades.has('site_crane') ? BALANCE.repair.craneWorkDuration : BALANCE.repair.workDuration;
    this.props.update(dt);
    this.updateMission(dt);
    this.updateCrew(dt);
    this.updateSite(dt);
    this.updateParade(dt);
    this.updateHeli(dt);
    for (const [id, t] of this.reveal) this.reveal.set(id, t + dt);
    const fade = (v: number, r: number) => Math.max(0, v - dt * r);
    this.ferrisBoost = fade(this.ferrisBoost, 0.2);
    this.playHop = fade(this.playHop, 0.8);
    this.duckHop = fade(this.duckHop, 0.7);
    this.fountain = fade(this.fountain, 0.3);
    this.stationHop = fade(this.stationHop, 1.2);
    this.gasHop = fade(this.gasHop, 1.2);
    for (const p of this.people) {
      p.hop = fade(p.hop, 1.1);
      const guest = this.animal ?? this.parade[0];
      if (p.hop === 0 && guest && Math.hypot(guest.x - p.x, guest.z - p.z) < 8 && this.rng.chance(dt * 1.4)) p.hop = 1;
    }
  }

  private crossingBusy(side: 1 | -1) {
    const near = (o: { x: number; z: number }) => o.x * side > 16.5 && Math.abs(o.z) < 5;
    return (!!this.animal && near(this.animal)) || this.parade.some(near);
  }

  /** 線路の上に倒れている建物。片づくまで電車は手前で待つ */
  private railBlocks() {
    return this.props.broken.filter((p) => p.kind === 'house' || p.kind === 'clock').map((p) => railPosition(p.x, p.z));
  }

  private syncSignals() {
    for (const [node, s] of this.traffic.signals) {
      s.working = ![...this.props.props.values()].some((p) => p.kind === 'signal' && p.node === node && p.state !== 'standing');
    }
  }

  // ───────── イベント ─────────

  trigger(kind: EventKind) { return this.director.request(kind); }

  private startEvent(kind: EventKind): boolean {
    if (kind === 'cat' || kind === 'dog') {
      this.animal = new Animal(kind, this.rng.chance(0.5) ? 'wo' : 'eo', {
        rng: this.rng,
        findToppleTarget: (x, z, r) => {
          const near = [...this.props.props.values()].filter((p) => p.state === 'standing' && Math.hypot(p.x - x, p.z - z) < r
            // 走っている電車の上には倒さない
            && !((p.kind === 'house' || p.kind === 'clock') && this.train.near(railPosition(p.x, p.z))));
          if (!near.length || this.props.broken.length >= BALANCE.events.toppledMax) return null;
          const big = near.filter((p) => p.kind === 'house' || p.kind === 'shop' || p.kind === 'clock');
          return this.rng.pick(big.length && this.rng.chance(0.6) ? big : near);
        },
        topple: (id) => { this.topple(id); },
        chaseNode: () => this.chaseNode(),
        emit: (k, a) => {
          if (k === 'meow') this.sfx('cat', 0.82 + this.rng.next() * 0.12, 0.8);
          if (k === 'bark') this.sfx('dog', 0.82 + this.rng.next() * 0.12, 0.7);
          if (k === 'love') this.fx('heart', a.x, 4.4, a.z, 9);
          if (k === 'zzz') this.fx('zzz', a.x + Math.sin(a.heading) * 1.8, 3, a.z + Math.cos(a.heading) * 1.8, 3);
        },
      });
      this.heliT = this.heli ? 9 : Infinity;
      this.emit({ type: 'mood', mood: 'animal' });
      return true;
    }
    if (kind === 'parade') {
      this.paradeLeft = PARADE_FLOATS.length;
      this.paradeSpawn = 0;
      this.emit({ type: 'mood', mood: 'parade' });
      return true;
    }
    if (kind === 'fire') return this.startMission();
    this.site.work = BALANCE.construction.workDuration;
    this.sfx('construction', 1, 0.6);
    return true;
  }

  private chaseNode(): NodeId | null {
    const a = this.animal;
    if (!a) return null;
    let target = this.traffic.vehicles.find((v) => v.chased);
    if (!target || Math.hypot(target.x - a.x, target.z - a.z) > 16 || target.legs[0]?.kind === 'wait') {
      if (target) target.chased = false;
      target = this.traffic.vehicles
        .filter((v) => v.role === 'civil' && v.legs[0]?.kind === 'lane')
        .sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
      if (target) { target.chased = true; target.hop = 1; this.sfx('horn', VEHICLE_SPECS[target.kind].pitch, 0.4); }
    }
    return target?.legs.find((l) => l.kind === 'lane')?.to ?? null;
  }

  private updateAnimal(dt: number) {
    const a = this.animal;
    if (!a) return;
    a.update(dt);
    if (a.phase === 'gone') {
      for (const v of this.traffic.vehicles) v.chased = false;
      this.animal = null;
      this.toy.visible = false;
      this.emit({ type: 'mood', mood: 'town' });
      this.director.finish(a.kind);
    }
  }

  private updateParade(dt: number) {
    if (this.paradeLeft > 0) {
      this.paradeSpawn -= dt;
      const prev = this.parade[this.parade.length - 1];
      if (this.paradeSpawn <= 0 && (!prev || prev.x > -22.5)) {
        const v = this.traffic.create(PARADE_FLOATS[PARADE_FLOATS.length - this.paradeLeft]!, 'parade');
        v.priority = true;
        this.traffic.follow(v, ['wo', 'w', 'nw', 'n', 'c', 's', 'se', 'e', 'eo'], () => this.endFloat(v));
        this.parade.push(v);
        this.paradeLeft--;
        this.paradeSpawn = 1.6;
      }
    }
    if (!this.parade.length) return;
    this.bits -= dt;
    if (this.bits < 0) {
      this.bits = 0.55;
      const v = this.rng.pick(this.parade);
      if (Math.abs(v.x) < 22) this.fx(this.rng.chance(0.65) ? 'confetti' : 'note', v.x, 2.6, v.z, 4);
    }
  }
  private endFloat(v: Vehicle) {
    this.parade = this.parade.filter((p) => p !== v);
    this.traffic.remove(v);
    if (!this.parade.length && !this.paradeLeft) {
      this.emit({ type: 'mood', mood: 'town' });
      this.director.finish('parade');
    }
  }

  // ───────── 消防 ─────────

  private startMission(): boolean {
    if (this.mission) return false;
    const trucks = this.ladder ? [this.fire, this.ladder] : [this.fire];
    this.mission = { spot: this.rng.pick(WATER_SPOTS), trucks, pending: trucks.length, t: 0, phase: 'opening', arrived: new Set(), workT: 0, started: 0 };
    for (const t of trucks) t.open = true;
    this.stationHop = 1;
    this.sfx('siren', 1, 0.6);
    return true;
  }

  private updateMission(dt: number) {
    for (const t of [this.fire, this.ladder]) if (t) t.door = damp(t.door, t.open ? 1 : 0, 3.2, dt);
    this.rainbow.level = damp(this.rainbow.level, this.mission?.phase === 'out' && this.mission.workT > 1.6 ? 1 : 0, 1.6, dt);
    const m = this.mission;
    if (!m) return;
    m.t += dt;
    const lane = laneId(m.spot.lane[0], m.spot.lane[1]);
    const at = (i: number) => Math.max(0.2, m.spot.at - i * 3.7);
    while (m.started < m.trucks.length && m.t > 1.1 + m.started * 1.3) {
      const t = m.trucks[m.started]!;
      const i = m.started++;
      t.v.priority = true;
      m.phase = 'out';
      this.traffic.dispatch(t.v, lane, at(i), () => m.arrived.add(t), this.lanesNearAnimal());
    }
    if (m.phase === 'out') {
      if (m.arrived.size) {
        // 先に着いた車から放水。ぜんぶ着いたら終わりの時間を数える。
        if (m.arrived.size === m.trucks.length) m.workT += dt;
        if (m.workT === dt) this.sfx('splash', 1, 0.7);
        this.rainbow.x = m.spot.target[0]; this.rainbow.z = m.spot.target[1];
        this.bits -= dt;
        if (this.bits < 0) {
          this.bits = 0.05;
          for (const t of m.arrived) this.fx('water', t.v.x, t.v.kind === 'ladder' ? 3.6 : 1.7, t.v.z, 2, m.spot.target[0], m.spot.target[1]);
        }
      }
      if (m.workT > BALANCE.fire.workDuration) {
        m.phase = 'back';
        this.fx('star', m.spot.target[0], 1.4, m.spot.target[1], 8);
        // 前の車から順に帰る
        m.trucks.forEach((t, i) => this.traffic.returnTo(t.v, lane, at(i), t.poi, () => {
          t.v.priority = false; t.open = false;
          if (--m.pending === 0) { this.mission = null; this.director.finish('fire'); }
        }));
      }
    }
  }

  private lanesNearAnimal(): Set<LaneId> {
    const out = new Set<LaneId>();
    const a = this.animal;
    if (a) for (const l of LANES.values()) {
      const p = l.path.sample(l.path.length / 2);
      if (Math.hypot(p.x - a.x, p.z - a.z) < 5.5) out.add(l.id);
    }
    return out;
  }

  // ───────── 修復 ─────────

  topple(id: string) { return this.props.topple(id); }

  askRepair(id: string): boolean {
    if (!this.props.requestRepair(id)) return false;
    this.queue.push(id);
    const p = this.props.get(id)!;
    p.wiggle = 1;
    this.fx('star', p.x, 1.6, p.z, 4);
    if (this.crewHome && !this.job) this.nextJob();
    return true;
  }

  private nearestLane(x: number, z: number) {
    let best = { lane: 'c>e' as LaneId, at: 1, d: Infinity };
    for (const l of LANES.values()) {
      if (l.id.includes('o')) continue;
      for (let s = 0.6; s <= l.path.length - 0.6; s += 0.4) {
        const p = l.path.sample(s);
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < best.d) best = { lane: l.id, at: s, d };
      }
    }
    return best;
  }

  private nextJob() {
    const here = this.job;
    const id = this.queue.shift();
    if (!id) {
      this.job = null;
      if (here && !this.crewHome) {
        this.traffic.returnTo(this.crew, here.lane, here.at, 'bayRepair', () => {
          this.crewHome = true;
          this.crew.priority = false;
          this.swapCrew();
          if (this.queue.length) this.nextJob();
        });
      }
      return;
    }
    const p = this.props.get(id)!;
    const t = this.nearestLane(p.x, p.z);
    this.job = { id, lane: t.lane, at: t.at, phase: 'go' };
    const job = this.job;
    const arrive = () => { if (this.job === job && job.phase === 'go') this.startWork(job); };
    this.crew.priority = true;
    this.sfx('engine', 1.1, 0.5);
    if (this.crewHome) { this.crewHome = false; this.traffic.dispatch(this.crew, t.lane, t.at, arrive, this.lanesNearAnimal()); }
    else this.traffic.travel(this.crew, here!.lane, here!.at, t.lane, t.at, arrive);
  }

  private startWork(job: NonNullable<ToyTownSim['job']>) {
    job.phase = 'work';
    if (this.props.get(job.id)!.state === 'standing') { this.nextJob(); return; }
    this.props.beginRepair(job.id);
    this.sfx('hammer', 1, 0.8);
  }

  /** 修復車が、今どの建物に向いて作業しているか（クレーンの向きに使う） */
  get crewTarget() {
    const j = this.job;
    if (!j || j.phase !== 'work' || this.crew.legs.length) return null;
    return this.props.get(j.id) ?? null;
  }

  private updateCrew(dt: number) {
    const busy = [...this.props.props.values()];
    for (const p of busy) {
      // 車が着けなくても、待たせすぎない
      if (p.state === 'waiting' && p.t > BALANCE.repair.travelTimeout) {
        this.queue = this.queue.filter((q) => q !== p.id);
        this.props.beginRepair(p.id);
        this.sfx('hammer', 1, 0.6);
      }
      if (p.state === 'repairing' && this.rng.chance(dt * 5)) {
        this.fx('puff', p.x + this.rng.range(-1.2, 1.2), 0.5, p.z + this.rng.range(-1.2, 1.2), 1);
      }
    }
  }

  private swapCrew() {
    const want = this.upgrades.has('site_crane') ? 'crane' : 'repair';
    if (this.crew.kind === want || !this.crewHome) return;
    this.traffic.remove(this.crew);
    this.crew = this.traffic.create(want, 'service');
    this.traffic.parkAt(this.crew, 'bayRepair');
  }

  // ───────── 工事・ヘリ ─────────

  private updateSite(dt: number) {
    const s = this.site;
    s.pop = Math.min(1, s.pop + dt * 1.1);
    if (s.work <= 0) return;
    s.work -= dt;
    if (this.rng.chance(dt * 2.5)) this.fx('puff', SITE.x + this.rng.range(-3, 2), 0.4, SITE.z + this.rng.range(-1, 2), 1);
    if (s.work <= 0) {
      s.floors = s.floors >= SITE_FLOORS ? 1 : s.floors + 1;
      s.pop = 0;
      const full = s.floors === SITE_FLOORS;
      this.sfx(full ? 'repair' : 'tap', full ? 1 : 0.8);
      this.fx(full ? 'confetti' : 'star', SITE.x + 1.6, 1.5 + s.floors * 1.2, SITE.z + 1, full ? 26 : 8);
      this.director.finish('construction');
    }
  }

  private updateHeli(dt: number) {
    const h = this.heli;
    if (!h) return;
    h.update(dt);
    this.heliT -= dt;
    if (this.heliT <= 0 && this.animal && h.launch(false)) { this.heliT = Infinity; this.sfx('helicopter', 1, 0.5); }
    const toy = this.toy;
    if (!toy.visible) return;
    toy.t += dt;
    const rest = toy.kind === 'cat' ? 0.75 : 0.45;
    const a = this.animal;
    if (toy.y > rest) {
      toy.y = Math.max(rest, toy.y - (2 + toy.t * 9) * dt);
      if (toy.y === rest) { toy.t = 0; a?.giveToy(); this.fx('star', toy.x, 1.2, toy.z, 6); }
    } else if (a) {
      // 動物の鼻先で、ころころ転がる
      const want = a.phase === 'play' ? 3 + Math.sin(toy.t * 5) * 0.5 : 3.1;
      toy.x = damp(toy.x, a.x + Math.sin(a.heading) * want, 8, dt);
      toy.z = damp(toy.z, a.z + Math.cos(a.heading) * want, 8, dt);
    }
  }

  // ───────── パワーアップ ─────────

  applyUpgrade(id: UpgradeId, celebrate = true) {
    if (this.upgrades.has(id)) return;
    this.upgrades.add(id);
    this.reveal.set(id, celebrate ? 0 : 99);
    if (id === 'car_bus' || id === 'car_icecream') {
      const bus = id === 'car_bus';
      const v = this.traffic.spawnCivil(bus ? 'bus' : 'icecream', bus ? '#ff7043' : '#fff4f8', bus ? 'w>c' : 'c>e');
      if (celebrate) v.appear = 0;
    }
    if (id === 'fire_ladder') {
      const v = this.traffic.create('ladder', 'service');
      this.traffic.parkAt(v, 'bayLadder');
      this.ladder = { v, poi: 'bayLadder', door: 0, open: false };
    }
    if (id === 'site_crane') this.swapCrew();
    if (id === 'fire_heli') {
      const h = new Helicopter();
      h.getTarget = () => {
        const a = this.animal;
        if (!a || a.phase === 'leave' || a.phase === 'play') return null;
        return { x: a.x + Math.sin(a.heading) * 2.6, z: a.z + Math.cos(a.heading) * 2.6, ready: a.onTray && a.act === 'none' };
      };
      h.onDrop = (x, z) => { this.toy = { visible: true, x, y: h.y - 2, z, t: 0, kind: this.animal?.kind ?? 'cat' }; };
      this.heli = h;
      if (celebrate) { h.y = HELI_PAD.y + 5; h.mode = 'land'; }
    }
    this.emit({ type: 'structure' });
  }

  /** 着地のきらきら */
  celebrate(id: UpgradeId) {
    const [x, z] = getUpgrade(id).focus;
    this.fx('star', x, 2.5, z, 16);
    this.fx('confetti', x, 3.5, z, 22);
  }

  /** 解放演出を始めてから、お披露目の動きを見せる */
  showOff(id: UpgradeId) {
    if (id === 'fire_ladder') this.trigger('fire');
    else if (id === 'fire_heli') this.heli?.launch(true);
    else if (id === 'site_crane' || id === 'site_excavator') this.trigger('construction');
    else if (id === 'park_ferris') this.ferrisBoost = 1;
    else if (id === 'park_playground') this.playHop = 1;
  }

  // ───────── タップ ─────────

  tappables(): Tappable[] {
    const out: Tappable[] = [];
    const a = this.animal;
    if (a) out.push({ id: 'animal', x: a.x, y: 2 + a.y, z: a.z, r: 2.8 });
    for (const v of this.traffic.vehicles) if (!v.hidden && !v.parked) out.push({ id: `car:${v.id}`, x: v.x, y: 0.8 + v.y, z: v.z, r: 1.5 });
    for (const p of this.props.props.values()) {
      const down = p.state !== 'standing';
      const big = p.kind === 'house' || p.kind === 'shop' || p.kind === 'clock';
      const k = down ? 1.6 : 0;
      out.push({ id: `prop:${p.id}`, x: p.x + Math.sin(p.fall) * k, y: down ? 0.8 : p.kind === 'signal' || p.kind === 'lamp' ? 2.5 : 1.6, z: p.z + Math.cos(p.fall) * k, r: big ? 2.2 : down ? 1.8 : 1.1 });
    }
    out.push({ id: 'station', x: -7.3, y: 2, z: -6, r: 3.2 }, { id: 'site', x: 8.4, y: 1.5, z: 6.6, r: 3.4 }, { id: 'gas', x: 7.4, y: 1.8, z: 14.4, r: 2.6 });
    out.push({ id: 'ducks', x: 17.3, y: 0.3, z: 9.1, r: 2 }, { id: 'fountain', x: -7, y: 0.8, z: 5.2, r: 1.4 }, { id: 'play', x: -4, y: 1, z: 6.4, r: 2.1 });
    if (this.upgrades.has('park_ferris')) out.push({ id: 'ferris', x: -9.8, y: 4, z: 6.9, r: 3 });
    if (this.heli) out.push({ id: 'heli', x: this.heli.x, y: this.heli.y + 0.7, z: this.heli.z, r: 1.6 });
    for (const o of [0, 4.4]) { const t = this.train.sample(o); out.push({ id: 'train', x: t.x, y: 0.9, z: t.z, r: 1.9 }); }
    this.people.forEach((p, i) => out.push({ id: `person:${i}`, x: p.x, y: 0.6, z: p.z, r: 0.75 }));
    return out;
  }

  tap(id: string) {
    const [kind, key] = id.split(':') as [string, string | undefined];
    if (kind === 'animal') { this.animal?.pet(); return; }
    if (kind === 'car') {
      const v = this.traffic.vehicles.find((c) => c.id === Number(key));
      if (!v) return;
      v.hop = 1; v.boost = 1.4; v.blink = 1;
      if (v.kind === 'fire' || v.kind === 'ladder') this.sfx('siren', 1.05, 0.5);
      else if (v.kind === 'dump' || v.kind === 'crane' || v.kind === 'repair') { this.sfx('horn', VEHICLE_SPECS[v.kind].pitch); this.sfx('construction', 1.1, 0.4); }
      else { this.sfx('horn', VEHICLE_SPECS[v.kind].pitch); this.sfx('engine', VEHICLE_SPECS[v.kind].pitch, 0.35); }
      this.fx(v.kind === 'icecream' ? 'heart' : 'note', v.x, 2.2, v.z, 3);
      return;
    }
    if (kind === 'prop') { this.tapProp(key!); return; }
    if (kind === 'person') { this.people[Number(key)]!.hop = 1; this.sfx('tap', 1.4); const p = this.people[Number(key)]!; this.fx('heart', p.x, 1.6, p.z, 2); return; }
    switch (kind) {
      case 'station':
        this.stationHop = 1;
        if (!this.trigger('fire')) { this.sfx('tap', 0.9); this.fx('star', -7.3, 4.6, -5, 4); }
        break;
      case 'site':
        if (!this.trigger('construction')) { this.site.work += this.site.work > 0 && this.site.work < 6 ? 2 : 0; this.sfx('hammer', 1.1, 0.7); }
        this.fx('star', SITE.x, 2, SITE.z, 4);
        break;
      case 'gas': this.gasHop = 1; this.sfx('coin', 0.8, 0.5); this.fx('star', 7.4, 3.6, 14, 4); break;
      case 'ducks': this.duckHop = 1; this.sfx('duck', 1.1); this.fx('note', 17.3, 1, 9.1, 3); break;
      case 'fountain': this.fountain = 1; this.sfx('splash', 1.2, 0.5); break;
      case 'play': this.playHop = 1; this.sfx('tap', 1.2); this.fx('star', -4.4, 2.4, 6.3, 5); for (const p of this.people.slice(0, 3)) p.hop = 1; break;
      case 'ferris': this.ferrisBoost = 1; this.sfx('powerup', 1.15, 0.45); this.fx('note', -9.8, 7, 6.9, 5); break;
      case 'heli': if (this.heli?.launch(true)) this.sfx('helicopter', 1, 0.6); break;
      case 'train': this.train.hop = 1; this.sfx('train'); { const t = this.train.sample(0); this.fx('puff', t.x, 2.2, t.z, 5); } break;
    }
  }

  tapGround(x: number, z: number) {
    this.sfx('tap', 1.15, 0.5);
    this.fx('star', x, 0.4, z, 2);
  }

  private tapProp(id: string) {
    const p = this.props.get(id);
    if (!p) return;
    if (p.state === 'fallen') { this.sfx('tap'); this.askRepair(id); return; }
    p.wiggle = 1;
    if (p.state !== 'standing') { this.sfx('tap', 1.1, 0.7); return; }
    if (p.kind === 'signal') { this.traffic.signals.get(p.node!)?.press(); this.sfx('tap', 1.3); this.fx('star', p.x, 3, p.z, 2); }
    else if (p.kind === 'tree') { this.sfx('tap', 0.75); this.fx('leaf', p.x, 2.4, p.z, 7); }
    else if (p.kind === 'clock') { this.sfx('coin', 0.7, 0.7); this.fx('note', p.x, 5, p.z, 4); }
    else if (p.kind === 'shop') { this.sfx('coin', 1, 0.6); this.fx('heart', p.x, 3.4, p.z, 5); }
    else { this.sfx('tap', 0.9 + clamp01((p.variant ?? 0) / 6) * 0.5); this.fx(p.kind === 'house' ? 'note' : 'star', p.x, 3.4, p.z, 3); }
  }

  /** 動作確認用の要約 */
  snapshot() {
    return {
      time: this.time, major: this.director.major, minor: this.director.minor,
      animal: this.animal && { kind: this.animal.kind, phase: this.animal.phase, act: this.animal.act, x: this.animal.x, z: this.animal.z },
      props: Object.fromEntries([...this.props.props].map(([k, p]) => [k, p.state])),
      upgrades: [...this.upgrades], vehicles: this.traffic.vehicles.length, floors: this.site.floors,
      mission: this.mission?.phase ?? null, heli: this.heli?.mode ?? null, node: nodeDef('c').x,
    };
  }
}

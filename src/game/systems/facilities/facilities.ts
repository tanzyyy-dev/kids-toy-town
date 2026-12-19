import { BALANCE } from '../../config/balance';
import { MAP } from '../../maps';
import type { FacilityDef } from '../../maps/types';
import { damp } from '../../../utils/math';
import type { TrafficSystem, Vehicle } from '../traffic/traffic';
import type { PeopleSystem } from '../population/people';
import type { RailCar, RailwaySystem } from '../rail/railway';
import type { SeaSystem } from '../sea/sea';
import type { Ship } from '../sea/ship';
import { Helicopter } from './helicopter';

export type UnitState = 'home' | 'go' | 'work' | 'back' | 'patrol';
/** 働く車・船・ヘリ1台ぶんの、しごとの状態 */
export interface Unit {
  id: string;
  facility: string;
  v: Vehicle | null;
  heli: Helicopter | null;
  ship: Ship | null;
  rail: RailCar | null;
  poi: string;
  state: UnitState;
  incident: string | null;
  /** いまいる（向かっている）車線の位置 */
  lane: string; at: number;
  t: number;
  /** 車が目的地に着いたか。時間切れで先に作業が始まることがある */
  arrived: boolean;
}
export interface Facility {
  def: FacilityDef;
  level: number;
  /** 終了時の襲来で、止まっている */
  halted: boolean;
  units: Unit[];
  /** 建設・強化の演出 0〜。buildTime を超えたら完成 */
  build: number;
  from: number;
  hop: number;
  door: number;
}

/** 施設の定義（マップ）と、いまのレベル・車・人（ここ）を分けて持つ。 */
export class FacilitySystem {
  readonly all = new Map<string, Facility>();
  onBuilt: (f: Facility) => void = () => {};
  constructor(private readonly traffic: TrafficSystem, private readonly people: PeopleSystem, private readonly sea: SeaSystem | null = null, private readonly railway: RailwaySystem | null = null) {
    for (const def of MAP.facilities) this.all.set(def.id, { def, level: 0, halted: false, units: [], build: 99, from: 0, hop: 0, door: 0 });
  }
  get(id: string) { return this.all.get(id)!; }
  get list() { return [...this.all.values()]; }
  get units() { return this.list.flatMap((f) => f.units); }
  get helis() { return this.units.flatMap((u) => (u.heli ? [u.heli] : [])); }
  get levels() { return this.list.reduce((a, f) => a + f.level, 0); }
  get allMax() { return this.list.every((f) => f.level >= f.def.levels.length); }
  /** いま働ける施設のレベル。止まっていれば 0 */
  active(id: string | null) { const f = id ? this.all.get(id) : null; return f && !f.halted && f.build >= BALANCE.facilities.buildTime ? f.level : 0; }

  setLevel(id: string, level: number, animate: boolean) {
    const f = this.get(id);
    if (level <= f.level) return;
    f.from = f.level; f.level = level;
    f.build = animate ? 0 : 99;
    if (!animate) this.equip(f);
  }

  /** レベルぶんの車・ヘリ・人をそろえる。前のレベルのものはそのまま残す */
  private equip(f: Facility) {
    const index = this.list.indexOf(f);
    f.def.levels.slice(0, f.level).forEach((l, n) => {
      l.units.forEach((u, i) => {
        const id = `${f.def.id}-${n + 1}-${i}`;
        if (f.units.some((x) => x.id === id)) return;
        const v = this.traffic.create(u.kind, 'service');
        this.traffic.parkAt(v, u.poi);
        v.priority = false;
        if (f.build < 99) v.appear = 0.3;
        f.units.push({ id, facility: f.def.id, v, heli: null, ship: null, rail: null, poi: u.poi, state: 'home', incident: null, lane: '', at: 0, t: 0, arrived: true });
      });
      l.ships?.forEach((u, i) => {
        const id = `${f.def.id}-${n + 1}-ship${i}`;
        if (!this.sea || f.units.some((x) => x.id === id)) return;
        const ship = this.sea.create(u.kind, 'service', '#ffffff', u.berth);
        if (f.build < 99) ship.appear = 0;
        f.units.push({ id, facility: f.def.id, v: null, heli: null, ship, rail: null, poi: '', state: 'home', incident: null, lane: '', at: 0, t: 0, arrived: true });
      });
      l.rails?.forEach((u, i) => {
        const id = `${f.def.id}-${n + 1}-rail${i}`;
        if (!this.railway || f.units.some((x) => x.id === id)) return;
        const rail = this.railway.create(u.kind, u.bay);
        if (f.build < 99) rail.appear = 0;
        f.units.push({ id, facility: f.def.id, v: null, heli: null, ship: null, rail, poi: '', state: 'home', incident: null, lane: '', at: 0, t: 0, arrived: true });
      });
      if (l.heli) {
        const id = `${f.def.id}-heli`;
        if (!f.units.some((x) => x.id === id)) f.units.push({ id, facility: f.def.id, v: null, heli: new Helicopter(l.heli.pad, l.heli.color, index % 3), ship: null, rail: null, poi: '', state: 'home', incident: null, lane: '', at: 0, t: 0, arrived: true });
      }
    });
    const staff = f.def.levels[f.level - 1]?.staff ?? 0, have = this.people.list.filter((p) => p.staff === f.def.id).length;
    for (let i = have; i < staff; i++) {
      const [x, z] = f.def.staffAt[i]!;
      this.people.add({ x, z, shirt: f.def.uniform ?? f.def.color, pants: '#4a5164', hair: '#4a3a3a' }, f.def.id, f.def.hat);
    }
    const speed = BALANCE.facilities.vehicleSpeed[f.level]!;
    for (const u of f.units) if (u.v) u.v.cruise = speed * (u.v.kind === 'bike' ? 1.15 : 1);
    for (const u of f.units) if (u.ship) u.ship.cruise = speed;
    for (const u of f.units) if (u.rail) u.rail.cruise = speed;
  }

  update(dt: number) {
    for (const f of this.all.values()) {
      f.hop = Math.max(0, f.hop - dt * 1.2);
      const out = f.units.some((u) => u.v && (u.state === 'go' || u.state === 'back' || u.state === 'patrol') && Math.hypot(u.v.x - f.def.x, u.v.z - f.def.z) < 9);
      f.door = damp(f.door, out ? 1 : 0, 4, dt);
      if (f.build < BALANCE.facilities.buildTime) {
        f.build += dt;
        if (f.build >= BALANCE.facilities.buildTime) { this.equip(f); this.onBuilt(f); f.build = Math.max(f.build, 3); }
      } else f.build = Math.min(99, f.build + dt);
      for (const u of f.units) { u.t += dt; u.heli?.update(dt); }
    }
  }

  /** 出ている車・船・鉄道の作業車の、作業の向き */
  static body(u: Unit) { return u.v ?? u.ship ?? u.rail; }
  /** 車庫・桟橋・屋上で、すぐに出られるか */
  ready(u: Unit) { return u.state === 'home' && (!u.v || (u.v.appear >= 1 && u.v.parked)) && (!u.ship || u.ship.appear >= 1) && (!u.rail || (u.rail.appear >= 1 && u.rail.state === 'home')); }

  /** 全部の車とヘリを、演出なしで車庫に戻す */
  allHome() {
    for (const u of this.units) {
      u.state = 'home'; u.incident = null; u.arrived = true;
      if (u.v) { this.traffic.parkAt(u.v, u.poi); u.v.priority = false; u.v.hidden = false; u.v.scripted = false; u.v.workAt = null; }
      u.heli?.reset();
      if (u.ship) this.sea!.park(u.ship);
      // 鉄道の作業車は、railway.reset() が車庫へ戻す
    }
  }
}

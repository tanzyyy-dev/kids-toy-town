import { BATTLE, type Arm, type Might, type Weapon } from '../../config/battle';
import type { BossDef, CounterLook } from '../../maps/types';
import type { SfxName } from '../../../audio/names';
import { clamp01, damp, Rng } from '../../../utils/math';
import type { Encounter } from './encounter';

export interface P3 { x: number; y: number; z: number }
/** 攻撃できる車や船。位置は毎回、本物の車から読む */
export interface Source extends P3 {
  id: string; arm: Arm;
  /** 撃ったときや、反撃を受けたときに、はねる車体 */
  body: { hop: number; wobble?: number } | null;
  /** 攻撃のとき、ときどき鳴らす音（警笛など） */
  call?: SfxName;
  /** 砲を屋根にのせて見せるか */
  mount: boolean;
  /** ボスのそばに着いているか。先に撃つ */
  near: boolean;
}
export interface Fighter extends Source { /** 撃った反動 0〜1 */ kick: number; /** 砲の向き */ aim: number; /** 反撃を受けて、ひるんでいる残り秒数 */ daze: number; last: number }
export interface Shot {
  weapon: Weapon | 'orb'; look: CounterLook | null; color: string; might: Might;
  from: P3; to: P3; t: number;
  /** 届くまでの時間と、消えるまでの時間 */
  reach: number; life: number;
  /** 山なりの高さ */
  arc: number;
  by: Fighter | null; landed: boolean; n: number;
}
export interface Blast extends P3 { kind: 'fire' | 'water' | 'dust'; might: Might; t: number; life: number; color: string; seed: number; /** 地面を広がる輪の半径。0 ならなし */ ring: number; /** 地面の高さ */ floor: number }
export interface BattleHooks {
  sources(): Source[];
  sfx(name: SfxName, rate?: number, volume?: number): void;
  fx(kind: 'star' | 'smoke' | 'puff' | 'confetti' | 'water', x: number, y: number, z: number, n: number): void;
  shake(k: number): void;
  say(at: 'attack' | 'nice' | 'almost' | 'special' | 'go'): void;
  /** 必殺技の始まりと終わり。空の編隊などが、動きを変える */
  finale(on: boolean): void;
}
const FIRE_SFX: Record<Weapon, readonly [SfxName, number]> = { water: ['jetwater', 1], beam: ['beam', 1.1], ball: ['zap', 0.8], bolt: ['zap', 1.25] };

/**
 * 再戦の撃ち合い。だれが撃ち、いつ当たり、どこで爆発するかを決める。描画は、ここの shots・blasts・fighters を読むだけ。
 * ボスの体力は encounter が持つ。ここは「当たった」ことだけを伝えるので、見た目とゲージがずれない。
 */
export class Battle {
  readonly shots: Shot[] = [];
  readonly blasts: Blast[] = [];
  fighters: Fighter[] = [];
  /** 必殺技のため具合と、ボスに集まったエネルギー 0〜1 */
  charge = 0; core = 0;
  /** 必殺技の経過時間。始まっていなければ -1 */
  finale = -1;
  private readonly known = new Map<string, Fighter>();
  private readonly rng: Rng;
  private t = 0; private fireIn = 0.4; private counterIn = 4.5; private wind = -1; private dry = 0; private shotNo = 0; private salvoIn = 0; private salvoNo = 0;
  private said = { attack: false, nice: false, almost: false };

  constructor(private readonly e: Encounter, private readonly def: BossDef, private readonly hooks: BattleHooks, seed: number) { this.rng = new Rng(seed); }

  /** ボスの体のまんなか */
  get target(): P3 { const b = this.e.boss; return { x: b.x, y: b.y + this.def.battle.body.y, z: b.z }; }
  private get floor() { return this.def.medium === 'sea' ? -0.2 : this.e.boss.y; }

  // ───────── 攻撃 ─────────

  /** ボタンの攻撃。押した手ごたえがあるように、いちばん撃っていない1台が、すぐに強く撃つ */
  attack() {
    const f = this.pick();
    if (!f) return;
    this.fire(f, 1);
    if (!this.said.attack) { this.said.attack = true; this.hooks.say('attack'); }
  }
  private pick(): Fighter | null {
    let best: Fighter | null = null, bs = Infinity;
    for (const f of this.fighters) { const s = f.last + (f.near ? 0 : 2.2) + (f.daze > 0 ? 4 : 0); if (s < bs) { bs = s; best = f; } }
    return best;
  }
  private fire(f: Fighter, might: Might, weapon: Weapon = f.arm.weapon, lob = 0) {
    if (this.shots.length >= BATTLE.maxShots) return;
    f.last = this.t; f.kick = 1;
    if (f.body && might < 2) f.body.wobble = Math.max(f.body.wobble ?? 0, 0.35);
    const from = { x: f.x, y: f.y, z: f.z }, n = weapon === 'bolt' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const to = this.spot(from), d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      const reach = weapon === 'beam' ? 0.16 : weapon === 'water' ? 0.25 + d * 0.022 : weapon === 'ball' ? 0.28 + d * 0.034 + lob * 0.04 : 0.2 + d * 0.022;
      const stay = weapon === 'beam' ? (might === 2 ? 1 : 0.34) : weapon === 'water' ? (might === 2 ? 1 : 0.6) : 0;
      this.shots.push({ weapon, look: null, color: f.arm.color, might, from, to, t: -i * 0.09, reach, life: reach + stay, arc: weapon === 'ball' ? 1.2 + d * 0.1 + lob : weapon === 'water' ? 0.8 + d * 0.06 : 0, by: f, landed: false, n: this.shotNo++ });
    }
    const [name, rate] = FIRE_SFX[weapon];
    this.hooks.sfx(name, rate * this.rng.range(0.94, 1.06), might === 0 ? 0.32 : 0.62);
    if (f.call && this.rng.chance(might === 0 ? 0.5 : 0.8)) this.hooks.sfx(f.call, 1.1, 0.3);
  }
  /** 体の表面の、撃った側に近いところ */
  private spot(from: P3): P3 {
    const c = this.target, { r } = this.def.battle.body, a = Math.atan2(from.x - c.x, from.z - c.z) + this.rng.range(-0.6, 0.6);
    return { x: c.x + Math.sin(a) * r * 0.75, y: c.y + this.rng.range(-0.25, 0.55) * r, z: c.z + Math.cos(a) * r * 0.75 };
  }
  private land(s: Shot) {
    s.landed = true;
    if (s.weapon === 'orb') { this.struck(s); return; }
    const main = s.weapon !== 'bolt' || s.t === 0 || s.n % 3 === 2, wet = s.weapon === 'water';
    this.blast(s.to, wet ? 'water' : 'fire', s.might === 2 ? (s.weapon === 'ball' ? 1 : 0) : s.might, s.color, 0);
    if (!main) return;
    this.e.boss.hurt(s.might === 0 ? 0.55 : 0.95);
    this.hooks.sfx('boom', (wet ? 1.25 : 1) * this.rng.range(0.92, 1.12), s.might === 0 ? 0.34 : 0.62);
    if (this.e.metal) { this.hooks.sfx('clang', this.rng.range(0.95, 1.2), s.might === 0 ? 0.3 : 0.6); this.hooks.fx('star', s.to.x, s.to.y, s.to.z, 2); }
    this.hooks.shake(s.might === 0 ? 0.08 : 0.22);
    this.hooks.fx(wet ? 'water' : 'star', s.to.x, s.to.y, s.to.z, s.might === 0 ? 3 : 7);
    if (s.might < 2) { this.dry = 0; this.e.land(); this.cheerUp(); }
  }
  /** 実況は、大事なところで1回ずつ */
  private cheerUp() {
    const p = this.e.power;
    if (p > 0.45 && !this.said.nice) { this.said.nice = true; this.hooks.say('nice'); }
    else if (p > 0.72 && !this.said.almost) { this.said.almost = true; this.hooks.say('almost'); }
  }
  private blast(at: P3, kind: Blast['kind'], might: Might, color: string, ring: number, floor = this.floor) {
    if (this.blasts.length >= BATTLE.maxBlasts) this.blasts.splice(this.blasts.findIndex((b) => b.might < 2), 1);
    this.blasts.push({ x: at.x, y: at.y, z: at.z, kind, might, t: 0, life: might === 2 ? 3 : might === 1 ? 1.15 : 0.85, color, seed: this.rng.range(0, 99), ring, floor });
  }

  // ───────── 反撃 ─────────

  /** ボスの反撃。かまえて、ひと呼吸おいてから放つ。だれも傷つかず、車がぴょんとはねるだけ */
  counter() {
    if (this.wind >= 0 || this.finale >= 0 || this.e.surrendered) return;
    const b = this.e.boss;
    b.set(this.def.battle.counter.act); this.wind = BATTLE.counterWind;
    this.hooks.sfx(this.def.voice, 1, 0.7);
    if (this.def.beat) this.hooks.sfx(this.def.beat, 1, 0.8);
  }
  private release() {
    const { look, color, orbs } = this.def.battle.counter, c = this.target, b = this.e.boss;
    this.hooks.sfx('shockwave', 1, 0.75); this.hooks.shake(this.e.metal ? 0.8 : 0.45);
    if (this.e.metal) this.hooks.sfx('clang', 0.75, 0.8);
    this.blast({ x: b.x, y: this.floor + 0.3, z: b.z }, look === 'bubble' ? 'water' : 'dust', 1, color, 11);
    const near = this.fighters.filter((f) => f.body).sort((p, q) => Number(q.near) - Number(p.near) || Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z)), at = this.rng.range(0, Math.max(1, near.length));
    for (let i = 0; i < Math.min(orbs, near.length); i++) {
      const f = near[Math.floor(at + i) % near.length]!, to = { x: f.x, y: f.y - f.arm.up + 0.4, z: f.z }, d = Math.hypot(to.x - c.x, to.z - c.z);
      this.e.hit(to.x, to.z);
      const reach = look === 'twister' ? 0.5 + d * 0.11 : 0.5 + d * 0.06;
      this.shots.push({ weapon: 'orb', look, color, might: 1, from: { x: c.x, y: c.y + 0.6, z: c.z }, to, t: -i * 0.16, reach, life: reach, arc: look === 'twister' ? 0 : 1.6 + d * 0.16, by: f, landed: false, n: this.shotNo++ });
    }
    // 輪が通ったところの車は、ぴょん
    for (const f of this.fighters) if (f.body && Math.hypot(f.x - c.x, f.z - c.z) < 11) f.body.hop = Math.max(f.body.hop, 0.8);
  }
  private struck(s: Shot) {
    const f = s.by!;
    this.blast(s.to, s.look === 'bubble' ? 'water' : s.look === 'fire' ? 'fire' : 'dust', 0, s.color, 3, s.to.y - 0.4);
    this.hooks.sfx('boom', 1.3, 0.4);
    f.daze = 1.4;
    if (f.body) { f.body.hop = 1; f.body.wobble = 1; }
    this.hooks.fx('smoke', f.x, f.y, f.z, 2); this.hooks.fx('star', f.x, f.y + 0.6, f.z, 4);
  }

  // ───────── 必殺技 ─────────

  /** 必殺技を始める。1回の再戦で1回だけ */
  finish() {
    if (this.finale >= 0) return;
    this.finale = 0; this.wind = -1; this.salvoIn = 0;
    this.hooks.finale(true); this.hooks.sfx('charge', 1, 0.95);
  }
  private stepFinale(dt: number) {
    const was = this.finale, t = (this.finale += dt), F = this.def.battle.finale, cross = (at: number) => was < at && t >= at, bang = BATTLE.charge + BATTLE.salvo;
    this.charge = t < BATTLE.charge ? clamp01(t / BATTLE.charge) : Math.max(0, this.charge - dt * 0.8);
    if (cross(BATTLE.charge)) { this.hooks.say('go'); this.hooks.sfx('finisher', 1, 1); this.hooks.shake(0.35); }
    if (t > BATTLE.charge && t < bang - 0.2) {
      this.core = clamp01((t - BATTLE.charge) / (BATTLE.salvo - 0.2));
      this.salvoIn -= dt;
      while (this.salvoIn <= 0 && this.fighters.length) {
        this.salvoIn += Math.max(0.05, 0.62 / this.fighters.length);
        const f = this.fighters[this.salvoNo++ % this.fighters.length]!;
        this.fire(f, 2, F.weapon ?? f.arm.weapon, F.lob);
      }
    }
    if (cross(bang)) {
      const c = this.target, b = this.e.boss;
      this.core = 0;
      this.blast(c, 'fire', 2, F.color, 17);
      if (F.splash) this.blast({ x: c.x, y: this.floor, z: c.z }, 'water', 2, '#9fe6ff', 13);
      this.hooks.sfx('bigboom', 1, 1); this.hooks.sfx('boom', 0.7, 0.8); this.hooks.shake(1);
      this.hooks.fx('star', c.x, c.y + 2, c.z, 40); this.hooks.fx(F.splash ? 'water' : 'smoke', c.x, c.y, c.z, F.splash ? 60 : 8);
      for (const f of this.fighters) if (f.body) f.body.hop = Math.max(f.body.hop, 0.6);
      b.hurt(1.6); this.e.blown(); this.hooks.finale(false);
    }
  }

  // ───────── 更新 ─────────

  private refresh(dt: number) {
    const c = this.target;
    this.fighters = this.hooks.sources().map((s) => {
      const aim = Math.atan2(c.x - s.x, c.z - s.z);
      let f = this.known.get(s.id);
      if (!f) this.known.set(s.id, (f = { ...s, kick: 0, aim, daze: 0, last: -1 }));
      else Object.assign(f, s);
      f.aim = aim; f.kick = damp(f.kick, 0, 5, dt); f.daze = Math.max(0, f.daze - dt);
      return f;
    });
  }
  update(dt: number) {
    const e = this.e;
    this.t += dt;
    this.refresh(dt);
    if (e.fighting) {
      this.fireIn -= dt;
      if (this.fireIn < 0) { this.fireIn = this.rng.in(BATTLE.fireEvery); const f = this.pick(); if (f) this.fire(f, 0); }
      this.dry += dt;
      if (this.dry > BATTLE.flush) { this.dry = 0; e.land(); this.cheerUp(); }
      if (e.standing) { this.counterIn -= dt; if (this.counterIn < 0) { this.counterIn = this.rng.in(BATTLE.counterEvery); this.counter(); } }
    }
    if (this.wind >= 0) { this.wind -= dt; if (this.wind < 0) this.release(); }
    if (this.finale >= 0) this.stepFinale(dt);
    for (const s of this.shots) {
      s.t += dt;
      // 光線と放水は、撃っているあいだ車についてくる
      if (s.by && s.weapon !== 'orb' && (s.weapon === 'beam' || s.weapon === 'water') && s.t < s.life) { s.from.x = s.by.x; s.from.y = s.by.y; s.from.z = s.by.z; s.by.kick = Math.max(s.by.kick, 0.5); }
      if (!s.landed && s.t >= s.reach) this.land(s);
    }
    for (const b of this.blasts) b.t += dt;
    prune(this.shots, (s) => s.t >= s.life); prune(this.blasts, (b) => b.t >= b.life);
  }
}
function prune<T>(list: T[], gone: (o: T) => boolean) { for (let i = list.length - 1; i >= 0; i--) if (gone(list[i]!)) list.splice(i, 1); }

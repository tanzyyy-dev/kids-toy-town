import type { BossDef } from '../../maps/types';
import { BATTLE } from '../../config/battle';
import type { Battle } from './battle';
import { Boss } from './boss';

/** ボスの出番の台本。街への影響は、この呼び出しを通してだけ起きる。 */
export interface EncounterHooks {
  /** (x, z) から半径 r までを、いたずらする */
  smash(x: number, z: number, r: number): void;
  roar(): void;
  step(b: Boss): void;
  /** 再戦：n 回目のいたずら */
  wave(n: number): void;
  /** 再戦：必殺技が使えるようになった */
  ready(): void;
  surrender(): void;
  /** 再戦：必殺技が決まり、勝ちが決まった */
  won?(): void;
  /** 退場した */
  done(): void;
}
export type EncounterKind = 'invasion' | 'battle';

/** 再戦の段どり。finish は必殺技の最中で、ここから先は必ず勝つ */
type Beat = 'enter' | 'roar' | 'center' | 'fight' | 'ready' | 'finish' | 'dizzy' | 'surrender' | 'bow' | 'turn' | 'leave' | 'done';

export class Encounter {
  readonly boss: Boss;
  /** 再戦で、ボスの体力を減らした割合 0〜1。攻撃が当たったときにだけ進む */
  power = 0;
  t = 0;
  /** 再戦の撃ち合い */
  battle: Battle | null = null;
  private stage = 0;
  private beat: Beat = 'enter';
  private beatT = 0;
  private waves = 0;
  private attackLock = 0;
  /** 次に当たったときに減る分 */
  private pending = 0;
  private shock = 0;
  /** 登場の場所まで、順に通る点 */
  private readonly way: (readonly [number, number])[];

  /** 襲来で、足ぶみをする回数 */
  private rounds: number;

  constructor(readonly kind: EncounterKind, private readonly def: BossDef, private readonly hooks: EncounterHooks, /** ぴかぴかのメタルボス */ readonly metal = false) {
    this.rounds = metal ? 2 : 1;
    this.boss = new Boss(def);
    this.boss.onStep = () => hooks.step(this.boss);
    const [cx, cz] = def.center;
    this.way = [...(def.circle ?? []), def.roarAt ?? [cx + (def.enter[0] - cx) * 0.24, cz + (def.enter[1] - cz) * 0.24]];
    this.boss.walkTo(...this.way.shift()!);
  }

  /** ボタンの攻撃。連打しても一定の速さまでしか増えないので、連打はいらない */
  attack(): boolean {
    if (!this.fighting || this.attackLock > 0) return false;
    this.attackLock = 0.35;
    this.pending += this.def.battle.perAttack;
    this.battle?.attack();
    return true;
  }
  /** 必殺技。使えるようになったあと、1回だけ */
  special(): boolean {
    if (this.beat !== 'ready') return false;
    this.to('finish'); this.battle?.finish();
    return true;
  }
  /** 攻撃が当たった。たまっていた分だけ、体力が減る */
  land() {
    if (!this.fighting) return;
    const room = BATTLE.finishAt - this.power, d = Math.min(this.pending, this.ripe ? room : room * 0.3);
    this.power += Math.max(0, d); this.pending = Math.min(0.1, Math.max(0, this.pending - d));
  }
  /** 必殺技の大爆発 */
  blown() { if (this.beat !== 'finish') return; this.power = 1; this.boss.set('dizzy'); this.to('dizzy'); this.hooks.won?.(); }
  /** ボスの腕が届いた場所。描画だけが使う */
  readonly hits: { x: number; z: number; t: number }[] = [];
  hit(x: number, z: number) { this.hits.push({ x, z, t: this.t }); if (this.hits.length > 8) this.hits.shift(); }
  solved() { if (this.fighting) this.pending += this.def.battle.perSolved; }
  /** 撃ち合っている。ボスが歩いてくるあいだも含む */
  get fighting() { return this.kind === 'battle' && (this.beat === 'center' || this.beat === 'fight'); }
  /** 戦う場所に立っている */
  get standing() { return this.beat === 'fight'; }
  /** 必殺技が使える */
  get specialReady() { return this.beat === 'ready'; }
  get finishing() { return this.beat === 'finish'; }
  get surrendered() { return this.kind === 'battle' && ['dizzy', 'surrender', 'bow', 'turn', 'leave', 'done'].includes(this.beat); }
  /** いたずらが全部すみ、短すぎないだけの時間がたった */
  private get ripe() { const B = this.def.battle; return this.waves >= B.waves.length && this.t >= B.minTime; }
  /** デバッグ専用。必殺技が使えるところまで進める */
  debugReady() { if (!this.fighting) return; this.power = BATTLE.finishAt; this.waves = this.def.battle.waves.length; this.boss.set('idle'); this.to('ready'); this.hooks.ready(); }
  private to(b: Beat) { this.beat = b; this.beatT = 0; }

  update(dt: number) {
    const b = this.boss, [cx, cz] = this.def.center, [ex, ez] = this.def.exit;
    this.t += dt; this.beatT += dt; this.attackLock -= dt;
    b.update(dt);
    if (this.stage === 0 && this.beat === 'enter' && b.arrived && this.way.length) { b.walkTo(...this.way.shift()!); return; }
    if (this.kind === 'invasion') {
      if (b.onTray) this.hooks.smash(b.x, b.z, 6.5 + this.shock);
      switch (this.stage) {
        case 0: if (b.arrived) { b.set('roar'); this.hooks.roar(); this.stage = 1; } break;
        case 1: if (b.t > 1.5) { b.walkTo(cx, cz); this.stage = 2; } break;
        case 2: if (b.arrived) { b.set('stomp'); this.stage = 3; } break;
        // どすんどすんと踏むたびに、揺れが街のはしまで広がる
        case 3: this.shock += dt * (this.metal ? 4.5 : 8); if (b.t > 2.7) { if (--this.rounds > 0) { b.walkTo(...this.def.stand); this.stage = 2; break; } b.set('laugh'); this.stage = 4; this.shock = 40; } break;
        case 4: if (b.t > 1.2) { b.walkTo(ex, ez, 1.25); this.stage = 5; } break;
        case 5: if (b.arrived) { this.stage = 6; this.hooks.done(); } break;
      }
      return;
    }
    switch (this.beat) {
      case 'enter': if (b.arrived) { b.set('roar'); this.hooks.roar(); this.to('roar'); } break;
      case 'roar': if (b.t > 1.5) { b.walkTo(cx, cz); this.to('center'); } break;
      case 'center': case 'fight': {
        const B = this.def.battle, [ax, az] = this.def.stand;
        this.pending += dt / B.passive;
        if (b.arrived) { if (Math.hypot(b.x - ax, b.z - az) > 2) b.walkTo(ax, az); else { b.set('idle'); this.to('fight'); } }
        const next = B.waves[this.waves];
        if (b.act !== 'walk' && next !== undefined && this.t > next + 6) { this.waves++; this.battle?.counter(); this.hooks.wave(this.waves); }
        if ((b.act === 'stomp' || b.act === 'roar') && b.t > 1.7) b.set(this.power < 0.35 ? 'laugh' : 'idle');
        else if (b.act === 'laugh' && b.t > 1.3) b.set('idle');
        if (this.ripe && this.power >= BATTLE.finishAt - 0.005 && b.act !== 'walk') { b.set('idle'); this.to('ready'); this.hooks.ready(); }
        break;
      }
      case 'ready': if (this.beatT > BATTLE.finishWait) this.special(); break;
      // 必殺技の進みは battle が決める。万一とちゅうで止まっても、ここで必ず先へ進む
      case 'finish': if (this.beatT > BATTLE.charge + BATTLE.salvo + 2) this.blown(); break;
      case 'dizzy': if (b.t > 2.6) { b.set('surrender'); this.hooks.surrender(); this.to('surrender'); } break;
      case 'surrender': if (b.t > 3.2) { b.set('bow'); this.to('bow'); } break;
      case 'bow': if (b.t > 1.5) { b.walkTo(cx, cz, 1.1); this.to('turn'); } break;
      case 'turn': if (b.arrived) { b.walkTo(ex, ez, 1.5); this.to('leave'); } break;
      case 'leave': if (b.arrived) { this.to('done'); this.hooks.done(); } break;
    }
  }
}

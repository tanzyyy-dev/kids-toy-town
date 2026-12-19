import type { BossDef } from '../../maps/types';
import { Boss } from './boss';

/** ボスの出番の台本。街への影響は、この呼び出しを通してだけ起きる。 */
export interface EncounterHooks {
  /** (x, z) から半径 r までを、いたずらする */
  smash(x: number, z: number, r: number): void;
  roar(): void;
  step(b: Boss): void;
  /** 再戦：n 回目のいたずら */
  wave(n: number): void;
  surrender(): void;
  /** 退場した */
  done(): void;
}
export type EncounterKind = 'invasion' | 'battle';

export class Encounter {
  readonly boss: Boss;
  /** 再戦のとき、みんなの協力のたまり具合 0〜1 */
  power = 0;
  t = 0;
  private stage = 0;
  private waves = 0;
  private cheerLock = 0;
  private shock = 0;
  /** 登場の場所まで、順に通る点 */
  private readonly way: (readonly [number, number])[];

  constructor(readonly kind: EncounterKind, private readonly def: BossDef, private readonly hooks: EncounterHooks) {
    this.boss = new Boss(def);
    this.boss.onStep = () => hooks.step(this.boss);
    const [cx, cz] = def.center;
    this.way = [...(def.circle ?? []), def.roarAt ?? [cx + (def.enter[0] - cx) * 0.24, cz + (def.enter[1] - cz) * 0.24]];
    this.boss.walkTo(...this.way.shift()!);
  }

  /** 応援。連打しても一定の速さまでしか増えないので、連打はいらない */
  cheer(): boolean {
    this.boss.tickle = 1;
    if (this.kind !== 'battle' || this.cheerLock > 0 || this.stage > 2) return false;
    this.cheerLock = 0.35;
    this.power = Math.min(1, this.power + this.def.battle.perCheer);
    return true;
  }
  /** ボスの腕が届いた場所。描画だけが使う */
  readonly hits: { x: number; z: number; t: number }[] = [];
  hit(x: number, z: number) { this.hits.push({ x, z, t: this.t }); if (this.hits.length > 8) this.hits.shift(); }
  solved() { if (this.kind === 'battle' && this.stage <= 2) this.power = Math.min(1, this.power + this.def.battle.perSolved); }
  get surrendered() { return this.kind === 'battle' && this.stage > 2; }

  update(dt: number) {
    const b = this.boss, [cx, cz] = this.def.center, [ex, ez] = this.def.exit;
    this.t += dt; this.cheerLock -= dt;
    b.update(dt);
    if (this.stage === 0 && b.arrived && this.way.length) { b.walkTo(...this.way.shift()!); return; }
    if (this.kind === 'invasion') {
      if (b.onTray) this.hooks.smash(b.x, b.z, 6.5 + this.shock);
      switch (this.stage) {
        case 0: if (b.arrived) { b.set('roar'); this.hooks.roar(); this.stage = 1; } break;
        case 1: if (b.t > 1.5) { b.walkTo(cx, cz); this.stage = 2; } break;
        case 2: if (b.arrived) { b.set('stomp'); this.stage = 3; } break;
        // どすんどすんと踏むたびに、揺れが街のはしまで広がる
        case 3: this.shock += dt * 8; if (b.t > 2.7) { b.set('laugh'); this.stage = 4; this.shock = 40; } break;
        case 4: if (b.t > 1.2) { b.walkTo(ex, ez, 1.25); this.stage = 5; } break;
        case 5: if (b.arrived) { this.stage = 6; this.hooks.done(); } break;
      }
      return;
    }
    switch (this.stage) {
      case 0: if (b.arrived) { b.set('roar'); this.hooks.roar(); this.stage = 1; } break;
      case 1: if (b.t > 1.5) { b.walkTo(cx, cz); this.stage = 2; } break;
      case 2: {
        const B = this.def.battle, [ax, az] = this.def.stand;
        if (b.arrived && Math.hypot(b.x - ax, b.z - az) > 2) { b.walkTo(ax, az); break; }
        this.power = Math.min(1, this.power + dt / B.passive);
        if (b.arrived) b.set('idle');
        const next = B.waves[this.waves];
        if (b.act !== 'walk' && next !== undefined && this.t > next + 6) { this.waves++; b.set(this.waves % 2 ? 'stomp' : 'roar'); this.hooks.roar(); this.hooks.wave(this.waves); }
        if ((b.act === 'stomp' || b.act === 'roar' || b.act === 'laugh') && b.t > 1.8) b.set('idle');
        else if (b.act === 'idle' && b.tickle > 0.8 && b.t > 0.6) b.set('laugh');
        if (this.waves < B.waves.length || this.t < B.minTime) this.power = Math.min(this.power, 0.94);
        if (this.power >= 1) { b.set('dizzy'); this.stage = 3; }
        break;
      }
      case 3: if (b.t > 1.8) { b.set('surrender'); this.hooks.surrender(); this.stage = 4; } break;
      case 4: if (b.t > 3.2) { b.set('bow'); this.stage = 5; } break;
      case 5: if (b.t > 1.5) { b.walkTo(cx, cz, 1.1); this.stage = 6; } break;
      case 6: if (b.arrived) { b.walkTo(ex, ez, 1.2); this.stage = 7; } break;
      case 7: if (b.arrived) { this.stage = 8; this.hooks.done(); } break;
    }
  }
}

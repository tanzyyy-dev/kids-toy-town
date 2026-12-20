import type { Pt } from '../population/walkways';

/**
 * いたずらこだこ。海からひょこっと顔を出し、腕をのばして1つだけいたずらをして、笑ってもぐる。
 * 触るとびっくりして、何もせずに帰る。警備の船が来ても、かならず先にもぐっている。
 */
export class Squirt {
  stage: 'rise' | 'look' | 'slap' | 'laugh' | 'dive' | 'gone' = 'rise';
  t = 0; hop = 0;
  readonly heading: number;
  private done = false;
  constructor(readonly at: Pt, readonly target: Pt, private readonly act: () => boolean, private readonly emit: (k: 'rise' | 'laugh' | 'startled' | 'dive') => void) {
    this.heading = Math.atan2(target.x - at.x, target.z - at.z);
    emit('rise');
  }
  private to(s: Squirt['stage']) { this.stage = s; this.t = 0; }
  /** 水から出ている割合 0〜1 */
  get up() { return this.stage === 'rise' ? Math.min(1, this.t / 0.8) : this.stage === 'dive' ? Math.max(0, 1 - this.t / 0.7) : this.stage === 'gone' ? 0 : 1; }
  /** 腕ののび 0〜1 */
  get reach() { return this.stage === 'slap' ? Math.sin(Math.min(1, this.t / 0.9) * Math.PI) : 0; }
  /** いたずらの前に見つけたのなら true */
  startle(): boolean { if (this.stage === 'dive' || this.stage === 'gone') return false; this.hop = 1; this.emit('startled'); this.to('dive'); this.emit('dive'); return !this.done; }

  update(dt: number) {
    this.t += dt; this.hop = Math.max(0, this.hop - dt * 1.5);
    switch (this.stage) {
      case 'rise': if (this.t > 0.8) this.to('look'); break;
      case 'look': if (this.t > 1) this.to('slap'); break;
      case 'slap':
        if (!this.done && this.t > 0.45) { this.done = true; if (!this.act()) { this.to('dive'); this.emit('dive'); } }
        if (this.t > 0.9) { this.to('laugh'); this.emit('laugh'); }
        break;
      case 'laugh': if (this.t > 1.3) { this.to('dive'); this.emit('dive'); } break;
      case 'dive': if (this.t > 0.7) this.to('gone'); break;
    }
  }
}

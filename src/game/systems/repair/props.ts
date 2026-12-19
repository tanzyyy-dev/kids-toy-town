import { PROPS, type PropDef } from '../../config/layout';

export type PropState = 'standing' | 'falling' | 'fallen' | 'repairing';
export interface Prop extends PropDef {
  state: PropState;
  t: number;
  /** 起こしている途中の進み具合 0〜1 */
  raise: number;
  /** 燃えている強さ 0〜1。倒れることとは別の状態 */
  flame: number;
  burning: boolean;
  /** 揺れ（触ったときの反応） */
  wiggle: number;
}
const BIG = new Set<string>(['house', 'shop', 'clock', 'warehouse', 'crane', 'lighthouse', 'container', 'terminal', 'hangar', 'tower', 'hut', 'lookout']);
/** 信号や街灯など、すぐ直る小さな設備 */
export const isSmall = (p: PropDef) => p.kind === 'signal' || p.kind === 'lamp' || p.kind === 'sign' || p.kind === 'runlight' || p.kind === 'windsock' || p.kind === 'gate';
export const isBig = (p: PropDef) => BIG.has(p.kind);

/** 倒れる建物・設備の状態。standing → falling → fallen → repairing → standing */
export class PropSystem {
  readonly props = new Map<string, Prop>(PROPS.map((p) => [p.id, { ...p, state: 'standing', t: 0, raise: 0, flame: 0, burning: false, wiggle: 0 }]));
  onLanded: (p: Prop) => void = () => {};

  get(id: string) { return this.props.get(id); }
  get broken() { return [...this.props.values()].filter((p) => p.state !== 'standing'); }

  topple(id: string): boolean {
    const p = this.props.get(id);
    if (!p || p.state !== 'standing') return false;
    p.state = 'falling'; p.t = 0; p.raise = 0;
    return true;
  }
  ignite(id: string): boolean {
    const p = this.props.get(id);
    if (!p || p.burning || p.state !== 'standing') return false;
    p.burning = true;
    return true;
  }
  /** 保存データからの復元。倒れる動きは省く */
  restore(id: string, kind: 'fallen' | 'burning') {
    const p = this.props.get(id);
    if (!p) return;
    if (kind === 'fallen') { p.state = 'fallen'; p.t = 9; } else { p.burning = true; p.flame = 1; }
  }
  /** 作業の進み具合を見た目に伝える */
  work(id: string, progress: number) {
    const p = this.props.get(id);
    if (!p) return;
    if (p.burning) { p.flame = 1 - progress * 0.85; return; }
    if (p.state === 'falling' || p.state === 'standing') return;
    p.state = 'repairing'; p.raise = progress;
  }
  fix(id: string) {
    const p = this.props.get(id);
    if (!p) return;
    p.burning = false; p.state = 'standing'; p.t = 0; p.raise = 0; p.wiggle = 1;
  }

  update(dt: number) {
    for (const p of this.props.values()) {
      p.t += dt;
      p.wiggle = Math.max(0, p.wiggle - dt * 1.5);
      if (p.burning) { if (p.flame < 1 && p.t >= 0) p.flame = Math.min(1, p.flame + dt * 0.7); } else p.flame = Math.max(0, p.flame - dt * 2);
      if (p.state === 'falling' && p.t > 1.1) { p.state = 'fallen'; p.t = 0; this.onLanded(p); }
    }
  }
}

import { BALANCE } from '../../config/balance';
import { PROPS, type PropDef } from '../../config/layout';

export type PropState = 'standing' | 'falling' | 'fallen' | 'waiting' | 'repairing';
export interface Prop extends PropDef {
  state: PropState;
  t: number;
  /** 揺れ（触ったときの反応） */
  wiggle: number;
}

/**
 * 倒れる建物・設備の状態遷移。
 * standing → falling → fallen → waiting（修復車を待つ）→ repairing → standing
 */
export class PropSystem {
  readonly props = new Map<string, Prop>(PROPS.map((p) => [p.id, { ...p, state: 'standing', t: 0, wiggle: 0 }]));
  onLanded: (p: Prop) => void = () => {};
  onNeglected: (p: Prop) => void = () => {};
  onRepaired: (p: Prop) => void = () => {};
  workDuration: number = BALANCE.repair.workDuration;

  get(id: string) { return this.props.get(id); }
  get broken() { return [...this.props.values()].filter((p) => p.state !== 'standing'); }

  topple(id: string): boolean {
    const p = this.props.get(id);
    if (!p || p.state !== 'standing' || this.broken.length >= BALANCE.events.toppledMax) return false;
    p.state = 'falling'; p.t = 0;
    return true;
  }

  /** 修復を頼む。倒れているものだけ受け付ける。 */
  requestRepair(id: string): boolean {
    const p = this.props.get(id);
    if (!p || p.state !== 'fallen') return false;
    p.state = 'waiting'; p.t = 0;
    return true;
  }

  beginRepair(id: string): boolean {
    const p = this.props.get(id);
    if (!p || p.state !== 'waiting') return false;
    p.state = 'repairing'; p.t = 0;
    return true;
  }

  update(dt: number) {
    for (const p of this.props.values()) {
      p.t += dt;
      p.wiggle = Math.max(0, p.wiggle - dt * 1.5);
      if (p.state === 'falling' && p.t > 1.1) { p.state = 'fallen'; p.t = 0; this.onLanded(p); }
      else if (p.state === 'fallen' && p.t > BALANCE.repair.autoAfter) this.onNeglected(p);
      else if (p.state === 'repairing' && p.t > this.workDuration) { p.state = 'standing'; p.t = 0; this.onRepaired(p); }
    }
  }

  nearest(x: number, z: number, range: number): Prop | null {
    let best: Prop | null = null, bd = range;
    for (const p of this.props.values()) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (p.state === 'standing' && d < bd) { bd = d; best = p; }
    }
    return best;
  }
}

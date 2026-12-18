import { BALANCE } from '../../config/balance';
import { nodeDef, NODES, type NodeId } from '../../config/layout';

export type Lamp = 'green' | 'yellow' | 'red';
type Axis = 'ns' | 'ew';

/** 1つの交差点の信号。南北と東西が、必ず全赤をはさんで交互に青になる。 */
export class SignalController {
  axis: Axis = 'ns';
  phase: 'green' | 'yellow' | 'allRed' = 'green';
  t: number;
  working = true;
  constructor(readonly node: NodeId, offset = 0) { this.t = offset; }

  update(dt: number) {
    this.t += dt;
    const limit = BALANCE.signals[this.phase];
    if (this.t < limit) return;
    this.t -= limit;
    if (this.phase === 'green') this.phase = 'yellow';
    else if (this.phase === 'yellow') this.phase = 'allRed';
    else { this.phase = 'green'; this.axis = this.axis === 'ns' ? 'ew' : 'ns'; }
  }

  /** タップ：青ならすぐ黄色へ、それ以外は次の青へ早送り */
  press() { this.t = BALANCE.signals[this.phase]; }

  lampFor(from: NodeId): Lamp {
    const a = nodeDef(from), b = nodeDef(this.node);
    const axis: Axis = Math.abs(a.x - b.x) > Math.abs(a.z - b.z) ? 'ew' : 'ns';
    if (axis !== this.axis || this.phase === 'allRed') return 'red';
    return this.phase;
  }
}

export const createSignals = () =>
  new Map((Object.keys(NODES) as NodeId[]).filter((n) => nodeDef(n).signal)
    .map((n, i) => [n, new SignalController(n, i * 2.7)] as const));

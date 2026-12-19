import { clamp01, damp, lerp, smooth } from '../../../utils/math';
import type { RopewayDef } from '../../maps/types';

export interface Gondola { x: number; y: number; z: number; /** ゆれ */ sway: number; hop: number }

/** ロープウェイ。片方が上るとき、もう片方は下る。こわれると、その場でそっと止まる */
export class RopewaySystem {
  /** 1台目の位置。0: ふもと 〜 1: 山の上。2台目は、その反対 */
  k = 0;
  readonly gondolas: Gondola[] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, sway: 0, hop: 0 }));
  /** 動いてよいか。設備がこわれていると false */
  open = true;
  /** 次の駅で、動くのをやめる */
  hold = false;
  /** パレードのあいだの、かざりつきの運行 */
  festive = false;
  private t = 0;
  private way: 1 | -1 = 1;
  private wait: number;
  private rate = 1;
  onDepart: () => void = () => {};
  constructor(readonly def: RopewayDef) { this.wait = def.dwell; this.place(0); }

  get moving() { return this.wait <= 0 && this.rate > 0.05; }
  get parked() { return this.wait > 0; }
  reset() { this.k = this.t = 0; this.way = 1; this.wait = this.def.dwell; this.rate = 1; this.hold = this.festive = false; }

  update(dt: number) {
    const D = this.def;
    this.rate = damp(this.rate, this.open ? (this.festive ? 1.25 : this.hold ? 1.8 : 1) : 0, this.open ? 1.6 : 2.6, dt);
    if (this.wait > 0) {
      if (!this.hold && this.open) this.wait -= dt;
      if (this.hold || !this.open) this.wait = Math.max(this.wait, 0.8);
      if (this.wait <= 0) this.onDepart();
    } else {
      this.t = clamp01(this.t + (dt * this.rate) / D.ride);
      const u = smooth(this.t);
      this.k = this.way > 0 ? u : 1 - u;
      if (this.t >= 1) { this.t = 0; this.way = this.way > 0 ? -1 : 1; this.wait = D.dwell; }
    }
    this.place(dt);
  }
  private clock = 0;
  private place(dt: number) {
    const { low: a, high: b, gap } = this.def, len = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = -(b[2] - a[2]) / len, nz = (b[0] - a[0]) / len;
    this.clock += dt;
    this.gondolas.forEach((g, i) => {
      const k = i ? 1 - this.k : this.k, side = (i ? -1 : 1) * gap / 2;
      // ロープは、まんなかが少したるむ
      g.x = lerp(a[0], b[0], k) + nx * side; g.z = lerp(a[2], b[2], k) + nz * side; g.y = lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * 0.45;
      g.hop = Math.max(0, g.hop - dt * 0.8);
      g.sway = Math.sin(this.clock * 1.5 + i * 2) * (this.wait > 0 ? 0.015 : 0.05) + Math.sin(g.hop * 14) * g.hop * 0.3;
    });
  }
}

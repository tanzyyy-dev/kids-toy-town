import { SHIP_SPECS, type ShipKind, type ShipRole } from '../../config/vehicles';
import { clamp01, damp, dampAngle, wrapAngle } from '../../../utils/math';
import { Path, type P2 } from '../traffic/path';

/** dock: 泊まっている / sail: 航海中 / hold: 現場の前で止まっている */
export type ShipState = 'dock' | 'sail' | 'hold';

/** 1そうの船。位置は航路の上だけを進み、向きは水をすべるように、ゆっくり追いつく。 */
export class Ship {
  x = 0; z = 0; heading = 0; speed = 0;
  state: ShipState = 'dock';
  cruise: number;
  /** 帰る桟橋。回り続ける船にはない */
  berth: string | null = null;
  path: Path | null = null;
  s = 0;
  /** ほかの船やボスをよける、横へのずれ */
  ox = 0; oz = 0;
  /** 泊まっている時間と、出るまでの秒数 */
  t = 0; wait = 0;
  stuck = 0; ghost = 0;
  hop = 0; boost = 0;
  /** 海に現れる演出 0〜1 */
  appear = 1;
  priority = false; frozen = false; hidden = false; scripted = false;
  workAt: { x: number; z: number } | null = null;
  /** 向かっている仕事場 */
  goal: { x: number; z: number } | null = null;
  onArrive: (() => void) | null = null;

  constructor(readonly id: number, readonly kind: ShipKind, readonly role: ShipRole, readonly color: string) {
    this.cruise = SHIP_SPECS[kind].speed;
  }
  get spec() { return SHIP_SPECS[this.kind]; }
  /** 近づきすぎを見る、おおよその半径 */
  get radius() { return this.spec.width * 0.5 + this.spec.length * 0.2; }

  follow(path: Path, onArrive: (() => void) | null) {
    this.path = path; this.s = 0; this.state = 'sail'; this.onArrive = onArrive; this.stuck = 0; this.workAt = null;
  }

  /** limit: まわりの船を見て決めた、出してよい速さ */
  advance(dt: number, limit: number) {
    const p = this.path;
    if (!p) { this.speed = damp(this.speed, 0, 3, dt); return; }
    const at = p.sample(Math.min(p.length, this.s + 0.25)), left = p.length - this.s;
    // 大きく向きを変えるときは、その場でゆっくり回る
    const turn = Math.abs(wrapAngle(at.heading - this.heading));
    const want = Math.min(limit, this.cruise * (this.boost > 0 ? 1.4 : 1)) * (1 - clamp01((turn - 0.5) / 1.3) * 0.82);
    this.speed = damp(this.speed, Math.min(want, 0.35 + left * 1.1), want < this.speed ? 3.2 : 1.1, dt);
    this.s += this.speed * dt;
    this.heading = dampAngle(this.heading, at.heading, 0.8 + this.speed * 0.55, dt);
    const q = p.sample(Math.min(p.length, this.s));
    this.x = q.x + this.ox; this.z = q.z + this.oz;
    if (this.s >= p.length - 0.05) { this.path = null; const f = this.onArrive; this.onArrive = null; f?.(); }
  }
  moveTo(p: P2, heading: number) { this.x = p.x; this.z = p.z; this.heading = heading; this.ox = this.oz = 0; }
}

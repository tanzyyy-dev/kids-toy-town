import type { BossDef } from '../../maps/types';
import { clamp, damp, dampAngle, smooth, wrapAngle } from '../../../utils/math';
import { landY } from '../traffic/traffic';

export type BossAct = 'idle' | 'walk' | 'roar' | 'stomp' | 'laugh' | 'dizzy' | 'surrender' | 'bow';
/** こちらを向くときの向き。横画面と縦画面のカメラの中間 */
const CAMERA_HEADING = 0.85;
/** 海のボスがもぐる深さ */
const DEEP = -8;
/** 空のボスが飛ぶ高さと、そのときの速さの倍率 */
const SKY = 11.5, GLIDE = 4.8;

/** 怪獣の体。どこへ行って何をするかは、encounter が決める。 */
export class Boss {
  x: number; y: number; z: number;
  heading: number; speed = 0; gait = 0;
  act: BossAct = 'walk';
  t = 0; age = 0;
  /** つつかれた・応援されたときの、くすぐったい反応 */
  tickle = 0;
  /** 攻撃を受けて、のけぞっている強さ 0〜1.6 */
  flinch = 0;
  goal: { x: number; z: number } | null = null;
  pace = 1;
  onStep: () => void = () => {};
  private step = 0;

  constructor(readonly def: BossDef) {
    [this.x, this.z] = def.enter;
    this.heading = Math.atan2(def.center[0] - this.x, def.center[1] - this.z);
    this.y = this.height();
  }
  /** 陸のボスは台の高さに合わせる。海のボスは、登場と退場のとき水にもぐる */
  private height() {
    if (this.def.medium === 'land') return landY(this.x, this.z);
    if (this.def.medium === 'air') return SKY * smooth((Math.hypot(this.def.center[0] - this.x, this.def.center[1] - this.z) - 1.5) / 11);
    const near = (p: readonly [number, number]) => Math.hypot(p[0] - this.x, p[1] - this.z), d = Math.min(near(this.def.enter), near(this.def.exit));
    return DEEP * (1 - smooth(d / 3.5));
  }
  walkTo(x: number, z: number, pace = 1) { this.goal = { x, z }; this.pace = pace; this.set('walk'); }
  set(a: BossAct) { this.act = a; this.t = 0; if (a !== 'walk') this.goal = null; }
  hurt(k: number) { this.flinch = Math.max(this.flinch, k); }
  get arrived() { return this.act === 'walk' && !this.goal; }
  get onTray() { return this.def.medium === 'sea' ? this.y > DEEP * 0.6 : Math.abs(this.x) < 22 && Math.abs(this.z) < 22; }
  /** 地面に立っているか（車がよけて通る） */
  get grounded() { return this.def.medium === 'land' || (this.def.medium === 'air' && this.y < 1); }

  update(dt: number) {
    this.t += dt; this.age += dt;
    this.tickle = Math.max(0, this.tickle - dt * 0.9);
    this.flinch = Math.max(0, this.flinch - dt * 2.1);
    let want = 0;
    if (this.act === 'walk' && this.goal) {
      const dx = this.goal.x - this.x, dz = this.goal.z - this.z, d = Math.hypot(dx, dz);
      const diff = wrapAngle(Math.atan2(dx, dz) - this.heading);
      this.heading += clamp(diff, -3 * dt, 3 * dt);
      want = this.def.speed * this.pace * (this.def.medium === 'air' ? 1 + clamp(this.y / SKY, 0, 1) * (GLIDE - 1) : 1) * clamp(1.2 - Math.abs(diff), 0.1, 1);
      if (d < Math.max(0.5, this.speed * dt * 1.5)) { this.goal = null; want = 0; }
    } else if (this.act !== 'walk') this.heading = dampAngle(this.heading, CAMERA_HEADING, 4, dt);
    this.speed = damp(this.speed, want, 7, dt);
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z += Math.cos(this.heading) * this.speed * dt;
    this.y = this.height();
    this.gait += this.speed * dt * 0.9;
    const n = this.act === 'stomp' ? Math.floor(this.t * 2.2) : Math.floor(this.gait / Math.PI);
    if (n !== this.step) { this.step = n; if (n > 0) this.onStep(); }
  }
}

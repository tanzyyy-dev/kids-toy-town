import { damp, dampAngle } from '../../../utils/math';

export const HELI_PAD = { x: -6.5, y: 3.8, z: -6.3 };
type Mode = 'home' | 'rise' | 'fly' | 'hover' | 'back' | 'land';

/** 消防ヘリ。動物が来たときはおもちゃを届け、そうでなければ街を一周する。 */
export class Helicopter {
  x = HELI_PAD.x; y = HELI_PAD.y; z = HELI_PAD.z;
  heading = 0.6; tilt = 0; rotor = 0; spin = 0;
  mode: Mode = 'home';
  t = 0;
  carrying = false;
  private vx = 0; private vz = 0;
  private tour = false;
  getTarget: () => { x: number; z: number; ready: boolean } | null = () => null;
  onDrop: (x: number, z: number) => void = () => {};

  launch(tour: boolean): boolean {
    if (this.mode !== 'home') return false;
    this.mode = 'rise'; this.t = 0; this.tour = tour; this.carrying = !tour;
    return true;
  }

  update(dt: number) {
    this.t += dt;
    this.spin = damp(this.spin, this.mode === 'home' ? 0 : 1, 1.8, dt);
    this.rotor += this.spin * 17 * dt;
    if (this.mode === 'home') { this.tilt = damp(this.tilt, 0, 4, dt); return; }
    const cruiseY = 8.6;
    let tx = this.x, tz = this.z, ty = cruiseY;
    if (this.mode === 'rise') {
      if (this.t < 1.1) ty = this.y;
      if (this.y > cruiseY - 1) { this.mode = 'fly'; this.t = 0; }
    } else if (this.mode === 'fly') {
      if (this.tour) {
        const a = this.t * 0.55 + 3.6;
        tx = Math.cos(a) * 13; tz = Math.sin(a) * 10;
        if (this.t > 12.5) { this.mode = 'back'; this.t = 0; }
      } else {
        const goal = this.getTarget();
        if (!goal || this.t > 30) { this.mode = 'back'; this.t = 0; this.carrying = false; }
        else {
          tx = goal.x; tz = goal.z;
          if (goal.ready && Math.hypot(goal.x - this.x, goal.z - this.z) < 1.2) { this.mode = 'hover'; this.t = 0; }
        }
      }
    } else if (this.mode === 'hover') {
      const goal = this.getTarget();
      if (goal) { tx = goal.x; tz = goal.z; }
      if (this.t > 0.9 && this.carrying) { this.carrying = false; this.onDrop(this.x, this.z); }
      if (this.t > 3) { this.mode = 'back'; this.t = 0; }
    } else if (this.mode === 'back') {
      tx = HELI_PAD.x; tz = HELI_PAD.z;
      if (Math.hypot(tx - this.x, tz - this.z) < 0.25) { this.mode = 'land'; this.t = 0; }
    } else {
      tx = HELI_PAD.x; tz = HELI_PAD.z; ty = HELI_PAD.y;
      if (this.y < HELI_PAD.y + 0.04) { this.mode = 'home'; this.x = tx; this.y = ty; this.z = tz; this.vx = this.vz = 0; return; }
    }
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    const sp = Math.min(6, d * 1.6);
    this.vx = damp(this.vx, d > 0.01 ? (dx / d) * sp : 0, 2.6, dt);
    this.vz = damp(this.vz, d > 0.01 ? (dz / d) * sp : 0, 2.6, dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.y += Math.sign(ty - this.y) * Math.min(Math.abs(ty - this.y) * 1.6 + 0.1, 2.6) * dt;
    const v = Math.hypot(this.vx, this.vz);
    if (v > 0.6) this.heading = dampAngle(this.heading, Math.atan2(this.vx, this.vz), 3, dt);
    this.tilt = damp(this.tilt, v * 0.055, 4, dt);
  }
}

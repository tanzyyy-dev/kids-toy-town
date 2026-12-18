import { BALANCE } from '../../config/balance';
import { MAP } from '../../maps';
import { damp, dampAngle } from '../../../utils/math';

type Mode = 'home' | 'rise' | 'go' | 'work' | 'back' | 'land' | 'tour';
export type HeliColor = 'red' | 'white' | 'blue';

/** 施設のヘリ。道路を使わず、現場の上まで飛んで作業する。 */
export class Helicopter {
  x: number; y: number; z: number;
  heading = 0.6; tilt = 0; rotor = 0; spin = 0;
  mode: Mode = 'home';
  t = 0;
  target: { x: number; z: number } | null = null;
  onArrive: (() => void) | null = null;
  private vx = 0; private vz = 0;
  /** パレードのときに、外から位置を決める */
  scripted = false;
  readonly cruiseY: number;

  constructor(readonly pad: readonly [number, number, number], readonly color: HeliColor, index: number) {
    [this.x, this.y, this.z] = pad;
    // 3機が重ならないように、飛ぶ高さを変える
    this.cruiseY = 8.2 + index * 1.5;
  }
  fly(target: { x: number; z: number }, onArrive: () => void) {
    this.target = target; this.onArrive = onArrive;
    this.set(this.mode === 'home' || this.mode === 'land' ? 'rise' : 'go');
  }
  tour() { if (this.mode !== 'home') return false; this.target = null; this.set('rise'); return true; }
  goHome() { this.target = null; this.onArrive = null; if (this.mode !== 'home') this.set('back'); }
  reset() { [this.x, this.y, this.z] = this.pad; this.vx = this.vz = 0; this.target = null; this.onArrive = null; this.scripted = false; this.mode = 'home'; }
  private set(m: Mode) { this.mode = m; this.t = 0; }

  update(dt: number) {
    this.t += dt;
    this.spin = damp(this.spin, this.mode === 'home' && !this.scripted ? 0 : 1, 2.4, dt);
    this.rotor += this.spin * 17 * dt;
    if (this.scripted) return;
    if (this.mode === 'home') { this.tilt = damp(this.tilt, 0, 4, dt); return; }
    const [px, py, pz] = this.pad;
    let tx = this.x, tz = this.z, ty = this.cruiseY;
    if (this.mode === 'rise') { if (this.t < 0.5) ty = this.y; if (this.y > this.cruiseY - 1.6) this.set(this.target ? 'go' : 'tour'); }
    else if (this.mode === 'go' || this.mode === 'work') {
      if (this.target) { tx = this.target.x; tz = this.target.z; }
      if (this.mode === 'go' && Math.hypot(tx - this.x, tz - this.z) < 0.9) { this.set('work'); const f = this.onArrive; this.onArrive = null; f?.(); }
      if (this.mode === 'work') ty = this.cruiseY - 2;
    } else if (this.mode === 'tour') {
      const a = this.t * 0.5 + 3.6 + this.cruiseY;
      const [cx, cz, rx, rz] = MAP.tour; tx = cx + Math.cos(a) * rx; tz = cz + Math.sin(a) * rz;
      if (this.t > 12.5) this.set('back');
    } else if (this.mode === 'back') { tx = px; tz = pz; if (Math.hypot(tx - this.x, tz - this.z) < 0.3) this.set('land'); }
    else {
      tx = px; tz = pz; ty = py;
      if (this.y < py + 0.04) { this.reset(); return; }
    }
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), sp = Math.min(BALANCE.facilities.heliSpeed, d * 2);
    this.vx = damp(this.vx, d > 0.01 ? (dx / d) * sp : 0, 3.2, dt);
    this.vz = damp(this.vz, d > 0.01 ? (dz / d) * sp : 0, 3.2, dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.y += Math.sign(ty - this.y) * Math.min(Math.abs(ty - this.y) * 1.8 + 0.1, 4.6) * dt;
    const v = Math.hypot(this.vx, this.vz);
    if (v > 0.6) this.heading = dampAngle(this.heading, Math.atan2(this.vx, this.vz), 3.4, dt);
    this.tilt = damp(this.tilt, v * 0.045, 4, dt);
  }
}

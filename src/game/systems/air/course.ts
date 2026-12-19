import { lerp, wrapAngle } from '../../../utils/math';

export interface P3 { x: number; y: number; z: number }
export interface Pose3 extends P3 { heading: number; /** 機首の上がり。正なら上向き */ pitch: number }

/** 高さのある道。長さで位置と向きを引ける。飛行機は、この上だけを進む */
export class Course {
  readonly length: number;
  private readonly cum: number[] = [0];
  constructor(private readonly pts: readonly Pose3[]) {
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1]!, b = pts[i]!; this.cum.push(this.cum[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)); }
    this.length = this.cum[this.cum.length - 1]!;
  }
  /** 角を3回切り落として、なめらかにする */
  static through(points: readonly P3[], closed = false): Course {
    let out = [...points];
    for (let n = 0; n < 3; n++) {
      const next: P3[] = closed ? [] : [out[0]!], last = closed ? out.length : out.length - 1;
      for (let i = 0; i < last; i++) {
        const a = out[i]!, b = out[(i + 1) % out.length]!;
        for (const k of [0.25, 0.75]) next.push({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
      }
      if (!closed) next.push(out[out.length - 1]!);
      out = next;
    }
    if (closed) out.push(out[0]!);
    return new Course(Course.pose(out.filter((p, i) => !i || Math.hypot(p.x - out[i - 1]!.x, p.y - out[i - 1]!.y, p.z - out[i - 1]!.z) > 1e-3)));
  }
  /** 進む向きから、機首の向きを決める */
  private static pose(pts: readonly P3[]): Pose3[] {
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, flat = Math.hypot(b.x - a.x, b.z - a.z);
      return { ...p, heading: Math.atan2(b.x - a.x, b.z - a.z), pitch: Math.atan2(b.y - a.y, flat || 1e-6) };
    });
  }
  /** まっすぐな道の途中に、上へひとまわりする宙返りを入れる。loops は、入れる x の位置 */
  withLoop(x: number, r: number): Course {
    const i = this.pts.findIndex((p, n) => n > this.pts.length / 2 && p.x <= x);
    if (i < 1) return this;
    const at = this.pts[i]!, fx = Math.sin(at.heading), fz = Math.cos(at.heading), ring: Pose3[] = [];
    for (let n = 0; n <= 32; n++) { const a = (n / 32) * Math.PI * 2, f = Math.sin(a) * r; ring.push({ x: at.x + fx * f, y: at.y + (1 - Math.cos(a)) * r, z: at.z + fz * f, heading: at.heading, pitch: a }); }
    return new Course([...this.pts.slice(0, i), ...ring, ...this.pts.slice(i + 1)]);
  }
  sample(s: number): Pose3 {
    const p = this.pts, c = this.cum, v = Math.min(this.length, Math.max(0, s));
    let lo = 1, hi = p.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (c[m]! < v) lo = m + 1; else hi = m; }
    const a = p[lo - 1]!, b = p[lo]!, t = (v - c[lo - 1]!) / (c[lo]! - c[lo - 1]! || 1e-6);
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), heading: a.heading + wrapAngle(b.heading - a.heading) * t, pitch: a.pitch + wrapAngle(b.pitch - a.pitch) * t };
  }
  /** from から先で、条件に合う最初の位置。なければ終わり */
  find(ok: (p: Pose3) => boolean, from = 0): number {
    for (let s = from; s < this.length; s += 0.4) if (ok(this.sample(s))) return s;
    return this.length;
  }
}

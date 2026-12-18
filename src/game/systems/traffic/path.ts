export interface P2 { x: number; z: number }
export interface Pose { x: number; z: number; heading: number }

/** 弧長で位置と向きを引ける折れ線。車両はこの上だけを走る。 */
export class Path {
  readonly length: number;
  private readonly cum: number[];
  constructor(readonly points: readonly P2[]) {
    if (points.length < 2) throw new Error('Path needs at least 2 points');
    this.cum = [0];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, b = points[i]!;
      this.cum.push(this.cum[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
    }
    this.length = this.cum[this.cum.length - 1]!;
  }

  sample(s: number): Pose {
    const { points: p, cum } = this;
    let i = 1;
    while (i < p.length - 1 && cum[i]! < s) i++;
    const a = p[i - 1]!, b = p[i]!;
    const len = cum[i]! - cum[i - 1]! || 1e-6;
    // 範囲外は端の向きのまま延長する（車体の前後輪を引くときに使う）
    const t = (s - cum[i - 1]!) / len;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  slice(from: number, to: number): Path {
    const a = this.sample(from), b = this.sample(to);
    const mid = this.points.filter((_, i) => this.cum[i]! > from + 1e-3 && this.cum[i]! < to - 1e-3);
    return new Path([a, ...mid, b]);
  }
}

export const dirOf = (heading: number): P2 => ({ x: Math.sin(heading), z: Math.cos(heading) });

/** 始点・終点の位置と向きから、なめらかな曲線を作る */
export function curve(a: Pose, b: Pose, n = 14): Path {
  const da = dirOf(a.heading), db = dirOf(b.heading);
  const dx = b.x - a.x, dz = b.z - a.z;
  const cross = da.x * db.z - da.z * db.x;
  let ha: number, hb: number;
  if (Math.abs(cross) > 0.3) {
    // 接線の交点を使って、円弧に近い曲がり方にする
    ha = Math.abs((dx * db.z - dz * db.x) / cross) * 0.5523;
    hb = Math.abs((da.x * dz - da.z * dx) / cross) * 0.5523;
  } else {
    ha = hb = Math.hypot(dx, dz) * 0.42;
  }
  const p1 = { x: a.x + da.x * ha, z: a.z + da.z * ha };
  const p2 = { x: b.x - db.x * hb, z: b.z - db.z * hb };
  const pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t;
    pts.push({ x: c0 * a.x + c1 * p1.x + c2 * p2.x + c3 * b.x, z: c0 * a.z + c1 * p1.z + c2 * p2.z + c3 * b.z });
  }
  return new Path(pts);
}

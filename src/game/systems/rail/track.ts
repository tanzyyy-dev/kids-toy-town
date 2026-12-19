import { Course, type P3 } from '../air/course';
import type { RailPoint } from '../../maps/types';
import { lerp } from '../../../utils/math';

/** 折れ線の角を、半径 r の丸いカーブにして、細かい点の列にする */
export function bend(points: readonly RailPoint[], r: number, closed = false): P3[] {
  const p = points.map(([x, y, z]) => ({ x, y, z })), n = p.length, out: P3[] = [];
  const mix = (a: P3, b: P3, t: number) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) }), dist = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.z - b.z) || 1e-6;
  p.forEach((b, i) => {
    if (!closed && (i === 0 || i === n - 1)) { out.push(b); return; }
    const a = p[(i + n - 1) % n]!, c = p[(i + 1) % n]!, k = Math.min(r, dist(a, b) / 2, dist(b, c) / 2), from = mix(b, a, k / dist(a, b)), to = mix(b, c, k / dist(b, c));
    for (let t = 0; t <= 8; t++) { const u = t / 8; out.push(mix(mix(from, b, u), mix(b, to, u), u)); }
  });
  if (closed) out.push(out[0]!);
  // まっすぐなところにも点を足す。坂の始まりと終わりを、なだらかにするため
  return out.flatMap((a, i) => { const b = out[i + 1]; if (!b) return [a]; const m = Math.max(1, Math.round(dist(a, b) / 0.9)); return Array.from({ length: m }, (_, k) => mix(a, b, k / m)); });
}
export const trackOf = (points: readonly RailPoint[], r = 4.5) => Course.through(bend(points, r));
/** 輪になった線。始まりと終わりは同じ点 */
export const loopOf = (points: readonly RailPoint[], r = 4.5) => { const p = bend(points, r, true); return Course.through([...p.slice(0, -1), p[0]!]); };

/** 線の上で、(x, z) にいちばん近い位置 */
export function nearestOn(c: Course, x: number, z: number): { s: number; d: number } {
  let best = { s: 0, d: Infinity };
  for (let s = 0; s <= c.length; s += 0.25) { const p = c.sample(s), d = Math.hypot(p.x - x, p.z - z); if (d < best.d) best = { s, d }; }
  return best;
}

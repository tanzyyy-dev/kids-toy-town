import { EDGES, NODES, nodeDef, ROAD_HALF } from '../../config/layout';
import { MAP, perMap } from '../../maps';
import type { MapDef } from '../../maps/types';

/** 歩道の網。交差点の4つの角をつなぎ、渡るのは角のところだけにする。 */
export interface Pt { x: number; z: number }
const C = 2.5;
const SIGN = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
const points: Pt[] = [];
/** 散歩で行ける点。仕事のときだけの道は入らない */
const stroll: Pt[] = [];
const links: [number, number][] = [];
const corner = new Map<string, number>();
let around: number[][] = [];
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

function build() {
 points.length = links.length = stroll.length = 0; corner.clear();
 for (const [id, n] of Object.entries(NODES)) {
  if (n.outside || n.service) continue;
  SIGN.forEach(([sx, sz], i) => { corner.set(`${id}${i}`, points.length); points.push({ x: n.x + sx * C, z: n.z + sz * C }); });
  for (let i = 0; i < 4; i++) links.push([corner.get(`${id}${i}`)!, corner.get(`${id}${(i + 1) % 4}`)!]);
}
for (const [a, b] of EDGES) {
  const A = nodeDef(a), B = nodeDef(b);
  if (A.outside || B.outside || A.service || B.service) continue;
  const ew = A.z === B.z, [p, q] = (ew ? A.x < B.x : A.z < B.z) ? [a, b] : [b, a];
  const pairs = ew ? [[1, 0], [2, 3]] : [[3, 0], [2, 1]];
  for (const [i, j] of pairs) links.push([corner.get(`${p}${i}`)!, corner.get(`${q}${j}`)!]);
}
 // 岸壁や桟橋のように、交差点のまわり以外にある道
 const join = (list: MapDef['walks']) => { for (const [x0, z0, x1, z1] of list ?? []) {
  const ends = [{ x: x0, z: z0 }, { x: x1, z: z1 }].map((p) => {
    const same = points.findIndex((q) => dist(p, q) < 0.1);
    if (same >= 0) return same;
    points.push(p);
    return points.length - 1;
  });
  links.push([ends[0]!, ends[1]!]);
 } };
 join(MAP.walks);
 stroll.push(...points);
 join(MAP.duty);
 around = points.map((_, i) => links.filter((l) => l.includes(i)).map(([a, b]) => (a === i ? b : a)));
}
perMap(build);

export function onRoad(x: number, z: number): boolean {
  return EDGES.some(([a, b]) => {
    const A = nodeDef(a), B = nodeDef(b);
    return x > Math.min(A.x, B.x) - ROAD_HALF && x < Math.max(A.x, B.x) + ROAD_HALF && z > Math.min(A.z, B.z) - ROAD_HALF && z < Math.max(A.z, B.z) + ROAD_HALF;
  });
}

/** いちばん近い歩道の上の点 */
export function nearestWalk(x: number, z: number): Pt & { link: number; d: number } {
  let best = { x, z, link: 0, d: Infinity };
  links.forEach(([a, b], link) => {
    const A = points[a]!, B = points[b]!, dx = B.x - A.x, dz = B.z - A.z;
    const t = Math.min(1, Math.max(0, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz)));
    const p = { x: A.x + dx * t, z: A.z + dz * t }, d = Math.hypot(p.x - x, p.z - z);
    if (d < best.d) best = { ...p, link, d };
  });
  return best;
}

/** 歩道を通る、いちばん短い道。始点と終点は歩道の外でもよい */
export function walkPath(from: Pt, to: Pt): Pt[] {
  if (dist(from, to) < 3) return [to];
  const a = nearestWalk(from.x, from.z), b = nearestWalk(to.x, to.z);
  if (a.link === b.link) return [a, b, to];
  const cost = points.map(() => Infinity), prev = points.map(() => -1), done = new Set<number>();
  for (const i of links[a.link]!) cost[i] = dist(a, points[i]!);
  for (;;) {
    let u = -1;
    cost.forEach((c, i) => { if (!done.has(i) && c < Infinity && (u < 0 || c < cost[u]!)) u = i; });
    if (u < 0) break;
    done.add(u);
    for (const v of around[u]!) { const c = cost[u]! + dist(points[u]!, points[v]!); if (c < cost[v]! - 1e-9) { cost[v] = c; prev[v] = u; } }
  }
  const [p, q] = links[b.link]!;
  let end = cost[p]! + dist(points[p]!, b) < cost[q]! + dist(points[q]!, b) ? p : q;
  const mid: Pt[] = [];
  for (; end >= 0; end = prev[end]!) mid.unshift(points[end]!);
  return [a, ...mid, b, to];
}
export const walkPoints: readonly Pt[] = stroll;

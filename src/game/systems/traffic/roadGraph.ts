import { BALANCE } from '../../config/balance';
import { EDGES, NODE_TRIM, nodeDef, POIS, type NodeId, type PoiDef } from '../../config/layout';
import { perMap } from '../../maps';
import { curve, dirOf, Path, type Pose } from './path';

export type LaneId = `${NodeId}>${NodeId}`;
export interface Lane { id: LaneId; from: NodeId; to: NodeId; path: Path; /** 街の外へ続く車線 */ outside: boolean; /** 働く車だけの道 */ service: boolean }

export const laneId = (a: NodeId, b: NodeId): LaneId => `${a}>${b}`;

// マップが変わると、中身だけを入れ替える
const neighborMap = new Map<NodeId, NodeId[]>();
export const LANES = new Map<LaneId, Lane>();
const turnCache = new Map<string, Path>();

perMap(() => {
 neighborMap.clear(); LANES.clear(); turnCache.clear();
 for (const [a, b] of EDGES) {
  for (const [from, to] of [[a, b], [b, a]] as const) {
    neighborMap.set(from, [...(neighborMap.get(from) ?? []), to]);
    const A = nodeDef(from), B = nodeDef(to);
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    const d = { x: (B.x - A.x) / len, z: (B.z - A.z) / len };
    // 左側通行：進行方向の左は (dz, -dx)
    const off = BALANCE.traffic.laneOffset;
    const ox = d.z * off, oz = -d.x * off;
    const ta = A.outside ? 0 : NODE_TRIM, tb = B.outside ? 0 : NODE_TRIM;
    LANES.set(laneId(from, to), {
      id: laneId(from, to), from, to, outside: !!(A.outside || B.outside), service: !!(A.service || B.service),
      path: new Path([
        { x: A.x + d.x * ta + ox, z: A.z + d.z * ta + oz },
        { x: B.x - d.x * tb + ox, z: B.z - d.z * tb + oz },
      ]),
    });
  }
 }
});

export const getLane = (a: NodeId, b: NodeId): Lane => {
  const l = LANES.get(laneId(a, b));
  if (!l) throw new Error(`no lane ${a}>${b}`);
  return l;
};
export const neighbors = (n: NodeId, includeOutside = false): NodeId[] =>
  (neighborMap.get(n) ?? []).filter((m) => includeOutside || !nodeDef(m).outside);

export function turnPath(a: NodeId, b: NodeId, c: NodeId): Path {
  const key = `${a}>${b}>${c}`;
  let p = turnCache.get(key);
  if (!p) {
    const i = getLane(a, b).path, o = getLane(b, c).path;
    p = curve(i.sample(i.length), o.sample(0));
    turnCache.set(key, p);
  }
  return p;
}

/** Uターンなしで from 車線から to 車線へ行く、最短のノード列（両端の車線を含む） */
export function findRoute(from: LaneId, to: LaneId, avoid: ReadonlySet<LaneId> = new Set()): NodeId[] | null {
  const start = LANES.get(from)!, goal = LANES.get(to)!;
  const queue: { lane: Lane; nodes: NodeId[] }[] = [{ lane: start, nodes: [start.from, start.to] }];
  const seen = new Set<LaneId>();
  while (queue.length) {
    const { lane, nodes } = queue.shift()!;
    for (const n of neighbors(lane.to, true)) {
      if (n === lane.from) continue;
      const id = laneId(lane.to, n);
      if (id === goal.id) return [...nodes, n];
      if (seen.has(id) || avoid.has(id)) continue;
      seen.add(id);
      queue.push({ lane: LANES.get(id)!, nodes: [...nodes, n] });
    }
  }
  return null;
}

/** ノード間の最短経路（動物用） */
export function findNodePath(from: NodeId, to: NodeId): NodeId[] {
  const prev = new Map<NodeId, NodeId | null>([[from, null]]);
  const q: NodeId[] = [from];
  while (q.length) {
    const n = q.shift()!;
    if (n === to) break;
    for (const m of neighbors(n, true)) if (!prev.has(m)) { prev.set(m, n); q.push(m); }
  }
  const out: NodeId[] = [];
  for (let n: NodeId | null | undefined = to; n; n = prev.get(n)) out.unshift(n);
  return out;
}

export interface Poi extends PoiDef { laneId: LaneId; enter: Path; leave: Path }
export const POI_MAP = new Map<string, Poi>();
const makePoi = (def: PoiDef): Poi => {
  const lane = getLane(def.lane[0], def.lane[1]);
  const stop: Pose = { x: def.stop[0], z: def.stop[1], heading: def.stopHeading };
  const enter = curve(lane.path.sample(def.leaveAt), stop, 18);
  let leave: Path;
  if (def.exit === 'back') leave = new Path([...enter.points].reverse());
  else {
    const out = def.exit === 'turntable' ? { ...stop, heading: stop.heading + Math.PI } : stop;
    leave = curve(out, lane.path.sample(def.rejoinAt), 18);
  }
  return { ...def, laneId: lane.id, enter, leave };
};
perMap(() => { POI_MAP.clear(); for (const d of POIS) POI_MAP.set(d.id, makePoi(d)); });
export const getPoi = (id: string): Poi => POI_MAP.get(id)!;
export { dirOf };

/** 交差点の列をひとまわりする、閉じた道（パレード用） */
export function ringPath(nodes: readonly NodeId[]): Path {
  const pts: { x: number; z: number }[] = [], n = nodes.length;
  for (let i = 0; i < n; i++) {
    const a = nodes[i]!, b = nodes[(i + 1) % n]!, c = nodes[(i + 2) % n]!;
    pts.push(...getLane(a, b).path.points, ...turnPath(a, b, c).points.slice(1, -1));
  }
  pts.push({ ...pts[0]! });
  return new Path(pts);
}

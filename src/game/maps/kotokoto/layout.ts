import type { NodeDef, PersonDef, PoiDef, PropDef } from '../types';

/**
 * ことことタウンの配置データ。+x が東、+z が南（カメラ側）。
 * 道路は中心線のノードとエッジで持ち、車線はそこから自動で作る。
 */
export const TRAY = { halfX: 23, halfZ: 20, tableY: -1.15 };
export const ROAD_HALF = 1.95;
/** 交差点の中心から停止線まで */
export const NODE_TRIM = 2.7;

export const NODES = {
  nw: { x: -14, z: -11 }, n: { x: 0, z: -11, signal: true }, ne: { x: 14, z: -11 },
  w: { x: -14, z: 0 }, c: { x: 0, z: 0, signal: true }, e: { x: 14, z: 0 },
  sw: { x: -14, z: 11 }, s: { x: 0, z: 11, signal: true }, se: { x: 14, z: 11 },
  // 街の外。動物とパレードだけが使う。
  wo: { x: -27, z: 0, outside: true }, eo: { x: 27, z: 0, outside: true },
} satisfies Record<string, NodeDef>;
export type NodeId = keyof typeof NODES;
export const nodeDef = (id: NodeId): NodeDef => NODES[id];

export const EDGES: readonly (readonly [NodeId, NodeId])[] = [
  ['nw', 'n'], ['n', 'ne'], ['w', 'c'], ['c', 'e'], ['sw', 's'], ['s', 'se'],
  ['nw', 'w'], ['w', 'sw'], ['n', 'c'], ['c', 's'], ['ne', 'e'], ['e', 'se'],
  ['wo', 'w'], ['e', 'eo'],
];

// 車線の始点は交差点中心から NODE_TRIM 進んだところ。
const east = (from: number, x: number) => x - from - NODE_TRIM;
const west = (from: number, x: number) => from - NODE_TRIM - x;
const bay = (id: string, lane: readonly [NodeId, NodeId], from: number, x: number, z: number, leave = 2.2, rejoin = 2.4): PoiDef =>
  ({ id, kind: 'station', lane, leaveAt: east(from, x - leave), rejoinAt: east(from, x + rejoin), stop: [x, z], stopHeading: Math.PI, exit: 'turntable', wait: [0, 0] });

/** 専用車の車庫は、4つの区画とも、南側の道へ出られるように並べる */
export const POIS: readonly PoiDef[] = [
  { id: 'gas', kind: 'gas', lane: ['se', 's'], leaveAt: west(14, 10.6), rejoinAt: west(14, 3.6), stop: [7, 15.1], stopHeading: -Math.PI / 2, exit: 'through', wait: [5, 8] },
  bay('fireA', ['w', 'c'], -14, -8.8, -6.1), bay('fireB', ['w', 'c'], -14, -5.8, -6.1),
  bay('hospitalA', ['c', 'e'], 0, 5, -4.2, 2.1), bay('hospitalB', ['c', 'e'], 0, 8, -4.2),
  bay('policeA', ['sw', 's'], -14, -9.1, 6.9, 2.1), bay('policeB', ['sw', 's'], -14, -6.8, 6.9), bay('policeC', ['sw', 's'], -14, -5, 6.9, 2.2, 2.1),
  bay('worksA', ['s', 'se'], 0, 4.9, 6.9, 2.1), bay('worksB', ['s', 'se'], 0, 7.2, 6.9), bay('worksC', ['s', 'se'], 0, 9.4, 6.9, 2.2, 1.8),
];

const S = 0, E = Math.PI / 2, N = Math.PI, W = -Math.PI / 2;

const STATIC_PROPS: readonly PropDef[] = [
  // 北の住宅街（正面は南向き、倒れるのは北側）
  { id: 'houseN1', kind: 'house', x: -10.6, z: -15.2, heading: S, fall: N, variant: 0 },
  { id: 'houseN2', kind: 'house', x: -5.4, z: -15.2, heading: S, fall: N, variant: 1 },
  { id: 'clock', kind: 'clock', x: 0, z: -15.2, heading: S, fall: N },
  { id: 'houseN3', kind: 'house', x: 5.2, z: -15.2, heading: S, fall: N, variant: 2 },
  { id: 'bakery', kind: 'shop', x: 11.2, z: -15.2, heading: S, fall: N },
  // 西の住宅街（正面は東向き）
  { id: 'houseW1', kind: 'house', x: -18.2, z: -7.4, heading: E, fall: W, variant: 4 },
  { id: 'houseW2', kind: 'house', x: -18.2, z: 5.2, heading: E, fall: W, variant: 5 },
  { id: 'houseW3', kind: 'house', x: -18.2, z: 10.4, heading: E, fall: W, variant: 1 },
  // 道沿いの設備
  { id: 'lamp1', kind: 'lamp', x: -8, z: -13.6, heading: S, fall: N },
  { id: 'lamp2', kind: 'lamp', x: -16.5, z: 2.9, heading: E, fall: W },
  { id: 'lamp3', kind: 'lamp', x: 2.5, z: 3.4, heading: W, fall: E },
  { id: 'lamp4', kind: 'lamp', x: 16.6, z: -7.8, heading: W, fall: E },
  { id: 'lamp5', kind: 'lamp', x: -6.2, z: 13.5, heading: N, fall: S },
  { id: 'signGas', kind: 'sign', x: 0.9, z: 15, heading: S, fall: S },
  { id: 'treeA', kind: 'tree', x: -2.6, z: -5.6, heading: S, fall: N, variant: 0 },
  { id: 'treeB', kind: 'tree', x: 16.9, z: -9.6, heading: S, fall: E, variant: 1 },
  { id: 'treeC', kind: 'tree', x: -13, z: 14.1, heading: S, fall: S, variant: 0 },
  { id: 'treeD', kind: 'tree', x: -2.6, z: 14.3, heading: S, fall: S, variant: 1 },
  { id: 'treeE', kind: 'tree', x: 16.9, z: 5.2, heading: S, fall: E, variant: 0 },
  { id: 'treeF', kind: 'tree', x: -16.9, z: -3.4, heading: S, fall: W, variant: 1 },
];

/** 信号機は道路データから自動で置く（進入車線の左手前） */
const SIGNAL_PROPS: PropDef[] = (Object.keys(NODES) as NodeId[]).filter((n) => nodeDef(n).signal).flatMap((node) =>
  EDGES.filter((e) => e.includes(node)).map(([a, b]) => {
    const from = a === node ? b : a;
    const n = nodeDef(node), f = nodeDef(from);
    const len = Math.hypot(n.x - f.x, n.z - f.z);
    const d = { x: (n.x - f.x) / len, z: (n.z - f.z) / len };
    const r = ROAD_HALF + 0.5;
    return {
      id: `signal-${node}-${from}`, kind: 'signal', node, from,
      x: n.x - d.x * r + d.z * r, z: n.z - d.z * r - d.x * r,
      heading: Math.atan2(-d.x, -d.z), fall: Math.atan2(d.z - d.x, -d.x - d.z),
    } satisfies PropDef;
  }));

export const PROPS: readonly PropDef[] = [...STATIC_PROPS, ...SIGNAL_PROPS];

/** 飾りの木 [x, z, 大きさ, 種類] */
export const TREES: readonly (readonly [number, number, number, 0 | 1])[] = [
  [-20.3, -16.9, 1.15, 1], [-17.6, -17.2, 0.9, 0], [-19.8, -13.6, 1, 0], [-16.6, -14.4, 0.8, 1],
  [-8, -16.9, 0.75, 1], [-2.7, -16.6, 0.85, 0], [2.8, -16.7, 0.9, 1], [8, -16.8, 0.8, 0],
  [14.4, -16.8, 1, 1], [16.9, -15, 1.1, 0], [19.2, -17, 0.9, 1], [19.3, -12.8, 0.95, 0],
  [-19.9, -4, 0.8, 0], [-19.7, 1.9, 0.8, 1], [-19.8, 7.8, 0.75, 0], [-17.2, 14.6, 1.05, 1], [-19.9, 16.6, 0.95, 0],
  [-11.9, -8.9, 0.75, 1], [-2.6, -8.8, 0.8, 1],
  [19.6, 4.4, 0.9, 1], [19.5, 9.4, 1, 0], [17.4, 13.6, 0.95, 1], [19.4, 16.6, 1.05, 0], [14.8, 16.8, 0.8, 1],
];

/** 道路にひびが入る場所（車線の上） */
export const ROAD_SPOTS: readonly (readonly [number, number])[] = [[5.2, -0.5], [-7.6, 0.4], [0.4, 6.2], [-6.8, -11], [13.8, 5.4], [7.6, 11.2]];

/** 電車の線路（角丸の長方形） */
export const RAIL = { halfX: 21.4, halfZ: 18.5, radius: 3.2, stationZ: -6.2 };

const BROWN = '#7a4b32', BLACK = '#43363a', GOLD = '#d99a4e';
/** 街の人。0番が、襲来のあとひとりだけ立っている人 */
export const PEOPLE: readonly PersonDef[] = ([
  [2.75, 2.75, '#ffcf33', '#3f7fd0', BROWN], [-2.8, 2.8, '#ff7d7d', '#4a5d8a', BLACK], [-7.6, 13.6, '#5fb4ff', '#f0f0f0', GOLD],
  [-10.2, 13.6, '#ff9ec4', '#7a5cc0', BROWN], [2.8, -13.5, '#8ce09a', '#3f5f9a', BLACK], [8.2, -13.5, '#ffa04d', '#445', GOLD],
  [-3.2, -13.5, '#63dcbe', '#8a5a3c', BLACK], [-16.5, -5, '#b79bff', '#3f7fd0', BROWN], [-16.5, 7.8, '#ffd43b', '#c25a5a', BLACK],
  [16.6, -3.2, '#ff8787', '#4a5d8a', GOLD], [16.6, 3.2, '#6fc3ff', '#f2e6c8', BROWN], [4, 13.7, '#ff94b8', '#3f7f6a', BLACK], [11.2, 13.6, '#9be37c', '#445f90', BROWN],
] as const).map(([x, z, shirt, pants, hair]) => ({ x, z, shirt, pants, hair }));
export const DUCKS: readonly (readonly [number, number])[] = [[16.7, 8.2], [18, 9.2], [17.1, 10]];

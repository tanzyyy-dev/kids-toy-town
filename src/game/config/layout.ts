/**
 * 街の配置データ。+x が東、+z が南（カメラ側）。
 * 道路は中心線のノードとエッジで持ち、車線はそこから自動で作る。
 */
export const TRAY = { halfX: 23, halfZ: 20, tableY: -1.15 };
export const ROAD_HALF = 1.95;
/** 交差点の中心から停止線まで */
export const NODE_TRIM = 2.7;

export interface NodeDef { x: number; z: number; signal?: boolean; outside?: boolean }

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

/** 立ち寄り先。lane は「どのノードからどのノードへ向かう車線か」。点は [x, z]。 */
export interface PoiDef {
  id: string;
  kind: 'gas' | 'parking' | 'site' | 'station';
  lane: readonly [NodeId, NodeId];
  /** 車線から離れる位置・戻る位置（車線の始点からの距離） */
  leaveAt: number;
  rejoinAt: number;
  /** 停車位置と向き */
  stop: readonly [number, number];
  stopHeading: number;
  /** back: 来た道をバックで戻る / through: 通り抜け / turntable: その場で回って前進で出る */
  exit: 'back' | 'through' | 'turntable';
  wait: readonly [number, number];
}

// 車線の始点は交差点中心から NODE_TRIM 進んだところ。
const eastLane = (x: number) => x - NODE_TRIM; // c>e
const westLaneS = (x: number) => 14 - NODE_TRIM - x; // se>s, e>c
const eastLaneW = (x: number) => x - (-14 + NODE_TRIM); // w>c

export const POIS: readonly PoiDef[] = [
  { id: 'gas', kind: 'gas', lane: ['se', 's'], leaveAt: westLaneS(10.6), rejoinAt: westLaneS(3.6), stop: [7, 15.1], stopHeading: -Math.PI / 2, exit: 'through', wait: [5, 8] },
  { id: 'park1', kind: 'parking', lane: ['c', 'e'], leaveAt: eastLane(2.9), rejoinAt: eastLane(2.9), stop: [5.2, -4.1], stopHeading: Math.PI, exit: 'back', wait: [8, 20] },
  { id: 'park2', kind: 'parking', lane: ['c', 'e'], leaveAt: eastLane(5.3), rejoinAt: eastLane(5.3), stop: [7.6, -4.1], stopHeading: Math.PI, exit: 'back', wait: [8, 20] },
  { id: 'park3', kind: 'parking', lane: ['c', 'e'], leaveAt: eastLane(7.7), rejoinAt: eastLane(7.7), stop: [10, -4.1], stopHeading: Math.PI, exit: 'back', wait: [8, 20] },
  { id: 'site', kind: 'site', lane: ['e', 'c'], leaveAt: westLaneS(11.2), rejoinAt: westLaneS(11.2), stop: [9.2, 3.9], stopHeading: 0, exit: 'back', wait: [7, 12] },
  // 専用車の車庫
  { id: 'bayFire', kind: 'station', lane: ['w', 'c'], leaveAt: eastLaneW(-11), rejoinAt: eastLaneW(-6.4), stop: [-8.8, -6.1], stopHeading: Math.PI, exit: 'turntable', wait: [0, 0] },
  { id: 'bayLadder', kind: 'station', lane: ['w', 'c'], leaveAt: eastLaneW(-8.2), rejoinAt: eastLaneW(-3.6), stop: [-5.8, -6.1], stopHeading: Math.PI, exit: 'turntable', wait: [0, 0] },
  { id: 'bayRepair', kind: 'station', lane: ['e', 'c'], leaveAt: westLaneS(7), rejoinAt: westLaneS(3.2), stop: [4.9, 4.4], stopHeading: 0, exit: 'turntable', wait: [0, 0] },
];

/** 倒れることがある建物や設備。heading は正面の向き、fall は倒れる向き。 */
export interface PropDef {
  id: string;
  kind: 'house' | 'shop' | 'tree' | 'signal' | 'lamp' | 'sign' | 'clock';
  x: number;
  z: number;
  heading: number;
  fall: number;
  variant?: number;
  /** 信号機のとき：どの交差点の、どちらから来る車に向いているか */
  node?: NodeId;
  from?: NodeId;
}
const S = 0, E = Math.PI / 2, N = Math.PI, W = -Math.PI / 2;

const STATIC_PROPS: readonly PropDef[] = [
  // 北の住宅街（正面は南向き、倒れるのは北側）
  { id: 'houseN1', kind: 'house', x: -10.6, z: -15.2, heading: S, fall: N, variant: 0 },
  { id: 'houseN2', kind: 'house', x: -5.4, z: -15.2, heading: S, fall: N, variant: 1 },
  { id: 'clock', kind: 'clock', x: 0, z: -15.2, heading: S, fall: N },
  { id: 'houseN3', kind: 'house', x: 5.4, z: -15.2, heading: S, fall: N, variant: 2 },
  { id: 'houseN4', kind: 'house', x: 10.6, z: -15.2, heading: S, fall: N, variant: 3 },
  // 西の住宅街（正面は東向き）
  { id: 'houseW1', kind: 'house', x: -18.2, z: -7.4, heading: E, fall: W, variant: 4 },
  { id: 'houseW2', kind: 'house', x: -18.2, z: 5.2, heading: E, fall: W, variant: 5 },
  { id: 'houseW3', kind: 'house', x: -18.2, z: 10.4, heading: E, fall: W, variant: 1 },
  // 駐車場の奥のパン屋さん
  { id: 'bakery', kind: 'shop', x: 8.2, z: -7.6, heading: S, fall: W },
  // 道沿いの設備
  { id: 'lamp1', kind: 'lamp', x: -8, z: -13.6, heading: S, fall: N },
  { id: 'lamp2', kind: 'lamp', x: -11.5, z: 3.2, heading: W, fall: E },
  { id: 'lamp3', kind: 'lamp', x: 2.5, z: 5.6, heading: W, fall: E },
  { id: 'lamp4', kind: 'lamp', x: 16.6, z: -7.8, heading: W, fall: E },
  { id: 'lamp5', kind: 'lamp', x: -6.5, z: 13.5, heading: N, fall: S },
  { id: 'signGas', kind: 'sign', x: 0.9, z: 15, heading: S, fall: S },
  { id: 'treeA', kind: 'tree', x: -11.8, z: -5.6, heading: S, fall: W, variant: 0 },
  { id: 'treeB', kind: 'tree', x: 16.9, z: -9.6, heading: S, fall: E, variant: 1 },
  { id: 'treeC', kind: 'tree', x: -10.4, z: 14, heading: S, fall: S, variant: 0 },
  { id: 'treeD', kind: 'tree', x: -3.2, z: 14.2, heading: S, fall: S, variant: 1 },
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
  [-19.9, -4, 0.8, 0], [-19.7, 1.9, 0.8, 1], [-19.8, 7.8, 0.75, 0], [-17.2, 14.6, 1.05, 1], [-19.9, 16.6, 0.95, 0], [-14.6, 16.7, 0.85, 0],
  [-12, 2.9, 0.75, 1], [-12.1, 8.9, 0.85, 0], [-2.7, 9, 0.8, 0],
  [-11.9, -8.9, 0.75, 1], [-2.6, -8.8, 0.8, 1],
  [2.8, -8.9, 0.75, 0], [11.9, -8.9, 0.85, 1],
  [19.6, 4.4, 0.9, 1], [19.5, 9.4, 1, 0], [17.4, 13.6, 0.95, 1], [19.4, 16.6, 1.05, 0], [14.8, 16.8, 0.8, 1],
];

/** 消防車がお花に水をあげに行く場所（車線と位置）。target は放水先。 */
export const WATER_SPOTS: readonly { lane: readonly [NodeId, NodeId]; at: number; target: readonly [number, number] }[] = [
  { lane: ['ne', 'e'], at: 3.2, target: [17.3, -5.2] },
  { lane: ['s', 'sw'], at: 5.4, target: [-8.2, 15.6] },
  { lane: ['sw', 'w'], at: 3, target: [-17, 7.8] },
  { lane: ['n', 'ne'], at: 4, target: [8, -13.9] },
];

/** 電車の線路（角丸の長方形） */
export const RAIL = { halfX: 21.4, halfZ: 18.5, radius: 3.2, stationZ: -6.2 };

/** 街の人（ペグ人形） [x, z, 服の色] */
export const PEOPLE: readonly (readonly [number, number, string])[] = [
  [-5.6, 3.2, '#ff8787'], [-5.4, 6.3, '#74c0fc'], [-10.2, 3, '#ffd43b'], [11.5, -5.6, '#ff9ec4'], [11.6, -6.9, '#8ce99a'],
  [17.9, -7.8, '#ffa94d'], [17.6, -3.1, '#b197fc'], [-3.6, -13.6, '#63e6be'], [3.1, -14, '#ff8787'], [-16.8, 2.9, '#74c0fc'],
  [-16.9, 8, '#ffd43b'], [11.3, 16.9, '#4dabf7'],
];
export const DUCKS: readonly (readonly [number, number])[] = [[16.7, 8.2], [18, 9.2], [17.1, 10]];

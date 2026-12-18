import { NODE_TRIM, signalProps } from '../roads';
import type { NodeDef, PersonDef, PoiDef, PropDef, SeaDef } from '../types';

/**
 * みなとタウンの配置データ。+x が東、+z が南（カメラ側）。
 * 北に道路と街、まんなかに岸壁、南に海。海は z = QUAY より南で、西の桟橋と東の防波堤が港をかこむ。
 */
export const TRAY = { halfX: 23, halfZ: 20, tableY: -1.15 };
/** 岸壁のふち */
export const QUAY = 4.2;
export const PIER = { x: -17.1, half: 0.8, z0: QUAY, z1: 13.6 };
export const BREAKWATER = { x0: 19.4, z1: 15.2 };
export const SEA_Y = -0.42;

const ROW_N = -16.2, ROW_S = -5.2;
export const NODES = {
  nw: { x: -14, z: ROW_N }, n: { x: 0, z: ROW_N, signal: true }, ne: { x: 14, z: ROW_N },
  w: { x: -14, z: ROW_S }, c: { x: 0, z: ROW_S, signal: true }, e: { x: 14, z: ROW_S },
  wo: { x: -27, z: ROW_N, outside: true }, eo: { x: 27, z: ROW_N, outside: true },
} satisfies Record<string, NodeDef>;
type NodeId = keyof typeof NODES;
export const EDGES: readonly (readonly [NodeId, NodeId])[] = [['nw', 'n'], ['n', 'ne'], ['w', 'c'], ['c', 'e'], ['nw', 'w'], ['n', 'c'], ['ne', 'e'], ['wo', 'nw'], ['ne', 'eo']];

/** 岸壁ぞいの道の南がわ（西向きの車線）と、北がわ（東向きの車線）から入る車庫 */
const garage = (id: string, lane: readonly [NodeId, NodeId], x: number, z: number, leave = 2.2, rejoin = 2.4): PoiDef => {
  const from = NODES[lane[0]].x, way = Math.sign(NODES[lane[1]].x - from), at = (px: number) => (px - from) * way - NODE_TRIM;
  return { id, kind: 'station', lane, leaveAt: at(x - leave * way), rejoinAt: at(x + rejoin * way), stop: [x, z], stopHeading: z < ROW_S ? Math.PI : 0, exit: 'turntable', wait: [0, 0] };
};
export const POIS: readonly PoiDef[] = [
  garage('fireA', ['c', 'w'], -6.6, 0),
  garage('guardA', ['w', 'c'], -8.8, -11.3), garage('guardB', ['w', 'c'], -5.6, -11.3),
  garage('worksA', ['c', 'e'], 5, -9.6, 2.1), garage('worksB', ['c', 'e'], 8, -9.6),
];

const S = 0, E = Math.PI / 2, N = Math.PI, W = -Math.PI / 2;
export const PROPS: readonly PropDef[] = [
  // 西の小さな住宅街と、魚の市場
  { id: 'houseA', kind: 'house', x: -18.9, z: -12, heading: E, fall: W, variant: 4 },
  { id: 'houseB', kind: 'house', x: -18.9, z: -8.4, heading: E, fall: W, variant: 1 },
  { id: 'houseC', kind: 'house', x: -18.9, z: -4.8, heading: E, fall: W, variant: 5 },
  { id: 'market', kind: 'shop', x: -19.4, z: 0.4, heading: E, fall: S },
  // 東の倉庫
  { id: 'warehouseA', kind: 'warehouse', x: 19.5, z: -10.9, heading: W, fall: E, variant: 0 },
  { id: 'warehouseB', kind: 'warehouse', x: 19.5, z: -5.1, heading: W, fall: E, variant: 1 },
  { id: 'warehouseC', kind: 'warehouse', x: 19.5, z: 0.7, heading: W, fall: E, variant: 2 },
  // コンテナターミナル
  { id: 'crane', kind: 'crane', x: 11, z: 1.3, heading: S, fall: W },
  { id: 'boxA', kind: 'container', x: 7.4, z: -1.4, heading: S, fall: S, variant: 0 },
  { id: 'boxB', kind: 'container', x: 7.4, z: 1.7, heading: S, fall: S, variant: 1 },
  { id: 'boxC', kind: 'container', x: 14.6, z: -1.4, heading: S, fall: S, variant: 2 },
  { id: 'boxD', kind: 'container', x: 14.6, z: 1.7, heading: S, fall: S, variant: 3 },
  { id: 'boxE', kind: 'container', x: 11, z: -1.7, heading: S, fall: S, variant: 4 },
  // 桟橋と、つないである船
  { id: 'pierA', kind: 'pier', x: PIER.x, z: 6.55, heading: S, fall: E },
  { id: 'pierB', kind: 'pier', x: PIER.x, z: 11.25, heading: S, fall: W },
  { id: 'boatA', kind: 'boat', x: -21.4, z: 6.6, heading: N, fall: W, variant: 0 },
  { id: 'boatB', kind: 'boat', x: -7.4, z: 12.9, heading: 1.2, fall: E, variant: 1 },
  { id: 'boatC', kind: 'boat', x: 8.8, z: 13.1, heading: -1, fall: W, variant: 2 },
  // 道ぞいの設備
  { id: 'lamp1', kind: 'lamp', x: -7.4, z: -18.8, heading: S, fall: E },
  { id: 'lamp2', kind: 'lamp', x: -2.6, z: -13, heading: E, fall: N },
  { id: 'lamp3', kind: 'lamp', x: -4.7, z: 3.9, heading: S, fall: W },
  { id: 'lamp4', kind: 'lamp', x: 16.8, z: 3.9, heading: S, fall: W },
  { id: 'treeA', kind: 'tree', x: -2.6, z: -9.6, heading: S, fall: N, variant: 0 },
  { id: 'treeB', kind: 'tree', x: 16.8, z: -13.2, heading: S, fall: E, variant: 1 },
  { id: 'treeC', kind: 'tree', x: -16.7, z: -10.3, heading: S, fall: W, variant: 0 },
  ...signalProps(NODES, EDGES),
];

export const TREES: readonly (readonly [number, number, number, 0 | 1])[] = [
  [-21.5, -19, 0.95, 1], [-18.6, -19.1, 0.8, 0], [-12, -19.1, 0.75, 1], [-4.2, -19.1, 0.8, 0], [3.4, -19.1, 0.75, 1], [8.4, -19, 0.85, 0], [12, -19.1, 0.7, 1], [18.2, -19.1, 0.85, 0], [21.4, -19, 0.95, 1],
  [-21.8, -13.2, 0.8, 0], [-21.9, -6.6, 0.75, 1], [-11.9, -14.1, 0.6, 1], [2.6, -13.2, 0.65, 0], [12, -14, 0.6, 1], [21.9, -13.9, 0.8, 1],
];

/** 道路のひび。うしろの2つは、岸壁のひび */
export const ROAD_SPOTS: readonly (readonly [number, number])[] = [[5.2, -5.7], [-7.6, -4.8], [0.4, -10.6], [-6.8, -16.2], [-12.9, 3.5], [10.6, 3.6]];
export const WALKS: readonly (readonly [number, number, number, number])[] = [
  [-16.5, -2.7, -16.5, 3.5], [-16.5, 3.5, -4.15, 3.6], [-4.15, 3.6, 5.6, 3.6], [5.6, 3.6, 16.5, 3.5], [16.5, 3.5, 16.5, -2.7],
  [-4.15, 3.6, -4.15, -2.8], [-4.15, -2.8, -2.5, -2.7], [5.6, 3.6, 5.6, -2.8], [5.6, -2.8, 2.5, -2.7],
  [-16.5, 3.5, PIER.x, 4.6], [PIER.x, 4.6, PIER.x, 13.1], [16.5, 3.5, 21, 4], [21, 4, 21, 12.6],
];

const BROWN = '#7a4b32', BLACK = '#43363a', GOLD = '#d99a4e';
/** 港の人。0番が、襲来のあとひとりだけ立っている人 */
export const PEOPLE: readonly PersonDef[] = ([
  [-4.15, 3.2, '#ffcf33', '#3f7fd0', BROWN], [-12.6, 3.7, '#ff7d7d', '#4a5d8a', BLACK], [-16.5, 1.2, '#5fb4ff', '#f0f0f0', GOLD], [-17.1, 8.4, '#ffa04d', '#445f90', BLACK],
  [5.6, 0.4, '#8ce09a', '#3f5f9a', BLACK], [9.2, 3.6, '#ff9d3d', '#4a5164', BROWN], [13, 3.6, '#63dcbe', '#8a5a3c', GOLD], [16.5, -0.8, '#b79bff', '#3f7fd0', BROWN],
  [21, 7, '#ffd43b', '#c25a5a', BLACK], [2.6, 3.7, '#ff94b8', '#3f7f6a', BROWN], [-2.5, -7.7, '#6fc3ff', '#f2e6c8', BLACK], [-16.5, -8.4, '#ff9ec4', '#7a5cc0', GOLD], [2.6, -13.7, '#9be37c', '#445f90', BROWN],
] as const).map(([x, z, shirt, pants, hair]) => ({ x, z, shirt, pants, hair }));

/** 海。船は輪を東まわり（手前を西へ、岸ぞいを東へ）に進む */
export const SEA: SeaDef = {
  y: SEA_Y,
  water: [[PIER.x + PIER.half, QUAY, BREAKWATER.x0, 20], [-23, QUAY, PIER.x - PIER.half, 20], [-23, PIER.z1 + 0.2, BREAKWATER.x0, 20], [-23, BREAKWATER.z1 + 0.3, 23, 20]],
  nodes: {
    a: [-10.8, 9.9], b: [-4, 9.4], c: [3.6, 9.4], d: [10, 9.5], e: [14, 11.2], f: [15, 14.6], g: [12, 17.6], h: [3, 18], i: [-5, 18], j: [-11.4, 17.6], k: [-12.6, 13.8],
    // 桟橋の先をまわって、西の入り江へ
    p: [-15.6, 17.4], q: [-20.6, 16.8], r: [-20.9, 12.4],
  },
  edges: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f'], ['f', 'g'], ['g', 'h'], ['h', 'i'], ['i', 'j'], ['j', 'k'], ['k', 'a'], ['j', 'p'], ['p', 'q'], ['q', 'r'], ['b', 'i'], ['c', 'h']],
  ring: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'],
  berths: {
    terminal: { at: [11, 5.85], heading: E, in: ['c'], out: ['e'] },
    fireS: { at: [-11.3, 5.25], heading: E, in: ['k'], out: ['b'] }, fireL: { at: [-6.9, 5.45], heading: E, in: ['a'], out: ['b'] },
    rescueS: { at: [-1.6, 5.25], heading: E, in: ['b'], out: ['c'] }, rescueL: { at: [3.2, 5.4], heading: E, in: ['b'], out: ['d'] },
    craneL: { at: [17.9, 8], heading: N, in: ['e'], out: ['e'] },
    guardS: { at: [-15.3, 6.8], heading: S, in: ['a'], out: ['k'] }, guardL: { at: [-15.1, 11.4], heading: S, in: ['a'], out: ['k'] },
    ferry: { at: [-17.2, 14.95], heading: E, in: ['j', 'p', 'q'], out: ['k'] },
    cove: { at: [-18.8, 8.4], heading: N, in: ['j', 'p', 'q', 'r'], out: ['r', 'q', 'p', 'j'] },
    tip: { at: [18.4, 13.6], heading: S, in: ['e'], out: ['g'] },
  },
  ships: [
    { kind: 'cargo', color: '#e8604f', berth: 'terminal', wait: [16, 22], laps: 1, start: 7 },
    { kind: 'ferry', color: '#4dabf7', berth: 'ferry', wait: [9, 14], laps: 2, start: 2 },
    { kind: 'fishing', color: '#ffd43b', berth: 'cove', wait: [10, 18], laps: 1, start: 5 },
    { kind: 'fishing', color: '#63d2a1', berth: 'tip', wait: [10, 18], laps: 1, start: 9 },
    { kind: 'yacht', color: '#ff9ec4', berth: null, wait: [0, 0], laps: 1, start: 4 },
    { kind: 'tug', color: '#b197fc', berth: null, wait: [0, 0], laps: 1, start: 10 },
  ],
  paradeShips: ['yacht', 'ferry', 'tug'],
  spots: [[-4.2, 7.4], [5.2, 12.2], [-21, 11], [-12.9, 7.7], [-3.4, 15], [11.8, 13.6]],
  rally: [[-4.6, 11.4], [6.6, 11.2], [-4.4, 16], [6.4, 16], [1, 8.3], [-8.5, 15]],
  reach: 7.6,
};

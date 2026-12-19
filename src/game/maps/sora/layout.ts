import { NODE_TRIM, signalProps } from '../roads';
import type { AirDef, NodeDef, PersonDef, PoiDef, PropDef } from '../types';

/**
 * そらタウンの配置データ。+x が東、+z が南（カメラ側）。
 * 北に道路と町、まんなかにターミナルと駐機場、南に誘導路と滑走路。
 * 駐機場のうしろの道（SERVICE）は、空港の働く車だけが通る。
 */
export const TRAY = { halfX: 23, halfZ: 20, tableY: -1.15 };
const ROW_N = -17.2, ROW_S = -6.2, COL = 16.5;
export const SERVICE = 8.3, TAXI = 11.3, RUNWAY = 15.7, STAND = 4.5;
/** 飛行機が滑走路と誘導路を行き来する、東西のはし */
export const LOOP = 20.2;

export const NODES = {
  nw: { x: -COL, z: ROW_N }, n: { x: 0, z: ROW_N, signal: true }, ne: { x: COL, z: ROW_N },
  w: { x: -COL, z: ROW_S }, c: { x: 0, z: ROW_S, signal: true }, e: { x: COL, z: ROW_S },
  sw: { x: -COL, z: SERVICE, service: true }, s: { x: 0, z: SERVICE, service: true }, se: { x: COL, z: SERVICE, service: true },
  wo: { x: -27, z: ROW_N, outside: true }, eo: { x: 27, z: ROW_N, outside: true },
} satisfies Record<string, NodeDef>;
type NodeId = keyof typeof NODES;
export const EDGES: readonly (readonly [NodeId, NodeId])[] = [
  ['nw', 'n'], ['n', 'ne'], ['w', 'c'], ['c', 'e'], ['nw', 'w'], ['n', 'c'], ['ne', 'e'], ['wo', 'nw'], ['ne', 'eo'],
  ['w', 'sw'], ['sw', 's'], ['s', 'se'], ['se', 'e'],
];

/** まんなかの通りの南がわ（西向きの車線）と、北がわ（東向きの車線）から入る車庫 */
const garage = (id: string, lane: readonly [NodeId, NodeId], x: number, z: number, leave = 2.2, rejoin = 2.4): PoiDef => {
  const from = NODES[lane[0]].x, way = Math.sign(NODES[lane[1]].x - from), at = (px: number) => (px - from) * way - NODE_TRIM;
  return { id, kind: 'station', lane, leaveAt: at(x - leave * way), rejoinAt: at(x + rejoin * way), stop: [x, z], stopHeading: z < ROW_S ? Math.PI : 0, exit: 'turntable', wait: [0, 0] };
};
export const LOTS = { fire: [-9.8, -0.7], works: [9.8, -0.7], control: [-7.4, -11.8], rescue: [7.4, -11.8] } as const;
export const POIS: readonly PoiDef[] = [
  garage('fireA', ['c', 'w'], -7.6, -1), garage('fireB', ['c', 'w'], -10.9, -1),
  garage('worksA', ['e', 'c'], 6.6, -1), garage('worksB', ['e', 'c'], 9.1, -1), garage('worksC', ['e', 'c'], 11.6, -1),
  garage('controlA', ['w', 'c'], -10.8, -12.3), garage('controlB', ['w', 'c'], -8.3, -12.3), garage('controlC', ['w', 'c'], -5.8, -12.3),
  garage('rescueA', ['c', 'e'], 5.8, -12.3), garage('rescueB', ['c', 'e'], 9, -12.3),
];

const S = 0, E = Math.PI / 2, N = Math.PI, W = -Math.PI / 2;
export const PROPS: readonly PropDef[] = [
  // ターミナル。3つの棟がつながって、1つの大きな建物に見える
  { id: 'terminalA', kind: 'terminal', x: -3.3, z: -0.9, heading: S, fall: W, variant: 0 },
  { id: 'terminalB', kind: 'terminal', x: 0, z: -0.9, heading: S, fall: N, variant: 1 },
  { id: 'terminalC', kind: 'terminal', x: 3.3, z: -0.9, heading: S, fall: E, variant: 2 },
  // 西：町の家と、管制の設備
  { id: 'houseA', kind: 'house', x: -20.6, z: -13.2, heading: E, fall: W, variant: 1 },
  { id: 'houseB', kind: 'house', x: -20.6, z: -9.2, heading: E, fall: W, variant: 4 },
  { id: 'tower', kind: 'tower', x: -20.6, z: -3.6, heading: E, fall: N },
  { id: 'radar', kind: 'radar', x: -20.7, z: 1.2, heading: E, fall: W },
  // 東：お店、貨物ターミナル、格納庫
  { id: 'shop', kind: 'shop', x: 20.8, z: -13.4, heading: W, fall: S },
  { id: 'cargohall', kind: 'warehouse', x: 20.7, z: -6.9, heading: W, fall: E, variant: 0 },
  { id: 'hangar', kind: 'hangar', x: 20.7, z: 0.7, heading: W, fall: E },
  // 滑走路のあかりと、吹き流し
  { id: 'lightsA', kind: 'runlight', x: -10.2, z: 18.6, heading: S, fall: S },
  { id: 'lightsB', kind: 'runlight', x: 0, z: 18.6, heading: S, fall: S },
  { id: 'lightsC', kind: 'runlight', x: 10.2, z: 18.6, heading: S, fall: S },
  { id: 'windsock', kind: 'windsock', x: -15.6, z: 18.7, heading: S, fall: E },
  // 道ぞい
  { id: 'lamp1', kind: 'lamp', x: -12.6, z: -19.6, heading: S, fall: E },
  { id: 'lamp2', kind: 'lamp', x: 2.7, z: -14, heading: W, fall: N },
  { id: 'lamp3', kind: 'lamp', x: -18.9, z: 4.4, heading: E, fall: S },
  { id: 'lamp4', kind: 'lamp', x: 18.9, z: 5.4, heading: W, fall: S },
  { id: 'treeA', kind: 'tree', x: 13.5, z: -10.4, heading: S, fall: N, variant: 0 },
  { id: 'treeB', kind: 'tree', x: -13.4, z: -14, heading: S, fall: E, variant: 1 },
  { id: 'treeC', kind: 'tree', x: 19, z: -17.2 + 2.9, heading: S, fall: N, variant: 0 },
  ...signalProps(NODES, EDGES),
];

export const TREES: readonly (readonly [number, number, number, 0 | 1])[] = [
  [-21.8, -18.9, 0.8, 1], [-18, -19.7, 0.6, 0], [-7.6, -19.7, 0.6, 1], [-3, -19.7, 0.55, 0], [4.4, -19.7, 0.6, 1], [9.4, -19.7, 0.55, 0], [13.4, -19.7, 0.6, 1], [21.8, -18.9, 0.85, 0],
  [-13.2, -9.4, 0.65, 0], [2.6, -9.6, 0.55, 1], [13.6, -13.6, 0.7, 1], [-2.7, -13.6, 0.55, 0], [-22.2, -6.2, 0.6, 1], [-21.9, 6.4, 0.75, 0], [21.9, 5.6, 0.8, 1], [22, 18.3, 0.7, 0], [-21.8, 18.4, 0.75, 1], [18.6, 18.9, 0.55, 1],
];

/** 0〜2: 滑走路 / 3〜4: 誘導路 / 5〜7: 町の道路 */
export const ROAD_SPOTS: readonly (readonly [number, number])[] = [[-8.4, 15.5], [0.6, 16], [8.2, 15.6], [-6.4, 11.4], [7, 11.2], [6.2, -6.7], [-7.6, -5.8], [0.4, -11.7]];
/** 0〜3: 滑走路の上 / 4〜7: 荷物が散らばる場所（はこぶ通り道と、駐機場のはし） */
export const SPOTS: readonly (readonly [number, number])[] = [[-4, 15.9], [4.6, 15.4], [-12.6, 15.6], [12.4, 15.8], [19.3, 4.1], [-18.9, 7.4], [13.4, -8.9], [-13.3, -11.9]];

/** ターミナルの前の、ならんで歩ける道 */
export const WALKS: readonly (readonly [number, number, number, number])[] = [[-14, -3.7, -14, 2.5], [14, -3.7, 14, 2.5], [-14, 2.5, -5.4, 2.5], [-5.4, 2.5, 0, 2.5], [0, 2.5, 5.4, 2.5], [5.4, 2.5, 14, 2.5]];
/** 仕事のときだけ通る、駐機場から滑走路のわきへの道 */
export const DUTY: readonly (readonly [number, number, number, number])[] = [
  [-5.4, 2.5, -5.4, 13.3], [5.4, 2.5, 5.4, 13.3], [-14.6, 13.3, -5.4, 13.3], [-5.4, 13.3, 5.4, 13.3], [5.4, 13.3, 14.6, 13.3], [14, 2.5, 18.9, 3], [-14, 2.5, -18.9, 3], [-18.9, 3, -18.9, 18.8], [18.9, 3, 18.9, 18.8], [-18.9, 18.8, 18.9, 18.8],
];

const BROWN = '#7a4b32', BLACK = '#43363a', GOLD = '#d99a4e';
/** 空港の人。0番が、襲来のあとひとりだけ立っている人 */
export const PEOPLE: readonly PersonDef[] = ([
  [0, 2.5, '#3f7fd0', '#2f4a7a', BROWN], [-5.4, 2.5, '#ff9d3d', '#4a5d8a', BLACK], [5.4, 2.5, '#ffcf33', '#445f90', GOLD], [-14, 1, '#5fb4ff', '#f0f0f0', BLACK],
  [14, 1.4, '#8ce09a', '#3f5f9a', BLACK], [-2.5, -3.7, '#ff94b8', '#7a5cc0', GOLD], [2.5, -3.7, '#63dcbe', '#8a5a3c', BROWN], [19, -3.7, '#ff9d3d', '#4a5164', BROWN],
  [-19, -6.6, '#b79bff', '#3f7fd0', BLACK], [-14, -14.7, '#ff7d7d', '#f2e6c8', GOLD], [2.5, -14.7, '#6fc3ff', '#c25a5a', BLACK], [14, -8.7, '#ffd43b', '#3f7f6a', BROWN], [-11, 2.5, '#9be37c', '#445f90', GOLD],
] as const).map(([x, z, shirt, pants, hair]) => ({ x, z, shirt, pants, hair }));

const D = 14, HIGH = 12.4;
/** 飛行機は、滑走路を西へ、誘導路を東へ。いつも同じ向きにまわる */
export const AIR: AirDef = {
  runway: [-21, RUNWAY - 2, 21, RUNWAY + 2], taxi: TAXI,
  stands: [
    { at: [-2.7, STAND], heading: N, size: 'L' }, { at: [2.7, STAND], heading: N, size: 'L' }, { at: [-8.1, STAND], heading: N, size: 'L' },
    { at: [8.1, STAND], heading: N, size: 'L' }, { at: [12.6, STAND], heading: N, size: 'S' }, { at: [-12.6, STAND], heading: N, size: 'S' },
  ],
  push: [[0, SERVICE], [-0.8, TAXI - 0.4], [-3.4, TAXI], [-5, TAXI]],
  pull: [[-4.6, TAXI], [-1, TAXI - 0.1], [0, TAXI - 2.4], [0, SERVICE - 1.4]],
  // 東の小さな駐機場（x=12.6）へ入る機が、待っている機のうしろを通れるところ
  hold: [17.2, 0, TAXI],
  climb: [
    [17.2, 0, TAXI], [19.2, 0, TAXI + 0.1], [LOOP, 0, 13.5], [18.9, 0, RUNWAY], [15, 0, RUNWAY], [2, 0, RUNWAY], [-4, 0, RUNWAY], [-13, 2.6, RUNWAY],
    [-23, 6, 15.4], [-32, 9, 12], [-35, 11.2, 4], [-30, HIGH, -5], [-20, HIGH, -7.5], [D, HIGH, -7.5],
  ],
  rejoin: 8, gate: 35,
  approach: [
    [D, HIGH, -7.5], [26, 12.2, -7], [35.5, 11, -1], [38, 9, 8], [35, 7.2, 14.5], [28, 5, RUNWAY], [19.5, 2.1, RUNWAY], [11, 0, RUNWAY], [5, 0, RUNWAY],
    [-12, 0, RUNWAY], [-17, 0, RUNWAY], [-LOOP, 0, 15], [-LOOP, 0, 12.3], [-18.6, 0, TAXI],
  ],
  wait: [[D, HIGH, -7.5], [22, HIGH, -9], [25, HIGH, -13], [20, HIGH, -16.5], [-14, HIGH, -16.5], [-21, HIGH, -13], [-18, HIGH, -8.6], [-9, HIGH, -7.5], [D, HIGH, -7.5]],
  inbound: [[80, 20, -34], [58, 14, -18], [43, 10, 2]],
  away: [[-60, 18, -30], [-84, 24, -62]],
  planes: [
    { kind: 'jet', color: '#4dabf7', wait: [15, 22] }, { kind: 'jumbo', color: '#ff8a5c', wait: [18, 26] }, { kind: 'freighter', color: '#63c7a0', wait: [18, 26] },
    { kind: 'jet', color: '#ff9ec4', wait: [15, 22] }, { kind: 'prop', color: '#ffd43b', wait: [12, 18] },
  ],
  show: {
    team: [{ kind: 'stunt', color: '#ff6b6b' }, { kind: 'stunt', color: '#ffd43b' }, { kind: 'stunt', color: '#4dabf7' }, { kind: 'stunt', color: '#69db7c' }, { kind: 'stunt', color: '#ff9ec4' }],
    route: [[-50, 13, -10], [-30, 11.5, -6], [40, 11, 2], [54, 11, 4], [56, 10.5, 12], [44, 9, 11], [22, 7, 9], [-30, 7, 7], [-52, 9, 4], [-56, 11, -6], [-40, 12, -8], [0, 11, -4], [44, 13, 4], [66, 16, 8]],
    loop: { x: 2, r: 3.7 }, ring: [0, 9.2, 0, 22, 11],
  },
  closes: { runway: { road: [0, 1, 2], spot: [0, 1, 2, 3] }, taxi: { road: [3, 4], spot: [] } },
  control: ['tower', 'radar', 'lightsA', 'lightsB', 'lightsC'],
};

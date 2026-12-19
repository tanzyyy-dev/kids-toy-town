import { NODE_TRIM, signalProps } from '../roads';
import type { NodeDef, PersonDef, PoiDef, PropDef, RailPoint, RailwayDef, RopewayDef } from '../types';

/**
 * やまタウンの配置データ。+x が東、+z が南（カメラ側）。
 * 北西に大きな山とみずうみ、北東に高台、南にふもとの町。線路は、町を囲む大きな輪。
 */
export const TRAY = { halfX: 23, halfZ: 20, tableY: -1.15 };
const HILL = -12.6, MAIN = -0.7, FOOT = 8, WEST = -20, MID = 3.3, EAST = 17.6;
/** 線路の、西の縦の線と、東の縦の線 */
export const RAIL_W = -9.8, RAIL_E = 21.4;
/** 高台の高さ */
export const TOP = 1.3;

// ───────── 地形 ─────────
const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 大きな山。だ円のすそと、てっぺんの高さ */
export const MOUNT = { x: -14.5, z: -15, rx: 8, rz: 5.5, h: 8.4, /** とがった頂上の、足す高さ */ tip: 1.9 };
export const mountY = (x: number, z: number) => { const e = Math.hypot((x - MOUNT.x) / MOUNT.rx, (z - MOUNT.z) / MOUNT.rz); return e >= 1 ? 0 : MOUNT.h * (1 - e) ** 0.75 + MOUNT.tip * Math.max(0, 1 - e / 0.4) ** 1.4; };
/** 高台の西のはし（みずうみの岸） */
export const CLIFF_X = -2.2;
/** 高台へ上る坂。道路と線路の下は、ゆるやかに上る */
const slope = (z: number) => TOP * ease(-3.6, -10, z);
/** 高台。坂のところ以外は、急ながけ */
export const hillY = (x: number, z: number) => {
  const ramp = Math.max(ease(0.35, 0.6, x) * ease(5.95, 5.7, x), ease(15, 15.25, x)), cliff = TOP * ease(-9.4, -9.95, z) * ease(CLIFF_X - 0.3, CLIFF_X + 0.3, x);
  return cliff + (slope(z) - cliff) * ramp * ease(-0.2, 0, x);
};
export const ground = (x: number, z: number) => {
  // 台の北がわ（山のうしろ）は、テーブルの上
  const off = TRAY.tableY * ease(-TRAY.halfZ, -TRAY.halfZ - 1.4, z);
  return Math.max(hillY(x, Math.max(z, -TRAY.halfZ)) * ease(-TRAY.halfZ - 1.4, -TRAY.halfZ, z) + off, mountY(x, z));
};

// ───────── 道路 ─────────
export const NODES = {
  n: { x: MID, z: HILL }, ne: { x: EAST, z: HILL },
  w: { x: WEST, z: MAIN }, c: { x: MID, z: MAIN, signal: true }, e: { x: EAST, z: MAIN },
  sw: { x: WEST, z: FOOT }, s: { x: MID, z: FOOT }, se: { x: EAST, z: FOOT },
  wo: { x: -27, z: MAIN, outside: true }, eo: { x: 27, z: MAIN, outside: true },
} satisfies Record<string, NodeDef>;
type NodeId = keyof typeof NODES;
export const EDGES: readonly (readonly [NodeId, NodeId])[] = [
  ['n', 'ne'], ['n', 'c'], ['ne', 'e'], ['w', 'c'], ['c', 'e'], ['w', 'sw'], ['sw', 's'], ['s', 'se'], ['se', 'e'], ['s', 'c'], ['wo', 'w'], ['e', 'eo'],
];

/** まんなかの通りの北がわ（東向きの車線）から入る車庫 */
const garage = (id: string, lane: readonly [NodeId, NodeId], x: number): PoiDef => {
  const at = (px: number) => px - NODES[lane[0]].x - NODE_TRIM;
  return { id, kind: 'station', lane, leaveAt: at(x - 2.2), rejoinAt: at(x + 2.4), stop: [x, -6.8], stopHeading: Math.PI, exit: 'turntable', wait: [0, 0] };
};
export const LOTS = { fire: [-15.6, -6.3], works: [-4.3, -6.3], rescue: [10.4, -6.3], railway: [-1.9, 13.6] } as const;
export const POIS: readonly PoiDef[] = [
  garage('fireA', ['w', 'c'], -15), garage('fireB', ['w', 'c'], -12.4),
  garage('worksA', ['w', 'c'], -6.9), garage('worksB', ['w', 'c'], -4.5), garage('worksC', ['w', 'c'], -2.1),
  garage('rescueA', ['c', 'e'], 8.8), garage('rescueB', ['c', 'e'], 12),
];

// ───────── 線路 ─────────
const flat = (pts: readonly (readonly [number, number])[], y = 0): RailPoint[] => pts.map(([x, z]) => [x, y, z] as const);
/** ふもと駅の2本の線 / やまの駅の2本の線 / 車庫から東へ行く線 */
const A0 = 19, A1 = 17.4, B0 = -18.9, B1 = -17.2, YARD = 13.4, BRIDGE_Z = -18;
/** 車庫の3本の線 */
export const BAYS = [12.2, 13.9, 15.6] as const;
const bay = (z: number) => ({ out: [flat([[-0.1, z], [RAIL_W, z]]), flat([[-3.7, z], [0.6, z], [5, YARD], [RAIL_E, YARD]])] as const });
export const RAILWAY: RailwayDef = {
  stations: [
    { tracks: [flat([[RAIL_E, A0], [3.5, A0]]), flat([[RAIL_E, A1], [3.5, A1]])], stop: [[5.2, A0], [5.2, A1]] },
    { tracks: [flat([[2.5, B0], [RAIL_E, B0]], TOP), flat([[2.5, B1], [RAIL_E, B1]], TOP)], stop: [[14.2, B0], [14.2, B1]] },
  ],
  sections: [
    // ふもと → 2つの踏切 → トンネル → 鉄橋 → やまの駅
    [[-0.5, 0, 18.2], [RAIL_W, 0, 18.2], [RAIL_W, 0, -7], [RAIL_W, 0.25, -12.4], [-14.6, 0.7, -12.4], [-14.6, 1.1, BRIDGE_Z], [-8.4, TOP, BRIDGE_Z], [-1.4, TOP, BRIDGE_Z]],
    // やまの駅 → 坂をおりる → 東の踏切 → ふもと
    [[RAIL_E, TOP, -12.6], ...[-10, -9.2, -8.4, -7.6, -6.8, -6, -5.2, -4.4, -3.6].map((z): RailPoint => [RAIL_E, slope(z), z]), [RAIL_E, 0, 12.4]],
  ],
  trains: [{ kind: 'passenger' }, { kind: 'freight' }],
  bays: BAYS.map(bay),
  crossings: [{ at: [RAIL_W, MAIN], road: 'x' }, { at: [RAIL_W, FOOT], road: 'x' }, { at: [RAIL_E, MAIN], road: 'x' }],
  // 東の線は、ひび1つだけで止まる。はじめての「なおす」で、すぐに列車が走りだす
  closes: [{ road: [1, 2], props: ['bridge', 'gateM1', 'gateM2', 'gateF1', 'gateF2', 'stationA', 'stationB'] }, { road: [0], props: [] }],
  // 汽車が、ちょうどトンネルに入っていくところ。うしろは踏切にかからない
  opening: { train: 1, at: [RAIL_W, -12.4] },
  rally: [[RAIL_W, 3.7], [RAIL_E, 3.6]],
};
export const ROPEWAY: RopewayDef = { low: [-1, TOP + 2.7, -12.3], high: [-12.4, 9.3, -15.2], gap: 1.5, ride: 13, dwell: 4, prop: 'ropeway' };

// ───────── 倒れることがあるもの ─────────
const S = 0, E = Math.PI / 2, N = Math.PI, W = -Math.PI / 2;
/** 踏切の、道路の両がわの遮断機。variant は crossings の番号 */
const gates = (id: string, n: number, z: number): PropDef[] => [
  { id: `${id}1`, kind: 'gate', x: RAIL_W - 2, z: z - 2.2, heading: W, fall: W, variant: n }, { id: `${id}2`, kind: 'gate', x: RAIL_W + 2, z: z + 2.2, heading: E, fall: E, variant: n },
];
export const PROPS: readonly PropDef[] = [
  { id: 'bridge', kind: 'bridge', x: -5, z: BRIDGE_Z, heading: S, fall: S, stand: [-1.4, -16.2] },
  { id: 'stationA', kind: 'station', x: 10.4, z: 15.4, heading: N, fall: N, variant: 0 },
  { id: 'stationB', kind: 'station', x: 9.4, z: -15.8, heading: S, fall: S, variant: 1 },
  ...gates('gateM', 0, MAIN), ...gates('gateF', 1, FOOT),
  { id: 'ropeway', kind: 'ropeway', x: -1, z: -12.3, heading: E, fall: E, stand: [0.9, -12.3] },
  // ふもとの町
  { id: 'houseA', kind: 'house', x: -15.9, z: 3.6, heading: S, fall: E, variant: 1 },
  { id: 'houseB', kind: 'house', x: -6.2, z: 3.6, heading: S, fall: E, variant: 4 },
  { id: 'houseC', kind: 'house', x: 7.6, z: 3.6, heading: S, fall: E, variant: 2 },
  { id: 'shop', kind: 'shop', x: 13.4, z: 3.6, heading: S, fall: W },
  // 南西の森
  { id: 'hut', kind: 'hut', x: -15.2, z: 14.4, heading: E, fall: W },
  { id: 'lookout', kind: 'lookout', x: -19.8, z: 17, heading: E, fall: N },
  { id: 'lamp1', kind: 'lamp', x: 0.4, z: 5.2, heading: S, fall: W },
  { id: 'lamp2', kind: 'lamp', x: 6.4, z: -10.5, heading: S, fall: E },
  { id: 'lamp3', kind: 'lamp', x: 15.6, z: 11.5, heading: S, fall: S },
  { id: 'treeA', kind: 'tree', x: -12.6, z: 11.6, heading: S, fall: W, variant: 1 },
  { id: 'treeB', kind: 'tree', x: -19.2, z: 12, heading: S, fall: N, variant: 1 },
  { id: 'treeC', kind: 'tree', x: -2.2, z: 4.2, heading: S, fall: W, variant: 0 },
  { id: 'treeD', kind: 'tree', x: 13.4, z: -10.6, heading: S, fall: W, variant: 1 },
  ...signalProps(NODES, EDGES),
];

export const TREES: readonly (readonly [number, number, number, 0 | 1])[] = [
  [-22.1, -5.4, 0.8, 1], [-21.6, -8.2, 0.95, 1], [-22.2, 3.6, 0.7, 1], [-22, 11.6, 0.8, 1], [-12.4, 18.6, 0.8, 1], [-16.8, 18.8, 0.9, 1], [-22, 19, 0.75, 1], [-12.1, 15.6, 0.6, 0], [-18.4, 14.9, 0.7, 1], [-6, 19.4, 0.5, 0],
  [-12.2, 3.4, 0.6, 0], [10.4, 3.2, 0.55, 0], [16.4, 11.9, 0.5, 0], [6.9, 12, 0.5, 1], [9, -10.4, 0.5, 1], [19.4, -14.6, 0.6, 1], [0, -16.4, 0.55, 1], [-1.6, -10.4, 0.5, 1], [22.4, -15, 0.45, 1], [19.3, 4.4, 0.45, 0],
];

/** 0: 東の線路 / 1〜2: 西の線路 / 3〜6: 道路 */
export const ROAD_SPOTS: readonly (readonly [number, number])[] = [[RAIL_E, 4.2], [RAIL_W, -5.6], [RAIL_W, 3.7], [10.6, 8.5], [-4.6, -1.1], [10.8, -13], [3.8, -6.4]];
/** 0〜4: 落ちてきた岩 / 5〜8: 山で動けなくなった人 */
export const SPOTS: readonly (readonly [number, number])[] = [[-15.4, 0.3], [2.4, -8.2], [12.6, 0.3], [-4.4, 8.9], [17, -6.8], [-18.4, 16.2], [-13, 13.2], [-1.4, -14.9], [18.9, 11.9]];

/** 山のさんぽ道と、ふもと駅のホーム */
export const WALKS: readonly (readonly [number, number, number, number])[] = [
  [WEST + 2.5, FOOT + 2.5, -17.2, 13.6], [-17.2, 13.6, -17.6, 16.9], [-17.2, 13.6, -13.4, 16.6],
  [EAST - 2.5, FOOT + 2.5, EAST - 2.5, 15.2], [EAST - 2.5, 15.2, 5.6, 15.2],
];
/** 仕事のときだけ通る道。橋と、線路のわき */
export const DUTY: readonly (readonly [number, number, number, number])[] = [[MID - 2.5, HILL - 2.5, -1.4, -16.2]];

const BROWN = '#7a4b32', BLACK = '#43363a', GOLD = '#d99a4e';
/** 町の人と、山にあそびに来た人。0番が、襲来のあとひとりだけ立っている人 */
export const PEOPLE: readonly PersonDef[] = ([
  [5.8, 5.5, '#3f7fd0', '#2f4a7a', BROWN], [8, 15.2, '#ff9d3d', '#4a5d8a', BLACK], [12.6, 15.2, '#ffcf33', '#445f90', GOLD], [5.8, -15.1, '#5fb4ff', '#f0f0f0', BLACK],
  [12.6, -15.1, '#8ce09a', '#3f5f9a', BLACK], [-2.5, 1.8, '#ff94b8', '#7a5cc0', GOLD], [0.8, -10.1, '#63dcbe', '#8a5a3c', BROWN], [15.1, 1.8, '#ff9d3d', '#4a5164', BROWN],
  [-17.4, 16, '#b79bff', '#3f7fd0', BLACK], [-14.6, 15.6, '#ff7d7d', '#f2e6c8', GOLD], [-14.5, 5.5, '#6fc3ff', '#c25a5a', BLACK], [15.1, 10.5, '#ffd43b', '#3f7f6a', BROWN], [-3.4, 10.5, '#9be37c', '#445f90', GOLD],
] as const).map(([x, z, shirt, pants, hair]) => ({ x, z, shirt, pants, hair }));

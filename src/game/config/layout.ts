/**
 * いま遊んでいるマップの配置。道路や交通などの共通の処理は、マップを直接見ずにここから読む。
 * マップを切り替えると、中身が入れ替わる（maps/index.ts の activateMap）。
 */
import { MAP, perMap } from '../maps';
import type { MapDef, NodeDef } from '../maps/types';

export type { NodeDef, PoiDef, PropDef } from '../maps/types';
export { NODE_TRIM, ROAD_HALF } from '../maps/roads';
export type NodeId = string;
export let NODES: Record<NodeId, NodeDef>, EDGES: MapDef['edges'], POIS: MapDef['pois'], PROPS: MapDef['props'], TRAY: MapDef['tray'], TREES: MapDef['trees'];
perMap(() => { NODES = MAP.nodes; EDGES = MAP.edges; POIS = MAP.pois; PROPS = MAP.props; TRAY = MAP.tray; TREES = MAP.trees; });
export const nodeDef = (id: NodeId): NodeDef => {
  const n = NODES[id];
  if (!n) throw new Error(`no node ${id}`);
  return n;
};

/** 地面の高さ。坂のないマップでは、いつも0 */
export const groundY = (x: number, z: number) => MAP.ground?.(x, z) ?? 0;

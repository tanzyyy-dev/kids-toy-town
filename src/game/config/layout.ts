/**
 * いま遊んでいるマップの配置。道路や交通などの共通の処理は、マップを直接見ずにここから読む。
 * 線路・飾り・池などの景色は、マップ専用の描画（world/Landmarks.tsx）だけが使う。
 */
import { MAP } from '../maps';
import type { NodeDef } from '../maps/types';

export type { NodeDef, PoiDef, PropDef } from '../maps/types';
export { DUCKS, NODE_TRIM, RAIL, ROAD_HALF, TRAY, TREES } from '../maps/kotokoto/layout';
export type NodeId = string;
export const NODES: Record<NodeId, NodeDef> = MAP.nodes;
export const nodeDef = (id: NodeId): NodeDef => {
  const n = NODES[id];
  if (!n) throw new Error(`no node ${id}`);
  return n;
};
export const EDGES = MAP.edges;
export const POIS = MAP.pois;
export const PROPS = MAP.props;

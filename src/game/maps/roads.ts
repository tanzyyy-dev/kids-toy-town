import type { NodeDef, PropDef } from './types';

/** どのマップでも同じ、道路の寸法と、道路から決まる配置 */
export const ROAD_HALF = 1.95;
/** 交差点の中心から停止線まで */
export const NODE_TRIM = 2.7;

/** 信号機は道路データから自動で置く（進入車線の左手前） */
export function signalProps(nodes: Record<string, NodeDef>, edges: readonly (readonly [string, string])[]): PropDef[] {
  return Object.keys(nodes).filter((n) => nodes[n]!.signal).flatMap((node) =>
    edges.filter((e) => e.includes(node)).map(([a, b]) => {
      const from = a === node ? b : a, n = nodes[node]!, f = nodes[from]!;
      const len = Math.hypot(n.x - f.x, n.z - f.z), d = { x: (n.x - f.x) / len, z: (n.z - f.z) / len }, r = ROAD_HALF + 0.5;
      return {
        id: `signal-${node}-${from}`, kind: 'signal', node, from,
        x: n.x - d.x * r + d.z * r, z: n.z - d.z * r - d.x * r,
        heading: Math.atan2(-d.x, -d.z), fall: Math.atan2(d.z - d.x, -d.x - d.z),
      } satisfies PropDef;
    }));
}

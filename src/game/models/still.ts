import * as THREE from 'three';
import type { VehicleKind } from '../config/vehicles';
import { plastic } from './materials';
import { vehicleModel, wheelGeometry } from './vehicles';

/** 動かない絵（施設の絵・マップ選択の絵）のための組み立て */
export const mesh = (g: THREE.BufferGeometry, p: readonly number[] = [0, 0, 0]) => { const m = new THREE.Mesh(g, plastic); m.position.set(p[0]!, p[1]!, p[2]!); return m; };
const PARENT: Record<string, string> = { boom: 'turret', tip: 'boom', hook: 'boom', arm: 'boom', bucket: 'arm' };

export function car(kind: VehicleKind, color = '#ffffff') {
  const v = vehicleModel(kind, color), g = new THREE.Group(), made: Record<string, THREE.Mesh> = {};
  g.add(mesh(v.body));
  for (const [x, y, z, r] of v.wheels) { const w = mesh(wheelGeometry(), [x, y, z]); w.scale.setScalar(r); g.add(w); }
  for (const [n, p] of Object.entries(v.parts)) made[n] = mesh(p.geo, p.pivot);
  for (const [n, m] of Object.entries(made)) (made[PARENT[n] ?? ''] ?? g).add(m);
  if (kind === 'excavator') { made.boom!.rotation.x = -0.85; made.arm!.rotation.x = 1.9; made.bucket!.rotation.x = 0.5; }
  else if (made.boom) made.boom.rotation.x = -0.45;
  if (made.lift) { made.lift.position.y = 1.5; made.scissor!.scale.y = 0.7; }
  if (made.hook) { made.hook.rotation.x = 0.45; made.hook.scale.y = 0.7; }
  if (made.tip) made.tip.position.z = 0.9;
  return g;
}

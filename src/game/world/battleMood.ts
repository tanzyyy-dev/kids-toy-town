import type * as THREE from 'three';
import { bossGlow, bossMetal } from '../models/materials';
import type { ToyTownSim } from '../sim';
import { clamp01, damp } from '../../utils/math';

/**
 * 再戦での、ボスのからだの反応。どのボスにも同じように足す。
 * 当たるとのけぞって白く光り、弱ってくると、あとずさりしてふるえる。
 * 返す値は、口をあけて「うわっ」の顔をするか。
 */
export function reactBoss(sim: ToyTownSim, root: THREE.Object3D, memo: { weak?: number }, dt: number): boolean {
  const e = sim.encounter, b = e?.boss;
  bossMetal.k.value = e?.metal ? 1 : 0; bossMetal.t.value = sim.time;
  if (!e || !b) { bossGlow.value = 0; return false; }
  const t = sim.time, fight = e.kind === 'battle' && !e.surrendered, f = b.flinch, hold = e.finishing ? 1 : 0;
  const weak = (memo.weak = damp(memo.weak ?? 0, fight && b.act !== 'walk' ? clamp01((e.power - 0.5) / 0.4) : 0, 3, dt));
  const back = f * 0.5 + weak * 0.8, shake = weak * 0.035 + f * 0.07 + hold * 0.06;
  root.rotation.order = 'YXZ';
  root.position.x += -Math.sin(b.heading) * back + Math.sin(t * 43) * shake; root.position.z += -Math.cos(b.heading) * back;
  root.rotation.x = -f * 0.19 - weak * 0.05; root.rotation.z = Math.sin(t * 31) * (f * 0.05 + weak * 0.012);
  // 点滅させない。当たったときに、ふわっと明るくなって戻る
  bossGlow.value = Math.min(0.42, f * 0.3);
  return fight && (f > 0.3 || hold > 0);
}

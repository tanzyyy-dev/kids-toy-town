import type { BossDef, MapDef } from '../../maps/types';

/**
 * メタルボス。まれに来る、ぴかぴかの強いボス。体も動きも撃ち合いも、いつものボスと同じものを使い、数字だけを変える。
 */
/** 同じ物を、二度こわさないための目印。人や道の番号は、種類ごとに別のもの */
export const targetKey = (kind: string, target: string) => (/^\d+$/.test(target) ? `${kind}|${target}` : target);

/** 壊れるもの。初回と終わりの襲来で壊れるものを、全部あわせる。どれも、いつもの直し方で直せる */
export function metalWreck(def: MapDef): string[] {
  const seen = new Set<string>();
  return [...def.sessionWreck, ...def.wreck].filter((w) => { const [k, t] = w.split('|') as [string, string], key = targetKey(k, t); return !seen.has(key) && !!seen.add(key); });
}

/** 再戦の長さは、いつもの約2倍。いたずらの回数は同じで、間をあける。反撃は多め */
export function metalBoss(def: BossDef): BossDef {
  const b = def.battle;
  return { ...def, battle: { ...b, passive: b.passive * 2.1, minTime: b.minTime * 2, perAttack: b.perAttack / 2.1, perSolved: b.perSolved / 2.1, waves: b.waves.map((w) => w * 2 + 6), counter: { ...b.counter, orbs: b.counter.orbs + 2 } } };
}

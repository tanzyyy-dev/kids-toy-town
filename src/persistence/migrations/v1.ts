import { DEFAULT_MAP, facilityDef, MAPS } from '../../game/maps';

/** v1 の車両パワーアップと、当時の価格 */
const OLD_PRICE = {
  car_bus: 50, car_icecream: 50, park_playground: 50, fire_ladder: 100, site_excavator: 100, site_crane: 150, fire_heli: 200, park_ferris: 300,
} as const;
type OldId = keyof typeof OLD_PRICE;
/** 施設のレベルに読み替えるもの */
const TO_FACILITY: Partial<Record<OldId, readonly [string, number]>> = {
  fire_ladder: ['fire', 2], fire_heli: ['fire', 3], site_excavator: ['works', 2], site_crane: ['works', 3],
};
/** 施設にあたるものがなく、街にそのまま残すもの */
const TO_GIFT: Partial<Record<OldId, string>> = { car_bus: 'bus', car_icecream: 'icecream', park_playground: 'castle', park_ferris: 'ferris' };

export interface V1Result { facilities: Record<string, number>; gifts: string[]; refund: number }

/**
 * v1 → v2。払ったコインが無駄にならないように、新しい施設の値段との差額を返す。
 * 入力だけから決まり、結果は version 2 として保存されるので、二度は返らない。
 */
export function migrateUpgrades(list: unknown): V1Result {
  const owned = Array.isArray(list) ? [...new Set(list)].filter((u): u is OldId => typeof u === 'string' && Object.hasOwn(OLD_PRICE, u)) : [];
  const facilities: Record<string, number> = {}, paid: Record<string, number> = {}, gifts: string[] = [];
  for (const id of owned) {
    const f = TO_FACILITY[id];
    if (f) {
      facilities[f[0]] = Math.max(facilities[f[0]] ?? 0, f[1]);
      paid[f[0]] = (paid[f[0]] ?? 0) + OLD_PRICE[id];
    } else gifts.push(TO_GIFT[id]!);
  }
  let refund = 0;
  for (const [id, level] of Object.entries(facilities)) {
    const worth = facilityDef(id, MAPS[DEFAULT_MAP]).levels.slice(0, level).reduce((a, l) => a + l.price, 0);
    refund += Math.max(0, paid[id]! - worth);
  }
  return { facilities, gifts, refund };
}

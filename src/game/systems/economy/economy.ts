import { mapOf, type MapSave, type SaveData } from '../../../persistence/save';
import { BALANCE } from '../../config/balance';
import { facilityDef, MAPS } from '../../maps';
import { claimKey } from '../incidents/incidents';
import type { IncidentKind } from '../../maps/types';

/** コインの出入りは、すべてこのファイルの関数を通す。 */
export function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * 1日1回のコイン付与。付与したコイン数を返す（0なら付与なし）。
 * 記録が未来の日付（端末の時計を戻したとき）は、付与せず今日に直す。翌日からまた受け取れる。
 */
export function grantDaily(save: SaveData, now: Date): { save: SaveData; granted: number } {
  const today = localDate(now);
  if (save.lastGrant === today) return { save, granted: 0 };
  if (save.lastGrant && save.lastGrant > today) return { save: { ...save, lastGrant: today }, granted: 0 };
  const granted = save.lastGrant === null ? BALANCE.economy.initialCoins : BALANCE.economy.dailyCoins;
  return { save: { ...save, coins: save.coins + granted, lastGrant: today }, granted };
}

export const withMap = (save: SaveData, patch: Partial<MapSave>): SaveData =>
  ({ ...save, maps: { ...save.maps, [save.mapId]: { ...mapOf(save), ...patch } } });

/** 目印1つにつき、1回だけコインを渡す。番号は増える一方なので、古いものから忘れてよい */
export function grantOnce(save: SaveData, id: string, amount: number): { save: SaveData; paid: number } {
  const m = mapOf(save), key = claimKey(id);
  if (m.rewarded.includes(key)) return { save, paid: 0 };
  return { paid: amount, save: withMap({ ...save, coins: save.coins + amount }, { rewarded: [...m.rewarded, key].slice(-240) }) };
}
/** 渡しそびれていたコインを、まとめて渡す */
export function settleDue(save: SaveData): { save: SaveData; paid: number } {
  let s = save, paid = 0;
  for (const [id, n] of mapOf(save).due) { const r = grantOnce(s, id, n); s = r.save; paid += r.paid; }
  return { save: mapOf(save).due.length ? withMap(s, { due: [] }) : save, paid };
}
/** 事件1件ぶんの報酬。同じ事件には二度渡さない。 */
export function rewardIncident(save: SaveData, id: string, amount: number): { save: SaveData; paid: number } {
  const { save: next, paid } = grantOnce(save, id, amount);
  if (!paid) return { save, paid };
  const m = mapOf(next);
  const person = !!MAPS[save.mapId]!.incidents[id.split('|')[2] as IncidentKind]?.person;
  return {
    paid,
    save: withMap(next, {
      open: m.open.filter((o) => o !== id),
      stats: { ...m.stats, rescued: m.stats.rescued + (person ? 1 : 0), repaired: m.stats.repaired + (person ? 0 : 1) },
    }),
  };
}

export const levelOf = (save: SaveData, id: string) => mapOf(save).facilities[id] ?? 0;
/** 次のレベルの値段。最大なら null */
export const nextPrice = (id: string, level: number, mapId?: string) => facilityDef(id, mapId ? MAPS[mapId] : undefined).levels[level]?.price ?? null;

export type PurchaseResult = { ok: true; save: SaveData; level: number } | { ok: false; reason: 'max' | 'coins' };
export function buyLevel(save: SaveData, id: string): PurchaseResult {
  const level = levelOf(save, id), price = nextPrice(id, level, save.mapId), m = mapOf(save);
  if (price === null) return { ok: false, reason: 'max' };
  if (save.coins < price) return { ok: false, reason: 'coins' };
  return {
    ok: true, level: level + 1,
    save: withMap({ ...save, coins: save.coins - price }, { facilities: { ...m.facilities, [id]: level + 1 }, stats: { ...m.stats, built: m.stats.built + 1 } }),
  };
}

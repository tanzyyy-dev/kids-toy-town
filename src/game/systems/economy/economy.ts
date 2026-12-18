import type { SaveData } from '../../../persistence/save';
import { BALANCE } from '../../config/balance';
import { getUpgrade, type UpgradeId } from '../../config/upgrades';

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

export type PurchaseResult = { ok: true; save: SaveData } | { ok: false; reason: 'owned' | 'coins' };
export function purchase(save: SaveData, id: UpgradeId): PurchaseResult {
  if (save.upgrades.includes(id)) return { ok: false, reason: 'owned' };
  const { price } = getUpgrade(id);
  if (save.coins < price) return { ok: false, reason: 'coins' };
  return { ok: true, save: { ...save, coins: save.coins - price, upgrades: [...save.upgrades, id] } };
}

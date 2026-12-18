import { BALANCE } from '../game/config/balance';
import { isUpgradeId, type UpgradeId } from '../game/config/upgrades';

export const SAVE_KEY = 'kotokoto-town:save';
export const SAVE_VERSION = 1;

export interface SoundSettings { muted: boolean; bgm: number; se: number }
export interface SaveData {
  version: number;
  coins: number;
  /** 端末のローカル日付 YYYY-MM-DD。null は未付与 */
  lastGrant: string | null;
  upgrades: UpgradeId[];
  sound: SoundSettings;
}
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const defaultSave = (): SaveData => ({
  version: SAVE_VERSION, coins: 0, lastGrant: null, upgrades: [], sound: { muted: false, bgm: 0.6, se: 0.8 },
});

const volume = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

/** 読めない項目だけを初期値に戻す。全部だめでも必ず遊べる状態を返す。 */
export function parseSave(raw: string | null): SaveData {
  const base = defaultSave();
  if (!raw) return base;
  let d: Record<string, unknown>;
  try { d = JSON.parse(raw) as Record<string, unknown>; } catch { return base; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return base;
  const sound = (d.sound && typeof d.sound === 'object' ? d.sound : {}) as Record<string, unknown>;
  const lastGrant = typeof d.lastGrant === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.lastGrant) ? d.lastGrant : null;
  const coinsOk = typeof d.coins === 'number' && Number.isFinite(d.coins) && d.coins >= 0;
  return {
    version: SAVE_VERSION,
    coins: coinsOk ? Math.floor(d.coins as number) : lastGrant ? BALANCE.economy.initialCoins : 0,
    lastGrant,
    upgrades: Array.isArray(d.upgrades) ? [...new Set(d.upgrades.filter(isUpgradeId))] : [],
    sound: { muted: sound.muted === true, bgm: volume(sound.bgm, base.sound.bgm), se: volume(sound.se, base.sound.se) },
  };
}

/** プライベートモードなどで localStorage が使えなくても、落とさない */
export function browserStorage(): SaveStorage | null {
  try { return window.localStorage; } catch { return null; }
}
export function loadSave(storage: SaveStorage | null): SaveData {
  try { return parseSave(storage?.getItem(SAVE_KEY) ?? null); } catch { return defaultSave(); }
}
export function writeSave(storage: SaveStorage | null, data: SaveData) {
  try { storage?.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* 保存できなくても遊べる */ }
}
export function clearSave(storage: SaveStorage | null) {
  try { storage?.removeItem(SAVE_KEY); } catch { /* 同上 */ }
}

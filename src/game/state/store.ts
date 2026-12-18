import { create } from 'zustand';
import { browserStorage, clearSave, defaultSave, loadSave, writeSave, type SaveData, type SaveStorage, type SoundSettings } from '../../persistence/save';
import { grantDaily, purchase, type PurchaseResult } from '../systems/economy/economy';
import { BALANCE } from '../config/balance';
import type { UpgradeId } from '../config/upgrades';

export interface GameStore {
  save: SaveData;
  /** 受け取ったコインの演出。n は演出を区別する通し番号 */
  gift: { amount: number; n: number } | null;
  panel: 'none' | 'shop' | 'settings';
  /** 解放演出でカメラが見る場所 */
  focus: { x: number; z: number; until: number } | null;
  checkDaily(now?: Date): number;
  buy(id: UpgradeId): PurchaseResult;
  setSound(s: Partial<SoundSettings>): void;
  setPanel(p: GameStore['panel']): void;
  clearGift(): void;
  setFocus(f: GameStore['focus']): void;
  reset(): void;
}

/** 進行状況の入れもの。変わるたびに保存する。毎フレーム動く値はここに入れない。 */
export function createGameStore(storage: SaveStorage | null) {
  return create<GameStore>((set, get) => {
    const commit = (save: SaveData) => { writeSave(storage, save); set({ save }); };
    return {
      save: loadSave(storage),
      gift: null,
      panel: 'none',
      focus: null,
      checkDaily(now = new Date()) {
        const before = get().save;
        const { save, granted } = grantDaily(before, now);
        if (save !== before) commit(save);
        if (granted) set((s) => ({ gift: { amount: granted, n: (s.gift?.n ?? 0) + 1 } }));
        return granted;
      },
      buy(id) {
        const r = purchase(get().save, id);
        if (r.ok) commit(r.save);
        return r;
      },
      setSound(s) { const save = get().save; commit({ ...save, sound: { ...save.sound, ...s } }); },
      setPanel(panel) { set({ panel }); },
      clearGift() { set({ gift: null }); },
      setFocus(focus) { set({ focus }); },
      reset() {
        clearSave(storage);
        // 同じ日に何度もコインを受け取れないように、付与日だけ引きつぐ
        const { lastGrant } = get().save;
        const fresh = defaultSave();
        commit({ ...fresh, coins: BALANCE.economy.initialCoins, lastGrant });
      },
    };
  });
}
export const useGame = createGameStore(typeof window === 'undefined' ? null : browserStorage());

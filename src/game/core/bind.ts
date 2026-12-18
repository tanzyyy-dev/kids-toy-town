import type { createGameStore } from '../state/store';
import { beginFirstInvasion } from '../state/store';
import { mapOf } from '../../persistence/save';
import { activateMap } from '../maps';
import { ToyTownSim, type GameBridge } from '../sim';

type Store = ReturnType<typeof createGameStore>;

/** いま選ばれているマップの街を、セーブの中身から作り、街の出来事をセーブに書き戻す。画面もテストも、これを使う。 */
export function createTown(store: Store, seed?: number): ToyTownSim {
  const id = store.getState().save.mapId;
  activateMap(id);
  // 別のマップへ移ったあとに、前の街からの書きこみが混ざらないようにする
  const mine = () => store.getState().save.mapId === id;
  const bridge: GameBridge = {
    coins: () => store.getState().save.coins,
    beginInvasion: () => mapOf(store.getState().mutate((s) => (s.session?.ended || s.mapId !== id ? s : beginFirstInvasion(s)))).open,
    reward: (i, amount) => (mine() ? store.getState().reward(i, amount) : 0),
    save: (p) => { if (mine()) store.getState().patchMap(p); },
  };
  return new ToyTownSim(bridge, mapOf(store.getState().save), seed);
}
/** コインで施設を1段階進める。払えたときだけ、街に建てる */
export function buyFacility(store: Store, sim: ToyTownSim, id: string): boolean {
  if (!sim.canBuild(id)) return false;
  const r = store.getState().buy(id);
  if (r.ok) sim.build(id, r.level);
  return r.ok;
}
/** 30分が過ぎていたら、一度だけ街を終わりの状態にして、襲来の演出を始める */
export function endSessionIfDue(store: Store, sim: ToyTownSim): boolean {
  if (!store.getState().endSession()) return false;
  sim.startSessionEnd(mapOf(store.getState().save).open);
  return true;
}

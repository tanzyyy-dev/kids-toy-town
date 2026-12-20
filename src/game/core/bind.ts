import type { createGameStore } from '../state/store';
import { beginFirstInvasion, beginReturn } from '../state/store';
import { mapOf } from '../../persistence/save';
import { activateMap, MAP } from '../maps';
import { ToyTownSim, type GameBridge } from '../sim';

type Store = ReturnType<typeof createGameStore>;

/** いま選ばれているマップの街を、セーブの中身から作り、街の出来事をセーブに書き戻す。画面もテストも、これを使う。 */
export function createTown(store: Store, seed?: number): ToyTownSim {
  const id = store.getState().save.mapId;
  activateMap(id);
  // 別のマップへ移ったあとに、前の街からの書きこみが混ざらないようにする。移ったかどうかは、書く瞬間の最新の記録で見る
  const bridge: GameBridge = {
    coins: () => store.getState().save.coins,
    beginInvasion: () => { const s = store.getState().mutate((s) => (s.session?.ended || s.mapId !== id ? s : beginFirstInvasion(s))); return s.mapId === id ? mapOf(s).open : []; },
    beginReturn: () => {
      let open: string[] = [];
      store.getState().mutate((s) => { if (s.session?.ended || s.mapId !== id) return s; const n = beginReturn(s); if (n !== s) open = mapOf(n).open; return n; });
      return open;
    },
    reward: (i, amount) => store.getState().reward(i, amount, id),
    bonus: (i, amount) => store.getState().bonus(i, amount, id),
    given: (i) => mapOf(store.getState().save).rewarded.includes(i),
    collect: () => store.getState().collectDue(id),
    save: (p) => store.getState().patchMap(p, id),
  };
  return new ToyTownSim(bridge, mapOf(store.getState().save), seed);
}
/** コインで施設を1段階進める。払えたときだけ、街に建てる */
export function buyFacility(store: Store, sim: ToyTownSim, id: string): boolean {
  if (!sim.canBuild(id)) return false;
  const r = store.getState().buy(id, MAP.id);
  if (r.ok) sim.build(id, r.level);
  return r.ok;
}
/**
 * もう動かしてはいけない街か。ほかのタブが別のマップへ移ったか、先に30分の終わりを済ませたとき。
 * タブを1つに絞れないブラウザ（Web Locks がない）でだけ起きる。
 */
export function isStale(store: Store, sim: ToyTownSim): boolean {
  const s = store.getState().save;
  return s.mapId !== MAP.id || (!!s.session?.ended && sim.phase !== 'SESSION_END_INVASION' && !sim.ended);
}
/** 30分が過ぎていたら、一度だけ街を終わりの状態にして、襲来の演出を始める */
export function endSessionIfDue(store: Store, sim: ToyTownSim): boolean {
  const { save, session, endSession } = store.getState(), st = session().kind;
  // 途中の作業を先に書いておく。終わりの襲来で途切れても、もらえるはずのコインを覚えておくため
  if (save.session && !save.session.ended && (st === 'rest' || st === 'over') && save.mapId === MAP.id) sim.suspend();
  if (!endSession()) return false;
  if (store.getState().save.mapId === MAP.id) sim.startSessionEnd(mapOf(store.getState().save).open);
  return true;
}

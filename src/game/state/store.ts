import { create } from 'zustand';
import { backupKey, browserStorage, defaultSave, loadSave, mapOf, writeSave, type MapSave, type SaveData, type SaveStorage, type SoundSettings } from '../../persistence/save';
import { clock } from '../core/clock';
import { resumePhase } from '../core/phase';
import { newSession, normalizeSession, sessionStatus, type SessionStatus } from '../core/session';
import { MAPS } from '../maps';
import { BALANCE } from '../config/balance';
import { buyLevel, grantDaily, rewardIncident, withMap, type PurchaseResult } from '../systems/economy/economy';
import { advanceWorkStage, buyBlocks, buyLot, markBlockPlaced, markStageCelebrated, syncBuildUnlock, type BlocksBuyResult, type LotBuyResult } from '../build/logic';

export interface GameStore {
  save: SaveData;
  /** 受け取ったデイリーコインの演出。n は演出を区別する通し番号 */
  gift: { amount: number; n: number } | null;
  panel: 'none' | 'facility' | 'settings';
  facility: string | null;
  /** 演出でカメラが見る場所 */
  focus: { x: number; z: number; until: number; zoom?: number } | null;
  /** いちばん新しいセーブを読み、変えて、書く。ほかのタブの変更を上書きしない。 */
  mutate(fn: (s: SaveData) => SaveData): SaveData;
  refresh(): void;
  checkDaily(): number;
  /** on は操作元の街のマップ。書く瞬間の記録が別のマップに移っていたら、何もしない（reward・buy・patchMap） */
  reward(id: string, amount: number, on?: string): number;
  buy(id: string, on?: string): PurchaseResult;
  patchMap(p: Partial<MapSave> | ((m: MapSave) => Partial<MapSave>), on?: string): void;
  session(): SessionStatus;
  /** マップを選んで遊ぶ。最初に選んだときに30分が始まる。休憩中は選べない */
  enterMap(id: string): boolean;
  /** 最後に遊んだマップで始める */
  startSession(): boolean;
  markWarned(): void;
  /** 30分が過ぎたことを街に反映する。何度呼んでも1回だけ */
  endSession(): boolean;
  setSound(s: Partial<SoundSettings>): void;
  openFacility(id: string): void;
  setPanel(p: 'none' | 'settings'): void;
  clearGift(): void;
  setFocus(f: GameStore['focus']): void;
  /** ブロック建築システム操作（すべて mutate とセッション判定を通す） */
  syncUnlock(): boolean;
  markUnlockCelebrated(): void;
  buyBuildLot(workId: string): LotBuyResult;
  buyBuildBlocks(workId: string, count: number): BlocksBuyResult;
  placeBuildBlock(workId: string, blockId: string): { placed: boolean; completedStage: number | null };
  advanceBuildStage(workId: string): boolean;
  markBuildCelebrated(workId: string, stage: number): void;
  reset(): void;
}

/** 事件の一覧を、保存用の番号つきの文字列にする */
export const numbered = (epoch: number, from: number, list: readonly string[]) => list.map((t, i) => `${epoch}|${from + i}|${t}`);

/** 平和になったことのあるマップに、ボスがもう1回だけ来る約束をする。壊れたままのマップや、復興の途中のマップには来ない */
const invite = (maps: SaveData['maps']): SaveData['maps'] =>
  Object.fromEntries(Object.entries(maps).map(([id, m]) => [id, m.bossWins > 0 && resumePhase(m.phase) === 'PEACEFUL' ? { ...m, back: true } : m]));

/** 終わりの襲来で壊れるもの。建っている施設は、止まるだけでなくならない */
function wreckFor(save: SaveData, kind: 'first' | 'session'): Partial<MapSave> {
  const m = mapOf(save), def = MAPS[save.mapId]!, epoch = m.epoch + 1;
  const halted = def.facilities.filter((f) => (m.facilities[f.id] ?? 0) > 0).map((f) => `facility|${f.id}`);
  const list = [...halted, ...(kind === 'first' ? def.wreck : def.sessionWreck)];
  return { epoch, work: [], back: false, open: numbered(epoch, 0, list), seq: list.length, damage: list.length };
}

const moved = (s: SaveData, on?: string) => on !== undefined && s.mapId !== on;

/** 進行状況の入れもの。変わるたびに保存する。毎フレーム動く値はここに入れない。 */
export function createGameStore(storage: SaveStorage | null) {
  return create<GameStore>((set, get) => {
    const latest = () => (storage ? loadSave(storage) : get().save);
    const mutate = (fn: (s: SaveData) => SaveData) => {
      const before = latest(), after = fn(before);
      if (after !== before) writeSave(storage, after);
      set({ save: after });
      return after;
    };
    return {
      save: loadSave(storage),
      gift: null, panel: 'none', facility: null, focus: null,
      mutate,
      refresh() { set({ save: latest() }); },
      checkDaily() {
        let granted = 0;
        mutate((s) => { const r = grantDaily(s, new Date(clock.now())); granted = r.granted; return r.save; });
        if (granted) set((s) => ({ gift: { amount: granted, n: (s.gift?.n ?? 0) + 1 } }));
        return granted;
      },
      reward(id, amount, on) {
        let paid = 0;
        // 時間切れのあとは、コインを増やさない
        mutate((s) => { if (moved(s, on) || sessionStatus(s.session, clock.now()).kind !== 'play') return s; const r = rewardIncident(s, id, amount); paid = r.paid; return r.save; });
        return paid;
      },
      buy(id, on) {
        let r: PurchaseResult = { ok: false, reason: 'coins' };
        mutate((s) => {
          if (moved(s, on) || sessionStatus(s.session, clock.now()).kind !== 'play') return s;
          r = buyLevel(s, id);
          return r.ok ? r.save : s;
        });
        return r;
      },
      patchMap(p, on) {
        mutate((s) => {
          // 終わったセッションの街を、動いていた側の状態で書き戻さない
          if (moved(s, on) || s.session?.ended) return s;
          return withMap(s, typeof p === 'function' ? p(mapOf(s)) : p);
        });
      },
      session() { return sessionStatus(get().save.session, clock.now()); },
      startSession() { return get().enterMap(get().save.mapId); },
      enterMap(id) {
        let ok = false;
        if (!MAPS[id]) return false;
        // 時間切れがまだ反映されていなければ、先に済ませる。終わりの襲来が、選び直したマップへ行かないように
        get().endSession();
        mutate((s) => {
          const now = clock.now(), session = s.session && normalizeSession(s.session, now), st = sessionStatus(session, now);
          if (st.kind === 'rest') return session === s.session ? s : { ...s, session };
          ok = true;
          // 休憩まで終えて、新しいセッションを始めるときだけ、再襲来を約束する
          const next = { ...s, mapId: id, maps: st.kind === 'over' ? invite(s.maps) : s.maps, session: st.kind === 'play' ? session : newSession(now) }, m = mapOf(next);
          return withMap(next, { played: true, phase: m.phase === 'COOLDOWN' ? 'DEVASTATED' : resumePhase(m.phase) });
        });
        return ok;
      },
      markWarned() { mutate((s) => (s.session && !s.session.warned ? { ...s, session: { ...s.session, warned: true } } : s)); },
      endSession() {
        let done = false;
        mutate((s) => {
          if (!s.session || s.session.ended || sessionStatus(s.session, clock.now()).kind === 'play') return s;
          done = true;
          return withMap({ ...s, session: { ...s.session, ended: true } }, { ...wreckFor(s, 'session'), phase: 'COOLDOWN', paradeDone: false });
        });
        return done;
      },
      setSound(p) { mutate((s) => ({ ...s, sound: { ...s.sound, ...p } })); },
      openFacility(id) { set({ panel: 'facility', facility: id }); },
      setPanel(panel) { set({ panel }); },
      clearGift() { set({ gift: null }); },
      setFocus(focus) { set({ focus }); },
      syncUnlock() {
        const b = get().save.builds;
        if (b.unlocked && b.unlockCelebrated) return false;
        let newly = false;
        mutate((s) => { const r = syncBuildUnlock(s); newly = r.newlyUnlocked; return r.save; });
        return newly;
      },
      markUnlockCelebrated() {
        mutate((s) => (s.builds.unlockCelebrated ? s : { ...s, builds: { ...s.builds, unlockCelebrated: true } }));
      },
      buyBuildLot(workId) {
        let r: LotBuyResult = { ok: false, reason: 'coins' };
        mutate((s) => {
          if (sessionStatus(s.session, clock.now()).kind !== 'play') return s;
          r = buyLot(s, workId);
          return r.ok ? r.save : s;
        });
        return r;
      },
      buyBuildBlocks(workId, count) {
        let r: BlocksBuyResult = { ok: false, reason: 'coins' };
        mutate((s) => {
          if (sessionStatus(s.session, clock.now()).kind !== 'play') return s;
          r = buyBlocks(s, workId, count);
          return r.ok ? r.save : s;
        });
        return r;
      },
      placeBuildBlock(workId, blockId) {
        let res = { placed: false, completedStage: null as number | null };
        mutate((s) => {
          if (sessionStatus(s.session, clock.now()).kind !== 'play') return s;
          const r = markBlockPlaced(s, workId, blockId);
          res = { placed: r.placed, completedStage: r.completedStage };
          return r.save;
        });
        return res;
      },
      advanceBuildStage(workId) {
        let ok = false;
        mutate((s) => {
          if (sessionStatus(s.session, clock.now()).kind !== 'play') return s;
          const r = advanceWorkStage(s, workId);
          ok = r.ok;
          return r.ok ? r.save : s;
        });
        return ok;
      },
      markBuildCelebrated(workId, stage) {
        mutate((s) => markStageCelebrated(s, workId, stage));
      },
      reset() {
        // 同じ日のコインと、休憩の時間は引きつぐ（初期化で休憩を飛ばせないように）
        mutate((s) => {
          const fresh = defaultSave(), session = s.session;
          return { ...fresh, sound: s.sound, coins: BALANCE.economy.initialCoins, lastGrant: s.lastGrant, session };
        });
        try { for (const v of [1, 2]) storage?.removeItem(backupKey(v)); } catch { /* 消せなくても困らない */ }
      },
    };
  });
}
/** 襲来の始まりに、壊れるものを先に記録する。途中でページを閉じても、街の状態が決まっている */
export const beginFirstInvasion = (save: SaveData) => withMap(save, { ...wreckFor(save, 'first'), phase: 'BOSS_INVASION' });
/** 休憩明けの再襲来。約束が残っているときだけ始まり、書いた瞬間に約束は消える（リロードや別のタブで重ならない） */
export const beginReturn = (save: SaveData) => (mapOf(save).back ? withMap(save, { ...wreckFor(save, 'session'), phase: 'BOSS_INVASION', paradeDone: false }) : save);
export const useGame = createGameStore(typeof window === 'undefined' ? null : browserStorage());

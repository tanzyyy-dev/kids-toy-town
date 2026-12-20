import { create } from 'zustand';
import { backupKey, browserStorage, defaultSave, loadSave, mapOf, writeSave, type MapSave, type SaveData, type SaveStorage, type SoundSettings } from '../../persistence/save';
import { clock } from '../core/clock';
import { resumeFrom } from '../core/phase';
import { dueVisits, markVisits, planVisits, tooLate } from '../core/visits';
import { canExtend, newSession, normalizeSession, sessionStatus, type SessionStatus } from '../core/session';
import { MAPS } from '../maps';
import { BALANCE } from '../config/balance';
import { buyLevel, grantDaily, grantOnce, rewardIncident, settleDue, withMap, type PurchaseResult } from '../systems/economy/economy';
import { metalWreck, targetKey } from '../systems/boss/metal';
import { isMetal, parseIncidentId } from '../systems/incidents/incidents';
import { Rng } from '../../utils/math';
import { advanceWorkStage, buyBlocks, buyLot, hasClearedBaseTowns, markBlockPlaced, markStageCelebrated, syncBuildUnlock, type BlocksBuyResult, type LotBuyResult } from '../build/logic';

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
  /** 事件ではない、ごほうび。目印1つにつき1回だけ */
  bonus(id: string, amount: number, on?: string): number;
  /** この街で渡しそびれていたコインを渡す */
  collectDue(on?: string): number;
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
  /** おとなが、休憩を30分のびた遊びの時間に替える。1回の休憩につき1回だけ。できたら true */
  extend(): boolean;
  /**
   * 時刻の来たボスの再襲来を、街の記録に反映する。何度呼んでも、1つの予定につき1回だけ。
   * live は、いま動いている街。そこへ来る番なら、記録は変えずに true を返す（街が落ちついてから、いつもの襲来を始める）
   */
  settleVisits(live: string | null): boolean;
  /** まだ知らせていない襲来があれば、いちばん新しい1つのマップを返し、全部を知らせたことにする */
  claimAlert(live: string | null): string | null;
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
const numbered = (epoch: number, list: readonly string[], metal: boolean) => list.map((t, i) => `${epoch}|${metal ? 'm' : ''}${i}|${t}`);
/** 勝利パレードのごほうびの目印と、枚数。メタルボスに勝ったときは2倍 */
export const paradeKey = (epoch: number) => `${epoch}|parade`;
export const paradeBonus = (metal: boolean) => BALANCE.economy.parade * (metal ? BALANCE.economy.metal : 1);

/** 追い返したことがあり、いまは平和なマップ。パレードの続きを待っている街も入る */
const calm = (m: MapSave) => m.bossWins > 0 && (m.phase === 'PEACEFUL' || m.phase === 'VICTORY_PARADE');
/** 平和になったことのあるマップに、ボスがもう1回だけ来る約束をする。壊れたままのマップや、復興の途中のマップには来ない */
const invite = (maps: SaveData['maps']): SaveData['maps'] =>
  Object.fromEntries(Object.entries(maps).map(([id, m]) => [id, calm(m) ? { ...m, back: true } : m]));
/** 新しいセッション。全マップをクリアしていたら、ボスの来る予定を決める。休憩明けの約束とは、どちらか片方だけ */
function begin(s: SaveData, now: number, rested: boolean): SaveData {
  if (!hasClearedBaseTowns(s)) return { ...s, maps: rested ? invite(s.maps) : s.maps, session: newSession(now) };
  const maps = Object.fromEntries(Object.entries(s.maps).map(([id, m]) => [id, m.back ? { ...m, back: false } : m]));
  return { ...s, maps, session: newSession(now, planVisits(Object.keys(MAPS), new Rng())) };
}

/** 終わりの襲来で壊れるもの。建っている施設は、止まるだけでなくならない */
function wreckFor(save: SaveData, kind: 'first' | 'session' | 'metal', keep: readonly string[] = []): Partial<MapSave> {
  const m = mapOf(save), def = MAPS[save.mapId]!, epoch = m.epoch + 1, metal = kind === 'metal';
  const halted = def.facilities.filter((f) => (m.facilities[f.id] ?? 0) > 0).map((f) => `facility|${f.id}`);
  // まだ直していない物は、前の番号（と報酬）のまま残す。同じ物を二重に壊さない
  const key = (w: string) => { const { kind: k, target } = parseIncidentId(w); return targetKey(k, target); }, held = new Set(keep.map(key));
  const fresh = numbered(epoch, [...halted, ...(kind === 'first' ? def.wreck : metal ? metalWreck(def) : def.sessionWreck)].filter((w) => !held.has(key(`||${w}`))), metal), open = [...fresh, ...keep];
  return { epoch, work: m.work.filter(([id]) => keep.includes(id)), back: false, left: [], metal: metal || keep.some(isMetal), open, seq: fresh.length, damage: open.length };
}

/**
 * 時刻の来た予定を片づける。平和な街だけで、ボスが待ちはじめる。街はまだ壊さない。壊れている街や、直している途中の街、もう待っている街は何も変わらない。
 * hold の街は動いているので、平和なら触らずに残す。skip の街には来なかったことにする。
 */
function settle(s: SaveData, now: number, hold: string | null, skip: string | null = null): SaveData {
  for (const v of dueVisits(s.session, now)) {
    const m = s.maps[v.map], here = v.map === hold;
    if (here && m?.phase === 'PEACEFUL' && !tooLate(s.session!, now)) continue;
    const hit = !!m && !here && v.map !== skip && calm(m) && !m.raid;
    s = { ...s, session: markVisits(s.session!, (x) => x === v, { state: hit ? 'came' : 'skip' }) };
    if (hit) s = { ...s, maps: { ...s.maps, [v.map]: { ...m, raid: v.metal ? 'metal' : 'normal' } } };
  }
  return s;
}

/**
 * 終わりの襲来で途切れるもののうち、もらう権利があるコイン。次にこの街へ来たときに渡す。
 * 見ていた途中のパレードのごほうびと、もう作業が始まっていて、終わりの襲来では壊れない物の報酬。
 */
function owed(m: MapSave, id: string, next: readonly string[]): MapSave['due'] {
  const key = (w: string) => { const { kind, target } = parseIncidentId(w); return targetKey(kind, target); }, again = new Set(next.map(key));
  const work = m.work.flatMap(([w, done]): [string, number][] => {
    const def = MAPS[id]!.incidents[parseIncidentId(w).kind];
    return def && done > 0 && m.open.includes(w) && !again.has(key(w)) ? [[w, def.reward]] : [];
  });
  const parade: [string, number][] = m.phase === 'VICTORY_PARADE' && !m.paradeDone ? [[paradeKey(m.epoch), paradeBonus(m.metal)]] : [];
  return [...m.due, ...[...work, ...parade].filter(([k]) => !m.rewarded.includes(k))];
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
        // 終わりの襲来のあとは、コインを増やさない。その直前（0.5秒以内）に直ったものは、なくさずに渡す
        mutate((s) => { if (moved(s, on) || !s.session || s.session.ended) return s; const r = rewardIncident(s, id, amount); paid = r.paid; return r.save; });
        return paid;
      },
      bonus(id, amount, on) {
        let paid = 0;
        mutate((s) => { if (moved(s, on) || !s.session || s.session.ended) return s; const r = grantOnce(s, id, amount); paid = r.paid; return r.save; });
        return paid;
      },
      collectDue(on) {
        let paid = 0;
        mutate((s) => { if (moved(s, on) || sessionStatus(s.session, clock.now()).kind !== 'play') return s; const r = settleDue(s); paid = r.paid; return r.save; });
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
          // 遊んでいる途中なら、来ていた襲来を先に反映する。行き先のことは、もう知らせなくてよい
          const on = st.kind === 'play' ? settle({ ...s, session }, now, null) : begin(s, now, st.kind === 'over');
          const next = { ...on, mapId: id, session: markVisits(on.session!, (v) => v.map === id && v.state === 'came', { told: true }) }, m = mapOf(next);
          return withMap(next, { played: true, phase: m.phase === 'COOLDOWN' ? 'DEVASTATED' : resumeFrom(m) });
        });
        return ok;
      },
      markWarned() { mutate((s) => (s.session && !s.session.warned ? { ...s, session: { ...s.session, warned: true } } : s)); },
      endSession() {
        let done = false;
        mutate((s) => {
          if (!s.session || s.session.ended || sessionStatus(s.session, clock.now()).kind === 'play') return s;
          done = true;
          // 閉じているあいだに来ていたボスも、ここで街に残す。最後に遊んだマップは、終わりの襲来だけ
          // 直していないメタルボスの被害は、2倍の報酬のまま残る。待っているボス（raid）も、そのまま待つ
          const last = settle(s, s.session.endsAt, null, s.mapId), m = mapOf(last), w = wreckFor(last, 'session', m.open.filter(isMetal));
          const duel = m.metal && (m.phase === 'RECOVERY' || m.phase === 'BOSS_READY' || m.phase === 'BOSS_BATTLE');
          return withMap({ ...last, session: { ...last.session!, ended: true } }, { ...w, work: [], metal: w.metal || duel, due: owed(m, s.mapId, w.open!), phase: 'COOLDOWN', paradeDone: false });
        });
        return done;
      },
      extend() {
        let ok = false;
        // 終わりの襲来がまだなら、先に済ませる
        get().endSession();
        mutate((s) => {
          const now = clock.now();
          if (!canExtend(s.session, now)) return s;
          ok = true;
          // 新しく30分を数える。予告・終わりの襲来・60分の休憩は、いつもと同じ。街とコインには触らない
          const visits = hasClearedBaseTowns(s) ? planVisits(Object.keys(MAPS), new Rng()) : [];
          return { ...s, session: { ...newSession(now, visits), extended: true } };
        });
        return ok;
      },
      settleVisits(live) {
        const now = clock.now();
        if (!dueVisits(get().save.session, now).length || get().session().kind !== 'play') return false;
        const s = mutate((s) => (sessionStatus(s.session, now).kind === 'play' ? settle(s, now, live) : s));
        return dueVisits(s.session, now).some((v) => v.map === live);
      },
      claimAlert(live) {
        const fresh = (s: SaveData) => (sessionStatus(s.session, clock.now()).kind === 'play' ? s.session!.visits.filter((v) => v.state === 'came' && !v.told && v.map !== live) : []);
        if (!fresh(get().save).length) return null;
        let id: string | null = null;
        mutate((s) => {
          const list = fresh(s);
          if (!list.length) return s;
          if (!tooLate(s.session!, clock.now())) id = list.reduce((a, b) => (b.at > a.at ? b : a)).map;
          return { ...s, session: markVisits(s.session!, (v) => v.state === 'came', { told: true }) };
        });
        return id;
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
          const fresh = defaultSave(), session = s.session && { ...s.session, visits: [] };
          return { ...fresh, sound: s.sound, coins: BALANCE.economy.initialCoins, lastGrant: s.lastGrant, session };
        });
        try { for (const v of [1, 2]) storage?.removeItem(backupKey(v)); } catch { /* 消せなくても困らない */ }
      },
    };
  });
}
/** 襲来の始まりに、壊れるものを先に記録する。途中でページを閉じても、街の状態が決まっている */
export const beginFirstInvasion = (save: SaveData) => withMap(save, { ...wreckFor(save, 'first'), phase: 'BOSS_INVASION' });
/** 再襲来。休憩明けの約束か、待っているボスか、時刻の来た予定があるときだけ始まり、書いた瞬間に消える（リロードや別のタブで重ならない） */
export function beginReturn(save: SaveData): SaveData {
  const due = dueVisits(save.session, clock.now()).find((v) => v.map === save.mapId), m = mapOf(save);
  if (!m.back && !m.raid && !due) return save;
  const w = wreckFor(save, m.raid === 'metal' || due?.metal ? 'metal' : 'session', m.open);
  // left は、これから壊すもの。暴れている途中で閉じても、続きから始められる
  const next = withMap(save, { ...w, left: w.open!.filter((id) => !m.open.includes(id)), raid: null, phase: 'BOSS_INVASION', paradeDone: false });
  return due ? { ...next, session: markVisits(next.session!, (v) => v.map === save.mapId, { state: 'came', told: true }) } : next;
}
/** ボスが待っているか、この30分に来てまだ直し終えていない、ほかのマップがあるか */
export const callingElsewhere = (save: SaveData, live: string | null) =>
  !!save.session && !save.session.ended && (Object.entries(save.maps).some(([id, m]) => id !== live && !!m.raid) || save.session.visits.some((v) => v.state === 'came' && v.map !== live && ['BOSS_INVASION', 'DEVASTATED', 'RECOVERY'].includes(save.maps[v.map]?.phase ?? '')));
export const useGame = createGameStore(typeof window === 'undefined' ? null : browserStorage());

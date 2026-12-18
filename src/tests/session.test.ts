import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { endSessionIfDue } from '../game/core/bind';
import { clock } from '../game/core/clock';
import { newSession, normalizeSession, parseSession, sessionStatus } from '../game/core/session';
import { createGameStore } from '../game/state/store';
import { withMap } from '../game/systems/economy/economy';
import { mapOf } from '../persistence/save';
import { memoryStorage, newGame, raw, step, until } from './play';

const MIN = 60_000, T = BALANCE.session;
beforeEach(() => clock.reset());
afterEach(() => clock.reset());

describe('セッションの時計', () => {
  it('30分・予告15分・休憩60分', () => {
    const s = newSession(1000), at = (m: number) => sessionStatus(s, 1000 + m * MIN);
    expect([T.play, T.warnAt, T.rest]).toEqual([30 * MIN, 15 * MIN, 60 * MIN]);
    expect(at(0)).toMatchObject({ kind: 'play', warning: false });
    expect(at(14.99)).toMatchObject({ kind: 'play', warning: false });
    expect(at(15)).toMatchObject({ kind: 'play', warning: true, left: 15 * MIN });
    expect(at(30)).toMatchObject({ kind: 'rest', left: 60 * MIN });
    expect(at(89.99).kind).toBe('rest');
    expect(at(90).kind).toBe('over');
  });
  it('時計を戻されても、残り時間は決まりより長くならない', () => {
    const s = newSession(100 * MIN), n = normalizeSession(s, 10 * MIN);
    expect(sessionStatus(n, 10 * MIN)).toMatchObject({ kind: 'play', left: T.play });
    const r = normalizeSession({ ...s, ended: true }, 10 * MIN);
    expect(sessionStatus(r, 10 * MIN)).toMatchObject({ kind: 'rest', left: T.rest });
  });
  it('おかしな記録は捨てる', () => { for (const v of [null, {}, { startedAt: 5, endsAt: 1, restUntil: 9 }, { startedAt: 'a' }]) expect(parseSession(v)).toBeNull(); });
});

describe('終わりと休憩', () => {
  it('30分で一度だけ終わり、コインと施設を残して、街は壊れる', () => {
    const g = newGame();
    g.store.getState().mutate((s) => withMap({ ...s, coins: 77 }, { phase: 'PEACEFUL', facilities: { fire: 3, police: 1 }, bossWins: 2, gifts: ['ferris'] }));
    g.reload();
    clock.shift(T.play + 1000);
    expect(endSessionIfDue(g.store, g.sim)).toBe(true);
    expect(endSessionIfDue(g.store, g.sim)).toBe(false);
    expect(g.sim.phase).toBe('SESSION_END_INVASION');
    expect(g.map).toMatchObject({ phase: 'COOLDOWN', facilities: { fire: 3, police: 1 }, bossWins: 2, gifts: ['ferris'] });
    expect(g.map.open.filter((o) => o.includes('|facility|'))).toHaveLength(2);
    expect(g.coins).toBe(77);
    until(g, (s) => s.ended, 40);
    expect(g.sim.phase).toBe('COOLDOWN');
  });
  it('どのフェーズからでも終わる', () => {
    for (const p of ['INTRO', 'BOSS_INVASION', 'DEVASTATED', 'BOSS_READY', 'BOSS_BATTLE', 'VICTORY_PARADE', 'PEACEFUL'] as const) {
      const g = newGame();
      g.sim.debugPhase(p); step(g, 3);
      clock.shift(T.play); step(g, 0.1);
      expect(g.sim.phase, p).toBe('SESSION_END_INVASION');
      until(g, (s) => s.ended, 40);
      clock.reset();
    }
  });
  it('休憩中は、直す・かせぐ・建てる・始める、のどれもできない', () => {
    const g = newGame();
    clock.shift(T.play + 1000); step(g, 0.1); until(g, (s) => s.ended, 40);
    const st = g.store.getState(), coins = g.coins;
    expect(st.session().kind).toBe('rest');
    expect(st.startSession()).toBe(false);
    expect(st.buy('fire').ok).toBe(false);
    expect(st.reward('9|9|rescue|1', 10)).toBe(0);
    expect(g.sim.tappables()).toEqual([]);
    expect(g.sim.goal()).toBeNull();
    g.sim.tap('gas'); g.sim.startBattle();
    expect(g.sim.phase).toBe('COOLDOWN');
    expect(g.coins).toBe(coins);
  });
  it('演出の途中で閉じても、休憩は延びず、二度壊れない', () => {
    const g = newGame();
    clock.shift(T.play); step(g, 2);
    const before = raw(g.storage), again = createGameStore(g.storage);
    expect(again.getState().endSession()).toBe(false);
    expect(again.getState().session().kind).toBe('rest');
    expect(raw(g.storage)).toEqual(before);
    expect(before.session.restUntil - before.session.startedAt).toBe(T.play + T.rest);
  });
  it('閉じているあいだに時間が過ぎたら、次に開いたときに反映し、余分には休ませない', () => {
    const g = newGame(); step(g, 60);
    clock.shift(5 * 60 * MIN);
    const s = createGameStore(g.storage).getState();
    expect(s.endSession()).toBe(true);
    expect(s.session().kind).toBe('over');
    expect(s.startSession()).toBe(true);
    expect(raw(g.storage).maps.kotokoto.phase).toBe('DEVASTATED');
    expect(s.session()).toMatchObject({ kind: 'play', warning: false });
  });
  it('休憩が明けても、自分からは始まらない。始めると、壊れた街の復興から', () => {
    const g = newGame();
    g.store.getState().mutate((s) => withMap(s, { phase: 'PEACEFUL', facilities: { fire: 3, hospital: 3, works: 3, police: 3 } }));
    g.reload();
    clock.shift(T.play); step(g, 0.1); until(g, (s) => s.ended, 40);
    clock.shift(T.rest);
    expect(g.store.getState().session().kind).toBe('over');
    expect(g.sim.phase).toBe('COOLDOWN');
    g.reload();
    expect(g.sim.phase).toBe('DEVASTATED');
    expect(g.sim.facilities.list.every((f) => f.level === 3 && f.halted)).toBe(true);
    expect(g.sim.facilities.units).toHaveLength(13);
  });
  it('開き直しても、時間は最初からにならない', () => {
    const g = newGame(), a = raw(g.storage).session;
    clock.shift(10 * MIN); g.reload();
    expect(raw(g.storage).session).toEqual(a);
  });
  it('初期化しても、その日のコインと休憩は引きつぐ', () => {
    const g = newGame();
    clock.shift(T.play); step(g, 0.1);
    g.store.getState().reset();
    expect(g.store.getState().session().kind).toBe('rest');
    expect(g.store.getState().checkDaily()).toBe(0);
  });
  it('休憩中に日付が変わったら、コインだけがもらえて、休憩は続く', () => {
    const g = newGame();
    g.store.getState().mutate((s) => ({ ...s, lastGrant: '2026-01-01' }));
    clock.shift(T.play); step(g, 0.1);
    expect(g.store.getState().checkDaily()).toBe(100);
    expect(g.store.getState().session().kind).toBe('rest');
  });
});

describe('複数のタブ', () => {
  it('コイン・報酬・購入・終わりが二重にならない', () => {
    const st = memoryStorage(), a = createGameStore(st).getState(), b = createGameStore(st).getState();
    a.startSession(); b.startSession();
    expect(a.checkDaily() + b.checkDaily()).toBe(100);
    expect(a.reward('1|1|fire|houseN2', 10) + b.reward('1|1|fire|houseN2', 10)).toBe(10);
    expect(a.buy('fire')).toMatchObject({ ok: true, level: 1 });
    expect(b.buy('fire')).toMatchObject({ ok: true, level: 2 });
    expect(b.buy('fire').ok).toBe(false);
    expect(raw(st).coins).toBe(30);
    clock.shift(T.play);
    expect([a.endSession(), b.endSession()]).toEqual([true, false]);
    expect(raw(st).maps.kotokoto).toMatchObject({ epoch: 1, phase: 'COOLDOWN' });
  });
  it('終わったあとに、古いタブが街の状態を書き戻せない', () => {
    const st = memoryStorage(), a = createGameStore(st), b = createGameStore(st);
    a.getState().startSession(); b.getState().refresh();
    clock.shift(T.play); a.getState().endSession();
    b.getState().patchMap({ phase: 'PEACEFUL', open: [] });
    expect(mapOf(b.getState().save).phase).toBe('COOLDOWN');
  });
});

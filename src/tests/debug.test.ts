import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { clock } from '../game/core/clock';
import { MAPS } from '../game/maps';
import { addCoins, clearMaps, clearSession, finishRest, parseCoins, resetMap, sessionAt, setCoins, wipeSave } from '../game/state/debug';
import { createGameStore } from '../game/state/store';
import { backupKey, defaultMapSave, SAVE_KEY } from '../persistence/save';
import { memoryStorage, newGame, noon, raw, reach, step, until } from './play';

const T = BALANCE.session, IDS = Object.keys(MAPS);
beforeEach(noon);
afterEach(() => clock.reset());
const saveOf = (g: ReturnType<typeof newGame>) => g.store.getState().save;
/** 遊びかけの記録。復興の途中で、コインと施設がある */
function begun() {
  const g = newGame(); g.sim.debugPhase('DEVASTATED'); step(g, 1);
  g.store.getState().mutate((s) => ({ ...s, coins: 345, sound: { muted: true, bgm: 0.2, se: 0.3, voice: 0.4 }, maps: { ...s.maps, kotokoto: { ...s.maps.kotokoto!, facilities: { fire: 2 }, bossWins: 2 } } }));
  g.reload(); return g;
}

describe('デバッグ：セッション', () => {
  it('15min・30min・90min は、時計をずらさずに、予告・休憩・休憩明けへ移る', () => {
    const g = begun(), now = clock.now();
    sessionAt(g.store, 15); expect(g.store.getState().session()).toMatchObject({ kind: 'play', warning: true }); expect(saveOf(g).session!.warned).toBe(false);
    sessionAt(g.store, 30); expect(g.store.getState().session().kind).toBe('rest'); g.store.getState().endSession();
    const ended = saveOf(g).session; sessionAt(g.store, 15); expect(saveOf(g).session).toEqual(ended);
    sessionAt(g.store, 90); expect(g.store.getState().session().kind).toBe('over');
    expect(clock.now() - now).toBeLessThan(1000);
  });
  it('休憩解除：マップを選べるようになり、選んだあとは、ふつうの30分と60分に戻る。ほかの記録は変わらない', () => {
    const g = begun(); clock.shift(T.play); g.store.getState().endSession();
    const { session: _, ...before } = saveOf(g); expect(g.store.getState().enterMap('minato')).toBe(false);
    finishRest(g.store);
    const { session: __, ...after } = saveOf(g); expect(after).toEqual(before); expect(Math.abs(clock.now() - Date.now())).toBeLessThan(1000);
    expect(g.store.getState().enterMap('minato')).toBe(true);
    expect(g.store.getState().session()).toMatchObject({ kind: 'play', warning: false }); expect(saveOf(g).session!.ended).toBe(false);
    clock.shift(T.play - 1000); expect(g.store.getState().session().kind).toBe('play');
    clock.shift(1000); g.store.getState().endSession(); expect(g.store.getState().enterMap('minato')).toBe(false);
    clock.shift(T.rest - 1000); expect(g.store.getState().enterMap('minato')).toBe(false); clock.shift(1000); expect(g.store.getState().enterMap('minato')).toBe(true);
  });
  it('休憩解除は、遊んでいる途中には何もしない', () => {
    const g = begun(), before = saveOf(g); finishRest(g.store); expect(saveOf(g)).toEqual(before);
  });
  it('セッションリセット：時間だけが始まる前に戻る', () => {
    const g = begun(), { session: _, ...before } = saveOf(g); clock.shift(T.warnAt);
    clearSession(g.store);
    const { session, ...after } = saveOf(g); expect(session).toBeNull(); expect(after).toEqual(before); expect(g.store.getState().session().kind).toBe('none');
    expect(raw(g.storage as ReturnType<typeof memoryStorage>).session).toBeNull();
  });
});

it('デバッグ：コインは、0以上の安全な整数だけ', () => {
  for (const t of ['', ' ', '-1', '1.5', '1e3', 'abc', '９', '9007199254740992', 'Infinity']) expect(parseCoins(t), t).toBeNull();
  expect([parseCoins('0'), parseCoins(' 2500 '), parseCoins('9007199254740991')]).toEqual([0, 2500, Number.MAX_SAFE_INTEGER]);
  const g = begun(); addCoins(g.store, 10_000); expect(g.coins).toBe(10_345); setCoins(g.store, 0); expect(g.coins).toBe(0);
  setCoins(g.store, -5); setCoins(g.store, NaN); expect(g.coins).toBe(0);
  setCoins(g.store, Number.MAX_SAFE_INTEGER); addCoins(g.store, 100); expect(g.coins).toBe(Number.MAX_SAFE_INTEGER);
  expect(createGameStore(g.storage).getState().save.coins).toBe(Number.MAX_SAFE_INTEGER);
});

describe('デバッグ：クリアとリセット', () => {
  it('全マップをクリア済みにする。コインは増えず、回数も重ならず、読み直しても残る', () => {
    const g = begun(); clearMaps(g.store, IDS); clearMaps(g.store, IDS);
    const s = createGameStore(g.storage).getState().save; expect(s.coins).toBe(345);
    expect(IDS).toEqual(expect.arrayContaining(['kotokoto', 'minato', 'sora', 'yama']));
    for (const id of IDS) expect(s.maps[id], id).toMatchObject({ phase: 'PEACEFUL', bossWins: id === 'kotokoto' ? 2 : 1, open: [], facilities: Object.fromEntries(MAPS[id]!.facilities.map((f) => [f.id, 3])), gifts: MAPS[id]!.gifts });
  });
  it.each(IDS)('クリア済みにしたマップは、平和なまま遊べて、次の襲来と復興もふつうに進む：%s', (id) => {
    const g = newGame(1, memoryStorage(), id); clearMaps(g.store, [id]); g.reload();
    expect(g.sim.phase).toBe('PEACEFUL'); step(g, 60); expect(g.sim.phase).toBe('PEACEFUL'); expect(g.sim.facilities.list.every((f) => f.level === 3 && !f.halted)).toBe(true);
    clock.shift(T.play); step(g, 0.2); until(g, (s) => s.ended, 60); finishRest(g.store); g.reload();
    expect(g.sim.phase).toBe('DEVASTATED'); reach(g, 'PEACEFUL', 4, 400); expect(g.map.bossWins).toBe(2);
  });
  it('マップのリセットは、そのマップだけ', () => {
    const g = begun(); clearMaps(g.store, ['minato']); const before = saveOf(g);
    resetMap(g.store, 'kotokoto');
    expect(saveOf(g)).toEqual({ ...before, maps: { ...before.maps, kotokoto: defaultMapSave() } });
  });
  it('全リセットのあと、旧版の写しがあっても、消した記録は戻らない', () => {
    const old = JSON.stringify({ version: 1, coins: 999, lastGrant: '2026-01-01', upgrades: {} });
    const storage = memoryStorage({ [SAVE_KEY]: old }), store = createGameStore(storage);
    expect(storage.getItem(backupKey(1))).toBe(old); store.getState().enterMap('kotokoto');
    wipeSave(store, storage);
    expect([1, 2].map((v) => storage.getItem(backupKey(v)))).toEqual([null, null]);
    expect(createGameStore(storage).getState().save).toMatchObject({ coins: 0, lastGrant: null, session: null, maps: { kotokoto: { played: false } } });
  });
});

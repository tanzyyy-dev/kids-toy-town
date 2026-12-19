import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { buyFacility, endSessionIfDue, isStale } from '../game/core/bind';
import { clock } from '../game/core/clock';
import { MAPS } from '../game/maps';
import { withMap } from '../game/systems/economy/economy';
import { createGameStore } from '../game/state/store';
import { backupKey, defaultSave, parseSave, SAVE_KEY, SAVE_VERSION } from '../persistence/save';
import { kid, memoryStorage, newGame, noon, raw, reach, step, until } from './play';

const T = BALANCE.session, MIN = 60_000;
beforeEach(noon);
afterEach(() => clock.reset());

describe('マップごとの進み具合', () => {
  it('はじめから、どのマップも選べる', () => {
    for (const id of Object.keys(MAPS)) {
      const g = newGame(1, memoryStorage(), id);
      expect(g.store.getState().save).toMatchObject({ mapId: id, coins: BALANCE.economy.initialCoins });
      expect(g.map.played).toBe(true);
      expect(Object.entries(g.store.getState().save.maps).filter(([k]) => k !== id).every(([, m]) => !m.played)).toBe(true);
    }
  });
  it('別のマップで遊んでも、もう一方は変わらない。コインだけが共通', () => {
    const g = newGame(); reach(g, 'RECOVERY', 4, 120); step(g, 60, kid(g, 4));
    g.sim.suspend();
    const before = structuredClone(g.map), coins = g.coins;
    g.move('minato');
    expect(g.sim.phase).toBe('INTRO'); expect(g.coins).toBe(coins);
    reach(g, 'RECOVERY', 4, 120); step(g, 40, kid(g, 4));
    expect(g.store.getState().save.maps.kotokoto).toEqual(before);
    g.move('kotokoto');
    expect(g.map).toMatchObject({ phase: before.phase, facilities: before.facilities, epoch: before.epoch });
    // はじめの襲来は、二度と起きない
    let boss = false; step(g, 20, (s) => { boss ||= !!s.encounter; });
    expect(boss).toBe(false);
  });
  it('直している途中で移ると、そこで止まり、戻ると続きから始まる', () => {
    const g = newGame(); reach(g, 'DEVASTATED', 99, 60);
    g.sim.doGoal();
    const p = until(g, (s) => s.incidents.list.some((i) => i.state === 'working' && i.progress > 0.4), 40);
    expect(p).toBeGreaterThan(0);
    const i = g.sim.incidents.list.find((x) => x.state === 'working')!, id = i.id, done = i.progress;
    g.sim.suspend();
    expect(raw(g.storage).maps.kotokoto.work).toHaveLength(1);
    g.move('minato'); step(g, 30);
    g.move('kotokoto');
    const back = g.sim.incidents.all.get(id)!;
    expect(back.progress).toBeGreaterThanOrEqual(done - 0.01); expect(back.progress).toBeLessThan(done + 0.05);
    until(g, (s) => !s.incidents.all.has(id) || s.incidents.all.get(id)!.state === 'done', 60);
    expect(g.sim.stats.rescued).toBe(1); expect(g.coins).toBe(110);
  });
  it('襲来・再戦・パレードの途中で移っても、行き来しても、進めなくならない', () => {
    for (const phase of ['BOSS_INVASION', 'BOSS_BATTLE', 'VICTORY_PARADE'] as const) for (const [a, b] of [['kotokoto', 'minato'], ['minato', 'kotokoto'], ['sora', 'kotokoto'], ['minato', 'sora'], ['yama', 'kotokoto'], ['sora', 'yama']] as const) {
      const g = newGame(1, memoryStorage(), a);
      if (phase !== 'BOSS_INVASION') for (const f of g.sim.facilities.list) g.store.getState().mutate((s) => withMap(s, { facilities: { ...s.maps[a]!.facilities, [f.def.id]: 3 } }));
      if (phase !== 'BOSS_INVASION') g.reload();
      g.sim.debugPhase(phase); step(g, 4);
      g.move(b); step(g, 3); g.move(a);
      expect(g.sim.encounter, `${a} ${phase}`).toBeNull();
      reach(g, phase === 'BOSS_INVASION' ? 'RECOVERY' : 'PEACEFUL', 4, 400);
    }
  });
  it('4つのマップを順番に移っても、それぞれの進み具合が残る', () => {
    const g = newGame(), was: Record<string, unknown> = {};
    for (const id of ['kotokoto', 'minato', 'sora', 'yama']) { if (id !== 'kotokoto') g.move(id); reach(g, 'RECOVERY', 4, 120); step(g, 30, kid(g, 4)); g.sim.suspend(); was[id] = structuredClone(g.map); }
    for (const id of ['kotokoto', 'minato', 'sora', 'yama']) expect(g.store.getState().save.maps[id]).toEqual(was[id]);
    g.move('sora'); expect(g.sim.air).toBeTruthy(); expect(g.sim.sea).toBeFalsy(); expect(g.sim.encounter).toBeNull();
    g.move('yama'); expect(g.sim.railway).toBeTruthy(); expect(g.sim.ropeway).toBeTruthy(); expect(g.sim.air).toBeFalsy();
    g.move('kotokoto'); expect(g.sim.railway).toBeFalsy(); expect(g.sim.ropeway).toBeFalsy();
  });
  it('やまタウンで30分たつと、列車とロープウェイが止まってからヤマゴロンが来て、ほかのマップは変わらない', () => {
    const g = newGame(); g.sim.debugPhase('PEACEFUL'); g.move('yama'); g.sim.debugPhase('PEACEFUL'); step(g, 40);
    const other = structuredClone(g.store.getState().save.maps.kotokoto); clock.shift(T.play);
    expect(endSessionIfDue(g.store, g.sim)).toBe(true); until(g, (s) => !!s.encounter, 20); expect(g.sim.encounter!.boss.def.id).toBe('yamagoron');
    until(g, (s) => s.ended, 60);
    expect(g.sim.railway!.trains.every((t) => t.at !== null && t.speed < 1e-6)).toBe(true); expect(g.sim.ropeway!.moving).toBe(false);
    expect(g.store.getState().save.maps.kotokoto).toEqual(other); expect(g.store.getState().save.maps.yama!.phase).toBe('COOLDOWN');
    clock.shift(T.rest); g.reload(); expect(g.sim.phase).toBe('DEVASTATED');
    reach(g, 'RECOVERY', 4, 120); until(g, (s) => s.railway!.trains.some((t) => t.speed > 0.5), 200, kid(g, 4));
  });
  it('そらタウンで30分たつと、ソラポッポが滑走路に来て、ほかのマップは変わらない', () => {
    const g = newGame(); g.sim.debugPhase('PEACEFUL'); g.move('sora'); g.sim.debugPhase('PEACEFUL'); step(g, 40);
    const other = structuredClone(g.store.getState().save.maps.kotokoto); clock.shift(T.play);
    expect(endSessionIfDue(g.store, g.sim)).toBe(true); until(g, (s) => !!s.encounter, 20); expect(g.sim.encounter!.boss.def.id).toBe('sorapoppo');
    until(g, (s) => s.ended, 40);
    expect(g.store.getState().save.maps.kotokoto).toEqual(other); expect(g.store.getState().save.maps.sora!.phase).toBe('COOLDOWN');
    clock.shift(T.rest); g.reload(); expect(g.sim.phase).toBe('DEVASTATED'); expect(g.sim.air!.civil.every((a) => a.parked || a.state === 'AWAY')).toBe(true);
  });
  it('離れたマップの街が遅れて書きこんでも、いまのマップには混ざらない', () => {
    const g = newGame(), old = g.sim; old.debugPhase('PEACEFUL');
    g.move('minato'); const m = structuredClone(g.store.getState().save);
    old.suspend();
    expect(g.store.getState().save).toEqual(m);
  });
});

describe('マップをまたいで共通のもの', () => {
  it('毎日の100コインは、ゲーム全体で1日1回', () => {
    const g = newGame(); g.move('minato'); g.move('kotokoto'); g.move('minato');
    expect(g.coins).toBe(100);
    clock.shift(24 * 60 * MIN); g.store.getState().endSession(); clock.shift(2 * 60 * MIN);
    g.move('kotokoto'); g.move('minato');
    expect(g.coins).toBe(200);
  });
  it('TOPでは始まらず、最初にマップを選んだときに30分が始まる。移っても、のびない', () => {
    const store = createGameStore(memoryStorage());
    store.getState().checkDaily(); clock.shift(50 * MIN);
    expect(store.getState().session().kind).toBe('none');
    const g = newGame(); clock.shift(10 * MIN); g.move('minato'); clock.shift(10 * MIN); g.move('kotokoto');
    expect(g.store.getState().session()).toMatchObject({ kind: 'play', warning: true });
    expect((g.store.getState().session() as { left: number }).left / MIN).toBeCloseTo(10, 1);
  });
  it('30分たつと、いま遊んでいるマップだけに、そのマップのボスが来る', () => {
    const g = newGame(); g.sim.debugPhase('PEACEFUL'); g.move('minato'); g.sim.debugPhase('PEACEFUL'); step(g, 1);
    const other = structuredClone(g.store.getState().save.maps.kotokoto);
    clock.shift(T.play);
    expect(endSessionIfDue(g.store, g.sim)).toBe(true);
    until(g, (s) => !!s.encounter, 20);
    expect(g.sim.encounter!.boss.def.id).toBe('takopon');
    until(g, (s) => s.ended, 40);
    expect(g.store.getState().save.maps.kotokoto).toEqual(other);
    expect(g.store.getState().save.maps.minato!.phase).toBe('COOLDOWN');
  });
  it('TOPにいるあいだに30分たっても、最後に遊んだマップが一度だけ壊れ、マップを変えても休憩は飛ばせない', () => {
    const g = newGame(); g.sim.debugPhase('PEACEFUL'); g.move('minato'); g.sim.debugPhase('PEACEFUL'); g.sim.suspend();
    const other = structuredClone(g.store.getState().save.maps.kotokoto), epoch = g.map.epoch;
    clock.shift(T.play + MIN);
    for (const id of ['kotokoto', 'minato', 'sora', 'yama', 'kotokoto']) expect(g.store.getState().enterMap(id)).toBe(false);
    expect(g.store.getState().endSession()).toBe(false);
    expect(g.store.getState().save).toMatchObject({ mapId: 'minato' });
    expect(g.store.getState().save.maps.kotokoto).toEqual(other);
    expect(g.map).toMatchObject({ phase: 'COOLDOWN', epoch: epoch + 1 });
    clock.shift(T.rest);
    // 休憩が明けたら、どちらでも選べる
    expect(g.store.getState().enterMap('kotokoto')).toBe(true);
    expect(g.store.getState().save.maps.kotokoto!.phase).toBe('PEACEFUL');
    // 実際の時計も進むので、ちょうど30分とは限らない
    const st = g.store.getState().session(); expect(st).toMatchObject({ kind: 'play', warning: false });
    expect(st.kind === 'play' && T.play - st.left).toBeGreaterThanOrEqual(0); expect(st.kind === 'play' && T.play - st.left).toBeLessThan(1000);
    expect(g.store.getState().enterMap('minato')).toBe(true);
    expect(g.map.phase).toBe('DEVASTATED');
  });
  it('ほかのタブが別のマップへ移ったら、古いタブの街は書きこまない', () => {
    const st = memoryStorage(), g = newGame(1, st); g.sim.debugPhase('PEACEFUL'); step(g, 0.2);
    const tab = createGameStore(st); tab.getState().enterMap('minato');
    g.store.getState().refresh(); const maps = raw(st).maps;
    g.sim.suspend(); step(g, 1);
    expect(raw(st).maps).toEqual(maps);
  });
});

describe('知らせが届く前の、古いタブ', () => {
  // 1つ目のタブは、2つ目がみなとへ移ったことをまだ知らない
  const twoTabs = () => {
    const st = memoryStorage(), g = newGame(1, st); g.sim.debugPhase('PEACEFUL'); step(g, 0.2);
    createGameStore(st).getState().enterMap('minato');
    return { st, g, before: raw(st) };
  };
  it('街の状態も報酬も、別のマップに書かない', () => {
    const { st, g, before } = twoTabs();
    g.sim.suspend(); expect(raw(st)).toEqual(before);
    const h = twoTabs();
    expect(h.g.store.getState().reward('1|1|fire|houseA', 10, 'kotokoto')).toBe(0);
    expect(raw(h.st)).toEqual(h.before);
  });
  it('施設を買っても、別のマップには建たず、コインも減らない', () => {
    const { st, g, before } = twoTabs();
    expect(buyFacility(g.store, g.sim, 'fire')).toBe(false);
    expect(buyFacility(g.store, g.sim, 'hospital')).toBe(false);
    expect(raw(st)).toEqual(before); expect(isStale(g.store, g.sim)).toBe(true);
  });
  it('襲来が始まる時刻でも、終わりの時刻でも落ちず、最後に選んだマップだけが一度壊れる', () => {
    const st = memoryStorage(), g = newGame(1, st), b = createGameStore(st); b.getState().enterMap('minato');
    step(g, 12); expect(raw(st).maps.kotokoto).toMatchObject({ epoch: 0 }); expect(raw(st).maps.minato).toMatchObject({ epoch: 0, phase: 'INTRO' });
    clock.shift(T.play);
    const h = twoTabs(); clock.shift(T.play);
    expect(endSessionIfDue(h.g.store, h.g.sim)).toBe(true); step(h.g, 2);
    expect(isStale(h.g.store, h.g.sim)).toBe(true);
    expect(raw(h.st).maps.kotokoto).toEqual(h.before.maps.kotokoto); expect(raw(h.st).maps.minato).toMatchObject({ epoch: 1, phase: 'COOLDOWN' });
  });
  it('同じマップの2つのタブでは、終わりを先に済ませた方だけが演出をし、もう一方はしまう', () => {
    const st = memoryStorage(), a = newGame(1, st), b = newGame(1, st); clock.shift(T.play);
    expect([endSessionIfDue(a.store, a.sim), endSessionIfDue(b.store, b.sim)]).toEqual([true, false]);
    expect([isStale(a.store, a.sim), isStale(b.store, b.sim)]).toEqual([false, true]);
    until(a, (s) => s.ended, 40); expect(isStale(a.store, a.sim)).toBe(false);
  });
});

describe('v2 からの移行', () => {
  const v2 = () => {
    const { work: _w, played: _p, ...town } = { ...defaultSave().maps.kotokoto!, phase: 'RECOVERY', facilities: { fire: 3, police: 1 }, epoch: 2, seq: 9, open: ['2|4|tree|treeA'], rewarded: ['2|1|building|houseA'], damage: 9, bossWins: 1, gifts: ['ferris'], stats: { rescued: 5, repaired: 8, built: 4 } };
    return { version: 2, coins: 345, lastGrant: '2026-12-18', sound: { muted: true, bgm: 0.2, se: 0.3 }, mapId: 'kotokoto', maps: { kotokoto: town }, session: { startedAt: 1000, endsAt: 1000 + T.play, restUntil: 1000 + T.play + T.rest, warned: true, ended: false } };
  };
  it('何も失わず、みなとタウンを未プレイとして足す', () => {
    const old = v2(), s = parseSave(JSON.stringify(old));
    expect(s).toMatchObject({ version: SAVE_VERSION, coins: 345, lastGrant: '2026-12-18', sound: old.sound, mapId: 'kotokoto' });
    expect(s.maps.kotokoto).toMatchObject({ ...old.maps.kotokoto, played: true, work: [] });
    expect(s.maps.minato).toMatchObject({ played: false, phase: 'INTRO', facilities: {} });
    expect(s.session).toMatchObject({ startedAt: 1000, warned: true, ended: false });
  });
  it('v3 のセーブには、そらタウンだけを未プレイとして足す', () => {
    const all = defaultSave().maps, maps: typeof all = Object.fromEntries(Object.entries(all).filter(([k]) => k !== 'sora'));
    const old = { ...defaultSave(), coins: 777, mapId: 'minato', maps: { ...maps, minato: { ...maps.minato!, played: true, phase: 'PEACEFUL', facilities: { fire: 3 }, bossWins: 2, work: [] } } };
    const s = parseSave(JSON.stringify(old));
    expect(s).toMatchObject({ version: SAVE_VERSION, coins: 777, mapId: 'minato' });
    expect(s.maps.minato).toEqual(old.maps.minato); expect(s.maps.kotokoto).toEqual(maps.kotokoto);
    expect(s.maps.sora).toMatchObject({ played: false, phase: 'INTRO', facilities: {} });
    expect(Object.keys(s.maps).sort()).toEqual(['kotokoto', 'minato', 'sora', 'yama']);
  });
  it('3マップ時代のセーブには、やまタウンだけを未プレイとして足す。コインも進み具合も、そのまま', () => {
    const maps: Record<string, unknown> = { ...defaultSave().maps }; delete maps.yama;
    for (const [n, id] of ['kotokoto', 'minato', 'sora'].entries()) maps[id] = { ...defaultSave().maps[id]!, played: true, phase: 'PEACEFUL', bossWins: n + 1, facilities: { fire: 3 }, gifts: n };
    const old = { ...defaultSave(), coins: 1234, mapId: 'sora', maps, session: { startedAt: 1000, endsAt: 1000 + T.play, restUntil: 1000 + T.play + T.rest, warned: true, ended: false } }, s = parseSave(JSON.stringify(old));
    expect(s).toMatchObject({ coins: 1234, mapId: 'sora' }); expect(s.session).toMatchObject({ startedAt: 1000, warned: true });
    for (const id of ['kotokoto', 'minato', 'sora']) expect(s.maps[id]).toMatchObject({ phase: 'PEACEFUL', facilities: { fire: 3 }, played: true });
    expect(['kotokoto', 'minato', 'sora'].map((id) => s.maps[id]!.bossWins)).toEqual([1, 2, 3]);
    expect(s.maps.yama).toMatchObject({ played: false, phase: 'INTRO', facilities: {}, bossWins: 0 });
  });
  it('どのマップの壊滅リストも、助け役の人を残す', () => {
    for (const M of Object.values(MAPS)) for (const list of [M.wreck, M.sessionWreck]) {
      // 人を使う事件は、名指しの rescue だけ。ほかの事件が、最後のひとりを連れていかないようにする
      expect(list.filter((w) => M.incidents[w.split('|')[0] as keyof typeof M.incidents]!.person && !w.startsWith('rescue|')), M.id).toEqual([]);
      expect(list, M.id).not.toContain(`rescue|${M.hero}`);
    }
  });
  it('何度読んでも同じ。元のデータの写しを残す', () => {
    const before = JSON.stringify(v2()), st = memoryStorage({ [SAVE_KEY]: before });
    const a = createGameStore(st).getState().save, b = createGameStore(st).getState().save;
    expect(b).toEqual(a); expect(parseSave(JSON.stringify(a))).toEqual(a);
    expect(st.data.get(backupKey(2))).toBe(before);
  });
  it('知らないマップや壊れた値があっても、読めるものは残す', () => {
    const s = parseSave(JSON.stringify({ ...v2(), mapId: 'umi', maps: { ...v2().maps, umi: { phase: 'PEACEFUL' }, minato: 'x' } }));
    expect(s.mapId).toBe('kotokoto'); expect(s.coins).toBe(345); expect(s.maps.kotokoto!.facilities).toEqual({ fire: 3, police: 1 }); expect(s.maps.minato!.phase).toBe('INTRO');
  });
});

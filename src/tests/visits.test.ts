import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { createTown, isStale } from '../game/core/bind';
import { clock } from '../game/core/clock';
import { normalizeSession } from '../game/core/session';
import { planVisits, type Visit } from '../game/core/visits';
import { MAPS } from '../game/maps';
import { nextVisitNow, replanVisits, sessionAt, tryAlert, visitNow } from '../game/state/debug';
import { callingElsewhere, createGameStore } from '../game/state/store';
import { defaultMapSave, parseSave } from '../persistence/save';
import { stageOf } from '../ui/Top';
import { Rng } from '../utils/math';
import { memoryStorage, newGame, noon, raw, reach, step, until, type Game } from './play';

const MIN = 60_000, T = BALANCE.session, V = BALANCE.visits, IDS = Object.keys(MAPS);
beforeEach(noon);
afterEach(() => clock.reset());

const full = (id: string) => Object.fromEntries(MAPS[id]!.facilities.map((f) => [f.id, f.levels.length]));
const cleared = (id: string) => ({ ...defaultMapSave(), played: true, phase: 'PEACEFUL' as const, bossWins: 1, paradeDone: true, facilities: full(id), gifts: [...MAPS[id]!.gifts], epoch: 1, seq: 40 });
const save = (g: Game) => g.store.getState().save;
const visits = (g: Game) => save(g).session!.visits;
/** done のマップを平和にして、新しい30分を at で始める */
function world(at = 'kotokoto', done: string[] = IDS) {
  const g = newGame(1, memoryStorage(), at);
  g.store.getState().mutate((s) => ({ ...s, coins: 500, session: null, maps: { ...s.maps, ...Object.fromEntries(done.map((id) => [id, cleared(id)])) } }));
  g.reload();
  return g;
}
/** 予定を、決まった順番と時刻にする */
const order = (g: Game, list: [string, number][]) => g.store.getState().mutate((s) => ({ ...s, session: { ...s.session!, visits: list.map(([map, min]): Visit => ({ map, at: min * MIN, state: 'wait', told: false, metal: false })) } }));
const state = (g: Game, id: string) => visits(g).find((v) => v.map === id)!.state;
/** 画面の、0.5秒ごとの確認と同じ */
const tick = (g: Game) => { if (g.store.getState().settleVisits(save(g).mapId)) g.sim.back = true; };
const rest = (g: Game) => { clock.shift(T.play); g.store.getState().endSession(); clock.shift(T.rest + 1000); };

describe('予定', () => {
  it('4つの時間帯に1マップずつ。順番も時刻も、毎回ちがう', () => {
    const orders = new Set<string>(), firsts = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const list = planVisits(IDS, new Rng(seed));
      expect(list.map((v) => v.map).sort()).toEqual([...IDS].sort());
      list.forEach((v, i) => { const [a, b] = V.windows[i]!; expect(v.at).toBeGreaterThanOrEqual(a); expect(v.at).toBeLessThanOrEqual(b); expect(v).toMatchObject({ state: 'wait', told: false }); if (i) expect(v.at - list[i - 1]!.at).toBeGreaterThanOrEqual(3 * MIN); });
      orders.add(list.map((v) => v.map).join()); firsts.add(list[0]!.at);
    }
    expect(orders.size).toBe(24); expect(firsts.size).toBeGreaterThan(190);
    expect(Math.max(...V.windows.map((w) => w[1]))).toBeLessThan(V.lastCall); expect(V.lastCall).toBeLessThan(T.play);
  });
  it('全マップをクリアするまでは、予定はなく、これまでと同じ', () => {
    const g = world('kotokoto', ['kotokoto', 'minato', 'sora']);
    expect(visits(g)).toEqual([]);
    rest(g); g.move('minato');
    expect(visits(g)).toEqual([]); expect(g.map.back).toBe(true);
  });
  it('遊んでいる途中で4つ目をクリアしても、次のセッションから始まる', () => {
    const g = world('kotokoto', ['kotokoto', 'minato', 'sora']);
    g.store.getState().mutate((s) => ({ ...s, maps: { ...s.maps, yama: cleared('yama') } }));
    g.move('yama'); g.move('sora'); expect(visits(g)).toEqual([]);
    rest(g); g.move('yama'); expect(visits(g)).toHaveLength(4);
  });
  it('移動・TOP・開き直し・閉じて開く、のどれでも変わらない。次の30分では新しくなる', () => {
    const g = world(), plan = visits(g);
    expect(plan).toHaveLength(4);
    g.move('sora'); g.sim.suspend(); g.reload(); clock.shift(MIN); g.move('kotokoto');
    expect(visits(g)).toEqual(plan);
    expect(createGameStore(g.storage).getState().save.session!.visits).toEqual(plan);
    rest(g); g.move('minato');
    expect(visits(g)).toHaveLength(4); expect(visits(g)).not.toEqual(plan); expect(visits(g).every((v) => v.state === 'wait')).toBe(true);
  });
  it('休憩明けの再襲来の約束とは、重ならない', () => {
    const g = world();
    g.store.getState().mutate((s) => ({ ...s, maps: { ...s.maps, sora: { ...s.maps.sora!, back: true } } }));
    order(g, []); rest(g); g.move('minato');
    expect(Object.values(save(g).maps).some((m) => m.back)).toBe(false);
    order(g, [['sora', 20]]); step(g, BALANCE.peace.returnAfter + 15, () => tick(g));
    expect(g.sim.phase).toBe('PEACEFUL');
  });
  it('端末の時計を戻しても、予定はなくならない', () => {
    const g = world(), s = save(g).session!;
    expect(normalizeSession(s, s.startedAt - 60 * MIN).visits).toEqual(s.visits);
  });
});

describe('いない街への襲来', () => {
  it('時刻が来たらボスが1回だけ待ちはじめる。街はまだ壊れず、コインも減らない', () => {
    const g = world('kotokoto'); order(g, [['minato', 4], ['sora', 10]]);
    g.store.getState().mutate((s) => ({ ...s, builds: { ...s.builds, unlocked: true } }));
    const was = save(g);
    clock.shift(3.9 * MIN); tick(g); expect(save(g).maps).toEqual(was.maps);
    clock.shift(0.2 * MIN); tick(g); const once = save(g); tick(g); g.store.getState().refresh(); tick(g);
    expect(save(g)).toEqual(once);
    expect(once.maps.minato).toEqual({ ...was.maps.minato, raid: 'normal' });
    expect(once).toMatchObject({ coins: was.coins, builds: was.builds, mapId: 'kotokoto' });
    expect(once.maps.sora).toEqual(was.maps.sora); expect(once.maps.kotokoto).toEqual(was.maps.kotokoto);
    expect(isStale(g.store, g.sim)).toBe(false);
  });
  it.each(IDS)('訪ねると、そこから復興・再戦・パレードができ、報酬は壊れた数のぶんだけ：%s', (id) => {
    const at = IDS.find((x) => x !== id)!, g = world(at); order(g, [[id, 4]]);
    clock.shift(5 * MIN); tick(g); g.move(id);
    // 着いたら、いつもどおりの街に、すぐボスが来て暴れる
    expect(g.sim.phase).toBe('PEACEFUL'); expect(until(g, (s) => s.phase === 'BOSS_INVASION', 4)).toBeLessThan(3.5);
    expect(g.map).toMatchObject({ raid: null, epoch: 2, bossWins: 1, facilities: full(id), gifts: MAPS[id]!.gifts, back: false });
    expect(g.map.open.filter((o) => o.includes('|facility|'))).toHaveLength(4);
    until(g, (s) => s.phase === 'DEVASTATED', 60);
    const coins = g.coins, broken = g.map.open.length;
    expect(reach(g, 'BOSS_READY', 4, 150)).toBeLessThan(120);
    expect(g.coins).toBe(coins + broken * 10);
    reach(g, 'PEACEFUL', 4, 200);
    expect(g.map).toMatchObject({ bossWins: 2, facilities: full(id) });
    // 同じセッションでは、もう来ない
    step(g, 60, () => tick(g)); expect(g.sim.phase).toBe('PEACEFUL');
  }, 60_000);
  it('もう壊れている街・直している途中の街・再戦の前の街には重ならない', () => {
    for (const phase of ['DEVASTATED', 'RECOVERY', 'BOSS_READY', 'BOSS_BATTLE', 'COOLDOWN'] as const) {
      const g = world('kotokoto'); order(g, [['minato', 4]]);
      g.store.getState().mutate((s) => ({ ...s, maps: { ...s.maps, minato: { ...s.maps.minato!, phase } } }));
      const was = save(g).maps.minato; clock.shift(5 * MIN); tick(g);
      expect(save(g).maps.minato, phase).toEqual(was); expect(state(g, 'minato')).toBe('skip'); expect(g.store.getState().claimAlert('kotokoto')).toBeNull();
    }
  });
  it('放っておいても悪くならず、次のセッションでも直せる', () => {
    const g = world('kotokoto'); order(g, [['minato', 4]]); clock.shift(5 * MIN); tick(g);
    const was = save(g).maps.minato; rest(g); g.move('sora'); order(g, [['minato', 4]]); clock.shift(5 * MIN); tick(g);
    expect(was).toMatchObject({ raid: 'normal', phase: 'PEACEFUL' }); expect(save(g).maps.minato).toEqual(was);
    g.move('minato'); until(g, (s) => s.phase === 'BOSS_INVASION', 4);
  });
  it('2つのタブが同時に見ても、壊れるのも知らせるのも1回だけ', () => {
    const g = world('kotokoto'); order(g, [['minato', 4]]);
    const b = createGameStore(g.storage); clock.shift(5 * MIN);
    g.store.getState().settleVisits('kotokoto'); b.getState().settleVisits('kotokoto');
    expect(raw(g.storage).maps.minato).toMatchObject({ raid: 'normal', epoch: 1 });
    expect([g.store.getState().claimAlert('kotokoto'), b.getState().claimAlert('kotokoto')]).toEqual(['minato', null]);
  });
});

describe('いま遊んでいる街への襲来', () => {
  it('落ちついてから、いつもの襲来が1回だけ始まる', () => {
    const g = world('sora'); order(g, [['sora', 4]]); step(g, 30, () => tick(g)); expect(g.sim.phase).toBe('PEACEFUL');
    clock.shift(4 * MIN); until(g, (s) => s.phase === 'BOSS_INVASION', 90, () => tick(g));
    expect(g.map).toMatchObject({ epoch: 2, bossWins: 1, facilities: full('sora') }); expect(visits(g)[0]).toMatchObject({ state: 'came', told: true });
    reach(g, 'PEACEFUL', 4, 400); step(g, 60, () => tick(g));
    expect(g.sim.phase).toBe('PEACEFUL'); expect(g.map).toMatchObject({ epoch: 2, bossWins: 2 });
  }, 60_000);
  it.each(IDS)('おてつだいや来客の途中に番が来ても、片づいてから必ず始まる：%s', (id) => {
    for (const [seed, wait] of [[1, 18], [2, 50], [3, 130], [4, 260]] as const) {
      noon(); const g = world(id); g.sim = createTown(g.store, seed); order(g, []); step(g, wait); order(g, [[id, 0]]);
      expect(until(g, (s) => s.phase === 'BOSS_INVASION', 110, () => tick(g)), `${seed}`).toBeLessThan(100);
    }
  }, 60_000);
  it('始まる前にほかの街へ移ったら、いない街への襲来になる', () => {
    const g = world('sora'); order(g, [['sora', 4]]); clock.shift(4 * MIN); tick(g); expect(g.sim.back).toBe(true);
    expect(save(g).maps.sora!.phase).toBe('PEACEFUL');
    g.move('yama'); tick(g);
    expect(save(g).maps.sora).toMatchObject({ phase: 'PEACEFUL', raid: 'normal', epoch: 1 }); expect(state(g, 'sora')).toBe('came');
  });
  it('復興・再戦・パレードの途中なら、重ねて来ない', () => {
    for (const p of ['DEVASTATED', 'BOSS_READY', 'BOSS_BATTLE', 'VICTORY_PARADE'] as const) {
      const g = world('sora'); order(g, [['sora', 4]]); g.sim.debugPhase(p); const epoch = g.map.epoch;
      clock.shift(4 * MIN); tick(g);
      expect(g.sim.back, p).toBe(false); expect(state(g, 'sora')).toBe('skip'); expect(g.map.epoch).toBe(epoch);
    }
  });
  it('30分の終わりが近ければ、もう始めない', () => {
    const g = world('sora'); order(g, [['sora', 22]]); clock.shift(V.lastCall + MIN); tick(g);
    expect(g.sim.back).toBe(false); expect(state(g, 'sora')).toBe('skip'); expect(g.map.phase).toBe('PEACEFUL');
  });
});

describe('緊急ニュース', () => {
  it('1つの襲来につき1回。たまっていても、いちばん新しい1つだけ', () => {
    const g = world('kotokoto'), st = g.store.getState(); order(g, [['minato', 4], ['sora', 10], ['yama', 16]]);
    expect(st.claimAlert('kotokoto')).toBeNull();
    clock.shift(5 * MIN); tick(g); expect(st.claimAlert('kotokoto')).toBe('minato'); expect(st.claimAlert('kotokoto')).toBeNull();
    clock.shift(12 * MIN); tick(g); expect(st.claimAlert('kotokoto')).toBe('yama'); expect(st.claimAlert('kotokoto')).toBeNull();
    g.reload(); expect(g.store.getState().claimAlert('kotokoto')).toBeNull();
    expect(callingElsewhere(save(g), 'kotokoto')).toBe(true);
  });
  it('自分で訪ねた街のことは、もう知らせない', () => {
    const g = world('kotokoto'); order(g, [['minato', 4]]); clock.shift(5 * MIN); g.move('minato');
    until(g, (s) => s.phase === 'BOSS_INVASION', 4); expect(callingElsewhere(save(g), 'minato')).toBe(false);
    g.move('kotokoto'); expect(g.store.getState().claimAlert('kotokoto')).toBeNull();
  });
  it('30分の終わりが近いときと、休憩中は呼びに行かせない', () => {
    const g = world('kotokoto'); order(g, [['minato', 22]]); clock.shift(V.lastCall + MIN); tick(g);
    expect(save(g).maps.minato!.raid).toBe('normal'); expect(g.store.getState().claimAlert('kotokoto')).toBeNull();
    const h = world('kotokoto'); order(h, [['minato', 4]]); clock.shift(5 * MIN); tick(h); clock.shift(T.play); h.store.getState().endSession();
    expect(h.store.getState().claimAlert('kotokoto')).toBeNull(); expect(callingElsewhere(save(h), null)).toBe(false);
  });
});

describe('30分の終わり・休憩・セーブ', () => {
  it('閉じているあいだに過ぎた予定は、次に開いたときに反映する。最後のマップは終わりの襲来だけ', () => {
    const g = world('kotokoto'); order(g, [['minato', 4], ['kotokoto', 10], ['sora', 16]]); g.sim.suspend();
    clock.shift(5 * 60 * MIN); const s = createGameStore(g.storage).getState();
    expect(s.settleVisits(null)).toBe(false); expect(s.endSession()).toBe(true); expect(s.endSession()).toBe(false);
    const m = raw(g.storage).maps;
    expect(m.minato).toMatchObject({ phase: 'PEACEFUL', raid: 'normal' }); expect(m.sora).toMatchObject({ phase: 'PEACEFUL', raid: 'normal' });
    expect(m.kotokoto).toMatchObject({ phase: 'COOLDOWN', epoch: 2 }); expect(m.yama).toMatchObject({ phase: 'PEACEFUL', epoch: 1 });
    expect(raw(g.storage).session.visits.map((v: Visit) => v.state)).toEqual(['came', 'skip', 'came']);
  });
  it('休憩中には来ない。時間も延びない', () => {
    const g = world('kotokoto'), ends = save(g).session!.endsAt; order(g, [['minato', 4]]);
    clock.shift(T.play); g.store.getState().endSession(); order(g, [['sora', 24]]); const was = save(g).maps;
    clock.shift(10 * MIN); tick(g); expect(save(g).maps).toEqual(was); expect(save(g).session!.endsAt).toBe(ends);
  });
  it('v6.7までのセーブは、そのまま読める。いまの30分には予定がなく、次から始まる', () => {
    const g = world('kotokoto'), old = raw(g.storage); delete old.session.visits;
    const s = parseSave(JSON.stringify(old));
    expect(s).toEqual({ ...save(g), session: { ...save(g).session!, visits: [] } });
  });
  it('こわれた予定は、読める分だけを使う。知らないマップは飛ばす', () => {
    const g = world('kotokoto'), old = raw(g.storage);
    old.session.visits = [null, 3, { map: 'minato', at: 'x', state: 'wait' }, { map: 'nowhere', at: 5, state: 'wait' }, { map: 'sora', at: 9, state: 'wait' }, { map: 'sora', at: 99, state: 'wait' }, { map: 'yama', at: 1, state: '?' }];
    expect(parseSave(JSON.stringify(old)).session!.visits).toEqual([{ map: 'nowhere', at: 5, state: 'wait', told: false, metal: false }, { map: 'sora', at: 9, state: 'wait', told: false, metal: false }]);
    g.store.getState().mutate(() => parseSave(JSON.stringify(old))); clock.shift(MIN); tick(g);
    expect(visits(g).map((v) => v.state)).toEqual(['skip', 'came']);
  });
  it('記録を初期化したら、予定も消える', () => { const g = world(); g.store.getState().reset(); expect(visits(g)).toEqual([]); });
});

it('TOPのカード：4つをクリアしたあとだけ、たいへん・復興中・対決を見分ける', () => {
  const m = cleared('sora'), at = (phase: typeof m.phase | 'DEVASTATED' | 'RECOVERY' | 'BOSS_READY', world: boolean) => stageOf({ ...m, phase } as Parameters<typeof stageOf>[0], world);
  expect([at('PEACEFUL', true), at('DEVASTATED', true), at('RECOVERY', true), at('BOSS_READY', true)]).toEqual(['peace', 'alarm', 'fixing', 'duel']);
  expect([at('PEACEFUL', false), at('DEVASTATED', false), at('RECOVERY', false)]).toEqual(['peace', 'won', 'won']);
});
it('デバッグ：いますぐ襲来・次の襲来・作り直し・ニュースだけ', () => {
  const g = world('kotokoto'); order(g, [['sora', 10], ['yama', 16]]);
  visitNow(g.store, 'minato'); tick(g); expect(save(g).maps.minato!.raid).toBe('normal');
  nextVisitNow(g.store); tick(g); expect(save(g).maps.sora!.raid).toBe('normal'); expect(save(g).maps.yama!.raid).toBeNull();
  g.store.getState().claimAlert('kotokoto'); tryAlert(g.store, 'yama'); expect(g.store.getState().claimAlert('kotokoto')).toBe('yama'); expect(save(g).maps.yama!.phase).toBe('PEACEFUL');
  sessionAt(g.store, 14); expect(visits(g)).toHaveLength(3);
  replanVisits(g.store); expect(visits(g).map((v) => v.state)).toEqual(['skip', 'skip', 'wait', 'wait']);
});

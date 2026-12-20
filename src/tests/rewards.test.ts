import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { endSessionIfDue } from '../game/core/bind';
import { clock } from '../game/core/clock';
import { MAPS } from '../game/maps';
import { createGameStore } from '../game/state/store';
import { defaultMapSave, parseSave, type MapSave } from '../persistence/save';
import { kid, memoryStorage, newGame, noon, raw, reach, step, until, type Game } from './play';

/** 報酬と、見せ場の状態が、どこで閉じても・移っても、なくならず、二重にもならないこと（v6.9） */
const T = BALANCE.session, E = BALANCE.economy, IDS = Object.keys(MAPS);
beforeEach(noon);
afterEach(() => clock.reset());

const full = (id: string) => Object.fromEntries(MAPS[id]!.facilities.map((f) => [f.id, f.levels.length]));
const cleared = (id: string, p: Partial<MapSave> = {}): MapSave => ({ ...defaultMapSave(), played: true, phase: 'PEACEFUL', bossWins: 1, paradeDone: true, facilities: full(id), gifts: [...MAPS[id]!.gifts], epoch: 1, seq: 40, ...p });
function at(id: string, p: Partial<MapSave> = {}) {
  const g = newGame(1, memoryStorage(), id);
  g.store.getState().mutate((s) => ({ ...s, coins: 0, session: { ...s.session!, visits: [] }, maps: Object.fromEntries(IDS.map((x) => [x, cleared(x, x === id ? p : {})])) }));
  g.reload();
  return g;
}
const other = (id: string) => IDS.find((x) => x !== id)!;
/** 再戦を、勝ちが決まった瞬間（大爆発）まで進める */
const toWin = (g: Game) => until(g, () => g.map.phase === 'VICTORY_PARADE', 260, kid(g, 3));
const leave: [string, (g: Game, id: string) => void][] = [
  ['リロード', (g) => g.reload()],
  ['ほかの街へ行って戻る', (g, id) => { g.move(other(id)); step(g, 2); g.move(id); }],
  ['閉じて、しばらくして開く', (g) => { g.sim.suspend(); clock.shift(60_000); g.reload(); }],
];

describe('再戦の勝ち', () => {
  it.each(leave)('大爆発のすぐあとに%sでも、もう同じボスとは戦わず、パレードから続く。勝ちは1回', (_, go) => {
    const g = at('kotokoto', { phase: 'BOSS_READY', epoch: 4 }); toWin(g);
    expect(g.sim.phase).toBe('BOSS_BATTLE'); expect(g.map).toMatchObject({ bossWins: 2, paradeDone: false, open: [] });
    const coins = g.coins; go(g, 'kotokoto');
    expect(g.sim.phase).toBe('VICTORY_PARADE'); expect(g.coins).toBe(coins);
    const seen = new Set<string>(); until(g, (s) => s.phase === 'PEACEFUL', 90, (s) => seen.add(s.phase));
    expect(seen.has('BOSS_BATTLE')).toBe(false); expect(seen.has('BOSS_READY')).toBe(false);
    expect(g.map).toMatchObject({ bossWins: 2, paradeDone: true }); expect(g.coins).toBe(coins + E.parade);
    go(g, 'kotokoto'); expect(g.sim.phase).toBe('PEACEFUL'); expect(g.coins).toBe(coins + E.parade);
  }, 60_000);
  it('勝つ前に閉じて再戦をやり直しても、同じ回のいたずらでは、コインは1回だけ', () => {
    const once = (retry: number) => { noon(); const g = at('kotokoto', { phase: 'BOSS_READY', epoch: 4 }); for (let n = 0; n < retry; n++) { until(g, (s) => s.phase === 'BOSS_BATTLE', 60, kid(g, 3)); step(g, 18, kid(g, 3)); expect(g.map.phase).toBe('BOSS_BATTLE'); g.reload(); expect(g.sim.phase).toBe('BOSS_READY'); } reach(g, 'PEACEFUL', 3, 400); return g; };
    const most = MAPS.kotokoto!.boss.battle.waves.length * Math.max(...MAPS.kotokoto!.boss.battle.raids.map((r) => r.length)) * 10 + E.parade;
    const g = once(3); expect(g.map.bossWins).toBe(2); expect(g.coins).toBeLessThanOrEqual(most);
  }, 60_000);
  it('見せ場のあいだだけ、ほかの街へ移れない', () => {
    const g = at('kotokoto', { phase: 'BOSS_READY', epoch: 4 }); expect(g.sim.locked).toBe(false);
    until(g, (s) => s.phase === 'BOSS_BATTLE', 60); let open = 0;
    const play = kid(g, 3); until(g, (s) => s.phase === 'PEACEFUL', 400, (s) => { play(); if (!s.locked && s.phase !== 'PEACEFUL') open++; });
    expect(open).toBe(0); expect(g.sim.locked).toBe(false);
  }, 60_000);
});

describe('パレードのごほうび', () => {
  const parade = (metal = false) => at('kotokoto', { phase: 'VICTORY_PARADE', epoch: 5, paradeDone: false, metal });
  it.each([[false, E.parade], [true, E.parade * 2]])('最後まで見ると1回だけもらえる（メタル：%s → %i枚）', (metal, n) => {
    const g = parade(metal); const told: string[] = []; g.sim.on((e) => { if (e.type === 'news') told.push(e.news.what); });
    until(g, (s) => s.phase === 'PEACEFUL', 90);
    expect(g.coins).toBe(n); expect(told.filter((t) => t === 'parade')).toHaveLength(1); expect(told.filter((t) => t === 'bonus')).toHaveLength(1);
    expect(g.map).toMatchObject({ paradeDone: true, metal: false });
  });
  it('もらった直後に閉じても、続きを見ても、2回目はない。途中で何度閉じても、なくならない', () => {
    const g = parade(); for (let n = 0; n < 3; n++) { step(g, 8); expect(g.coins).toBe(0); g.reload(); }
    until(g, () => g.coins === E.parade, 90); expect(g.sim.phase).toBe('VICTORY_PARADE'); g.reload();
    until(g, (s) => s.phase === 'PEACEFUL', 90); expect(g.coins).toBe(E.parade);
  });
  it('30分の終わりで途切れたら、次に来たときに受け取れる。1回だけ', () => {
    const g = parade(); step(g, 8); clock.shift(T.play); step(g, 0.2); until(g, (s) => s.ended, 60);
    expect(g.coins).toBe(0); expect(g.map).toMatchObject({ phase: 'COOLDOWN', due: [['5|parade', E.parade]] });
    expect(g.store.getState().collectDue('kotokoto')).toBe(0);
    clock.shift(T.rest + 1000); g.store.getState().mutate((s) => ({ ...s, lastGrant: '2999-01-01' })); g.move('kotokoto'); step(g, 3); expect(g.coins).toBe(E.parade); expect(g.map.due).toEqual([]);
    g.reload(); step(g, 3); expect(g.coins).toBe(E.parade); expect(g.sim.phase).not.toBe('VICTORY_PARADE');
  });
});

describe('追い返したごほうび', () => {
  /** いたずら者が来るまで、頼む。来たら、タップできる名前を返す */
  const call = (g: Game, id: string) => {
    const M = MAPS[id]!, kinds = M.trickle.map((t) => t.kind).filter((k) => M.incidents[k]!.prank && !M.incidents[k]!.person);
    for (let n = 0; n < 400; n++) {
      if (g.sim.stage(kinds[n % kinds.length]!)) {
        for (let t = 0; t < 30; t++) { step(g, 0.2); const a = g.sim.tappables().find((x) => x.id === 'animal' || x.id === 'rascal' || x.id === 'squirt'); if (a && (a.id !== 'animal' || Math.abs(g.sim.animal!.x) < 22)) return a.id; }
      }
      step(g, 0.5);
    }
    throw new Error('来ない');
  };
  it.each(IDS)('いたずらの前にタップすると20枚。連打しても、移っても、1ぴきにつき1回：%s', (id) => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 6; seed++) {
      noon(); const g = at(id); g.store.getState().patchMap({ jobIn: 900 }); g.reload(); step(g, seed);
      const before = g.coins, broken = g.sim.incidents.list.length; let got = 0;
      const who = call(g, id), c = g.coins;
      g.sim.on((e) => { if (e.type === 'reward' && e.big) got += e.amount; });
      for (let n = 0; n < 6; n++) g.sim.tap(who);
      seen.add(who);
      if (!got) { expect(g.sim.incidents.list.length + (g.coins - before)).toBeGreaterThan(broken); continue; }
      expect(got, who).toBe(E.shoo); expect(g.coins).toBe(c + E.shoo);
      g.move(other(id)); g.move(id); g.reload(); expect(g.coins).toBe(c + E.shoo);
    }
    expect(seen.size).toBeGreaterThan(0);
  }, 60_000);
  it('いたずらのあとのタップでは、もらえない。壊れた物の報酬は、いつもどおり', () => {
    const g = at('kotokoto'); let big = 0; g.sim.on((e) => { if (e.type === 'reward' && e.big) big++; });
    until(g, (s) => s.stage('tree'), 60); until(g, (s) => s.incidents.list.some((i) => i.kind === 'tree'), 30);
    for (const who of ['animal', 'rascal', 'squirt']) g.sim.tap(who);
    expect(big).toBe(0); const i = g.sim.incidents.list.find((x) => x.kind === 'tree')!, c = g.coins; g.sim.ask(i.id);
    until(g, (s) => !s.incidents.all.has(i.id), 60); expect(g.coins).toBeGreaterThanOrEqual(c + 10);
  });
});

describe('移っても残る用事', () => {
  it.each(IDS)('直している途中で移っても、同じ番号のまま、進み具合から続き、1回だけ払う：%s', (id) => {
    const g = at(id, { phase: 'DEVASTATED', open: MAPS[id]!.wreck.slice(0, 6).map((w, i) => `1|${i}|${w}`) });
    for (const i of g.sim.incidents.open) g.sim.ask(i.id);
    until(g, (s) => s.incidents.list.some((i) => i.state === 'working' && i.progress > 0.2), 60);
    const coins = g.coins, left = g.map.open.length; g.move(other(id)); step(g, 5); expect(g.coins).toBe(coins);
    g.move(id); expect(g.sim.incidents.list.some((i) => i.progress > 0.2)).toBe(true);
    until(g, () => !g.map.open.length, 200, kid(g, 3)); expect(g.coins).toBeGreaterThanOrEqual(coins + left * 10);
  });
  it('もう始まっていた仕事のコインは、30分の終わりで途切れても、次に受け取れる', () => {
    const g = at('kotokoto'); const job = () => g.sim.incidents.list.find((i) => i.def.on === 'job');
    until(g, () => !!job(), 60); const i = job()!; g.sim.ask(i.id); until(g, () => i.state === 'working' && i.progress > 0.1, 60);
    g.store.getState().mutate((s) => ({ ...s, lastGrant: '2999-01-01' })); const coins = g.coins;
    clock.shift(T.play); step(g, 0.1); expect(g.map.due).toContainEqual([i.id, i.def.reward]);
    const owed = g.map.due.reduce((a, [, n]) => a + n, 0); until(g, (s) => s.ended, 60); clock.shift(T.rest + 1000); g.move('kotokoto'); step(g, 3);
    expect(g.coins).toBe(coins + owed);
  });
});

describe('待っているボスと、メタルボス', () => {
  it('暴れている途中で閉じても、壊した物はそのまま、残りだけを壊す。終わったら、くり返さない', () => {
    const g = at('kotokoto', { raid: 'normal' }); until(g, (s) => s.phase === 'BOSS_INVASION', 4);
    const open = g.map.open, epoch = g.map.epoch; expect(g.map.left).toEqual(open);
    until(g, () => g.map.left.length < open.length - 3, 40); const left = g.map.left; expect(left.length).toBeGreaterThan(0);
    g.move('sora'); step(g, 5); g.move('kotokoto');
    expect(g.sim.phase).toBe('BOSS_INVASION'); expect(g.map).toMatchObject({ open, left, epoch }); expect(g.sim.incidents.list).toHaveLength(open.length - left.length);
    until(g, (s) => s.phase === 'DEVASTATED', 60); expect(g.map).toMatchObject({ open, left: [], epoch, raid: null });
    g.reload(); expect(g.sim.phase).toBe('DEVASTATED'); expect(g.sim.incidents.list).toHaveLength(open.length);
  });
  it('待っているボスは、休憩が明けても待っている。30分の終わりの襲来とも、ぶつからない', () => {
    const g = at('kotokoto'); g.store.getState().mutate((s) => ({ ...s, maps: { ...s.maps, sora: { ...s.maps.sora!, raid: 'metal' }, kotokoto: { ...s.maps.kotokoto!, raid: 'normal' } } })); g.reload();
    clock.shift(T.play); step(g, 0.2); expect(g.sim.phase).toBe('SESSION_END_INVASION'); until(g, (s) => s.ended, 60);
    expect(g.map).toMatchObject({ phase: 'COOLDOWN', raid: 'normal' });
    clock.shift(T.rest + 1000); g.move('sora'); until(g, (s) => s.phase === 'BOSS_INVASION', 4); expect(g.sim.shiny).toBe(true); expect(g.map.raid).toBeNull();
  });
  it.each(IDS)('メタルボスは、たくさん壊し、直すと2倍、戦いは約2倍、パレードは200枚。なくなる物はない：%s', (id) => {
    const run = (raid: 'normal' | 'metal') => {
      noon(); const g = at(id, { raid }); g.store.getState().patchMap({ jobIn: 5000 }); until(g, (s) => s.phase === 'BOSS_INVASION', 4);
      const shiny = g.sim.shiny, broken = g.map.open.length;
      until(g, (s) => s.phase === 'DEVASTATED', 90); expect(g.sim.incidents.list.length).toBe(broken); const c = g.coins;
      reach(g, 'BOSS_READY', 4, 400); const fixed = g.coins - c; until(g, (s) => s.phase === 'BOSS_BATTLE', 60, kid(g, 4)); const from = g.sim.time; toWin(g); const took = g.sim.time - from, b = g.coins;
      until(g, (s) => s.phase === 'VICTORY_PARADE', 60); until(g, (s) => s.phase === 'PEACEFUL', 120);
      expect(g.map).toMatchObject({ bossWins: 2, facilities: full(id), gifts: MAPS[id]!.gifts, metal: false, raid: null });
      return { shiny, broken, fixed, took, end: g.coins - b };
    };
    const a = run('normal'), m = run('metal');
    console.log(JSON.stringify({ id, a, m }));
    expect([a.shiny, m.shiny]).toEqual([false, true]); expect(m.broken).toBeGreaterThan(a.broken);
    expect(a.fixed).toBe(a.broken * 10); expect(m.fixed).toBe(m.broken * 20);
    expect(m.took / a.took).toBeGreaterThan(1.6); expect(m.took / a.took).toBeLessThan(2.5);
    expect(m.end).toBeGreaterThanOrEqual(200);
  }, 60_000);
  it('直していないメタルの被害と2倍の報酬は、30分の終わりをまたいでも残る', () => {
    const g = at('kotokoto', { raid: 'metal' }); until(g, (s) => s.phase === 'DEVASTATED', 60); step(g, 20, kid(g, 4));
    const keep = g.map.open; expect(keep.length).toBeGreaterThan(5); clock.shift(T.play); step(g, 0.1); until(g, (s) => s.ended, 60);
    expect(g.map.metal).toBe(true); expect(g.map.open.filter((o) => o.split('|')[1]!.startsWith('m')).length).toBeGreaterThan(5);
    expect(new Set(g.map.open.map((o) => o.split('|').slice(2).join())).size).toBe(g.map.open.length);
  });
});

describe('おとなの30分延長', () => {
  it('休憩中に1回だけ。終わると、また60分の休憩。休憩が明けると、また使える', () => {
    const g = at('kotokoto'), st = () => g.store.getState(); expect(st().extend()).toBe(false);
    clock.shift(T.play); step(g, 0.2); until(g, (s) => s.ended, 60); expect(st().session().kind).toBe('rest'); const was = g.store.getState().save;
    clock.shift(10 * 60_000); expect(st().extend()).toBe(true); expect(st().extend()).toBe(false);
    expect(st().save.maps).toEqual(was.maps); expect(st().save.coins).toBe(was.coins); const s = st().save.session!;
    expect(s).toMatchObject({ extended: true, ended: false, warned: false }); expect(s.endsAt - s.startedAt).toBe(T.play); expect(s.restUntil - s.endsAt).toBe(T.rest); expect(s.visits).toHaveLength(4);
    g.move('kotokoto'); expect(g.sim.phase).toBe('DEVASTATED');
    clock.shift(T.play); step(g, 0.2); expect(g.sim.phase).toBe('SESSION_END_INVASION'); until(g, (x) => x.ended, 60);
    expect(st().extend()).toBe(false); expect(createGameStore(g.storage).getState().extend()).toBe(false);
    clock.shift(T.rest - 120_000); expect(st().enterMap('kotokoto')).toBe(false); clock.shift(121_000);
    g.move('kotokoto'); expect(st().save.session!.extended).toBe(false); clock.shift(T.play); endSessionIfDue(g.store, g.sim); expect(st().extend()).toBe(true);
  });
  it('2つのタブで同時に押しても、1回だけ。全部をクリアしていなければ、襲来の予定はない', () => {
    const g = newGame(); clock.shift(T.play); step(g, 0.2); const b = createGameStore(g.storage);
    expect([g.store.getState().extend(), b.getState().extend()]).toEqual([true, false]); expect(raw(g.storage).session.visits).toEqual([]);
  });
});

it('v6.8までのセーブは、そのまま読める。新しい項目は、何も起きない値になる', () => {
  const g = at('kotokoto'), old = raw(g.storage); delete old.session.extended;
  for (const m of Object.values(old.maps) as Record<string, unknown>[]) for (const k of ['raid', 'metal', 'left', 'due']) delete m[k];
  expect(parseSave(JSON.stringify(old))).toEqual(g.store.getState().save);
  // 壊れていた街は、巻き戻さずにそのまま
  old.maps.sora = { ...old.maps.sora, phase: 'DEVASTATED', epoch: 2, open: ['2|0|tree|nope'] }; expect(parseSave(JSON.stringify(old)).maps.sora).toMatchObject({ phase: 'DEVASTATED', epoch: 2, raid: null });
});

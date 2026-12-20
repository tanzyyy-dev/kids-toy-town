import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { clock } from '../game/core/clock';
import { MAPS } from '../game/maps';
import type { IncidentKind } from '../game/maps/types';
import { createGameStore } from '../game/state/store';
import { defaultMapSave, parseSave } from '../persistence/save';
import { kid, memoryStorage, newGame, noon, raw, reach, step, until, type Game } from './play';

const T = BALANCE.session, IDS = Object.keys(MAPS), J = BALANCE.peace.job;
beforeEach(noon);
afterEach(() => clock.reset());

const full = (id: string) => Object.fromEntries(MAPS[id]!.facilities.map((f) => [f.id, f.levels.length]));
/** ボスを追い返して、平和になったマップ */
const cleared = (id: string) => ({ ...defaultMapSave(), played: true, phase: 'PEACEFUL' as const, bossWins: 1, paradeDone: true, facilities: full(id), gifts: [...MAPS[id]!.gifts], epoch: 1, seq: 40 });
/** at で遊びはじめる。done のマップは、もう平和 */
function played(at: string, done: string[]) {
  const g = newGame(1, memoryStorage(), at);
  g.store.getState().mutate((s) => ({ ...s, coins: 50, maps: { ...s.maps, ...Object.fromEntries(done.map((id) => [id, cleared(id)])) } }));
  g.reload();
  return g;
}
const rest = (g: Game) => { g.sim.suspend(); clock.shift(T.play); g.store.getState().endSession(); clock.shift(T.rest + 1000); };
const maps = (g: Game) => g.store.getState().save.maps;

describe('休憩が明けたあとの再襲来', () => {
  it.each(IDS)('30分の終わりの襲来・壊滅・休憩でも、追い返した実績と施設は減らない：%s', (id) => {
    const g = played(id, [id]); clock.shift(T.play); step(g, 0.2); until(g, (s) => s.ended, 60);
    expect(g.map).toMatchObject({ phase: 'COOLDOWN', bossWins: 1, facilities: full(id) });
    clock.shift(T.rest + 1000); g.reload();
    expect(g.map).toMatchObject({ phase: 'DEVASTATED', bossWins: 1, facilities: full(id), gifts: MAPS[id]!.gifts });
  });
  it.each(IDS)('平和を眺めたあとにボスが来て、育てた施設で早く直し、また平和になる：%s', (id) => {
    const other = IDS.find((x) => x !== id)!, g = played(other, [id, other]);
    rest(g); g.move(id);
    expect(maps(g)[id]).toMatchObject({ phase: 'PEACEFUL', back: true });
    step(g, BALANCE.peace.returnAfter - 2); expect(g.sim.phase).toBe('PEACEFUL');
    const coins = g.coins, epoch = g.map.epoch;
    until(g, (s) => s.phase === 'BOSS_INVASION', 10);
    expect(g.map).toMatchObject({ back: false, epoch: epoch + 1, bossWins: 1, facilities: full(id), gifts: MAPS[id]!.gifts });
    const broken = g.map.open.length; expect(broken).toBeGreaterThan(10);
    until(g, (s) => s.phase === 'DEVASTATED', 60);
    const t = reach(g, 'BOSS_READY', 4, 150);
    expect(t).toBeLessThan(120);
    expect(g.coins).toBe(coins + broken * 10);
    reach(g, 'PEACEFUL', 4, 200);
    expect(g.map).toMatchObject({ back: false, bossWins: 2, facilities: full(id) });
    // 同じセッションでは、もう来ない
    g.reload(); g.move(other); g.move(id); step(g, 90);
    expect(g.sim.phase).toBe('PEACEFUL'); expect(g.map.bossWins).toBe(2);
  }, 60_000);

  it('約束するのは、平和なマップだけ。まだのマップ・復興の途中・壊れたままのマップは、そのまま', () => {
    const g = played('kotokoto', ['kotokoto', 'minato']);
    g.move('sora'); reach(g, 'RECOVERY', 4, 200); step(g, 20);
    g.move('kotokoto'); rest(g);
    const before = structuredClone(maps(g));
    expect(before.kotokoto!.phase).toBe('COOLDOWN');
    g.move('sora');
    expect(maps(g).minato!.back).toBe(true);
    expect(maps(g).sora).toEqual({ ...before.sora, back: false });
    expect(maps(g).kotokoto).toEqual(before.kotokoto);
    // 終わりの襲来で壊れたマップは、もう一度壊さずに、そのまま直しはじめる
    g.move('kotokoto');
    expect(g.sim.phase).toBe('DEVASTATED'); expect(g.map.epoch).toBe(before.kotokoto!.epoch); expect(g.map.open).toEqual(before.kotokoto!.open);
  });
  it('やまタウン：休憩明けの再襲来で、列車もロープウェイも止まり、直すとまた走る', () => {
    const g = played('kotokoto', ['kotokoto', 'yama']); rest(g); g.move('yama');
    expect(g.map.back).toBe(true);
    until(g, (s) => s.phase === 'DEVASTATED', 90);
    expect(g.sim.railway!.trains.every((t) => t.at !== null)).toBe(true); expect(g.sim.railway!.field.open).toEqual([false, false]); expect(g.sim.ropeway!.open).toBe(false);
    expect(g.map).toMatchObject({ bossWins: 1, facilities: full('yama') });
    reach(g, 'PEACEFUL', 4, 400);
    expect(g.sim.railway!.field.open).toEqual([true, true]); expect(g.sim.ropeway!.open).toBe(true); until(g, (s) => s.railway!.trains.every((t) => t.speed > 0.5), 90);
  }, 60_000);

  it('休憩を終えていなければ来ない。はじめて追い返したばかりのマップにも来ない', () => {
    const g = played('kotokoto', ['kotokoto', 'minato', 'sora', 'yama']);
    for (const id of IDS) { g.move(id); step(g, BALANCE.peace.returnAfter + 15); expect(g.sim.phase, id).toBe('PEACEFUL'); expect(g.map.back).toBe(false); }
    clock.shift(T.play); g.store.getState().endSession(); clock.shift(T.rest / 2);
    expect(g.store.getState().enterMap('minato')).toBe(false);
    expect(Object.values(maps(g)).some((m) => m.back)).toBe(false);
  });

  it('前の来客が残っていても、片づいてから来る。眺めている途中で開き直しても、約束は1回ぶんのまま', () => {
    const g = played('sora', ['kotokoto', 'sora']);
    g.store.getState().mutate((s) => ({ ...s, maps: { ...s.maps, kotokoto: { ...s.maps.kotokoto!, open: ['1|39|tree|treeA'] } } }));
    rest(g); g.move('kotokoto'); step(g, 10); g.reload(); g.move('sora'); g.move('kotokoto');
    expect(g.map.back).toBe(true);
    until(g, (s) => s.phase === 'BOSS_INVASION', 60);
    expect(g.sim.incidents.list.some((i) => i.id.startsWith('1|39|'))).toBe(false);
    // 登場したところで閉じても、こわれたことにはせず、同じ襲来の続きから
    const { epoch, open } = g.map; g.reload();
    expect(g.sim.phase).toBe('BOSS_INVASION'); expect(g.map.back).toBe(false); expect(g.map).toMatchObject({ epoch, open });
    until(g, (s) => s.phase === 'DEVASTATED', 60); expect(g.sim.incidents.list).toHaveLength(open.length);
  });

  it('復興の途中で移っても開き直しても、壊れた数のぶんだけコインが入る', () => {
    const g = played('sora', ['kotokoto', 'sora']); rest(g); g.move('kotokoto'); until(g, (s) => s.phase === 'DEVASTATED', 80);
    const coins = g.coins, broken = g.map.open.length, play = () => kid(g, 4);
    for (let n = 0; n < 6 && g.sim.phase !== 'BOSS_READY'; n++) { step(g, 9, play()); g.sim.suspend(); if (n % 2) g.reload(); else { g.move('sora'); g.move('kotokoto'); } }
    if (g.sim.phase !== 'BOSS_READY') reach(g, 'BOSS_READY', 4, 200);
    expect(g.coins).toBe(coins + broken * 10); expect(g.map.open).toEqual([]);
  });
  it('2つのタブが同時に始めても、壊れるのは1回だけ', () => {
    const g = played('sora', ['kotokoto', 'sora']); rest(g); g.move('kotokoto');
    const tab = createGameStore(g.storage), epoch = g.map.epoch;
    until(g, (s) => s.phase === 'BOSS_INVASION', 40);
    expect(g.map.epoch).toBe(epoch + 1);
    tab.getState().refresh(); expect(tab.getState().save.maps.kotokoto!.back).toBe(false);
  });

  it('再襲来の最中や前に30分が終わっても、ぶつからずに休憩へ入る', () => {
    for (const wait of [5, BALANCE.peace.returnAfter + 6]) {
      noon();
      const g = played('sora', ['kotokoto', 'sora']); rest(g); g.move('kotokoto');
      step(g, wait); clock.shift(T.play); step(g, 0.2);
      expect(g.sim.phase).toBe('SESSION_END_INVASION');
      until(g, (s) => s.ended, 60);
      expect(g.map).toMatchObject({ phase: 'COOLDOWN', back: false, facilities: full('kotokoto') });
      clock.shift(T.rest); g.move('kotokoto'); expect(g.sim.phase).toBe('DEVASTATED');
      reach(g, 'PEACEFUL', 4, 400);
    }
  }, 60_000);
});

describe('平和なときだけの、おてつだい', () => {
  const offered = (g: Game) => g.sim.incidents.list.find((i) => i.def.on === 'job');
  it('どのマップにも種類があり、コインは30〜50枚。復興中には起きない', () => {
    for (const id of IDS) {
      const M = MAPS[id]!, kinds = new Set(M.jobs.map((j) => j.kind));
      expect(kinds.size).toBeGreaterThanOrEqual(1);
      for (const k of kinds) { expect(M.incidents[k]!.on).toBe('job'); expect(M.incidents[k]!.reward).toBeGreaterThanOrEqual(30); expect(M.incidents[k]!.reward).toBeLessThanOrEqual(50); }
      for (const list of [M.wreck, M.sessionWreck]) expect(list.some((w) => kinds.has(w.split('|')[0] as IncidentKind))).toBe(false);
      for (const t of [...M.trickle.map((x) => x.kind), ...M.boss.battle.raids.flat()]) expect(kinds.has(t)).toBe(false);
    }
  });
  it.each(IDS)('頼むと働く車や船が来て、できあがり、コインは1回だけ：%s', (id) => {
    const g = played(id, [id]), seen = new Set<string>();
    for (let n = 0; n < MAPS[id]!.jobs.length; n++) {
      until(g, () => !!offered(g), 200);
      const i = offered(g)!, coins = g.coins, earned = g.sim.stats.rescued + g.sim.stats.repaired;
      expect(i.state).toBe('open'); expect(g.sim.goal()).toMatchObject({ type: 'job', id: i.id });
      g.sim.doGoal(); let unit: string | null = null;
      until(g, (s) => !s.incidents.all.has(i.id), 60, () => { unit ??= i.unit; });
      expect(unit, i.kind).not.toBeNull(); seen.add(i.kind);
      const others = g.sim.stats.rescued + g.sim.stats.repaired - earned - 1;
      expect(g.coins).toBe(coins + i.def.reward + others * 10);
      expect(g.store.getState().reward(i.id, i.def.reward, id)).toBe(0);
      step(g, 2); expect(g.sim.jobs[Number(i.target)]!.after).toBeGreaterThan(0.9);
    }
    expect([...seen].sort()).toEqual(MAPS[id]!.jobs.map((j) => j.kind).sort());
  });
  it('頼まなければ静かに引き上げる。たまらず、コインも減らない', () => {
    const g = played('kotokoto', ['kotokoto']); let most = 0, offers = 0, was = false;
    const coins = g.coins;
    step(g, 600, () => { const n = g.sim.incidents.list.filter((i) => i.def.on === 'job').length; most = Math.max(most, n); if (n && !was) offers++; was = n > 0; });
    expect(most).toBe(1); expect(offers).toBeGreaterThan(2); expect(offers).toBeLessThan(8); expect(g.coins).toBeGreaterThanOrEqual(coins);
    expect(g.map.open.every((o) => MAPS.kotokoto!.incidents[o.split('|')[2] as IncidentKind]!.on !== 'job')).toBe(true);
  });
  it('マップを行き来しても開き直しても、次のおてつだいは早まらない。途中のものは、あとでまた頼める', () => {
    const g = played('kotokoto', ['kotokoto', 'minato']);
    until(g, () => !!offered(g), 60); g.reload();
    until(g, () => !!offered(g), J.first + 8); g.sim.doGoal(); until(g, () => !offered(g), 60);
    g.reload(); step(g, 20); expect(offered(g)).toBeUndefined();
    let t = 20;
    for (let n = 0; n < 4 && !offered(g); n++) { g.move('minato'); g.move('kotokoto'); for (let k = 0; k < 15 && !offered(g); k++) { step(g, 1); t++; } }
    if (offered(g)) expect(t).toBeGreaterThanOrEqual(J.every[0] - 4); else until(g, () => !!offered(g), J.every[1]);
  });
  it.each(IDS)('仕事の途中でマップを移っても、戻ると同じ仕事が続きから進み、1回ぶんだけもらえる：%s', (id) => {
    const other = IDS.find((x) => x !== id)!, g = played(id, [id, other]); let paid = 0;
    const count = () => g.sim.on((e) => { if (e.type === 'reward' && e.amount >= 30) paid++; });
    count(); until(g, () => !!offered(g), 60); const first = offered(g)!.id; g.sim.doGoal(); until(g, (s) => s.incidents.all.get(first)?.state === 'working', 60); step(g, 1);
    g.move(other); count(); step(g, 3); expect(offered(g)).toBeUndefined(); expect(paid).toBe(0);
    g.move(id); count(); const next = offered(g)!; expect(next).toMatchObject({ id: first, state: 'queued' }); expect(next.progress).toBeGreaterThan(0);
    until(g, (s) => !s.incidents.all.has(first), 60); expect(paid).toBe(1);
    expect(g.map.rewarded.filter((r) => r === first)).toHaveLength(1); expect(g.map.open).not.toContain(first);
    // 書いた記録を読み直しても、同じ中身になる
    expect(parseSave(JSON.stringify(raw(g.storage as ReturnType<typeof memoryStorage>)))).toEqual(g.store.getState().save);
  });
  it('終わりの襲来が来たら、おてつだいは片づき、コインは増えない', () => {
    const g = played('minato', ['minato']); until(g, () => !!offered(g), 60); g.sim.doGoal(); step(g, 2);
    clock.shift(T.play); step(g, 0.2); const coins = g.coins;
    until(g, (s) => s.ended, 60); expect(offered(g)).toBeUndefined(); expect(g.coins).toBe(coins);
  });
});

it('v4までのセーブは、そのまま読める。新しい項目は、何も起きない値になる', () => {
  const g = played('kotokoto', ['kotokoto', 'minato', 'sora', 'yama']), old = raw(g.storage as ReturnType<typeof memoryStorage>);
  for (const m of Object.values(old.maps) as Record<string, unknown>[]) { delete m.back; delete m.jobIn; }
  const s = parseSave(JSON.stringify(old));
  expect(s).toMatchObject({ coins: g.coins, version: old.version });
  for (const id of IDS) expect(s.maps[id]).toMatchObject({ back: false, jobIn: 0, phase: 'PEACEFUL', bossWins: 1, facilities: full(id) });
});

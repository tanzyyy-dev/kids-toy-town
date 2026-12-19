import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getBuildWork, worksForMap } from '../game/build';
import {
  advanceWorkStage,
  buildLocalToWorld,
  buyBlocks,
  hasClearedBaseTowns,
  isBuildUnlocked,
  markBlockPlaced,
  parseBuilds,
  quoteBlocks,
  stageProgress,
  worldToBuildLocal,
  workSaveOf,
} from '../game/build/logic';
import { BuildSiteSim } from '../game/build/sim';
import { BASE_TOWNS } from '../game/build/types';
import { kotokotoCastle } from '../game/build/works/kotokotoCastle';
import { kotokoto } from '../game/maps/kotokoto';
import { BALANCE } from '../game/config/balance';
import { clock } from '../game/core/clock';
import { debugAddBlocks, debugCompleteStage, debugResetWork, debugSetStagePct, setCoins } from '../game/state/debug';
import { createGameStore } from '../game/state/store';
import { defaultSave, parseSave, SAVE_KEY } from '../persistence/save';
import { memoryStorage, noon } from './play';

const WORK_ID = kotokotoCastle.id;

function makeStore(coins = 5000) {
  const storage = memoryStorage();
  const store = createGameStore(storage);
  store.getState().enterMap('kotokoto');
  setCoins(store, coins);
  return { store, storage };
}

function clearBase(store: ReturnType<typeof createGameStore>) {
  store.getState().mutate((s) => ({
    ...s,
    maps: Object.fromEntries(
      Object.entries(s.maps).map(([id, m]) => [
        id,
        (BASE_TOWNS as readonly string[]).includes(id) ? { ...m, bossWins: 1, phase: 'PEACEFUL' as const } : m,
      ]),
    ),
  }));
}

function makeSim(store: ReturnType<typeof createGameStore>) {
  return new BuildSiteSim(kotokotoCastle, {
    get: () => workSaveOf(store.getState().save, WORK_ID),
    place: (blockId) => store.getState().placeBuildBlock(WORK_ID, blockId),
    markCelebrated: (stage) => store.getState().markBuildCelebrated(WORK_ID, stage),
  });
}

describe('ことことタウンの建築作品データ', () => {
  it('第1段階50個・第2段階100個・第3段階150個・合計300個の一意なブロック', () => {
    expect(kotokotoCastle.stages).toHaveLength(3);
    expect(kotokotoCastle.stages[0]!.blocks).toHaveLength(50);
    expect(kotokotoCastle.stages[1]!.blocks).toHaveLength(100);
    expect(kotokotoCastle.stages[2]!.blocks).toHaveLength(150);
    const allIds = kotokotoCastle.stages.flatMap((s) => s.blocks.map((b) => b.id));
    expect(new Set(allIds).size).toBe(300);
    expect(worksForMap('kotokoto').map((w) => w.id)).toEqual([WORK_ID]);
    // 他タウンには未実装の仮作品を登録しない
    expect(worksForMap('minato')).toEqual([]);
    expect(worksForMap('sora')).toEqual([]);
    expect(worksForMap('yama')).toEqual([]);
  });

  it('ブロック価格は20コイン、用地価格は2500コイン、初回無料ブロックは5個', () => {
    expect(kotokotoCastle.lotPrice).toBe(2500);
    expect(kotokotoCastle.blockPrice).toBe(20);
    expect(kotokotoCastle.freeBlocks).toBe(5);
  });

  it('各段階に最低1つ以上の新しいギミックがあり、前段階のブロックは重複しない', () => {
    for (const s of kotokotoCastle.stages) {
      expect(s.gimmicks.length).toBeGreaterThanOrEqual(1);
    }
    const gimmickIds = kotokotoCastle.stages.flatMap((s) => s.gimmicks.map((g) => g.id));
    expect(new Set(gimmickIds).size).toBe(gimmickIds.length);
  });
});

describe('解放条件', () => {
  beforeEach(noon);
  afterEach(() => clock.reset());

  it('基本4タウン未クリアでは解放されない', () => {
    const { store } = makeStore();
    expect(hasClearedBaseTowns(store.getState().save)).toBe(false);
    expect(isBuildUnlocked(store.getState().save)).toBe(false);
    expect(store.getState().buyBuildLot(WORK_ID)).toEqual({ ok: false, reason: 'locked' });
  });

  it('3タウンだけでは解放されず、4タウンすべてで bossWins > 0 で解放される', () => {
    const { store } = makeStore();
    store.getState().mutate((s) => ({
      ...s,
      maps: {
        ...s.maps,
        kotokoto: { ...s.maps.kotokoto!, bossWins: 1 },
        minato: { ...s.maps.minato!, bossWins: 1 },
        sora: { ...s.maps.sora!, bossWins: 1 },
      },
    }));
    expect(isBuildUnlocked(store.getState().save)).toBe(false);
    clearBase(store);
    expect(hasClearedBaseTowns(store.getState().save)).toBe(true);
    expect(isBuildUnlocked(store.getState().save)).toBe(true);
    expect(store.getState().syncUnlock()).toBe(true);
    // 2回目は newlyUnlocked = false
    expect(store.getState().syncUnlock()).toBe(false);
  });

  it('再襲来や壊滅・休憩によって解放状態が失われない', () => {
    const { store } = makeStore();
    clearBase(store);
    store.getState().syncUnlock();
    store.getState().mutate((s) => ({
      ...s,
      maps: {
        ...s.maps,
        kotokoto: { ...s.maps.kotokoto!, phase: 'DEVASTATED', bossWins: 1 },
        minato: { ...s.maps.minato!, phase: 'COOLDOWN', bossWins: 0 },
      },
    }));
    expect(isBuildUnlocked(store.getState().save)).toBe(true);
  });
});

describe('用地・ブロック購入', () => {
  beforeEach(noon);
  afterEach(() => clock.reset());

  it('用地購入で2500コイン消費し、無料ブロック5個が1回だけ付与される', () => {
    const { store } = makeStore(2500);
    clearBase(store);
    const r = store.getState().buyBuildLot(WORK_ID);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.freeAdded).toBe(5);
    expect(store.getState().save.coins).toBe(0);
    const ws = workSaveOf(store.getState().save, WORK_ID);
    expect(ws.owned).toBe(true);
    expect(ws.freeGranted).toBe(true);
    expect(ws.purchased).toHaveLength(5);
    expect(ws.queue).toHaveLength(5);
    // 重複購入不可
    expect(store.getState().buyBuildLot(WORK_ID)).toEqual({ ok: false, reason: 'owned' });
    expect(store.getState().save.coins).toBe(0);
  });

  it('コイン不足で用地もブロックも購入できない', () => {
    const { store } = makeStore(2499);
    clearBase(store);
    expect(store.getState().buyBuildLot(WORK_ID)).toEqual({ ok: false, reason: 'coins' });
    setCoins(store, 2500);
    store.getState().buyBuildLot(WORK_ID);
    expect(store.getState().buyBuildBlocks(WORK_ID, 1)).toEqual({ ok: false, reason: 'coins' });
  });

  it('1・5・10個購入と、残り必要数を超えて購入しない制御', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID); // 無料5個付与済み -> 残り45個
    expect(store.getState().buyBuildBlocks(WORK_ID, 1)).toMatchObject({ ok: true, bought: 1, cost: 20 });
    expect(store.getState().buyBuildBlocks(WORK_ID, 5)).toMatchObject({ ok: true, bought: 5, cost: 100 });
    expect(store.getState().buyBuildBlocks(WORK_ID, 10)).toMatchObject({ ok: true, bought: 10, cost: 200 });
    // 5 + 1 + 5 + 10 = 21個購入済み、残り29個
    expect(stageProgress(kotokotoCastle, workSaveOf(store.getState().save, WORK_ID)).remainingToBuy).toBe(29);
    // 26個追加 -> 残り3個
    expect(buyBlocks(store.getState().save, WORK_ID, 26).ok).toBe(true);
    store.getState().buyBuildBlocks(WORK_ID, 10);
    store.getState().buyBuildBlocks(WORK_ID, 10);
    store.getState().buyBuildBlocks(WORK_ID, 6);
    const q = quoteBlocks(kotokotoCastle, workSaveOf(store.getState().save, WORK_ID), 10);
    expect(q).toEqual({ count: 3, cost: 60 });
    const coinsBefore = store.getState().save.coins;
    const last = store.getState().buyBuildBlocks(WORK_ID, 10);
    expect(last).toMatchObject({ ok: true, bought: 3, cost: 60 });
    expect(store.getState().save.coins).toBe(coinsBefore - 60);
    // これ以上は購入不可
    expect(store.getState().buyBuildBlocks(WORK_ID, 1)).toEqual({ ok: false, reason: 'complete' });
  });

  it('購入しただけでは完成率は上がらない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    store.getState().buyBuildBlocks(WORK_ID, 10);
    const prog = stageProgress(kotokotoCastle, workSaveOf(store.getState().save, WORK_ID));
    expect(prog.purchased).toBe(15);
    expect(prog.placed).toBe(0);
    expect(prog.pct).toBe(0);
  });

  it('全300ブロックの総支払額は無料5個を除き8400コイン', () => {
    const { store } = makeStore(20_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    for (let st = 0; st < 3; st++) {
      while (stageProgress(kotokotoCastle, workSaveOf(store.getState().save, WORK_ID)).remainingToBuy > 0) {
        const res = store.getState().buyBuildBlocks(WORK_ID, 10);
        expect(res.ok).toBe(true);
      }
      const ws = workSaveOf(store.getState().save, WORK_ID);
      for (const id of ws.queue) {
        store.getState().placeBuildBlock(WORK_ID, id);
      }
      if (st < 2) expect(store.getState().advanceBuildStage(WORK_ID)).toBe(true);
    }
    expect(store.getState().save.coins).toBe(20_000 - 8400);
    const finalProg = stageProgress(kotokotoCastle, workSaveOf(store.getState().save, WORK_ID));
    expect(finalProg.isFinalComplete).toBe(true);
    expect(finalProg.overallPlaced).toBe(300);
  });
});

describe('自動組み立てシミュレーションと3段階成長', () => {
  beforeEach(noon);
  afterEach(() => clock.reset());

  it('トラック搬入→クレーン→設置の順に進み、二重設置しない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID); // 5個がキューに入る
    const sim = makeSim(store);
    const events: string[] = [];
    sim.on((e) => events.push(e.type === 'sfx' ? `sfx:${e.name}` : e.type));

    // 1フレームずつ進めて5個すべて設置されることを確認
    for (let i = 0; i < 400; i++) {
      sim.update(0.1);
      if (workSaveOf(store.getState().save, WORK_ID).placed.length === 5) break;
    }
    const ws = workSaveOf(store.getState().save, WORK_ID);
    expect(ws.placed).toHaveLength(5);
    expect(ws.queue).toHaveLength(0);
    expect(events).toContain('arrived');
    expect(events).toContain('sfx:blocksnap');
    expect(stageProgress(kotokotoCastle, ws).pct).toBe(10);

    // 二重設置を試みても無視される
    const dup = markBlockPlaced(store.getState().save, WORK_ID, ws.placed[0]!);
    expect(dup.placed).toBe(false);
    expect(workSaveOf(dup.save, WORK_ID).placed).toHaveLength(5);
  });

  it('途中でリロードしても未設置ブロックを失わず、続きから再開できる', () => {
    const { store, storage } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID); // 5個
    const sim = makeSim(store);
    for (let i = 0; i < 90; i++) sim.update(0.1);
    const mid = workSaveOf(store.getState().save, WORK_ID);
    expect(mid.placed.length).toBeGreaterThan(0);
    expect(mid.placed.length).toBeLessThan(5);

    // リロード相当
    const store2 = createGameStore(storage);
    const sim2 = makeSim(store2);
    for (let i = 0; i < 300; i++) {
      sim2.update(0.1);
      if (workSaveOf(store2.getState().save, WORK_ID).placed.length === 5) break;
    }
    const after = workSaveOf(store2.getState().save, WORK_ID);
    expect(after.placed).toHaveLength(5);
    expect(after.queue).toHaveLength(0);
  });

  it('第1段階完成後は自動で第2段階へ進まず、明示的に進むと既存ブロックが維持される', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    debugSetStagePct(store, WORK_ID, 98);
    const before = workSaveOf(store.getState().save, WORK_ID);
    expect(before.placed).toHaveLength(49);
    // 残り1個を追加して sim で設置
    debugAddBlocks(store, WORK_ID, 1);
    const sim = makeSim(store);
    const news: string[] = [];
    sim.on((e) => { if (e.type === 'stage_complete') news.push(`done:${e.stage}`); });
    for (let i = 0; i < 200; i++) sim.update(0.1);

    const ws1 = workSaveOf(store.getState().save, WORK_ID);
    expect(ws1.stage).toBe(0);
    expect(ws1.completedStages).toEqual([0]);
    expect(ws1.gimmicks).toContain('inner-gate');
    expect(news).toEqual(['done:0']);

    // 明示的に次段階へ
    const adv = advanceWorkStage(store.getState().save, WORK_ID);
    expect(adv.ok).toBe(true);
    expect(adv.stage).toBe(1);
    const ws2 = workSaveOf(adv.save, WORK_ID);
    expect(ws2.placed).toHaveLength(50);
    expect(stageProgress(kotokotoCastle, ws2).pct).toBe(0);
  });

  it('デバッグ操作で各段階の完成・リセットが安全にできる', () => {
    const { store } = makeStore(500);
    debugCompleteStage(store, WORK_ID, 2);
    const full = workSaveOf(store.getState().save, WORK_ID);
    expect(full.placed).toHaveLength(300);
    expect(full.completedStages).toEqual([0, 1, 2]);
    expect(full.gimmicks).toContain('fountain');
    debugResetWork(store, WORK_ID);
    expect(workSaveOf(store.getState().save, WORK_ID).owned).toBe(false);
    expect(store.getState().save.coins).toBe(500);
  });
});

describe('セッション・休憩・既存セーブ移行', () => {
  beforeEach(noon);
  afterEach(() => clock.reset());

  it('30分経過後は購入も設置も停止し、建築作品は破壊されない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    const before = structuredClone(workSaveOf(store.getState().save, WORK_ID));
    clock.shift(BALANCE.session.play);
    expect(store.getState().buyBuildBlocks(WORK_ID, 5)).toEqual({ ok: false, reason: 'coins' });
    expect(store.getState().placeBuildBlock(WORK_ID, before.queue[0]!).placed).toBe(false);
    expect(store.getState().endSession()).toBe(true);
    // 建築作品はそのまま、親タウンの終了処理は1回だけ
    expect(workSaveOf(store.getState().save, WORK_ID)).toEqual(before);
    expect(store.getState().endSession()).toBe(false);
  });

  it('旧セーブデータ（buildsなし）と壊れたbuildsを安全に移行・修復する', () => {
    const old = defaultSave();
    const { builds: _omit, ...withoutBuilds } = old;
    void _omit;
    const rawOld = JSON.stringify({ ...withoutBuilds, coins: 1234 });
    const parsed = parseSave(rawOld);
    expect(parsed.coins).toBe(1234);
    expect(parsed.builds).toEqual({ unlocked: false, unlockCelebrated: false, works: {} });

    // 不正IDや重複IDを含むデータ
    const messy = parseBuilds({
      unlocked: true,
      works: {
        [WORK_ID]: {
          owned: true,
          purchased: ['s1-001', 's1-001', 'bad-id', 's1-002'],
          placed: ['s1-001', 's1-099'],
          queue: ['s1-001', 's1-002', 'bad-id'],
        },
      },
    });
    expect(messy.works[WORK_ID]!.purchased).toEqual(['s1-001', 's1-002']);
    expect(messy.works[WORK_ID]!.placed).toEqual(['s1-001']);
    expect(messy.works[WORK_ID]!.queue).toEqual(['s1-002']);
    expect(SAVE_KEY).toBe('kotokoto-town:save');
  });

  it('getBuildWork が存在しない作品で undefined を返す', () => {
    expect(getBuildWork('nope')).toBeUndefined();
  });

  it('v6.1: 建築エリアは親タウンと重ならず、座標変換が往復一致する', () => {
    const leftEdge = kotokotoCastle.site.offset[0] - kotokotoCastle.site.tray.halfX;
    expect(leftEdge).toBeGreaterThan(kotokoto.tray.halfX);
    const [wx, wz] = buildLocalToWorld(kotokotoCastle, -9.2, 3.8);
    expect(wx).toBeCloseTo(kotokotoCastle.site.offset[0] - 9.2);
    expect(wz).toBeCloseTo(3.8);
    const [lx, lz] = worldToBuildLocal(kotokotoCastle, wx, wz);
    expect(lx).toBeCloseTo(-9.2);
    expect(lz).toBeCloseTo(3.8);
  });

  it('v6.1: セッション終了で pause された sim は進行せず、ボス襲来でも作品が壊れない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    const sim = makeSim(store);
    sim.paused = true;
    for (let i = 0; i < 100; i++) sim.update(0.1);
    expect(workSaveOf(store.getState().save, WORK_ID).placed).toHaveLength(0);

    // 親タウンが壊滅しても建築データは保護される
    store.getState().mutate((s) => ({
      ...s,
      maps: { ...s.maps, kotokoto: { ...s.maps.kotokoto!, phase: 'DEVASTATED', epoch: 2 } },
    }));
    expect(workSaveOf(store.getState().save, WORK_ID).owned).toBe(true);
    expect(workSaveOf(store.getState().save, WORK_ID).queue).toHaveLength(5);
  });
});

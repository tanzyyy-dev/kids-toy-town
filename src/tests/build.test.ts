import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BUILD_WORKS, getBuildWork, worksForMap } from '../game/build';
import {
  advanceWorkStage,
  buildLocalToWorld,
  buyBlocks,
  defaultWorkSave,
  hasClearedBaseTowns,
  isBuildUnlocked,
  markBlockPlaced,
  parseBuilds,
  quoteBlocks,
  stageBlocks,
  stageProgress,
  workSaveOf,
  worldToBuildLocal,
} from '../game/build/logic';
import { DECOR, DECOR_R } from '../game/build/decor';
import { LANES, laneAt } from '../game/build/paths';
import { BuildSiteSim } from '../game/build/sim';
import { BASE_TOWNS, type BuildWorkDef } from '../game/build/types';
import { kotokotoCastle } from '../game/build/works/kotokotoCastle';
import { kotokoto } from '../game/maps/kotokoto';
import { minato } from '../game/maps/minato';
import { sora } from '../game/maps/sora';
import { yama } from '../game/maps/yama';
import { COMMON_SFX } from '../audio/names';
import { BALANCE } from '../game/config/balance';
import { annex } from '../game/config/layout';
import { clock } from '../game/core/clock';
import { activateMap, MAPS } from '../game/maps';
import { debugAddBlocks, debugCompleteStage, debugResetWork, debugSetStagePct, setCoins } from '../game/state/debug';
import { createGameStore } from '../game/state/store';
import { elevation } from '../game/systems/traffic/traffic';
import { defaultSave, parseSave, SAVE_KEY } from '../persistence/save';
import { memoryStorage, noon } from './play';

const ALL_WORKS: readonly BuildWorkDef[] = Object.values(BUILD_WORKS);
const PARENT_TRAYS: Record<string, { halfX: number; halfZ: number }> = {
  kotokoto: kotokoto.tray,
  minato: minato.tray,
  sora: sora.tray,
  yama: yama.tray,
};
const WORK_ID = kotokotoCastle.id;

function makeStore(coins = 5000, mapId = 'kotokoto') {
  const storage = memoryStorage();
  const store = createGameStore(storage);
  store.getState().enterMap(mapId);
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

function makeSim(store: ReturnType<typeof createGameStore>, def: BuildWorkDef = kotokotoCastle) {
  return new BuildSiteSim(def, {
    get: () => workSaveOf(store.getState().save, def.id),
    place: (blockId) => store.getState().placeBuildBlock(def.id, blockId),
    markCelebrated: (stage) => store.getState().markBuildCelebrated(def.id, stage),
  });
}

describe('全4タウンの建築作品データ（パラメータ化検証）', () => {
  it('基本4タウンすべてに1作品ずつ登録されている', () => {
    expect(ALL_WORKS.map((w) => w.id).sort()).toEqual([
      'kotokoto-castle',
      'minato-ship',
      'sora-rocket',
      'yama-dino',
    ]);
    for (const town of BASE_TOWNS) {
      expect(worksForMap(town)).toHaveLength(1);
    }
  });

  it.each(ALL_WORKS.map((w) => [w.id, w] as const))('%s: 50+100+150=300個の一意なブロック・価格・ギミック・非重複配置', (_id, def) => {
    expect(def.stages).toHaveLength(3);
    expect(def.stages[0]!.blocks).toHaveLength(50);
    expect(def.stages[1]!.blocks).toHaveLength(100);
    expect(def.stages[2]!.blocks).toHaveLength(150);
    const allIds = def.stages.flatMap((s) => s.blocks.map((b) => b.id));
    expect(new Set(allIds).size).toBe(300);

    // 共通経済仕様
    expect(def.lotPrice).toBe(500);
    expect(def.blockPrice).toBe(20);
    expect(def.freeBlocks).toBe(5);

    // 各段階に最低1つ以上の新しいギミックがあり、IDが一意
    for (const s of def.stages) {
      expect(s.gimmicks.length).toBeGreaterThanOrEqual(1);
      expect(s.revealName.length).toBeGreaterThan(0);
    }
    const gimmickIds = def.stages.flatMap((s) => s.gimmicks.map((g) => g.id));
    expect(new Set(gimmickIds).size).toBe(gimmickIds.length);

    // 親タウンのトレイと重ならない配置（東側 or 北側）
    const pTray = PARENT_TRAYS[def.mapId]!;
    const [ox, oz] = def.site.offset;
    const bTray = def.site.tray;
    const disjointX = ox - bTray.halfX > pTray.halfX || ox + bTray.halfX < -pTray.halfX;
    const disjointZ = oz - bTray.halfZ > pTray.halfZ || oz + bTray.halfZ < -pTray.halfZ;
    expect(disjointX || disjointZ).toBe(true);

    // 座標変換の往復一致
    const [lx, lz] = def.site.unloadAt;
    const [wx, wz] = buildLocalToWorld(def, lx, lz);
    const [rlx, rlz] = worldToBuildLocal(def, wx, wz);
    expect(rlx).toBeCloseTo(lx);
    expect(rlz).toBeCloseTo(lz);

    // 全ブロックがクレーンの最大リーチ（17.2）内に収まる
    const [kx, kz] = def.site.craneAt;
    const [bx, bz] = def.site.origin;
    for (const blk of def.stages.flatMap((s) => s.blocks)) {
      const dist = Math.hypot(bx + blk.pos[0] - kx, bz + blk.pos[2] - kz);
      expect(dist).toBeLessThanOrEqual(17.2);
    }
  });
});

describe('全4タウンの独立進行・共通コイン・ギミック', () => {
  beforeEach(noon);
  afterEach(() => clock.reset());

  it('好きな順番で用地を購入でき、コインを共有し、進捗が完全に独立する', () => {
    const { store } = makeStore(12_000, 'yama');
    clearBase(store);

    // yama -> sora -> minato -> kotokoto の順で自由購入
    const order = ['yama-dino', 'sora-rocket', 'minato-ship', 'kotokoto-castle'];
    for (let i = 0; i < order.length; i++) {
      const id = order[i]!;
      const r = store.getState().buyBuildLot(id);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.freeAdded).toBe(5);
      expect(store.getState().save.coins).toBe(12_000 - (i + 1) * 500);
      // 重複購入不可
      expect(store.getState().buyBuildLot(id)).toEqual({ ok: false, reason: 'owned' });
    }

    // yama だけブロックを購入・設置しても他作品に影響しない
    store.getState().buyBuildBlocks('yama-dino', 5);
    expect(workSaveOf(store.getState().save, 'yama-dino').purchased).toHaveLength(10);
    expect(workSaveOf(store.getState().save, 'sora-rocket').purchased).toHaveLength(5);
    expect(workSaveOf(store.getState().save, 'minato-ship').purchased).toHaveLength(5);
    expect(workSaveOf(store.getState().save, 'kotokoto-castle').purchased).toHaveLength(5);

    // 1作品だけリセットしても他3作品の進捗は消えない
    debugResetWork(store, 'sora-rocket');
    expect(workSaveOf(store.getState().save, 'sora-rocket').owned).toBe(false);
    expect(workSaveOf(store.getState().save, 'yama-dino').owned).toBe(true);
    expect(workSaveOf(store.getState().save, 'minato-ship').owned).toBe(true);
    expect(workSaveOf(store.getState().save, 'kotokoto-castle').owned).toBe(true);
  });

  it.each(ALL_WORKS.map((w) => [w.id, w] as const))('%s: 全3段階300個・第1段階まで1400コイン・大完成まで6400コイン・全ギミック反応・ボス保護', (_id, def) => {
    const { store } = makeStore(20_000, def.mapId);
    clearBase(store);
    store.getState().buyBuildLot(def.id);
    for (let st = 0; st < 3; st++) {
      while (stageProgress(def, workSaveOf(store.getState().save, def.id)).remainingToBuy > 0) {
        const res = store.getState().buyBuildBlocks(def.id, 10);
        expect(res.ok).toBe(true);
      }
      const ws = workSaveOf(store.getState().save, def.id);
      for (const id of ws.queue) {
        store.getState().placeBuildBlock(def.id, id);
      }
      if (st === 0) expect(store.getState().save.coins).toBe(20_000 - 1400);
      if (st < 2) expect(store.getState().advanceBuildStage(def.id)).toBe(true);
    }
    expect(store.getState().save.coins).toBe(20_000 - 6400);
    const finalProg = stageProgress(def, workSaveOf(store.getState().save, def.id));
    expect(finalProg.isFinalComplete).toBe(true);
    expect(finalProg.overallPlaced).toBe(300);

    // 全ギミックをタップしてSFX/演出が発火すること
    const sim = makeSim(store, def);
    for (const g of def.stages.flatMap((s) => s.gimmicks)) {
      expect(sim.tapGimmick(g.id)).toBe(true);
    }

    // ボス襲来で親タウンが壊滅しても作品は壊れない
    store.getState().mutate((s) => ({
      ...s,
      maps: { ...s.maps, [def.mapId]: { ...s.maps[def.mapId]!, phase: 'DEVASTATED', epoch: 2 } },
    }));
    const after = workSaveOf(store.getState().save, def.id);
    expect(after.owned).toBe(true);
    expect(after.placed).toHaveLength(300);
    expect(after.completedStages).toEqual([0, 1, 2]);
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
    store.getState().markUnlockCelebrated();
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

  it('用地購入で500コイン消費し、無料ブロック5個が1回だけ付与される', () => {
    const { store } = makeStore(500);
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
    expect(store.getState().buyBuildLot(WORK_ID)).toEqual({ ok: false, reason: 'owned' });
    expect(store.getState().save.coins).toBe(0);
  });

  it('2,500コインで買った土地は、そのまま使える。差額も無料ブロックも、あらためては渡さない', () => {
    const { store, storage } = makeStore(40);
    clearBase(store);
    const free = stageBlocks(kotokotoCastle, 0).slice(0, 5).map((b) => b.id);
    const old = { ...defaultWorkSave(), owned: true, freeGranted: true, purchased: free, queue: free, stats: { blocksBought: 0, blocksPlaced: 0, coinsSpent: 2500 } };
    store.getState().mutate((s) => ({ ...s, builds: { ...s.builds, unlocked: true, works: { [WORK_ID]: old } } }));
    const again = createGameStore(storage);
    expect(again.getState().save.coins).toBe(40);
    expect(workSaveOf(again.getState().save, WORK_ID)).toEqual(old);
    expect(again.getState().buyBuildLot(WORK_ID)).toEqual({ ok: false, reason: 'owned' });
    expect(again.getState().save.coins).toBe(40);
  });

  it('コイン不足で用地もブロックも購入できない', () => {
    const { store } = makeStore(499);
    clearBase(store);
    expect(store.getState().buyBuildLot(WORK_ID)).toEqual({ ok: false, reason: 'coins' });
    setCoins(store, 500);
    store.getState().buyBuildLot(WORK_ID);
    expect(store.getState().buyBuildBlocks(WORK_ID, 1)).toEqual({ ok: false, reason: 'coins' });
  });

  it('1・5・10個購入と、残り必要数を超えて購入しない制御', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    expect(store.getState().buyBuildBlocks(WORK_ID, 1)).toMatchObject({ ok: true, bought: 1, cost: 20 });
    expect(store.getState().buyBuildBlocks(WORK_ID, 5)).toMatchObject({ ok: true, bought: 5, cost: 100 });
    expect(store.getState().buyBuildBlocks(WORK_ID, 10)).toMatchObject({ ok: true, bought: 10, cost: 200 });
    expect(stageProgress(kotokotoCastle, workSaveOf(store.getState().save, WORK_ID)).remainingToBuy).toBe(29);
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
});

describe('自動組み立てシミュレーションと3段階成長', () => {
  beforeEach(noon);
  afterEach(() => clock.reset());

  it('トラック搬入→クレーン→設置の順に進み、二重設置しない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    const sim = makeSim(store);
    const events: string[] = [];
    sim.on((e) => events.push(e.type === 'sfx' ? `sfx:${e.name}` : e.type));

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

    const dup = markBlockPlaced(store.getState().save, WORK_ID, ws.placed[0]!);
    expect(dup.placed).toBe(false);
    expect(workSaveOf(dup.save, WORK_ID).placed).toHaveLength(5);
  });

  it('途中でリロードしても未設置ブロックを失わず、続きから再開できる', () => {
    const { store, storage } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    const sim = makeSim(store);
    for (let i = 0; i < 90; i++) sim.update(0.1);
    const mid = workSaveOf(store.getState().save, WORK_ID);
    expect(mid.placed.length).toBeGreaterThan(0);
    expect(mid.placed.length).toBeLessThan(5);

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

  it('v6.1: セッション終了で pause された sim は進行しない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    const sim = makeSim(store);
    sim.paused = true;
    for (let i = 0; i < 100; i++) sim.update(0.1);
    expect(workSaveOf(store.getState().save, WORK_ID).placed).toHaveLength(0);
  });

  it('v6.5: ボス襲来・壊滅・復興中でも購入済みキューと建築進行が失われない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    store.getState().buyBuildBlocks(WORK_ID, 5);
    const sim = makeSim(store);
    // 親タウンが壊滅フェーズになっても建築simは停止せず継続できる
    store.getState().mutate((s) => ({
      ...s,
      maps: { ...s.maps, kotokoto: { ...s.maps.kotokoto!, phase: 'DEVASTATED', epoch: 2 } },
    }));
    for (let i = 0; i < 400; i++) {
      sim.update(0.1);
      if (workSaveOf(store.getState().save, WORK_ID).placed.length >= 5) break;
    }
    expect(workSaveOf(store.getState().save, WORK_ID).placed.length).toBeGreaterThanOrEqual(5);
  });
});

describe('v6.5 総点検の回帰テスト', () => {
  beforeEach(noon);
  afterEach(() => { clock.reset(); annex.area = null; });

  for (const def of ALL_WORKS) {
    it(`${def.id}: まわりを走る飾りが、作品・作業員・クレーン・荷降ろし場にめりこまず、土地からも出ない`, () => {
      const l = LANES[def.site.theme], s = def.site, [ox, oz] = s.origin;
      const blocks = def.stages.flatMap((st) => st.blocks).filter((b) => b.pos[1] < 1.4 && b.pos[1] + b.scale[1] > 0.3);
      const gap = (x: number, z: number, hx: number, hz: number) => Math.hypot(Math.max(0, Math.abs(x) - hx), Math.max(0, Math.abs(z) - hz));
      for (let i = 0; i < 180; i++) {
        const p = laneAt(l, (i / 90) * Math.PI);
        for (const b of blocks) {
          const dx = p.x - b.pos[0], dz = p.z - b.pos[2], c = Math.cos(b.rotY), n = Math.sin(b.rotY);
          expect(gap(dx * c - dz * n, dx * n + dz * c, b.scale[0] / 2, b.scale[2] / 2), b.id).toBeGreaterThan(l.r);
        }
        const x = p.x + ox, z = p.z + oz;
        for (const [wx, wz] of s.workers) expect(Math.hypot(x - wx, z - wz)).toBeGreaterThan(l.r + 0.25);
        expect(gap(x - s.craneAt[0], z - s.craneAt[1], 1.45, 1.45)).toBeGreaterThan(l.r);
        expect(gap(x - s.unloadAt[0], z - s.unloadAt[1], 1.7, 1.6)).toBeGreaterThan(l.r);
        expect(Math.abs(x) + l.r).toBeLessThan(s.tray.halfX);
        expect(Math.abs(z) + l.r).toBeLessThan(s.tray.halfZ);
      }
    });

    it(`${def.id}: ギミックの音が、すべて読みこまれている`, () => {
      const loaded = new Set<string>([...COMMON_SFX, ...MAPS[def.mapId]!.sfx, ...def.sfx]);
      for (const g of def.stages.flatMap((st) => st.gimmicks)) expect(loaded.has(g.sfx), `${g.id}:${g.sfx}`).toBe(true);
    });
  }

  it('トラックは、急に向きを変えずにバックで車庫へ戻る', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    store.getState().buyBuildLot(WORK_ID);
    const sim = makeSim(store);
    let last: number | null = null, out = 0;
    for (let i = 0; i < 200; i++) {
      sim.update(0.05);
      if (!sim.truck.visible) { last = null; continue; }
      if (sim.truck.phase === 'out') out++;
      if (last !== null) expect(Math.abs(sim.truck.heading - last)).toBeLessThan(0.01);
      last = sim.truck.heading;
    }
    expect(out).toBeGreaterThan(10);
  });

  it('TOP画面で先に解放されても、お祝いは街で1回だけ見せる。用地を持っている人には見せない', () => {
    const { store } = makeStore(10_000);
    clearBase(store);
    const g = store.getState();
    expect(g.syncUnlock()).toBe(true); // TOP画面。見せていないので、印はつけない
    expect(store.getState().save.builds.unlocked).toBe(true);
    expect(g.syncUnlock()).toBe(true); // 街
    g.markUnlockCelebrated();
    expect(g.syncUnlock()).toBe(false);

    const old = makeStore(10_000).store;
    clearBase(old);
    old.getState().buyBuildLot(WORK_ID);
    expect(old.getState().syncUnlock()).toBe(false);
  });

  it('つないだ土地の上では、机の高さまで沈まない', () => {
    activateMap('kotokoto');
    expect(elevation(26, 0)).toBeLessThan(-0.9);
    annex.area = { x0: 22.6, x1: 57.7, z0: -14.5, z1: 14.5 };
    for (const x of [22.7, 24, 26, 29.2]) expect(elevation(x, 0)).toBe(0);
    expect(elevation(-26, 0)).toBeLessThan(-0.9);
    expect(elevation(26, -17)).toBeLessThan(-0.9);
  });
});

describe('v6.6 完成後の片づけと景観', () => {
  beforeEach(noon);
  afterEach(() => clock.reset());

  for (const def of ALL_WORKS) {
    it(`${def.id}: 景観の物が、作品・道・周回コース・作業員・工事の物にぶつからず、土地からも出ない`, () => {
      const s = def.site, l = LANES[s.theme], [ox, oz] = s.origin, { base, done } = DECOR[s.theme];
      const gap = (x: number, z: number, hx: number, hz: number) => Math.hypot(Math.max(0, Math.abs(x) - hx), Math.max(0, Math.abs(z) - hz));
      const blocks = def.stages.flatMap((st) => st.blocks).filter((b) => b.pos[1] < 2);
      const [ux, uz] = s.unloadAt, [tx, tz] = s.truckEnter;
      const roadX = (ux + tx) / 2, roadZ = (uz + tz) / 2, roadHX = Math.abs(ux - tx) / 2 + 1.6, roadHZ = Math.abs(uz - tz) / 2 + 1.8;
      const all = [...base, ...done];
      all.forEach(([kind, x, z], i) => {
        const r = DECOR_R[kind], at = `${kind} ${x},${z}`;
        expect(Math.abs(x) + r * 0.8, at).toBeLessThan(s.tray.halfX);
        expect(Math.abs(z) + r * 0.8, at).toBeLessThan(s.tray.halfZ);
        for (const b of blocks) {
          const dx = x - ox - b.pos[0], dz = z - oz - b.pos[2], c = Math.cos(b.rotY), n = Math.sin(b.rotY);
          expect(gap(dx * c - dz * n, dx * n + dz * c, b.scale[0] / 2, b.scale[2] / 2), `${at} ${b.id}`).toBeGreaterThan(r * 0.8);
        }
        for (let k = 0; k < 120; k++) { const p = laneAt(l, (k / 60) * Math.PI); expect(Math.hypot(p.x + ox - x, p.z + oz - z), `${at} lane`).toBeGreaterThan(l.r + r * 0.8); }
        for (const [wx, wz] of s.workers) expect(Math.hypot(x - wx, z - wz), `${at} worker`).toBeGreaterThan(r * 0.8 + 0.3);
        expect(gap(x - tx, z - tz, 1.1, 2.6), `${at} garage`).toBeGreaterThan(r * 0.5);
        if (i < base.length) {
          expect(gap(x - roadX, z - roadZ, roadHX, roadHZ), `${at} road`).toBeGreaterThan(r * 0.5);
          expect(gap(x - s.craneAt[0], z - s.craneAt[1], 1.45, 1.45), `${at} crane`).toBeGreaterThan(r * 0.8);
        }
        all.slice(i + 1).forEach(([k2, x2, z2]) => expect(Math.hypot(x - x2, z - z2), `${at} / ${k2} ${x2},${z2}`).toBeGreaterThan((r + DECOR_R[k2]) * 0.7));
      });
    });

    it(`${def.id}: 第3段階ができたあとだけ片づき、開きなおしても片づいたまま`, () => {
      const { store, storage } = makeStore(10_000, def.mapId);
      const bridge = (st: typeof store) => makeSim(st, def);
      for (const stage of [0, 1]) {
        debugCompleteStage(store, def.id, stage);
        const sim = bridge(store);
        for (let i = 0; i < 100; i++) sim.update(0.1);
        expect(sim.tidy).toBe(0);
      }
      store.getState().advanceBuildStage(def.id);
      debugSetStagePct(store, def.id, 99);
      const before = workSaveOf(store.getState().save, def.id);
      const total = def.stages.reduce((n, st) => n + st.blocks.length, 0);
      expect(before.placed.length).toBeLessThan(total);
      debugAddBlocks(store, def.id, total - before.placed.length);
      const sim = bridge(store);
      expect(sim.tidy).toBe(0);
      let doneAt = -1, tidyAt = -1;
      for (let i = 0; i < 900 && sim.tidy < 1; i++) {
        sim.update(0.1);
        if (doneAt < 0 && workSaveOf(store.getState().save, def.id).placed.length === total) doneAt = i;
        if (tidyAt < 0 && sim.tidy > 0) { tidyAt = i; expect(sim.truck.visible).toBe(false); expect(sim.state).toBe('idle'); }
      }
      expect(sim.tidy).toBe(1);
      expect(tidyAt - doneAt).toBeGreaterThan(20); // お祝いの始まりを見せてから
      expect(tidyAt - doneAt).toBeLessThan(150);
      expect(bridge(createGameStore(storage)).tidy).toBe(1);
    });
  }
});

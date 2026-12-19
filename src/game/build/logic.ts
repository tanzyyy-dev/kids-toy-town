import type { SaveData } from '../../persistence/save';
import { BUILD_WORKS, getBuildWork } from './index';
import { BASE_TOWNS, type BlockDef, type BuildsSave, type BuildWorkDef, type BuildWorkSave } from './types';

export const defaultBuildsSave = (): BuildsSave => ({
  unlocked: false,
  unlockCelebrated: false,
  works: {},
});

export const defaultWorkSave = (): BuildWorkSave => ({
  owned: false,
  freeGranted: false,
  stage: 0,
  completedStages: [],
  purchased: [],
  placed: [],
  queue: [],
  celebratedStages: [],
  gimmicks: [],
  stats: { blocksBought: 0, blocksPlaced: 0, coinsSpent: 0 },
});

/**
 * 基本4タウン（kotokoto / minato / sora / yama）を1回でもクリアした実績があるか。
 * 一度解放されたら、再襲来・壊滅・休憩でも失わない。
 * 将来5つ以上の復興タウンが増えても、この条件は変えない。
 */
export function hasClearedBaseTowns(save: SaveData): boolean {
  return BASE_TOWNS.every((id) => (save.maps[id]?.bossWins ?? 0) > 0);
}

export function isBuildUnlocked(save: SaveData): boolean {
  return save.builds.unlocked || hasClearedBaseTowns(save);
}

/**
 * 解放実績がそろっていれば unlocked を true にして永続化する。
 * newlyUnlocked は「お祝いをまだ見せていない」の意味。TOP画面で先に解放されても、次に街へ入ったときに見せられる。
 * もう用地を持っている人には、いまさら見せない。
 */
export function syncBuildUnlock(save: SaveData): { save: SaveData; newlyUnlocked: boolean } {
  const newlyUnlocked = !save.builds.unlockCelebrated && !Object.values(save.builds.works).some((w) => w.owned);
  if (save.builds.unlocked) return { save, newlyUnlocked };
  if (!hasClearedBaseTowns(save)) return { save, newlyUnlocked: false };
  return {
    newlyUnlocked,
    save: { ...save, builds: { ...save.builds, unlocked: true } },
  };
}

export const workSaveOf = (save: SaveData, workId: string): BuildWorkSave =>
  save.builds.works[workId] ?? defaultWorkSave();

/** 建築エリアのローカル座標を親タウンのワールド座標へ変換 */
export function buildLocalToWorld(def: BuildWorkDef, lx: number, lz: number): [number, number] {
  return [def.site.offset[0] + lx, def.site.offset[1] + lz];
}

/** ワールド座標を建築エリアのローカル座標へ変換 */
export function worldToBuildLocal(def: BuildWorkDef, wx: number, wz: number): [number, number] {
  return [wx - def.site.offset[0], wz - def.site.offset[1]];
}

export const withWork = (save: SaveData, workId: string, patch: Partial<BuildWorkSave>): SaveData => ({
  ...save,
  builds: {
    ...save.builds,
    works: {
      ...save.builds.works,
      [workId]: { ...workSaveOf(save, workId), ...patch },
    },
  },
});

export function stageBlocks(def: BuildWorkDef, stage: number): readonly BlockDef[] {
  return def.stages[stage]?.blocks ?? [];
}

/** 指定段階までの全ブロック（前段階のものを含む） */
export function blocksUpToStage(def: BuildWorkDef, maxStage: number): BlockDef[] {
  const out: BlockDef[] = [];
  for (let i = 0; i <= Math.min(maxStage, def.stages.length - 1); i++) {
    out.push(...def.stages[i]!.blocks);
  }
  return out;
}

export interface StageProgress {
  stage: number;
  totalStages: number;
  /** 現在の段階で設置済みのブロック数 */
  placed: number;
  /** 現在の段階で購入済み（設置済み含む）のブロック数 */
  purchased: number;
  /** 現在の段階で未設置の購入済み（待ちキュー）数 */
  queued: number;
  /** 現在の段階で必要なブロック総数 */
  total: number;
  /** 設置済み基準の完成率（0〜100の整数） */
  pct: number;
  /** 現在の段階が100%完成しているか */
  isStageComplete: boolean;
  /** 最終段階まで完成しているか */
  isFinalComplete: boolean;
  /** 現在の段階でまだ購入できる残り個数 */
  remainingToBuy: number;
  /** 次に段階を進めることができるか */
  canAdvance: boolean;
  /** 累計設置済み / 全段階合計 */
  overallPlaced: number;
  overallTotal: number;
}

/** 完成率は必ず「実際に設置済みのブロック数」を基準にする */
export function stageProgress(def: BuildWorkDef, ws: BuildWorkSave, stageIndex = ws.stage): StageProgress {
  const stage = Math.max(0, Math.min(stageIndex, def.stages.length - 1));
  const blocks = stageBlocks(def, stage);
  const placedSet = new Set(ws.placed);
  const purchasedSet = new Set(ws.purchased);

  const placed = blocks.filter((b) => placedSet.has(b.id)).length;
  const purchased = blocks.filter((b) => purchasedSet.has(b.id)).length;
  const total = blocks.length;
  const pct = total > 0 ? Math.min(100, Math.floor((placed / total) * 100)) : 0;
  const isStageComplete = total > 0 && placed >= total;
  const isFinalComplete = isStageComplete && stage === def.stages.length - 1;
  const remainingToBuy = Math.max(0, total - purchased);
  const queued = Math.max(0, purchased - placed);
  const canAdvance = isStageComplete && stage < def.stages.length - 1;

  const overallTotal = def.stages.reduce((acc, s) => acc + s.blocks.length, 0);
  const overallPlaced = ws.placed.length;

  return {
    stage,
    totalStages: def.stages.length,
    placed,
    purchased,
    queued,
    total,
    pct,
    isStageComplete,
    isFinalComplete,
    remainingToBuy,
    canAdvance,
    overallPlaced,
    overallTotal,
  };
}

/** 実際に購入できる個数と価格を計算（残り数を超えて購入しない） */
export function quoteBlocks(def: BuildWorkDef, ws: BuildWorkSave, requested: number): { count: number; cost: number } {
  const prog = stageProgress(def, ws);
  if (!ws.owned || prog.isStageComplete || requested <= 0) return { count: 0, cost: 0 };
  const count = Math.min(Math.floor(requested), prog.remainingToBuy);
  return { count, cost: count * def.blockPrice };
}

export type LotBuyResult =
  | { ok: true; save: SaveData; freeAdded: number }
  | { ok: false; reason: 'locked' | 'owned' | 'coins' | 'missing' };

/** 用地を購入し、初回無料ブロックを1回だけ付与する */
export function buyLot(save: SaveData, workId: string): LotBuyResult {
  const def = getBuildWork(workId);
  if (!def) return { ok: false, reason: 'missing' };
  if (!isBuildUnlocked(save)) return { ok: false, reason: 'locked' };
  const ws = workSaveOf(save, workId);
  if (ws.owned) return { ok: false, reason: 'owned' };
  if (save.coins < def.lotPrice) return { ok: false, reason: 'coins' };

  const purchased = [...ws.purchased];
  const queue = [...ws.queue];
  let freeAdded = 0;

  if (!ws.freeGranted && def.freeBlocks > 0) {
    const purchasedSet = new Set(purchased);
    const first = stageBlocks(def, 0).filter((b) => !purchasedSet.has(b.id)).slice(0, def.freeBlocks);
    for (const b of first) {
      purchased.push(b.id);
      queue.push(b.id);
      freeAdded++;
    }
  }

  const next = withWork(
    { ...save, coins: save.coins - def.lotPrice, builds: { ...save.builds, unlocked: true } },
    workId,
    {
      owned: true,
      freeGranted: true,
      purchased,
      queue,
      stats: { ...ws.stats, coinsSpent: ws.stats.coinsSpent + def.lotPrice },
    },
  );
  return { ok: true, save: next, freeAdded };
}

export type BlocksBuyResult =
  | { ok: true; save: SaveData; bought: number; cost: number; ids: string[] }
  | { ok: false; reason: 'locked' | 'unowned' | 'complete' | 'coins' | 'missing' };

/** 次の必要ブロックを順番に購入してキューに追加する */
export function buyBlocks(save: SaveData, workId: string, requested: number): BlocksBuyResult {
  const def = getBuildWork(workId);
  if (!def) return { ok: false, reason: 'missing' };
  if (!isBuildUnlocked(save)) return { ok: false, reason: 'locked' };
  const ws = workSaveOf(save, workId);
  if (!ws.owned) return { ok: false, reason: 'unowned' };
  const q = quoteBlocks(def, ws, requested);
  if (q.count <= 0) return { ok: false, reason: 'complete' };
  if (save.coins < q.cost) return { ok: false, reason: 'coins' };

  const purchasedSet = new Set(ws.purchased);
  const picks = stageBlocks(def, ws.stage)
    .filter((b) => !purchasedSet.has(b.id))
    .slice(0, q.count)
    .map((b) => b.id);

  if (picks.length === 0) return { ok: false, reason: 'complete' };
  const actualCost = picks.length * def.blockPrice;
  if (save.coins < actualCost) return { ok: false, reason: 'coins' };

  const next = withWork({ ...save, coins: save.coins - actualCost }, workId, {
    purchased: [...ws.purchased, ...picks],
    queue: [...ws.queue, ...picks],
    stats: {
      ...ws.stats,
      blocksBought: ws.stats.blocksBought + picks.length,
      coinsSpent: ws.stats.coinsSpent + actualCost,
    },
  });
  return { ok: true, save: next, bought: picks.length, cost: actualCost, ids: picks };
}

export interface PlaceResult {
  save: SaveData;
  placed: boolean;
  completedStage: number | null;
}

/** 1ブロックの設置を確定する（冪等：二重設置しない） */
export function markBlockPlaced(save: SaveData, workId: string, blockId: string): PlaceResult {
  const def = getBuildWork(workId);
  if (!def) return { save, placed: false, completedStage: null };
  const ws = workSaveOf(save, workId);
  if (!ws.purchased.includes(blockId) || ws.placed.includes(blockId)) {
    return { save, placed: false, completedStage: null };
  }

  const placed = [...ws.placed, blockId];
  const placedSet = new Set(placed);
  const queue = ws.queue.filter((id) => id !== blockId);
  const completedStages = [...ws.completedStages];
  const gimmicks = [...ws.gimmicks];
  let completedStage: number | null = null;

  for (const s of def.stages) {
    if (!completedStages.includes(s.index) && s.blocks.length > 0 && s.blocks.every((b) => placedSet.has(b.id))) {
      completedStages.push(s.index);
      completedStages.sort((a, b) => a - b);
      completedStage = s.index;
      for (const g of s.gimmicks) {
        if (!gimmicks.includes(g.id)) gimmicks.push(g.id);
      }
    }
  }

  const next = withWork(save, workId, {
    placed,
    queue,
    completedStages,
    gimmicks,
    stats: { ...ws.stats, blocksPlaced: ws.stats.blocksPlaced + 1 },
  });
  return { save: next, placed: true, completedStage };
}

/** 現在の段階が完成していたら、次の段階へ進む（前段階のブロックは残す） */
export function advanceWorkStage(save: SaveData, workId: string): { ok: boolean; save: SaveData; stage: number } {
  const def = getBuildWork(workId);
  if (!def) return { ok: false, save, stage: 0 };
  const ws = workSaveOf(save, workId);
  const prog = stageProgress(def, ws);
  if (!prog.canAdvance) return { ok: false, save, stage: ws.stage };
  const nextStage = ws.stage + 1;
  return { ok: true, stage: nextStage, save: withWork(save, workId, { stage: nextStage }) };
}

/** 完成演出を見た記録を残す */
export function markStageCelebrated(save: SaveData, workId: string, stage: number): SaveData {
  const ws = workSaveOf(save, workId);
  if (ws.celebratedStages.includes(stage)) return save;
  return withWork(save, workId, { celebratedStages: [...ws.celebratedStages, stage].sort((a, b) => a - b) });
}

/**
 * 読めない項目を取り除き、セーブの整合性を保つパーサー。
 * purchased ⊃ placed、queue ⊂ (purchased \ placed) を保証する。
 */
export function parseBuilds(raw: unknown): BuildsSave {
  const base = defaultBuildsSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const d = raw as Record<string, unknown>;
  const rawWorks = d.works && typeof d.works === 'object' && !Array.isArray(d.works) ? (d.works as Record<string, unknown>) : {};
  const works: Record<string, BuildWorkSave> = {};

  for (const [id, v] of Object.entries(rawWorks)) {
    const def = BUILD_WORKS[id];
    if (!def || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const w = v as Record<string, unknown>;
    const validIds = new Set(def.stages.flatMap((s) => s.blocks.map((b) => b.id)));
    const orderOf = new Map(def.stages.flatMap((s) => s.blocks.map((b, i) => [b.id, s.index * 10000 + i])));
    const strList = (arr: unknown) =>
      Array.isArray(arr) ? [...new Set(arr.filter((x): x is string => typeof x === 'string' && validIds.has(x)))] : [];
    const numCount = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

    const purchased = strList(w.purchased).sort((a, b) => (orderOf.get(a) ?? 0) - (orderOf.get(b) ?? 0));
    const purchasedSet = new Set(purchased);
    const placed = strList(w.placed)
      .filter((x) => purchasedSet.has(x))
      .sort((a, b) => (orderOf.get(a) ?? 0) - (orderOf.get(b) ?? 0));
    const placedSet = new Set(placed);
    const queue = purchased.filter((x) => !placedSet.has(x));

    const maxStage = def.stages.length - 1;
    const stage = Math.min(maxStage, numCount(w.stage));

    const completedStages: number[] = [];
    for (const s of def.stages) {
      if (s.blocks.length > 0 && s.blocks.every((b) => placedSet.has(b.id))) completedStages.push(s.index);
    }

    const validGimmicks = new Set(def.stages.flatMap((s) => s.gimmicks.map((g) => g.id)));
    const gimmicksSet = new Set(
      Array.isArray(w.gimmicks) ? w.gimmicks.filter((x): x is string => typeof x === 'string' && validGimmicks.has(x)) : [],
    );
    for (const idx of completedStages) {
      for (const g of def.stages[idx]!.gimmicks) gimmicksSet.add(g.id);
    }

    const celebratedStages = Array.isArray(w.celebratedStages)
      ? [...new Set(w.celebratedStages.filter((x): x is number => typeof x === 'number' && completedStages.includes(x)))]
      : [];

    const st = w.stats && typeof w.stats === 'object' && !Array.isArray(w.stats) ? (w.stats as Record<string, unknown>) : {};
    works[id] = {
      owned: w.owned === true,
      freeGranted: w.freeGranted === true,
      stage,
      completedStages,
      purchased,
      placed,
      queue,
      celebratedStages,
      gimmicks: [...gimmicksSet],
      stats: {
        blocksBought: numCount(st.blocksBought),
        blocksPlaced: Math.max(placed.length, numCount(st.blocksPlaced)),
        coinsSpent: numCount(st.coinsSpent),
      },
    };
  }

  return {
    unlocked: d.unlocked === true,
    unlockCelebrated: d.unlockCelebrated === true,
    works,
  };
}

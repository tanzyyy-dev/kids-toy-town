import type { SfxName } from '../../audio/names';
import type { VoiceId } from '../../audio/voices';

/** 基本4タウン。建築機能の解放条件は、将来タウンが増えても、この4つで固定する */
export const BASE_TOWNS = ['kotokoto', 'minato', 'sora', 'yama'] as const;

/** ブロックの基本形状（InstancedMesh で形状ごとにまとめて描く） */
export type BlockShape = 'brick' | 'slab' | 'arch' | 'cone' | 'turret' | 'battlement'
  // 船の部品。prow は +x がとがった船首、funnel は色も模様もついた煙突（白で塗る）
  | 'prow' | 'cabin' | 'rail' | 'funnel' | 'lifeboat';

export interface BlockDef {
  /** 段階をまたいで一意な安定ID */
  id: string;
  shape: BlockShape;
  color: string;
  /** 作品の原点からの中心・底面座標（y はブロック底面の高さ） */
  pos: readonly [number, number, number];
  /** Y軸まわりの向き（ラジアン） */
  rotY: number;
  /** 形状ごとの拡大率 [x, y, z] */
  scale: readonly [number, number, number];
  /** 組み立て順番（小さいほど先。土台から上へ積む） */
  order: number;
  /** 所属する段階 (0, 1, 2) */
  stage: number;
}

export interface GimmickDef {
  id: string;
  /** 解放される段階 (0, 1, 2) */
  stage: number;
  /** タップ判定の中心（作品の原点から） */
  at: readonly [number, number, number];
  /** タップしやすさの半径 */
  r: number;
  sfx: SfxName;
}

export interface CelebrationDef {
  cameraZoom: number;
  confetti: number;
  fireworks: boolean;
  voices: readonly VoiceId[];
}

export interface BuildStageDef {
  /** 段階の番号 (0, 1, 2) */
  index: number;
  /** この段階で追加するブロック（前段階のものは残る） */
  blocks: readonly BlockDef[];
  /** その段階が完成したときにだけ公開する名前。完成前には出さない */
  revealName: string;
  /** この段階で新しく解放されるギミック */
  gimmicks: readonly GimmickDef[];
  celebration: CelebrationDef;
}

/** 建築エリアの地面とギミックのテーマ */
export type BuildTheme = 'castle' | 'ship' | 'space' | 'dino';

export interface BuildSiteLayout {
  tray: { halfX: number; halfZ: number; tableY: number };
  /** 地面・車庫・ジョイント・ギミックの見た目テーマ */
  theme: BuildTheme;
  /** 親タウンのワールド座標系での建築エリア中心オフセット [x, z] */
  offset: readonly [number, number];
  /** 作品を置く中心（建築エリアのローカル座標） */
  origin: readonly [number, number];
  /** トラックが荷降ろしする場所 */
  unloadAt: readonly [number, number];
  /** トラックの出入口 */
  truckEnter: readonly [number, number];
  truckExit: readonly [number, number];
  /** クレーンの土台位置 */
  craneAt: readonly [number, number];
  /** 作業員が待機・移動する場所 */
  workers: readonly (readonly [number, number])[];
  /** 親タウンと接続する位置（ローカル座標） */
  entrance: readonly [number, number];
}

export interface BuildWorkDef {
  /** 作品ID（内部用。完成前にUIへは出さない） */
  id: string;
  /** 所属タウンのマップID */
  mapId: string;
  /** 用地の価格（コイン） */
  lotPrice: number;
  /** ブロック1個の価格（コイン） */
  blockPrice: number;
  /** 用地購入時に1回だけプレゼントするブロック数 */
  freeBlocks: number;
  /** 段階定義（原則3段階） */
  stages: readonly BuildStageDef[];
  /** 建築現場の配置 */
  site: BuildSiteLayout;
  /** 現場のBGM */
  bgm: 'town' | 'top' | 'recovery' | 'parade';
  /** 現場で使う効果音 */
  sfx: readonly SfxName[];
}

/** 作品ごとの保存状態 */
export interface BuildWorkSave {
  owned: boolean;
  freeGranted: boolean;
  /** 現在取り組んでいる段階 (0, 1, 2) */
  stage: number;
  /** 完成済みの段階番号 */
  completedStages: number[];
  /** 購入済み（無料付与含む）のブロックID */
  purchased: string[];
  /** 実際に設置済みのブロックID */
  placed: string[];
  /** 建築待ちキュー（未設置の購入済みブロック順） */
  queue: string[];
  /** 完成演出を再生済みの段階 */
  celebratedStages: number[];
  /** 解放済みのギミックID */
  gimmicks: string[];
  stats: { blocksBought: number; blocksPlaced: number; coinsSpent: number };
}

/** 全体の建築セーブデータ */
export interface BuildsSave {
  /** 基本4タウンを1回でもクリアした実績で解放（一度trueなら失わない） */
  unlocked: boolean;
  /** 初回解放のお祝い演出を見たか */
  unlockCelebrated: boolean;
  works: Record<string, BuildWorkSave>;
}

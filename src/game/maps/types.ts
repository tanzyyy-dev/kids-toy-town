import type { VehicleKind } from '../config/vehicles';

/** マップを1つ足すのに必要なデータの型。処理は共通、数字と配置だけをマップが持つ。 */
export interface NodeDef { x: number; z: number; signal?: boolean; outside?: boolean }

/** 立ち寄り先と車庫。lane は「どのノードからどのノードへ向かう車線か」。点は [x, z]。 */
export interface PoiDef {
  id: string;
  kind: 'gas' | 'station';
  lane: readonly [string, string];
  /** 車線から離れる位置・戻る位置（車線の始点からの距離） */
  leaveAt: number;
  rejoinAt: number;
  stop: readonly [number, number];
  stopHeading: number;
  /** back: 来た道をバックで戻る / through: 通り抜け / turntable: その場で回って前進で出る */
  exit: 'back' | 'through' | 'turntable';
  wait: readonly [number, number];
}

export type PropKind = 'house' | 'shop' | 'tree' | 'signal' | 'lamp' | 'sign' | 'clock';
/** 倒れることがある建物や設備。heading は正面の向き、fall は倒れる向き。 */
export interface PropDef {
  id: string; kind: PropKind; x: number; z: number; heading: number; fall: number; variant?: number;
  /** 信号機のとき：どの交差点の、どちらから来る車に向いているか */
  node?: string; from?: string;
}

export interface PersonDef { x: number; z: number; shirt: string; pants: string; hair: string }

// ───────── 事件 ─────────
export type IncidentKind = 'rescue' | 'fire' | 'building' | 'road' | 'tree' | 'jam' | 'animal' | 'facility' | 'rooftop';
export type WorkAct = 'help' | 'bucket' | 'hammer' | 'sweep' | 'guide' | 'torch' | 'boo';
export interface IncidentDef {
  /** 専門の施設。null は、だれでも手で直す */
  facility: string | null;
  /** 人が1人で作業したときの秒数（移動は含まない） */
  humanWork: number;
  /** 手があいていれば、何人まで手伝うか */
  maxPeople: number;
  reward: number;
  act: WorkAct;
  /** 次に勧める順番。小さいほど先 */
  priority: number;
}

// ───────── 施設 ─────────
export interface UnitDef { kind: VehicleKind; poi: string }
export interface HeliDef { pad: readonly [number, number, number]; color: 'red' | 'white' | 'blue' }
export interface FacilityLevelDef {
  price: number;
  name: string;
  /** このレベルで新しく加わるもの。前のレベルのものは残る */
  units: readonly UnitDef[];
  heli?: HeliDef;
  staff: number;
  /** 新しく来る車の、画面での呼び名 */
  arrival: string;
}
export interface FacilityDef {
  id: string;
  name: string;
  /** 予定地のまんなか */
  x: number; z: number;
  color: string;
  /** 働く人の服。なければ color と同じ */
  uniform?: string;
  hat: string;
  staffAt: readonly (readonly [number, number])[];
  levels: readonly FacilityLevelDef[];
}

// ───────── ボス ─────────
export interface BossDef {
  id: string; name: string;
  /** 歩く速さと、車がよける半径 */
  speed: number; radius: number;
  enter: readonly [number, number]; center: readonly [number, number]; exit: readonly [number, number];
  /** 再戦で立ち止まる交差点。施設の車の出口をふさがない場所にする */
  stand: string;
  /** 再戦で、いたずらを諦めるまでの調整値（秒） */
  battle: { passive: number; minTime: number; perSolved: number; perCheer: number; waves: readonly number[] };
}

export interface MapDef {
  id: string;
  name: string;
  nodes: Record<string, NodeDef>;
  edges: readonly (readonly [string, string])[];
  pois: readonly PoiDef[];
  props: readonly PropDef[];
  roadSpots: readonly (readonly [number, number])[];
  people: readonly PersonDef[];
  /** 襲来のあと、ひとりだけ立っている人の番号 */
  hero: number;
  cars: readonly { kind: VehicleKind; color: string; lane: string }[];
  facilities: readonly FacilityDef[];
  incidents: Record<IncidentKind, IncidentDef>;
  boss: BossDef;
  /** 初回の襲来で起きること。「種類|対象」 */
  wreck: readonly string[];
  /** 終了時の襲来で起きること。施設の一時停止は自動で加わる */
  sessionWreck: readonly string[];
  /** 復興中と平和なときに、あとから起きる小さな事件 */
  trickle: readonly { kind: IncidentKind; weight: number; minLevels?: number }[];
  /** 車が一周する道（パレード）。閉じた輪 */
  paradeRing: readonly string[];
  paradeFloats: readonly VehicleKind[];
  /** 初めてボスを追い返したときに、街へ加わるもの */
  gifts: readonly string[];
}

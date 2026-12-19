import type { Track } from '../../audio/engine';
import type { SfxName } from '../../audio/names';
import type { VoiceId } from '../../audio/voices';
import type { Weapon } from '../config/battle';
import type { AircraftKind, RailKind, ShipKind, TrainKind, VehicleKind } from '../config/vehicles';

/** マップを1つ足すのに必要なデータの型。処理は共通、数字と配置だけをマップが持つ。 */
export interface NodeDef {
  x: number; z: number; signal?: boolean; outside?: boolean;
  /** 働く車だけが入る道（空港の中など）。一般の車と散歩の人は来ない */
  service?: boolean;
}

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

export type PropKind = 'house' | 'shop' | 'tree' | 'signal' | 'lamp' | 'sign' | 'clock'
  | 'warehouse' | 'container' | 'crane' | 'lighthouse' | 'pier' | 'boat'
  | 'terminal' | 'hangar' | 'tower' | 'radar' | 'runlight' | 'windsock'
  | 'station' | 'bridge' | 'gate' | 'ropeway' | 'hut' | 'lookout';
/** 倒れることがある建物や設備。heading は正面の向き、fall は倒れる向き。 */
export interface PropDef {
  id: string; kind: PropKind; x: number; z: number; heading: number; fall: number; variant?: number;
  /** 信号機のとき：どの交差点の、どちらから来る車に向いているか */
  node?: string; from?: string;
  /** 人が直すときに立つ場所。橋や駅のように、決まった場所からしか近づけないもの */
  stand?: readonly [number, number];
}

export interface PersonDef { x: number; z: number; shirt: string; pants: string; hair: string }

// ───────── 事件 ─────────
export type IncidentKind = 'rescue' | 'fire' | 'building' | 'road' | 'tree' | 'jam' | 'animal' | 'facility' | 'rooftop'
  | 'container' | 'pier' | 'boat' | 'debris' | 'swim' | 'seal'
  | 'plane' | 'runway' | 'taxiway' | 'control' | 'luggage' | 'stuck' | 'flock'
  | 'track' | 'bridge' | 'station' | 'crossing' | 'ropeway' | 'rockfall'
  // 平和なときだけの、うれしい仕事
  | 'plant' | 'festival' | 'cargo' | 'seaclean' | 'loading' | 'welcome';
export type WorkAct = 'help' | 'bucket' | 'hammer' | 'sweep' | 'guide' | 'torch' | 'boo' | 'rope' | 'float';
/** 事件が起きる相手。壊れ方・直り方の処理は、種類の名前ではなく、これで分かれる */
export type IncidentOn = 'person' | 'prop' | 'road' | 'facility' | 'node' | 'animal' | 'roof' | 'float' | 'plane' | 'job';
export type MarkerIcon = 'help' | 'water' | 'wrench' | 'paw' | 'hand' | 'up' | 'traffic' | 'anchor' | 'plane' | 'tower' | 'bag' | 'plant' | 'party' | 'box' | 'train' | 'gondola' | 'rock';
/** 事件の前の寸劇。dash: 猫と犬 / rascal: いたずら者 / squirt: 海から顔を出す小さなタコ / peck: 空からおりてくる小さな鳥 */
export type Prankster = 'dash' | 'rascal' | 'squirt' | 'peck';
export interface IncidentDef {
  on: IncidentOn;
  /** 対象になる物の種類（on が prop と roof のとき） */
  props?: readonly PropKind[];
  /** 起きる場所をしぼる。道のひび（roadSpots）や、落とし物の場所（spots）の番号 */
  spots?: readonly number[];
  /** 倒れるのではなく、火がつく */
  burns?: boolean;
  /** 人を助ける事件。「たすける」と数える */
  person?: boolean;
  prank?: readonly Prankster[];
  icon: MarkerIcon;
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
  /** 地面に現れるときの音。なければ、ごとんという音 */
  sfx?: SfxName;
  /** 道をふさぐ。片づくまで、ふだんの車は手前で待つ（働く車は、わきを通る） */
  blocks?: boolean;
}

// ───────── 施設 ─────────
export interface UnitDef { kind: VehicleKind; poi: string }
export interface ShipUnitDef { kind: ShipKind; berth: string }
/** 線路の上を走る、鉄道の作業車。bay は railway.bays の番号 */
export interface RailUnitDef { kind: RailKind; bay: number }
export interface HeliDef { pad: readonly [number, number, number]; color: 'red' | 'white' | 'blue' }
export interface FacilityLevelDef {
  price: number;
  name: string;
  /** このレベルで新しく加わるもの。前のレベルのものは残る */
  units: readonly UnitDef[];
  ships?: readonly ShipUnitDef[];
  rails?: readonly RailUnitDef[];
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
  /** 出動の合図の音 */
  call: { name: SfxName; rate: number };
  /** 再戦の応援で、ボスのほうへ飛ばすもの */
  aid: 'water' | 'heart' | 'star';
}

// ───────── ボス ─────────
export interface BossDef {
  id: string; name: string;
  /** 声と、足もとの音 */
  voice: SfxName; step: SfxName;
  /** ほえるときに、いっしょに鳴らす音（胸をたたく音など） */
  beat?: SfxName;
  /** 小さな仲間（peck の役者）が、顔を出すときの音 */
  little?: SfxName;
  /** 海のボスは、登場と退場のとき水の中にいる。空のボスは、飛んできて center に降りる */
  medium: 'land' | 'sea' | 'air';
  /** 空のボスが、降りる前に通る空の点（旋回） */
  circle?: readonly (readonly [number, number])[];
  /** 登場して、声をあげる場所。なければ、center の少し手前 */
  roarAt?: readonly [number, number];
  /** 歩く速さと、車がよける半径 */
  speed: number; radius: number;
  enter: readonly [number, number]; center: readonly [number, number]; exit: readonly [number, number];
  /** 再戦で立ち止まる場所。施設の車の出口をふさがない場所にする */
  stand: readonly [number, number];
  /** 再戦で、働く車が集まる交差点 */
  rally: string;
  /** 再戦で、いたずらを諦めるまでの調整値（秒）。raids は、いたずらのたびに起きる事件 */
  battle: { passive: number; minTime: number; perSolved: number; perAttack: number; waves: readonly number[]; raids: readonly (readonly IncidentKind[])[];
    /** 攻撃が当たる体の高さ・頭のてっぺん・太さ */
    body: { y: number; head: number; r: number };
    /** 反撃。かまえ・飛んでくるものの形と色・1回の数 */
    counter: { act: 'stomp' | 'roar'; look: CounterLook; color: string; orbs: number };
    /** 必殺技。weapon があれば全員がその武器で撃つ。lob は山なりの高さ、splash は大きな水しぶき */
    finale: { weapon?: Weapon; lob?: number; splash?: boolean; color: string };
  };
}
/** ボスの反撃で飛んでくるもの。火の玉・水の玉・つむじ風・ころがる岩 */
export type CounterLook = 'fire' | 'bubble' | 'twister' | 'rock';

// ───────── 海 ─────────
export interface BerthDef {
  at: readonly [number, number]; heading: number;
  /** 入るときと出るときに通る航路の点。in の最初と out の最後は、輪の上の点 */
  in: readonly string[]; out: readonly string[];
}
/** 自動で航海する船。berth がなければ、止まらずに回り続ける。laps は1回の航海で回る数、wait は泊まる秒数 */
export interface CivilShipDef { kind: ShipKind; color: string; berth: string | null; wait: readonly [number, number]; laps: number; /** 始まりの位置。輪の点の番号 */ start: number }
/** 海のあるマップだけが持つ。航路は、向きを決めた輪と、そこへつながる点でできている */
export interface SeaDef {
  /** 水面の高さ */
  y: number;
  /** 船が入れる水の範囲 [x0, z0, x1, z1] */
  water: readonly (readonly [number, number, number, number])[];
  nodes: Record<string, readonly [number, number]>;
  edges: readonly (readonly [string, string])[];
  /** 一般の船が一方向に回る輪。海上パレードも同じ輪を使う */
  ring: readonly string[];
  berths: Record<string, BerthDef>;
  ships: readonly CivilShipDef[];
  paradeShips: readonly ShipKind[];
  /** 海の上の事件が起きる場所 */
  spots: readonly (readonly [number, number])[];
  /** 再戦で、船が集まる場所 */
  rally: readonly (readonly [number, number])[];
  /** 船から手が届く、岸からの奥行き */
  reach: number;
}

// ───────── 空 ─────────
/** 駐機場。heading は、止まったときに機首が向く方向 */
export interface StandDef { at: readonly [number, number]; heading: number; /** 入れる大きさ */ size: 'S' | 'L' }
export interface CivilPlaneDef { kind: AircraftKind; color: string; /** 止まっている秒数 */ wait: readonly [number, number] }
/** 空の道の点 [x, 高さ, z]。高さ 0 は地面 */
export type AirPoint = readonly [number, number, number];
/**
 * 空港のあるマップだけが持つ。滑走路と誘導路は一方通行の輪になっているので、飛行機どうしが向かい合わない。
 * 道はすべて点の列で書き、なめらかにする処理は共通（systems/air/course.ts）。
 */
export interface AirDef {
  /** 滑走路の範囲 [x0, z0, x1, z1]。だれかがいるあいだは、離着陸しない */
  runway: readonly [number, number, number, number];
  stands: readonly StandDef[];
  /** 誘導路のまんなかの線（z）。ここを東へ進む */
  taxi: number;
  /** 押し出されて誘導路に乗る / 誘導路から入る。駐機場からの差 [dx, z] */
  push: readonly (readonly [number, number])[]; pull: readonly (readonly [number, number])[];
  /** 滑走路の手前で順番を待つ点 */
  hold: AirPoint;
  /** 待つ点 → 滑走路 → 離陸 → 空をまわって、着陸を決める点まで */
  climb: readonly AirPoint[];
  /** 決める点 → 最後の曲がり角（gate）→ 着陸 → 滑走路を出るまで */
  approach: readonly AirPoint[];
  /** 着陸をやめて上がり直すとき、climb の何番目の点から合流するか */
  rejoin: number;
  /** 最後の曲がり角の x。ここまでに滑走路が空いていなければ、上がり直す */
  gate: number;
  /** 順番待ちの、空の輪 */
  wait: readonly AirPoint[];
  /** 遠くの空から戻ってくるときの点 */
  inbound: readonly AirPoint[];
  /** 安全な空へ離れていく先 */
  away: readonly AirPoint[];
  planes: readonly CivilPlaneDef[];
  /** 航空ショー。team は編隊、route はその道、loop は宙返りをする x と半径、ring は旅客機が回る輪 [中心x, 高さ, 中心z, 半径x, 半径z] */
  show: { team: readonly { kind: AircraftKind; color: string }[]; route: readonly AirPoint[]; loop: { x: number; r: number }; ring: readonly [number, number, number, number, number] };
  /** 壊れていると、滑走路 / 誘導路が使えなくなる場所。roadSpots と spots の番号 */
  closes: { runway: { road: readonly number[]; spot: readonly number[] }; taxi: { road: readonly number[]; spot: readonly number[] } };
  /** 倒れていると、飛行機の間隔があく設備 */
  control: readonly string[];
}

// ───────── 山の鉄道とロープウェイ ─────────
/** 線路の点 [x, 高さ, z] */
export type RailPoint = readonly [number, number, number];
/** 駅。tracks[n] は n 番目の列車だけが使う線。stop は、列車の先頭車が止まる場所 */
export interface StationDef { tracks: readonly (readonly RailPoint[])[]; stop: readonly (readonly [number, number])[] }
/**
 * 山の鉄道のあるマップだけが持つ。2つの駅を、2つの区間でつないだ輪。
 * 駅A → sections[0] → 駅B → sections[1] → 駅A。1つの区間には1編成だけが入り、駅には列車ごとの線があるので、向かい合って止まることがない。
 * くわしくは docs/RAILWAY.md。
 */
export interface RailwayDef {
  stations: readonly [StationDef, StationDef];
  sections: readonly [readonly RailPoint[], readonly RailPoint[]];
  trains: readonly { kind: TrainKind }[];
  /** 作業車の車庫。out[n] は、車庫から区間 n の入口までの線（区間0は前から、区間1は後ろから入る） */
  bays: readonly { out: readonly [readonly RailPoint[], readonly RailPoint[]] }[];
  /** 踏切。road は道路の向き */
  crossings: readonly { at: readonly [number, number]; road: 'x' | 'z' }[];
  /** 壊れていると、その区間を走れなくなる場所。roadSpots の番号と props のid */
  closes: readonly [{ road: readonly number[]; props: readonly string[] }, { road: readonly number[]; props: readonly string[] }];
  /** 平和な町を開いたとき、この列車は区間0のここを走っているところから始める。短い鑑賞のうちに、見どころを通るように */
  opening?: { train: number; at: readonly [number, number] };
  /** 再戦の応援で、作業車が行く場所 */
  rally: readonly (readonly [number, number])[];
}
/** ロープウェイ。2台のゴンドラが、つり合いながら行き来する。点は、ロープの高さ */
export interface RopewayDef { low: RailPoint; high: RailPoint; /** 2本のロープの間隔 */ gap: number; /** 片道の秒数と、駅で待つ秒数 */ ride: number; dwell: number; /** 倒れると止まる設備 */ prop: string }

// ───────── 触って遊べるもの ─────────
export interface ToyDef {
  id: string; x: number; y: number; z: number; r: number;
  /** このお祝いの品があるときだけ */
  gift?: string;
  /** 揺れがおさまる速さ */
  fade: number;
  sfx: readonly [SfxName, number, number];
  fx?: { kind: 'star' | 'note' | 'heart'; x: number; y: number; z: number; n: number };
}
export interface RailDef { halfX: number; halfZ: number; radius: number; stationZ: number }

export interface MapDef {
  id: string;
  name: string;
  /** 台の大きさ */
  tray: { halfX: number; halfZ: number; tableY: number };
  /** 縦画面で、必ず見せる範囲（まんなかからの距離） */
  frame: { x: number; z: number; /** 見せる範囲のまんなかを、南へずらす */ cz?: number };
  nodes: Record<string, NodeDef>;
  edges: readonly (readonly [string, string])[];
  /** 台の外へ続く点 [西, 東] */
  entries: readonly [string, string];
  pois: readonly PoiDef[];
  props: readonly PropDef[];
  /** 飾りの木 [x, z, 大きさ, 種類] */
  trees: readonly (readonly [number, number, number, 0 | 1])[];
  roadSpots: readonly (readonly [number, number])[];
  /** 交差点のまわり以外に、人が歩ける道 [x0, z0, x1, z1]。端は、いちばん近い歩道につながる */
  walks?: readonly (readonly [number, number, number, number])[];
  /** 仕事のときだけ通る道。散歩では来ない */
  duty?: readonly (readonly [number, number, number, number])[];
  rail?: RailDef;
  railway?: RailwayDef;
  ropeway?: RopewayDef;
  /** 地面の高さ。書かなければ、どこも0。施設と信号は、高さ0の場所に置く */
  ground?: (x: number, z: number) => number;
  sea?: SeaDef;
  air?: AirDef;
  /** 地面に落とし物や小鳥が現れる場所。海のあるマップでは sea.spots を使う */
  spots?: readonly (readonly [number, number])[];
  people: readonly PersonDef[];
  /** 襲来のあと、ひとりだけ立っている人の番号 */
  hero: number;
  cars: readonly { kind: VehicleKind; color: string; lane: string }[];
  facilities: readonly FacilityDef[];
  /** いたずら者を追いかける施設 */
  police: string;
  /** はじめに体験してもらう事件 [たすける, なおす] */
  first: readonly [IncidentKind, IncidentKind];
  /** 勧めることを選ぶときの、街の中心。ここに近いものから勧める（なければ原点） */
  hub?: readonly [x: number, z: number];
  incidents: Partial<Record<IncidentKind, IncidentDef>>;
  boss: BossDef;
  /** 初回の襲来で起きること。「種類|対象」 */
  wreck: readonly string[];
  /** 終了時の襲来で起きること。施設の一時停止は自動で加わる */
  sessionWreck: readonly string[];
  /** 平和なときだけの「おてつだい」と、その場所。種類は incidents に on: 'job' で書く。順番にまわってくる */
  jobs: readonly { kind: IncidentKind; at: readonly [number, number] }[];
  /** 復興中と平和なときに、あとから起きる小さな事件 */
  trickle: readonly { kind: IncidentKind; weight: number; minLevels?: number }[];
  /** 車が一周する道（パレード）。閉じた輪 */
  paradeRing: readonly string[];
  /** 輪を何周するか。なければ1周 */
  paradeLaps?: number;
  paradeFloats: readonly VehicleKind[];
  /** 初めてボスを追い返したときに、街へ加わるもの */
  gifts: readonly string[];
  /** お祝いの品のうち、道を走る車 */
  giftCars: Record<string, { kind: VehicleKind; color: string; lane: string }>;
  toys: readonly ToyDef[];
  /** ヘリの見回りの輪 [中心x, 中心z, 半径x, 半径z] */
  tour: readonly [number, number, number, number];
  /** 場面ごとの曲と、このマップだけで使う効果音 */
  bgm: Record<Mood, Track>;
  sfx: readonly SfxName[];
  voice: MapVoice;
}
/** このマップだけの声（audio/voices.ts）。ほかの出来事には、共通の声を使う */
export interface MapVoice {
  boss: VoiceId;
  /** ほかのマップやTOPにいるときの、緊急連絡 */
  alert: VoiceId;
  /** 直ったときに、特別な声を出す事件 */
  solved?: Partial<Record<IncidentKind, VoiceId>>;
  /** 滑走路や線路が直って、また動きだしたとき */
  reopen?: VoiceId;
  /** 出動のとき。施設の番号か、船なら ship */
  depart?: Record<string, VoiceId>;
  /** なければ、共通の声 */
  parade?: VoiceId; peace?: VoiceId;
}
export type Mood = 'town' | 'invasion' | 'recovery' | 'battle' | 'parade';

import type { RailKind, ShipKind, VehicleKind } from './vehicles';

/** 再戦で使う、おもちゃの武器。water: 放水 / beam: まっすぐな光線 / ball: 山なりのエネルギー弾 / bolt: 3連の光弾 */
export type Weapon = 'water' | 'beam' | 'ball' | 'bolt';
/** 攻撃の大きさ。0: 自動の攻撃 / 1: ボタンの攻撃 / 2: 必殺技 */
export type Might = 0 | 1 | 2;
/** 1台ぶんの武器。up は、砲をのせる高さ */
export interface Arm { weapon: Weapon; color: string; up: number }

const BLUE = '#3fa9ff', AQUA = '#59d8ff', ORANGE = '#ff9a2e', YELLOW = '#ffd23f', PINK = '#ff6fa8', GREEN = '#5fe08a', GOLD = '#ffc02e';
export const ARMS: Partial<Record<VehicleKind | ShipKind | RailKind, Arm>> = {
  fire: { weapon: 'water', color: AQUA, up: 1.75 }, ladder: { weapon: 'water', color: AQUA, up: 2.1 }, airfire: { weapon: 'water', color: AQUA, up: 2 }, forestfire: { weapon: 'water', color: AQUA, up: 1.85 },
  patrol: { weapon: 'beam', color: BLUE, up: 1.5 }, bike: { weapon: 'beam', color: BLUE, up: 1.3 }, followme: { weapon: 'beam', color: YELLOW, up: 1.5 },
  ambulance: { weapon: 'bolt', color: PINK, up: 1.8 }, rescuetruck: { weapon: 'ball', color: PINK, up: 1.95 }, jeep: { weapon: 'bolt', color: PINK, up: 1.6 },
  dump: { weapon: 'ball', color: ORANGE, up: 1.6 }, excavator: { weapon: 'ball', color: YELLOW, up: 1.9 }, crane: { weapon: 'ball', color: ORANGE, up: 1.9 }, forklift: { weapon: 'ball', color: YELLOW, up: 1.9 },
  planetug: { weapon: 'bolt', color: ORANGE, up: 1.3 }, lifttruck: { weapon: 'ball', color: ORANGE, up: 1.9 }, roller: { weapon: 'ball', color: YELLOW, up: 1.9 }, sweeper: { weapon: 'bolt', color: GREEN, up: 1.8 },
  fireboat: { weapon: 'water', color: AQUA, up: 2 }, fireship: { weapon: 'water', color: AQUA, up: 2.5 }, rescueboat: { weapon: 'ball', color: PINK, up: 1.9 }, rescueship: { weapon: 'ball', color: PINK, up: 2.4 },
  craneship: { weapon: 'ball', color: ORANGE, up: 2.2 }, guardboat: { weapon: 'beam', color: BLUE, up: 2 }, guardship: { weapon: 'beam', color: BLUE, up: 2.5 },
  inspector: { weapon: 'bolt', color: GREEN, up: 1.8 }, repaircar: { weapon: 'ball', color: ORANGE, up: 2 }, railcrane: { weapon: 'ball', color: YELLOW, up: 2.1 },
};
/** 施設の車のほかに、加勢するもの */
export const ALLIES = {
  heli: { weapon: 'bolt', color: YELLOW, up: -0.5 }, train: { weapon: 'beam', color: GOLD, up: 2 }, gondola: { weapon: 'bolt', color: GREEN, up: -0.7 },
  crane: { weapon: 'ball', color: GOLD, up: 5.2 }, plane: { weapon: 'bolt', color: AQUA, up: 0.1 },
} as const satisfies Record<string, Arm>;

/** 時間はすべて秒 */
export const BATTLE = {
  /** 自動の攻撃の間隔 */
  fireEvery: [0.42, 0.72] as const,
  /** ボスの反撃の間隔と、かまえてから放つまで */
  counterEvery: [6, 8] as const, counterWind: 0.6,
  /** ここまで減ったら、必殺技が使える（残り1割） */
  finishAt: 0.9,
  /** ボタンを押さないとき、必殺技が自動で出るまで */
  finishWait: 5,
  /** 必殺技：ためる → 一斉に撃つ → 大爆発 → 煙が晴れる */
  charge: 1.7, salvo: 1.5,
  /** 弾が当たらないまま、これだけ過ぎたら、たまった分をゲージに入れる（進めなくならないように） */
  flush: 3,
  maxShots: 44, maxBlasts: 20,
  /** 先に集まる台数。残りは、いたずらの後かたづけに備える */
  vanguard: 5, vanguardAt: 3,
};

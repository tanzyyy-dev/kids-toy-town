/** パワーアップの定義。価格・表示名・並び順はここだけで変えられる。 */
export const UPGRADES = [
  { id: 'car_bus', price: 50, name: 'バス', place: 'くるま', focus: [-11, 0] },
  { id: 'car_icecream', price: 50, name: 'アイスカー', place: 'くるま', focus: [11, 0] },
  { id: 'park_playground', price: 50, name: 'おしろの ゆうぐ', place: 'こうえん', focus: [-5, 6] },
  { id: 'fire_ladder', price: 100, name: 'はしごしゃ', place: 'しょうぼうしょ', focus: [-7, -4] },
  { id: 'site_excavator', price: 100, name: 'ショベルカー', place: 'こうじげんば', focus: [8, 5.5] },
  { id: 'site_crane', price: 150, name: 'おおきな クレーン', place: 'こうじげんば', focus: [8, 6] },
  { id: 'fire_heli', price: 200, name: 'しょうぼうヘリ', place: 'しょうぼうしょ', focus: [-7, -5] },
  { id: 'park_ferris', price: 300, name: 'かんらんしゃ', place: 'こうえん', focus: [-10, 6] },
] as const satisfies readonly UpgradeDef[];

export interface UpgradeDef {
  id: string;
  price: number;
  name: string;
  place: string;
  /** 解放演出でカメラが寄る場所 [x, z] */
  focus: readonly [number, number];
}

export type UpgradeId = (typeof UPGRADES)[number]['id'];
export const UPGRADE_IDS = UPGRADES.map((u) => u.id) as UpgradeId[];
export const isUpgradeId = (v: unknown): v is UpgradeId => UPGRADE_IDS.includes(v as UpgradeId);
export const getUpgrade = (id: UpgradeId): UpgradeDef => UPGRADES.find((u) => u.id === id)!;

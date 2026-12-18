/** 時間・速度・報酬などの調整値。単位は秒とワールド座標。 */
export const BALANCE = {
  economy: {
    initialCoins: 100,
    dailyCoins: 100,
  },
  events: {
    /** 起動後、最初のイベントまで */
    firstDelay: 22,
    /** 大きなイベント（猫・犬・パレード）の間隔 */
    majorInterval: [38, 70] as const,
    /** 小さなイベント（消防・工事）の間隔 */
    minorInterval: [24, 44] as const,
    weights: { cat: 4, dog: 4, parade: 2 } as Record<MajorEventKind, number>,
    animalDuration: { cat: 58, dog: 46 },
    napDuration: [11, 16] as const,
    /** いたずらの回数の上限と間隔 */
    mischiefMax: 3,
    mischiefCooldown: 7,
    mischiefRange: 6.6,
    toppledMax: 4,
  },
  repair: {
    /** 放置したときに自動で修復が始まるまで */
    autoAfter: 40,
    /** 修復車が渋滞などで着かないときの保険 */
    travelTimeout: 28,
    workDuration: 4.2,
    craneWorkDuration: 5.2,
  },
  fire: { workDuration: 6 },
  construction: { workDuration: 9 },
  traffic: {
    laneOffset: 0.95,
    cruise: [2.7, 3.5] as const,
    serviceSpeed: 5.4,
    paradeSpeed: 2.3,
    accel: 3.2,
    brake: 6,
    gap: 0.75,
    poiChance: 0.42,
    /** これ以上動けない車は、短時間だけ他の車を無視して詰まりを解消する */
    stuckAfter: 14,
  },
  signals: { green: 8, yellow: 1.6, allRed: 1.1 },
};

export type MajorEventKind = 'cat' | 'dog' | 'parade';
export type MinorEventKind = 'fire' | 'construction';
export type EventKind = MajorEventKind | MinorEventKind;

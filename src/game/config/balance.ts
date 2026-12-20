/** 時間・速度・報酬などの調整値。単位は秒とワールド座標。理由は docs/GAME_BALANCE.md */
export const BALANCE = {
  economy: {
    initialCoins: 100, dailyCoins: 100,
    /** いたずらの前に、猫・犬・いたずら者などを追い返したとき。1ぴきにつき1回 */
    shoo: 20,
    /** 勝利パレードを、最後まで見たとき */
    parade: 100,
    /** メタルボスの、被害・再戦・パレードの報酬の倍率 */
    metal: 2,
  },
  intro: {
    /** 平和な街を見せてから、初回のボスが現れるまで */
    bossAfter: 7,
  },
  facilities: {
    /** 人力を1としたときの作業時間。0番が人力、1〜3番が施設のレベル */
    workRate: [1, 0.5, 0.25, 0.1] as readonly number[],
    /** 働く車の速さ */
    vehicleSpeed: [0, 5.2, 6.2, 7.4] as readonly number[],
    heliSpeed: 9,
    /** 建設のアニメーション */
    buildTime: 2.6,
  },
  dispatch: {
    /** 専門の車が出払っているとき、人に頼むまで待つ時間 */
    waitForUnit: 4,
    /** 渋滞などで着かないときの保険。過ぎたら、着いたものとして作業を始める */
    travelTimeout: 24,
    /** 手伝う人が1人増えるごとの、速さの上乗せ */
    helperBonus: 0.6,
  },
  recovery: {
    /** 残りがこの数より少なくなったら、小さな事件を足す */
    keepOpen: 3,
    trickle: [7, 11] as const,
    /** これだけ操作がないと、街の人が自分から1件ずつ直し始める */
    assistAfter: 60,
    assistEvery: 14,
    /** 施設の人が、止まっている自分の施設を直し始めるまで */
    restartAfter: 4,
    /** 最大まで育った施設は、頼まなくてもこの間隔で1件ずつ引き受ける。2回目からの復興が早くなる */
    selfStartEvery: 2,
    /** 指のヒントを、また出すまで */
    hintAfter: 5,
  },
  ready: {
    /** 押さなくても、再戦が始まる */
    autoStart: 30,
  },
  parade: { speed: 2.7, spacing: 4.1, maxTime: 60, /** ボーナスを見せてから、幕が下りるまで */ outro: 1.4 },
  peace: {
    trickle: [24, 40] as const, maxOpen: 2,
    /** 施設が自分から出動するまで。その前に頼むこともできる */
    autoAfter: 3.5,
    patrolEvery: [9, 16] as const,
    /** 休憩明けの再襲来まで、平和な街を眺める時間 */
    returnAfter: 20,
    /** 平和なときだけの「おてつだい」。1件ずつ。報酬は、マップの incidents に書く */
    job: {
      /** 平和になってから、最初の1件まで */
      first: 15,
      /** 終わってから、次の1件まで */
      every: [90, 140] as const,
      /** 頼まれなければ、この秒数で静かに引き上げる */
      offer: 50,
      /** できあがったものを、眺められる時間 */
      stay: 45,
    },
  },
  animals: {
    duration: { cat: 62, dog: 50 }, napDuration: [11, 16] as const,
    mischiefMax: 2, mischiefCooldown: 8, mischiefRange: 6.6,
  },
  /** 事件の前の、小さな寸劇。速さは1秒あたりの距離 */
  pranks: {
    /** 猫と犬が、駆けこんで逃げる */
    dash: 9,
    /** いたずら者：街に入る、しのび足、逃げ足。警官は、かならず少しおそい */
    come: 5.5, sneak: 1.7, flee: 6.6, officer: 5.8,
    /** 警官とパトカーが気づく距離 */
    notice: 15,
    /** 人が転ぶとき、いたずら者におどかされる割合 */
    boo: 0.5,
  },
  people: { walk: 1.5, run: 4 },
  /** 全マップをクリアしたあと、セッションごとに1マップ1回ずつ来る、ボスの再襲来（遊びはじめてからのミリ秒） */
  visits: {
    windows: [[3 * 60_000, 6 * 60_000], [9 * 60_000, 12 * 60_000], [15 * 60_000, 18 * 60_000], [21 * 60_000, 24 * 60_000]] as readonly (readonly [number, number])[],
    /** これを過ぎたら、いまの街には来ず、ほかの街のことも呼びに行かせない */
    lastCall: 26 * 60_000,
    /** 再襲来1回ごとに、メタルボスになる確率 */
    metal: 0.05,
    /** ボスが待っている街へ着いてから、現れるまでの秒数 */
    arrive: 2.2,
    /** 緊急ニュースを出しておく秒数。過ぎたら「あとで」と同じ */
    stay: 25,
  },
  session: { play: 30 * 60_000, warnAt: 15 * 60_000, rest: 60 * 60_000 },
  traffic: {
    laneOffset: 0.95,
    cruise: [2.7, 3.5] as const,
    accel: 3.2,
    brake: 6,
    gap: 0.75,
    poiChance: 0.42,
    /** これ以上動けない車は、短時間だけ他の車を無視して詰まりを解消する */
    stuckAfter: 14,
  },
  railway: {
    /** 駅に止まっている時間 */
    dwell: 4.5,
    /** 線路に人がいるとき、待つ時間。ずっとは待たない */
    patience: 8,
    /** 踏切に車が残っているとき、待つ時間の保険。ふだんは、ここまで待つことはない */
    jam: 30,
  },
  signals: { green: 8, yellow: 1.6, allRed: 1.1 },
};

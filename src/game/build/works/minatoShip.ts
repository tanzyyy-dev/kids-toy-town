import type { BlockDef, BlockShape, BuildStageDef, BuildWorkDef } from '../types';

/**
 * みなとタウンの建築作品（内部名：巨大豪華客船）。
 * 完成前のプレイヤー向けUIには、この名前も完成形も表示しない。
 *
 * ブロック数：第1段階 50個 + 第2段階 100個 + 第3段階 150個 = 合計 300個。
 * 造船ドックの海盆（y=-0.42）の上に、下から順番に積み上がる。
 */
const P = {
  white: '#fffdf7',
  cream: '#fff2d6',
  deck: '#e6c292',
  wood: '#d19b66',
  navy: '#2c5488',
  blue: '#4a98e6',
  sky: '#6bc6f5',
  pool: '#55d2f2',
  coral: '#ff7a66',
  red: '#ee574f',
  orange: '#ff9a47',
  yellow: '#ffd24a',
  mint: '#6ed3a4',
  pink: '#ff9ec4',
  lavender: '#b395ed',
  slate: '#5e6b82',
} as const;

class BlockBuilder {
  readonly list: BlockDef[] = [];
  private seq = 0;

  add(stage: number, shape: BlockShape, color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0) {
    const n = ++this.seq;
    this.list.push({
      id: `ms${stage + 1}-${String(n).padStart(3, '0')}`,
      shape,
      color,
      pos: [round3(x), round3(y), round3(z)],
      rotY: round3(rotY),
      scale: [round3(sx), round3(sy), round3(sz)],
      order: n,
      stage,
    });
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** 船は +x へ向く。水面は y=-0.2。段階が進むと、前の船を包むように船体と甲板が大きくなる */
function buildShipBlocks(): [BlockDef[], BlockDef[], BlockDef[]] {
  const b0 = new BlockBuilder();
  const b1 = new BlockBuilder();
  const b2 = new BlockBuilder();
  const sides = [-1, 1] as const;

  // ═══════════════════════════════════════════
  // 第1段階：50ブロック（ちいさな きゃくせん）
  // ═══════════════════════════════════════════
  const X0 = [-2.8, -1.4, 0, 1.4, 2.8];
  // 赤い船底 (12個)
  for (const x of X0) for (const s of sides) b0.add(0, 'slab', P.red, x, -0.24, s * 0.66, 1.4, 0.34, 1.3);
  b0.add(0, 'prow', P.red, 4.2, -0.24, 0, 1.4, 0.34, 2.6);
  b0.add(0, 'prow', P.red, -4.0, -0.24, 0, 1.0, 0.34, 2.6, Math.PI);
  // 紺色の船体 (12個)
  for (const x of X0) for (const s of sides) b0.add(0, 'brick', P.navy, x, 0.1, s * 0.68, 1.4, 0.66, 1.32);
  b0.add(0, 'prow', P.navy, 4.35, 0.1, 0, 1.7, 0.66, 2.68);
  b0.add(0, 'prow', P.navy, -4.0, 0.1, 0, 1.0, 0.66, 2.68, Math.PI);
  // 白いふちと甲板 (7個)
  for (const x of X0) b0.add(0, 'slab', P.deck, x, 0.76, 0, 1.4, 0.2, 2.78);
  b0.add(0, 'prow', P.white, 4.5, 0.76, 0, 2.0, 0.28, 2.8);
  b0.add(0, 'prow', P.white, -4.05, 0.76, 0, 1.1, 0.28, 2.8, Math.PI);
  // 客室 (4個) と手すり (8個)
  for (const x of [-2.25, -0.75, 0.75, 2.25]) b0.add(0, 'cabin', P.white, x, 0.94, 0, 1.5, 0.78, 1.7);
  for (const x of [-2.7, -0.9, 0.9, 2.7]) for (const s of sides) b0.add(0, 'rail', P.white, x, 0.94, s * 1.28, 1.8, 0.34, 0.5);
  // 屋根・操舵室・煙突・マスト (7個)
  for (const x of [-1.5, 1.5]) b0.add(0, 'slab', P.white, x, 1.72, 0, 3.1, 0.16, 1.95);
  b0.add(0, 'cabin', P.sky, 1.75, 1.88, 0, 1.2, 0.66, 1.5);
  b0.add(0, 'slab', P.blue, 1.75, 2.54, 0, 1.4, 0.16, 1.7);
  b0.add(0, 'turret', P.white, -0.7, 1.86, 0, 1.0, 0.16, 1.0);
  b0.add(0, 'funnel', P.white, -0.7, 2.02, 0, 0.84, 1.2, 0.84);
  b0.add(0, 'cone', P.yellow, 1.75, 2.7, 0, 0.3, 0.5, 0.3);

  // ═══════════════════════════════════════════
  // 第2段階：100ブロック追加（おおきな きゃくせん）
  // ═══════════════════════════════════════════
  const X1 = [-4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8];
  // ひとまわり大きい船底 (18個)
  for (const x of X1) for (const s of sides) b1.add(1, 'slab', P.red, x, -0.24, s * 1.66, 1.6, 0.34, 0.9);
  b1.add(1, 'slab', P.red, -5.0, -0.24, 0, 1.2, 0.34, 2.5);
  b1.add(1, 'slab', P.red, 5.1, -0.24, 0, 1.0, 0.34, 2.5);
  b1.add(1, 'prow', P.red, 6.5, -0.24, 0, 1.8, 0.34, 4.2);
  b1.add(1, 'prow', P.red, -6.2, -0.24, 0, 1.2, 0.34, 4.2, Math.PI);
  // 紺色の船体 (16個)
  for (const x of X1) for (const s of sides) b1.add(1, 'brick', P.navy, x, 0.1, s * 1.68, 1.6, 0.66, 0.94);
  b1.add(1, 'prow', P.navy, 6.7, 0.1, 0, 2.2, 0.66, 4.3);
  b1.add(1, 'prow', P.navy, -6.2, 0.1, 0, 1.2, 0.66, 4.3, Math.PI);
  // 窓のならぶ白い船腹 (16個)
  for (const x of X1) for (const s of sides) b1.add(1, 'cabin', P.white, x, 0.76, s * 1.68, 1.6, 0.6, 0.98);
  b1.add(1, 'prow', P.white, 6.9, 0.76, 0, 2.6, 0.74, 4.4);
  b1.add(1, 'prow', P.white, -6.25, 0.76, 0, 1.3, 0.6, 4.4, Math.PI);
  // 木の甲板 (9個)
  for (const x of X1) b1.add(1, 'slab', P.deck, x, 1.34, 0, 1.6, 0.16, 4.4);
  b1.add(1, 'prow', P.deck, 6.75, 1.48, 0, 2.2, 0.06, 3.9);
  b1.add(1, 'prow', P.deck, -6.2, 1.34, 0, 1.2, 0.16, 4.3, Math.PI);
  // ぐるりと手すり (18個)
  for (const x of X1) for (const s of sides) b1.add(1, 'rail', P.white, x, 1.5, s * 2.1, 1.6, 0.4, 0.5);
  for (const s of sides) b1.add(1, 'rail', P.white, 6.42, 1.5, s * 1.78, 1.7, 0.4, 0.5, s * 0.36);
  for (const s of sides) b1.add(1, 'rail', P.white, -6.2, 1.5, s * 1.5, 1.35, 0.4, 0.5, -s * 0.85);
  // 2階の客室 (10個) と屋根 (5個)
  const X2 = [-4.0, -2.3, -0.6, 1.1, 2.8];
  for (const x of X2) for (const s of sides) b1.add(1, 'cabin', P.white, x, 1.5, s * 1.08, 1.7, 0.76, 0.98);
  for (const x of X2) b1.add(1, 'slab', P.white, x, 2.26, 0, 1.72, 0.16, 3.4);
  // 2本目の煙突 (2個) と救命ボート (6個)
  b1.add(1, 'turret', P.white, 0.45, 2.4, 0, 1.0, 0.16, 1.0);
  b1.add(1, 'funnel', P.white, 0.45, 2.56, 0, 0.84, 1.1, 0.84);
  for (const x of [-3.2, -0.6, 2.0]) for (const s of sides) b1.add(1, 'lifeboat', P.white, x, 1.92, s * 1.86, 1.3, 0.44, 0.56);

  // ═══════════════════════════════════════════
  // 第3段階：150ブロック追加（ごうか きゃくせん）
  // ═══════════════════════════════════════════
  // 船腹の金色のライン (14個)
  for (const x of X1) for (const s of sides) b2.add(2, 'brick', P.yellow, x, 0.7, s * 2.16, 1.6, 0.1, 0.08);
  // 3階の客室 (14個)。うしろ側はプールのデッキになる
  const X3 = [-4.6, -3.05, -1.5, 0.05, 1.6, 3.15];
  for (const x of X3) for (const s of sides) b2.add(2, 'cabin', P.cream, x, 2.42, s * 1.05, 1.55, 0.74, 1.1);
  b2.add(2, 'cabin', P.sky, 4.15, 2.42, 0, 0.6, 0.74, 2.6);
  b2.add(2, 'cabin', P.sky, -5.5, 2.42, 0, 0.5, 0.74, 2.2);
  // プールデッキ (6個) と、その手すり (14個)
  for (const x of X3) b2.add(2, 'slab', x < -1.5 ? P.deck : P.white, x, 3.16, 0, 1.56, 0.16, 3.6);
  for (const x of X3) for (const s of sides) b2.add(2, 'rail', P.white, x, 3.32, s * 1.7, 1.55, 0.36, 0.5);
  for (const s of sides) b2.add(2, 'rail', P.white, -5.32, 3.32, s * 0.85, 1.7, 0.36, 0.5, Math.PI / 2);
  // プール (2個の水と4個のふち)
  for (const s of sides) b2.add(2, 'brick', P.pool, -3.6, 3.32, s * 0.45, 2.3, 0.12, 0.88);
  for (const s of sides) b2.add(2, 'brick', P.white, -3.6, 3.32, s * 0.98, 2.7, 0.2, 0.2);
  for (const s of sides) b2.add(2, 'brick', P.white, -3.6 + s * 1.25, 3.32, 0, 0.2, 0.2, 1.8);
  // 4階の客室 (8個) と、前を見わたす操舵室 (2個)
  const X4 = [-1.05, 0.2, 1.45, 2.7];
  for (const x of X4) for (const s of sides) b2.add(2, 'cabin', P.white, x, 3.32, s * 0.72, 1.25, 0.7, 1.4);
  b2.add(2, 'cabin', P.sky, 3.6, 3.32, 0, 0.6, 0.7, 3.9);
  b2.add(2, 'slab', P.blue, 3.6, 4.02, 0, 0.9, 0.16, 4.1);
  // いちばん上の甲板 (4個) と手すり (10個)
  for (const x of X4) b2.add(2, 'slab', P.white, x, 4.02, 0, 1.26, 0.16, 3.1);
  for (const x of X4) for (const s of sides) b2.add(2, 'rail', P.white, x, 4.18, s * 1.46, 1.25, 0.34, 0.5);
  for (const s of sides) b2.add(2, 'rail', P.white, -1.62, 4.18, s * 0.72, 1.45, 0.34, 0.5, Math.PI / 2);
  // 2本の大煙突 (台 4個・煙突 2個・金の輪 2個)
  for (const x of [-0.65, 1.25]) {
    b2.add(2, 'brick', P.white, x, 4.18, 0, 1.5, 0.26, 1.5);
    b2.add(2, 'turret', P.sky, x, 4.44, 0, 1.36, 0.16, 1.2);
    b2.add(2, 'funnel', P.white, x, 4.6, 0, 1.2, 1.9, 1.05);
    b2.add(2, 'turret', P.yellow, x, 4.6, 0, 1.28, 0.14, 1.13);
  }
  // マストとレーダー (4個)
  b2.add(2, 'turret', P.white, 2.75, 4.18, 0, 0.5, 0.5, 0.5);
  b2.add(2, 'brick', P.white, 2.75, 4.68, 0, 0.14, 1.1, 0.14);
  b2.add(2, 'brick', P.red, 2.75, 5.3, 0, 0.12, 0.12, 1.1);
  b2.add(2, 'cone', P.yellow, 2.75, 5.78, 0, 0.3, 0.4, 0.3);
  // プールサイドのいす (8個)・すべり台 (4個)・ジャグジー (2個)
  for (const x of [-4.5, -3.9, -3.3, -2.7]) for (const s of sides) b2.add(2, 'brick', s < 0 ? P.coral : P.yellow, x, 3.32, s * 1.34, 0.34, 0.14, 0.4);
  b2.add(2, 'brick', P.mint, -2.0, 3.32, -0.5, 0.5, 0.85, 0.5);
  b2.add(2, 'brick', P.pink, -2.35, 3.52, -0.5, 0.36, 0.5, 0.4);
  b2.add(2, 'brick', P.pink, -2.66, 3.42, -0.5, 0.36, 0.36, 0.4);
  b2.add(2, 'cone', P.yellow, -2.0, 4.17, -0.5, 0.6, 0.5, 0.6);
  b2.add(2, 'turret', P.white, -5.0, 3.32, 0, 0.74, 0.2, 0.74);
  b2.add(2, 'turret', P.pool, -5.0, 3.38, 0, 0.56, 0.18, 0.56);
  // 船首のヘリポート (2個)・いかり (2個)・船名のほし (2個)
  b2.add(2, 'turret', P.mint, 6.2, 1.54, 0, 1.7, 0.1, 1.7);
  b2.add(2, 'turret', P.white, 6.2, 1.58, 0, 1.0, 0.1, 1.0);
  for (const s of sides) b2.add(2, 'turret', P.slate, 6.4, 0.3, s * 1.85, 0.34, 0.4, 0.34);
  for (const s of sides) b2.add(2, 'brick', P.yellow, 5.4, 0.95, s * 2.18, 0.36, 0.3, 0.1);
  // 船体の丸窓のあかり (14個)
  for (const x of X1) for (const s of sides) b2.add(2, 'cabin', P.yellow, x, 0.3, s * 2.12, 0.5, 0.26, 0.1);
  // 増えた救命ボート (4個)
  for (const x of [-4.5, 3.3]) for (const s of sides) b2.add(2, 'lifeboat', P.white, x, 1.92, s * 1.86, 1.3, 0.44, 0.56);
  // 遊歩道の植木 (8個) と、船尾のテラス (6個)
  for (const x of [-4.8, -2.1, 0.7, 4.6]) for (const s of sides) b2.add(2, 'cone', P.mint, x, 1.5, s * 1.8, 0.3, 0.42, 0.3);
  for (const s of sides) {
    b2.add(2, 'turret', P.white, -5.75, 1.5, s * 1.1, 0.5, 0.28, 0.5);
    b2.add(2, 'cone', s < 0 ? P.coral : P.blue, -5.75, 2.0, s * 1.1, 0.8, 0.36, 0.8);
    b2.add(2, 'brick', P.wood, -5.75, 1.78, s * 1.1, 0.08, 0.26, 0.08);
  }
  // 甲板のあかり (8個)
  for (const x of [-4.2, -1.4, 1.4, 4.2]) for (const s of sides) b2.add(2, 'turret', P.yellow, x, 2.42, s * 1.64, 0.16, 0.2, 0.16);

  return [b0.list, b1.list, b2.list];
}

const [s0Blocks, s1Blocks, s2Blocks] = buildShipBlocks();

const stages: readonly BuildStageDef[] = [
  {
    index: 0,
    blocks: s0Blocks,
    revealName: 'ちいさな きゃくせん',
    gimmicks: [
      { id: 'ship-horn', stage: 0, at: [-0.7, 2.8, 0], r: 2.2, sfx: 'shiphorn' },
      { id: 'ship-flags', stage: 0, at: [1.8, 3.6, 0], r: 1.8, sfx: 'waves' },
    ],
    celebration: {
      cameraZoom: 1.15,
      confetti: 26,
      fireworks: false,
      voices: ['common/build-stage1', 'common/build-grow'],
    },
  },
  {
    index: 1,
    blocks: s1Blocks,
    revealName: 'おおきな きゃくせん',
    gimmicks: [
      { id: 'ship-steam', stage: 1, at: [0.5, 4.4, 0], r: 2.0, sfx: 'shiphorn' },
      { id: 'ship-lights', stage: 1, at: [0, 1.7, 2.1], r: 2.0, sfx: 'blocksnap' },
    ],
    celebration: {
      cameraZoom: 1.05,
      confetti: 48,
      fireworks: false,
      voices: ['common/build-stage2', 'common/build-grow'],
    },
  },
  {
    index: 2,
    blocks: s2Blocks,
    revealName: 'ごうか きゃくせん',
    gimmicks: [
      { id: 'ship-pool', stage: 2, at: [-3.6, 3.6, 0], r: 1.9, sfx: 'splash' },
      { id: 'ship-parade', stage: 2, at: [0, 0.6, 6.4], r: 2.8, sfx: 'cheer' },
    ],
    celebration: {
      cameraZoom: 0.95,
      confetti: 72,
      fireworks: true,
      voices: ['common/build-stage3', 'common/build-together'],
    },
  },
];

export const minatoShip: BuildWorkDef = {
  id: 'minato-ship',
  mapId: 'minato',
  lotPrice: 2500,
  blockPrice: 20,
  freeBlocks: 5,
  stages,
  site: {
    tray: { halfX: 16.5, halfZ: 14.5, tableY: -1.15 },
    theme: 'ship',
    offset: [41.2, 0],
    origin: [0, -0.5],
    unloadAt: [-7.0, -8.8],
    truckEnter: [-15.5, -8.8],
    truckExit: [-15.5, -8.8],
    craneAt: [5.5, -9.2],
    workers: [
      [-3.5, -7.8],
      [2.2, -7.6],
      [0.2, -10.8],
    ],
    entrance: [-16.5, -8.8],
  },
  bgm: 'town',
  sfx: ['blocksnap', 'blockbuy', 'firework', 'winch', 'shiphorn', 'splash', 'waves'],
};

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
const pick = (arr: readonly string[], i: number) => arr[Math.abs(i) % arr.length]!;

function buildShipBlocks(): [BlockDef[], BlockDef[], BlockDef[]] {
  const b0 = new BlockBuilder();
  const b1 = new BlockBuilder();
  const b2 = new BlockBuilder();

  // ═══════════════════════════════════════════
  // 第1段階：50ブロック（ちいさな きゃくせん）
  // ═══════════════════════════════════════════
  // Layer 1: 船底キール (12個) y=-0.24, h=0.45
  for (let gx = 0; gx < 6; gx++) {
    const x = -3.5 + gx * 1.4;
    for (const gz of [-0.65, 0.65]) {
      b0.add(0, 'slab', gx === 0 || gx === 5 ? P.red : P.navy, x, -0.24, gz, 1.38, 0.45, 1.28);
    }
  }

  // Layer 2: 船体ハル (14個) y=0.21, h=0.86
  for (let gx = 0; gx < 5; gx++) {
    const x = -2.8 + gx * 1.4;
    b0.add(0, 'brick', pick([P.white, P.sky], gx), x, 0.21, -0.95, 1.36, 0.86, 0.72);
    b0.add(0, 'brick', pick([P.white, P.sky], gx), x, 0.21, 0.95, 1.36, 0.86, 0.72);
  }
  // 船首（+x）と船尾（-x）
  b0.add(0, 'turret', P.red, 4.15, 0.21, 0, 1.25, 0.86, 1.65, Math.PI / 2);
  b0.add(0, 'slab', P.white, 3.65, 0.21, 0, 0.9, 0.86, 1.85);
  b0.add(0, 'turret', P.navy, -4.05, 0.21, 0, 1.15, 0.86, 1.6, -Math.PI / 2);
  b0.add(0, 'slab', P.white, -3.55, 0.21, 0, 0.85, 0.86, 1.8);

  // Layer 3: メインデッキ床 (9個) y=1.07, h=0.34
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      b0.add(0, 'slab', gz === 0 ? P.deck : P.white, gx * 1.9, 1.07, gz * 0.82, 1.85, 0.34, 0.8);
    }
  }

  // Layer 4: 小さな客室 (9個) y=1.41, h=0.92
  b0.add(0, 'brick', P.white, -2.1, 1.41, -0.62, 1.45, 0.92, 0.92);
  b0.add(0, 'brick', P.cream, -0.5, 1.41, -0.62, 1.45, 0.92, 0.92);
  b0.add(0, 'brick', P.white, 1.1, 1.41, -0.62, 1.45, 0.92, 0.92);
  b0.add(0, 'arch', P.sky, -1.3, 1.41, 0.45, 1.32, 0.92, 0.88);
  b0.add(0, 'arch', P.coral, 0.3, 1.41, 0.45, 1.32, 0.92, 0.88);
  b0.add(0, 'brick', P.yellow, 1.85, 1.41, 0.45, 1.05, 0.92, 0.88);
  b0.add(0, 'slab', P.white, -1.5, 2.33, -0.1, 1.9, 0.28, 1.85);
  b0.add(0, 'slab', P.white, 0.5, 2.33, -0.1, 1.9, 0.28, 1.85);
  b0.add(0, 'slab', P.sky, 2.1, 2.33, -0.1, 1.2, 0.28, 1.75);

  // Layer 5: 船橋と煙突 (6個) y=2.61..4.2
  b0.add(0, 'brick', P.white, 1.15, 2.61, -0.1, 1.45, 0.78, 1.4);
  b0.add(0, 'slab', P.blue, 1.15, 3.39, -0.1, 1.6, 0.22, 1.55);
  b0.add(0, 'turret', P.yellow, -0.9, 2.61, -0.15, 0.95, 0.72, 0.95);
  b0.add(0, 'turret', P.red, -0.9, 3.33, -0.15, 0.92, 0.56, 0.92);
  b0.add(0, 'cone', P.navy, -0.9, 3.89, -0.15, 0.82, 0.48, 0.82);
  b0.add(0, 'battlement', P.white, 1.15, 3.61, -0.1, 1.1, 0.42, 1.1);

  // ═══════════════════════════════════════════
  // 第2段階：100ブロック追加（おおきな きゃくせん）
  // ═══════════════════════════════════════════
  // 外側・前後の船底拡張 (14個) y=-0.24
  for (let gx = -2; gx <= 2; gx++) {
    b1.add(1, 'slab', P.navy, gx * 1.9, -0.24, -1.78, 1.84, 0.45, 0.95);
    b1.add(1, 'slab', P.navy, gx * 1.9, -0.24, 1.78, 1.84, 0.45, 0.95);
  }
  b1.add(1, 'slab', P.red, 5.2, -0.24, -0.7, 1.35, 0.45, 1.18);
  b1.add(1, 'slab', P.red, 5.2, -0.24, 0.7, 1.35, 0.45, 1.18);
  b1.add(1, 'slab', P.red, -5.2, -0.24, -0.7, 1.35, 0.45, 1.18);
  b1.add(1, 'slab', P.red, -5.2, -0.24, 0.7, 1.35, 0.45, 1.18);

  // 拡張ハル壁 (24個) y=0.21, h=0.86
  for (let gx = 0; gx < 6; gx++) {
    const x = -4.25 + gx * 1.7;
    b1.add(1, 'brick', pick([P.white, P.cream], gx), x, 0.21, -1.9, 1.62, 0.86, 0.56);
    b1.add(1, 'brick', pick([P.white, P.cream], gx + 1), x, 0.21, 1.9, 1.62, 0.86, 0.56);
  }
  // 先端と後端の外壁
  b1.add(1, 'turret', P.red, 5.65, 0.21, 0, 1.6, 0.86, 2.2, Math.PI / 2);
  b1.add(1, 'brick', P.white, 4.95, 0.21, -1.1, 1.15, 0.86, 0.8);
  b1.add(1, 'brick', P.white, 4.95, 0.21, 1.1, 1.15, 0.86, 0.8);
  b1.add(1, 'turret', P.navy, -5.6, 0.21, 0, 1.5, 0.86, 2.1, -Math.PI / 2);
  b1.add(1, 'brick', P.white, -4.95, 0.21, -1.1, 1.15, 0.86, 0.8);
  b1.add(1, 'brick', P.white, -4.95, 0.21, 1.1, 1.15, 0.86, 0.8);
  // 船腹の青いラインアクセント
  for (const gx of [-3.4, 0, 3.4]) {
    b1.add(1, 'slab', P.blue, gx, 0.21, -2.28, 2.2, 0.26, 0.2);
    b1.add(1, 'slab', P.blue, gx, 0.21, 2.28, 2.2, 0.26, 0.2);
  }

  // 広いプロムナードデッキ (22個) y=1.07, h=0.34
  for (let gx = 0; gx < 7; gx++) {
    const x = -4.65 + gx * 1.55;
    b1.add(1, 'slab', gx % 2 === 0 ? P.deck : P.white, x, 1.07, -1.65, 1.5, 0.34, 0.92);
    b1.add(1, 'slab', gx % 2 === 1 ? P.deck : P.white, x, 1.07, 1.65, 1.5, 0.34, 0.92);
  }
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'slab', P.deck, 4.35 + (i % 2) * 0.95, 1.07, i < 2 ? -0.58 : 0.58, 0.94, 0.34, 1.05);
    b1.add(1, 'slab', P.deck, -4.35 - (i % 2) * 0.95, 1.07, i < 2 ? -0.58 : 0.58, 0.94, 0.34, 1.05);
  }

  // 救命艇＆増設キャビン (20個) y=1.41, h=0.88
  const boatCols = [P.orange, P.yellow];
  for (let i = 0; i < 3; i++) {
    const x = -2.8 + i * 2.1;
    b1.add(1, 'turret', pick(boatCols, i), x, 1.41, 1.72, 1.15, 0.52, 0.62, Math.PI / 2);
    b1.add(1, 'turret', pick(boatCols, i + 1), x, 1.41, -1.72, 1.15, 0.52, 0.62, Math.PI / 2);
  }
  const suiteCols = [P.mint, P.pink, P.sky, P.cream];
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'brick', pick(suiteCols, i), -3.55 + i * 0.72, 1.41, 1.1, 0.7, 0.88, 0.58);
  }
  for (let i = 0; i < 5; i++) {
    b1.add(1, 'arch', pick([P.white, P.cream], i), -3.4 + i * 1.45, 1.41, -1.18, 1.25, 0.88, 0.58);
  }
  // 船首と船尾の手すり
  b1.add(1, 'battlement', P.white, 4.4, 1.41, -0.7, 1.1, 0.52, 0.55);
  b1.add(1, 'battlement', P.white, 4.4, 1.41, 0.7, 1.1, 0.52, 0.55);
  b1.add(1, 'battlement', P.white, -4.4, 1.41, -0.7, 1.1, 0.52, 0.55);
  b1.add(1, 'battlement', P.white, -4.4, 1.41, 0.7, 1.1, 0.52, 0.55);
  b1.add(1, 'slab', P.yellow, 5.2, 1.41, 0, 0.75, 0.55, 0.9);

  // 上層デッキ拡張と2本目の大煙突 (20個) y=2.33..5.2
  for (let i = 0; i < 4; i++) {
    const x = -3.4 + i * 1.75;
    b1.add(1, 'slab', P.white, x, 2.33, -1.25, 1.7, 0.28, 0.95);
    b1.add(1, 'slab', P.white, x, 2.33, 1.25, 1.7, 0.28, 0.95);
  }
  // 上階展望キャビン
  for (let i = 0; i < 3; i++) {
    b1.add(1, 'brick', pick([P.white, P.sky], i), -2.4 + i * 1.7, 2.61, -1.05, 1.35, 0.8, 0.72);
    b1.add(1, 'brick', pick([P.white, P.coral], i), -2.4 + i * 1.7, 2.61, 1.05, 1.35, 0.8, 0.72);
  }
  // 2本目の大きな煙突（左右に堂々と）
  b1.add(1, 'turret', P.yellow, 1.4, 3.6, -0.25, 1.1, 0.88, 1.1);
  b1.add(1, 'turret', P.red, 1.4, 4.48, -0.25, 1.06, 0.65, 1.06);
  b1.add(1, 'cone', P.navy, 1.4, 5.13, -0.25, 0.95, 0.45, 0.95);
  b1.add(1, 'turret', P.yellow, -1.4, 4.15, -0.25, 1.12, 0.6, 1.12);
  b1.add(1, 'turret', P.red, -1.4, 4.75, -0.25, 1.06, 0.45, 1.06);
  b1.add(1, 'slab', P.navy, 2.95, 2.61, 0, 1.05, 0.65, 1.85);

  // ═══════════════════════════════════════════
  // 第3段階：150ブロック追加（ごうか きゃくせん）
  // ═══════════════════════════════════════════
  // 豪華サイドテラス＆デッキ延長 (24個) y=1.07..2.33
  for (let i = 0; i < 6; i++) {
    const x = -4.2 + i * 1.68;
    b2.add(2, 'slab', i % 2 === 0 ? P.cream : P.sky, x, 1.07, -2.35, 1.58, 0.32, 0.56);
    b2.add(2, 'slab', i % 2 === 1 ? P.cream : P.sky, x, 1.07, 2.35, 1.58, 0.32, 0.56);
  }
  for (let i = 0; i < 6; i++) {
    const x = -4.2 + i * 1.68;
    b2.add(2, 'battlement', P.white, x, 1.39, -2.46, 1.4, 0.48, 0.3);
    b2.add(2, 'battlement', P.white, x, 1.39, 2.46, 1.4, 0.48, 0.3);
  }

  // 多層ラグジュアリー客室（2階・3階）(42個) y=2.61..4.2
  const luxCols = [P.white, P.cream, P.pink, P.sky, P.mint, P.yellow];
  for (let i = 0; i < 7; i++) {
    const x = -4.35 + i * 1.45;
    b2.add(2, 'brick', pick(luxCols, i), x, 2.61, -1.78, 1.35, 0.8, 0.65);
    b2.add(2, 'brick', pick(luxCols, i + 2), x, 2.61, 1.78, 1.35, 0.8, 0.65);
  }
  for (let i = 0; i < 7; i++) {
    const x = -4.35 + i * 1.45;
    b2.add(2, 'slab', P.white, x, 3.41, -1.55, 1.42, 0.25, 1.05);
    b2.add(2, 'slab', P.white, x, 3.41, 1.55, 1.42, 0.25, 1.05);
  }
  for (let i = 0; i < 7; i++) {
    const x = -4.05 + i * 1.35;
    b2.add(2, 'arch', pick([P.white, P.cream, P.lavender], i), x, 3.66, -1.3, 1.24, 0.78, 0.6);
    b2.add(2, 'arch', pick([P.white, P.cream, P.coral], i + 1), x, 3.66, 1.3, 1.24, 0.78, 0.6);
  }

  // 屋上プールデッキとサンデッキ (26個) y=3.41..3.85
  for (let i = -2; i <= 2; i++) {
    for (let j = 0; j < 2; j++) {
      b2.add(2, 'slab', Math.abs(i) <= 1 ? P.pool : P.deck, i * 1.25, 3.41, 0.42 + j * 0.78, 1.22, 0.22, 0.76);
    }
  }
  for (let i = -3; i <= 3; i++) {
    b2.add(2, 'slab', P.cream, i * 1.2, 3.41, -0.58, 1.18, 0.22, 0.92);
  }
  // プールサイドの装飾チェア
  for (let i = 0; i < 5; i++) {
    b2.add(2, 'brick', pick([P.coral, P.yellow, P.mint], i), -2.8 + i * 1.4, 3.63, -0.68, 0.55, 0.26, 0.42);
  }
  // プールまわりの丸い飾り枠
  b2.add(2, 'slab', P.white, -1.9, 3.63, 0.85, 0.25, 0.26, 1.55);
  b2.add(2, 'slab', P.white, 1.9, 3.63, 0.85, 0.25, 0.26, 1.55);
  b2.add(2, 'slab', P.white, 0, 3.63, 1.62, 3.6, 0.26, 0.25);
  b2.add(2, 'slab', P.white, 0, 3.63, 0.1, 3.6, 0.26, 0.25);

  // 大きな展望ブリッジ＆ウィング (30個) y=4.44..5.6
  for (let i = -2; i <= 2; i++) {
    b2.add(2, 'slab', P.white, i * 1.45, 4.44, -0.35, 1.42, 0.26, 2.35);
  }
  for (let i = -2; i <= 2; i++) {
    b2.add(2, 'brick', i === 0 ? P.sky : P.white, i * 1.35, 4.7, -0.25, 1.26, 0.8, 1.55);
  }
  // 左右へ広がる大きな操舵室ウィング
  for (const sz of [-1.9, 1.9]) {
    b2.add(2, 'slab', P.navy, 2.85, 4.44, sz, 1.35, 0.3, 1.15);
    b2.add(2, 'arch', P.blue, 2.85, 4.74, sz, 1.15, 0.72, 0.95);
    b2.add(2, 'slab', P.white, 2.85, 5.46, sz, 1.28, 0.24, 1.05);
  }
  // 展望ルーフトップ屋根
  for (let i = -2; i <= 2; i++) {
    b2.add(2, 'slab', i % 2 === 0 ? P.coral : P.white, i * 1.35, 5.5, -0.25, 1.32, 0.26, 1.68);
  }
  for (let i = -2; i <= 2; i++) {
    b2.add(2, 'battlement', P.yellow, i * 1.32, 5.76, 0.45, 1.12, 0.42, 0.36);
  }
  for (let i = 0; i < 4; i++) {
    b2.add(2, 'turret', pick([P.pink, P.sky], i), -3.2 + i * 2.15, 5.76, -0.85, 0.65, 0.56, 0.65);
  }

  // 豪華トップタワー・大煙突飾り・王冠スピア (28個) y=5.76..7.7
  // 左・中央・右の展望タワー
  for (const [tx, col] of [[-2.4, P.coral], [0, P.red], [2.4, P.blue]] as const) {
    b2.add(2, 'turret', P.white, tx, 5.76, -0.25, 1.1, 0.86, 1.1);
    b2.add(2, 'turret', P.yellow, tx, 6.62, -0.25, 1.0, 0.48, 1.0);
    b2.add(2, 'cone', col, tx, 7.1, -0.25, 0.96, 0.62, 0.96);
  }
  // 船首＆船尾の豪華飾りアーチ
  b2.add(2, 'arch', P.yellow, 4.95, 1.41, 0, 1.25, 1.05, 1.65, Math.PI / 2);
  b2.add(2, 'cone', P.coral, 4.95, 2.46, 0, 0.88, 0.72, 0.88);
  b2.add(2, 'arch', P.sky, -4.95, 1.41, 0, 1.25, 1.05, 1.65, Math.PI / 2);
  b2.add(2, 'cone', P.mint, -4.95, 2.46, 0, 0.88, 0.72, 0.88);
  // カラフルなデッキランタン＆装飾ブロック
  const decoCols = [P.red, P.yellow, P.sky, P.pink, P.mint, P.orange, P.lavender];
  for (let i = 0; i < 7; i++) {
    b2.add(2, 'brick', pick(decoCols, i), -3.9 + i * 1.3, 4.44, 1.05, 0.52, 0.36, 0.42);
    b2.add(2, 'brick', pick(decoCols, i + 3), -3.9 + i * 1.3, 4.44, -1.65, 0.52, 0.36, 0.42);
  }
  b2.add(2, 'cone', P.yellow, 0, 7.72, -0.25, 0.42, 0.38, 0.42);

  return [b0.list, b1.list, b2.list];
}

const [s0Blocks, s1Blocks, s2Blocks] = buildShipBlocks();

const stages: readonly BuildStageDef[] = [
  {
    index: 0,
    blocks: s0Blocks,
    revealName: 'ちいさな きゃくせん',
    gimmicks: [
      { id: 'ship-horn', stage: 0, at: [0, 3.2, -0.2], r: 2.2, sfx: 'shiphorn' },
      { id: 'ship-flags', stage: 0, at: [0, 4.6, -0.2], r: 1.8, sfx: 'waves' },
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
      { id: 'ship-steam', stage: 1, at: [1.4, 5.0, -0.25], r: 2.2, sfx: 'shiphorn' },
      { id: 'ship-lights', stage: 1, at: [0, 3.3, 1.9], r: 2.0, sfx: 'blocksnap' },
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
      { id: 'ship-pool', stage: 2, at: [0, 3.8, 0.9], r: 2.1, sfx: 'splash' },
      { id: 'ship-parade', stage: 2, at: [0, 1.6, 3.8], r: 2.8, sfx: 'cheer' },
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

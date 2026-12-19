import type { BlockDef, BlockShape, BuildStageDef, BuildWorkDef } from '../types';

/**
 * やまタウンの建築作品（内部名：巨大恐竜パーク）。
 * 完成前のプレイヤー向けUIには、この名前も完成形も表示しない。
 *
 * ブロック数：第1段階 50個 + 第2段階 100個 + 第3段階 150個 = 合計 300個。
 * 恐竜たちはみんな丸みのあるやさしい友達（敵やボスではない）。
 */
const P = {
  wood: '#c98d5b',
  bark: '#9c6841',
  cream: '#fff2d6',
  sand: '#ebd7b0',
  rock: '#b5a496',
  stone: '#938c8a',
  terracotta: '#d99672',
  green: '#57ba6d',
  leaf: '#76d16b',
  mint: '#6ed3a4',
  lime: '#a9e06c',
  water: '#5cc8f0',
  yellow: '#ffd24a',
  orange: '#ff9a47',
  coral: '#ff7a66',
  pink: '#ff9ec4',
  sky: '#6bc6f5',
  white: '#fffdf7',
} as const;

class BlockBuilder {
  readonly list: BlockDef[] = [];
  private seq = 0;

  add(stage: number, shape: BlockShape, color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0) {
    const n = ++this.seq;
    this.list.push({
      id: `yd${stage + 1}-${String(n).padStart(3, '0')}`,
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

function buildDinoBlocks(): [BlockDef[], BlockDef[], BlockDef[]] {
  const b0 = new BlockBuilder();
  const b1 = new BlockBuilder();
  const b2 = new BlockBuilder();

  // ═══════════════════════════════════════════
  // 第1段階：50ブロック（ちいさな きょうりゅうこうえん）
  // ═══════════════════════════════════════════
  // Layer 1: 公園入口アーチと小道 (12個) z=4.1 付近
  b0.add(0, 'slab', P.sand, 0, 0, 4.9, 2.2, 0.16, 1.3);
  b0.add(0, 'slab', P.sand, 0, 0, 3.3, 2.2, 0.16, 1.3);
  b0.add(0, 'slab', P.sand, -0.4, 0, 1.9, 1.6, 0.16, 1.3);
  b0.add(0, 'brick', P.bark, -1.25, 0, 4.1, 0.65, 1.85, 0.65);
  b0.add(0, 'brick', P.bark, 1.25, 0, 4.1, 0.65, 1.85, 0.65);
  b0.add(0, 'slab', P.wood, -1.25, 1.85, 4.1, 0.85, 0.35, 0.85);
  b0.add(0, 'slab', P.wood, 1.25, 1.85, 4.1, 0.85, 0.35, 0.85);
  b0.add(0, 'arch', P.wood, 0, 1.55, 4.1, 2.6, 1.15, 0.68);
  b0.add(0, 'cone', P.orange, -1.25, 2.2, 4.1, 0.72, 0.58, 0.72);
  b0.add(0, 'cone', P.orange, 1.25, 2.2, 4.1, 0.72, 0.58, 0.72);
  b0.add(0, 'brick', P.yellow, 0, 2.7, 4.1, 1.1, 0.42, 0.52);
  b0.add(0, 'slab', P.coral, 0, 3.12, 4.1, 1.28, 0.18, 0.62);

  // Layer 2: まわりの木の柵 (12個)
  for (let i = 0; i < 3; i++) {
    b0.add(0, 'brick', P.wood, -2.5 - i * 1.1, 0, 4.1, 0.28, 0.78, 0.28);
    b0.add(0, 'brick', P.wood, 2.5 + i * 1.1, 0, 4.1, 0.28, 0.78, 0.28);
    b0.add(0, 'brick', P.wood, -4.7, 0, 2.8 - i * 1.25, 0.28, 0.78, 0.28);
    b0.add(0, 'brick', P.wood, 4.7, 0, 2.8 - i * 1.25, 0.28, 0.78, 0.28);
  }

  // Layer 3: 小さな岩場 (10個)
  for (const [rx, rz, sx, sy, sz, col] of [
    [-3.4, -2.2, 1.35, 0.9, 1.15, P.rock],
    [-2.5, -2.8, 1.1, 1.15, 0.95, P.terracotta],
    [-3.9, -1.2, 0.95, 0.65, 0.95, P.stone],
    [-3.0, -1.9, 0.85, 0.55, 0.75, P.rock],
    [3.1, -2.6, 1.25, 0.8, 1.1, P.rock],
    [3.9, -1.9, 0.95, 0.62, 0.85, P.terracotta],
    [3.4, -2.8, 0.78, 0.68, 0.78, P.stone],
    [-1.4, -3.4, 1.15, 0.58, 0.88, P.rock],
    [1.6, -3.5, 1.1, 0.52, 0.82, P.terracotta],
    [0.2, -3.7, 1.25, 0.62, 0.85, P.stone],
  ] as const) {
    b0.add(0, 'brick', col, rx, 0, rz, sx, sy, sz);
  }

  // Layer 4: かわいいブロックの木 (10個)
  for (const [tx, tz, col] of [
    [-3.8, 0.4, P.green],
    [-3.6, 2.0, P.leaf],
    [3.6, 0.8, P.mint],
    [3.8, 2.4, P.green],
    [0.9, -3.1, P.lime],
  ] as const) {
    b0.add(0, 'turret', P.bark, tx, 0, tz, 0.46, 1.25, 0.46);
    b0.add(0, 'cone', col, tx, 1.25, tz, 1.28, 1.45, 1.28);
  }

  // Layer 5: 赤ちゃん恐竜のたまごの巣 (6個)
  b0.add(0, 'slab', P.sand, -1.2, 0, 1.4, 1.35, 0.2, 1.25);
  b0.add(0, 'turret', P.cream, -1.55, 0.2, 1.35, 0.42, 0.52, 0.42);
  b0.add(0, 'turret', P.yellow, -1.05, 0.2, 1.55, 0.38, 0.46, 0.38);
  b0.add(0, 'turret', P.pink, -0.75, 0.2, 1.15, 0.4, 0.48, 0.4);
  b0.add(0, 'cone', P.white, -1.55, 0.72, 1.35, 0.38, 0.24, 0.38);
  b0.add(0, 'cone', P.yellow, -1.05, 0.66, 1.55, 0.34, 0.22, 0.34);

  // ═══════════════════════════════════════════
  // 第2段階：100ブロック追加（おおきな きょうりゅうパーク）
  // ═══════════════════════════════════════════
  // 見学用の木道・デッキ (26個)
  for (let i = 0; i < 8; i++) {
    b1.add(1, 'slab', i % 2 === 0 ? P.wood : P.sand, -3.5 + i * 1.0, 0, 3.05, 0.96, 0.24, 0.95);
  }
  for (let i = 0; i < 5; i++) {
    b1.add(1, 'slab', i % 2 === 0 ? P.wood : P.sand, 4.35, 0, 2.2 - i * 1.05, 0.95, 0.24, 0.98);
    b1.add(1, 'slab', i % 2 === 0 ? P.wood : P.sand, -4.35, 0, 1.6 - i * 1.05, 0.95, 0.24, 0.98);
  }
  for (let i = 0; i < 8; i++) {
    b1.add(1, 'brick', P.bark, -3.5 + i * 1.0, 0.24, 3.55, 0.18, 0.56, 0.18);
  }

  // 青い池の石枠とハスの葉 (14個) center=[-2.6, 2.6]
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b1.add(1, 'brick', i % 2 === 0 ? P.rock : P.sand, -2.6 + Math.cos(a) * 1.75, 0, 2.6 + Math.sin(a) * 1.4, 0.65, 0.26, 0.52);
  }
  for (const [lx, lz] of [[-2.9, 2.4], [-2.1, 2.8], [-2.5, 2.1], [-3.1, 2.9]] as const) {
    b1.add(1, 'slab', P.leaf, lx, 0.14, lz, 0.45, 0.1, 0.45);
  }

  // 東側の展望テラス（ガゼボ）(24個) x=4.6, z=-1.6
  const gx = 4.6, gz = -1.6;
  for (let ix = 0; ix < 2; ix++) {
    for (let iz = 0; iz < 2; iz++) {
      b1.add(1, 'slab', P.stone, gx - 0.75 + ix * 1.5, 0, gz - 0.75 + iz * 1.5, 1.45, 0.45, 1.45);
      b1.add(1, 'brick', P.wood, gx - 0.75 + ix * 1.5, 0.45, gz - 0.75 + iz * 1.5, 1.35, 0.85, 1.35);
    }
  }
  for (const [px, pz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]] as const) {
    b1.add(1, 'turret', P.bark, gx + px, 1.3, gz + pz, 0.36, 1.85, 0.36);
  }
  for (let ix = 0; ix < 2; ix++) {
    for (let iz = 0; iz < 2; iz++) {
      b1.add(1, 'slab', P.wood, gx - 0.75 + ix * 1.5, 3.15, gz - 0.75 + iz * 1.5, 1.52, 0.25, 1.52);
    }
  }
  b1.add(1, 'cone', P.orange, gx - 0.55, 3.4, gz - 0.55, 1.5, 1.05, 1.5);
  b1.add(1, 'cone', P.yellow, gx + 0.55, 3.4, gz - 0.55, 1.4, 0.95, 1.4);
  b1.add(1, 'cone', P.coral, gx - 0.55, 3.4, gz + 0.55, 1.4, 0.95, 1.4);
  b1.add(1, 'cone', P.mint, gx + 0.55, 3.4, gz + 0.55, 1.5, 1.05, 1.5);
  b1.add(1, 'battlement', P.wood, gx, 1.3, gz + 1.25, 1.8, 0.45, 0.3);
  b1.add(1, 'battlement', P.wood, gx, 1.3, gz - 1.25, 1.8, 0.45, 0.3);
  b1.add(1, 'battlement', P.wood, gx + 1.25, 1.3, gz, 0.3, 0.45, 1.8);
  b1.add(1, 'battlement', P.wood, gx - 1.25, 1.3, gz, 0.3, 0.45, 1.8);

  // ゆたかな森（2段重ねの大きな木）(22個)
  const forest: readonly (readonly [number, number, string])[] = [
    [-5.6, -0.5, P.green],
    [-5.8, 1.8, P.leaf],
    [-5.4, 3.6, P.mint],
    [5.8, 1.8, P.lime],
    [5.6, -4.1, P.green],
    [2.4, -4.6, P.mint],
    [-1.4, -4.8, P.leaf],
    [0.5, -4.9, P.green],
  ];
  for (const [fx, fz, col] of forest) {
    b1.add(1, 'turret', P.bark, fx, 0, fz, 0.52, 1.45, 0.52);
    b1.add(1, 'cone', col, fx, 1.45, fz, 1.45, 1.25, 1.45);
  }
  for (let i = 0; i < 6; i++) {
    b1.add(1, 'cone', pick([P.leaf, P.lime, P.mint], i), forest[i]![0], 2.35, forest[i]![1], 1.1, 1.1, 1.1);
  }

  // カラフルな足あと・案内柱 (14個)
  const trailCols = [P.yellow, P.orange, P.mint, P.pink, P.sky];
  for (let i = 0; i < 6; i++) {
    b1.add(1, 'slab', pick(trailCols, i), -1.2 + i * 0.65, 0.14, 1.0 - (i % 2) * 0.35, 0.48, 0.12, 0.42);
  }
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'brick', P.yellow, -2.1 + i * 1.4, 0, -4.3, 0.45, 0.65, 0.45);
    b1.add(1, 'cone', pick([P.pink, P.sky, P.orange, P.mint], i), -2.1 + i * 1.4, 0.65, -4.3, 0.48, 0.52, 0.48);
  }

  // ═══════════════════════════════════════════
  // 第3段階：150ブロック追加（きょうりゅう テーマパーク）
  // ═══════════════════════════════════════════
  // 立派な大型入口ゲートタワー (26個) z=4.1
  for (const side of [-1, 1]) {
    const gx2 = side * 2.15;
    b2.add(2, 'slab', P.stone, gx2, 0, 4.1, 1.45, 0.4, 1.45);
    b2.add(2, 'brick', P.wood, gx2, 0.4, 4.1, 1.15, 1.25, 1.15);
    b2.add(2, 'brick', P.bark, gx2, 1.65, 4.1, 1.05, 1.1, 1.05);
    b2.add(2, 'slab', P.yellow, gx2, 2.75, 4.1, 1.32, 0.28, 1.32);
    b2.add(2, 'battlement', P.orange, gx2, 3.03, 4.1, 1.22, 0.42, 1.22);
    b2.add(2, 'cone', side < 0 ? P.coral : P.mint, gx2, 3.45, 4.1, 1.18, 1.1, 1.18);
  }
  // 上部アーチ横ばり
  for (let i = -2; i <= 2; i++) {
    b2.add(2, 'brick', i % 2 === 0 ? P.yellow : P.orange, i * 0.78, 3.3, 4.1, 0.76, 0.48, 0.72);
    b2.add(2, 'slab', P.cream, i * 0.78, 3.78, 4.1, 0.82, 0.22, 0.82);
  }
  b2.add(2, 'cone', P.pink, -1.2, 4.0, 4.1, 0.45, 0.52, 0.45);
  b2.add(2, 'cone', P.sky, 0, 4.0, 4.1, 0.55, 0.65, 0.55);
  b2.add(2, 'cone', P.yellow, 1.2, 4.0, 4.1, 0.45, 0.52, 0.45);
  b2.add(2, 'brick', P.white, 0, 4.65, 4.1, 0.36, 0.36, 0.36);

  // 高い展望タワー (28個) x=4.6, z=-3.9
  const tx = 4.6, tz = -3.9;
  for (let ix = 0; ix < 2; ix++) {
    for (let iz = 0; iz < 2; iz++) {
      b2.add(2, 'slab', P.stone, tx - 0.6 + ix * 1.2, 0, tz - 0.6 + iz * 1.2, 1.16, 0.4, 1.16);
    }
  }
  for (let lv = 0; lv < 4; lv++) {
    const y = 0.4 + lv * 1.12;
    const col = lv % 2 === 0 ? P.wood : P.cream;
    b2.add(2, 'brick', col, tx - 0.52, y, tz - 0.52, 0.65, 1.12, 0.65);
    b2.add(2, 'brick', col, tx + 0.52, y, tz - 0.52, 0.65, 1.12, 0.65);
    b2.add(2, 'brick', col, tx - 0.52, y, tz + 0.52, 0.65, 1.12, 0.65);
    b2.add(2, 'brick', col, tx + 0.52, y, tz + 0.52, 0.65, 1.12, 0.65);
  }
  b2.add(2, 'slab', P.yellow, tx, 4.88, tz, 2.0, 0.32, 2.0);
  b2.add(2, 'battlement', P.wood, tx, 5.2, tz + 0.85, 1.85, 0.48, 0.32);
  b2.add(2, 'battlement', P.wood, tx, 5.2, tz - 0.85, 1.85, 0.48, 0.32);
  b2.add(2, 'turret', P.cream, tx, 5.2, tz, 1.18, 0.88, 1.18);
  b2.add(2, 'cone', P.coral, tx, 6.08, tz, 1.38, 1.25, 1.38);
  b2.add(2, 'cone', P.yellow, tx, 7.33, tz, 0.46, 0.5, 0.46);
  b2.add(2, 'brick', P.orange, tx - 0.85, 4.5, tz, 0.45, 0.38, 0.45);
  b2.add(2, 'brick', P.orange, tx + 0.85, 4.5, tz, 0.45, 0.38, 0.45);

  // 滝の岩がけ（北西コーナー）(28個) x=-5.2, z=-4.8
  for (let i = 0; i < 6; i++) {
    const a = -0.6 + i * 0.42;
    b2.add(2, 'brick', pick([P.rock, P.stone, P.terracotta], i), -5.0 + Math.cos(a) * 1.65, 0, -4.6 + Math.sin(a) * 1.45, 1.1, 1.25, 1.05);
  }
  for (let i = 0; i < 6; i++) {
    const a = -0.5 + i * 0.4;
    b2.add(2, 'brick', pick([P.stone, P.rock], i), -5.2 + Math.cos(a) * 1.3, 1.25, -4.8 + Math.sin(a) * 1.2, 0.96, 1.25, 0.92);
  }
  for (let i = 0; i < 5; i++) {
    b2.add(2, 'brick', pick([P.terracotta, P.rock], i), -5.8 + i * 0.48, 2.5, -5.0 - (i % 2) * 0.4, 0.86, 1.1, 0.86);
  }
  // 滝の上の緑＆しぶき水色スラブ
  for (let i = 0; i < 5; i++) {
    b2.add(2, 'slab', i % 2 === 0 ? P.green : P.leaf, -5.8 + i * 0.48, 3.6, -5.1, 0.88, 0.28, 0.86);
  }
  for (let i = 0; i < 6; i++) {
    b2.add(2, 'slab', P.water, -5.0 + (i % 2) * 0.6, 0.08 + Math.floor(i / 2) * 0.14, -3.5 + Math.floor(i / 2) * 0.65, 0.92, 0.18, 0.72);
  }

  // 化石展示パビリオン (30個) x=3.2, z=2.3
  const fx = 3.2, fz = 2.3;
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = 0; iz < 2; iz++) {
      b2.add(2, 'slab', P.sand, fx + ix * 0.98, 0, fz - 0.55 + iz * 1.1, 0.96, 0.34, 1.06);
    }
  }
  for (let ix = -1; ix <= 1; ix++) {
    b2.add(2, 'arch', P.cream, fx + ix * 0.95, 0.34, fz + 0.58, 0.92, 1.15, 0.56);
    b2.add(2, 'brick', ix === 0 ? P.yellow : P.cream, fx + ix * 0.95, 0.34, fz - 0.58, 0.92, 1.15, 0.56);
  }
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = 0; iz < 2; iz++) {
      b2.add(2, 'slab', P.terracotta, fx + ix * 0.98, 1.49, fz - 0.55 + iz * 1.1, 1.02, 0.28, 1.12);
    }
  }
  for (let ix = -1; ix <= 1; ix++) {
    b2.add(2, 'cone', pick([P.orange, P.yellow, P.coral], ix + 1), fx + ix * 0.92, 1.77, fz, 0.96, 0.85, 1.35);
  }
  // 展示台＆かわいい骨モチーフ
  b2.add(2, 'slab', P.stone, fx, 0.34, fz, 1.15, 0.38, 0.65);
  b2.add(2, 'brick', P.white, fx - 0.35, 0.72, fz, 0.28, 0.42, 0.28);
  b2.add(2, 'brick', P.white, fx + 0.35, 0.72, fz, 0.28, 0.42, 0.28);
  b2.add(2, 'slab', P.white, fx, 1.14, fz, 0.98, 0.22, 0.32);
  b2.add(2, 'brick', P.yellow, fx - 1.55, 0, fz + 0.65, 0.36, 0.65, 0.36);
  b2.add(2, 'brick', P.yellow, fx + 1.55, 0, fz + 0.65, 0.36, 0.65, 0.36);
  b2.add(2, 'cone', P.white, fx - 1.55, 0.65, fz + 0.65, 0.34, 0.34, 0.34);
  b2.add(2, 'cone', P.white, fx + 1.55, 0.65, fz + 0.65, 0.34, 0.34, 0.34);
  b2.add(2, 'battlement', P.cream, fx, 1.77, fz + 0.95, 2.2, 0.32, 0.25);

  // 周回トラムの丸い縁石とカラフル花だん (38個)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const tx2 = Math.cos(a) * 6.4;
    const tz2 = 0.5 + Math.sin(a) * 5.2;
    b2.add(2, 'slab', i % 2 === 0 ? P.sand : P.cream, tx2, 0, tz2, 0.85, 0.14, 0.72, -a);
  }
  const fCols = [P.pink, P.yellow, P.orange, P.sky, P.coral, P.mint];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const fx2 = Math.cos(a) * 7.35;
    const fz2 = 0.5 + Math.sin(a) * 6.0;
    b2.add(2, 'turret', pick(fCols, i), fx2, 0, fz2, 0.44, 0.48, 0.44);
  }

  return [b0.list, b1.list, b2.list];
}

const [s0Blocks, s1Blocks, s2Blocks] = buildDinoBlocks();

const stages: readonly BuildStageDef[] = [
  {
    index: 0,
    blocks: s0Blocks,
    revealName: 'ちいさな きょうりゅうこうえん',
    gimmicks: [
      { id: 'dino-baby', stage: 0, at: [-1.4, 1.4, 0.2], r: 2.0, sfx: 'roar' },
      { id: 'park-gate', stage: 0, at: [0, 1.6, 4.1], r: 2.0, sfx: 'blocksnap' },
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
    revealName: 'おおきな きょうりゅうパーク',
    gimmicks: [
      { id: 'dino-big', stage: 1, at: [2.2, 2.0, -0.4], r: 2.3, sfx: 'stomp' },
      { id: 'dino-pond', stage: 1, at: [-2.6, 0.8, 2.6], r: 2.0, sfx: 'splash' },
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
    revealName: 'きょうりゅう テーマパーク',
    gimmicks: [
      { id: 'dino-longneck', stage: 2, at: [-0.3, 3.6, -1.8], r: 2.6, sfx: 'roar' },
      { id: 'waterfall', stage: 2, at: [-5.0, 2.2, -4.5], r: 2.2, sfx: 'splash' },
      { id: 'tour-tram', stage: 2, at: [1.5, 0.8, 9.7], r: 2.6, sfx: 'bell' },
    ],
    celebration: {
      cameraZoom: 0.92,
      confetti: 72,
      fireworks: true,
      voices: ['common/build-stage3', 'common/build-together'],
    },
  },
];

export const yamaDino: BuildWorkDef = {
  id: 'yama-dino',
  mapId: 'yama',
  lotPrice: 2500,
  blockPrice: 20,
  freeBlocks: 5,
  stages,
  site: {
    tray: { halfX: 16.5, halfZ: 14.5, tableY: -1.15 },
    theme: 'dino',
    // やまタウンの東側線路（x=21.4）の外側にぴったり接続
    offset: [41.2, 0],
    origin: [0, 0],
    unloadAt: [-8.6, 7.6],
    truckEnter: [-15.5, 7.6],
    truckExit: [-15.5, 7.6],
    craneAt: [-8.6, -2.5],
    workers: [
      [-6.5, 5.2],
      [6.2, 6.2],
      [-7.2, -7.2],
    ],
    entrance: [-16.5, 0],
  },
  bgm: 'town',
  sfx: ['blocksnap', 'blockbuy', 'firework', 'winch', 'roar', 'stomp', 'splash', 'bell'],
};

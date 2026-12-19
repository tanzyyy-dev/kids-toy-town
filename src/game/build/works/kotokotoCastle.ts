import type { BlockDef, BlockShape, BuildStageDef, BuildWorkDef } from '../types';

/**
 * ことことタウンの最初の建築作品（内部名：カラフルなブロックのお城）。
 * 完成前のプレイヤー向けUIには、この名前も完成形も表示しない。
 *
 * ブロック数：第1段階 50個 + 第2段階 100個 + 第3段階 150個 = 合計 300個。
 * どのブロックも土台から順番に積まれ、空中に浮く順序にならない。
 */
const P = {
  cream: '#fff2d6',
  white: '#fffdf7',
  sand: '#f5dfb2',
  peach: '#ffb59c',
  coral: '#ff7a66',
  red: '#f25c54',
  orange: '#ff9a47',
  yellow: '#ffd24a',
  mint: '#6ed3a4',
  green: '#4fbf7a',
  sky: '#6bc6f5',
  blue: '#4a98e6',
  lavender: '#b395ed',
  purple: '#8e74de',
  pink: '#ff8fb8',
  rose: '#f26d96',
  water: '#62c8f0',
} as const;

class BlockBuilder {
  readonly list: BlockDef[] = [];
  private seq = 0;

  add(stage: number, shape: BlockShape, color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0) {
    const n = ++this.seq;
    this.list.push({
      id: `s${stage + 1}-${String(n).padStart(3, '0')}`,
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
const pick = (arr: readonly string[], i: number) => arr[i % arr.length]!;

function buildCastleBlocks(): [BlockDef[], BlockDef[], BlockDef[]] {
  const b0 = new BlockBuilder();
  const b1 = new BlockBuilder();
  const b2 = new BlockBuilder();

  // ═══════════════════════════════════════════
  // 第1段階：50ブロック（ちいさな おしろ）
  // ═══════════════════════════════════════════
  // Layer 1: 土台スラブ (12個) y=0, h=0.4
  const baseCols = [P.cream, P.sand];
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      b0.add(0, 'slab', pick(baseCols, gx + gz + 4), gx * 1.4, 0, gz * 1.4, 1.38, 0.4, 1.38);
    }
  }
  // 正面ステップ・サイド土台 (3個 -> 12)
  b0.add(0, 'slab', P.sand, -0.7, 0, 2.55, 1.25, 0.28, 0.9);
  b0.add(0, 'slab', P.sand, 0.7, 0, 2.55, 1.25, 0.28, 0.9);
  b0.add(0, 'slab', P.mint, 0, 0, -2.4, 2.4, 0.32, 0.95);

  // Layer 2: 城壁 1段目 (12個) y=0.4, h=0.85
  const wall1 = [P.cream, P.peach, P.sky, P.yellow];
  // 背面壁 (3)
  b0.add(0, 'brick', P.cream, -1.2, 0.4, -1.6, 1.15, 0.85, 0.75);
  b0.add(0, 'brick', P.peach, 0, 0.4, -1.6, 1.25, 0.85, 0.75);
  b0.add(0, 'brick', P.cream, 1.2, 0.4, -1.6, 1.15, 0.85, 0.75);
  // 左右壁 (4)
  b0.add(0, 'brick', P.cream, -1.6, 0.4, -0.5, 0.75, 0.85, 1.2);
  b0.add(0, 'brick', P.sky, -1.6, 0.4, 0.65, 0.75, 0.85, 1.15);
  b0.add(0, 'brick', P.cream, 1.6, 0.4, -0.5, 0.75, 0.85, 1.2);
  b0.add(0, 'brick', P.sky, 1.6, 0.4, 0.65, 0.75, 0.85, 1.15);
  // 正面左右の門柱 (2)
  b0.add(0, 'brick', P.white, -1.35, 0.4, 1.6, 1.0, 0.95, 0.82);
  b0.add(0, 'brick', P.white, 1.35, 0.4, 1.6, 1.0, 0.95, 0.82);
  // 中央の小塔土台 (3)
  b0.add(0, 'brick', P.pink, -0.7, 0.4, -0.35, 1.05, 0.85, 1.05);
  b0.add(0, 'brick', P.yellow, 0.7, 0.4, -0.35, 1.05, 0.85, 1.05);
  b0.add(0, 'brick', P.cream, 0, 0.4, -0.95, 1.1, 0.85, 0.9);

  // Layer 3: 門のアーチ + 城壁 2段目 (10個) y=1.25
  b0.add(0, 'arch', P.coral, 0, 0.4, 1.6, 1.7, 1.45, 0.82);
  b0.add(0, 'battlement', P.cream, -1.35, 1.35, 1.6, 0.95, 0.42, 0.78);
  b0.add(0, 'battlement', P.cream, 1.35, 1.35, 1.6, 0.95, 0.42, 0.78);
  b0.add(0, 'battlement', pick(wall1, 1), -1.6, 1.25, 0.1, 0.72, 0.42, 1.1);
  b0.add(0, 'battlement', pick(wall1, 2), 1.6, 1.25, 0.1, 0.72, 0.42, 1.1);
  b0.add(0, 'battlement', P.cream, 0, 1.25, -1.6, 1.2, 0.42, 0.72);
  // 四隅の小さな塔 (4)
  b0.add(0, 'turret', P.sky, -1.65, 1.25, -1.55, 0.95, 1.05, 0.95);
  b0.add(0, 'turret', P.pink, 1.65, 1.25, -1.55, 0.95, 1.05, 0.95);
  b0.add(0, 'brick', P.lavender, -0.55, 1.25, -0.35, 1.05, 0.95, 1.05);
  b0.add(0, 'brick', P.yellow, 0.55, 1.25, -0.35, 1.05, 0.95, 1.05);

  // Layer 4: 中央のミニ塔 (8個) y=2.2
  b0.add(0, 'brick', P.cream, 0, 2.2, -0.35, 1.35, 0.95, 1.25);
  b0.add(0, 'battlement', P.yellow, 0, 3.15, -0.35, 1.45, 0.35, 1.35);
  b0.add(0, 'turret', P.coral, 0, 3.5, -0.35, 1.05, 0.95, 1.05);
  // 前門の上の飾り (2)
  b0.add(0, 'brick', P.yellow, -0.45, 1.85, 1.6, 0.72, 0.48, 0.68);
  b0.add(0, 'brick', P.yellow, 0.45, 1.85, 1.6, 0.72, 0.48, 0.68);
  // 小さな両サイド塔上段 (2)
  b0.add(0, 'turret', P.white, -1.65, 2.3, -1.55, 0.85, 0.5, 0.85);
  b0.add(0, 'turret', P.white, 1.65, 2.3, -1.55, 0.85, 0.5, 0.85);
  // 中央屋根下リング (1)
  b0.add(0, 'slab', P.white, 0, 4.45, -0.35, 1.2, 0.2, 1.2);

  // Layer 5: カラフルな屋根 (8個)
  b0.add(0, 'cone', P.red, 0, 4.65, -0.35, 1.25, 1.3, 1.25);
  b0.add(0, 'cone', P.blue, -1.65, 2.8, -1.55, 1.12, 1.1, 1.12);
  b0.add(0, 'cone', P.rose, 1.65, 2.8, -1.55, 1.12, 1.1, 1.12);
  b0.add(0, 'cone', P.orange, -1.35, 1.77, 1.6, 0.88, 0.88, 0.88);
  b0.add(0, 'cone', P.green, 1.35, 1.77, 1.6, 0.88, 0.88, 0.88);
  b0.add(0, 'cone', P.purple, 0, 2.33, 1.6, 0.72, 0.78, 0.72);
  b0.add(0, 'brick', P.mint, -1.35, 1.25, -0.5, 0.55, 0.45, 0.55);
  b0.add(0, 'brick', P.pink, 1.35, 1.25, -0.5, 0.55, 0.45, 0.55);

  // ═══════════════════════════════════════════
  // 第2段階：+100ブロック（おおきな おしろ）
  // 第1段階の50ブロックはすべてそのまま残る
  // ═══════════════════════════════════════════
  const s1Palette = [P.cream, P.white, P.sky, P.peach, P.yellow, P.mint, P.pink, P.lavender];

  // 外周の土台拡張 (28個) y=0, h=0.38
  // 西側・東側の翼の床 (10)
  for (let i = 0; i < 5; i++) {
    const z = -2.8 + i * 1.4;
    b1.add(1, 'slab', pick(baseCols, i), -3.2, 0, z, 1.5, 0.38, 1.38);
    b1.add(1, 'slab', pick(baseCols, i + 1), 3.2, 0, z, 1.5, 0.38, 1.38);
  }
  // 北側の庭園床 (6)
  for (let i = 0; i < 6; i++) {
    const x = -3.75 + i * 1.5;
    b1.add(1, 'slab', i % 2 === 0 ? P.mint : P.green, x, 0, -4.15, 1.46, 0.34, 1.25);
  }
  // 四隅の大きな塔の土台 (4)
  for (const [cx, cz] of [[-4.3, -4.1], [4.3, -4.1], [-4.3, 3.6], [4.3, 3.6]] as const) {
    b1.add(1, 'slab', P.sand, cx, 0, cz, 1.85, 0.42, 1.85);
  }
  // 前庭の床とお堀の橋受け (8)
  for (let i = 0; i < 3; i++) {
    b1.add(1, 'slab', P.cream, -2.55 + i * 1.05, 0, 3.55, 1.0, 0.34, 1.2);
    b1.add(1, 'slab', P.cream, 0.55 + i * 1.05, 0, 3.55, 1.0, 0.34, 1.2);
  }
  b1.add(1, 'slab', P.water, -1.65, 0, 4.95, 2.2, 0.16, 1.15);
  b1.add(1, 'slab', P.water, 1.65, 0, 4.95, 2.2, 0.16, 1.15);

  // 外側の城壁 1段目 (24個) y=0.38, h=0.9
  // 西壁 (4)
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'brick', pick(s1Palette, i), -4.15, 0.38, -2.6 + i * 1.65, 0.82, 0.9, 1.55);
  }
  // 東壁 (4)
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'brick', pick(s1Palette, i + 2), 4.15, 0.38, -2.6 + i * 1.65, 0.82, 0.9, 1.55);
  }
  // 北壁 (6)
  for (let i = 0; i < 6; i++) {
    b1.add(1, 'brick', pick(s1Palette, i + 1), -3.2 + i * 1.28, 0.38, -4.2, 1.22, 0.9, 0.8);
  }
  // 正面外門の左右壁 (4)
  b1.add(1, 'brick', P.cream, -3.05, 0.38, 3.65, 1.25, 0.9, 0.82);
  b1.add(1, 'brick', P.peach, -1.75, 0.38, 3.65, 1.2, 0.9, 0.82);
  b1.add(1, 'brick', P.peach, 1.75, 0.38, 3.65, 1.2, 0.9, 0.82);
  b1.add(1, 'brick', P.cream, 3.05, 0.38, 3.65, 1.25, 0.9, 0.82);
  // 中庭のアーチ廊下 (6)
  b1.add(1, 'arch', P.cream, -2.95, 0.38, 0.0, 1.25, 1.2, 0.72, Math.PI / 2);
  b1.add(1, 'arch', P.cream, 2.95, 0.38, 0.0, 1.25, 1.2, 0.72, Math.PI / 2);
  b1.add(1, 'brick', P.mint, -3.0, 0.34, -2.65, 0.8, 0.55, 0.8);
  b1.add(1, 'brick', P.pink, 3.0, 0.34, -2.65, 0.8, 0.55, 0.8);
  b1.add(1, 'brick', P.yellow, -2.75, 0.34, 2.4, 0.7, 0.5, 0.7);
  b1.add(1, 'brick', P.sky, 2.75, 0.34, 2.4, 0.7, 0.5, 0.7);

  // 城壁の凹凸 (16個) y=1.28
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'battlement', P.white, -4.15, 1.28, -2.6 + i * 1.65, 0.86, 0.44, 1.15);
    b1.add(1, 'battlement', P.white, 4.15, 1.28, -2.6 + i * 1.65, 0.86, 0.44, 1.15);
  }
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'battlement', P.cream, -2.55 + i * 1.7, 1.28, -4.2, 1.15, 0.44, 0.82);
  }
  b1.add(1, 'battlement', P.white, -2.4, 1.28, 3.65, 1.1, 0.44, 0.82);
  b1.add(1, 'battlement', P.white, 2.4, 1.28, 3.65, 1.1, 0.44, 0.82);
  b1.add(1, 'arch', P.orange, 0, 0.38, 3.65, 2.25, 1.6, 0.85);
  b1.add(1, 'battlement', P.yellow, 0, 1.98, 3.65, 1.8, 0.4, 0.88);

  // 四隅の大きな塔 (20個 = 4塔 × 5段)
  const cornerSpecs = [
    { x: -4.3, z: -4.1, base: P.blue, mid: P.white, roof: P.blue },
    { x: 4.3, z: -4.1, base: P.purple, mid: P.white, roof: P.purple },
    { x: -4.3, z: 3.6, base: P.coral, mid: P.cream, roof: P.red },
    { x: 4.3, z: 3.6, base: P.mint, mid: P.cream, roof: P.green },
  ];
  for (const t of cornerSpecs) {
    b1.add(1, 'turret', t.base, t.x, 0.42, t.z, 1.55, 1.05, 1.55);
    b1.add(1, 'turret', t.mid, t.x, 1.47, t.z, 1.45, 0.95, 1.45);
    b1.add(1, 'turret', t.base, t.x, 2.42, t.z, 1.38, 0.9, 1.38);
    b1.add(1, 'slab', P.white, t.x, 3.32, t.z, 1.65, 0.25, 1.65);
    b1.add(1, 'cone', t.roof, t.x, 3.57, t.z, 1.72, 1.55, 1.72);
  }

  // 庭園と装飾ブロック (12個)
  b1.add(1, 'brick', P.yellow, -3.1, 0.38, 1.2, 0.62, 0.65, 0.62);
  b1.add(1, 'brick', P.yellow, 3.1, 0.38, 1.2, 0.62, 0.65, 0.62);
  b1.add(1, 'cone', P.pink, -3.1, 1.03, 1.2, 0.72, 0.58, 0.72);
  b1.add(1, 'cone', P.sky, 3.1, 1.03, 1.2, 0.72, 0.58, 0.72);
  b1.add(1, 'brick', P.orange, -1.65, 1.28, 3.65, 0.65, 0.65, 0.65);
  b1.add(1, 'brick', P.orange, 1.65, 1.28, 3.65, 0.65, 0.65, 0.65);
  b1.add(1, 'cone', P.yellow, -1.65, 1.93, 3.65, 0.78, 0.72, 0.78);
  b1.add(1, 'cone', P.yellow, 1.65, 1.93, 3.65, 0.78, 0.72, 0.78);
  b1.add(1, 'brick', P.white, -2.55, 0.34, -3.95, 0.55, 0.52, 0.55);
  b1.add(1, 'brick', P.white, 2.55, 0.34, -3.95, 0.55, 0.52, 0.55);
  b1.add(1, 'turret', P.yellow, -1.25, 0.34, -3.95, 0.65, 0.75, 0.65);
  b1.add(1, 'turret', P.yellow, 1.25, 0.34, -3.95, 0.65, 0.75, 0.65);

  // ═══════════════════════════════════════════
  // 第3段階：+150ブロック（おおきな おもちゃの おしろ）
  // 第1・第2段階の150ブロックはすべてそのまま残る
  // ═══════════════════════════════════════════

  // 1) 壮大な広場ベース & お堀のふち (28個) y=0
  for (let i = 0; i < 7; i++) {
    b2.add(2, 'slab', i % 2 === 0 ? P.sand : P.cream, -4.5 + i * 1.5, 0, 6.15, 1.48, 0.24, 1.35);
    b2.add(2, 'slab', i % 2 === 0 ? P.cream : P.sand, -4.5 + i * 1.5, 0, 7.55, 1.48, 0.2, 1.3);
  }
  // 左右のロイヤル庭園テラス (10)
  for (let i = 0; i < 5; i++) {
    const z = -4.2 + i * 2.1;
    b2.add(2, 'slab', i % 2 === 0 ? P.mint : P.green, -6.0, 0, z, 1.55, 0.3, 1.95);
    b2.add(2, 'slab', i % 2 === 1 ? P.mint : P.green, 6.0, 0, z, 1.55, 0.3, 1.95);
  }
  // 背面ロイヤルテラス (4)
  for (let i = 0; i < 4; i++) {
    b2.add(2, 'slab', P.sand, -3.6 + i * 2.4, 0, -5.85, 2.2, 0.38, 1.65);
  }

  // 2) 高い城壁とロイヤルバルコニー (30個)
  // 第2段階の城壁の上に2段目を積み上げ
  for (let i = 0; i < 4; i++) {
    b2.add(2, 'brick', pick([P.white, P.lavender, P.peach, P.sky], i), -4.15, 1.72, -2.6 + i * 1.65, 0.78, 0.85, 1.42);
    b2.add(2, 'brick', pick([P.sky, P.peach, P.white, P.lavender], i), 4.15, 1.72, -2.6 + i * 1.65, 0.78, 0.85, 1.42);
  }
  // 高い壁の凹凸 (8)
  for (let i = 0; i < 4; i++) {
    b2.add(2, 'battlement', P.yellow, -4.15, 2.57, -2.6 + i * 1.65, 0.84, 0.42, 1.05);
    b2.add(2, 'battlement', P.yellow, 4.15, 2.57, -2.6 + i * 1.65, 0.84, 0.42, 1.05);
  }
  // 背面の高い城壁 (6)
  for (let i = 0; i < 6; i++) {
    b2.add(2, 'brick', pick([P.cream, P.pink, P.sky], i), -3.2 + i * 1.28, 1.72, -4.2, 1.18, 0.9, 0.76);
  }
  // 背面のテラス支柱 (4)
  for (let i = 0; i < 4; i++) {
    b2.add(2, 'brick', P.white, -3.3 + i * 2.2, 0.38, -5.8, 0.85, 1.4, 0.85);
  }
  // 広場の飾り柱 (4)
  b2.add(2, 'brick', P.coral, -4.6, 0.24, 6.2, 0.7, 0.95, 0.7);
  b2.add(2, 'brick', P.coral, 4.6, 0.24, 6.2, 0.7, 0.95, 0.7);
  b2.add(2, 'cone', P.yellow, -4.6, 1.19, 6.2, 0.82, 0.75, 0.82);
  b2.add(2, 'cone', P.yellow, 4.6, 1.19, 6.2, 0.82, 0.75, 0.82);

  // 3) 壮大な中央大聖塔（ロイヤルキープ） (42個) — 背面にそびえ立つ主塔
  // 土台 1段目 (6) y=0.38 -> 1.78
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = 0; gz <= 1; gz++) {
      b2.add(2, 'brick', pick([P.white, P.cream], gx + gz + 2), gx * 1.25, 0.38, -5.5 + gz * 1.15, 1.22, 1.4, 1.12);
    }
  }
  // 2段目 (6) y=1.78 -> 3.18
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = 0; gz <= 1; gz++) {
      b2.add(2, 'brick', pick([P.lavender, P.white, P.pink], gx + gz + 3), gx * 1.2, 1.78, -5.5 + gz * 1.1, 1.18, 1.4, 1.08);
    }
  }
  // 3段目 (6) y=3.18 -> 4.48
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = 0; gz <= 1; gz++) {
      b2.add(2, 'brick', pick([P.cream, P.sky, P.yellow], gx + gz + 2), gx * 1.1, 3.18, -5.45 + gz * 1.0, 1.08, 1.3, 1.0);
    }
  }
  // 4段目 (4) y=4.48 -> 5.78
  for (const [ox, oz] of [[-0.68, -5.4], [0.68, -5.4], [-0.68, -4.55], [0.68, -4.55]] as const) {
    b2.add(2, 'brick', P.white, ox, 4.48, oz, 1.25, 1.3, 0.9);
  }
  // 5段目 (4) y=5.78 -> 6.88
  b2.add(2, 'slab', P.yellow, 0, 5.78, -4.98, 3.0, 0.28, 2.2);
  b2.add(2, 'turret', P.pink, -1.05, 6.06, -4.98, 0.95, 1.15, 0.95);
  b2.add(2, 'turret', P.sky, 1.05, 6.06, -4.98, 0.95, 1.15, 0.95);
  b2.add(2, 'turret', P.white, 0, 6.06, -4.98, 1.55, 1.55, 1.55);
  // 大屋根と王冠尖塔 (6)
  b2.add(2, 'slab', P.yellow, 0, 7.61, -4.98, 1.85, 0.28, 1.85);
  b2.add(2, 'cone', P.red, 0, 7.89, -4.98, 1.95, 2.2, 1.95);
  b2.add(2, 'cone', P.purple, -1.05, 7.21, -4.98, 1.05, 1.25, 1.05);
  b2.add(2, 'cone', P.blue, 1.05, 7.21, -4.98, 1.05, 1.25, 1.05);
  b2.add(2, 'brick', P.yellow, -1.65, 4.48, -4.98, 0.65, 0.85, 0.65);
  b2.add(2, 'brick', P.yellow, 1.65, 4.48, -4.98, 0.65, 0.85, 0.65);
  // 大聖塔のバルコニー装飾 (10)
  for (let i = 0; i < 4; i++) {
    b2.add(2, 'battlement', P.white, -1.35 + i * 0.9, 5.78, -3.9, 0.72, 0.42, 0.35);
    b2.add(2, 'battlement', P.white, -1.35 + i * 0.9, 5.78, -6.05, 0.72, 0.42, 0.35);
  }
  b2.add(2, 'cone', P.coral, -1.65, 5.33, -4.98, 0.78, 0.95, 0.78);
  b2.add(2, 'cone', P.coral, 1.65, 5.33, -4.98, 0.78, 0.95, 0.78);

  // 4) 左右のロイヤル双子塔 (24個 = 2塔 × 12)
  const twinTowers = [
    { x: -6.0, z: -1.4, c1: P.sky, c2: P.blue, c3: P.purple },
    { x: 6.0, z: -1.4, c1: P.pink, c2: P.rose, c3: P.orange },
  ];
  for (const t of twinTowers) {
    b2.add(2, 'turret', t.c1, t.x, 0.3, t.z, 1.55, 1.15, 1.55);
    b2.add(2, 'turret', P.white, t.x, 1.45, t.z, 1.48, 1.1, 1.48);
    b2.add(2, 'turret', t.c2, t.x, 2.55, t.z, 1.4, 1.05, 1.4);
    b2.add(2, 'turret', P.cream, t.x, 3.6, t.z, 1.32, 0.95, 1.32);
    b2.add(2, 'slab', P.yellow, t.x, 4.55, t.z, 1.62, 0.25, 1.62);
    b2.add(2, 'cone', t.c3, t.x, 4.8, t.z, 1.68, 1.75, 1.68);
    // 塔と城壁をつなぐ空中廊下 (3)
    const dir = t.x < 0 ? 1 : -1;
    b2.add(2, 'slab', P.cream, t.x + dir * 0.95, 2.45, t.z, 1.3, 0.28, 0.88);
    b2.add(2, 'battlement', P.white, t.x + dir * 0.95, 2.73, t.z + 0.36, 1.15, 0.3, 0.22);
    b2.add(2, 'battlement', P.white, t.x + dir * 0.95, 2.73, t.z - 0.36, 1.15, 0.3, 0.22);
    // 前の小塔 (3)
    b2.add(2, 'turret', P.white, t.x, 0.3, 2.6, 1.1, 1.15, 1.1);
    b2.add(2, 'turret', t.c1, t.x, 1.45, 2.6, 1.02, 0.9, 1.02);
    b2.add(2, 'cone', t.c2, t.x, 2.35, 2.6, 1.2, 1.15, 1.2);
  }

  // 5) 壮大な正面ゲートハウス & 噴水広場 (26個)
  // 前門グランドアーチの上層 (8)
  b2.add(2, 'slab', P.white, 0, 2.38, 3.65, 2.6, 0.24, 1.05);
  b2.add(2, 'brick', P.lavender, -0.82, 2.62, 3.65, 0.82, 0.9, 0.82);
  b2.add(2, 'brick', P.lavender, 0.82, 2.62, 3.65, 0.82, 0.9, 0.82);
  b2.add(2, 'arch', P.yellow, 0, 2.62, 3.65, 1.25, 0.95, 0.85);
  b2.add(2, 'slab', P.white, 0, 3.57, 3.65, 2.1, 0.22, 0.98);
  b2.add(2, 'cone', P.red, 0, 3.79, 3.65, 1.25, 1.25, 1.25);
  b2.add(2, 'cone', P.sky, -0.92, 3.79, 3.65, 0.72, 0.82, 0.72);
  b2.add(2, 'cone', P.sky, 0.92, 3.79, 3.65, 0.72, 0.82, 0.72);

  // 広場の噴水 (8) — 中心 (0, 6.2)
  b2.add(2, 'turret', P.white, 0, 0.24, 6.2, 2.15, 0.42, 2.15);
  b2.add(2, 'turret', P.water, 0, 0.36, 6.2, 1.82, 0.32, 1.82);
  b2.add(2, 'turret', P.sky, 0, 0.68, 6.2, 0.72, 0.55, 0.72);
  b2.add(2, 'turret', P.white, 0, 1.23, 6.2, 0.92, 0.18, 0.92);
  b2.add(2, 'cone', P.yellow, 0, 1.41, 6.2, 0.48, 0.48, 0.48);
  b2.add(2, 'brick', P.mint, -2.55, 0.24, 6.2, 0.88, 0.42, 0.88);
  b2.add(2, 'brick', P.mint, 2.55, 0.24, 6.2, 0.88, 0.42, 0.88);
  b2.add(2, 'cone', P.pink, -2.55, 0.66, 6.2, 0.65, 0.55, 0.65);

  // 庭園のカラフルな花壇・アーチ・仕上げブロック (10)
  b2.add(2, 'cone', P.rose, 2.55, 0.66, 6.2, 0.65, 0.55, 0.65);
  b2.add(2, 'brick', P.peach, -6.0, 0.3, -4.15, 0.85, 0.65, 0.85);
  b2.add(2, 'brick', P.peach, 6.0, 0.3, -4.15, 0.85, 0.65, 0.85);
  b2.add(2, 'cone', P.green, -6.0, 0.95, -4.15, 1.0, 1.15, 1.0);
  b2.add(2, 'cone', P.green, 6.0, 0.95, -4.15, 1.0, 1.15, 1.0);
  b2.add(2, 'arch', P.pink, -6.0, 0.3, 0.65, 1.35, 1.15, 0.65, Math.PI / 2);
  b2.add(2, 'arch', P.sky, 6.0, 0.3, 0.65, 1.35, 1.15, 0.65, Math.PI / 2);
  b2.add(2, 'brick', P.orange, -3.55, 0.24, 7.2, 0.72, 0.48, 0.72);
  b2.add(2, 'brick', P.orange, 3.55, 0.24, 7.2, 0.72, 0.48, 0.72);
  b2.add(2, 'cone', P.mint, 0, 2.15, -3.95, 0.58, 0.62, 0.58);

  return [b0.list, b1.list, b2.list];
}

// Type-safe helper note: P.gold isn't defined; fix cleanly below via variable replacement check
const [STAGE1_BLOCKS, STAGE2_BLOCKS, STAGE3_BLOCKS] = buildCastleBlocks();

const STAGES: readonly BuildStageDef[] = [
  {
    index: 0,
    blocks: STAGE1_BLOCKS,
    revealName: 'ちいさな おしろ',
    gimmicks: [
      { id: 'inner-gate', stage: 0, at: [0, 1.0, 1.8], r: 1.5, sfx: 'blocksnap' },
      { id: 'flags', stage: 0, at: [0, 6.0, -0.35], r: 1.2, sfx: 'tap' },
    ],
    celebration: {
      cameraZoom: 1.35,
      confetti: 55,
      fireworks: false,
      voices: ['common/build-stage1', 'common/build-grow'],
    },
  },
  {
    index: 1,
    blocks: STAGE2_BLOCKS,
    revealName: 'おおきな おしろ',
    gimmicks: [
      { id: 'drawbridge', stage: 1, at: [0, 0.7, 4.9], r: 1.8, sfx: 'dock' },
      { id: 'lights', stage: 1, at: [-4.3, 2.2, 3.6], r: 1.5, sfx: 'powerup' },
      { id: 'friends', stage: 1, at: [2.8, 0.9, 1.2], r: 1.4, sfx: 'cheer' },
    ],
    celebration: {
      cameraZoom: 1.15,
      confetti: 85,
      fireworks: false,
      voices: ['common/build-stage2', 'common/build-grow'],
    },
  },
  {
    index: 2,
    blocks: STAGE3_BLOCKS,
    revealName: 'おおきな おもちゃの おしろ',
    gimmicks: [
      { id: 'fountain', stage: 2, at: [0, 1.0, 6.2], r: 1.9, sfx: 'splash' },
      { id: 'grand-gate', stage: 2, at: [0, 1.4, 3.9], r: 1.6, sfx: 'bell' },
      { id: 'parade', stage: 2, at: [0, 0.9, 10.2], r: 2.6, sfx: 'fanfare' },
    ],
    celebration: {
      cameraZoom: 1.02,
      confetti: 130,
      fireworks: true,
      voices: ['common/build-stage3', 'common/build-together'],
    },
  },
];

export const kotokotoCastle: BuildWorkDef = {
  id: 'kotokoto-castle',
  mapId: 'kotokoto',
  lotPrice: 2500,
  blockPrice: 20,
  freeBlocks: 5,
  stages: STAGES,
  site: {
    tray: { halfX: 16.5, halfZ: 14.5, tableY: -1.15 },
    theme: 'castle',
    // ことことタウン（halfX=23）の右隣にぴったり接続するワールド座標オフセット
    offset: [41.2, 0],
    origin: [0, 0],
    unloadAt: [-9.2, 3.8],
    truckEnter: [-15.2, 5.4],
    truckExit: [-15.2, 5.4],
    craneAt: [-8.6, -2.5],
    workers: [[-7.6, 5.4], [8.3, 4.6], [-6.8, -7.8]],
    entrance: [-16.8, 0],
  },
  bgm: 'town',
  sfx: ['blocksnap', 'blockbuy', 'firework', 'winch', 'bell', 'dock'],
};

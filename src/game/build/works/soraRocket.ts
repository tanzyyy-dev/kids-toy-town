import type { BlockDef, BlockShape, BuildStageDef, BuildWorkDef } from '../types';

/**
 * そらタウンの建築作品（内部名：ロケットと宇宙基地）。
 * 完成前のプレイヤー向けUIには、この名前も完成形も表示しない。
 *
 * ブロック数：第1段階 50個 + 第2段階 100個 + 第3段階 150個 = 合計 300個。
 * 滑走路や飛行経路と重ならない北側の拡張プレートに、下から順番に積み上がる。
 */
const P = {
  white: '#fffdf7',
  cream: '#f3efe6',
  concrete: '#c6cdd9',
  slate: '#687387',
  dark: '#485266',
  navy: '#2c4c7d',
  blue: '#4a98e6',
  sky: '#6bc6f5',
  solar: '#2f6ec4',
  red: '#ee574f',
  coral: '#ff7a66',
  orange: '#ff9442',
  yellow: '#ffd24a',
  mint: '#6ed3a4',
  lavender: '#b395ed',
} as const;

class BlockBuilder {
  readonly list: BlockDef[] = [];
  private seq = 0;

  add(stage: number, shape: BlockShape, color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotY = 0) {
    const n = ++this.seq;
    this.list.push({
      id: `sr${stage + 1}-${String(n).padStart(3, '0')}`,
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

function buildRocketBlocks(): [BlockDef[], BlockDef[], BlockDef[]] {
  const b0 = new BlockBuilder();
  const b1 = new BlockBuilder();
  const b2 = new BlockBuilder();

  const rx = -2.2, rz = -0.5;

  // ═══════════════════════════════════════════
  // 第1段階：50ブロック（ちいさな ロケット）
  // ═══════════════════════════════════════════
  // Layer 1: 発射台の土台 (12個) y=0, h=0.45
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      const col = (Math.abs(gx) === 1 && Math.abs(gz) === 1) ? P.yellow : P.concrete;
      b0.add(0, 'slab', col, rx + gx * 1.45, 0, rz + gz * 1.45, 1.42, 0.45, 1.42);
    }
  }
  b0.add(0, 'slab', P.slate, rx, 0.45, rz, 2.2, 0.32, 2.2);
  b0.add(0, 'slab', P.yellow, rx, 0.45, rz + 2.05, 1.8, 0.25, 0.65);
  b0.add(0, 'slab', P.yellow, rx, 0.45, rz - 2.05, 1.8, 0.25, 0.65);

  // Layer 2: ロケットの翼（4枚）と下部ブースター (10個) y=0.77..2.6
  for (const [fx, fz, ry] of [[1.15, 0, 0], [-1.15, 0, 0], [0, 1.15, Math.PI / 2], [0, -1.15, Math.PI / 2]] as const) {
    b0.add(0, 'brick', P.red, rx + fx, 0.77, rz + fz, 0.75, 1.25, 0.38, ry);
    b0.add(0, 'cone', P.orange, rx + fx, 2.02, rz + fz, 0.56, 0.58, 0.38, ry);
  }
  b0.add(0, 'turret', P.dark, rx, 0.77, rz, 1.55, 0.72, 1.55);
  b0.add(0, 'turret', P.white, rx, 1.49, rz, 1.52, 0.9, 1.52);

  // Layer 3: ロケット本体と先端 (12個) y=2.39..7.9
  b0.add(0, 'turret', P.red, rx, 2.39, rz, 1.5, 0.45, 1.5);
  b0.add(0, 'turret', P.white, rx, 2.84, rz, 1.48, 0.95, 1.48);
  b0.add(0, 'turret', P.sky, rx, 3.79, rz, 1.46, 0.5, 1.46);
  b0.add(0, 'turret', P.white, rx, 4.29, rz, 1.44, 0.95, 1.44);
  b0.add(0, 'turret', P.red, rx, 5.24, rz, 1.42, 0.45, 1.42);
  b0.add(0, 'turret', P.white, rx, 5.69, rz, 1.38, 0.78, 1.38);
  b0.add(0, 'cone', P.red, rx, 6.47, rz, 1.36, 1.25, 1.36);
  b0.add(0, 'cone', P.yellow, rx, 7.72, rz, 0.46, 0.58, 0.46);
  // 発射台の安全柱 (4個)
  for (const [sx, sz] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]] as const) {
    b0.add(0, 'brick', P.yellow, rx + sx, 0.45, rz + sz, 0.42, 0.78, 0.42);
  }

  // Layer 4: 小さな操作施設 (16個) x=3.3, z=1.5
  const hx = 3.3, hz = 1.5;
  for (let gx = 0; gx < 2; gx++) {
    for (let gz = 0; gz < 2; gz++) {
      b0.add(0, 'slab', P.concrete, hx - 0.75 + gx * 1.5, 0, hz - 0.7 + gz * 1.4, 1.46, 0.35, 1.36);
    }
  }
  b0.add(0, 'brick', P.white, hx - 0.85, 0.35, hz - 0.65, 1.15, 0.95, 1.1);
  b0.add(0, 'brick', P.sky, hx + 0.7, 0.35, hz - 0.65, 1.25, 0.95, 1.1);
  b0.add(0, 'arch', P.blue, hx - 0.85, 0.35, hz + 0.65, 1.15, 0.95, 0.95);
  b0.add(0, 'brick', P.white, hx + 0.7, 0.35, hz + 0.65, 1.25, 0.95, 0.95);
  b0.add(0, 'slab', P.white, hx - 0.8, 1.3, hz, 1.35, 0.28, 2.35);
  b0.add(0, 'slab', P.white, hx + 0.7, 1.3, hz, 1.35, 0.28, 2.35);
  b0.add(0, 'slab', P.orange, hx - 0.8, 1.58, hz, 1.05, 0.22, 1.8);
  b0.add(0, 'slab', P.solar, hx + 0.7, 1.58, hz, 1.05, 0.22, 1.8);
  b0.add(0, 'turret', P.white, hx - 0.6, 1.8, hz - 0.4, 0.65, 0.65, 0.65);
  b0.add(0, 'cone', P.red, hx - 0.6, 2.45, hz - 0.4, 0.56, 0.52, 0.56);
  b0.add(0, 'brick', P.yellow, hx + 0.8, 1.8, hz + 0.4, 0.55, 0.52, 0.55);
  b0.add(0, 'battlement', P.cream, hx, 0.35, hz + 1.55, 1.4, 0.4, 0.35);

  // ═══════════════════════════════════════════
  // 第2段階：100ブロック追加（おおきな ロケット）
  // ═══════════════════════════════════════════
  // 補助ロケット2本（左右）(24個)
  for (const side of [-1, 1]) {
    const bx = rx + side * 1.95;
    b1.add(1, 'slab', P.dark, bx, 0.45, rz, 1.15, 0.35, 1.15);
    b1.add(1, 'turret', P.dark, bx, 0.8, rz, 0.96, 0.55, 0.96);
    b1.add(1, 'turret', P.orange, bx, 1.35, rz, 0.94, 0.82, 0.94);
    b1.add(1, 'turret', P.white, bx, 2.17, rz, 0.92, 0.88, 0.92);
    b1.add(1, 'turret', P.orange, bx, 3.05, rz, 0.9, 0.82, 0.9);
    b1.add(1, 'turret', P.white, bx, 3.87, rz, 0.88, 0.72, 0.88);
    b1.add(1, 'cone', P.red, bx, 4.59, rz, 0.88, 0.95, 0.88);
    // 接続ストラット＆ベースフィン
    b1.add(1, 'brick', P.slate, bx - side * 0.6, 1.65, rz, 0.5, 0.34, 0.45);
    b1.add(1, 'brick', P.slate, bx - side * 0.6, 3.45, rz, 0.5, 0.34, 0.45);
    b1.add(1, 'brick', P.red, bx + side * 0.55, 0.8, rz, 0.42, 0.85, 0.36);
    b1.add(1, 'brick', P.yellow, bx, 0.45, rz + 0.78, 0.44, 0.48, 0.4);
    b1.add(1, 'brick', P.yellow, bx, 0.45, rz - 0.78, 0.44, 0.48, 0.4);
  }

  // 発射塔（ガントリタワー）(32個) x=0.55, z=-0.5
  const tx = 0.55, tz = -0.5;
  b1.add(1, 'slab', P.concrete, tx, 0, tz, 2.1, 0.45, 2.1);
  b1.add(1, 'slab', P.slate, tx, 0.45, tz, 1.85, 0.32, 1.85);
  for (let lv = 0; lv < 7; lv++) {
    const y = 0.77 + lv * 1.02;
    const col = lv % 2 === 0 ? P.red : P.white;
    b1.add(1, 'brick', col, tx - 0.56, y, tz - 0.56, 0.36, 1.02, 0.36);
    b1.add(1, 'brick', col, tx + 0.56, y, tz - 0.56, 0.36, 1.02, 0.36);
    b1.add(1, 'brick', col, tx - 0.56, y, tz + 0.56, 0.36, 1.02, 0.36);
    b1.add(1, 'brick', col, tx + 0.56, y, tz + 0.56, 0.36, 1.02, 0.36);
  }
  b1.add(1, 'slab', P.yellow, tx, 7.91, tz, 1.56, 0.28, 1.56);
  b1.add(1, 'battlement', P.orange, tx, 8.19, tz, 1.48, 0.46, 1.48);

  // アクセス通路（タワー〜管制施設）(12個)
  for (let i = 0; i < 6; i++) {
    const px = 1.15 + i * 0.6;
    const pz = 0.25 + i * 0.2;
    b1.add(1, 'slab', P.yellow, px, 0, pz, 0.78, 0.32, 0.95);
    b1.add(1, 'brick', P.concrete, px, 0.32, pz - 0.4, 0.65, 0.35, 0.22);
  }

  // 管制施設の拡張（2階建て管制室）(32個)
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'slab', P.concrete, 2.6 + (i % 2) * 1.45, 0, -1.6 + Math.floor(i / 2) * 1.45, 1.42, 0.35, 1.42);
  }
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'brick', pick([P.white, P.cream], i), 2.6 + (i % 2) * 1.45, 0.35, -1.6 + Math.floor(i / 2) * 1.45, 1.32, 1.05, 1.32);
  }
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'slab', P.sky, 2.6 + (i % 2) * 1.45, 1.4, -1.6 + Math.floor(i / 2) * 1.45, 1.42, 0.26, 1.42);
  }
  // 管制塔の横ウィング
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'brick', pick([P.white, P.sky], i), 5.2, 0.35, -1.2 + i * 1.05, 1.15, 0.95, 0.98);
    b1.add(1, 'slab', P.white, 5.2, 1.3, -1.2 + i * 1.05, 1.22, 0.24, 1.02);
  }
  // 2階デッキと展望窓
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'arch', P.blue, 2.55 + i * 0.92, 1.66, -0.35, 0.88, 0.88, 0.82);
  }
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'slab', P.white, 2.55 + i * 0.92, 2.54, -0.85, 0.92, 0.26, 1.65);
  }
  for (let i = 0; i < 4; i++) {
    b1.add(1, 'battlement', P.yellow, 2.55 + i * 0.92, 2.8, -0.25, 0.82, 0.42, 0.32);
  }

  // ═══════════════════════════════════════════
  // 第3段階：150ブロック追加（うちゅう きち）
  // ═══════════════════════════════════════════
  // 巨大ロケット上部フェアリングと尖塔 (20個) y=8.3..11.4
  // 先端の下に堂々とした段差フェアリングと外装リングを追加
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b2.add(2, 'brick', P.orange, rx + Math.cos(a) * 1.05, 4.3, rz + Math.sin(a) * 1.05, 0.48, 1.4, 0.48);
    b2.add(2, 'turret', P.yellow, rx + Math.cos(a) * 1.05, 5.7, rz + Math.sin(a) * 1.05, 0.44, 0.65, 0.44);
  }
  b2.add(2, 'turret', P.white, rx, 8.2, rz, 0.92, 0.72, 0.92);
  b2.add(2, 'turret', P.red, rx, 8.92, rz, 0.78, 0.62, 0.78);
  b2.add(2, 'turret', P.sky, rx, 9.54, rz, 0.62, 0.56, 0.62);
  b2.add(2, 'cone', P.white, rx, 10.1, rz, 0.58, 0.82, 0.58);
  b2.add(2, 'cone', P.yellow, rx, 10.92, rz, 0.32, 0.5, 0.32);
  // 発射台まわりの強化ガードウォール (7個)
  for (let i = -3; i <= 3; i++) {
    b2.add(2, 'slab', i % 2 === 0 ? P.concrete : P.slate, rx + i * 0.95, 0, rz - 3.35, 0.9, 1.15, 0.55);
  }

  // 発射塔上段クラウン＆ブレース (22個) y=8.6..11.2
  for (let lv = 0; lv < 3; lv++) {
    const y = 8.65 + lv * 0.78;
    const col = lv % 2 === 0 ? P.orange : P.white;
    b2.add(2, 'brick', col, tx - 0.5, y, tz - 0.5, 0.32, 0.78, 0.32);
    b2.add(2, 'brick', col, tx + 0.5, y, tz - 0.5, 0.32, 0.78, 0.32);
    b2.add(2, 'brick', col, tx - 0.5, y, tz + 0.5, 0.32, 0.78, 0.32);
    b2.add(2, 'brick', col, tx + 0.5, y, tz + 0.5, 0.32, 0.78, 0.32);
  }
  b2.add(2, 'slab', P.red, tx, 10.99, tz, 1.48, 0.28, 1.48);
  b2.add(2, 'cone', P.yellow, tx, 11.27, tz, 0.56, 0.72, 0.56);
  // タワーとロケット側の補強デッキ
  for (let i = 0; i < 4; i++) {
    b2.add(2, 'slab', P.yellow, tx, 1.7 + i * 2.1, tz + 0.95, 1.42, 0.18, 0.48);
    b2.add(2, 'slab', P.yellow, tx, 1.7 + i * 2.1, tz - 0.95, 1.42, 0.18, 0.48);
  }

  // 大きな宇宙管制センター＆アンテナ台座 (44個) x=3.8, z=-3.2
  const cx = 3.8, cz = -3.2;
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      b2.add(2, 'slab', P.concrete, cx + gx * 1.4, 0, cz + gz * 1.35, 1.36, 0.35, 1.3);
    }
  }
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      b2.add(2, 'brick', (gx + gz) % 2 === 0 ? P.white : P.sky, cx + gx * 1.32, 0.35, cz + gz * 1.25, 1.22, 1.05, 1.18);
    }
  }
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      b2.add(2, 'slab', P.navy, cx + gx * 1.35, 1.4, cz + gz * 1.28, 1.32, 0.28, 1.24);
    }
  }
  // 2階ドーム土台 (9個)
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      b2.add(2, 'brick', (Math.abs(gx) + Math.abs(gz) === 0) ? P.yellow : P.white, cx + gx * 1.1, 1.68, cz + gz * 1.05, 1.04, 0.85, 1.0);
    }
  }
  // 屋根テラス＆レーダー台座 (8個)
  b2.add(2, 'slab', P.white, cx, 2.53, cz, 3.2, 0.26, 3.0);
  b2.add(2, 'turret', P.sky, cx, 2.79, cz, 1.55, 0.22, 1.55);
  for (const [bx, bz] of [[-1.3, -1.2], [1.3, -1.2], [-1.3, 1.2], [1.3, 1.2]] as const) {
    b2.add(2, 'cone', P.orange, cx + bx, 2.79, cz + bz, 0.56, 0.62, 0.56);
  }
  b2.add(2, 'battlement', P.white, cx, 2.79, cz + 1.35, 1.8, 0.42, 0.34);
  b2.add(2, 'battlement', P.white, cx, 2.79, cz - 1.35, 1.8, 0.42, 0.34);

  // ソーラーパネル発電ファーム (30個) x=6.0..8.5, z=-3.8..+2.4
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 3; c++) {
      const px = 6.0 + c * 1.25;
      const pz = -3.8 + r * 1.55;
      b2.add(2, 'brick', P.slate, px, 0, pz, 0.36, 0.55, 0.36);
      b2.add(2, 'slab', (r + c) % 2 === 0 ? P.solar : P.blue, px, 0.55, pz, 1.12, 0.22, 1.32);
    }
  }

  // 燃料タンク・ローバー基地・周辺ゲート (34個)
  // 燃料球形・円柱タンク (12個)
  for (let i = 0; i < 3; i++) {
    const fx = -5.6;
    const fz = -2.2 + i * 2.1;
    b2.add(2, 'slab', P.concrete, fx, 0, fz, 1.5, 0.32, 1.5);
    b2.add(2, 'turret', pick([P.white, P.yellow, P.mint], i), fx, 0.32, fz, 1.25, 1.1, 1.25);
    b2.add(2, 'turret', P.white, fx, 1.42, fz, 1.22, 0.65, 1.22);
    b2.add(2, 'cone', pick([P.red, P.orange, P.blue], i), fx, 2.07, fz, 1.18, 0.52, 1.18);
  }
  // ローバー走行パッド (12個)
  for (let i = 0; i < 6; i++) {
    b2.add(2, 'slab', i % 2 === 0 ? P.concrete : P.cream, -2.5 + i * 1.35, 0, 4.6, 1.32, 0.18, 2.2);
    b2.add(2, 'brick', i % 2 === 0 ? P.yellow : P.sky, -2.5 + i * 1.35, 0, 6.0, 0.42, 0.44, 0.42);
  }
  // 基地のゲートアーチ＆照明ポール (10個)
  b2.add(2, 'arch', P.blue, 1.0, 0.18, 3.0, 2.4, 1.65, 0.72);
  b2.add(2, 'slab', P.white, 1.0, 1.83, 3.0, 2.65, 0.28, 0.86);
  b2.add(2, 'cone', P.yellow, 0.0, 2.11, 3.0, 0.42, 0.45, 0.42);
  b2.add(2, 'cone', P.yellow, 2.0, 2.11, 3.0, 0.42, 0.45, 0.42);
  for (let i = 0; i < 6; i++) {
    const col = pick([P.coral, P.yellow, P.sky, P.mint, P.lavender, P.red], i);
    b2.add(2, 'turret', col, -4.6 + i * 2.1, 0, -5.4, 0.58, 0.88, 0.58);
  }

  return [b0.list, b1.list, b2.list];
}

const [s0Blocks, s1Blocks, s2Blocks] = buildRocketBlocks();

const stages: readonly BuildStageDef[] = [
  {
    index: 0,
    blocks: s0Blocks,
    revealName: 'ちいさな ロケット',
    gimmicks: [
      { id: 'rocket-countdown', stage: 0, at: [-2.2, 4.2, -0.5], r: 2.2, sfx: 'bell' },
      { id: 'rocket-steam', stage: 0, at: [-2.2, 1.2, 1.2], r: 2.0, sfx: 'takeoff' },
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
    revealName: 'おおきな ロケット',
    gimmicks: [
      { id: 'gantry-arm', stage: 1, at: [0.45, 5.2, -0.5], r: 2.1, sfx: 'winch' },
      { id: 'control-lights', stage: 1, at: [3.3, 2.6, 1.4], r: 2.2, sfx: 'blocksnap' },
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
    revealName: 'うちゅう きち',
    gimmicks: [
      { id: 'radar-dish', stage: 2, at: [3.8, 3.8, -3.2], r: 2.2, sfx: 'powerup' },
      { id: 'mars-rover', stage: 2, at: [1.0, 0.8, 8.5], r: 2.5, sfx: 'cheer' },
    ],
    celebration: {
      cameraZoom: 0.92,
      confetti: 72,
      fireworks: true,
      voices: ['common/build-stage3', 'common/build-together'],
    },
  },
];

export const soraRocket: BuildWorkDef = {
  id: 'sora-rocket',
  mapId: 'sora',
  lotPrice: 2500,
  blockPrice: 20,
  freeBlocks: 5,
  stages,
  site: {
    tray: { halfX: 16.5, halfZ: 14.5, tableY: -1.15 },
    theme: 'space',
    // 滑走路・旋回・待機ルートと重ならない北側プレートに接続
    offset: [0, -36.5],
    origin: [0, 0],
    unloadAt: [-7.0, 6.8],
    truckEnter: [-15.5, 6.8],
    truckExit: [-15.5, 6.8],
    craneAt: [-7.6, -2.5],
    workers: [
      [-6.5, 4.6],
      [2.6, 6.6],
      [4.5, 3.8],
    ],
    entrance: [0, 14.5],
  },
  bgm: 'town',
  sfx: ['blocksnap', 'blockbuy', 'firework', 'winch', 'bell', 'takeoff'],
};

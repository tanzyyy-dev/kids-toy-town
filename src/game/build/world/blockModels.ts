import * as THREE from 'three';
import { C } from '../../config/palette';
import { Kit, once, roundRect } from '../../models/kit';
import type { BlockShape, BuildSiteLayout } from '../types';

const PI = Math.PI;
const W = '#ffffff';

/** 上から見て、+x へ丸くとがる船首。上のふちほど前へせり出す。横の面はなめらか */
function prowGeometry(): THREE.BufferGeometry {
  const n = 10, pos: number[] = [], idx: number[] = [];
  const edge = (i: number, top: boolean) => {
    const u = i / n, s = u < 0.5 ? -1 : 1, t = 1 - Math.abs(u - 0.5) * 2; // 0: 根もと … 1: 先
    const w = (1 - t ** 1.9) * 0.49 * (top ? 1 : 0.94);
    return [-0.5 + t * (top ? 1 : 0.9), top ? 1 : 0, s * w];
  };
  // 横の面
  for (let i = 0; i <= n; i++) { pos.push(...edge(i, false), ...edge(i, true)); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  // 上と下のふた、うしろの面。法線が混ざらないように、点を分ける
  for (const top of [true, false]) {
    const c = pos.length / 3;
    pos.push(-0.5, top ? 1 : 0, 0);
    for (let i = 0; i <= n; i++) pos.push(...edge(i, top));
    for (let i = 0; i < n; i++) idx.push(c, ...(top ? [c + i + 2, c + i + 1] : [c + i + 1, c + i + 2]));
  }
  const b = pos.length / 3;
  pos.push(...edge(0, false), ...edge(0, true), ...edge(n, false), ...edge(n, true));
  idx.push(b, b + 2, b + 1, b + 2, b + 3, b + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 建築ブロックの基本形状（底面 y=0、中心 x=0, z=0、単位サイズ 1×1×1）。
 * すべて白で作るので、InstancedMesh の instanceColor でカラフルに塗り分けられる。
 */
export const blockGeometry = (shape: BlockShape): THREE.BufferGeometry =>
  once(`bblock:${shape}`, () => {
    const k = new Kit();
    switch (shape) {
      case 'brick': {
        k.box(0.98, 0.96, 0.98, W, [0, 0.48, 0], 0.08);
        for (const sx of [-0.24, 0.24]) {
          for (const sz of [-0.24, 0.24]) {
            k.cyl(0.14, 0.14, 0.12, W, [sx, 0.98, sz], { seg: 12 });
          }
        }
        break;
      }
      case 'slab': {
        k.box(0.99, 0.94, 0.99, W, [0, 0.47, 0], 0.07);
        for (const sx of [-0.26, 0.26]) {
          for (const sz of [-0.26, 0.26]) {
            k.cyl(0.11, 0.11, 0.12, W, [sx, 0.95, sz], { seg: 10 });
          }
        }
        break;
      }
      case 'arch': {
        // 左右の柱
        k.box(0.28, 0.68, 0.96, W, [-0.35, 0.34, 0], 0.06);
        k.box(0.28, 0.68, 0.96, W, [0.35, 0.34, 0], 0.06);
        // 上のアーチ梁
        k.box(0.98, 0.32, 0.98, W, [0, 0.84, 0], 0.08);
        // 内側の丸み
        k.torus(0.26, 0.1, W, [0, 0.6, 0], { arc: PI, rot: [0, 0, 0] });
        for (const sx of [-0.26, 0.26]) {
          k.cyl(0.11, 0.11, 0.1, W, [sx, 1.01, 0], { seg: 10 });
        }
        break;
      }
      case 'turret': {
        k.cyl(0.49, 0.51, 0.98, W, [0, 0.49, 0], { seg: 18 });
        // 上下の飾りリム
        k.torus(0.47, 0.055, W, [0, 0.94, 0], { rot: [PI / 2, 0, 0] });
        k.torus(0.49, 0.045, W, [0, 0.06, 0], { rot: [PI / 2, 0, 0] });
        // 丸い小窓のくぼみ表現（凸枠）
        k.box(0.18, 0.28, 0.08, '#fff7dc', [0, 0.52, 0.48], 0.05, { glow: 'night' });
        break;
      }
      case 'cone': {
        // 下の丸いふち
        k.cyl(0.5, 0.54, 0.12, W, [0, 0.06, 0], { seg: 18 });
        // とんがり屋根
        k.cyl(0.06, 0.52, 0.84, W, [0, 0.52, 0], { seg: 18 });
        // 先っぽの丸い飾り
        k.ball(0.11, W, [0, 0.97, 0], { lo: true });
        break;
      }
      case 'prow':
        k.add(prowGeometry(), W);
        break;
      case 'cabin': {
        k.box(0.98, 0.98, 0.98, W, [0, 0.49, 0], 0.04);
        // 四方の窓。夜はあかりがともる
        for (const s of [-1, 1]) {
          for (const x of [-0.3, 0, 0.3]) k.cube(0.2, 0.42, 0.03, C.glassDark, [x, 0.54, s * 0.49], { glow: 'night', rough: 0.15 });
          for (const z of [-0.24, 0.24]) k.cube(0.03, 0.42, 0.32, C.glassDark, [s * 0.49, 0.54, z], { glow: 'night', rough: 0.15 });
        }
        break;
      }
      case 'rail': {
        for (const x of [-0.46, -0.15, 0.15, 0.46]) k.cube(0.035, 0.94, 0.12, W, [x, 0.47, 0]);
        k.cube(1, 0.16, 0.18, W, [0, 0.92, 0]).cube(1, 0.1, 0.1, W, [0, 0.48, 0]);
        break;
      }
      case 'funnel': {
        // うしろ（-x）へかたむいた、赤・白・紺の煙突
        const f = new Kit();
        for (const [y, h, c] of [[0, 0.5, C.red], [0.5, 0.18, C.white], [0.68, 0.1, C.red], [0.78, 0.22, C.navy]] as const) f.cyl(0.46, 0.46, h, c, [0, y + h / 2, 0], { seg: 22 });
        f.cyl(0.36, 0.36, 0.02, C.dark, [0, 1.005, 0], { seg: 18 });
        const g = f.build();
        g.applyMatrix4(new THREE.Matrix4().set(1, -0.2, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1));
        return g;
      }
      case 'lifeboat': {
        k.ball(0.5, C.white, [0, 0.42, 0], { scale: [1, 0.8, 1] }).ball(0.46, C.orange, [0, 0.62, 0], { scale: [0.96, 0.76, 0.92] });
        break;
      }
      case 'battlement': {
        k.box(0.98, 0.56, 0.98, W, [0, 0.28, 0], 0.06);
        for (const sx of [-0.3, 0, 0.3]) {
          k.box(0.24, 0.44, 0.96, W, [sx, 0.76, 0], 0.05);
        }
        break;
      }
    }
    return k.build();
  });

/** 建築エリアの地面ジオラマ（テーマ別の丸いトレイ・搬入道路・荷降ろしパレット・装飾） */
export const buildSiteGroundModel = (site: BuildSiteLayout) =>
  once(`bsite-ground:${site.theme}:${site.tray.halfX}:${site.tray.halfZ}:${site.offset[0]}:${site.offset[1]}`, () => {
    const k = new Kit();
    const { halfX: X, halfZ: Z, tableY } = site.tray;
    const isNorth = site.offset[1] < -20;

    // テーマ別の土台と帯の色
    const bandColor =
      site.theme === 'ship' ? '#4ab3d8' :
      site.theme === 'space' ? '#587eb5' :
      site.theme === 'dino' ? '#63b36d' :
      '#ffab66';

    // おもちゃの白いトレイ
    k.slab(roundRect(X * 2 + 0.9, Z * 2 + 0.9, 3.2), 0.5, bandColor, tableY, { bevel: 0.16 });
    if (site.theme === 'ship') {
      // 港の海盆：白い縁の中に、みなとタウンと同じ青い水を張る
      const rim = roundRect(X * 2 + 1.5, Z * 2 + 1.5, 3.5);
      rim.holes.push(roundRect(X * 2, Z * 2, 2.8));
      k.slab(rim, 0.74, C.tray, tableY + 0.42, { bevel: 0.14 });
      k.slab(roundRect(X * 2, Z * 2, 2.8), 0.24, '#56c2eb', -0.44, { rough: 0.18 });
    } else {
      k.slab(roundRect(X * 2 + 1.5, Z * 2 + 1.5, 3.5), 0.62, C.tray, tableY + 0.42, { bevel: 0.2 });
      k.slab(roundRect(X * 2, Z * 2, 2.8), 0.16, C.grass, -0.1, { rough: 0.86 });
    }

    // 親タウンの土台とカチッとつながるジョイント橋プレート
    if (isNorth) {
      for (const jx of [-6.0, 0, 6.0]) {
        k.box(2.2, 0.56, 2.6, C.tray, [jx, -0.45, Z + 0.9], 0.14)
          .box(2.0, 0.34, 2.6, bandColor, [jx, -0.86, Z + 0.9], 0.1)
          .cyl(0.32, 0.32, 0.18, '#ffd24a', [jx - 0.5, -0.08, Z + 0.9], { seg: 12 })
          .cyl(0.32, 0.32, 0.18, '#ffd24a', [jx + 0.5, -0.08, Z + 0.9], { seg: 12 });
      }
    } else {
      for (const jz of [-5.8, 0, 5.8]) {
        k.box(2.6, 0.56, 2.2, C.tray, [-17.4, -0.45, jz], 0.14)
          .box(2.6, 0.34, 2.0, bandColor, [-17.4, -0.86, jz], 0.1)
          .cyl(0.32, 0.32, 0.18, '#ffd24a', [-17.4, -0.08, jz - 0.5], { seg: 12 })
          .cyl(0.32, 0.32, 0.18, '#ffd24a', [-17.4, -0.08, jz + 0.5], { seg: 12 });
      }
    }

    // テーマ別の中央エリア造形
    const [ox, oz] = site.origin;
    if (site.theme === 'ship') {
      // 北側の岸壁（コンクリート床と安全しましま。南側はそのまま青い海が広がる）
      k.slab(roundRect(X * 2 - 0.1, 9.0, 2.2, 0, -10.0), 0.62, '#c7ceda', -0.5, { rough: 0.85 });
      for (let i = -9; i <= 9; i++) {
        k.flat(0.65, 0.24, i % 2 === 0 ? C.yellow : C.dark, i * 1.15, 0.125, -5.65);
      }
      // 岸壁のボラード（係留柱）
      for (const bx of [-7.5, -3.5, 3.5, 7.5]) {
        k.cyl(0.22, 0.26, 0.5, C.dark, [bx, 0.26, -5.9], { seg: 10 })
          .cyl(0.28, 0.28, 0.14, C.yellow, [bx, 0.52, -5.9], { seg: 10 });
      }
      // 小さな灯浮標（青い海に浮かぶ）
      k.cyl(0.32, 0.36, 0.62, C.red, [ox - 10.6, 0.05, oz + 5.8], { seg: 10 })
        .ball(0.18, '#fff3a0', [ox - 10.6, 0.48, oz + 5.8], { glow: 'always', lo: true });
      k.cyl(0.32, 0.36, 0.62, C.green, [ox + 10.6, 0.05, oz + 5.8], { seg: 10 })
        .ball(0.18, '#a0ffbd', [ox + 10.6, 0.48, oz + 5.8], { glow: 'always', lo: true });
      // 海に浮かぶかわいい波もよう
      for (const [wx, wz, len] of [[-9.2, 2.8, 2.4], [8.8, 3.6, 2.6], [-5.2, 7.6, 2.4], [4.5, 8.2, 2.6], [10.4, 1.4, 1.8], [-11.4, 8.5, 2.0], [1.2, 10.5, 2.2]] as const) {
        k.flat(len, 0.18, '#a6e4fa', ox + wx, -0.18, oz + wz);
      }
      // 桟橋・渡り板（北岸から船の側へ）
      k.box(1.9, 0.24, 3.2, '#d99c61', [ox - 2.6, 0.16, oz - 4.1], 0.05);
      for (let i = 0; i < 5; i++) k.box(1.92, 0.06, 0.16, '#b57b43', [ox - 2.6, 0.3, oz - 5.2 + i * 0.56], 0.02);
    } else if (site.theme === 'space') {
      // 宇宙開発のコンクリートエプロン
      k.slab(roundRect(24.0, 18.8, 2.0, ox, oz + 0.2), 0.1, '#d8dde6', 0.02, { rough: 0.82 });
      // 発射台の円形マット（警告リングつき）
      k.cyl(4.8, 5.1, 0.14, '#aeb6c4', [ox - 2.2, 0.12, oz - 0.5], { seg: 28 });
      k.torus(4.4, 0.16, C.yellow, [ox - 2.2, 0.22, oz - 0.5], { rot: [PI / 2, 0, 0] });
      // 管制エリアの舗装目地
      for (let x = -8; x <= 10; x += 3) k.flat(0.06, 17.2, '#b9c0cc', ox + x, 0.125, oz + 0.2);
      for (let z = -6; z <= 8; z += 3.5) k.flat(22.4, 0.06, '#b9c0cc', ox, 0.125, oz + z);
      // 周辺の誘導灯（やさしい光）
      for (const [lx, lz] of [[-10.5, -8.2], [10.5, -8.2], [-10.5, 8.6], [10.5, 8.6]] as const) {
        k.cyl(0.14, 0.18, 0.45, C.dark, [lx, 0.22, lz], { seg: 10 })
          .ball(0.18, '#7cc4ff', [lx, 0.54, lz], { glow: 'always', lo: true });
      }
      // 小さな植栽（角の緑）
      for (const [bx, bz, s] of [[-13.2, -10.8, 0.95], [13.2, -10.8, 0.9], [13.6, 10.6, 0.85]] as const) {
        k.cyl(0.16 * s, 0.22 * s, 0.8 * s, C.brown, [bx, 0.4 * s, bz], { seg: 10 })
          .ball(0.75 * s, C.leafA, [bx, 1.1 * s, bz], { rough: 0.82 });
      }
    } else if (site.theme === 'dino') {
      // 恐竜パークの土の散策広場と緑の丘
      k.slab(roundRect(21.6, 17.6, 2.4, ox, oz + 0.4), 0.08, '#d9e6a8', 0.03, { rough: 0.9 });
      k.slab(roundRect(14.8, 12.6, 2.0, ox, oz + 0.2), 0.09, '#e7d6b2', 0.04, { rough: 0.92 });
      // やさしい青い池（左下）
      k.slab(roundRect(4.6, 3.8, 1.4, ox - 2.6, oz + 2.6), 0.12, '#62c8f0', 0.02, { rough: 0.16 });
      k.torus(1.8, 0.22, '#c8b28e', [ox - 2.6, 0.1, oz + 2.6], { rot: [PI / 2, 0, 0], scale: [1.25, 1.0, 0.55] });
      // 北西の小さな岩の段丘（滝の下受け）
      k.cyl(2.2, 2.8, 1.1, '#a9998a', [ox - 5.2, 0.55, oz - 4.8], { seg: 12 });
      k.cyl(1.4, 1.9, 1.4, '#b8a898', [ox - 5.8, 1.2, oz - 5.4], { seg: 10 });
      // まわりの丸い木・しだの株・花
      const trees: readonly (readonly [number, number, number, string])[] = [
        [11.8, -9.8, 1.15, C.leafA], [13.5, -6.5, 0.95, '#6ed374'], [12.4, -1.8, 0.9, C.leafB],
        [12.6, 7.6, 1.0, C.leafA], [10.4, 11.4, 0.85, '#6ed374'],
        [-12.8, -8.8, 1.1, C.leafA], [-11.5, -10.6, 0.9, '#6ed374'],
        [6.5, -11.5, 1.0, C.leafA], [-3.2, -11.8, 0.9, '#6ed374'],
      ];
      for (const [bx, bz, s, col] of trees) {
        k.cyl(0.2 * s, 0.26 * s, 1.05 * s, C.brown, [bx, 0.5 * s, bz], { seg: 10 })
          .ball(0.9 * s, col, [bx, 1.35 * s, bz], { rough: 0.82 })
          .ball(0.55 * s, '#8be080', [bx + 0.35 * s, 1.6 * s, bz - 0.2 * s], { lo: true, rough: 0.82 });
      }
      // 園内の木の柵（外周東）
      for (let i = 0; i < 6; i++) {
        const fx = 11.0;
        const fz = -5 + i * 2.0;
        k.box(0.22, 0.72, 0.22, '#a9714a', [fx, 0.36, fz], 0.04);
        if (i < 5) k.box(0.12, 0.16, 2.0, '#c98d5b', [fx, 0.48, fz + 1.0], 0.03);
      }
    } else {
      // castle（既存ことことタウンのまま維持）
      k.slab(roundRect(15.6, 15.6, 1.8, ox, oz + 0.5), 0.08, '#efe3c6', 0.04, { rough: 0.9 });
      for (let i = -3; i <= 3; i++) {
        k.cube(0.32, 0.09, 0.32, '#ffd24a', [i * 2.1, 0.09, -6.95]);
        k.cube(0.32, 0.09, 0.32, '#ffd24a', [i * 2.1, 0.09, 7.95]);
      }
      const bushes: readonly (readonly [number, number, number, string])[] = [
        [11.8, -9.8, 1.15, C.leafA], [13.5, -6.5, 0.95, '#6ed374'], [12.4, -1.8, 0.9, C.leafB],
        [12.6, 7.6, 1.0, C.leafA], [10.4, 11.4, 0.85, '#6ed374'],
        [-12.8, -8.8, 1.1, C.leafA], [-11.5, -10.6, 0.9, '#6ed374'],
        [-13.5, 11.2, 0.95, C.leafB], [6.5, -11.5, 1.0, C.leafA], [-3.2, -11.8, 0.9, '#6ed374'],
      ];
      for (const [bx, bz, s, col] of bushes) {
        k.cyl(0.18 * s, 0.24 * s, 0.95 * s, C.brown, [bx, 0.45 * s, bz], { seg: 10 })
          .ball(0.85 * s, col, [bx, 1.25 * s, bz], { rough: 0.82 })
          .ball(0.55 * s, '#8be080', [bx + 0.35 * s, 1.5 * s, bz - 0.2 * s], { lo: true, rough: 0.82 });
      }
      const flowers: readonly (readonly [number, number])[] = [
        [9.5, 9.8], [10.2, 9.2], [9.8, 10.6], [-9.2, 11.0], [-8.4, 11.5], [9.8, -7.8], [-9.8, -7.6],
      ];
      const fCols = [C.pink, C.yellow, C.white, '#a9def5'];
      flowers.forEach(([fx, fz], i) => {
        k.ball(0.14, fCols[i % fCols.length]!, [fx, 0.14, fz], { lo: true });
        k.ball(0.06, C.yellow, [fx, 0.24, fz], { lo: true });
      });
      for (let i = 0; i < 6; i++) {
        const fx = 10.5;
        const fz = -5 + i * 2.0;
        k.box(0.18, 0.65, 0.18, C.white, [fx, 0.32, fz], 0.04);
        if (i < 5) k.box(0.1, 0.14, 2.0, i % 2 === 0 ? C.red : C.yellow, [fx, 0.45, fz + 1.0], 0.03);
      }
    }

    // 搬入道路と車庫ゲート（荷降ろし場〜トラック出入口を結ぶ）
    const [ux, uz] = site.unloadAt;
    const [tx, tz] = site.truckEnter;
    const roadCx = (ux + tx) / 2;
    const roadCz = (uz + tz) / 2;
    const roadW = Math.abs(ux - tx) + 3.2;
    const roadD = Math.abs(uz - tz) + 3.6;
    // 岸壁や舗装と同じ高さに重ねない（ちらつく）
    const roadBaseY = site.theme === 'ship' || site.theme === 'space' ? 0.07 : 0.03;
    k.slab(roundRect(roadW, roadD, 0.7, roadCx, roadCz), 0.07, C.roadEdge, roadBaseY, { rough: 0.8 });
    k.slab(roundRect(roadW - 0.3, roadD - 0.7, 0.55, roadCx, roadCz), 0.08, C.road, roadBaseY + 0.01, { rough: 0.82 });
    const horiz = Math.abs(ux - tx) >= Math.abs(uz - tz);
    if (horiz) {
      const x0 = Math.min(ux, tx) + 0.8, x1 = Math.max(ux, tx) - 0.8;
      for (let x = x0; x <= x1; x += 1.6) k.flat(0.75, 0.14, C.mark, x, roadBaseY + 0.095, roadCz);
    }
    const gx = tx + (tx < 0 ? 0.2 : -0.2);
    const gz = tz;
    k.box(2.0, 2.4, 4.8, '#ffcf3a', [gx, 1.2, gz], 0.14)
      .box(2.15, 0.45, 5.1, '#ff8a65', [gx, 2.45, gz], 0.12)
      .box(0.5, 1.65, 3.4, '#4a5164', [gx + (tx < 0 ? 0.78 : -0.78), 0.82, gz], 0.04);

    // 荷降ろし場（パレット＆安全コーン）
    k.slab(roundRect(3.4, 3.2, 0.4, ux, uz), 0.09, '#f0d8a8', 0.04, { rough: 0.85 });
    k.box(2.5, 0.16, 2.3, '#d99c61', [ux, 0.14, uz], 0.04);
    for (const s of [-0.9, 0, 0.9]) k.box(2.5, 0.06, 0.18, '#b57b43', [ux, 0.25, uz + s], 0.02);
    for (const [cx, cz] of [[ux - 1.6, uz - 1.5], [ux + 1.6, uz - 1.5], [ux + 1.6, uz + 1.5]] as const) {
      k.box(0.46, 0.08, 0.46, C.dark, [cx, 0.12, cz], 0.02)
        .cyl(0.06, 0.19, 0.48, C.orange, [cx, 0.36, cz], { seg: 10 })
        .cyl(0.09, 0.13, 0.11, C.white, [cx, 0.34, cz], { seg: 10 });
    }

    // クレーンのコンクリート台座
    const [kx, kz] = site.craneAt;
    k.box(2.9, 0.36, 2.9, '#c9d0dc', [kx, 0.18, kz], 0.12);
    for (const sx of [-1.0, 1.0]) {
      for (const sz of [-1.0, 1.0]) {
        k.box(0.6, 0.46, 0.6, '#ffcf3a', [kx + sx, 0.24, kz + sz], 0.08);
      }
    }

    return k.build();
  });

/** 建築現場の大きなタワークレーン（旋回・トロリー・フックが動く） */
export const buildSiteCraneModel = (mastH = 10.6) =>
  once(`bsite-crane:${mastH}`, () => {
    const mast = new Kit();
    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.46, 0.46]) {
        mast.box(0.16, mastH, 0.16, C.yellow, [sx, mastH / 2, sz], 0.03);
      }
    }
    for (let y = 0.8; y < mastH; y += 1.2) {
      mast.box(1.06, 0.12, 0.12, C.orange, [0, y, 0.46], 0.02)
        .box(1.06, 0.12, 0.12, C.orange, [0, y, -0.46], 0.02)
        .box(0.12, 0.12, 1.06, C.orange, [0.46, y, 0], 0.02)
        .box(0.12, 0.12, 1.06, C.orange, [-0.46, y, 0], 0.02);
    }
    mast.box(1.3, 0.36, 1.3, C.dark, [0, mastH + 0.15, 0], 0.08);

    // 旋回するアーム (+z 向きに伸びる長さ 17)
    const jib = new Kit();
    // 運転席キャビン
    jib.box(1.4, 1.35, 1.5, C.orange, [0.55, 0.1, 0.4], 0.18)
      .box(1.18, 0.72, 0.6, C.glassDark, [0.55, 0.28, 0.92], 0.1, { glow: 'night', rough: 0.15 })
      .box(1.46, 0.18, 1.56, C.white, [0.55, 0.82, 0.4], 0.06);
    // 前アーム（+z）
    jib.box(0.2, 0.22, 17.5, C.yellow, [-0.36, 0.75, 8.2], 0.04)
      .box(0.2, 0.22, 17.5, C.yellow, [0.36, 0.75, 8.2], 0.04)
      .box(0.22, 0.22, 17.5, C.yellow, [0, 1.65, 8.2], 0.04);
    for (let z = 0.6; z < 17; z += 1.6) {
      jib.box(0.86, 0.12, 0.12, C.orange, [0, 0.75, z], 0.02)
        .box(0.1, 0.96, 0.1, C.orange, [-0.18, 1.2, z], 0.02, { rot: [0, 0, -0.36] })
        .box(0.1, 0.96, 0.1, C.orange, [0.18, 1.2, z], 0.02, { rot: [0, 0, 0.36] });
    }
    // 後ろのおもり
    jib.box(0.95, 0.25, 4.4, C.yellow, [0, 0.75, -2.2], 0.05)
      .box(1.65, 1.05, 1.65, '#8c96a8', [0, 0.95, -3.6], 0.12)
      .box(1.65, 0.28, 1.65, C.red, [0, 1.38, -3.6], 0.06);
    // てっぺんのランプ
    jib.cyl(0.1, 0.3, 1.9, C.yellow, [0, 1.95, 0], { seg: 8 })
      .ball(0.22, C.orange, [0, 3.0, 0], { glow: 'always', lo: true });
    // ワイヤー斜め支持
    jib.cyl(0.04, 0.04, 9.2, C.dark, [0, 2.2, 4.5], { rot: [PI / 2 + 0.14, 0, 0], seg: 6 });
    jib.cyl(0.04, 0.04, 4.1, C.dark, [0, 2.1, -1.9], { rot: [PI / 2 - 0.38, 0, 0], seg: 6 });

    // トロリー
    const trolley = new Kit()
      .box(1.05, 0.28, 1.15, C.red, [0, 0.56, 0], 0.06)
      .cyl(0.2, 0.2, 0.26, C.dark, [0, 0.36, 0], { rot: [0, 0, PI / 2], seg: 10 });

    // フックブロック
    const hook = new Kit()
      .box(0.54, 0.42, 0.42, C.red, [0, 0.25, 0], 0.08)
      .torus(0.16, 0.06, C.metal, [0, -0.02, 0], { arc: 4.5, rot: [0, 0, 2.4] });

    return { mast: mast.build(), jib: jib.build(), trolley: trolley.build(), hook: hook.build() };
  });

/** ブロックを運ぶかわいいフラットベッドトラック（正面 +z） */
export const buildTruckModel = () =>
  once('bsite-truck', () => {
    const k = new Kit();
    // シャーシ
    k.box(1.5, 0.24, 3.9, C.dark, [0, 0.42, 0], 0.07);
    // 荷台
    k.box(1.88, 0.18, 2.55, C.yellow, [0, 0.62, -0.68], 0.06);
    for (const s of [-0.9, 0.9]) k.box(0.08, 0.36, 2.5, C.orange, [s, 0.85, -0.68], 0.03);
    k.box(1.88, 0.36, 0.08, C.orange, [0, 0.85, -1.9], 0.03);
    // 運転席
    k.box(1.66, 0.72, 1.18, C.blue, [0, 0.88, 1.28], 0.18)
      .box(1.48, 0.6, 0.92, C.glassDark, [0, 1.38, 1.22], 0.15, { glow: 'night', rough: 0.12 })
      .box(1.52, 0.14, 0.96, C.white, [0, 1.72, 1.22], 0.06);
    // 笑顔のフロント
    k.box(1.68, 0.2, 0.18, C.white, [0, 0.44, 1.88], 0.07);
    for (const s of [-0.52, 0.52]) {
      k.ball(0.14, C.light, [s, 0.82, 1.88], { glow: 'always', scale: [1, 1, 0.5], lo: true });
    }
    k.torus(0.18, 0.035, C.dark, [0, 0.68, 1.89], { arc: PI, rot: [0, 0, PI] });
    // 屋根の小さなパトライト
    k.capsule(0.12, 0.08, C.orange, [0, 1.86, 1.22], { glow: 'always' });
    return k.build();
  });

/** お城のギミック用ドア（左右の扉） */
export const castleDoorGeo = (w = 0.72, h = 1.18) =>
  once(`bdoor:${w}:${h}`, () => {
    const k = new Kit();
    k.box(w, h, 0.14, '#c98548', [w / 2, h / 2, 0], 0.04)
      .box(w * 0.86, 0.1, 0.18, '#ffd24a', [w / 2, h * 0.3, 0], 0.02)
      .box(w * 0.86, 0.1, 0.18, '#ffd24a', [w / 2, h * 0.72, 0], 0.02)
      .ball(0.08, '#ffd24a', [w * 0.82, h * 0.5, 0.1], { lo: true });
    return k.build();
  });

/** 跳ね橋の板（手前側に下がる） */
export const drawbridgeGeo = () =>
  once('bdrawbridge', () => {
    const k = new Kit();
    k.box(1.9, 0.16, 1.45, '#d99c61', [0, 0.08, 0.72], 0.04);
    for (let i = 0; i < 4; i++) {
      k.box(1.92, 0.06, 0.1, '#a9714a', [0, 0.17, 0.25 + i * 0.34], 0.02);
    }
    for (const s of [-0.9, 0.9]) {
      k.cyl(0.035, 0.035, 1.5, C.dark, [s, 0.5, 0.5], { rot: [0.65, 0, 0], seg: 6 });
    }
    return k.build();
  });

/** はためく旗 */
export const flagGeo = (color: string) =>
  once(`bflag:${color}`, () => {
    const k = new Kit();
    k.cyl(0.035, 0.045, 1.25, '#f5d76e', [0, 0.62, 0], { seg: 8 });
    k.ball(0.08, '#ffcf3a', [0, 1.28, 0], { lo: true });
    k.box(0.68, 0.36, 0.05, color, [0.36, 1.0, 0], 0.02);
    return k.build();
  });

/** 装飾の小さなパレードカート */
export const miniFloatGeo = (color: string) =>
  once(`bfloat:${color}`, () => {
    const k = new Kit();
    k.box(0.76, 0.36, 1.05, color, [0, 0.32, 0], 0.12)
      .box(0.62, 0.22, 0.68, C.white, [0, 0.54, -0.04], 0.08)
      .ball(0.22, C.yellow, [0, 0.82, -0.04], { lo: true });
    for (const sx of [-0.38, 0.38]) {
      for (const sz of [-0.32, 0.32]) {
        k.cyl(0.14, 0.14, 0.12, C.tire, [sx, 0.14, sz], { rot: [0, 0, PI / 2], seg: 10 });
      }
    }
    return k.build();
  });

/** 用地購入前の拡張予定プレート（ネタバレなし・隣の土地を増やせることがひと目で分かる） */
export const unownedLotGeo = (site: BuildSiteLayout) =>
  once(`bsite-unowned:${site.theme}:${site.tray.halfX}:${site.tray.halfZ}:${site.offset[1] < -20 ? 'n' : 'e'}`, () => {
    const k = new Kit();
    const { halfX: X, halfZ: Z, tableY } = site.tray;
    const isNorth = site.offset[1] < -20;
    k.slab(roundRect(X * 2 + 0.4, Z * 2 + 0.4, 3.0), 0.38, '#dce9f2', tableY + 0.12, { bevel: 0.14 });
    k.slab(roundRect(X * 2 - 0.6, Z * 2 - 0.6, 2.5), 0.14, '#e6f2e2', -0.08, { rough: 0.9 });
    // ジョイント部分
    if (isNorth) {
      for (const jx of [-6.0, 0, 6.0]) {
        k.box(1.8, 0.4, 2.4, '#dce9f2', [jx, -0.5, Z + 0.9], 0.1);
      }
    } else {
      for (const jz of [-5.8, 0, 5.8]) {
        k.box(2.4, 0.4, 1.8, '#dce9f2', [-17.4, -0.5, jz], 0.1);
      }
    }
    // 中央の大きな「＋」ブロック目印
    k.cyl(3.2, 3.4, 0.24, '#fffdf6', [0, 0.14, 0], { seg: 28 });
    k.box(3.4, 0.45, 1.05, '#ffcf3a', [0, 0.36, 0], 0.16);
    k.box(1.05, 0.45, 3.4, '#ffcf3a', [0, 0.36, 0], 0.16);
    // まわりのカラフルなガイドコーン
    for (const [cx, cz] of [[-12, -10], [12, -10], [-12, 10], [12, 10]] as const) {
      k.box(0.8, 0.14, 0.8, C.dark, [cx, 0.12, cz], 0.04)
        .cyl(0.1, 0.32, 0.9, C.orange, [cx, 0.56, cz], { seg: 10 })
        .cyl(0.16, 0.22, 0.2, C.white, [cx, 0.5, cz], { seg: 10 });
    }
    return k.build();
  });

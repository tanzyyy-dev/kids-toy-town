import * as THREE from 'three';
import { EDGES, NODE_TRIM, nodeDef, ROAD_HALF, TRAY } from '../config/layout';
import { C } from '../config/palette';
import { RAIL_PATH } from '../systems/traffic/train';
import { Kit, once, roundRect } from './kit';

const PI = Math.PI;
/** 道路の表面の高さ。車と動物はこの上に乗る */
export const ROAD_Y = 0.12;

function ring(inner: number, outer: number): THREE.Shape {
  const s = roundRect(28 + outer * 2, 22 + outer * 2, 2.4 + (outer - ROAD_HALF));
  s.holes.push(roundRect(28 - inner * 2, 22 - inner * 2, 1));
  return s;
}
const rect = (x0: number, z0: number, x1: number, z1: number, r = 0.02) => roundRect(x1 - x0, z1 - z0, r, (x0 + x1) / 2, (z0 + z1) / 2);

/** トレイ・道路・白線・線路など、動かない地面をひとまとめにする */
export const groundModel = () => once('ground', () => {
  const k = new Kit();
  const { halfX: X, halfZ: Z, tableY } = TRAY;
  // トレイ：白いふちの、まるい台
  k.slab(roundRect(X * 2 + 0.9, Z * 2 + 0.9, 3.6), 0.5, C.trayBand, tableY, { bevel: 0.16 });
  k.slab(roundRect(X * 2 + 1.5, Z * 2 + 1.5, 3.9), 0.62, C.tray, tableY + 0.42, { bevel: 0.2 });
  k.slab(roundRect(X * 2, Z * 2, 3.2), 0.16, C.grass, -0.16 + 0.06, { rough: 0.85 });

  // 歩道 → 道路
  const curb = ROAD_HALF + 0.3;
  const walk = { rough: 0.75 }, asphalt = { rough: 0.82 };
  k.slab(ring(curb, curb), 0.06, C.roadEdge, 0.035, walk).slab(ring(ROAD_HALF, ROAD_HALF), 0.06, C.road, ROAD_Y - 0.06, asphalt);
  for (const [half, y, c, o] of [[curb, 0.035, C.roadEdge, walk], [ROAD_HALF, ROAD_Y - 0.06, C.road, asphalt]] as const) {
    k.slab(rect(-14, -half, 14, half), 0.06, c, y, o).slab(rect(-half, -11, half, 11), 0.06, c, y, o);
    k.slab(rect(14, -half, X + 0.1, half), 0.06, c, y, o).slab(rect(-X - 0.1, -half, -14, half), 0.06, c, y, o);
  }
  const L = ROAD_Y + 0.004;
  // 中央の破線・停止線・横断歩道
  for (const [a, b] of EDGES) {
    const A = nodeDef(a), B = nodeDef(b);
    const horizontal = A.z === B.z;
    const len = Math.abs(horizontal ? B.x - A.x : B.z - A.z);
    const dir = Math.sign(horizontal ? B.x - A.x : B.z - A.z);
    for (let d = NODE_TRIM + 1; d < len - NODE_TRIM - 0.6; d += 1.5) {
      const p = horizontal ? [A.x + dir * d, A.z] : [A.x, A.z + dir * d];
      if (Math.abs(p[0]!) < X) k.flat(horizontal ? 0.8 : 0.13, horizontal ? 0.13 : 0.8, C.mark, p[0]!, L, p[1]!);
    }
    for (const [n, m, s] of [[A, B, dir], [B, A, -dir]] as const) {
      if (!n.signal) continue;
      void m;
      for (let i = 0; i < 6; i++) {
        const off = -1.55 + i * 0.62;
        if (horizontal) k.flat(0.75, 0.32, C.mark, n.x + s * 2.2, L, n.z + off); else k.flat(0.32, 0.75, C.mark, n.x + off, L, n.z + s * 2.2);
      }
    }
  }
  // 線路
  const n = Math.round(RAIL_PATH.length / 0.62);
  for (let i = 0; i < n; i++) {
    const p = RAIL_PATH.sample((i / n) * RAIL_PATH.length);
    const r: [number, number, number] = [0, p.heading, 0];
    const road = Math.abs(p.z) < ROAD_HALF + 0.2 && Math.abs(p.x) > 20;
    if (!road) k.cube(1.75, 0.1, 0.34, C.railTie, [p.x, 0.1, p.z], { rot: r });
    for (const s of [1, -1]) k.cube(0.15, 0.1, 0.68, C.rail, [p.x + Math.cos(p.heading) * s * 0.46, road ? 0.1 : 0.18, p.z - Math.sin(p.heading) * s * 0.46], { rot: r });
  }

  // 駐車場
  k.slab(rect(3.6, -6, 11.9, -2.2, 0.3), 0.05, '#8b95a8', 0.04, asphalt);
  for (const x of [4, 6.4, 8.8, 11.4]) k.flat(0.1, 2.9, C.mark, x, 0.095, -4.3);
  for (const x of [5.2, 7.6, 10]) k.cube(0.9, 0.13, 0.2, C.yellow, [x, 0.14, -5.7]);
  // 消防署の前庭
  k.slab(rect(-10.6, -4, -3.4, -2.1, 0.1), 0.05, '#c9ced8', 0.04, asphalt);
  // 工事現場
  k.slab(rect(2.6, 2.6, 12, 8.8, 0.5), 0.06, C.dirt, 0.03, { rough: 0.95 });
  for (const [x, z, r] of [[5.4, 6.8, 0.9], [8.6, 5.4, 0.7], [4, 7.8, 0.5]] as const) k.cyl(r, r, 0.012, C.dirtDark, [x, 0.094, z], { seg: 18, rough: 0.95 });
  for (let i = 0; i < 9; i++) k.box(0.9, 0.34, 0.12, i % 2 ? C.white : C.orange, [3.1 + i * 1.02, 0.42, 8.75], 0.05).cube(0.1, 0.5, 0.14, C.dark, [3.1 + i * 1.02, 0.26, 8.75]);
  for (let i = 0; i < 5; i++) k.box(0.12, 0.34, 0.9, i % 2 ? C.white : C.orange, [11.95, 0.42, 3.9 + i * 1.02], 0.05).cube(0.14, 0.5, 0.1, C.dark, [11.95, 0.26, 3.9 + i * 1.02]);
  k.ball(0.95, C.dirt, [3.6, 0.1, 7.3], { scale: [1, 0.85, 0.9], rough: 0.95 }).ball(0.6, C.dirtDark, [4.4, 0.1, 7.8], { scale: [1, 0.75, 1], rough: 0.95 });
  for (const [x, z] of [[3, 3.1], [6.6, 3.1], [11.4, 2.95]] as const) k.box(0.44, 0.06, 0.44, C.orange, [x, 0.12, z], 0.02).cyl(0.04, 0.17, 0.5, C.orange, [x, 0.36, z], { seg: 14 }).cyl(0.09, 0.125, 0.14, C.white, [x, 0.38, z], { seg: 14 });

  // 公園
  k.slab(rect(-11.9, 2.4, -2.4, 8.8, 0.9), 0.05, '#9bd877', 0.03, { rough: 0.9 });
  k.cyl(1.9, 1.9, 0.04, C.sand, [-7, 0.09, 5.2], { seg: 32, rough: 0.9 });
  k.slab(rect(-7.6, 2.3, -6.4, 8.9), 0.02, C.sand, 0.085, { rough: 0.9 }).slab(rect(-11.6, 4.7, -2.4, 5.7), 0.02, C.sand, 0.085, { rough: 0.9 });
  k.cyl(1.25, 1.25, 0.03, '#ffd9a0', [-3.9, 0.1, 7.2], { seg: 26, rough: 0.9 });
  const bench = (x: number, z: number, ry: number) => k.kit(new Kit().box(1.2, 0.1, 0.4, C.wood, [0, 0.4, 0], 0.04).box(1.2, 0.34, 0.1, C.wood, [0, 0.64, -0.18], 0.04).cube(0.1, 0.36, 0.34, C.navy, [0.45, 0.2, 0]).cube(0.1, 0.36, 0.34, C.navy, [-0.45, 0.2, 0]), { at: [x, 0.06, z], rot: [0, ry, 0] });
  bench(-9.4, 3, 0); bench(-16.9, 1, PI / 2);
  const flowers = (x: number, z: number, w: number, d: number, cols: string[]) => {
    k.box(w, 0.2, d, '#c98d5b', [x, 0.13, z], 0.08).box(w - 0.16, 0.12, d - 0.16, C.leafB, [x, 0.2, z], 0.05, { rough: 0.9 });
    for (let a = 0; a * 0.36 < w - 0.3; a++) for (let b = 0; b * 0.36 < d - 0.2; b++) {
      const c = cols[(a + b) % cols.length]!, fx = x - w / 2 + 0.24 + a * 0.36, fz = z - d / 2 + 0.2 + b * 0.36;
      k.ball(0.11, c, [fx, 0.34 + ((a * 7 + b * 3) % 3) * 0.03, fz], { lo: true }).ball(0.045, C.yellow, [fx, 0.43 + ((a * 7 + b * 3) % 3) * 0.03, fz + 0.03], { lo: true });
    }
  };
  flowers(-9.6, 8.2, 2.2, 0.7, [C.red, C.white, C.pink]); flowers(17.3, -5.2, 1.3, 1.5, [C.pink, C.white, C.yellow]);
  flowers(-8.2, 15.6, 2.4, 1.1, [C.red, C.yellow, C.white]); flowers(-17, 7.8, 0.9, 1.2, [C.purple, C.white, C.pink]); flowers(8, -13.9, 1.5, 0.8, [C.orange, C.white, C.red]);

  // 池
  k.cyl(2.15, 2.2, 0.12, C.sand, [17.3, 0.09, 9.1], { seg: 36, scale: [1, 1, 1.15], rough: 0.9 }).cyl(1.85, 1.85, 0.05, C.water, [17.3, 0.14, 9.1], { seg: 36, scale: [1, 1, 1.15], rough: 0.06 });
  for (const [x, z, r] of [[15.7, 10.9, 0.28], [18.8, 7.2, 0.33], [19.1, 10.4, 0.24], [15.6, 7.6, 0.22]] as const) k.ball(r, '#c4cbd6', [x, 0.14, z], { lo: true, scale: [1.2, 0.7, 1] });
  for (const [x, z] of [[18.4, 10.5], [16.2, 9.9]] as const) k.cyl(0.26, 0.26, 0.03, C.leafB, [x, 0.18, z], { seg: 14 }).ball(0.1, C.pink, [x + 0.05, 0.24, z], { lo: true });
  // 丸い植え込みと、芝生の草花
  const bush: readonly (readonly [number, number, number])[] = [[-3.2, -13.9, 0.36], [3.3, -15.9, 0.34], [16.6, -12.4, 0.4], [-16.5, -10.4, 0.34], [-16.6, 12.8, 0.4], [-1.9, 16.2, 0.36], [-11.6, 13.5, 0.34], [-5, 16.8, 0.4], [16.5, 2.9, 0.3], [17.8, 2.8, 0.36], [-16.4, -5, 0.3]];
  for (const [x, z, r] of bush) k.ball(r, C.leafA, [x, r * 0.8, z], { rough: 0.8 }).ball(r * 0.75, '#74d171', [x + r * 0.8, r * 0.6, z + r * 0.3], { lo: true, rough: 0.8 });
  for (let i = 0; i < 90; i++) {
    // 決まった並びの「でたらめ」。毎回同じ絵になる
    const a = (i * 137.508 * PI) / 180, x = Math.cos(a) * (18.2 + ((i * 7) % 11) * 0.16), z = Math.sin(a) * (15 + ((i * 5) % 9) * 0.2);
    if (Math.abs(z) < 3 || Math.hypot(x - 17.3, z - 9.1) < 3 || (x > 3 && x < 14 && z > 12.5) || (Math.abs(x) < 16.3 && Math.abs(z) < 13.2)) continue;
    const c = [C.white, C.yellow, C.pink, '#b7ecff'][i % 4]!;
    k.ball(0.085, c, [x, 0.14, z], { lo: true });
  }
  // ホームの下の道
  k.slab(rect(16.3, -9.2, 18.5, -2.3, 0.1), 0.03, C.sand, 0.04, { rough: 0.9 });
  return k.build();
});

export const treeModel = (type: 0 | 1) => once(`tree${type}`, () => {
  const k = new Kit();
  k.cyl(0.15, 0.2, 0.95, C.brown, [0, 0.46, 0], { seg: 12, rough: 0.7 });
  if (type === 0) {
    k.ball(0.95, C.leafA, [0, 1.75, 0], { rough: 0.6 }).ball(0.62, '#6fd06b', [0.48, 2.12, 0.28], { rough: 0.6 }).ball(0.55, '#4fb35a', [-0.56, 1.6, 0.3], { rough: 0.6 }).ball(0.5, '#7ad873', [-0.1, 2.5, 0.05], { rough: 0.6 });
    for (const [x, y, z] of [[0.5, 1.6, 0.78], [-0.28, 2.1, 0.82], [0.95, 1.95, 0.35], [-0.75, 1.5, 0.75]] as const) k.ball(0.13, C.red, [x, y, z], { lo: true });
  } else {
    k.cyl(0.3, 1, 0.95, C.leafB, [0, 1.25, 0], { seg: 18, rough: 0.6 }).cyl(0.2, 0.8, 0.85, '#48b77e', [0, 1.85, 0], { seg: 18, rough: 0.6 }).cyl(0.03, 0.58, 0.85, '#54c48a', [0, 2.45, 0], { seg: 18, rough: 0.6 });
  }
  return k.build();
});

/** 机の上に置いてある、ほかのおもちゃ */
export const tableToys = () => once('tableToys', () => {
  const k = new Kit();
  const y = TRAY.tableY;
  const block = (x: number, z: number, s: number, c: string, dot: string, ry: number, up = 0) => {
    const b = new Kit().box(s, s, s, c, [0, s / 2, 0], s * 0.12);
    b.cyl(s * 0.3, s * 0.3, 0.06, dot, [0, s + 0.005, 0], { seg: 24 }).cyl(s * 0.3, s * 0.3, 0.06, dot, [0, s / 2, s / 2 + 0.005], { rot: [PI / 2, 0, 0], seg: 24 }).cyl(s * 0.3, s * 0.3, 0.06, dot, [s / 2 + 0.005, s / 2, 0], { rot: [0, 0, PI / 2], seg: 24 });
    k.kit(b, { at: [x, y + up, z], rot: [0, ry, 0] });
  };
  // 奥の積み木
  block(-30, -22, 4, C.blue, C.white, 0.3); block(-25.4, -25.4, 4, C.yellow, C.red, -0.2); block(-28.2, -23.6, 3.4, C.red, C.yellow, 0.1, 4);
  block(31, -17, 3.6, C.green, C.white, 0.5); block(8, -29, 3.4, C.pink, C.white, 0.25); block(12.2, -29.6, 3.4, C.purple, C.yellow, -0.15);
  // 輪投げ
  k.cyl(2, 2.2, 0.5, C.wood, [-36, y + 0.25, 2], { seg: 30 }).cyl(0.3, 0.36, 4.6, C.wood, [-36, y + 2.4, 2]);
  [[1.7, C.red], [1.5, C.orange], [1.3, C.yellow], [1.1, C.green], [0.9, C.blue]].forEach(([r, c], i) => k.torus(r as number, 0.42, c as string, [-36, y + 0.95 + i * 0.78, 2], { rot: [PI / 2, 0, 0] }));
  // クレヨン
  const crayon = (x: number, z: number, ry: number, c: string) => k.kit(new Kit().cyl(0.6, 0.6, 5, c, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 20 }).cyl(0.62, 0.62, 3.2, C.white, [0, 0, -0.2], { rot: [PI / 2, 0, 0], seg: 20 }).cyl(0.18, 0.56, 1, c, [0, 0, 3], { rot: [PI / 2, 0, 0], seg: 20 }), { at: [x, y + 0.62, z], rot: [0, ry, 0] });
  crayon(-13, 27, 1.2, C.blue); crayon(-17.4, 29.4, 1.75, C.orange); crayon(33, 12, 0.35, C.red); crayon(35.6, 9, 0.1, C.green);
  // ボール
  k.ball(2.3, C.white, [14, y + 2.2, 28.4]).torus(2.28, 0.14, C.red, [14, y + 2.2, 28.4], { rot: [0.5, 0.4, 0] }).torus(2.28, 0.14, C.blue, [14, y + 2.2, 28.4], { rot: [0.5, 1.5, 0.4] }).torus(2.28, 0.14, C.yellow, [14, y + 2.2, 28.4], { rot: [1.7, 0.3, 0] });
  return k.build();
});
export const gateModel = () => once('gate', () => ({
  post: new Kit().cyl(0.16, 0.2, 0.2, C.dark, [0, 0.1, 0]).cyl(0.08, 0.08, 1.7, C.yellow, [0, 0.95, 0]).box(0.6, 0.16, 0.08, C.yellow, [0, 1.7, 0], 0.03, { rot: [0, 0, 0.7] }).box(0.6, 0.16, 0.08, C.dark, [0, 1.7, 0], 0.03, { rot: [0, 0, -0.7] }).build(),
  arm: (() => { const k = new Kit(); for (let i = 0; i < 6; i++) k.box(0.11, 0.11, 0.34, i % 2 ? C.white : C.red, [0, 0, 0.17 + i * 0.34], 0.03); return k.build(); })(),
}));

/** 倒れたものの上に浮かぶ「なおせるよ」の目印（レンチ） */
export const fixMarker = () => once('fixMarker', () => {
  const k = new Kit();
  k.cyl(0.78, 0.78, 0.2, C.white, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 28 }).cyl(0.66, 0.66, 0.24, C.yellow, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 28 });
  const w = new Kit().box(0.2, 0.62, 0.14, C.navy, [0, -0.08, 0], 0.06).torus(0.2, 0.085, C.navy, [0, 0.34, 0], { arc: 4.4, rot: [0, 0, PI / 2 + 0.94] }).ball(0.13, C.navy, [0, -0.4, 0], { scale: [1, 1, 0.6] });
  k.kit(w, { at: [0.02, 0, 0.14], rot: [0, 0, -0.6] });
  return k.build();
});

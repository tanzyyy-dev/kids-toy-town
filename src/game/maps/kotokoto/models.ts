import * as THREE from 'three';
import { C } from '../../config/palette';
import { EDGES, NODE_TRIM, nodeDef, ROAD_HALF, TRAY } from '../../config/layout';
import { door, shrub, windowUnit } from '../../models/buildings';
import { apron, type Draw, flag, heart, PAD, star } from '../../models/facilities';
import { Kit, once, roundRect, type Opt } from '../../models/kit';
import { ROAD_Y } from '../../models/scenery';
import { RAIL_PATH } from '../../systems/traffic/train';

/** ことことタウンだけで使う模型：地面、公園、電車、施設 */
const PI = Math.PI;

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

  // 公園（南の帯）
  k.slab(rect(-13.4, 13.4, -2, 17.2, 0.9), 0.05, '#9bd877', 0.03, { rough: 0.9 });
  k.cyl(1.75, 1.75, 0.04, C.sand, [-8.2, 0.09, 15.4], { seg: 32, rough: 0.9 });
  k.slab(rect(-12.9, 14.9, -2.4, 15.9, 0.3), 0.02, C.sand, 0.085, { rough: 0.9 });
  k.cyl(1.25, 1.25, 0.03, '#ffd9a0', [-11.3, 0.1, 15.5], { seg: 26, rough: 0.9 });
  const bench = (x: number, z: number, ry: number) => k.kit(new Kit().box(1.2, 0.1, 0.4, C.wood, [0, 0.4, 0], 0.04).box(1.2, 0.34, 0.1, C.wood, [0, 0.64, -0.18], 0.04).cube(0.1, 0.36, 0.34, C.navy, [0.45, 0.2, 0]).cube(0.1, 0.36, 0.34, C.navy, [-0.45, 0.2, 0]), { at: [x, 0.06, z], rot: [0, ry, 0] });
  bench(-6.6, 16.7, 0); bench(-16.9, 1, PI / 2);
  const flowers = (x: number, z: number, w: number, d: number, cols: string[]) => {
    k.box(w, 0.2, d, '#c98d5b', [x, 0.13, z], 0.08).box(w - 0.16, 0.12, d - 0.16, C.leafB, [x, 0.2, z], 0.05, { rough: 0.9 });
    for (let a = 0; a * 0.36 < w - 0.3; a++) for (let b = 0; b * 0.36 < d - 0.2; b++) {
      const c = cols[(a + b) % cols.length]!, fx = x - w / 2 + 0.24 + a * 0.36, fz = z - d / 2 + 0.2 + b * 0.36;
      k.ball(0.11, c, [fx, 0.34 + ((a * 7 + b * 3) % 3) * 0.03, fz], { lo: true }).ball(0.045, C.yellow, [fx, 0.43 + ((a * 7 + b * 3) % 3) * 0.03, fz + 0.03], { lo: true });
    }
  };
  flowers(17.3, -5.2, 1.3, 1.5, [C.pink, C.white, C.yellow]);
  flowers(-9.4, 16.8, 2, 0.6, [C.red, C.yellow, C.white]); flowers(-17, 7.8, 0.9, 1.2, [C.purple, C.white, C.pink]); flowers(8, -13.9, 1.5, 0.8, [C.orange, C.white, C.red]);

  // 池
  k.cyl(2.15, 2.2, 0.12, C.sand, [17.3, 0.09, 9.1], { seg: 36, scale: [1, 1, 1.15], rough: 0.9 }).cyl(1.85, 1.85, 0.05, C.water, [17.3, 0.14, 9.1], { seg: 36, scale: [1, 1, 1.15], rough: 0.06 });
  for (const [x, z, r] of [[15.7, 10.9, 0.28], [18.8, 7.2, 0.33], [19.1, 10.4, 0.24], [15.6, 7.6, 0.22]] as const) k.ball(r, '#c4cbd6', [x, 0.14, z], { lo: true, scale: [1.2, 0.7, 1] });
  for (const [x, z] of [[18.4, 10.5], [16.2, 9.9]] as const) k.cyl(0.26, 0.26, 0.03, C.leafB, [x, 0.18, z], { seg: 14 }).ball(0.1, C.pink, [x + 0.05, 0.24, z], { lo: true });
  // 丸い植え込みと、芝生の草花
  const bush: readonly (readonly [number, number, number])[] = [[-3.2, -13.9, 0.36], [3.3, -15.9, 0.34], [16.6, -12.4, 0.4], [-16.5, -10.4, 0.34], [-16.6, 12.8, 0.4], [-1.9, 16.2, 0.36], [16.5, 2.9, 0.3], [17.8, 2.8, 0.36], [-16.4, -5, 0.3]];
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

export const gateModel = () => once('gate', () => ({
  post: new Kit().cyl(0.16, 0.2, 0.2, C.dark, [0, 0.1, 0]).cyl(0.08, 0.08, 1.7, C.yellow, [0, 0.95, 0]).box(0.6, 0.16, 0.08, C.yellow, [0, 1.7, 0], 0.03, { rot: [0, 0, 0.7] }).box(0.6, 0.16, 0.08, C.dark, [0, 1.7, 0], 0.03, { rot: [0, 0, -0.7] }).build(),
  arm: (() => { const k = new Kit(); for (let i = 0; i < 6; i++) k.box(0.11, 0.11, 0.34, i % 2 ? C.white : C.red, [0, 0, 0.17 + i * 0.34], 0.03); return k.build(); })(),
}));

/** ガソリンスタンド。中心は給油レーンのすぐ北側 */
export const gasModel = () => once('gas', () => {
  const k = new Kit();
  k.box(8.6, 0.06, 3.8, '#dfe3ea', [0.2, 0.03, 0.55], 0.02, { rough: 0.8 });
  k.box(4.6, 0.18, 0.9, C.white, [0, 0.11, -0.55], 0.08);
  for (const x of [-1.7, 1.7]) k.cyl(0.12, 0.12, 3, C.white, [x, 1.6, -0.75]);
  k.box(5.4, 0.36, 2, C.blue, [0, 3.15, -0.35], 0.16).box(5.5, 0.14, 2.1, C.white, [0, 3.02, -0.35], 0.06).box(5.46, 0.08, 2.06, C.yellow, [0, 3.2, -0.35], 0.03);
  // 給油機
  for (const x of [-0.75, 0.75]) {
    k.box(0.66, 1.25, 0.5, x < 0 ? C.red : C.green, [x, 0.82, -0.55], 0.13).box(0.48, 0.34, 0.06, C.white, [x, 1.14, -0.29], 0.04).box(0.38, 0.2, 0.06, '#bff0d0', [x, 1.15, -0.27], 0.02, { glow: 'always' });
    k.torus(0.24, 0.04, C.dark, [x + 0.4, 0.72, -0.5], { arc: PI, rot: [0, 0, -PI / 2] }).box(0.1, 0.24, 0.14, C.dark, [x + 0.38, 1.02, -0.5], 0.03);
    k.ball(0.07, C.light, [x, 2.94, 0.1], { glow: 'always', lo: true, scale: [3, 0.6, 1.6] });
  }
  // 売店
  k.box(2.3, 1.9, 2.1, '#fff6e6', [5.2, 1, 0.3], 0.12).box(2.46, 0.24, 2.26, C.blue, [5.2, 2, 0.3], 0.1).box(2.5, 0.08, 2.3, C.yellow, [5.2, 1.86, 0.3], 0.03);
  door(k, 4.7, 1.36, C.blue, 0.6); windowUnit(k, 5.65, 1.1, 1.36, 0.7, 0.64); windowUnit(k, 6.35, 1.1, 0.2, 1, 0.64, C.white, PI / 2);
  // 屋根の大きなしずく
  k.ball(0.42, C.yellow, [0, 3.7, -0.35], { scale: [1, 1, 0.7] }).cyl(0, 0.36, 0.66, C.yellow, [0, 4.14, -0.35], { seg: 18, scale: [1, 1, 0.7] });
  for (const s of [1, -1]) k.ball(0.055, C.dark, [s * 0.14, 3.76, -0.05], { lo: true });
  k.torus(0.09, 0.025, C.dark, [0, 3.66, -0.05], { arc: PI, rot: [0, 0, PI] });
  // 積んだタイヤ
  for (let i = 0; i < 3; i++) k.torus(0.22, 0.1, C.tire, [3.75, 0.16 + i * 0.2, -0.5], { rot: [PI / 2, 0, 0], rough: 0.8 });
  return k.build();
});

/** 大型タワークレーン */
export const towerCraneModel = () => once('tower', () => {
  const mast = new Kit();
  mast.box(1.7, 0.36, 1.7, '#cfd6e2', [0, 0.18, 0], 0.1);
  const H = 7.2;
  for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) mast.box(0.13, H, 0.13, C.yellow, [x, H / 2 + 0.2, z], 0.04);
  for (let y = 0.7; y < H; y += 0.72) {
    for (const z of [-0.36, 0.36]) mast.box(0.95, 0.07, 0.07, C.yellow, [0, y + 0.36, z], 0.02, { rot: [0, 0, 0.75] });
    for (const x of [-0.36, 0.36]) mast.box(0.07, 0.07, 0.95, C.yellow, [x, y + 0.36, 0], 0.02, { rot: [0.75, 0, 0] });
    mast.box(0.8, 0.07, 0.8, C.yellow, [0, y, 0], 0.02);
  }
  const jib = new Kit();
  jib.cyl(0.6, 0.6, 0.22, C.dark, [0, 0, 0]).box(0.8, 0.86, 0.9, C.white, [0.42, 0.44, 0.34], 0.14).box(0.62, 0.46, 0.06, C.glassDark, [0.42, 0.56, 0.8], 0.04, { glow: 'night', rough: 0.12 });
  for (const s of [1, -1]) jib.box(0.11, 0.11, 8.2, C.yellow, [s * 0.24, 0.5, 2], 0.04);
  jib.box(0.11, 0.11, 6, C.yellow, [0, 1.05, 3], 0.04).cyl(0.05, 0.36, 1.9, C.yellow, [0, 1.5, 0], { seg: 4 }).ball(0.13, C.red, [0, 2.5, 0], { glow: 'always', lo: true });
  for (let z = 0.3; z < 6; z += 0.5) for (const s of [1, -1]) jib.box(0.06, 0.72, 0.06, C.yellow, [s * 0.12, 0.76, z], 0.02, { rot: [0.5 * (Math.round(z * 2) % 2 ? 1 : -1), 0, s * 0.38] });
  jib.box(1, 0.9, 0.8, '#9aa6ba', [0, 0.1, -1.8], 0.12).box(1.02, 0.14, 0.82, C.red, [0, 0.2, -1.8], 0.05);
  jib.cyl(0.025, 0.025, 4.4, C.dark, [0, 1.78, 2.1], { rot: [PI / 2 + 0.31, 0, 0], seg: 5 }).cyl(0.025, 0.025, 2.4, C.dark, [0, 1.6, -0.95], { rot: [PI / 2 - 0.85, 0, 0], seg: 5 });
  const hook = new Kit().box(0.4, 0.16, 0.4, C.dark, [0, 0, 0], 0.05).cyl(0.02, 0.02, 1, C.dark, [0, -0.5, 0], { seg: 5 });
  const load = new Kit().box(0.26, 0.2, 0.26, C.red, [0, 0.1, 0], 0.06);
  for (const [y, w] of [[-0.3, 1.5], [-0.14, 1.5]] as const) for (const z of [-0.14, 0.14]) load.box(w, 0.13, 0.24, C.wood, [0, y, z], 0.04);
  return { mast: mast.build(), jib: jib.build(), hook: hook.build(), load: load.build() };
});

// ───────── 公園 ─────────
export const playBase = () => once('playBase', () => {
  // すべり台とブランコの柱
  const k = new Kit();
  k.box(0.9, 0.12, 0.9, C.yellow, [0, 1.3, 0], 0.05);
  for (const x of [-0.38, 0.38]) for (const z of [-0.38, 0.38]) k.cyl(0.06, 0.06, 2, C.red, [x, 1, z], { seg: 10 });
  k.cyl(0.02, 0.86, 0.6, C.red, [0, 2.25, 0], { seg: 4, rot: [0, PI / 4, 0] });
  k.box(0.62, 0.08, 1.9, C.blue, [0, 0.74, 1.16], 0.04, { rot: [0.72, 0, 0] });
  for (const s of [1, -1]) k.box(0.08, 0.24, 1.96, '#2f86cf', [s * 0.32, 0.82, 1.16], 0.04, { rot: [0.72, 0, 0] });
  for (let i = 0; i < 4; i++) k.box(0.6, 0.06, 0.08, C.white, [0, 0.25 + i * 0.28, -0.5 - (3 - i) * 0.05], 0.02);
  return k.build();
});
export const swingModel = () => once('swing', () => {
  const frame = new Kit();
  for (const s of [1, -1]) for (const z of [1, -1]) frame.cyl(0.06, 0.06, 1.9, C.green, [s * 1.0, 0.9, z * 0.36], { rot: [-z * 0.38, 0, 0], seg: 10 });
  frame.cyl(0.07, 0.07, 2.2, C.green, [0, 1.78, 0], { rot: [0, 0, PI / 2], seg: 10 });
  const seat = new Kit();
  for (const s of [1, -1]) seat.cyl(0.02, 0.02, 1.3, C.dark, [s * 0.2, -0.65, 0], { seg: 5 });
  seat.box(0.5, 0.08, 0.26, C.orange, [0, -1.3, 0], 0.03);
  return { frame: frame.build(), seat: seat.build() };
});
export const fountainModel = () => once('fountain', () => new Kit()
  .cyl(1.25, 1.35, 0.4, C.white, [0, 0.2, 0], { seg: 30 }).cyl(1.06, 1.06, 0.06, C.water, [0, 0.4, 0], { seg: 30, rough: 0.08 })
  .cyl(0.16, 0.26, 0.8, C.white, [0, 0.7, 0]).cyl(0.62, 0.3, 0.2, C.white, [0, 1.06, 0], { seg: 24 }).cyl(0.52, 0.52, 0.04, C.water, [0, 1.17, 0], { seg: 24, rough: 0.08 }).ball(0.15, C.yellow, [0, 1.3, 0]).build());
/** おしろの遊具（パワーアップ） */
export const castleModel = () => once('castle', () => {
  const k = new Kit();
  k.box(2, 0.14, 1.4, C.sand, [0, 0.07, 0], 0.05);
  const tower = (x: number, z: number, h: number, c: string, roof: string) => {
    k.cyl(0.42, 0.46, h, c, [x, h / 2, z], { seg: 20 }).cyl(0.02, 0.62, 0.8, roof, [x, h + 0.4, z], { seg: 20 }).cyl(0.02, 0.02, 0.4, C.white, [x, h + 0.95, z], { seg: 5 }).box(0.3, 0.18, 0.03, C.yellow, [x + 0.15, h + 1.05, z], 0.01);
    k.cyl(0.14, 0.14, 0.06, C.navy, [x, h * 0.62, z + 0.43], { rot: [PI / 2, 0, 0] });
  };
  tower(-0.95, 0, 1.9, '#ffe1ec', C.purple); tower(0.95, 0, 1.9, '#ffe1ec', C.purple); tower(0, -0.3, 2.6, '#fff4d8', C.pink);
  k.box(1.6, 1, 0.5, '#fff4d8', [0, 0.6, 0.02], 0.08);
  for (let i = 0; i < 5; i++) k.box(0.2, 0.2, 0.5, '#fff4d8', [-0.64 + i * 0.32, 1.18, 0.02], 0.05);
  k.cyl(0.3, 0.3, 0.1, C.navy, [0, 0.5, 0.26], { rot: [PI / 2, 0, 0] }).box(0.6, 0.5, 0.1, C.navy, [0, 0.3, 0.26], 0.02);
  // ぐるぐるすべり台
  for (let i = 0; i < 12; i++) { const a = i * 0.36 - 0.5; k.box(0.46, 0.08, 0.36, C.orange, [1.45 + Math.cos(a) * 0.5, 1.45 - i * 0.12, 0.35 + Math.sin(a) * 0.5], 0.03, { rot: [0.22, -a, 0] }); }
  return k.build();
});
export const ferrisModel = () => once('ferris', () => {
  const R = 2.75;
  const stand = new Kit().box(3, 0.26, 2, C.white, [0, 0.13, 0], 0.1).box(2.6, 0.12, 1.6, C.pink, [0, 0.3, 0], 0.05);
  for (const z of [0.66, -0.66]) for (const s of [1, -1]) stand.box(0.2, 4, 0.16, C.white, [s * 0.72, 2.2, z], 0.07, { rot: [0, 0, s * 0.37] });
  const wheel = new Kit().cyl(0.36, 0.36, 1.6, C.yellow, [0, 0, 0], { rot: [PI / 2, 0, 0] });
  for (const z of [0.42, -0.42]) {
    wheel.torus(R, 0.075, C.white, [0, 0, z]).torus(R * 0.62, 0.05, C.pink, [0, 0, z]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; wheel.box(0.08, R, 0.08, '#ffc2d6', [Math.cos(a) * R / 2, Math.sin(a) * R / 2, z], 0.03, { rot: [0, 0, a - PI / 2] }).ball(0.1, C.light, [Math.cos(a + 0.39) * R, Math.sin(a + 0.39) * R, z], { glow: 'always', lo: true }); }
  }
  wheel.cyl(0.5, 0.5, 0.1, C.yellow, [0, 0, 0.82], { rot: [PI / 2, 0, 0] });
  for (const s of [1, -1]) wheel.ball(0.07, C.dark, [s * 0.16, 0.08, 0.88], { lo: true });
  wheel.torus(0.14, 0.035, C.dark, [0, 0, 0.88], { arc: PI, rot: [0, 0, PI] });
  const gondola = (c: string) => new Kit().cyl(0.03, 0.03, 0.4, C.white, [0, -0.2, 0], { seg: 6 }).box(0.76, 0.3, 0.72, c, [0, -0.86, 0], 0.13).cyl(0.1, 0.5, 0.26, c, [0, -0.42, 0], { seg: 16 })
    .box(0.66, 0.3, 0.62, C.glass, [0, -0.62, 0], 0.08, { glow: 'night', rough: 0.12 }).build();
  return { R, stand: stand.build(), wheel: wheel.build(), gondolas: [C.red, C.orange, C.yellow, C.green, C.blue, C.purple, C.pink, C.white].map(gondola) };
});

export const stationPlatform = () => once('platform', () => {
  const k = new Kit();
  // 線路ぞい（南北）に長いホーム。正面は +x（線路側）
  k.box(1.9, 0.5, 6.4, '#e9e2d4', [0, 0.25, 0], 0.08).box(0.18, 0.04, 6.2, C.yellow, [0.72, 0.51, 0], 0.01);
  for (const z of [-2, 2]) k.cyl(0.09, 0.09, 2, C.white, [-0.3, 1.4, z]);
  k.box(1.7, 0.18, 5, '#3fae8c', [-0.15, 2.45, 0], 0.08).box(1.74, 0.08, 5.04, C.white, [-0.15, 2.36, 0], 0.03);
  k.box(0.14, 0.5, 1.4, C.white, [-0.3, 1.95, 0], 0.05).box(0.16, 0.16, 1.2, '#3fae8c', [-0.3, 1.95, 0], 0.03);
  for (const z of [-0.9, 0.9]) k.box(0.4, 0.1, 1.1, C.wood, [-0.45, 0.86, z], 0.04).box(0.1, 0.4, 1.1, C.wood, [-0.66, 1.06, z], 0.04).box(0.3, 0.3, 0.1, C.dark, [-0.45, 0.65, z], 0.03);
  return k.build();
});
export type { Opt };

/** 電車（先頭車と客車） */
export const trainModel = () => once('train', () => {
  const loco = new Kit();
  const base = (k: Kit, len: number, c: string) => {
    k.box(1.24, 0.24, len, C.dark, [0, 0.42, 0], 0.08, { rough: 0.7 }).box(1.3, 0.3, len, c, [0, 0.66, 0], 0.12);
    k.box(0.2, 0.12, 0.5, C.dark, [0, 0.44, len / 2 + 0.1], 0.04);
  };
  base(loco, 2.7, '#2f9e6b');
  loco.cyl(0.5, 0.5, 1.5, '#37b57c', [0, 1.16, 0.42], { rot: [PI / 2, 0, 0], seg: 24 }).torus(0.5, 0.05, C.yellow, [0, 1.16, 1.12]).torus(0.5, 0.05, C.yellow, [0, 1.16, 0.3]);
  loco.ball(0.46, C.dark, [0, 1.16, 1.15], { scale: [1, 1, 0.3] }).cyl(0.17, 0.17, 0.12, C.light, [0, 1.22, 1.3], { rot: [PI / 2, 0, 0], glow: 'always' });
  loco.cyl(0.2, 0.13, 0.5, C.dark, [0, 1.82, 0.85]).torus(0.2, 0.05, C.yellow, [0, 2.06, 0.85], { rot: [PI / 2, 0, 0] }).ball(0.2, C.yellow, [0, 1.66, 0.3]);
  loco.box(1.22, 1, 0.9, '#2f9e6b', [0, 1.28, -0.84], 0.14).box(1.36, 0.14, 1.1, C.red, [0, 1.86, -0.84], 0.07);
  for (const s of [1, -1]) loco.box(0.04, 0.44, 0.5, C.glassDark, [s * 0.61, 1.42, -0.84], 0.02, { glow: 'night', rough: 0.12 });
  loco.box(1.1, 0.2, 0.14, C.red, [0, 0.42, 1.4], 0.06);
  const car = (c: string) => {
    const k = new Kit();
    base(k, 2.3, c);
    k.box(1.26, 1, 2.26, c, [0, 1.16, 0], 0.18).box(1.3, 0.18, 2.3, C.white, [0, 1.7, 0], 0.09).box(1.28, 0.1, 2.2, C.white, [0, 0.9, 0], 0.04);
    for (const s of [1, -1]) for (const z of [-0.72, 0, 0.72]) k.box(0.05, 0.44, 0.48, C.glassDark, [s * 0.625, 1.28, z], 0.02, { glow: 'night', rough: 0.12 });
    return k.build();
  };
  return { cars: [loco.build(), car(C.yellow), car(C.pink), car(C.blue)] };
});

// ───────── 施設 ─────────
const fire: Draw = (k, lv) => {
  const wall = '#f7655a', D = 4.2, Z = -0.55, h = lv === 1 ? 2.3 : 2.9;
  apron(k);
  // 車庫。中が見えるように、壁と屋根を別々に置く（世界座標の車庫 x=-8.8, -5.8 に合わせる）
  const xs = lv === 1 ? [-3.1, -0.1] : [-3.1, -0.1, 2.9], mid = (xs[0]! + xs[xs.length - 1]!) / 2, w = xs[xs.length - 1]! - xs[0]!;
  k.box(w + 0.3, h, 0.25, '#ffd9cf', [mid, h / 2 + 0.06, Z - D / 2 + 0.1], 0.06);
  for (const x of xs) k.box(0.34, h, D, wall, [x, h / 2 + 0.06, Z], 0.08);
  k.box(w + 0.6, 0.55, D + 0.16, wall, [mid, h - 0.05, Z], 0.12).box(w + 0.8, 0.18, D + 0.34, C.white, [mid, h + 0.28, Z], 0.08);
  k.box(w, 0.06, D - 0.3, '#aab6c8', [mid, h + 0.38, Z], 0.02, { rough: 0.8 });
  // 看板：炎ではなく、しずくとヘルメット
  const zf = Z + D / 2 + 0.06;
  k.box(2.3, 0.66, 0.14, C.white, [mid, h - 0.04, zf], 0.1).ball(0.2, C.yellow, [mid, h - 0.02, zf + 0.08], { scale: [1.3, 0.95, 0.5] }).box(0.66, 0.08, 0.1, C.yellow, [mid, h - 0.14, zf + 0.12], 0.03);
  for (const s of [1, -1]) k.ball(0.14, C.blue, [mid + s * 0.72, h - 0.08, zf + 0.07], { scale: [1, 1, 0.5] }).cyl(0, 0.115, 0.24, C.blue, [mid + s * 0.72, h + 0.08, zf + 0.07], { scale: [1, 1, 0.5], seg: 12 });
  for (const x of xs.slice(0, -1)) for (const s of [0.35, 2.65]) k.cube(0.1, 0.02, 1.5, C.white, [x + s, 0.085, 2.3]);
  if (lv === 1) { k.box(1.6, 1.7, 2.6, '#fff1e6', [1.1, 0.9, Z - 0.6], 0.12).box(1.76, 0.18, 2.76, wall, [1.1, 1.8, Z - 0.6], 0.07); door(k, 1.1, Z + 0.72, C.blue, 0.6); shrub(k, 2.4, 0.6, 0.32, C.yellow); flag(k, -2.8, h + 0.36, Z - 1.2, C.red); return; }
  // 見張り塔。センターになると、もっと高い
  const top = lv === 3 ? 2.9 : 1.9;
  k.box(1.5, top, 1.5, '#fff1e6', [-2.2, h + 0.3 + top / 2, Z - 1.1], 0.12);
  for (let y = 0; y < lv - 1; y++) { windowUnit(k, -2.2, h + 1.2 + y * 1.1, Z - 0.34, 0.8, 0.6); windowUnit(k, -1.45, h + 1.2 + y * 1.1, Z - 1.1, 0.8, 0.6, C.white, PI / 2); }
  k.cyl(0.05, 1.28, 0.9, wall, [-2.2, h + top + 0.72, Z - 1.1], { seg: 4, rot: [0, PI / 4, 0] }).ball(0.15, C.yellow, [-2.2, h + top + 1.22, Z - 1.1], { lo: true });
  // 右の事務所
  k.box(1.3, lv === 3 ? 3.2 : 2.1, 3.4, '#fff1e6', [3.75, lv === 3 ? 1.66 : 1.1, Z - 0.3], 0.1).box(1.44, 0.18, 3.56, wall, [3.75, lv === 3 ? 3.3 : 2.2, Z - 0.3], 0.07);
  for (let y = 0; y < lv - 1; y++) { windowUnit(k, 4.4, 1.3 + y * 1.1, Z - 1, 0.7, 0.66, C.white, PI / 2); windowUnit(k, 4.4, 1.3 + y * 1.1, Z + 0.4, 0.7, 0.66, C.white, PI / 2); windowUnit(k, 3.75, 1.3 + y * 1.1, Z + 1.42, 0.6, 0.66); }
  if (lv === 3) {
    PAD(k, 0.7, h + 0.36, -0.7, C.yellow);
    k.torus(0.5, 0.06, C.metal, [3.75, 3.95, Z - 0.9], { rot: [-0.7, 0.5, 0], scale: [1, 1, 0.6] }).cyl(0.05, 0.08, 0.6, C.metal, [3.75, 3.65, Z - 0.9]);
    flag(k, 2.6, h + 0.36, Z + 1.5, C.red); flag(k, -3, h + 0.36, Z + 1.5, C.yellow);
  }
  shrub(k, 4.1, 2.2, 0.3, C.yellow);
};

const hospital: Draw = (k, lv) => {
  const wall = '#ffffff', pink = '#ff9db8', Z = -1.85, floors = lv, w = lv === 1 ? 6 : 8.4, x0 = lv === 1 ? -0.9 : 0.2, top = floors * 1.45 + 0.3;
  apron(k, '#e6ecf3');
  k.box(w, top, 2.5, wall, [x0, top / 2 + 0.06, Z], 0.14);
  for (let f = 0; f < floors; f++) {
    k.box(w + 0.1, 0.16, 2.6, pink, [x0, f * 1.45 + 1.62, Z], 0.06);
    const n = lv === 1 ? 4 : 6;
    for (let i = 0; i < n; i++) { const x = x0 - w / 2 + (w / n) * (i + 0.5); if (f === 0 && Math.abs(x - x0) < 0.8) continue; windowUnit(k, x, f * 1.45 + 0.98, Z + 1.26, 0.72, 0.66); }
    windowUnit(k, x0 + w / 2, f * 1.45 + 0.98, Z, 0.9, 0.66, C.white, PI / 2);
  }
  door(k, x0, Z + 1.28, '#7fd0f0', 1);
  k.box(w + 0.3, 0.2, 2.8, C.white, [x0, top + 0.1, Z], 0.08);
  // 救急車のひさし
  const bays = lv === 1 ? [-2.2] : [-2.2, 0.8];
  for (const x of bays) { k.box(2.2, 0.14, 1.7, pink, [x, 2, Z + 2], 0.06); for (const s of [1, -1]) k.cyl(0.06, 0.06, 1.95, C.white, [x + s * 0.98, 1, Z + 2.7]); for (const s of [1, -1]) k.cube(0.1, 0.02, 2.6, pink, [x + s * 1, 0.085, 1.4]); }
  // 大きなハートの看板
  const sy = lv === 1 ? top + 0.85 : top - 0.85, sz = lv === 1 ? Z + 0.6 : Z + 1.34, sx = lv === 1 ? x0 : x0 + w / 2 - 1.1;
  k.cyl(0.72, 0.72, 0.14, C.white, [sx, sy, sz], { rot: [PI / 2, 0, 0], seg: 28 }).torus(0.72, 0.07, pink, [sx, sy, sz]); heart(k, sx, sy, sz + 0.1, 1.15, C.red);
  if (lv >= 2) { k.box(1.6, 0.6, 1.2, '#eaf4fb', [-2.6, top + 0.5, Z], 0.12); shrub(k, 4.2, 1.2, 0.34, C.pink); }
  if (lv === 3) {
    PAD(k, 2.2, top + 0.2, -1.8, C.pink);
    k.box(1.7, 1.5, 1.7, wall, [-2.8, top + 0.9, Z], 0.16).cyl(0.3, 0.9, 0.5, pink, [-2.8, top + 1.9, Z], { seg: 20 }); heart(k, -2.8, top + 1, Z + 0.9, 1, C.red);
    flag(k, 0.2, top + 0.2, Z + 0.9, pink);
  }
  shrub(k, -4.1, 1.8, 0.3, C.pink); shrub(k, 4.1, 2.6, 0.26, C.yellow);
};

const police: Draw = (k, lv) => {
  const blue = '#3f7fe0', wall = '#f3f7ff', Z = -1.5, floors = lv, w = lv === 1 ? 3.6 : 7.6, x0 = lv === 1 ? -1.6 : -0.4, top = floors * 1.5 + 0.25;
  apron(k, '#d3dbe8');
  k.box(w, top, 2.4, wall, [x0, top / 2 + 0.06, Z], 0.14).box(w + 0.08, 0.4, 2.48, blue, [x0, 0.28, Z], 0.08);
  for (let f = 0; f < floors; f++) {
    k.box(w + 0.1, 0.16, 2.5, blue, [x0, f * 1.5 + 1.68, Z], 0.06);
    const n = lv === 1 ? 2 : 5;
    for (let i = 0; i < n; i++) { const x = x0 - w / 2 + (w / n) * (i + 0.5); if (f === 0 && n > 2 && i === 2) continue; windowUnit(k, x + (n === 2 ? (i ? 0.2 : -0.2) : 0), f * 1.5 + 1.06, Z + 1.2, 0.74, 0.66); }
    windowUnit(k, x0 + w / 2, f * 1.5 + 1.06, Z, 0.9, 0.66, C.white, PI / 2);
  }
  door(k, x0, Z + 1.22, blue, 0.8);
  k.box(1.6, 0.14, 1, blue, [x0, 1.72, Z + 1.6], 0.06).ball(0.2, '#ff5a5a', [x0, 1.94, Z + 1.9], { glow: 'always' });
  k.box(w + 0.3, 0.2, 2.7, blue, [x0, top + 0.1, Z], 0.08);
  // 星の看板
  const sy = lv === 1 ? top + 0.95 : top - 0.7, sz = lv === 1 ? Z + 0.8 : Z + 1.28, sx = lv === 1 ? x0 : x0 + w / 2 - 1;
  k.cyl(0.66, 0.66, 0.14, blue, [sx, sy, sz], { rot: [PI / 2, 0, 0], seg: 28 }); star(k, sx, sy, sz + 0.1, 0.5);
  for (const x of lv === 1 ? [-1.9] : [-1.9, 0.4, 2.2]) for (const s of [1, -1]) k.cube(0.1, 0.02, 2.4, C.white, [x + s * (x > 2 ? 0.6 : 1.05), 0.085, 1.6]);
  if (lv >= 2) {
    k.cyl(0.09, 0.14, 2, C.metal, [2.6, top + 1, Z - 0.4]);
    for (const y of [0.9, 1.4, 1.9]) k.torus(0.34 - y * 0.08, 0.035, C.red, [2.6, top + y, Z - 0.4], { rot: [PI / 2, 0, 0] });
    k.ball(0.11, C.red, [2.6, top + 2.1, Z - 0.4], { glow: 'always', lo: true });
  }
  if (lv === 3) { PAD(k, -2.4, top + 0.2, -1.5, C.yellow); k.box(1.5, 1.1, 1.6, '#cfe0fb', [1, top + 0.7, Z], 0.14); windowUnit(k, 1, top + 0.8, Z + 0.82, 1, 0.5); flag(k, 3, top + 0.2, Z + 1, blue); flag(k, -4, top + 0.2, Z + 1, C.yellow); }
  shrub(k, 4, -1, 0.34, C.yellow); shrub(k, -4.2, 0.4, 0.28, C.white);
};

const works: Draw = (k, lv) => {
  const Z = -1.7, o = '#ff9a3d', y = '#ffcc33';
  k.box(9.1, 0.07, 6.2, C.dirt, [0, 0.035, 0], 0.03, { rough: 0.95 });
  if (lv === 1) {
    // プレハブと、土の山
    k.box(3, 1.7, 2, '#fff4de', [-2.4, 0.92, Z], 0.1).box(3.3, 0.2, 2.3, o, [-2.4, 1.86, Z], 0.08); door(k, -3, Z + 1.02, C.blue, 0.6); windowUnit(k, -1.9, 1.05, Z + 1.02, 0.8, 0.6);
  } else {
    const h = lv === 2 ? 2 : 3;
    k.box(4.6, h * 1.3, 2.4, '#fff4de', [-1.8, h * 0.65 + 0.06, Z], 0.12).box(4.9, 0.24, 2.7, o, [-1.8, h * 1.3 + 0.12, Z], 0.1);
    for (let f = 0; f < h; f++) { for (let i = 0; i < 4; i++) if (f || i !== 1) windowUnit(k, -3.5 + i * 1.13, f * 1.28 + 0.92, Z + 1.2, 0.72, 0.6); windowUnit(k, 0.5, f * 1.28 + 0.92, Z, 0.9, 0.6, C.white, PI / 2); k.box(4.7, 0.12, 2.5, y, [-1.8, f * 1.28 + 1.4, Z], 0.05); }
    door(k, -2.37, Z + 1.22, C.blue, 0.8);
    // 歯車の看板
    const gy = h * 1.3 + 1;
    k.cyl(0.6, 0.6, 0.2, y, [-1.8, gy, Z + 0.8], { rot: [PI / 2, 0, 0], seg: 24 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; k.box(0.26, 0.26, 0.2, y, [-1.8 + Math.cos(a) * 0.68, gy + Math.sin(a) * 0.68, Z + 0.8], 0.05, { rot: [0, 0, a] }); } k.cyl(0.24, 0.24, 0.24, C.white, [-1.8, gy, Z + 0.8], { rot: [PI / 2, 0, 0] });
  }
  // 資材置き場
  for (let i = 0; i < lv + 1; i++) for (let j = 0; j < 3 - (i % 2); j++) k.cyl(0.16, 0.16, 1.8, i % 2 ? C.metal : '#b9c3d3', [1.6 + j * 0.36, 0.24 + i * 0.3, Z - 0.6], { rot: [PI / 2, 0, 0], seg: 12 });
  k.ball(0.95, C.dirtDark, [3.7, 0, Z + 0.1], { scale: [1, 0.8, 0.9], rough: 0.95 }).ball(0.6, '#c99152', [3, 0, Z + 0.8], { scale: [1, 0.7, 1], rough: 0.95 });
  for (let i = 0; i < 5; i++) k.box(0.9, 0.3, 0.12, i % 2 ? C.white : o, [-4.0 + i * 2, 0.4, -2.95], 0.05).cube(0.1, 0.5, 0.12, C.dark, [-4.0 + i * 2, 0.26, -2.95]);
  for (const x of [-3.6, 4]) k.box(0.44, 0.06, 0.44, o, [x, 0.12, 2.7], 0.02).cyl(0.04, 0.17, 0.5, o, [x, 0.36, 2.7], { seg: 14 }).cyl(0.09, 0.125, 0.14, C.white, [x, 0.38, 2.7], { seg: 14 });
  if (lv === 3) { flag(k, -3.9, 4.1, Z + 0.9, o); k.box(2.2, 1.1, 1.6, '#ffe3b0', [1.9, 0.6, Z + 0.2], 0.1).box(2.4, 0.2, 1.8, o, [1.9, 1.24, Z + 0.2], 0.07); }
};

const DRAW: Record<string, Draw> = { fire, hospital, police, works };
export const facilityModel = (id: string, level: number) => once(`fac:${id}:${level}`, () => { const k = new Kit(); DRAW[id]!(k, level); return k.build(); });

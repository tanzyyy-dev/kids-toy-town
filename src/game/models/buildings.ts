import * as THREE from 'three';
import { C } from '../config/palette';
import { Kit, once, type Opt } from './kit';

const PI = Math.PI;
/** 建物の正面は +z。地面は y=0。 */

function windowUnit(k: Kit, x: number, y: number, z: number, w = 0.62, h = 0.66, frame: string = C.white, rotY = 0) {
  const g = new Kit();
  g.box(w + 0.16, h + 0.16, 0.1, frame, [0, 0, 0], 0.05).box(w, h, 0.08, C.glass, [0, 0, 0.03], 0.03, { glow: 'night', rough: 0.12 });
  g.box(0.05, h, 0.1, frame, [0, 0, 0.035], 0.02).box(w, 0.05, 0.1, frame, [0, 0, 0.035], 0.02).box(w + 0.26, 0.08, 0.2, frame, [0, -h / 2 - 0.09, 0.06], 0.03);
  k.kit(g, { at: [x, y, z], rot: [0, rotY, 0] });
}
function door(k: Kit, x: number, z: number, color: string, w = 0.72) {
  k.box(w + 0.18, 1.3, 0.12, C.white, [x, 0.75, z], 0.06).box(w, 1.18, 0.12, color, [x, 0.7, z + 0.03], 0.05);
  k.cyl(0.16, 0.16, 0.05, C.glass, [x, 1.0, z + 0.09], { rot: [PI / 2, 0, 0], glow: 'night', rough: 0.15 }).ball(0.055, C.yellow, [x + w * 0.32, 0.66, z + 0.12], { lo: true });
  k.box(w + 0.4, 0.12, 0.5, C.cream, [x, 0.06, z + 0.24], 0.05);
}
/** 三角屋根（棟は x 方向） */
function gable(k: Kit, w: number, d: number, h: number, y: number, roof: string, wall: string) {
  const a = Math.atan2(h, d / 2), len = Math.hypot(h, d / 2) + 0.28;
  for (const s of [1, -1]) {
    k.box(w + 0.4, 0.2, len, roof, [0, y + h / 2 + 0.06, s * (d / 4 + 0.08)], 0.09, { rot: [s * a, 0, 0] });
    // 瓦の段
    for (let i = 1; i < 4; i++) { const t = i / 4; k.box(w + 0.42, 0.06, 0.1, roof, [0, y + h * (1 - t) + 0.17, s * (d / 2) * t], 0.03, { rot: [s * a, 0, 0] }); }
  }
  k.box(w + 0.42, 0.2, 0.24, roof, [0, y + h + 0.1, 0], 0.09);
  // 妻壁
  const t = new THREE.Shape(); t.moveTo(-d / 2, 0); t.lineTo(d / 2, 0); t.lineTo(0, h); t.closePath();
  const g = new THREE.ExtrudeGeometry(t, { depth: w - 0.1, bevelEnabled: false }); g.rotateY(PI / 2); g.translate(-(w - 0.1) / 2, 0, 0);
  k.add(g, wall, { at: [0, y, 0] });
}
function awning(k: Kit, w: number, y: number, z: number, a: string, b: string) {
  const n = Math.round(w / 0.36);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n), c = i % 2 ? b : a;
    k.box(w / n - 0.01, 0.09, 0.8, c, [x, y, z + 0.32], 0.04, { rot: [0.42, 0, 0] }).ball(w / n / 2, c, [x, y - 0.2, z + 0.68], { scale: [0.98, 0.7, 0.4], lo: true });
  }
}
function shrub(k: Kit, x: number, z: number, r = 0.34, flower?: string) {
  k.ball(r, C.leafA, [x, r * 0.75, z], { lo: true, rough: 0.8 }).ball(r * 0.72, '#6fce6c', [x + r * 0.7, r * 0.55, z + 0.05], { lo: true, rough: 0.8 });
  if (flower) for (const [dx, dy, dz] of [[0, 1.45, 0.2], [-0.5, 1, 0.65], [0.55, 1, 0.6]] as const) k.ball(r * 0.22, flower, [x + dx * r, r * dy, z + dz * r], { lo: true });
}

const HOUSE: readonly { wall: string; roof: string; door: string; style: 0 | 1 | 2 }[] = [
  { wall: '#fff3d6', roof: '#f0655a', door: '#4d9de0', style: 0 },
  { wall: '#d7eefc', roof: '#3f8fd6', door: '#f2b134', style: 1 },
  { wall: '#ffe0e9', roof: '#8e7cc3', door: '#5bb98c', style: 2 },
  { wall: '#e8f5d8', roof: '#ff9a4d', door: '#e0605a', style: 0 },
  { wall: '#fff3d6', roof: '#3fae8c', door: '#ef7a5f', style: 2 },
  { wall: '#ffe6c7', roof: '#d9694f', door: '#3f8fd6', style: 1 },
];
export const houseModel = (variant: number) => once(`house${variant}`, () => {
  const s = HOUSE[variant % HOUSE.length]!;
  const k = new Kit();
  k.box(3.5, 0.16, 3.1, C.cream, [0, 0.08, 0], 0.07);
  if (s.style === 0) {
    k.box(3, 2, 2.5, s.wall, [0, 1.1, 0], 0.12);
    gable(k, 3, 2.5, 1.25, 2.05, s.roof, s.wall);
    door(k, -0.75, 1.24, s.door);
    windowUnit(k, 0.62, 1.12, 1.25, 0.9, 0.7);
    windowUnit(k, 1.5, 1.2, 0, 0.7, 0.66, C.white, PI / 2);
    k.box(1.2, 0.1, 0.7, s.roof, [-0.75, 1.62, 1.5], 0.05, { rot: [0.18, 0, 0] });
    k.box(0.42, 1, 0.42, '#e7b58f', [0.9, 3.1, -0.5], 0.06).box(0.54, 0.14, 0.54, C.white, [0.9, 3.6, -0.5], 0.05);
    k.cyl(0.24, 0.24, 0.06, C.glass, [1.5, 2.6, 0], { rot: [0, 0, PI / 2], glow: 'night' });
  } else if (s.style === 1) {
    // 2階建て
    k.box(2.7, 3, 2.4, s.wall, [0, 1.6, 0], 0.14).box(2.78, 0.14, 2.48, C.white, [0, 1.72, 0], 0.06);
    // 寄棟屋根
    k.cyl(0.35, 2.06, 1.15, s.roof, [0, 3.62, 0], { seg: 4, rot: [0, PI / 4, 0] }).box(3, 0.18, 2.7, s.roof, [0, 3.08, 0], 0.08).ball(0.2, C.yellow, [0, 4.28, 0], { lo: true });
    door(k, 0.62, 1.2, s.door);
    windowUnit(k, -0.62, 1, 1.2, 0.7, 0.7); windowUnit(k, -0.62, 2.4, 1.2, 0.7, 0.66); windowUnit(k, 0.62, 2.4, 1.2, 0.7, 0.66);
    windowUnit(k, 1.35, 2.4, 0, 0.8, 0.66, C.white, PI / 2); windowUnit(k, 1.35, 1, 0, 0.8, 0.66, C.white, PI / 2);
    k.box(0.9, 0.2, 0.26, C.wood, [-0.62, 1.94, 1.36], 0.06);
    [C.red, C.yellow, C.pink].forEach((c, i) => k.ball(0.12, c, [-0.9 + i * 0.28, 2.08, 1.36], { lo: true }));
    k.box(1.2, 0.1, 0.7, s.roof, [0.62, 1.6, 1.45], 0.05, { rot: [0.18, 0, 0] });
  } else {
    // まるい屋根の家
    k.cyl(1.5, 1.55, 2, s.wall, [0, 1.1, 0], { seg: 30 });
    k.ball(1.75, s.roof, [0, 2.06, 0], { scale: [1, 0.86, 1] });
    for (const [a, y, r] of [[0.5, 2.9, 0.22], [1.6, 3.1, 0.18], [-0.5, 3.15, 0.2], [2.6, 2.8, 0.2], [0.9, 2.45, 0.15], [-1.1, 2.6, 0.17]] as const) {
      const R = 1.75 * Math.sqrt(Math.max(0, 1 - ((y - 2.06) / 1.505) ** 2));
      k.ball(r, C.white, [Math.sin(a) * R, y, Math.cos(a) * R], { lo: true, scale: [1, 1, 1] });
    }
    k.torus(1.62, 0.1, C.white, [0, 2.08, 0], { rot: [PI / 2, 0, 0] });
    door(k, 0, 1.5, s.door);
    windowUnit(k, 1.08, 1.2, 1.1, 0.5, 0.56, C.white, 0.78); windowUnit(k, -1.08, 1.2, 1.1, 0.5, 0.56, C.white, -0.78);
    k.cyl(0.16, 0.2, 0.7, '#e7b58f', [0.7, 3.5, -0.5]);
  }
  shrub(k, -1.45, 1.45, 0.3, C.pink); shrub(k, 1.5, 1.4, 0.26, C.yellow);
  k.cyl(0.05, 0.05, 0.6, C.white, [1.05, 0.35, 1.5], { seg: 8 }).box(0.3, 0.24, 0.4, C.red, [1.05, 0.74, 1.5], 0.09);
  return k.build();
});

/** パン屋さん。屋根に大きなパン */
export const shopModel = () => once('shop', () => {
  const k = new Kit();
  k.box(5.6, 0.16, 2.7, C.cream, [0, 0.08, 0], 0.07).box(5.2, 2.1, 2.1, '#fff1d9', [0, 1.15, 0], 0.12).box(5.4, 0.26, 2.3, '#c9824e', [0, 2.24, 0], 0.1).box(5.0, 0.12, 1.9, '#f5dcb8', [0, 2.36, 0], 0.05);
  for (const x of [-1.55, 1.55]) {
    k.box(1.7, 1.05, 0.1, C.white, [x, 1.05, 1.05], 0.06).box(1.52, 0.88, 0.1, C.glass, [x, 1.05, 1.08], 0.04, { glow: 'night', rough: 0.12 });
    for (let i = 0; i < 4; i++) k.ball(0.15, ['#e0a050', '#c9803a', '#efc07a', '#d8924a'][i]!, [x - 0.54 + i * 0.36, 0.76, 1.14], { lo: true, scale: [1.1, 0.75, 0.6] });
  }
  door(k, 0, 1.06, '#c9824e', 0.8);
  awning(k, 4.9, 1.82, 1.02, C.red, C.white);
  // 食パンの看板
  const b = new Kit().box(1.5, 1.05, 0.5, '#d8924a', [0, 0.5, 0], 0.18).ball(0.46, '#d8924a', [-0.4, 1.02, 0], { scale: [1, 0.72, 0.54] }).ball(0.46, '#d8924a', [0.4, 1.02, 0], { scale: [1, 0.72, 0.54] });
  b.box(1.24, 0.84, 0.54, '#ffe9bd', [0, 0.5, 0], 0.14).ball(0.36, '#ffe9bd', [-0.36, 0.96, 0], { scale: [1, 0.66, 0.76] }).ball(0.36, '#ffe9bd', [0.36, 0.96, 0], { scale: [1, 0.66, 0.76] });
  for (const s of [1, -1]) b.ball(0.08, C.dark, [s * 0.26, 0.66, 0.28], { lo: true }).ball(0.1, C.pink, [s * 0.44, 0.48, 0.26], { lo: true, scale: [1, 0.7, 0.4] });
  b.torus(0.13, 0.035, C.dark, [0, 0.52, 0.28], { arc: PI, rot: [0, 0, PI] });
  k.kit(b, { at: [0, 2.4, 0.25] });
  k.box(0.6, 0.5, 0.6, C.metal, [1.9, 2.66, -0.4], 0.08).cyl(0.14, 0.14, 0.6, '#e7b58f', [-1.9, 2.7, -0.4]);
  return k.build();
});

/** 時計台 */
export const clockModel = () => once('clock', () => {
  const k = new Kit();
  k.box(2.3, 0.3, 2.3, C.cream, [0, 0.15, 0], 0.1).box(1.9, 0.2, 1.9, '#e9d3ad', [0, 0.38, 0], 0.08);
  k.box(1.45, 3.5, 1.45, '#ffe4c4', [0, 2.2, 0], 0.16).box(1.65, 0.2, 1.65, C.white, [0, 1.6, 0], 0.08).box(1.75, 1.6, 1.75, C.white, [0, 4.5, 0], 0.18);
  for (const r of [0, PI / 2]) {
    const f = new Kit().cyl(0.62, 0.62, 0.1, C.yellow, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 28 }).cyl(0.52, 0.52, 0.12, C.white, [0, 0, 0.01], { rot: [PI / 2, 0, 0], seg: 28, glow: 'night' });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; f.ball(i % 3 ? 0.03 : 0.055, i % 3 ? C.dark : C.red, [Math.sin(a) * 0.42, Math.cos(a) * 0.42, 0.07], { lo: true }); }
    k.kit(f, { at: r ? [0.88, 4.5, 0] : [0, 4.5, 0.88], rot: [0, r, 0] });
  }
  k.cyl(0.02, 1.4, 1.5, '#f0655a', [0, 6, 0], { seg: 4, rot: [0, PI / 4, 0] }).ball(0.16, C.yellow, [0, 6.8, 0]);
  door(k, 0, 0.74, C.blue, 0.66); windowUnit(k, 0, 2.6, 0.72, 0.44, 0.7); windowUnit(k, 0.72, 2.6, 0, 0.44, 0.7, C.white, PI / 2);
  return k.build();
});
export const clockHand = (long: boolean) => once(`hand${long}`, () => new Kit().box(0.07, long ? 0.42 : 0.3, 0.04, long ? C.dark : C.red, [0, long ? 0.18 : 0.12, 0], 0.02).ball(0.06, C.dark, [0, 0, 0.02], { lo: true }).build());

/** 消防署。車庫2つと、屋上のヘリポート */
export const stationModel = () => once('station', () => {
  const k = new Kit();
  const D = 4.9, Z = -2.5; // 正面が z=0 付近
  const wall = '#f7655a';
  k.box(8, 0.12, D + 0.3, '#e6dfd2', [0, 0.06, Z], 0.05);
  // 中が見えるように、壁・奥・天井を別々に置く
  k.box(6.6, 2.9, 0.25, '#ffd9cf', [0, 1.5, Z - D / 2 + 0.2], 0.06);
  for (const x of [-3, 0, 3]) k.box(0.36, 2.9, D, wall, [x, 1.5, Z], 0.08);
  k.box(6.5, 0.1, D - 0.2, '#b9bfca', [0, 0.1, Z], 0.02, { rough: 0.8 });
  k.box(6.7, 0.62, D + 0.16, wall, [0, 2.84, Z], 0.12).box(6.9, 0.2, D + 0.36, C.white, [0, 3.22, Z], 0.08);
  // 屋上：グレーの床と、黄色いライン、天窓、空調
  k.box(6.3, 0.06, D - 0.3, '#aab6c8', [0, 3.32, Z], 0.02, { rough: 0.8 });
  for (const s of [1, -1]) k.box(5.9, 0.03, 0.09, C.yellow, [0, 3.36, Z + s * 2.05], 0.01).box(0.09, 0.03, 4.1, C.yellow, [s * 2.95, 3.36, Z], 0.01);
  k.box(0.9, 0.34, 0.7, C.white, [-2.2, 3.5, Z + 1.1], 0.08).cyl(0.24, 0.24, 0.06, C.metal, [-2.2, 3.69, Z + 1.1]).box(0.7, 0.16, 1, C.glass, [-0.9, 3.42, Z - 1.1], 0.05, { glow: 'night', rough: 0.12 });
  for (const x of [-1.5, 1.5]) k.box(2.75, 0.12, 0.2, C.white, [x, 2.5, 0.02], 0.04);
  // 看板：炎ではなく、しずくとヘルメット
  k.box(2.7, 0.72, 0.16, C.white, [0, 2.86, 0.06], 0.1);
  k.ball(0.22, C.yellow, [0, 2.86, 0.16], { scale: [1.3, 0.95, 0.5] }).box(0.74, 0.08, 0.12, C.yellow, [0, 2.72, 0.2], 0.03);
  for (const s of [1, -1]) k.ball(0.15, C.blue, [s * 0.8, 2.8, 0.15], { scale: [1, 1, 0.5] }).cyl(0, 0.125, 0.26, C.blue, [s * 0.8, 2.98, 0.15], { scale: [1, 1, 0.5], seg: 12 });
  // 右の事務所と、見張り塔
  k.box(1.3, 2.2, 3.6, '#fff1e6', [3.85, 1.2, Z - 0.3], 0.1).box(1.44, 0.18, 3.76, wall, [3.85, 2.34, Z - 0.3], 0.07);
  windowUnit(k, 4.5, 1.35, Z - 1.1, 0.7, 0.7, C.white, PI / 2); windowUnit(k, 4.5, 1.35, Z + 0.4, 0.7, 0.7, C.white, PI / 2); windowUnit(k, 3.85, 1.35, Z + 1.5, 0.6, 0.7);
  k.box(1.5, 2.2, 1.5, '#fff1e6', [-2.5, 4.2, Z - 1.5], 0.12);
  windowUnit(k, -2.5, 4.7, Z - 0.74, 0.8, 0.6); windowUnit(k, -1.75, 4.7, Z - 1.5, 0.8, 0.6, C.white, PI / 2);
  k.cyl(0.05, 1.28, 0.9, wall, [-2.5, 5.75, Z - 1.5], { seg: 4, rot: [0, PI / 4, 0] }).ball(0.15, C.yellow, [-2.5, 6.25, Z - 1.5], { lo: true });
  // 屋上の手すりと荷物
  for (let i = 0; i <= 6; i++) k.cyl(0.04, 0.04, 0.36, C.white, [-1.2 + i * 0.73, 3.48, 0.02], { seg: 6 });
  k.box(4.5, 0.07, 0.07, C.white, [0.98, 3.66, 0.02], 0.03);
  shrub(k, 4.1, 0.2, 0.3, C.yellow);
  // 前庭の白線
  for (const x of [-1.5, 1.5]) for (const s of [1, -1]) k.box(0.1, 0.02, 1.6, C.white, [x + s * 1.15, 0.13, 1.1], 0.005);
  return k.build();
});
/** 上端を軸に縮めて開くシャッター */
export const shutterModel = () => once('shutter', () => {
  const k = new Kit();
  for (let i = 0; i < 8; i++) k.box(2.62, 0.28, 0.1, i % 2 ? '#dfe5ee' : '#eef2f7', [0, -0.15 - i * 0.295, 0], 0.04, { rough: 0.3 });
  k.box(2.66, 0.1, 0.14, C.yellow, [0, -2.36, 0], 0.03);
  return k.build();
});
export const heliPadModel = () => once('pad', () => {
  const k = new Kit();
  k.cyl(1.55, 1.65, 0.34, C.metal, [0, 0.17, 0], { seg: 32 }).cyl(1.45, 1.45, 0.05, '#5d6b85', [0, 0.36, 0], { seg: 32 }).torus(1.2, 0.05, C.yellow, [0, 0.385, 0], { rot: [PI / 2, 0, 0], scale: [1, 1, 0.4] });
  for (const s of [1, -1]) k.box(0.16, 0.03, 1.1, C.white, [s * 0.36, 0.395, 0], 0.01);
  k.box(0.6, 0.03, 0.16, C.white, [0, 0.395, 0], 0.01);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.ball(0.08, C.green, [Math.cos(a) * 1.45, 0.4, Math.sin(a) * 1.45], { glow: 'always', lo: true }); }
  return k.build();
});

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

export const signModel = () => once('sign', () => {
  const k = new Kit();
  k.box(0.9, 0.16, 0.6, C.white, [0, 0.08, 0], 0.06).cyl(0.08, 0.08, 2.4, C.white, [0, 1.3, 0]);
  k.box(1.1, 1.1, 0.24, C.blue, [0, 2.7, 0], 0.2).box(0.94, 0.94, 0.28, C.white, [0, 2.7, 0], 0.16);
  for (const z of [0.15, -0.15]) k.box(0.36, 0.44, 0.05, C.red, [-0.08, 2.66, z], 0.06).box(0.22, 0.14, 0.07, C.white, [-0.08, 2.76, z], 0.02).torus(0.12, 0.035, C.red, [0.16, 2.66, z], { arc: PI, rot: [0, 0, -PI / 2] });
  return k.build();
});
export const lampModel = () => once('lamp', () => {
  const k = new Kit();
  k.cyl(0.16, 0.2, 0.2, C.navy, [0, 0.1, 0]).cyl(0.055, 0.07, 2.5, C.navy, [0, 1.3, 0], { seg: 10 }).torus(0.28, 0.05, C.navy, [0, 2.5, 0.28], { arc: PI, rot: [0, -PI / 2, 0] });
  k.cyl(0.08, 0.24, 0.2, C.navy, [0, 2.46, 0.56]).ball(0.17, C.light, [0, 2.33, 0.56], { glow: 'always', rough: 0.2 });
  for (const s of [1, -1]) k.box(0.46, 0.34, 0.03, s > 0 ? C.yellow : C.red, [s * 0.28, 1.8, 0], 0.02, { rot: [0, 0, s * 0.06] });
  return k.build();
});
export const SIGNAL_LAMPS = [3.25, 2.75, 2.25] as const;
/** 信号の柱。灯火は別に描く。位置は SIGNAL_LAMPS */
export const signalModel = () => once('signal', () => {
  const k = new Kit();
  k.cyl(0.2, 0.26, 0.18, C.white, [0, 0.08, 0]).cyl(0.085, 0.1, 2.3, C.white, [0, 1.2, 0]);
  k.box(0.72, 1.7, 0.42, '#46619a', [0, 2.75, 0], 0.2).ball(0.11, C.yellow, [0, 3.66, 0]);
  for (const z of [0.21, -0.21]) for (const y of SIGNAL_LAMPS) k.torus(0.235, 0.05, '#31477a', [0, y, z], { arc: PI });
  return k.build();
});

// ───────── 工事現場 ─────────
/** 建設中のビルの1階分 */
export const floorModel = (level: number) => once(`floor${level}`, () => {
  const k = new Kit();
  const c = [C.orange, C.yellow, '#5fc4e8', '#8fd36b'][level % 4]!;
  k.box(3.2, 0.2, 2.6, '#eceff4', [0, 1.14, 0], 0.07);
  for (const x of [-1.42, 1.42]) for (const z of [-1.12, 1.12]) k.box(0.22, 1.1, 0.22, c, [x, 0.55, z], 0.05);
  for (const z of [-1.12, 1.12]) k.box(2.8, 0.1, 0.1, c, [0, 0.55, z], 0.03, { rot: [0, 0, z > 0 ? 0.3 : -0.3] });
  k.box(1.1, 0.7, 0.1, '#ffe4c4', [-0.7, 0.45, -1.0], 0.04).box(0.1, 0.7, 1, '#ffe4c4', [-1.3, 0.45, -0.3], 0.04);
  return k.build();
});
export const siteRoof = () => once('siteRoof', () => new Kit().box(3.5, 0.3, 2.9, C.red, [0, 0.15, 0], 0.12).box(1.2, 0.6, 1, C.white, [0.6, 0.55, 0], 0.12).box(1.3, 0.14, 1.1, C.blue, [0.6, 0.9, 0], 0.06).cyl(0.03, 0.03, 1, C.white, [-1, 0.8, 0], { seg: 6 }).box(0.6, 0.34, 0.04, C.yellow, [-0.7, 1.12, 0], 0.02).build());

export const bulldozerModel = () => once('dozer', () => {
  const k = new Kit();
  for (const s of [1, -1]) {
    k.box(0.34, 0.48, 1.5, C.tire, [s * 0.5, 0.26, 0], 0.22, { rough: 0.8 });
    for (const z of [-0.46, 0, 0.46]) k.cyl(0.15, 0.15, 0.38, C.yellow, [s * 0.5, 0.26, z], { rot: [0, 0, PI / 2], seg: 12 });
  }
  k.box(0.94, 0.5, 1.3, C.yellow, [0, 0.64, 0.02], 0.14).box(0.8, 0.62, 0.62, C.glassDark, [0, 1.1, -0.26], 0.1, { glow: 'night', rough: 0.12 }).box(0.92, 0.12, 0.74, C.yellow, [0, 1.45, -0.26], 0.06);
  k.cyl(0.06, 0.06, 0.36, C.dark, [0.25, 1.02, 0.36], { seg: 8 });
  for (const s of [1, -1]) k.box(0.1, 0.1, 0.6, C.orange, [s * 0.42, 0.36, 0.82], 0.03).ball(0.08, C.light, [s * 0.28, 0.72, 0.68], { glow: 'always', lo: true });
  k.box(1.5, 0.56, 0.14, C.orange, [0, 0.36, 1.12], 0.06, { rot: [-0.14, 0, 0] }).box(1.5, 0.12, 0.2, C.orange, [0, 0.1, 1.16], 0.04);
  return k.build();
});
export const excavatorModel = () => once('excavator', () => {
  const base = new Kit();
  for (const s of [1, -1]) {
    base.box(0.4, 0.5, 1.9, C.tire, [s * 0.6, 0.27, 0], 0.22, { rough: 0.8 });
    for (const z of [-0.6, -0.2, 0.2, 0.6]) base.cyl(0.14, 0.14, 0.44, C.metal, [s * 0.6, 0.27, z], { rot: [0, 0, PI / 2], seg: 12 });
  }
  base.box(0.9, 0.24, 1.1, C.dark, [0, 0.42, 0], 0.06).cyl(0.46, 0.46, 0.14, C.dark, [0, 0.6, 0]);
  const top = new Kit();
  top.box(1.3, 0.62, 1.5, '#ff8a3d', [0, 0.36, -0.22], 0.17).box(1.1, 0.5, 0.36, C.white, [0, 0.42, -0.9], 0.14);
  top.box(0.6, 0.86, 0.76, C.glassDark, [-0.34, 0.9, 0.16], 0.12, { glow: 'night', rough: 0.12 }).box(0.7, 0.12, 0.88, '#ff8a3d', [-0.34, 1.37, 0.16], 0.06).ball(0.08, C.yellow, [-0.34, 1.48, 0.1], { glow: 'always', lo: true });
  const boom = new Kit().box(0.26, 0.3, 1.6, '#ff8a3d', [0, 0, 0.78], 0.1).cyl(0.17, 0.17, 0.34, C.dark, [0, 0, 1.56], { rot: [0, 0, PI / 2], seg: 12 }).cyl(0.05, 0.05, 0.9, C.metal, [0, 0.2, 0.6], { rot: [PI / 2, 0, 0], seg: 8 });
  const arm = new Kit().box(0.22, 0.24, 1.3, C.white, [0, 0, 0.6], 0.08);
  const bucket = new Kit().box(0.66, 0.14, 0.56, C.yellow, [0, -0.1, 0.24], 0.05).box(0.66, 0.5, 0.12, C.yellow, [0, -0.3, 0.02], 0.05);
  for (const s of [1, -1]) bucket.box(0.08, 0.42, 0.5, C.yellow, [s * 0.31, -0.28, 0.22], 0.03);
  for (const x of [-0.22, 0, 0.22]) bucket.box(0.1, 0.22, 0.08, C.white, [x, -0.2, 0.52], 0.03);
  return { base: base.build(), top: top.build(), boom: boom.build(), arm: arm.build(), bucket: bucket.build() };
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

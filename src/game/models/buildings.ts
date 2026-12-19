import * as THREE from 'three';
import { C } from '../config/palette';
import { Kit, once } from './kit';

const PI = Math.PI;
/** 建物の正面は +z。地面は y=0。 */

export function windowUnit(k: Kit, x: number, y: number, z: number, w = 0.62, h = 0.66, frame: string = C.white, rotY = 0) {
  const g = new Kit();
  g.box(w + 0.16, h + 0.16, 0.1, frame, [0, 0, 0], 0.05).box(w, h, 0.08, C.glass, [0, 0, 0.03], 0.03, { glow: 'night', rough: 0.12 });
  g.box(0.05, h, 0.1, frame, [0, 0, 0.035], 0.02).box(w, 0.05, 0.1, frame, [0, 0, 0.035], 0.02).box(w + 0.26, 0.08, 0.2, frame, [0, -h / 2 - 0.09, 0.06], 0.03);
  k.kit(g, { at: [x, y, z], rot: [0, rotY, 0] });
}
export function door(k: Kit, x: number, z: number, color: string, w = 0.72) {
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
export function shrub(k: Kit, x: number, z: number, r = 0.34, flower?: string) {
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

export const signModel = () => once('sign', () => {
  const k = new Kit();
  k.box(0.9, 0.16, 0.6, C.white, [0, 0.08, 0], 0.06).cyl(0.08, 0.08, 2.4, C.white, [0, 1.3, 0]);
  k.box(1.1, 1.1, 0.24, C.blue, [0, 2.7, 0], 0.2).box(0.94, 0.94, 0.28, C.white, [0, 2.7, 0], 0.16);
  for (const z of [0.15, -0.15]) k.box(0.36, 0.44, 0.05, C.red, [-0.08, 2.66, z], 0.06).box(0.22, 0.14, 0.07, C.white, [-0.08, 2.76, z], 0.02).torus(0.12, 0.035, C.red, [0.16, 2.66, z], { arc: PI, rot: [0, 0, -PI / 2] });
  return k.build();
});
export const lampKit = (): Kit => {
  const k = new Kit();
  k.cyl(0.16, 0.2, 0.2, C.navy, [0, 0.1, 0]).cyl(0.055, 0.07, 2.5, C.navy, [0, 1.3, 0], { seg: 10 }).torus(0.28, 0.05, C.navy, [0, 2.5, 0.28], { arc: PI, rot: [0, -PI / 2, 0] });
  k.cyl(0.08, 0.24, 0.2, C.navy, [0, 2.46, 0.56]).ball(0.17, C.light, [0, 2.33, 0.56], { glow: 'always', rough: 0.2 });
  for (const s of [1, -1]) k.box(0.46, 0.34, 0.03, s > 0 ? C.yellow : C.red, [s * 0.28, 1.8, 0], 0.02, { rot: [0, 0, s * 0.06] });
  return k;
};
export const lampModel = () => once('lamp', () => lampKit().build());
export const SIGNAL_LAMPS = [3.25, 2.75, 2.25] as const;
/** 信号の柱。灯火は別に描く。位置は SIGNAL_LAMPS */
export const signalModel = () => once('signal', () => {
  const k = new Kit();
  k.cyl(0.2, 0.26, 0.18, C.white, [0, 0.08, 0]).cyl(0.085, 0.1, 2.3, C.white, [0, 1.2, 0]);
  k.box(0.72, 1.7, 0.42, '#46619a', [0, 2.75, 0], 0.2).ball(0.11, C.yellow, [0, 3.66, 0]);
  for (const z of [0.21, -0.21]) for (const y of SIGNAL_LAMPS) k.torus(0.235, 0.05, '#31477a', [0, y, z], { arc: PI });
  return k.build();
});

import * as THREE from 'three';
import { C } from '../config/palette';
import type { RailKind, TrainKind } from '../config/vehicles';
import { Kit, once } from './kit';

/** 列車・線路の作業車・踏切・ゴンドラ。正面は +z、線路の面は y=0.23 */
const PI = Math.PI, W = C.white;
type V = readonly [number, number, number];

const base = (k: Kit, len: number, c: string) => k.box(1.24, 0.24, len, C.dark, [0, 0.42, 0], 0.08, { rough: 0.7 }).box(1.3, 0.3, len, c, [0, 0.66, 0], 0.12).box(0.2, 0.12, 0.5, C.dark, [0, 0.44, len / 2 + 0.1], 0.04);
/** まるい車輪。足まわりの横から、半分だけ見える */
const wheels = (k: Kit, zs: readonly number[], r = 0.2) => { for (const z of zs) for (const s of [1, -1]) k.cyl(r, r, 0.1, C.tire, [s * 0.6, r + 0.2, z], { rot: [0, 0, PI / 2], seg: 14 }).cyl(r * 0.5, r * 0.5, 0.12, C.yellow, [s * 0.6, r + 0.2, z], { rot: [0, 0, PI / 2], seg: 10 }); return k; };

/** 煙突のある機関車 */
export const steamer = (main: string, boiler: string, roof: string) => {
  const k = new Kit(); base(k, 2.7, main);
  k.cyl(0.5, 0.5, 1.5, boiler, [0, 1.16, 0.42], { rot: [PI / 2, 0, 0], seg: 24 }).torus(0.5, 0.05, C.yellow, [0, 1.16, 1.12]).torus(0.5, 0.05, C.yellow, [0, 1.16, 0.3]);
  k.ball(0.46, C.dark, [0, 1.16, 1.15], { scale: [1, 1, 0.3] }).cyl(0.17, 0.17, 0.12, C.light, [0, 1.22, 1.3], { rot: [PI / 2, 0, 0], glow: 'always' });
  k.cyl(0.2, 0.13, 0.5, C.dark, [0, 1.82, 0.85]).torus(0.2, 0.05, C.yellow, [0, 2.06, 0.85], { rot: [PI / 2, 0, 0] }).ball(0.2, C.yellow, [0, 1.66, 0.3]);
  k.box(1.22, 1, 0.9, main, [0, 1.28, -0.84], 0.14).box(1.36, 0.14, 1.1, roof, [0, 1.86, -0.84], 0.07);
  for (const s of [1, -1]) k.box(0.04, 0.44, 0.5, C.glassDark, [s * 0.61, 1.42, -0.84], 0.02, { glow: 'night', rough: 0.12 });
  return k.box(1.1, 0.2, 0.14, roof, [0, 0.42, 1.4], 0.06);
};
/** 窓のならんだ客車 */
export const coach = (c: string, roof: string = W) => {
  const k = new Kit(); base(k, 2.3, c);
  k.box(1.26, 1, 2.26, c, [0, 1.16, 0], 0.18).box(1.3, 0.18, 2.3, roof, [0, 1.7, 0], 0.09).box(1.28, 0.1, 2.2, W, [0, 0.9, 0], 0.04);
  for (const s of [1, -1]) for (const z of [-0.72, 0, 0.72]) k.box(0.05, 0.44, 0.48, C.glassDark, [s * 0.625, 1.28, z], 0.02, { glow: 'night', rough: 0.12 });
  return k;
};
/** 荷物をはこぶ、青い機関車 */
const diesel = () => {
  const k = new Kit(), b = '#2f7fd6'; base(k, 2.7, b); wheels(k, [0.82, 0, -0.82]);
  k.box(1.18, 0.62, 1.3, b, [0, 1.08, 0.62], 0.16).box(1.26, 1.06, 1.16, b, [0, 1.3, -0.58], 0.16).box(1.38, 0.14, 1.36, C.yellow, [0, 1.88, -0.58], 0.07);
  k.box(1.0, 0.44, 0.06, C.glassDark, [0, 1.56, 0.02], 0.02, { glow: 'night', rough: 0.12 }); for (const s of [1, -1]) k.box(0.04, 0.44, 0.7, C.glassDark, [s * 0.625, 1.5, -0.58], 0.02, { glow: 'night', rough: 0.12 }).cyl(0.15, 0.15, 0.1, C.light, [s * 0.36, 1.1, 1.28], { rot: [PI / 2, 0, 0], glow: 'always' });
  for (let i = 0; i < 3; i++) k.cube(1.2, 0.05, 0.1, C.navy, [0, 1.06, 0.3 + i * 0.28]);
  return k.box(1.32, 0.16, 2.6, W, [0, 0.74, 0], 0.05).torus(0.14, 0.03, C.dark, [0, 0.98, 1.28], { arc: PI, rot: [0, 0, PI] }).cyl(0.12, 0.12, 0.24, C.dark, [0.3, 1.46, 0.7]).box(1.1, 0.2, 0.14, C.yellow, [0, 0.42, 1.4], 0.06);
};
const flatcar = (c: string) => wheels(base(new Kit(), 2.3, c), [0.68, -0.68]);
const logs = () => { const k = flatcar('#7c8aa3'); for (const [x, y] of [[-0.36, 1], [0, 1], [0.36, 1], [-0.18, 1.3], [0.18, 1.3], [0, 1.6]] as const) k.cyl(0.18, 0.18, 2.1, C.brown, [x, y, 0], { rot: [PI / 2, 0, 0], seg: 12 }).cyl(0.14, 0.14, 2.13, '#ffe0b0', [x, y, 0], { rot: [PI / 2, 0, 0], seg: 12 }); for (const s of [1, -1]) for (const z of [0.7, -0.7]) k.cyl(0.05, 0.05, 1, C.yellow, [s * 0.58, 1.2, z], { seg: 6 }); return k; };
const hopper = () => { const k = flatcar('#e07a3f'); k.box(1.28, 0.7, 2.2, '#f08d4d', [0, 1.1, 0], 0.1).box(1.06, 0.1, 1.98, '#8b7f7a', [0, 1.46, 0], 0.03); for (let i = 0; i < 12; i++) k.ball(0.2 + (i % 3) * 0.05, ['#a79a92', '#8f847e', '#bdb0a6'][i % 3]!, [((i * 5) % 7) * 0.13 - 0.39, 1.52 + (i % 2) * 0.1, -0.84 + i * 0.15], { lo: true }); return k; };
const crates = () => { const k = flatcar('#7c8aa3'); k.box(1.16, 0.9, 1.04, '#4fbf7a', [0, 1.24, 0.56], 0.06).box(1.16, 0.9, 1.04, '#ffcf3a', [0, 1.24, -0.56], 0.06); for (const z of [0.56, -0.56]) for (const s of [1, -1]) for (const d of [-0.3, 0, 0.3]) k.cube(0.03, 0.74, 0.08, W, [s * 0.59, 1.24, z + d]); return k; };

/** 1編成ぶんの車両。先頭が機関車 */
export const trainCars = (kind: TrainKind): THREE.BufferGeometry[] => once(`rail:${kind}`, () => {
  const red = '#ef5f52', cream = '#ffe2a3';
  const list = kind === 'passenger' ? [steamer('#d9483f', red, '#ffcf3a'), coach(red, cream), coach(cream, red), coach(red, cream)] : [diesel(), logs(), hopper(), crates()];
  if (kind === 'passenger') list.forEach((k, i) => wheels(k, i ? [0.68, -0.68] : [0.82, 0.1, -0.82]));
  return list.map((k) => k.build());
});

// ───────── 線路の作業車 ─────────

export interface RailCarModel { body: THREE.BufferGeometry; parts: Partial<Record<'lamp' | 'lift' | 'turret' | 'boom' | 'hook', { geo: THREE.BufferGeometry; at: V }>> }
const lamp = (at: V) => ({ geo: new Kit().cyl(0.13, 0.15, 0.06, C.dark, [0, 0, 0]).capsule(0.11, 0.06, C.orange, [0, 0.11, 0], { glow: 'always', rough: 0.15 }).build(), at });
const smile = (k: Kit, y: number, z: number) => { for (const s of [1, -1]) k.cyl(0.14, 0.14, 0.08, C.light, [s * 0.4, y, z], { rot: [PI / 2, 0, 0], glow: 'always' }); k.torus(0.13, 0.03, C.dark, [0, y, z + 0.02], { arc: PI, rot: [0, 0, PI] }); };
export const railCarModel = (kind: RailKind): RailCarModel => once(`railcar:${kind}`, () => {
  const k = new Kit(), yl = '#ffc83a';
  if (kind === 'inspector') {
    // 小さな保線車。屋根と、道具ばこ
    base(k, 1.9, yl); wheels(k, [0.56, -0.56]); smile(k, 0.72, 0.95);
    k.box(1.2, 0.7, 1.1, C.glassDark, [0, 1.16, 0.26], 0.14, { glow: 'night', rough: 0.12 }).box(1.32, 0.14, 1.34, C.orange, [0, 1.58, 0.26], 0.06); for (const s of [1, -1]) for (const z of [0.78, -0.26]) k.box(0.09, 0.7, 0.09, yl, [s * 0.57, 1.18, z], 0.03);
    k.box(1.1, 0.34, 0.5, C.blue, [0, 0.98, -0.62], 0.06).cyl(0.04, 0.04, 0.9, C.wood, [0.2, 1.2, -0.62], { rot: [0.3, 0, 1.2], seg: 6 });
    return { body: k.build(), parts: { lamp: lamp([0, 1.7, 0.26]) } };
  }
  if (kind === 'repaircar') {
    // 作業台が上がる、修理の車
    base(k, 2.7, '#ff9a3d'); wheels(k, [0.8, -0.8]); smile(k, 0.76, 1.35);
    k.box(1.22, 0.94, 0.94, '#ff9a3d', [0, 1.2, 0.8], 0.14).box(1.1, 0.4, 0.06, C.glassDark, [0, 1.36, 1.26], 0.02, { glow: 'night', rough: 0.12 }).box(1.32, 0.12, 1.06, W, [0, 1.7, 0.8], 0.05); for (const s of [1, -1]) k.box(0.04, 0.4, 0.5, C.glassDark, [s * 0.61, 1.36, 0.78], 0.02, { glow: 'night', rough: 0.12 });
    for (let i = 0; i < 5; i++) for (const s of [1, -1]) k.cube(0.03, 0.2, 0.18, i % 2 ? C.dark : yl, [s * 0.655, 0.68, 0.1 - i * 0.3]);
    const lift = new Kit().box(1.2, 0.12, 1.5, yl, [0, 0, 0], 0.04); for (const s of [1, -1]) lift.box(0.06, 0.06, 1.5, yl, [s * 0.57, 0.42, 0], 0.02); for (const z of [0.72, -0.72]) lift.box(1.2, 0.06, 0.06, yl, [0, 0.42, z], 0.02); for (const s of [1, -1]) for (const z of [0.72, 0, -0.72]) lift.cube(0.05, 0.4, 0.05, yl, [s * 0.57, 0.2, z]);
    lift.box(0.5, 0.26, 0.34, C.red, [0.2, 0.2, -0.3], 0.04).cyl(0.22, 0.22, 0.1, C.metal, [-0.26, 0.14, 0.2]); for (const s of [1, -1]) lift.cube(0.08, 1, 0.08, C.metal, [s * 0.4, -0.5, 0]);
    return { body: k.build(), parts: { lamp: lamp([0, 1.8, 0.8]), lift: { geo: lift.build(), at: [0, 1, -0.5] } } };
  }
  // 大きな鉄道クレーン
  base(k, 3.1, '#3f78d8'); wheels(k, [1.1, 0.4, -0.4, -1.1]); smile(k, 0.76, 1.55); k.box(1.28, 0.1, 3, yl, [0, 0.84, 0], 0.04).cyl(0.5, 0.56, 0.2, C.dark, [0, 0.96, -0.3], { seg: 20 });
  for (const s of [1, -1]) for (const z of [1.2, -1.2]) k.box(0.3, 0.16, 0.3, yl, [s * 0.72, 0.54, z], 0.05);
  const t = new Kit().box(1.2, 0.86, 1.5, yl, [0, 0.46, -0.2], 0.16).box(0.5, 0.74, 0.8, C.glassDark, [0.36, 0.72, 0.28], 0.08, { glow: 'night', rough: 0.12 }).box(0.62, 0.1, 0.9, '#3f78d8', [0.36, 1.12, 0.28], 0.04).box(1.1, 0.62, 0.4, C.dark, [0, 0.4, -1.02], 0.12);
  const boom = new Kit(); for (const s of [1, -1]) for (const y of [0.13, -0.13]) boom.cube(0.07, 0.07, 2.7, '#f2544f', [s * 0.14, y, 1.3]); for (let i = 0; i < 6; i++) for (const s of [1, -1]) boom.cube(0.05, 0.36, 0.06, '#f2544f', [s * 0.14, 0, 0.2 + i * 0.44], { rot: [i % 2 ? 0.8 : -0.8, 0, 0] }); boom.cyl(0.2, 0.2, 0.34, C.dark, [0, 0, 2.66], { rot: [0, 0, PI / 2] });
  const hook = new Kit().cyl(0.025, 0.025, 1.3, C.dark, [0, -0.65, 0], { seg: 5 }).box(0.22, 0.26, 0.22, yl, [0, -1.34, 0], 0.05).torus(0.13, 0.05, C.metal, [0, -1.58, 0], { arc: 4.4, rot: [0, 0, 2.4] });
  return { body: k.build(), parts: { lamp: lamp([0.36, 1.2, 0.28]), turret: { geo: t.build(), at: [0, 1.04, -0.3] }, boom: { geo: boom.build(), at: [-0.2, 0.56, 0.3] }, hook: { geo: hook.build(), at: [0, 0, 2.7] } } };
});

// ───────── 踏切とロープウェイ ─────────

export const gateModel = () => once('gate', () => ({
  post: new Kit().cyl(0.16, 0.2, 0.2, C.dark, [0, 0.1, 0]).cyl(0.08, 0.08, 1.7, C.yellow, [0, 0.95, 0]).box(0.6, 0.16, 0.08, C.yellow, [0, 1.7, 0], 0.03, { rot: [0, 0, 0.7] }).box(0.6, 0.16, 0.08, C.dark, [0, 1.7, 0], 0.03, { rot: [0, 0, -0.7] }).build(),
  arm: (() => { const k = new Kit(); for (let i = 0; i < 6; i++) k.box(0.11, 0.11, 0.34, i % 2 ? C.white : C.red, [0, 0, 0.17 + i * 0.34], 0.03); return k.build(); })(),
}));
/** 踏切が閉まっているあいだ、ふんわり光る赤いあかり */
export const gateLamp = () => once('gateLamp', () => { const k = new Kit(); for (const s of [1, -1]) k.ball(0.11, C.red, [s * 0.16, 1.36, 0.1], { glow: 'always', lo: true }); return k.build(); });
export const gondolaModel = (c: string) => once(`gondola:${c}`, () => {
  const k = new Kit().box(0.16, 0.16, 0.7, C.dark, [0, 0, 0], 0.05).cyl(0.05, 0.05, 0.9, C.metal, [0, -0.4, 0], { seg: 8 });
  k.box(1.24, 0.16, 1.5, W, [0, -0.86, 0], 0.07).box(1.16, 0.62, 1.4, C.glassDark, [0, -1.2, 0], 0.14, { glow: 'night', rough: 0.12 }).box(1.26, 0.54, 1.52, c, [0, -1.66, 0], 0.18).box(1.28, 0.1, 1.54, W, [0, -1.5, 0], 0.04);
  for (const s of [1, -1]) for (const z of [0.66, -0.66]) k.box(0.1, 0.64, 0.1, c, [s * 0.54, -1.2, z], 0.03);
  // のっている人。窓からのぞいている
  for (const [x, z, h] of [[0.56, 0.24, C.blue], [0.56, -0.3, C.pink], [-0.56, 0, C.yellow]] as const) k.ball(0.17, C.skin, [x, -1.2, z], { scale: [0.6, 1, 1] }).ball(0.18, h, [x * 0.98, -1.1, z], { scale: [0.6, 0.6, 1] });
  return k.build();
});
/** 滑車。水平に回る、大きな輪 */
export const pulleyModel = () => once('pulley', () => { const k = new Kit().torus(0.72, 0.09, C.yellow, [0, 0, 0], { rot: [PI / 2, 0, 0] }).cyl(0.16, 0.16, 0.24, C.dark, [0, 0, 0]); for (let i = 0; i < 3; i++) k.cube(1.36, 0.07, 0.1, W, [0, 0, 0], { rot: [0, (i * PI) / 3, 0] }); return k.build(); });
/** お祝いのときだけ、車両やゴンドラに付ける旗かざり */
export const garland = () => once('garland', () => {
  const k = new Kit(), cols = [C.red, C.yellow, C.blue, C.green, C.pink];
  for (const s of [1, -1]) for (let i = 0; i < 6; i++) k.cyl(0.15, 0.01, 0.28, cols[(i + (s > 0 ? 0 : 2)) % 5]!, [s * 0.7, 0.66 - Math.sin((i / 5) * PI) * 0.1, -0.85 + i * 0.34], { seg: 3, scale: [0.3, 1, 1] });
  return k.ball(0.22, C.yellow, [0, 1, 0.4], { lo: true }).ball(0.2, C.pink, [0.24, 0.96, -0.2], { lo: true }).ball(0.2, '#7cd4ff', [-0.22, 0.98, -0.1], { lo: true }).build();
});

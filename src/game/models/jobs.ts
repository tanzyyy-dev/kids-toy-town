import { C } from '../config/palette';
import { Kit, once } from './kit';
import { BOX_COLORS, containerBox } from './ships';

/** 平和なときの「おてつだい」の形。ありものの部品を組み合わせて作る */
const PI = Math.PI;
const FLOWERS = [C.pink, C.yellow, C.white, C.purple, C.red] as const;
const flower = (k: Kit, x: number, z: number, n: number, y = 0) => k.cyl(0.03, 0.03, 0.3, C.leafA, [x, y + 0.15, z], { seg: 6 }).ball(0.14, FLOWERS[n % 5]!, [x, y + 0.36, z], { lo: true }).ball(0.06, C.yellow, [x, y + 0.48, z], { lo: true });
const crate = (k: Kit, x: number, y: number, z: number, s: number, ribbon: string) => k.box(s, s * 0.8, s, C.wood, [x, y + s * 0.4, z], 0.06).cube(s * 1.02, s * 0.82, s * 0.2, ribbon, [x, y + s * 0.4, z]);

/** 植える前：なえ木の鉢とスコップ */
export const saplings = () => once('jobSaplings', () => {
  const k = new Kit();
  [[-0.9, 0.2], [0, -0.3], [0.9, 0.25]].forEach(([x, z]) => k.cyl(0.3, 0.22, 0.4, C.orange, [x!, 0.2, z!], { seg: 14 }).cyl(0.04, 0.05, 0.5, C.brown, [x!, 0.6, z!], { seg: 8 }).ball(0.3, '#6fd06b', [x!, 0.98, z!], { rough: 0.6 }));
  return k.build();
});
/** 植えたあと：まるい花だんと、3本の木 */
export const grove = () => once('jobGrove', () => {
  const k = new Kit().cyl(1.75, 1.85, 0.16, C.cream, [0, 0.06, 0], { seg: 32 }).cyl(1.58, 1.58, 0.2, '#8d6a4a', [0, 0.08, 0], { seg: 32, rough: 0.9 });
  for (const [x, z, s] of [[0, -0.5, 1], [-0.95, 0.15, 0.72], [0.95, 0.2, 0.78]] as const) k.cyl(0.13 * s, 0.17 * s, 0.9 * s, C.brown, [x, 0.5 * s, z], { seg: 10 }).ball(0.78 * s, C.leafA, [x, 1.5 * s, z], { rough: 0.6 }).ball(0.52 * s, '#7ad873', [x + 0.3 * s, 1.95 * s, z + 0.2], { rough: 0.6 }).ball(0.1, C.pink, [x - 0.3 * s, 1.6 * s, z + 0.68 * s], { lo: true }).ball(0.1, C.pink, [x + 0.35 * s, 1.35 * s, z + 0.7 * s], { lo: true });
  for (let i = 0; i < 7; i++) { const a = PI * (0.08 + i * 0.14); flower(k, Math.cos(a) * 1.32, Math.sin(a) * 1.32, i, 0.16); }
  return k.build();
});
/** おまつりの前：かざりの入った木の箱 */
export const partyBoxes = () => once('jobPartyBoxes', () => { const k = new Kit(); crate(k, -0.6, 0, 0, 0.95, C.red); crate(k, 0.55, 0, 0.2, 0.8, C.yellow); crate(k, -0.1, 0.75, 0.1, 0.65, C.blue); return k.build(); });
/** おまつりの屋台と、まるい提灯 */
export const stall = () => once('jobStall', () => {
  const k = new Kit();
  k.box(2.5, 0.8, 1, C.wood, [0, 0.4, 0], 0.08).box(2.7, 0.12, 1.2, C.cream, [0, 0.84, 0], 0.05);
  for (const x of [-1.2, 1.2]) k.cyl(0.07, 0.07, 2.2, C.white, [x, 1.1, -0.45], { seg: 10 }).cyl(0.07, 0.07, 1.9, C.white, [x, 0.95, 0.55], { seg: 10 });
  for (let i = 0; i < 6; i++) { const x = -1.25 + i * 0.5; k.box(0.5, 0.1, 1.7, i % 2 ? C.white : C.red, [x, 2.16, 0.1], 0.03, { rot: [0.22, 0, 0] }).ball(0.25, i % 2 ? C.white : C.red, [x, 1.96, 0.93], { lo: true, scale: [1, 0.8, 0.35] }); }
  for (let i = 0; i < 5; i++) k.ball(0.2, [C.yellow, C.orange, C.pink, C.green, C.blue][i]!, [-1 + i * 0.5, 1.07, 0.15], { lo: true });
  for (const [x, c] of [[-1.75, C.red], [1.75, C.yellow]] as const) k.cyl(0.06, 0.08, 2, C.white, [x, 1, 0.5], { seg: 8 }).ball(0.34, c, [x, 2.05, 0.5], { glow: 'night' }).cyl(0.16, 0.16, 0.08, C.dark, [x, 2.38, 0.5], { seg: 12 });
  return k.build();
});
const boxOf = (k: Kit, c: number, at: readonly [number, number, number], ry = 0) => { const b = new Kit(); containerBox(b, 1.5, 0.62, 0.66, BOX_COLORS[c % 6]!, [0, 0, 0]); return k.kit(b, { at, rot: [0, ry, 0] }); };
/** 船からおろす前の、ばらばらの荷物 */
export const looseBoxes = () => once('jobLoose', () => { const k = new Kit(); crate(k, -0.8, 0, 0.1, 0.6, C.blue); crate(k, 0.1, 0, -0.25, 0.7, C.yellow); crate(k, 0.85, 0, 0.2, 0.55, C.red); return k.build(); });
/** きれいに積みあがった、色とりどりのコンテナ */
export const stackedBoxes = () => once('jobStack', () => {
  const k = new Kit().box(1.9, 0.12, 1.6, C.wood, [0, 0.06, 0], 0.04);
  [[0, 0.43, -0.38], [1, 0.43, 0.38], [2, 1.06, -0.38], [3, 1.06, 0.38], [4, 1.69, 0]].forEach(([c, y, z]) => boxOf(k, c!, [0, y!, z!]));
  return k.cyl(0.04, 0.04, 0.8, C.white, [0, 2.35, 0], { seg: 8 }).box(0.5, 0.3, 0.05, C.pink, [0.27, 2.6, 0], 0.03).build();
});
/** 海に浮かんだ、流れてきた木の葉や空き箱 */
export const driftwood = () => once('jobDrift', () => {
  const k = new Kit();
  crate(k, 0.7, -0.15, 0.3, 0.6, C.orange);
  for (const [x, z, r, c] of [[-0.8, 0.5, 0.4, '#7ad873'], [0, -0.7, 1.4, '#e0b860'], [-0.5, -0.4, 2.2, '#7ad873'], [1.2, -0.6, 0.2, '#e0b860']] as const) k.ball(0.34, c, [x, 0.06, z], { scale: [1.3, 0.2, 0.7], rot: [0, r, 0], lo: true });
  return k.cyl(0.16, 0.16, 1.5, C.wood, [-0.2, 0.06, 0.9], { seg: 10, rot: [0, 0.5, PI / 2] }).build();
});
/** きれいになった海に浮かべる、花の輪 */
export const flowerRing = () => once('jobFlowerRing', () => {
  const k = new Kit().torus(1.15, 0.16, C.leafA, [0, 0.06, 0], { rot: [PI / 2, 0, 0] });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; k.ball(0.24, FLOWERS[i % 5]!, [Math.cos(a) * 1.15, 0.22, Math.sin(a) * 1.15], { scale: [1, 0.7, 1], lo: true }).ball(0.09, C.yellow, [Math.cos(a) * 1.15, 0.4, Math.sin(a) * 1.15], { lo: true }); }
  return k.build();
});
/** 積みこむ前の、荷物の山 */
export const parcels = () => once('jobParcels', () => { const k = new Kit(); crate(k, -0.7, 0, 0.3, 0.7, C.red); crate(k, 0.2, 0, 0.35, 0.8, C.green); crate(k, -0.3, 0, -0.5, 0.75, C.yellow); crate(k, 0.8, 0, -0.35, 0.6, C.blue); return k.build(); });
/** 荷物をきれいに積んだ、2台つながった台車 */
export const loadedCart = () => once('jobCart', () => {
  const k = new Kit();
  for (const z of [-0.95, 0.95]) {
    k.box(1.3, 0.16, 1.6, C.yellow, [0, 0.36, z], 0.05);
    for (const x of [-0.6, 0.6]) for (const d of [-0.5, 0.5]) k.cyl(0.17, 0.17, 0.12, C.tire, [x, 0.17, z + d], { seg: 12, rot: [0, 0, PI / 2] });
    [[-0.3, -0.35, C.red], [0.3, -0.35, C.blue], [-0.3, 0.35, C.green], [0.3, 0.35, C.pink]].forEach(([x, d, c]) => crate(k, x as number, 0.44, z + (d as number), 0.56, c as string));
    crate(k, 0, 0.9, z, 0.6, C.yellow);
  }
  return k.cube(0.1, 0.08, 0.5, C.dark, [0, 0.3, 0]).build();
});
/** まるめた赤いじゅうたんと、花の鉢 */
export const carpetRoll = () => once('jobRoll', () => { const k = new Kit().cyl(0.32, 0.32, 1.3, C.red, [0, 0.32, -0.5], { seg: 18, rot: [0, 0, PI / 2] }).cyl(0.12, 0.12, 1.34, C.yellow, [0, 0.32, -0.5], { seg: 12, rot: [0, 0, PI / 2] }); for (const x of [-0.5, 0.5]) { k.cyl(0.24, 0.18, 0.34, C.white, [x, 0.17, 0.3], { seg: 12 }); flower(k, x, 0.3, x > 0 ? 1 : 0, 0.3); } return k.build(); });
/** お客さんを迎える、赤いじゅうたんと花のアーチ */
export const carpet = () => once('jobCarpet', () => {
  const k = new Kit().box(1.3, 0.06, 3, C.red, [0, 0.04, 0], 0.02).cube(0.08, 0.07, 3, C.yellow, [-0.55, 0.045, 0]).cube(0.08, 0.07, 3, C.yellow, [0.55, 0.045, 0]);
  for (const x of [-0.95, 0.95]) k.cyl(0.08, 0.1, 1.9, C.white, [x, 0.95, -0.7], { seg: 10 });
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI; k.ball(0.24, i % 2 ? C.leafA : FLOWERS[(i / 2) % 5]!, [Math.cos(a) * 0.95, 1.9 + Math.sin(a) * 0.7, -0.7], { lo: true }); }
  for (const x of [-0.95, 0.95]) for (const z of [0.2, 1.1]) { k.cyl(0.2, 0.15, 0.3, C.white, [x, 0.15, z], { seg: 12 }); flower(k, x, z, Math.round(z * 3 + x), 0.24); }
  return k.build();
});

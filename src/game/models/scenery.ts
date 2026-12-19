import { TRAY } from '../config/layout';
import { C } from '../config/palette';
import { Kit, once } from './kit';

const PI = Math.PI;
/** 道路の表面の高さ。車と動物はこの上に乗る */
export const ROAD_Y = 0.12;

/** 街の木。0: 赤い実のなる丸い木、1: とがった木 */
export const treeKit = (type: 0 | 1): Kit => {
  const k = new Kit();
  k.cyl(0.15, 0.2, 0.95, C.brown, [0, 0.46, 0], { seg: 12, rough: 0.7 });
  if (type === 0) {
    k.ball(0.95, C.leafA, [0, 1.75, 0], { rough: 0.6 }).ball(0.62, '#6fd06b', [0.48, 2.12, 0.28], { rough: 0.6 }).ball(0.55, '#4fb35a', [-0.56, 1.6, 0.3], { rough: 0.6 }).ball(0.5, '#7ad873', [-0.1, 2.5, 0.05], { rough: 0.6 });
    for (const [x, y, z] of [[0.5, 1.6, 0.78], [-0.28, 2.1, 0.82], [0.95, 1.95, 0.35], [-0.75, 1.5, 0.75]] as const) k.ball(0.13, C.red, [x, y, z], { lo: true });
  } else {
    k.cyl(0.3, 1, 0.95, C.leafB, [0, 1.25, 0], { seg: 18, rough: 0.6 }).cyl(0.2, 0.8, 0.85, '#48b77e', [0, 1.85, 0], { seg: 18, rough: 0.6 }).cyl(0.03, 0.58, 0.85, '#54c48a', [0, 2.45, 0], { seg: 18, rough: 0.6 });
  }
  return k;
};
export const treeModel = (type: 0 | 1) => once(`tree${type}`, () => treeKit(type).build());

/** 机の上に置いてある、ほかのおもちゃ（拡張建築エリアがある向き側の物を避ける） */
export const tableToys = (extDir: 'none' | 'east' | 'north' = 'none') => once(`tableToys:${extDir}`, () => {
  const k = new Kit();
  const y = TRAY.tableY;
  const hasEast = extDir === 'east';
  const hasNorth = extDir === 'north';
  const block = (x: number, z: number, s: number, c: string, dot: string, ry: number, up = 0) => {
    const b = new Kit().box(s, s, s, c, [0, s / 2, 0], s * 0.12);
    b.cyl(s * 0.3, s * 0.3, 0.06, dot, [0, s + 0.005, 0], { seg: 24 }).cyl(s * 0.3, s * 0.3, 0.06, dot, [0, s / 2, s / 2 + 0.005], { rot: [PI / 2, 0, 0], seg: 24 }).cyl(s * 0.3, s * 0.3, 0.06, dot, [s / 2 + 0.005, s / 2, 0], { rot: [0, 0, PI / 2], seg: 24 });
    k.kit(b, { at: [x, y + up, z], rot: [0, ry, 0] });
  };
  // 奥の積み木
  block(-30, -22, 4, C.blue, C.white, 0.3); block(-25.4, -25.4, 4, C.yellow, C.red, -0.2); block(-28.2, -23.6, 3.4, C.red, C.yellow, 0.1, 4);
  if (!hasEast) block(31, -17, 3.6, C.green, C.white, 0.5);
  if (!hasNorth) { block(8, -29, 3.4, C.pink, C.white, 0.25); block(12.2, -29.6, 3.4, C.purple, C.yellow, -0.15); }
  // 輪投げ
  k.cyl(2, 2.2, 0.5, C.wood, [-36, y + 0.25, 2], { seg: 30 }).cyl(0.3, 0.36, 4.6, C.wood, [-36, y + 2.4, 2]);
  [[1.7, C.red], [1.5, C.orange], [1.3, C.yellow], [1.1, C.green], [0.9, C.blue]].forEach(([r, c], i) => k.torus(r as number, 0.42, c as string, [-36, y + 0.95 + i * 0.78, 2], { rot: [PI / 2, 0, 0] }));
  // クレヨン
  const crayon = (x: number, z: number, ry: number, c: string) => k.kit(new Kit().cyl(0.6, 0.6, 5, c, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 20 }).cyl(0.62, 0.62, 3.2, C.white, [0, 0, -0.2], { rot: [PI / 2, 0, 0], seg: 20 }).cyl(0.18, 0.56, 1, c, [0, 0, 3], { rot: [PI / 2, 0, 0], seg: 20 }), { at: [x, y + 0.62, z], rot: [0, ry, 0] });
  crayon(-13, 27, 1.2, C.blue); crayon(-17.4, 29.4, 1.75, C.orange);
  if (!hasEast) { crayon(33, 12, 0.35, C.red); crayon(35.6, 9, 0.1, C.green); }
  // ボール
  k.ball(2.3, C.white, [14, y + 2.2, 28.4]).torus(2.28, 0.14, C.red, [14, y + 2.2, 28.4], { rot: [0.5, 0.4, 0] }).torus(2.28, 0.14, C.blue, [14, y + 2.2, 28.4], { rot: [0.5, 1.5, 0.4] }).torus(2.28, 0.14, C.yellow, [14, y + 2.2, 28.4], { rot: [1.7, 0.3, 0] });
  return k.build();
});
/** 追い返したお祝いの、ならんだ旗 */
export const bunting = (n: number, len: number) => once(`bunting${n}`, () => {
  const k = new Kit(), cols = [C.red, C.yellow, C.blue, C.green, C.pink, C.orange];
  for (let i = 0; i <= n; i++) k.cyl(0.05, 0.07, 2.3, C.white, [i * len, 1.15, 0], { seg: 8 }).ball(0.12, C.yellow, [i * len, 2.36, 0], { lo: true });
  for (let i = 0; i < n; i++) for (let j = 0; j < 7; j++) { const u = (j + 0.5) / 7, y = 2.2 - Math.sin(u * Math.PI) * 0.5; k.cyl(0.2, 0.01, 0.36, cols[(i * 7 + j) % 6]!, [(i + u) * len, y - 0.2, 0], { seg: 3, scale: [1, 1, 0.2] }).cube(len / 7 + 0.02, 0.03, 0.03, C.white, [(i + u) * len, y, 0], { rot: [0, 0, -Math.cos(u * Math.PI) * 0.5] }); }
  return k.build();
});

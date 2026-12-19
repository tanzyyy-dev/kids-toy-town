import * as THREE from 'three';
import { C } from '../../config/palette';
import { lampKit } from '../../models/buildings';
import { Kit, once } from '../../models/kit';
import { treeKit } from '../../models/scenery';
import { DECOR, type Decor, type DecorKind } from '../decor';
import { LANES } from '../paths';
import type { BuildSiteLayout, BuildTheme } from '../types';

const PI = Math.PI;
const PETALS = [[C.pink, C.white], [C.yellow, C.red], [C.purple, '#a9def5']] as const;
const BENCH: Record<BuildTheme, string> = { castle: C.red, ship: C.wood, space: '#4dabf7', dino: '#c98d5b' };

/** 1つずつの形。街にある木・街灯・ベンチと同じ大きさで作る */
function piece(kind: DecorKind, theme: BuildTheme, n: number): Kit {
  const k = new Kit(), [a, b] = PETALS[n % PETALS.length]!;
  switch (kind) {
    case 'tree': return treeKit(0);
    case 'pine': return treeKit(1);
    case 'lamp': return lampKit();
    case 'shrub': return k.ball(0.42, C.leafA, [0, 0.3, 0], { rough: 0.6 }).ball(0.3, '#6fd06b', [0.28, 0.26, 0.14], { rough: 0.6, lo: true }).ball(0.26, C.leafB, [-0.28, 0.22, 0.1], { rough: 0.6, lo: true });
    case 'topiary': return k.cyl(0.32, 0.26, 0.4, C.orange, [0, 0.2, 0]).cyl(0.34, 0.34, 0.08, C.white, [0, 0.42, 0]).ball(0.42, C.leafB, [0, 0.82, 0], { rough: 0.6 }).ball(0.28, C.leafA, [0, 1.36, 0], { rough: 0.6 });
    case 'fern':
      for (let i = 0; i < 6; i++) { const r = (i / 6) * PI * 2; k.ball(0.3, i % 2 ? C.leafB : '#5fc46a', [Math.cos(r) * 0.26, 0.26, Math.sin(r) * 0.26], { lo: true, scale: [0.35, 1.2, 0.35], rot: [Math.sin(r) * 0.8, 0, -Math.cos(r) * 0.8], rough: 0.6 }); }
      return k;
    case 'flowers':
      for (const [x, z, c] of [[0, 0, a], [0.28, 0.16, b], [-0.2, 0.26, a], [0.1, -0.28, b]] as const) k.ball(0.11, c, [x, 0.12, z], { lo: true }).ball(0.045, C.yellow, [x, 0.22, z], { lo: true });
      return k;
    case 'bed':
      k.box(2, 0.26, 0.9, C.white, [0, 0.12, 0], 0.08).box(1.78, 0.2, 0.68, C.leafB, [0, 0.2, 0], 0.06, { rough: 0.8 });
      for (let i = 0; i < 10; i++) k.ball(0.12, i % 2 ? a : b, [-0.72 + (i % 5) * 0.36, 0.36, i < 5 ? -0.17 : 0.17], { lo: true });
      return k;
    case 'bench': {
      const c = BENCH[theme];
      return k.box(1.2, 0.1, 0.4, c, [0, 0.4, 0], 0.04).box(1.2, 0.34, 0.1, c, [0, 0.64, -0.18], 0.04).cube(0.1, 0.36, 0.34, C.navy, [0.45, 0.2, 0]).cube(0.1, 0.36, 0.34, C.navy, [-0.45, 0.2, 0]);
    }
    case 'bollard': return k.cyl(0.22, 0.26, 0.5, C.dark, [0, 0.25, 0], { seg: 10 }).cyl(0.28, 0.28, 0.14, C.yellow, [0, 0.5, 0], { seg: 10 });
    case 'ring':
      k.box(0.12, 1.3, 0.12, C.white, [0, 0.65, 0], 0.03).torus(0.3, 0.1, C.red, [0, 1.05, 0.12]);
      for (const r of [0, PI / 2, PI, PI * 1.5]) k.cube(0.14, 0.14, 0.23, C.white, [Math.cos(r) * 0.3, 1.05 + Math.sin(r) * 0.3, 0.12]);
      return k;
    case 'dinghy': return k.ball(0.5, [C.red, C.yellow, C.green][n % 3]!, [0, 0.02, 0], { scale: [0.72, 0.5, 1.5] }).ball(0.4, C.cream, [0, 0.16, 0], { scale: [0.7, 0.3, 1.5] }).box(0.6, 0.06, 0.2, C.wood, [0, 0.3, 0.1], 0.02);
    case 'crates': return k.box(0.8, 0.7, 0.8, C.wood, [0, 0.35, 0], 0.06).box(0.84, 0.12, 0.84, C.brown, [0, 0.36, 0], 0.03).box(0.6, 0.55, 0.6, C.blue, [0.1, 0.97, 0], 0.06);
    case 'rock': return k.ball(0.62, '#b3a695', [0, 0.26, 0], { scale: [1.15, 0.75, 0.95], lo: true, rough: 0.9 }).ball(0.4, '#c2b6a5', [0.5, 0.18, 0.3], { scale: [1, 0.8, 1], lo: true, rough: 0.9 });
    case 'eggs':
      k.torus(0.55, 0.16, '#b98a5e', [0, 0.14, 0], { rot: [PI / 2, 0, 0], rough: 0.85 });
      for (const [x, z, c] of [[-0.2, 0.1, '#fff0d2'], [0.22, 0.14, '#bfe8c8'], [0, -0.22, '#bfe0f7']] as const) k.ball(0.24, c, [x, 0.38, z], { scale: [0.9, 1.25, 0.9] }).ball(0.06, C.orange, [x, 0.5, z + 0.19], { lo: true });
      return k;
    case 'beacon': return k.cyl(0.14, 0.18, 0.36, C.dark, [0, 0.18, 0], { seg: 10 }).ball(0.16, '#7cc4ff', [0, 0.42, 0], { glow: 'always', lo: true });
    case 'stand':
      for (let i = 0; i < 3; i++) k.box(3.6, 0.3 * (i + 1), 0.62, i % 2 ? C.white : '#4dabf7', [0, 0.15 * (i + 1), 0.62 - i * 0.62], 0.05);
      for (const x of [-1.75, 1.75]) k.cyl(0.04, 0.05, 1.6, C.white, [x, 1.3, -0.8], { seg: 8 }).box(0.5, 0.3, 0.04, x < 0 ? C.red : C.yellow, [x + 0.28, 1.94, -0.8], 0.01);
      return k;
    case 'scope': return k.cyl(0.07, 0.22, 0.95, C.navy, [0, 0.48, 0], { seg: 10 }).cyl(0.15, 0.11, 0.7, C.white, [0, 1.15, 0.06], { rot: [PI / 2 - 0.45, 0, 0], seg: 12 }).cyl(0.17, 0.17, 0.12, C.orange, [0, 1.3, 0.38], { rot: [PI / 2 - 0.45, 0, 0], seg: 12 });
    case 'antenna': return k.box(1, 0.2, 1, C.white, [0, 0.1, 0], 0.05).cyl(0.09, 0.13, 0.8, C.metal, [0, 0.55, 0], { seg: 10 }).cyl(0.62, 0.14, 0.3, C.white, [0, 1.15, 0.18], { rot: [PI / 2 - 0.7, 0, 0], seg: 18 }).ball(0.09, C.red, [0, 1.5, 0.52], { glow: 'always', lo: true });
    case 'globe': return k.cyl(0.5, 0.62, 0.34, C.navy, [0, 0.17, 0]).ball(0.62, '#ffb45e', [0, 1.06, 0]).torus(0.92, 0.07, '#ffe29a', [0, 1.06, 0], { rot: [PI / 2 - 0.4, 0.25, 0], glow: 'night' });
  }
}

const place = (k: Kit, list: readonly Decor[], theme: BuildTheme, yAt: (x: number, z: number, kind: DecorKind) => number) => {
  for (const [kind, x, z, ry = 0, n = 0] of list) k.kit(piece(kind, theme, n), { at: [x, yAt(x, z, kind), z], rot: [0, ry, 0] });
};
/** 置く高さ。港だけは、岸壁・手前の桟橋・水面で変わる */
const heightOf = (theme: BuildTheme) => (_x: number, z: number, kind: DecorKind) =>
  theme !== 'ship' ? 0.04 : kind === 'dinghy' ? -0.16 : z > 11 ? 0.16 : 0.12;

/** 周回コースの道 */
function track(k: Kit, theme: BuildTheme, color: string, y: number) {
  const l = LANES[theme], s = new THREE.Shape(), h = new THREE.Path(), w = 0.75;
  s.absellipse(l.cx, -l.cz, l.rx + w, l.rz + w, 0, PI * 2, false, 0);
  // 中の芝は、道の幅が残るときだけ抜く
  if (l.rz > w + 0.2) { h.absellipse(l.cx, -l.cz, l.rx - w, l.rz - w, 0, PI * 2, true, 0); s.holes.push(h); }
  k.slab(s, 0.05, color, y, { rough: 0.9 });
}

/** いつもある景色 */
export function addBaseDecor(k: Kit, site: BuildSiteLayout) {
  const t = site.theme;
  if (t === 'ship') {
    // 手前の桟橋の遊歩道
    k.box(29, 0.2, 2, C.wood, [0, 0.05, 13.1], 0.06, { rough: 0.8 });
    for (let x = -14; x <= 14; x += 1) k.cube(0.05, 0.02, 1.96, '#b57b43', [x, 0.16, 13.1]);
    for (let x = -13; x <= 13; x += 6.5) k.cyl(0.16, 0.16, 0.7, '#b57b43', [x, -0.15, 12.1], { seg: 10 });
  }
  place(k, DECOR[t].base, t, heightOf(t));
}

/** 大完成したあとの景色。クレーンと資材置き場のあとも、ここでうめる */
export const doneDecorModel = (site: BuildSiteLayout) =>
  once(`bsite-done:${site.theme}`, () => {
    const k = new Kit(), t = site.theme;
    if (t === 'castle') track(k, t, '#f3e6c4', 0.03);
    if (t === 'dino') {
      track(k, t, '#e7d6b2', 0.05);
      // ひろばの土に、足あと
      for (let i = 0; i < 6; i++) { const x = -7.4 + i * 0.2, z = 4.4 - i * 1.15; k.ball(0.2, '#c9b184', [x + (i % 2 ? 0.28 : -0.28), 0.14, z], { scale: [1, 0.1, 1.2], lo: true, rough: 0.9 }); }
    }
    place(k, DECOR[t].done, t, (x, z, kind) => heightOf(t)(x, z, kind) + (t === 'space' && Math.abs(x) < 12 && Math.abs(z) < 9.6 ? 0.08 : 0));
    return k.build();
  });

/** 街灯の足もとの明かりを置く場所（街灯の頭は、向いている方へ 0.56 出ている） */
export const lampSpots = (theme: BuildTheme, done: boolean) =>
  [...DECOR[theme].base, ...(done ? DECOR[theme].done : [])].flatMap(([kind, x, z, ry = 0]) => (kind === 'lamp' ? [[x + Math.sin(ry) * 0.8, z + Math.cos(ry) * 0.8] as const] : []));

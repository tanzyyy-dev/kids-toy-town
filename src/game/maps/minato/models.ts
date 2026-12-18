import * as THREE from 'three';
import { C } from '../../config/palette';
import { NODE_TRIM, ROAD_HALF } from '../roads';
import { door, shrub, windowUnit } from '../../models/buildings';
import { apron, type Draw, flag, heart, PAD, star } from '../../models/facilities';
import { Kit, once, roundRect } from '../../models/kit';
import { ROAD_Y } from '../../models/scenery';
import { BOX_COLORS, containerBox, lifeRing } from '../../models/ships';
import { BREAKWATER, EDGES, NODES, PIER, QUAY, SEA_Y, TRAY } from './layout';

/** みなとタウンだけで使う模型。港の設備、4つの施設、灯台や海の生きもの */
const PI = Math.PI;
const X = TRAY.halfX, Z = TRAY.halfZ, CONC = '#d5d9e0', CONC_D = '#b8bfcb', TOP = 0.06;
const rect = (x0: number, z0: number, x1: number, z1: number, r = 0.02) => roundRect(x1 - x0, z1 - z0, r, (x0 + x1) / 2, (z0 + z1) / 2);

/** 陸の形。北は街、南のふちが岸壁、東に防波堤がのびる */
function land(): THREE.Shape {
  const s = new THREE.Shape(), r = 3.2, p = (x: number, z: number) => [x, -z] as const, b = BREAKWATER;
  s.moveTo(...p(-X, QUAY)); s.lineTo(...p(-X, -Z + r)); s.quadraticCurveTo(...p(-X, -Z), ...p(-X + r, -Z)); s.lineTo(...p(X - r, -Z)); s.quadraticCurveTo(...p(X, -Z), ...p(X, -Z + r));
  s.lineTo(...p(X, b.z1 - 1)); s.quadraticCurveTo(...p(X, b.z1), ...p(X - 1.2, b.z1)); s.lineTo(...p(b.x0 + 1, b.z1)); s.quadraticCurveTo(...p(b.x0, b.z1), ...p(b.x0, b.z1 - 1)); s.lineTo(...p(b.x0, QUAY)); s.closePath();
  return s;
}

export const groundModel = () => once('ground', () => {
  const k = new Kit(), y = TRAY.tableY;
  // トレイ：白いふちの中に、海の水がたまっている
  k.slab(roundRect(X * 2 + 0.9, Z * 2 + 0.9, 3.6), 0.5, '#4ab3d8', y, { bevel: 0.16 });
  const rim = roundRect(X * 2 + 1.5, Z * 2 + 1.5, 3.9); rim.holes.push(roundRect(X * 2, Z * 2, 3.2)); k.slab(rim, 0.74, C.tray, y + 0.42, { bevel: 0.14 });
  k.slab(land(), 0.7, CONC, TOP - 0.7, { rough: 0.85 });
  // 北の芝生と、住宅街
  const grass = { rough: 0.88 };
  k.slab(roundRect(X * 2 - 0.1, 14.6, 3.1, 0, -12.7), 0.03, C.grass, TOP - 0.01, grass);
  k.slab(rect(-X + 0.05, -8, -16.1, 2.4, 0.4), 0.035, C.grass, TOP - 0.01, grass);
  k.slab(rect(-13, -15.2, -1, -6.3, 0.6), 0.04, '#8fd06f', TOP - 0.01, grass).slab(rect(1, -15.2, 13, -6.3, 0.6), 0.04, '#8fd06f', TOP - 0.01, grass);
  // 浜辺
  k.slab(rect(-X + 0.05, 2.1, -18.3, QUAY + 0.1, 0.9), 0.07, C.sand, TOP - 0.02, { rough: 0.95 });
  for (const [x, z, c] of [[-21.6, 3.4, C.pink], [-19.6, 3.6, C.white], [-20.7, 2.9, C.orange]] as const) k.ball(0.12, c, [x, 0.14, z], { scale: [1, 0.5, 1], lo: true });

  // 歩道 → 道路。外がわの輪と、まんなかの縦の道、台の外へ続く道
  const cz = (NODES.nw.z + NODES.w.z) / 2, dz = NODES.w.z - NODES.nw.z, curb = ROAD_HALF + 0.3, walk = { rough: 0.75 }, asphalt = { rough: 0.82 };
  const ring = (h: number) => { const s = roundRect(28 + h * 2, dz + h * 2, 2.4 + (h - ROAD_HALF), 0, cz); s.holes.push(roundRect(28 - h * 2, dz - h * 2, 1, 0, cz)); return s; };
  for (const [h, yy, c, o] of [[curb, 0.035, C.roadEdge, walk], [ROAD_HALF, ROAD_Y - 0.06, C.road, asphalt]] as const) {
    k.slab(ring(h), 0.06, c, yy + (h === curb ? 0.02 : 0), o).slab(rect(-h, NODES.n.z, h, NODES.c.z), 0.06, c, yy + (h === curb ? 0.02 : 0), o);
    for (const s of [1, -1]) k.slab(s > 0 ? rect(14, NODES.ne.z - h, X + 0.1, NODES.ne.z + h) : rect(-X - 0.1, NODES.nw.z - h, -14, NODES.nw.z + h), 0.06, c, yy + (h === curb ? 0.02 : 0), o);
  }
  const L = ROAD_Y + 0.004;
  for (const [a, b] of EDGES) {
    const A = NODES[a] as { x: number; z: number; signal?: boolean }, B = NODES[b] as typeof A, flat = A.z === B.z, len = Math.abs(flat ? B.x - A.x : B.z - A.z), dir = Math.sign(flat ? B.x - A.x : B.z - A.z);
    for (let d = NODE_TRIM + 1; d < len - NODE_TRIM - 0.6; d += 1.5) { const px = flat ? A.x + dir * d : A.x, pz = flat ? A.z : A.z + dir * d; if (Math.abs(px) < X) k.flat(flat ? 0.8 : 0.13, flat ? 0.13 : 0.8, C.mark, px, L, pz); }
    for (const [n, s] of [[A, dir], [B, -dir]] as const) if (n.signal) for (let i = 0; i < 6; i++) { const o = -1.55 + i * 0.62; if (flat) k.flat(0.75, 0.32, C.mark, n.x + s * 2.2, L, n.z + o); else k.flat(0.32, 0.75, C.mark, n.x + o, L, n.z + s * 2.2); }
  }

  // 岸壁：黄色いふち、係留柱、タイヤのクッション
  for (let i = 0; i < 48; i++) { const x = -18 + i * 0.8; if (x < BREAKWATER.x0 - 0.3) k.cube(0.42, 0.05, 0.22, i % 2 ? C.dark : C.yellow, [x, TOP + 0.02, QUAY - 0.13], { rough: 0.6 }); }
  for (let x = -12.9; x < 19; x += 3.1) k.cyl(0.14, 0.17, 0.3, C.dark, [x, 0.2, QUAY - 0.42]).ball(0.19, C.dark, [x, 0.38, QUAY - 0.42], { scale: [1, 0.55, 1], lo: true });
  for (let x = -14.2; x < 19; x += 1.55) k.torus(0.2, 0.09, C.tire, [x, -0.18, QUAY + 0.05], { rough: 0.85 });
  k.flat(37, 0.1, C.white, 0.6, TOP + 0.012, 2.72);
  // ターミナルの白線と、クレーンのレール
  for (const zz of [0.15, 2.5]) k.cube(13.2, 0.04, 0.1, CONC_D, [11, TOP + 0.02, zz]);
  for (const x of [5.75, 9.2, 12.8, 16.3]) k.flat(0.1, 5.6, C.yellow, x, TOP + 0.012, -0.1);
  // 倉庫の前の荷さばき場
  k.slab(rect(16.9, -13, X - 0.1, 3, 0.2), 0.03, CONC_D, TOP - 0.005, { rough: 0.9 });
  for (const z of [-8, -2.2]) k.flat(4.6, 0.12, C.yellow, 19.6, TOP + 0.03, z);

  // 防波堤と、消波ブロック
  k.slab(rect(BREAKWATER.x0 + 0.1, QUAY + 0.4, X - 0.05, BREAKWATER.z1 - 0.1, 0.8), 0.05, '#e8ebf0', TOP, { rough: 0.85 });
  const tetra = (x: number, z: number, s: number, a: number) => { const t = new Kit(); for (const r of [[0, 0, 0], [1.9, 0, 0], [1.9, 2.1, 0], [1.9, 4.2, 0]] as const) t.kit(new Kit().cyl(0.13, 0.2, 0.62, CONC_D, [0, 0.26, 0], { seg: 8, rough: 0.9 }), { rot: [r[0], r[1], r[2]] }); k.kit(t, { at: [x, SEA_Y + 0.16, z], rot: [a, a * 2, a], scale: s }); };
  for (let i = 0; i < 9; i++) tetra(20 + (i % 5) * 0.62, BREAKWATER.z1 + 0.35 + (i % 2) * 0.35, 1, i * 1.3);
  for (let i = 0; i < 7; i++) tetra(BREAKWATER.x0 - 0.2, 10.6 + i * 0.62, 0.9, i * 2.1);

  // 花だんとベンチ、草花
  const bench = (x: number, z: number, ry: number) => k.kit(new Kit().box(1.2, 0.1, 0.4, C.wood, [0, 0.4, 0], 0.04).box(1.2, 0.34, 0.1, C.wood, [0, 0.64, -0.18], 0.04).cube(0.1, 0.36, 0.34, C.navy, [0.45, 0.2, 0]).cube(0.1, 0.36, 0.34, C.navy, [-0.45, 0.2, 0]), { at: [x, TOP, z], rot: [0, ry, 0] });
  bench(-14.9, 2.4, 0); bench(-3.4, 1.6, 0); bench(21.9, 9, -PI / 2);
  const flowers = (x: number, z: number, w: number, d: number, cols: string[]) => {
    k.box(w, 0.2, d, '#c98d5b', [x, 0.13, z], 0.08).box(w - 0.16, 0.12, d - 0.16, C.leafB, [x, 0.2, z], 0.05, { rough: 0.9 });
    for (let a = 0; a * 0.36 < w - 0.3; a++) for (let b = 0; b * 0.36 < d - 0.2; b++) k.ball(0.11, cols[(a + b) % cols.length]!, [x - w / 2 + 0.24 + a * 0.36, 0.34 + ((a * 7 + b * 3) % 3) * 0.03, z - d / 2 + 0.2 + b * 0.36], { lo: true });
  };
  flowers(-14.9, 1.2, 1.5, 0.7, [C.pink, C.white, C.yellow]); flowers(5.5, -2.2, 0.7, 1, [C.red, C.white, C.yellow]); flowers(-3.6, 0.3, 0.8, 1.1, [C.purple, C.white, C.pink]); flowers(-12.2, -7, 1.1, 0.8, [C.orange, C.white]); flowers(12.3, -7, 1.1, 0.8, [C.red, C.yellow]);
  for (const [x, z, r] of [[-21.9, -10, 0.4], [-21.6, -2.2, 0.36], [-16.6, -13.6, 0.34], [16.4, -8.6, 0.32], [2, -19, 0.36], [-15, -19, 0.36], [15.2, -19.1, 0.4], [-11.8, -12.4, 0.3], [12.2, -12, 0.3]] as const) k.ball(r, C.leafA, [x, r * 0.8, z], { rough: 0.8 }).ball(r * 0.75, '#74d171', [x + r * 0.8, r * 0.6, z + r * 0.3], { lo: true, rough: 0.8 });
  for (let i = 0; i < 70; i++) { const x = -21.6 + ((i * 7.31) % 43.2), z = -19.3 + ((i * 3.77) % 1.4) + (i % 3 ? 0 : 5.2); if (Math.abs(x) < 1.9 && z > -18) continue; if (z > -17.9 && z < -14.5) continue; if (z > -15 && Math.abs(Math.abs(x) - 14) < 2) continue; k.ball(0.08, [C.white, C.yellow, C.pink, '#b7ecff'][i % 4]!, [x, 0.13, z], { lo: true }); }
  // 積んだ木箱とたる
  for (const [x, z] of [[-13.6, 0.9], [-15.2, -1.6], [5.6, 2.2], [16.6, 1.8]] as const) k.box(0.62, 0.56, 0.62, C.wood, [x, 0.36, z], 0.05).box(0.5, 0.46, 0.5, C.brown, [x + 0.62, 0.3, z + 0.2], 0.05).cyl(0.24, 0.24, 0.56, C.blue, [x - 0.1, 0.34, z - 0.66], { seg: 14 });
  return k.build();
});

/** 海の水面。トレイの角に合わせて、すみをまるくする */
export const waterGeometry = () => once('water', () => {
  const s = new THREE.Shape(), r = 3.2, p = (x: number, z: number) => [x, -z] as const;
  s.moveTo(...p(-X, QUAY - 0.3)); s.lineTo(...p(X, QUAY - 0.3)); s.lineTo(...p(X, Z - r)); s.quadraticCurveTo(...p(X, Z), ...p(X - r, Z)); s.lineTo(...p(-X + r, Z)); s.quadraticCurveTo(...p(-X, Z), ...p(-X, Z - r)); s.closePath();
  return new THREE.ShapeGeometry(s, 12).rotateX(-PI / 2);
});

// ───────── 倒れることがある設備 ─────────

export const warehouseModel = (v: number) => once(`warehouse${v}`, () => {
  const k = new Kit(), [wall, roof, d] = ([['#ffd9c2', '#e8604f', '#4d9de0'], ['#d4ecf7', '#3f8fd6', '#f2b134'], ['#dcf2d4', '#3fae8c', '#ef7a5f']] as const)[v % 3]!;
  k.box(5, 0.14, 3.7, CONC, [0, 0.07, 0], 0.05).box(4.6, 2.2, 3.3, wall, [0, 1.2, 0], 0.1);
  // かまぼこ屋根
  const a = new THREE.Shape(); a.moveTo(-1.8, 0); a.quadraticCurveTo(-1.5, 1.05, 0, 1.12); a.quadraticCurveTo(1.5, 1.05, 1.8, 0); a.closePath();
  const g = new THREE.ExtrudeGeometry(a, { depth: 4.8, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 12 }); g.translate(0, 0, -2.4); g.rotateY(PI / 2); k.add(g, roof, { at: [0, 2.28, 0] });
  for (let i = 0; i < 5; i++) k.torus(1.78, 0.05, '#ffffff', [-2 + i, 2.26, 0], { arc: PI, rot: [0, PI / 2, 0], scale: [1, 0.66, 1] });
  // 大きなシャッター
  k.box(2, 1.66, 0.1, C.white, [0, 0.92, 1.64], 0.05).box(1.8, 1.5, 0.12, d, [0, 0.88, 1.66], 0.04); for (let i = 0; i < 5; i++) k.cube(1.72, 0.04, 0.14, C.white, [0, 0.36 + i * 0.28, 1.67]);
  for (const x of [-1.66, 1.66]) windowUnit(k, x, 1.3, 1.66, 0.6, 0.6); windowUnit(k, 2.3, 1.3, 0, 1, 0.6, C.white, PI / 2); windowUnit(k, -2.3, 1.3, 0, 1, 0.6, C.white, -PI / 2);
  // 番号のかわりの、まるい印
  for (let i = 0; i <= v; i++) k.ball(0.17, C.yellow, [(i - v / 2) * 0.46, 2.62, 1.78], { scale: [1, 1, 0.5] });
  return k.build();
});

/** コンテナ1つ。4つを積んで1組にする */
export const BOX = { w: 2.5, h: 0.98, d: 0.98 };
export const containerModel = (c: number) => once(`container${c}`, () => { const k = new Kit(); containerBox(k, BOX.w, BOX.h, BOX.d, BOX_COLORS[c % 6]!, [0, 0, 0]); for (const s of [1, -1]) k.cube(0.03, 0.8, 0.05, C.white, [s * 1.262, 0, 0.1]).cube(0.03, 0.8, 0.05, C.white, [s * 1.262, 0, -0.1]); return k.build(); });

/** ガントリークレーン。腕が海の上へのびる */
export const CRANE = { boom: 5.1, z0: -1.6, z1: 5.4 };
export const gantryModel = () => once('gantry', () => {
  const k = new Kit(), o = '#ff6f59', w = C.white, B = CRANE.boom;
  for (const x of [1.7, -1.7]) {
    for (const z of [1.2, -1.15]) k.box(0.34, 4.6, 0.34, o, [x, 2.5, z], 0.08).box(0.5, 0.3, 0.8, C.dark, [x, 0.18, z], 0.08);
    k.box(0.28, 0.28, 2.5, o, [x, 1.9, 0], 0.07).box(0.3, 0.34, 2.7, o, [x, 4.6, 0], 0.08).box(0.2, 3.2, 0.2, w, [x, 3.2, 0], 0.05, { rot: [0.82, 0, 0] });
  }
  for (const z of [1.2, -1.15]) k.box(3.7, 0.36, 0.34, o, [0, 4.6, z], 0.08);
  for (const x of [0.42, -0.42]) k.box(0.2, 0.3, CRANE.z1 - CRANE.z0, w, [x, B, (CRANE.z0 + CRANE.z1) / 2], 0.05);
  for (let z = CRANE.z0; z <= CRANE.z1; z += 0.87) k.cube(1, 0.12, 0.14, o, [0, B, z]);
  // 塔と、腕をつる線
  k.box(0.3, 1.9, 0.3, o, [0.5, 6, 0.9], 0.07).box(0.3, 1.9, 0.3, o, [-0.5, 6, 0.9], 0.07).box(1.4, 0.26, 0.3, o, [0, 6.9, 0.9], 0.07).ball(0.15, C.red, [0, 7.14, 0.9], { glow: 'always' });
  for (const x of [0.46, -0.46]) k.cyl(0.035, 0.035, 4.5, C.dark, [x, 6, 3.02], { rot: [PI / 2 + 0.44, 0, 0], seg: 5 }).cyl(0.035, 0.035, 2.9, C.dark, [x, 6, -0.3], { rot: [PI / 2 - 0.72, 0, 0], seg: 5 });
  k.box(0.94, 0.76, 0.9, '#4dabf7', [1.1, 4.16, 0.5], 0.12).box(0.98, 0.34, 0.6, C.glassDark, [1.12, 4.2, 0.62], 0.05, { glow: 'night', rough: 0.12 });
  return k.build();
});
export const trolleyModel = () => once('trolley', () => new Kit().box(1.1, 0.26, 0.62, C.yellow, [0, 0, 0], 0.07).cyl(0.13, 0.13, 1, C.dark, [0, -0.16, 0], { rot: [0, 0, PI / 2] }).build());
/** つり具。線は y 方向にのばして使う */
export const spreaderModel = () => once('spreader', () => new Kit().box(1.7, 0.14, 0.7, C.yellow, [0, 0, 0], 0.05).box(0.3, 0.2, 0.3, C.dark, [0, 0.12, 0], 0.05).build());

export const pierModel = (v: number) => once(`pier${v}`, () => {
  const k = new Kit(), L = (PIER.z1 - PIER.z0) / 2;
  for (let i = 0; i < 10; i++) k.box(PIER.half * 2, 0.13, L / 10 - 0.04, i % 2 ? '#d9a66b' : '#cf9a5e', [0, 0, -L / 2 + (i + 0.5) * (L / 10)], 0.03, { rough: 0.8 });
  for (const z of [-L / 2 + 0.5, 0, L / 2 - 0.5]) for (const x of [PIER.half - 0.08, -PIER.half + 0.08]) k.cyl(0.13, 0.15, 1.2, C.brown, [x, -0.3, z], { rough: 0.8 }).cyl(0.16, 0.16, 0.1, C.white, [x, 0.34, z]);
  for (const x of [PIER.half - 0.08, -PIER.half + 0.08]) k.cyl(0.04, 0.04, L - 1, C.cream, [x, 0.2, 0], { rot: [PI / 2, 0, 0], seg: 6 });
  if (v) lifeRing(k, [0.78, 0.5, 0], 0.24, [0, PI / 2, 0]);
  return k.build();
});
/** つないである小舟 */
export const boatModel = (v: number) => once(`boat${v}`, () => {
  const k = new Kit(), c = [C.green, C.orange, C.purple][v % 3]!, s = new THREE.Shape(), w = 0.72, f = 1.5;
  s.moveTo(-w * 0.8, f); s.lineTo(w * 0.8, f); s.quadraticCurveTo(w, f * 0.4, w, 0); s.quadraticCurveTo(w * 0.8, -f * 0.8, 0, -f * 1.15); s.quadraticCurveTo(-w * 0.8, -f * 0.8, -w, 0); s.quadraticCurveTo(-w, f * 0.4, -w * 0.8, f);
  k.slab(s, 0.62, c, -0.24, { bevel: 0.1 }).slab(s, 0.08, C.white, 0.34, { bevel: 0.03 });
  const inner = new Kit().slab(s, 0.05, '#e8c48f', 0.4, { rough: 0.8 }); k.kit(inner, { scale: [0.84, 1, 0.86] });
  for (const z of [0.4, -0.6]) k.box(1.3, 0.1, 0.34, C.wood, [0, 0.52, z], 0.04);
  k.cyl(0.04, 0.04, 2.1, C.wood, [0.5, 0.6, 0], { rot: [PI / 2, 0, 0.1], seg: 6 }).ball(0.12, C.red, [-0.76, 0.2, 0.7], { lo: true }).ball(0.12, C.red, [0.76, 0.2, 0.7], { lo: true }).ball(0.06, C.dark, [0.16, 0.22, 1.66], { lo: true }).ball(0.06, C.dark, [-0.16, 0.22, 1.66], { lo: true });
  if (v === 1) k.box(0.5, 0.3, 0.5, C.blue, [0, 0.6, -1], 0.05);
  return k.build();
});

// ───────── 景色 ─────────

export const LIGHT = { x: 21.2, z: 13.6, y: 5.7 };
export const lighthouseModel = () => once('lighthouse', () => {
  const k = new Kit();
  k.cyl(1.4, 1.55, 0.36, CONC, [0, 0.18, 0], { seg: 26 }).cyl(1.15, 1.2, 0.3, C.white, [0, 0.48, 0], { seg: 26 });
  const r = (y: number) => 1.02 - y * 0.085;
  for (let i = 0; i < 5; i++) k.cyl(r((i + 1) * 0.9), r(i * 0.9), 0.9, i % 2 ? '#f2544f' : C.white, [0, 0.62 + i * 0.9 + 0.45, 0], { seg: 24 });
  door(k, 0, 1.0, C.blue, 0.5); for (const y of [2.3, 3.9]) windowUnit(k, 0, y, r(y) - 0.02, 0.36, 0.42);
  k.cyl(0.98, 0.8, 0.2, C.white, [0, 5.2, 0], { seg: 24 }); for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; k.cyl(0.03, 0.03, 0.4, C.white, [Math.cos(a) * 0.88, 5.48, Math.sin(a) * 0.88], { seg: 5 }); } k.torus(0.88, 0.035, C.white, [0, 5.68, 0], { rot: [PI / 2, 0, 0] });
  k.cyl(0.5, 0.5, 0.76, '#fff3b8', [0, 5.68, 0], { glow: 'always', rough: 0.1 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.cube(0.06, 0.78, 0.06, '#f2544f', [Math.cos(a) * 0.52, 5.68, Math.sin(a) * 0.52]); }
  k.cyl(0.08, 0.76, 0.6, '#f2544f', [0, 6.36, 0], { seg: 20 }).ball(0.13, C.yellow, [0, 6.74, 0], { lo: true });
  return k.build();
});
/** 灯台の光。片方の端がまんなか */
export const beamGeometry = () => once('beam', () => new THREE.CylinderGeometry(1.5, 0.22, 9, 18, 1, true).translate(0, 4.5, 0).rotateX(PI / 2));

export const gullModel = () => once('gull', () => ({
  body: new Kit().ball(0.24, C.white, [0, 0.3, 0], { scale: [0.85, 0.85, 1.3] }).ball(0.17, C.white, [0, 0.55, 0.22]).cyl(0, 0.06, 0.2, C.orange, [0, 0.53, 0.42], { rot: [PI / 2, 0, 0], seg: 8 }).ball(0.028, C.dark, [0.1, 0.6, 0.33], { lo: true }).ball(0.028, C.dark, [-0.1, 0.6, 0.33], { lo: true }).box(0.2, 0.05, 0.26, '#9fb0c6', [0, 0.34, -0.36], 0.02).cyl(0.02, 0.02, 0.16, C.orange, [0.08, 0.08, 0], { seg: 5 }).cyl(0.02, 0.02, 0.16, C.orange, [-0.08, 0.08, 0], { seg: 5 }).build(),
  wing: new Kit().box(0.62, 0.05, 0.3, '#b9c7d9', [0.32, 0, 0], 0.02).box(0.2, 0.052, 0.22, '#5b6b84', [0.68, 0, -0.03], 0.02).build(),
}));
export const dolphinModel = () => once('dolphin', () => {
  const b = '#5f9fe0', k = new Kit().ball(0.5, b, [0, 0, 0.1], { scale: [0.8, 0.82, 1.75] }).ball(0.4, '#eaf6ff', [0, -0.14, 0.16], { scale: [0.8, 0.72, 1.6] }).ball(0.2, b, [0, -0.02, 0.98], { scale: [0.75, 0.6, 1.5] }).cyl(0.06, 0.3, 0.9, b, [0, 0.02, -0.98], { rot: [-PI / 2, 0, 0] });
  k.box(0.1, 0.42, 0.34, b, [0, 0.5, -0.05], 0.05, { rot: [-0.5, 0, 0] });
  for (const s of [1, -1]) k.ball(0.2, b, [s * 0.42, -0.2, 0.3], { scale: [1.2, 0.25, 0.7], rot: [0, 0, -s * 0.5] }).ball(0.22, b, [s * 0.2, 0.04, -1.42], { scale: [1.1, 0.25, 0.8], rot: [0, s * 0.5, 0] }).ball(0.05, C.dark, [s * 0.35, 0.08, 0.7], { lo: true }).ball(0.07, '#ff9fb0', [s * 0.35, -0.06, 0.6], { lo: true, scale: [0.4, 0.7, 1] });
  return k.build();
});
export const sealModel = () => once('seal', () => {
  const g = '#8c9bb4', k = new Kit().ball(0.62, g, [0, 0.1, -0.2], { scale: [0.9, 0.8, 1.5] }).ball(0.44, g, [0, 0.62, 0.5]).ball(0.22, '#e8eef6', [0.11, 0.5, 0.84]).ball(0.22, '#e8eef6', [-0.11, 0.5, 0.84]).ball(0.09, C.dark, [0, 0.62, 1.0], { lo: true });
  for (const s of [1, -1]) { k.ball(0.075, C.dark, [s * 0.2, 0.76, 0.84], { lo: true }).ball(0.026, C.white, [s * 0.18, 0.79, 0.905], { lo: true }).ball(0.3, '#7989a4', [s * 0.62, 0, 0.1], { scale: [1, 0.25, 0.6], rot: [0, s * 0.5, -s * 0.2] }); for (const y of [0.5, 0.42]) k.cyl(0.012, 0.012, 0.34, C.white, [s * 0.34, y, 0.92], { rot: [0, 0, PI / 2 + s * 0.15], seg: 4 }); }
  return k.ball(0.32, '#ff6b6b', [0, 1.3, 0.62]).torus(0.315, 0.04, C.white, [0, 1.3, 0.62], { rot: [0.4, 0.3, 0] }).build();
});
export const debrisModel = () => once('debris', () => {
  const k = new Kit().box(0.9, 0.66, 0.8, C.wood, [-0.5, 0.12, 0], 0.06, { rot: [0.2, 0.5, 0.15] }).box(0.94, 0.1, 0.84, C.brown, [-0.5, 0.12, 0], 0.03, { rot: [0.2, 0.5, 0.15] });
  k.cyl(0.32, 0.32, 0.8, C.blue, [0.66, 0.1, 0.3], { rot: [PI / 2, 0, 0.7], seg: 16 }).box(2, 0.12, 0.28, '#cf9a5e', [0.1, 0.02, -0.72], 0.04, { rot: [0.05, 0.3, 0.06] }).box(1.5, 0.12, 0.28, '#d9a66b', [0.2, 0.04, 0.85], 0.04, { rot: [-0.08, -0.5, 0] });
  return k.ball(0.22, C.orange, [1.1, 0.12, -0.5]).ball(0.18, C.yellow, [-1.2, 0.1, 0.7]).build();
});
/** 追い返したお祝いの、海ぞいの旗 */
export const bunting = (n: number, len: number) => once(`bunting${n}`, () => {
  const k = new Kit(), cols = [C.red, C.yellow, C.blue, C.green, C.pink, C.orange];
  for (let i = 0; i <= n; i++) k.cyl(0.05, 0.07, 2.3, C.white, [i * len, 1.15, 0], { seg: 8 }).ball(0.12, C.yellow, [i * len, 2.36, 0], { lo: true });
  for (let i = 0; i < n; i++) for (let j = 0; j < 7; j++) { const u = (j + 0.5) / 7, y = 2.2 - Math.sin(u * PI) * 0.5; k.cyl(0.2, 0.01, 0.36, cols[(i * 7 + j) % 6]!, [(i + u) * len, y - 0.2, 0], { seg: 3, scale: [1, 1, 0.2] }).cube(len / 7 + 0.02, 0.03, 0.03, C.white, [(i + u) * len, y, 0], { rot: [0, 0, -Math.cos(u * PI) * 0.5] }); }
  return k.build();
});

// ───────── 施設 ─────────

/** 岸からのびる、施設専用の浮き桟橋 */
const jetty = (k: Kit, x: number, w: number, c: string) => {
  const y = SEA_Y + 0.1;
  k.box(w, 0.2, 0.5, '#d9a66b', [x, y, 4.22], 0.05, { rough: 0.8 }).box(w, 0.08, 0.1, C.white, [x, y + 0.12, 4.46], 0.03);
  for (const s of [1, -1]) k.cyl(0.1, 0.1, 1, c, [x + s * (w / 2 - 0.1), y + 0.2, 4.4], { seg: 10 }).ball(0.13, C.white, [x + s * (w / 2 - 0.1), y + 0.74, 4.4], { lo: true });
};
const block = (k: Kit, x: number, z: number, w: number, h: number, d: number, wall: string, roof: string, y = 0.06) => k.box(w, h, d, wall, [x, y + h / 2, z], 0.12).box(w + 0.2, 0.18, d + 0.2, roof, [x, y + h + 0.06, z], 0.07);
/** 両がわに口のあいた車庫。車は道からまっすぐ入って、海のほうを向いて待つ */
const bay = (k: Kit, x: number, z: number, d: number, h: number, wall: string, roof: string) => {
  for (const s of [1.3, -1.3]) k.box(0.3, h, d, wall, [x + s, h / 2 + 0.06, z], 0.07);
  k.box(2.95, 0.42, d + 0.1, wall, [x, h - 0.02, z], 0.1).box(3.15, 0.18, d + 0.34, roof, [x, h + 0.24, z], 0.07);
  for (const s of [0.95, -0.95]) k.cube(0.1, 0.02, 1.5, C.white, [x + s, 0.085, z + d / 2 + 0.7]);
};
const drop = (k: Kit, x: number, y: number, z: number, s: number, c: string = C.blue) => k.ball(0.2 * s, c, [x, y, z], { scale: [1, 1, 0.5] }).cyl(0, 0.165 * s, 0.34 * s, c, [x, y + 0.23 * s, z], { scale: [1, 1, 0.5], seg: 12 });

const fire: Draw = (k, lv) => {
  const w = '#f7655a', W = C.white, pale = '#fff1e6';
  apron(k); bay(k, 2.6, -0.5, 3.3, 2.3, w, W); drop(k, 2.6, 2.2, 1.24, 0.9, W);
  if (lv === 1) { block(k, -1.4, -0.9, 3, 1.9, 2.4, pale, w); door(k, -2.2, 0.32, C.blue, 0.6); windowUnit(k, -0.8, 1.1, 0.32, 0.8, 0.66); flag(k, -2.6, 2.1, -1.4, C.red); shrub(k, -3.8, 0.6, 0.32, C.yellow); return; }
  const f = lv;
  for (let i = 0; i < f; i++) { block(k, -1.7, -1, 4.6 - i * 0.5, 1.5, 2.6, i % 2 ? '#ffd9cf' : pale, w, 0.06 + i * 1.58); for (const x of [-3, -1.7, -0.4]) if (i || x !== -1.7) windowUnit(k, x + (i === 2 ? 0.1 : 0), 1 + i * 1.58, 0.34, 0.74, 0.66); windowUnit(k, 0.62 - i * 0.25, 1 + i * 1.58, -1, 0.9, 0.66, W, PI / 2); }
  door(k, -1.7, 0.36, C.blue, 0.8);
  // ホースを干す塔
  const t = lv === 3 ? 3.2 : 1.7; k.box(1.2, t, 1.2, pale, [2.6, 2.6 + t / 2, -1.2], 0.1).cyl(0.04, 1.02, 0.8, w, [2.6, 2.6 + t + 0.4, -1.2], { seg: 4, rot: [0, PI / 4, 0] }).ball(0.15, C.yellow, [2.6, 2.6 + t + 0.86, -1.2], { lo: true }); for (let i = 0; i < lv - 1; i++) windowUnit(k, 2.6, 3.4 + i * 1.3, -0.58, 0.6, 0.6);
  jetty(k, -2.1, 3.6, C.red); drop(k, -1.7, f * 1.58 + 0.95, -0.1, 2, C.blue); k.cyl(0.72, 0.72, 0.1, W, [-1.7, f * 1.58 + 1.05, -0.26], { rot: [PI / 2, 0, 0], seg: 26 });
  if (lv === 3) { jetty(k, 2.6, 4.6, C.red); flag(k, -3.6, 4.8, -1.8, C.red); flag(k, 0, 4.8, -1.8, C.yellow); k.box(1.4, 0.5, 0.9, W, [3.6, 2.8, 0.4], 0.1); for (const x of [3.3, 3.9]) k.cyl(0.08, 0.1, 0.7, C.yellow, [x, 3.2, 0.7], { rot: [0.9, 0, 0] }); }
  shrub(k, -4.1, 2.1, 0.3, C.yellow); shrub(k, 0.9, 1.9, 0.26, C.white);
};

const rescue: Draw = (k, lv) => {
  const o = '#ff9a4d', W = C.white, pale = '#fff7ec';
  apron(k, '#e6ecf3'); jetty(k, -2.5, 3.4, o);
  if (lv === 1) {
    block(k, -1.6, -0.9, 3.2, 1.8, 2.4, pale, o); door(k, -2.4, 0.32, C.blue, 0.6); windowUnit(k, -0.9, 1.1, 0.32, 0.9, 0.7);
    // 見張り台
    for (const [x, z] of [[1.6, -0.2], [2.8, -0.2], [1.6, -1.4], [2.8, -1.4]] as const) k.cyl(0.07, 0.09, 2, W, [x, 1.06, z], { seg: 8 });
    k.box(1.6, 0.14, 1.6, o, [2.2, 2.1, -0.8], 0.05).box(1.5, 0.4, 0.08, W, [2.2, 2.38, 0], 0.03).cyl(0.06, 1.2, 0.62, o, [2.2, 3.5, -0.8], { seg: 14 }); for (const s of [0.62, -0.62]) k.cyl(0.04, 0.04, 1.1, W, [2.2 + s, 2.72, -0.8], { seg: 6 });
    lifeRing(k, [-1.6, 2.6, -0.3], 0.5); shrub(k, 4, 1.6, 0.3, C.pink); return;
  }
  const n = lv;
  for (let i = 0; i < n; i++) { const w = i === 2 ? 3 : 5; block(k, i === 2 ? -2.4 : -1.4, -1, w, 1.5, 2.6, pale, o, 0.06 + i * 1.58); for (const x of i === 2 ? [-3.1, -1.7] : [-3.1, -2, 0.2]) if (i || x !== -2) windowUnit(k, x, 1 + i * 1.58, 0.34, 0.8, 0.68); windowUnit(k, i === 2 ? -0.9 : 1.12, 1 + i * 1.58, -1, 0.9, 0.66, W, PI / 2); }
  door(k, -1, 0.36, C.blue, 0.9); k.box(1.7, 0.12, 0.9, o, [-1, 1.66, 0.8], 0.05);
  lifeRing(k, [-2.4, n * 1.58 + 0.9, -0.3], 0.68);
  const hs = new Kit(); heart(hs, 0, 0, 0, 0.9, C.red); k.kit(hs, { at: [0.5, 2.5, 0.42] });
  jetty(k, 2.3, 4.2, o);
  if (lv === 3) { block(k, 2.6, -1.1, 3.2, 3.7, 3, '#ffe9d2', o); for (const y of [1, 2.5]) for (const x of [1.8, 3.4]) windowUnit(k, x, y, 0.44, 0.8, 0.7); for (const y of [1, 2.5]) windowUnit(k, 4.2, y, -1.1, 1, 0.7, W, PI / 2); PAD(k, 2.5, 3.88, -1.2, o); flag(k, -3.6, 4.8, -1.8, o); flag(k, -1.2, 4.8, -1.8, W); } else { k.box(1.9, 1.3, 2, '#ffe9d2', [2.6, 0.7, -1.2], 0.12).box(2.1, 0.16, 2.2, o, [2.6, 1.4, -1.2], 0.06); flag(k, 0.6, 3.2, -1.8, o); }
  shrub(k, -4.2, 1.7, 0.3, C.pink); shrub(k, 4.2, 1.9, 0.26, C.yellow);
};

const works: Draw = (k, lv) => {
  const o = '#ff9a3d', y = '#ffcc33', Z1 = -1.7;
  k.box(9.1, 0.07, 6.2, '#cfd5de', [0, 0.035, 0], 0.03, { rough: 0.95 });
  for (const x of lv > 1 ? [-2.2, 0.8] : [-2.2]) { for (const s of [0.95, -0.95]) k.cube(0.1, 0.02, 2.2, y, [x + s, 0.085, 1.5]); k.box(2.3, 0.14, 2.2, o, [x, 2.36, 1.1], 0.06); for (const s of [1.05, -1.05]) for (const z of [0.2, 2]) k.cyl(0.07, 0.07, 2.3, C.white, [x + s, 1.2, z], { seg: 8 }); }
  if (lv === 1) { block(k, 2.3, Z1 + 0.3, 2.8, 1.8, 1.9, '#fff4de', o); door(k, 1.7, Z1 + 1.27, C.blue, 0.6); windowUnit(k, 2.9, 1.1, Z1 + 1.27, 0.8, 0.6); }
  else {
    const h = lv;
    for (let f = 0; f < h; f++) { block(k, -1.4, Z1 - 0.1, 5.4, 1.45, 2, f % 2 ? '#ffe7bd' : '#fff4de', f === h - 1 ? o : y, 0.06 + f * 1.5); for (let i = 0; i < 4; i++) windowUnit(k, -3.3 + i * 1.25, 1 + f * 1.5, Z1 + 0.92, 0.74, 0.6); windowUnit(k, 1.32, 1 + f * 1.5, Z1, 0.8, 0.6, C.white, PI / 2); }
    const gy = h * 1.5 + 0.95; k.cyl(0.6, 0.6, 0.2, y, [-1.4, gy, Z1 + 0.4], { rot: [PI / 2, 0, 0], seg: 24 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; k.box(0.26, 0.26, 0.2, y, [-1.4 + Math.cos(a) * 0.68, gy + Math.sin(a) * 0.68, Z1 + 0.4], 0.05, { rot: [0, 0, a] }); } k.cyl(0.24, 0.24, 0.24, C.white, [-1.4, gy, Z1 + 0.4], { rot: [PI / 2, 0, 0] });
  }
  // 置いてあるコンテナと鉄骨。育つほど増える
  for (let i = 0; i < lv * 2; i++) { const b = new Kit(); containerBox(b, 1.7, 0.66, 0.7, BOX_COLORS[(i * 2 + 1) % 6]!, [0, 0, 0]); k.kit(b, { at: [3.5, 0.4 + Math.floor(i / 2) * 0.67, lv === 1 ? 0.5 + (i % 2) * 0.8 : -0.6 + (i % 2) * 0.8] }); }
  for (let i = 0; i < 3; i++) k.box(0.2, 0.2, 2, '#b96a4a', [2.2 + i * 0.26 - (lv > 1 ? 0 : 0.6), 0.18, lv > 1 ? 1.9 : 1.4], 0.03);
  for (const x of [-4, 4.2]) k.box(0.44, 0.06, 0.44, o, [x, 0.12, 2.6], 0.02).cyl(0.04, 0.17, 0.5, o, [x, 0.36, 2.6], { seg: 14 }).cyl(0.09, 0.125, 0.14, C.white, [x, 0.38, 2.6], { seg: 14 });
  if (lv === 3) { flag(k, -3.9, 4.75, Z1, o); flag(k, 1, 4.75, Z1, y); }
};

const guard: Draw = (k, lv) => {
  const blue = '#3f7fe0', wall = '#f3f7ff', W = C.white, Z0 = -2;
  apron(k, '#d3dbe8');
  for (const x of lv > 1 ? [-1.6, 1.6] : [-1.6]) { for (const s of [1.05, -1.05]) k.cube(0.1, 0.02, 2.6, W, [x + s, 0.085, 0.2]); k.box(2.5, 0.14, 1.7, blue, [x, 2.2, -0.35], 0.06); for (const s of [1.15, -1.15]) k.cyl(0.06, 0.06, 2.1, W, [x + s, 1.1, 0.4], { seg: 8 }); }
  const n = lv, w = lv === 1 ? 3.4 : 7, x0 = lv === 1 ? -1.6 : -0.2;
  for (let i = 0; i < n; i++) { block(k, x0, Z0, w - (i === 2 ? 2 : 0), 1.5, 1.7, i % 2 ? '#e1ecff' : wall, blue, 0.06 + i * 1.58); const m = lv === 1 ? 2 : i === 2 ? 4 : 5, ww = w - (i === 2 ? 2 : 0); for (let j = 0; j < m; j++) windowUnit(k, x0 - ww / 2 + (ww / m) * (j + 0.5), 1 + i * 1.58, Z0 + 0.88, 0.74, 0.64); windowUnit(k, x0 + ww / 2, 1 + i * 1.58, Z0, 0.8, 0.64, W, PI / 2); }
  const top = n * 1.58 + 0.1; k.cyl(0.66, 0.66, 0.14, blue, [x0, top + 0.75, Z0 + 0.5], { rot: [PI / 2, 0, 0], seg: 28 }); star(k, x0, top + 0.75, Z0 + 0.6, 0.5);
  // 見張りの塔と、まわるレーダー
  if (lv >= 2) { const h = lv === 3 ? 2.4 : 1.2; k.cyl(0.5, 0.6, h, wall, [2.6, top + h / 2, Z0], { seg: 18 }).cyl(0.95, 0.75, 0.66, C.glassDark, [2.6, top + h + 0.3, Z0], { seg: 18, glow: 'night', rough: 0.12 }).cyl(0.3, 1.05, 0.34, blue, [2.6, top + h + 0.78, Z0], { seg: 18 }).ball(0.14, C.red, [2.6, top + h + 1.04, Z0], { glow: 'always' }); }
  if (lv === 3) { flag(k, -2.4, top, Z0, blue); flag(k, 0.9, top, Z0, C.yellow); k.box(1.6, 0.9, 1.3, '#cfe0fb', [3.6, 0.52, 1.9], 0.12).box(1.7, 0.14, 1.4, blue, [3.6, 1, 1.9], 0.05); star(k, 3.6, 1.3, 2, 0.3); } else k.ball(0.16, '#4f9dff', [x0 - 1.1, top + 0.2, Z0 + 0.4], { glow: 'always' });
  shrub(k, 4.1, 0.6, 0.32, C.yellow); shrub(k, -4.1, 1.6, 0.28, W);
};
const DRAW: Record<string, Draw> = { fire, rescue, works, guard };
export const facilityModel = (id: string, level: number) => once(`fac:${id}:${level}`, () => { const k = new Kit(); DRAW[id]!(k, level); return k.build(); });

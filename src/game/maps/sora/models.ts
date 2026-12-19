import * as THREE from 'three';
import { C } from '../../config/palette';
import { NODE_TRIM, ROAD_HALF } from '../roads';
import { door, shrub, windowUnit } from '../../models/buildings';
import { apron, type Draw, flag, heart, PAD, planeIcon, towerIcon } from '../../models/facilities';
import { Kit, once, roundRect } from '../../models/kit';
import { ROAD_Y } from '../../models/scenery';
import { AIR, EDGES, LOOP, NODES, RUNWAY, SERVICE, TAXI, TRAY } from './layout';

/** そらタウンだけで使う模型。滑走路、ターミナル、管制の設備、4つの施設 */
const PI = Math.PI, W = C.white;
const X = TRAY.halfX, Z = TRAY.halfZ, CONC = '#d3d8e0', CONC_D = '#b9c0cc', TAR = '#5f6a82', TOP = 0.06;
const rect = (x0: number, z0: number, x1: number, z1: number, r = 0.02) => roundRect(x1 - x0, z1 - z0, r, (x0 + x1) / 2, (z0 + z1) / 2);

export const groundModel = () => once('ground', () => {
  const k = new Kit(), y = TRAY.tableY, grass = { rough: 0.88 }, hard = { rough: 0.85 };
  k.slab(roundRect(X * 2 + 1.5, Z * 2 + 1.5, 3.9), 1.16, C.tray, y, { bevel: 0.16 });
  k.slab(roundRect(X * 2, Z * 2, 3.2), 0.12, C.grass, TOP - 0.12, grass);
  // 刈りそろえた芝のしま模様
  for (let i = 0; i < 6; i++) k.flat(3.4, 1.5, '#8bd070', -17.6 + i * 7, TOP + 0.004, 13.52);
  k.slab(rect(-15, -15.2, -1.2, -8.2, 0.6), 0.03, '#8fd06f', TOP - 0.01, grass).slab(rect(1.2, -15.2, 15, -8.2, 0.6), 0.03, '#8fd06f', TOP - 0.01, grass);

  // 駐機場のコンクリート
  k.slab(rect(-14.5, -4.2, 14.5, 10, 0.5), 0.045, CONC, TOP - 0.01, hard);
  for (let x = -12; x <= 12; x += 3) k.flat(0.05, 7, CONC_D, x, TOP + 0.038, 6.2); for (const z of [2.9, 5.7]) k.flat(28.6, 0.05, CONC_D, 0, TOP + 0.038, z);
  k.slab(rect(18.4, -9.4, X - 0.2, 3.8, 0.3), 0.04, CONC, TOP - 0.005, hard).slab(rect(-X + 0.2, -6, -18.4, 2.6, 0.3), 0.04, CONC, TOP - 0.005, hard);

  // 滑走路と誘導路。やわらかい角で、ぐるっとつながる
  const [rx0, rz0, rx1, rz1] = AIR.runway;
  k.slab(rect(rx0 - 0.7, rz0 - 0.35, rx1 + 0.7, rz1 + 0.35, 0.8), 0.04, '#e7e3d4', TOP - 0.005, hard).slab(rect(rx0 - 0.4, rz0 - 0.02, rx1 + 0.4, rz1 + 0.02, 0.5), 0.06, TAR, TOP - 0.005, hard);
  const T = 1.15; k.slab(rect(-LOOP - T, TAXI - T, LOOP + T, TAXI + T, 1.1), 0.052, '#727d95', TOP - 0.005, hard);
  for (const s of [1, -1]) k.slab(rect(s * LOOP - T, TAXI, s * LOOP + T, RUNWAY, 0.1), 0.05, '#727d95', TOP - 0.005, hard);
  const yl = C.yellow, L = TOP + 0.062;
  k.flat(LOOP * 2 - 1.6, 0.11, yl, 0, L, TAXI); for (const s of [1, -1]) { k.flat(0.11, RUNWAY - TAXI - 2.4, yl, s * LOOP, L, (RUNWAY + TAXI) / 2 - 0.1); for (const d of [0, 0.3]) k.flat(2, 0.1, yl, s * LOOP, L, rz0 - 0.72 - d); }
  for (const { at: [x, z] } of AIR.stands) { k.flat(0.11, TAXI - z + 0.4, yl, x, L, (TAXI + z) / 2 - 0.2).flat(1.5, 0.11, yl, x, L, z - 0.6).torus(0.42, 0.05, yl, [x, L - 0.02, z - 2.2], { rot: [PI / 2, 0, 0], scale: [1, 1, 0.3] }); for (const s of [1, -1]) k.flat(0.08, 4.4, W, x + s * 2.5, TOP + 0.042, z + 0.2); }
  // 滑走路の白い線。はしの横じま、まんなかの点線、着地のしるし
  const R = TOP + 0.064;
  for (const s of [1, -1]) { for (let i = 0; i < 6; i++) k.flat(1.9, 0.3, W, s * (rx1 - 1.9), R, RUNWAY - 1.5 + i * 0.6); for (const d of [1, -1]) k.flat(1.7, 0.36, W, s * 12.6, R, RUNWAY + d * 0.95); k.flat(0.2, 3.5, W, s * (rx1 - 3.3), R, RUNWAY); }
  for (let x = -9.6; x <= 9.7; x += 2.4) k.flat(1.35, 0.16, W, x, R, RUNWAY); for (const s of [1, -1]) k.flat(40.4, 0.1, W, 0, R, RUNWAY + s * 1.82);
  // はしの矢印。着陸する向き
  for (const x of [16, 15]) k.flat(0.75, 0.16, W, x, R, RUNWAY + 0.24, 0.62).flat(0.75, 0.16, W, x, R, RUNWAY - 0.24, -0.62);
  // ふちの小さなあかり。夜になると光る
  const lamp = (x: number, z: number, c: string) => k.cyl(0.1, 0.13, 0.09, CONC_D, [x, TOP + 0.06, z], { seg: 10 }).ball(0.085, c, [x, TOP + 0.14, z], { glow: 'always', lo: true });
  for (let x = -20; x <= 20; x += 2.5) { lamp(x, rz0 - 0.2, '#fff3b8'); lamp(x, rz1 + 0.2, '#fff3b8'); } for (let x = -17.5; x <= 17.6; x += 3.5) { lamp(x, TAXI - T - 0.16, '#7cc4ff'); lamp(x, TAXI + T + 0.16, '#7cc4ff'); }
  for (let i = 0; i < 5; i++) { lamp(rx1 + 0.55, RUNWAY - 1.4 + i * 0.7, '#7be38f'); lamp(rx0 - 0.55, RUNWAY - 1.4 + i * 0.7, '#ff8f82'); }

  // 町の道路と、空港の中の道
  const N = NODES, cz = (N.nw.z + N.w.z) / 2, dz = N.w.z - N.nw.z, curb = ROAD_HALF + 0.3, A = N.e.x;
  const ring = (h: number) => { const s = roundRect(A * 2 + h * 2, dz + h * 2, 2.4 + (h - ROAD_HALF), 0, cz); s.holes.push(roundRect(A * 2 - h * 2, dz - h * 2, 1, 0, cz)); return s; };
  for (const [h, yy, c] of [[curb, 0.055, C.roadEdge], [ROAD_HALF, ROAD_Y - 0.06, C.road]] as const) {
    k.slab(ring(h), 0.06, c, yy, hard).slab(rect(-h, N.n.z, h, N.c.z), 0.06, c, yy, hard);
    for (const s of [1, -1]) k.slab(s > 0 ? rect(A, N.ne.z - h, X + 0.1, N.ne.z + h) : rect(-X - 0.1, N.nw.z - h, -A, N.nw.z + h), 0.06, c, yy, hard);
  }
  const V = 1.75, svc = '#8c96aa';
  for (const s of [1, -1]) k.slab(rect(s * A - V, N.e.z + 1.2, s * A + V, SERVICE + V, 0.5), 0.058, svc, TOP - 0.005, hard);
  k.slab(rect(-A, SERVICE - 1.5, A, SERVICE + 1.5), 0.058, svc, TOP - 0.004, hard);
  // 空港の道との境目。しましまの線と、小さなゲート
  for (const s of [1, -1]) { for (let i = 0; i < 6; i++) k.flat(0.3, 0.5, i % 2 ? W : C.red, s * A - 1.45 + i * 0.58, ROAD_Y + 0.002, -3.8); for (const d of [1.9, -1.9]) k.box(0.3, 0.9, 0.3, yl, [s * A + d, 0.5, -3.8], 0.06).ball(0.1, C.red, [s * A + d, 1.02, -3.8], { glow: 'always', lo: true }); }
  const M = ROAD_Y + 0.004;
  for (const [a, b] of EDGES) {
    const P = N[a] as { x: number; z: number; signal?: boolean; service?: boolean }, Q = N[b] as typeof P, flat = P.z === Q.z, inner = P.service || Q.service, len = Math.abs(flat ? Q.x - P.x : Q.z - P.z), dir = Math.sign(flat ? Q.x - P.x : Q.z - P.z);
    for (let d = NODE_TRIM + 1; d < len - NODE_TRIM - 0.6; d += 1.5) { const px = flat ? P.x + dir * d : P.x, pz = flat ? P.z : P.z + dir * d; if (Math.abs(px) < X) k.flat(flat ? 0.8 : 0.13, flat ? 0.13 : 0.8, inner ? '#dfe5ee' : C.mark, px, M, pz); }
    for (const [n, s] of [[P, dir], [Q, -dir]] as const) if (n.signal) for (let i = 0; i < 6; i++) { const o = -1.55 + i * 0.62; if (flat) k.flat(0.75, 0.32, C.mark, n.x + s * 2.2, M, n.z + o); else k.flat(0.32, 0.75, C.mark, n.x + o, M, n.z + s * 2.2); }
  }
  // 駐車場と、ならんだ車止め
  k.slab(rect(-15.4, -19.6, -8.8, -19.2), 0.05, CONC_D, TOP, hard);
  for (let i = 0; i < 4; i++) k.flat(0.1, 1.5, W, 18.9 + i * 1.05, TOP + 0.046, -9.2 + 0.3);

  // 植えこみ、ベンチ、草花
  const bench = (x: number, z: number, ry: number) => k.kit(new Kit().box(1.2, 0.1, 0.4, '#4dabf7', [0, 0.4, 0], 0.04).box(1.2, 0.34, 0.1, '#4dabf7', [0, 0.64, -0.18], 0.04).cube(0.1, 0.36, 0.34, C.navy, [0.45, 0.2, 0]).cube(0.1, 0.36, 0.34, C.navy, [-0.45, 0.2, 0]), { at: [x, TOP, z], rot: [0, ry, 0] });
  bench(-3.4, -3.3, PI); bench(3.4, -3.3, PI); bench(-13.4, -10.8, PI / 2); bench(21.9, 3.1, -PI / 2);
  const flowers = (x: number, z: number, w: number, d: number, cols: readonly string[]) => {
    k.box(w, 0.2, d, '#c98d5b', [x, 0.13, z], 0.08).box(w - 0.16, 0.12, d - 0.16, C.leafB, [x, 0.2, z], 0.05, { rough: 0.9 });
    for (let a = 0; a * 0.36 < w - 0.3; a++) for (let b = 0; b * 0.36 < d - 0.2; b++) k.ball(0.11, cols[(a + b) % cols.length]!, [x - w / 2 + 0.24 + a * 0.36, 0.34 + ((a * 7 + b * 3) % 3) * 0.03, z - d / 2 + 0.2 + b * 0.36], { lo: true });
  };
  flowers(-1.75, -3.3, 1.1, 0.6, [C.pink, W, C.yellow]); flowers(1.75, -3.3, 1.1, 0.6, [C.red, W, C.yellow]); flowers(-14.1, -6.3 - 2.9, 0.7, 1.1, [C.purple, W]); flowers(14.2, -12.2, 0.7, 1.1, [C.orange, W]);
  for (const [x, z, r] of [[-21.9, -15.6, 0.4], [22, -16, 0.4], [-18.9, -1.4, 0.3], [18.9, -3.2, 0.3], [-15.2, -19, 0.36], [16, -19.3, 0.36], [13.3, -14.4, 0.3], [-22, 4.2, 0.34], [22, 7.4, 0.34]] as const) shrub(k, x, z, r);
  for (let i = 0; i < 64; i++) { const x = -21.6 + ((i * 7.31) % 43.2), z = i % 3 ? -19.5 + ((i * 3.77) % 0.5) : 18.5 + ((i * 2.3) % 0.9); k.ball(0.08, [W, C.yellow, C.pink, '#b7ecff'][i % 4]!, [x, 0.13, z], { lo: true }); }
  return k.build();
});

// ───────── 倒れることがある設備 ─────────

const block = (k: Kit, x: number, z: number, w: number, h: number, d: number, wall: string, roof: string, y = 0.06) => k.box(w, h, d, wall, [x, y + h / 2, z], 0.12).box(w + 0.2, 0.18, d + 0.2, roof, [x, y + h + 0.06, z], 0.07);
/** 丸い屋根。x が幅、棟は z 方向 */
function vault(k: Kit, w: number, d: number, rise: number, y: number, color: string, x = 0, z = 0) {
  const a = new THREE.Shape(); a.moveTo(-w / 2, 0); a.quadraticCurveTo(-w * 0.42, rise, 0, rise); a.quadraticCurveTo(w * 0.42, rise, w / 2, 0); a.closePath();
  const g = new THREE.ExtrudeGeometry(a, { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 12 }); g.translate(0, 0, -d / 2);
  k.add(g, color, { at: [x, y, z] });
}
/** 空港のターミナル。3つの棟を並べて1つに見せる。まんなかに、飛行機のしるし */
export const terminalModel = (v: number) => once(`terminal${v}`, () => {
  const k = new Kit(), w = 3.24, mid = v === 1, wall = '#f5f8fc', roof = mid ? '#3f9ee8' : '#6fbdf2';
  k.box(w, 0.16, 3.5, CONC_D, [0, 0.08, 0], 0.05).box(w - 0.04, 2.9, 2.9, wall, [0, 1.55, 0], 0.08);
  // 大きなガラス窓。南は飛行機、北は町が見える
  for (const s of [1, -1]) {
    k.box(w - 0.3, 1.04, 0.1, C.glass, [0, 2.24, s * 1.44], 0.05, { glow: 'night', rough: 0.1 }); for (let i = 0; i < 4; i++) k.box(0.07, 1.06, 0.14, W, [-w / 2 + 0.42 + i * 0.8, 2.24, s * 1.45], 0.02);
    k.box(w - 0.04, 0.16, 0.2, roof, [0, 1.58, s * 1.48], 0.05);
    if (mid) { k.box(1.5, 1.16, 0.1, C.glassDark, [0, 0.76, s * 1.44], 0.05, { glow: 'night', rough: 0.1 }).box(0.06, 1.1, 0.14, W, [0, 0.76, s * 1.45], 0.02).box(2.1, 0.12, 0.8, C.yellow, [0, 1.46, s * 1.8], 0.05); for (const d of [1, -1]) k.cyl(0.05, 0.05, 1.4, W, [d * 0.95, 0.76, s * 2.1], { seg: 8 }); }
    else for (const x of [-0.95, 0, 0.95]) k.box(0.7, 0.82, 0.1, C.glass, [x, 0.82, s * 1.44], 0.05, { glow: 'night', rough: 0.1 });
  }
  if (!mid) for (const y of [0.9, 2.24]) windowUnit(k, v ? w / 2 - 0.04 : -w / 2 + 0.04, y, 0, 1.6, 0.72, W, v ? PI / 2 : -PI / 2);
  // ゆるく波うつ屋根
  k.box(w, 0.2, 3.7, roof, [0, 3.08, 0], 0.08);
  if (mid) { vault(k, w - 0.1, 3.3, 0.62, 3.14, roof); k.cyl(0.72, 0.72, 0.14, W, [0, 3.72, 1.6], { rot: [PI / 2, 0, 0], seg: 28 }).cyl(0.6, 0.6, 0.18, '#ff8a5c', [0, 3.72, 1.6], { rot: [PI / 2, 0, 0], seg: 26 }); planeIcon(k, 0, 3.72, 1.72, 0.86, W); }
  else { for (const z of [-0.95, 0.95]) k.box(w - 0.9, 0.12, 0.7, '#bfe3fb', [v ? 0.1 : -0.1, 3.2, z], 0.05, { rough: 0.1 }); k.box(0.7, 0.34, 0.6, CONC, [v ? 1 : -1, 3.3, -1.1], 0.06).cyl(0.17, 0.17, 0.08, C.dark, [v ? 1 : -1, 3.5, -1.1]); }
  return k.build();
});
/** 貨物ターミナル */
export const cargohallModel = () => once('cargohall', () => {
  const k = new Kit(); k.box(4.6, 0.14, 3.6, CONC_D, [0, 0.07, 0], 0.05); block(k, 0, 0, 4.2, 2.1, 3, '#ffe6c9', '#ff9d5c', 0.1);
  for (const x of [-1.2, 1.2]) { k.box(1.6, 1.4, 0.1, W, [x, 0.86, 1.52], 0.05).box(1.42, 1.26, 0.12, '#63c7a0', [x, 0.8, 1.54], 0.03); for (let i = 0; i < 4; i++) k.cube(1.36, 0.04, 0.14, W, [x, 0.4 + i * 0.28, 1.55]); }
  k.box(4.4, 0.12, 0.8, C.yellow, [0, 1.74, 1.8], 0.05); for (const [x, y, z, s, c] of [[-1.5, 0.36, 2.1, 0.5, C.wood], [-0.95, 0.32, 2.2, 0.42, C.brown], [-1.3, 0.82, 2.1, 0.4, '#e8b078'], [1.5, 0.36, 2.1, 0.5, C.wood]] as const) k.box(s, s, s, c, [x, y, z], 0.04).cube(s + 0.01, 0.06, s + 0.01, C.cream, [x, y, z]);
  for (const x of [-1.3, 0, 1.3]) k.box(0.8, 0.34, 1.6, W, [x, 2.5, 0], 0.08).box(0.7, 0.36, 1.3, C.glass, [x, 2.52, 0], 0.05, { rough: 0.1 });
  return k.build();
});
/** 格納庫。大きな口から、飛行機のはなが見える */
export const hangarModel = () => once('hangar', () => {
  const k = new Kit(), w = 5.2, r = '#ff8a5c';
  k.box(w + 0.3, 0.14, 4, CONC_D, [0, 0.07, 0], 0.05); for (const s of [1, -1]) k.box(0.3, 1.6, 3.6, '#fff1df', [s * (w / 2 - 0.1), 0.9, 0], 0.08);
  k.box(w - 0.2, 2.9, 0.2, '#fff1df', [0, 1.4, -1.66], 0.06); vault(k, w + 0.14, 3.5, 1.86, 1.62, r); for (const z of [-1.4, -0.5, 0.4, 1.3]) k.add(new THREE.TorusGeometry(w / 2 + 0.02, 0.06, 5, 20, PI), W, { at: [0, 1.62, z], scale: [1, 0.74, 1] });
  // 暗い中に、飛行機のはな
  k.box(w - 0.6, 1.8, 0.08, '#48597a', [0, 1, 1.72], 0.04, { rough: 0.9 }); vault(k, w - 0.5, 0.06, 1.4, 1.8, '#48597a', 0, 1.74);
  k.ball(0.74, W, [0, 1.1, 1.78], { scale: [1, 1, 0.6] }).ball(0.6, C.glassDark, [0, 1.4, 1.98], { scale: [1, 0.5, 0.5], rough: 0.1, glow: 'night' }).torus(0.22, 0.045, C.dark, [0, 0.94, 2.22], { arc: PI, rot: [0, 0, PI] }); k.box(4, 0.14, 0.3, '#4dabf7', [0, 0.92, 1.8], 0.05);
  for (const s of [1, -1]) { k.box(0.5, 1.7, 0.12, '#ffd9b8', [s * 2.2, 0.95, 1.84], 0.05); for (let i = 0; i < 3; i++) k.cube(0.42, 0.05, 0.14, r, [s * 2.2, 0.5 + i * 0.45, 1.85]); }
  return k.build();
});
/** はじめからある、小さな管制塔 */
export const towerModel = () => once('tower', () => {
  const k = new Kit(); k.box(3, 0.16, 3, CONC_D, [0, 0.08, 0], 0.06).box(2.3, 1.2, 2.2, '#f5f8fc', [0, 0.72, 0], 0.12).box(2.5, 0.16, 2.4, '#ff8a5c', [0, 1.38, 0], 0.06); door(k, 0, 1.1, C.blue, 0.6); windowUnit(k, 1.14, 0.8, 0, 1, 0.5, W, PI / 2);
  for (let i = 0; i < 4; i++) k.cyl(0.72 - i * 0.03, 0.75 - i * 0.03, 0.62, i % 2 ? W : '#ff8a5c', [0, 1.72 + i * 0.62, 0], { seg: 20 });
  k.cyl(1.24, 0.8, 0.3, W, [0, 4.0, 0], { seg: 8 }).cyl(1.3, 1.12, 0.78, C.glass, [0, 4.5, 0], { seg: 8, glow: 'night', rough: 0.1 }); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * PI * 2; k.box(0.08, 0.84, 0.08, W, [Math.sin(a + PI / 8) * 1.2, 4.5, Math.cos(a + PI / 8) * 1.2], 0.02); }
  k.cyl(1.16, 1.46, 0.22, '#ff8a5c', [0, 4.98, 0], { seg: 8 }).cyl(0.04, 0.05, 0.8, W, [0.3, 5.4, 0], { seg: 6 }).ball(0.12, C.red, [0.3, 5.84, 0], { glow: 'always', lo: true });
  return k.build();
});
export const radarModel = () => once('radar', () => ({
  base: new Kit().box(1.8, 0.16, 1.8, CONC_D, [0, 0.08, 0], 0.06).box(1.2, 0.8, 1.2, '#f5f8fc', [0, 0.54, 0], 0.12).box(1.3, 0.12, 1.3, '#3f9ee8', [0, 0.98, 0], 0.05).cyl(0.16, 0.26, 1.1, W, [0, 1.56, 0]).cyl(0.3, 0.3, 0.2, C.dark, [0, 2.14, 0]).build(),
  dish: new Kit().box(2.3, 0.86, 0.12, '#ff8a5c', [0, 0.5, 0.24], 0.06, { rot: [-0.14, 0, 0] }).box(2.1, 0.66, 0.1, W, [0, 0.5, 0.32], 0.05, { rot: [-0.14, 0, 0] }).box(0.12, 0.12, 0.8, C.dark, [0, 0.24, 0.5], 0.03).ball(0.13, C.red, [0, 0.3, 0.92], { glow: 'always', lo: true }).cube(0.1, 0.6, 0.1, C.dark, [0, 0.2, 0.06]).build(),
}));
export const runlightModel = () => once('runlight', () => {
  const k = new Kit(); k.box(4.2, 0.14, 0.2, C.orange, [0, 0.62, 0], 0.05); for (const x of [-1.8, 0, 1.8]) k.cyl(0.06, 0.1, 0.6, W, [x, 0.3, 0], { seg: 8 });
  for (let i = 0; i < 5; i++) k.cyl(0.17, 0.13, 0.2, C.dark, [-1.8 + i * 0.9, 0.78, 0], { seg: 12 }).ball(0.16, ['#fff3b8', '#ff9d8c'][i % 2]!, [-1.8 + i * 0.9, 0.92, 0], { glow: 'always', lo: true });
  return k.build();
});
export const windsockModel = () => once('windsock', () => {
  const sock = (r0: number, r1: number, c: string, i: number) => new Kit().cyl(r1, r0, 0.42, c, [0, 0, 0.21 + i * 0.4], { rot: [PI / 2, 0, 0], seg: 14 }).build();
  return { pole: new Kit().cyl(0.24, 0.3, 0.16, CONC_D, [0, 0.08, 0]).cyl(0.05, 0.07, 2.9, W, [0, 1.5, 0], { seg: 8 }).ball(0.1, C.yellow, [0, 2.98, 0], { lo: true }).build(), sock: [sock(0.3, 0.27, C.orange, 0), sock(0.27, 0.23, W, 0), sock(0.23, 0.19, C.orange, 0), sock(0.19, 0.15, W, 0)] };
});
/** お祝いの、大きな熱気球 */
export const balloonModel = () => once('balloon', () => {
  const k = new Kit(), cols = [C.red, C.yellow, '#4dabf7', W, C.pink, C.yellow];
  for (let i = 0; i < 12; i++) { const g = new THREE.SphereGeometry(1.5, 4, 18, (i / 12) * PI * 2, PI / 6 + 0.005); k.add(g, cols[i % 6]!, { scale: [1, 1.12, 1] }); }
  k.cyl(0.62, 0.36, 0.5, '#ff8a5c', [0, -1.72, 0], { seg: 18 }); for (const [x, z] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]] as const) k.cyl(0.02, 0.02, 0.8, C.wood, [x, -2.24, z], { seg: 5 });
  k.box(0.8, 0.54, 0.8, C.wood, [0, -2.82, 0], 0.1).box(0.86, 0.12, 0.86, C.brown, [0, -2.56, 0], 0.04).ball(0.2, C.skin, [0.12, -2.34, 0.1]).ball(0.21, C.blue, [0.12, -2.26, 0.07], { scale: [1, 0.8, 1] });
  return k.cyl(0.015, 0.015, 2.6, C.cream, [0.3, -4.2, 0.3], { seg: 4 }).build();
});

// ───────── 施設 ─────────

/** 両がわに口のあいた車庫。柱とひさしだけで、車がまっすぐ通りぬける */
const bays = (k: Kit, xs: readonly number[], z: number, d: number, h: number, wall: string, roof: string) => {
  for (const x of xs) { for (const s of [1.12, -1.12]) k.box(0.2, h, d, wall, [x + s, h / 2 + 0.06, z], 0.06); k.box(2.44, 0.36, d + 0.1, wall, [x, h - 0.06, z], 0.08); for (const s of [0.86, -0.86]) k.cube(0.09, 0.02, 1.3, C.yellow, [x + s, 0.085, z + d / 2 + 0.6]); }
  const x0 = Math.min(...xs) - 1.32, x1 = Math.max(...xs) + 1.32; k.box(x1 - x0, 0.16, d + 0.34, roof, [(x0 + x1) / 2, h + 0.18, z], 0.07);
};
const drop = (k: Kit, x: number, y: number, z: number, s: number, c: string) => k.ball(0.2 * s, c, [x, y, z], { scale: [1, 1, 0.5] }).cyl(0, 0.165 * s, 0.34 * s, c, [x, y + 0.23 * s, z], { scale: [1, 1, 0.5], seg: 12 });
const badge = (k: Kit, x: number, y: number, z: number, r: number, c: string) => k.cyl(r, r, 0.14, W, [x, y, z], { rot: [PI / 2, 0, 0], seg: 28 }).cyl(r * 0.84, r * 0.84, 0.18, c, [x, y, z], { rot: [PI / 2, 0, 0], seg: 26 });

/** くうこう しょうぼうしょ：車庫は x = 2.2 と -1.1 */
const fire: Draw = (k, lv) => {
  const r = '#f2604f', pale = '#fff1e6', yl = '#ffd24a';
  apron(k);
  if (lv === 1) { bays(k, [2.2], -0.3, 3.4, 2.2, r, W); block(k, -1.5, -1, 3.4, 1.8, 2.4, pale, r); door(k, -2.3, 0.24, C.blue, 0.6); windowUnit(k, -0.9, 1.1, 0.22, 1, 0.7); badge(k, 2.2, 2.5, 1.5, 0.52, r); drop(k, 2.2, 2.42, 1.64, 1.3, W); flag(k, -2.8, 2, -1.6, r); shrub(k, -3.9, 1, 0.32, C.yellow); return; }
  bays(k, [2.2, -1.1], -0.3, 3.5, 2.3, r, yl); block(k, -3.5, -0.9, 1.9, lv === 3 ? 4.6 : 3.4, 2.4, pale, r); door(k, -3.5, 0.34, C.blue, 0.6); for (let i = 1; i < lv + (lv === 3 ? 0 : 0); i++) windowUnit(k, -3.5, 1.1 + i * 1.3, 0.34, 0.9, 0.7);
  if (lv === 2) { block(k, 0.5, -1, 3.8, 1.2, 2, pale, r, 2.5); for (const x of [-0.6, 0.5, 1.6]) windowUnit(k, x, 3.1, 0.04, 0.74, 0.62); badge(k, 0.5, 4.2, -0.6, 0.66, r); drop(k, 0.5, 4.1, -0.44, 1.7, W); }
  else {
    block(k, 0.56, -0.5, 6, 1.96, 3.2, pale, r, 2.5); for (let i = 0; i < 5; i++) windowUnit(k, -1.7 + i * 1.14, 3.46, 1.14, 0.78, 0.72); windowUnit(k, 3.56, 3.46, -0.5, 1.6, 0.7, W, PI / 2);
    PAD(k, 0.6, 4.62, -0.7, r); badge(k, -3.5, 5.4, -0.3, 0.74, r); drop(k, -3.5, 5.3, -0.14, 1.9, W); flag(k, -4.1, 4.8, -1.7, yl); flag(k, 3.2, 4.6, -1.7, r);
    k.cyl(0.14, 0.18, 0.5, C.yellow, [3.1, 4.9, 0.6]).cyl(0.1, 0.14, 1, C.yellow, [3.1, 5.2, 0.95], { rot: [1.1, 0, 0] });
  }
  k.ball(0.15, C.red, [-3.5 + 0.7, lv === 3 ? 4.95 : 3.75, 0.1], { glow: 'always' }); shrub(k, -4.1, 1.9, 0.28, W); shrub(k, 4, 2.2, 0.26, C.yellow);
};
/** そらの きゅうじょセンター：車庫は x = -1.6 と 1.6 */
const rescue: Draw = (k, lv) => {
  const p = '#ff8fb0', pale = '#fff7f2', o = '#ff9d5c';
  apron(k, '#eef1f6'); const hs = new Kit(); heart(hs, 0, 0, 0, 1, W);
  if (lv === 1) { bays(k, [-1.6], -0.5, 3, 2.1, p, W); block(k, 1.8, -1.1, 3, 1.8, 2.4, pale, p); door(k, 2.6, 0.14, C.blue, 0.6); windowUnit(k, 1.2, 1.1, 0.12, 0.9, 0.7); badge(k, -1.6, 2.5, 1.08, 0.54, p); k.kit(hs, { at: [-1.6, 2.5, 1.2], scale: 0.7 }); flag(k, 3, 2, -1.8, p); shrub(k, 3.9, 1.2, 0.3, C.pink); return; }
  bays(k, [-1.6, 1.6], -0.5, 3.2, 2.2, p, W); block(k, -3.7, -1.2, 1.5, lv === 3 ? 4.5 : 3.2, 2.4, pale, p); door(k, -3.7, 0.06, C.blue, 0.6); for (let i = 1; i < lv + 1 - (lv === 2 ? 1 : 0); i++) windowUnit(k, -3.7, 1 + i * 1.4, 0.04, 0.8, 0.7);
  if (lv === 2) { block(k, 0.2, -1.2, 5.2, 1.3, 2.1, pale, p, 2.4); for (const x of [-1.6, -0.4, 0.8, 2]) windowUnit(k, x, 3.06, -0.12, 0.8, 0.66); badge(k, 0.2, 4.3, -0.9, 0.7, p); k.kit(hs, { at: [0.2, 4.3, -0.76], scale: 0.94 }); }
  else {
    block(k, 0.5, -1.1, 6.4, 2.06, 3.2, pale, p, 2.4); for (let i = 0; i < 5; i++) windowUnit(k, -1.9 + i * 1.2, 3.46, 0.54, 0.8, 0.74); windowUnit(k, 3.7, 3.46, -1.1, 1.6, 0.7, W, PI / 2);
    PAD(k, 1.2, 4.62, -1.6, p); badge(k, -1.5, 5.36, -0.1, 0.78, p); k.kit(hs, { at: [-1.5, 5.36, 0.04], scale: 1.04 }); flag(k, -4, 4.7, -2, p); flag(k, 3.4, 4.6, -2.3, o);
    // ふくらむ、黄色いすべり台
    k.box(1, 0.3, 2.2, C.yellow, [3.7, 1.5, 1.2], 0.12, { rot: [0.72, 0, 0] }); for (const s of [0.5, -0.5]) k.capsule(0.14, 2.1, C.orange, [3.7 + s, 1.66, 1.2], { rot: [PI / 2 + 0.72, 0, 0] });
  }
  shrub(k, -4.2, 1.6, 0.28, C.pink); shrub(k, 0, 2.3, 0.24, W);
};
/** ひこうきの せいびきち：車庫は x = -3.2・-0.7・1.8 */
const works: Draw = (k, lv) => {
  const o = '#ff9a3d', yl = '#ffcc33', pale = '#fff4de', xs = [-3.2, -0.7, 1.8].slice(0, lv);
  k.box(9.1, 0.07, 6.2, CONC, [0, 0.035, 0], 0.03, { rough: 0.95 }); bays(k, xs, -0.3, 3.2, 2.1, o, yl);
  const gear = (x: number, y: number, z: number, r: number) => { k.cyl(r * 0.82, r * 0.82, 0.2, yl, [x, y, z], { rot: [PI / 2, 0, 0], seg: 24 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; k.box(r * 0.36, r * 0.36, 0.2, yl, [x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, z], 0.04, { rot: [0, 0, a] }); } k.cyl(r * 0.34, r * 0.34, 0.24, W, [x, y, z], { rot: [PI / 2, 0, 0] }); };
  if (lv === 1) { block(k, 1.6, -1.1, 4, 1.8, 2.2, pale, o); door(k, 0.4, 0.04, C.blue, 0.6); windowUnit(k, 1.6, 1.1, 0.02, 0.9, 0.7); windowUnit(k, 2.8, 1.1, 0.02, 0.8, 0.7); gear(1.6, 2.6, -0.6, 0.5); }
  else if (lv === 2) {
    // まるい屋根の、小さな格納庫
    k.box(3.6, 1.9, 3, pale, [2.55, 1, -1.1], 0.1); vault(k, 3.8, 3.1, 1.3, 1.9, o, 2.55, -1.1); k.box(2.6, 1.6, 0.1, '#48597a', [2.55, 0.92, 0.42], 0.05).ball(0.52, W, [2.55, 0.94, 0.5], { scale: [1, 1, 0.6] }).ball(0.42, C.glassDark, [2.55, 1.16, 0.64], { scale: [1, 0.5, 0.5], glow: 'night' }).torus(0.15, 0.035, C.dark, [2.55, 0.84, 0.82], { arc: PI, rot: [0, 0, PI] });
    block(k, -1.95, -0.9, 4.6, 1.2, 1.9, pale, o, 2.36); for (const x of [-3.5, -2.4, -1.4, -0.4]) windowUnit(k, x, 2.98, 0.08, 0.72, 0.6); gear(2.55, 3.4, 0.5, 0.56);
  } else {
    // 3つの車庫をまたぐ、大きな丸屋根の整備工場
    k.box(8.4, 1.6, 2.9, pale, [-0.1, 3.1, -0.9], 0.1); vault(k, 8.7, 3, 1.7, 3.84, o, -0.1, -0.9); for (let i = 0; i < 6; i++) windowUnit(k, -3.4 + i * 1.32, 3.04, 0.58, 0.9, 0.7); windowUnit(k, 4.1, 3.04, -0.9, 1.5, 0.7, W, PI / 2);
    gear(-0.1, 4.6, 0.66, 0.72); k.box(0.16, 1.3, 0.9, '#4dabf7', [-2.7, 5.2, -1.3], 0.06).box(0.16, 1.3, 0.9, C.red, [2.5, 5.2, -1.3], 0.06); flag(k, 3.9, 3.9, -2, yl);
    block(k, 3.9, 1.5, 1, 1.1, 1.4, '#ffe1b8', o);
  }
  // はずしたエンジンと、工具の棚。育つほど増える
  const eng = (x: number, z: number, c: string) => k.cyl(0.36, 0.3, 0.9, c, [x, 0.66, z], { rot: [PI / 2, 0, 0], seg: 18 }).torus(0.34, 0.07, W, [x, 0.66, z + 0.45]).cyl(0.28, 0.28, 0.04, C.dark, [x, 0.66, z + 0.44], { rot: [PI / 2, 0, 0] }).box(0.7, 0.1, 0.8, C.metal, [x, 0.24, z], 0.03).box(0.1, 0.4, 0.5, C.metal, [x, 0.4, z], 0.02);
  if (lv < 3) eng(lv === 1 ? 0.6 : 3.9, 1.9, '#4dabf7'); if (lv === 1) eng(3.4, 1.7, C.red); k.box(0.7, 0.6, 0.4, C.red, [4.1, 0.4, 2.6], 0.06).box(0.72, 0.05, 0.42, W, [4.1, 0.42, 2.6], 0.02);
};
/** くうこう かんりセンター：車庫は x = -3.4・-0.9・1.6。高い管制塔が、育つたびにのびる */
export const RADAR_AT = [0.2, 4.0, -1.6] as const;
const control: Draw = (k, lv) => {
  const b = '#3f8fe0', pale = '#f4f8ff', xs = [-3.4, -0.9, 1.6].slice(0, lv);
  apron(k, '#d6dfea'); bays(k, xs, -0.5, 3, 2.1, b, W);
  const T = [0, 2.5, 4.3, 6.3][lv]!, tx = 3.5, tz = -1.2, r = lv === 1 ? 0.75 : 0.95;
  k.cyl(0.62, 0.8, T, pale, [tx, T / 2 + 0.06, tz], { seg: 22 }); for (let y = 1.2; y < T - 0.5; y += 1.5) k.cyl(0.7, 0.72, 0.26, b, [tx, y, tz], { seg: 22 });
  k.cyl(r * 1.16, 0.66, 0.34, W, [tx, T + 0.1, tz], { seg: 10 }).cyl(r * 1.3, r * 1.1, 0.8, C.glass, [tx, T + 0.64, tz], { seg: 10, glow: 'night', rough: 0.1 }); for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; k.box(0.07, 0.84, 0.07, W, [tx + Math.sin(a) * r * 1.19, T + 0.64, tz + Math.cos(a) * r * 1.19], 0.02); }
  k.cyl(r * 1.05, r * 1.46, 0.26, b, [tx, T + 1.14, tz], { seg: 10 }).cyl(0.04, 0.05, 0.8, W, [tx + 0.2, T + 1.6, tz], { seg: 6 }).ball(0.13, C.red, [tx + 0.2, T + 2.04, tz], { glow: 'always', lo: true });
  if (lv === 1) { block(k, 0.6, -1.1, 3.4, 1.8, 2.2, pale, b); door(k, -0.4, 0.04, C.yellow, 0.6); windowUnit(k, 1.2, 1.1, 0.02, 1.1, 0.7); badge(k, 0.8, 2.6, -0.4, 0.56, b); towerIcon(k, 0.8, 2.58, -0.28, 0.66, W, b); return; }
  const w = lv === 3 ? 6.6 : 5, x = lv === 3 ? -1 : -2.1; block(k, x, -1.1, w, 1.4, 2.4, pale, b, 2.3); for (let i = 0; i < lv + 2; i++) windowUnit(k, x - w / 2 + (w / (lv + 2)) * (i + 0.5), 3, 0.14, 0.82, 0.68);
  badge(k, lv === 3 ? -2.6 : -2.1, 4.5, -0.6, 0.72, b); towerIcon(k, lv === 3 ? -2.6 : -2.1, 4.46, -0.46, 0.86, W, b);
  if (lv === 3) { k.cyl(0.24, 0.32, 0.3, C.dark, [RADAR_AT[0], RADAR_AT[1] - 0.06, RADAR_AT[2]]); flag(k, -4, 3.8, -1.8, b); flag(k, 1.8, 3.8, -1.9, C.yellow); for (let y = 2; y < 6; y += 1.5) k.ball(0.16, '#ffe27a', [tx, y, tz + 0.7], { glow: 'night', lo: true }); }
  shrub(k, 4.1, 1.4, 0.3, C.yellow); shrub(k, -4.2, 2, 0.26, W);
};
const DRAW: Record<string, Draw> = { fire, rescue, works, control };
export const facilityModel = (id: string, level: number) => once(`fac:${id}:${level}`, () => { const k = new Kit(); DRAW[id]!(k, level); return k.build(); });

import * as THREE from 'three';
import { C } from '../config/palette';
import { door, shrub, windowUnit } from './buildings';
import { Kit, once } from './kit';

const PI = Math.PI;
/**
 * 施設の模型。原点は予定地のまんなか、正面は +z。
 * レベルが上がるたびに、階・設備・かざりが増えて、遠くからでも育ったことが分かるようにする。
 */
type Draw = (k: Kit, level: number) => void;
const PAD = (k: Kit, x: number, y: number, z: number, ring: string) => {
  k.cyl(1.5, 1.6, 0.3, C.metal, [x, y + 0.15, z], { seg: 30 }).cyl(1.4, 1.4, 0.05, '#5d6b85', [x, y + 0.31, z], { seg: 30 }).torus(1.15, 0.05, ring, [x, y + 0.335, z], { rot: [PI / 2, 0, 0], scale: [1, 1, 0.4] });
  for (const s of [1, -1]) k.cube(0.16, 0.03, 1, C.white, [x + s * 0.34, y + 0.345, z]);
  k.cube(0.56, 0.03, 0.16, C.white, [x, y + 0.345, z]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.ball(0.08, C.green, [x + Math.cos(a) * 1.4, y + 0.35, z + Math.sin(a) * 1.4], { glow: 'always', lo: true }); }
};
const flag = (k: Kit, x: number, y: number, z: number, c: string) => k.cyl(0.035, 0.035, 1.5, C.white, [x, y + 0.75, z], { seg: 6 }).ball(0.08, C.yellow, [x, y + 1.54, z], { lo: true }).box(0.8, 0.46, 0.05, c, [x + 0.42, y + 1.22, z], 0.02);
const HEART = () => once('heartShape', () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.46); s.bezierCurveTo(-0.78, 0.04, -0.52, 0.5, -0.24, 0.46); s.bezierCurveTo(-0.1, 0.44, 0, 0.34, 0, 0.22);
  s.bezierCurveTo(0, 0.34, 0.1, 0.44, 0.24, 0.46); s.bezierCurveTo(0.52, 0.5, 0.78, 0.04, 0, -0.46);
  return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 10 });
});
const heart = (k: Kit, x: number, y: number, z: number, s: number, c: string) => k.add(HEART(), c, { at: [x, y, z - 0.04], scale: s });
const star = (k: Kit, x: number, y: number, z: number, r: number) => {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + PI / 2; k.cyl(0, r * 0.46, r * 0.95, C.yellow, [x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, z], { rot: [0, 0, a - PI / 2], scale: [1, 1, 0.35], seg: 8 }); }
  k.ball(r * 0.5, C.yellow, [x, y, z], { scale: [1, 1, 0.4] });
};
const apron = (k: Kit, color = '#c9ced8') => k.box(9.1, 0.07, 6.2, color, [0, 0.035, 0], 0.03, { rough: 0.8 });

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

/** 建設予定地。何が建つかを、立て札の絵で伝える */
export const lotModel = (id: string, color: string) => once(`lot:${id}`, () => {
  const k = new Kit();
  k.box(9, 0.06, 6, C.dirt, [0, 0.03, 0], 0.03, { rough: 0.95 }).box(8.2, 0.03, 5.2, '#e3b878', [0, 0.07, 0], 0.01, { rough: 0.95 });
  // ロープの柵
  for (const [x, z] of [[-4.2, -2.7], [0, -2.7], [4.2, -2.7], [-4.2, 0], [4.2, 0], [-4.2, 2.7], [4.2, 2.7]] as const) k.cyl(0.08, 0.1, 0.7, C.white, [x, 0.38, z], { seg: 8 }).ball(0.12, color, [x, 0.78, z], { lo: true });
  for (const [x, z, w, d] of [[-2.1, -2.7, 4.2, 0.06], [2.1, -2.7, 4.2, 0.06], [-4.2, -1.35, 0.06, 2.7], [4.2, -1.35, 0.06, 2.7], [-4.2, 1.35, 0.06, 2.7], [4.2, 1.35, 0.06, 2.7]] as const) k.cube(w, 0.07, d, C.yellow, [x, 0.6, z]);
  for (const [x, z, r] of [[-2, 0.9, 0.5], [2.3, -1.2, 0.6], [2.6, 1.3, 0.35]] as const) k.cyl(r, r, 0.012, C.dirtDark, [x, 0.09, z], { seg: 16, rough: 0.95 });
  k.box(1.1, 0.16, 0.6, C.wood, [-2.6, 0.16, -1.4], 0.04).box(1.1, 0.16, 0.6, C.wood, [-2.5, 0.32, -1.4], 0.04);
  // 看板は、横画面と縦画面のどちらからも見える向きに
  const b = new Kit(), i = new Kit();
  for (const s of [1, -1]) b.cyl(0.07, 0.07, 1.5, C.wood, [s * 0.7, 0.75, -0.02], { seg: 8 });
  b.box(2, 1.5, 0.16, C.white, [0, 1.75, 0], 0.16).box(1.78, 1.28, 0.18, color, [0, 1.75, 0.01], 0.14);
  if (id === 'fire') i.ball(0.3, C.white, [0, -0.1, 0], { scale: [1, 1, 0.4] }).cyl(0, 0.26, 0.5, C.white, [0, 0.24, 0], { scale: [1, 1, 0.4] });
  if (id === 'hospital') heart(i, 0, 0.04, 0, 1.3, C.white);
  if (id === 'police') star(i, 0, 0, 0, 0.5);
  if (id === 'works') { i.cyl(0.3, 0.3, 0.1, C.white, [0, 0, 0], { rot: [PI / 2, 0, 0] }); for (let n = 0; n < 8; n++) { const a = (n / 8) * PI * 2; i.box(0.16, 0.16, 0.1, C.white, [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0], 0.03, { rot: [0, 0, a] }); } i.cyl(0.12, 0.12, 0.14, color, [0, 0, 0], { rot: [PI / 2, 0, 0] }); }
  b.kit(i, { at: [0, 1.75, 0.14] });
  k.kit(b, { at: [0, 0, -0.2], rot: [0, 0.78, 0] });
  return k.build();
});
/** 止まっている施設にかぶせる、ばんそうこうと板 */
export const haltModel = () => once('halt', () => {
  const k = new Kit();
  for (const [x, r] of [[-2, 0.5], [1.6, -0.45]] as const) k.box(2.6, 0.34, 0.12, C.wood, [x, 1.3, 0], 0.04, { rot: [0, 0, r] }).box(2.6, 0.34, 0.14, '#c98d5b', [x, 1.3, 0.04], 0.04, { rot: [0, 0, -r] });
  return k.build();
});
/** 建てている間の足場 */
export const scaffoldModel = () => once('scaffold', () => {
  const k = new Kit();
  for (const x of [-4.2, -1.4, 1.4, 4.2]) for (const z of [-2.8, 1.2]) k.cyl(0.07, 0.07, 3.4, C.yellow, [x, 1.7, z], { seg: 8 });
  for (const y of [1.1, 2.3, 3.3]) for (const z of [-2.8, 1.2]) k.box(8.6, 0.1, 0.16, y > 3 ? C.orange : C.wood, [0, y, z], 0.03);
  for (const x of [-4.2, 4.2]) for (const y of [1.1, 2.3]) k.box(0.16, 0.1, 4, C.wood, [x, y, -0.8], 0.03);
  return k.build();
});
export const roadCrack = () => once('crack', () => {
  const k = new Kit(), dark = '#4b556b';
  for (const [x, z, w, d, r] of [[0, 0, 1.5, 0.5, 0.3], [-0.5, 0.35, 0.9, 0.3, -0.7], [0.6, -0.3, 1, 0.28, 0.9], [0.5, 0.4, 0.7, 0.22, -0.2]] as const) k.cube(w, 0.02, d, dark, [x, 0.012, z], { rot: [0, r, 0], rough: 0.95 });
  for (const [x, z, s, r] of [[-0.9, -0.35, 0.36, 0.5], [0.95, 0.35, 0.32, 1.2], [0.1, -0.6, 0.26, 2], [-0.2, 0.7, 0.28, 0.2]] as const) k.box(s, s * 0.5, s * 0.8, C.road, [x, s * 0.22, z], 0.04, { rot: [0.3, r, 0.25], rough: 0.85 });
  for (const s of [1, -1]) k.box(0.4, 0.05, 0.4, C.orange, [s * 1.25, 0.03, -s * 0.1], 0.02).cyl(0.04, 0.16, 0.5, C.orange, [s * 1.25, 0.28, -s * 0.1], { seg: 14 }).cyl(0.085, 0.12, 0.13, C.white, [s * 1.25, 0.3, -s * 0.1], { seg: 14 });
  return k.build();
});

// ───────── 目印 ─────────
export type MarkerIcon = 'help' | 'water' | 'wrench' | 'paw' | 'hand' | 'up' | 'traffic';
const disc = (c: string) => new Kit().cyl(0.82, 0.82, 0.2, C.white, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 30 }).cyl(0.69, 0.69, 0.24, c, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 30 });
/** 困りごとの上に浮かぶ目印。色と形で種類を分ける */
export const markerModel = (icon: MarkerIcon) => once(`marker:${icon}`, () => {
  const z = 0.16;
  if (icon === 'help') { const k = disc(C.pink); heart(k, 0, -0.02, z, 1, C.white); return k.build(); }
  if (icon === 'water') { const k = disc(C.blue); return k.ball(0.27, C.white, [0, -0.12, z], { scale: [1, 1, 0.4] }).cyl(0, 0.235, 0.46, C.white, [0, 0.2, z], { scale: [1, 1, 0.4] }).build(); }
  if (icon === 'paw') { const k = disc(C.orange); k.ball(0.25, C.white, [0, -0.12, z], { scale: [1.15, 0.9, 0.4] }); for (const [x, y] of [[-0.33, 0.12], [-0.12, 0.31], [0.12, 0.31], [0.33, 0.12]] as const) k.ball(0.11, C.white, [x, y, z], { scale: [0.9, 1.15, 0.5], lo: true }); return k.build(); }
  if (icon === 'traffic') { const k = disc('#5b7fd0'); k.box(0.36, 0.84, 0.12, C.white, [0, 0, z], 0.12); [C.red, C.yellow, C.green].forEach((c, i) => k.ball(0.1, c, [0, 0.25 - i * 0.25, z + 0.07], { lo: true, scale: [1, 1, 0.5] })); return k.build(); }
  if (icon === 'up') { const k = disc(C.green); return k.cyl(0, 0.4, 0.42, C.white, [0, 0.2, z], { seg: 3, rot: [0, PI, 0], scale: [1, 1, 0.3] }).box(0.28, 0.42, 0.12, C.white, [0, -0.18, z], 0.05).build(); }
  if (icon === 'hand') {
    // 人さし指で、下を指す手
    const k = new Kit(), g = '#fff7ea';
    k.capsule(0.19, 0.62, g, [0, 0.42, 0]).box(0.86, 0.66, 0.42, g, [0.2, 1.04, 0], 0.2).capsule(0.17, 0.28, g, [-0.34, 0.9, 0.02], { rot: [0, 0, 0.7] });
    for (const x of [0.36, 0.62]) k.ball(0.17, g, [x, 0.74, 0.06]);
    k.box(0.78, 0.4, 0.46, C.red, [0.2, 1.5, 0], 0.14).box(0.84, 0.14, 0.5, C.white, [0.2, 1.32, 0], 0.06);
    return k.build();
  }
  const k = disc(C.yellow);
  const w = new Kit().box(0.2, 0.62, 0.14, C.navy, [0, -0.08, 0], 0.06).torus(0.2, 0.085, C.navy, [0, 0.34, 0], { arc: 4.4, rot: [0, 0, PI / 2 + 0.94] }).ball(0.13, C.navy, [0, -0.4, 0], { scale: [1, 1, 0.6] });
  return k.kit(w, { at: [0.02, 0, 0.14], rot: [0, 0, -0.6] }).build();
});
/** 炎の1枚。大きさをゆっくり変えて、やわらかくゆらす（点滅はしない） */
export const flameGeometry = () => once('flame', () => {
  const p = [[0, 0], [0.34, 0.05], [0.46, 0.3], [0.4, 0.58], [0.2, 0.92], [0, 1.3]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(p, 12);
});

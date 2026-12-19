import * as THREE from 'three';
import { C } from '../config/palette';
import type { MarkerIcon } from '../maps/types';
import { Kit, once } from './kit';

const PI = Math.PI;
/**
 * 施設の模型に使う部品。形は maps/<id>/models.ts にある。原点は予定地のまんなか、正面は +z。
 * レベルが上がるたびに、階・設備・かざりが増えて、遠くからでも育ったことが分かるようにする。
 */
export type Draw = (k: Kit, level: number) => void;
export const PAD = (k: Kit, x: number, y: number, z: number, ring: string) => {
  k.cyl(1.5, 1.6, 0.3, C.metal, [x, y + 0.15, z], { seg: 30 }).cyl(1.4, 1.4, 0.05, '#5d6b85', [x, y + 0.31, z], { seg: 30 }).torus(1.15, 0.05, ring, [x, y + 0.335, z], { rot: [PI / 2, 0, 0], scale: [1, 1, 0.4] });
  for (const s of [1, -1]) k.cube(0.16, 0.03, 1, C.white, [x + s * 0.34, y + 0.345, z]);
  k.cube(0.56, 0.03, 0.16, C.white, [x, y + 0.345, z]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; k.ball(0.08, C.green, [x + Math.cos(a) * 1.4, y + 0.35, z + Math.sin(a) * 1.4], { glow: 'always', lo: true }); }
};
export const flag = (k: Kit, x: number, y: number, z: number, c: string) => k.cyl(0.035, 0.035, 1.5, C.white, [x, y + 0.75, z], { seg: 6 }).ball(0.08, C.yellow, [x, y + 1.54, z], { lo: true }).box(0.8, 0.46, 0.05, c, [x + 0.42, y + 1.22, z], 0.02);
const HEART = () => once('heartShape', () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.46); s.bezierCurveTo(-0.78, 0.04, -0.52, 0.5, -0.24, 0.46); s.bezierCurveTo(-0.1, 0.44, 0, 0.34, 0, 0.22);
  s.bezierCurveTo(0, 0.34, 0.1, 0.44, 0.24, 0.46); s.bezierCurveTo(0.52, 0.5, 0.78, 0.04, 0, -0.46);
  return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 10 });
});
export const heart = (k: Kit, x: number, y: number, z: number, s: number, c: string) => k.add(HEART(), c, { at: [x, y, z - 0.04], scale: s });
export const star = (k: Kit, x: number, y: number, z: number, r: number) => {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + PI / 2; k.cyl(0, r * 0.46, r * 0.95, C.yellow, [x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, z], { rot: [0, 0, a - PI / 2], scale: [1, 1, 0.35], seg: 8 }); }
  k.ball(r * 0.5, C.yellow, [x, y, z], { scale: [1, 1, 0.4] });
};
export const apron = (k: Kit, color = '#c9ced8') => k.box(9.1, 0.07, 6.2, color, [0, 0.035, 0], 0.03, { rough: 0.8 });


/** 絵のしるしに使う、上から見た飛行機と、管制塔 */
export const planeIcon = (k: Kit, x: number, y: number, z: number, s: number, c: string, tilt = -0.7) => {
  const i = new Kit().capsule(0.1, 0.74, c, [0, 0, 0]).box(1.02, 0.2, 0.12, c, [0, 0.02, 0], 0.05).box(0.46, 0.13, 0.12, c, [0, -0.38, 0], 0.04);
  for (const d of [1, -1]) i.box(0.5, 0.17, 0.12, c, [d * 0.3, -0.04, 0], 0.05, { rot: [0, 0, -d * 0.45] });
  k.kit(i, { at: [x, y, z], rot: [0, 0, tilt], scale: s });
};
export const towerIcon = (k: Kit, x: number, y: number, z: number, s: number, c: string, glass: string) => {
  const i = new Kit().box(0.24, 0.66, 0.12, c, [0, -0.2, 0], 0.04).box(0.74, 0.3, 0.14, c, [0, 0.2, 0], 0.07).box(0.54, 0.13, 0.17, glass, [0, 0.21, 0], 0.03).box(0.5, 0.09, 0.12, c, [0, 0.41, 0], 0.04).cyl(0.03, 0.03, 0.2, c, [0, 0.52, 0], { seg: 6 }).box(0.5, 0.1, 0.12, c, [0, -0.5, 0], 0.04);
  k.kit(i, { at: [x, y, z], scale: s });
};

/** 正面から見た列車・ゴンドラ・岩 */
export const trainIcon = (k: Kit, x: number, y: number, z: number, s: number, c: string, glass: string) => {
  const i = new Kit().box(0.62, 0.7, 0.12, c, [0, 0.06, 0], 0.14).box(0.44, 0.24, 0.16, glass, [0, 0.18, 0], 0.05).cyl(0.07, 0.07, 0.16, glass, [0.17, -0.14, 0], { rot: [PI / 2, 0, 0] }).cyl(0.07, 0.07, 0.16, glass, [-0.17, -0.14, 0], { rot: [PI / 2, 0, 0] });
  for (const d of [1, -1]) i.box(0.09, 0.3, 0.1, c, [d * 0.26, -0.42, 0], 0.03, { rot: [0, 0, d * 0.6] }); i.box(0.7, 0.07, 0.1, c, [0, -0.42, 0], 0.03);
  k.kit(i, { at: [x, y, z], scale: s });
};
export const gondolaIcon = (k: Kit, x: number, y: number, z: number, s: number, c: string, glass: string) => k.kit(new Kit().box(0.96, 0.07, 0.1, c, [0, 0.42, 0], 0.03, { rot: [0, 0, 0.2] }).box(0.07, 0.3, 0.1, c, [0, 0.26, 0], 0.03).box(0.66, 0.54, 0.12, c, [0, -0.14, 0], 0.14).box(0.5, 0.2, 0.16, glass, [0, -0.06, 0], 0.05), { at: [x, y, z], scale: s });
export const rockIcon = (k: Kit, x: number, y: number, z: number, s: number, c: string, line: string) => k.kit(new Kit().ball(0.36, c, [0, -0.04, 0], { scale: [1.1, 0.95, 0.35] }).ball(0.18, c, [0.4, -0.26, 0], { scale: [1, 0.9, 0.5] }).ball(0.15, c, [-0.4, -0.28, 0], { scale: [1, 0.9, 0.5] }).box(0.06, 0.26, 0.05, line, [0.06, 0.06, 0.13], 0.02, { rot: [0, 0, 0.5] }).box(0.05, 0.2, 0.05, line, [-0.06, -0.12, 0.13], 0.02, { rot: [0, 0, -0.6] }), { at: [x, y, z], scale: s });

/** 建設予定地。何が建つかを、立て札の絵で伝える */
export type SignIcon = 'drop' | 'heart' | 'star' | 'gear' | 'ring' | 'tower' | 'train';
export const lotModel = (id: string, color: string, sign: SignIcon) => once(`lot:${id}`, () => {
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
  if (sign === 'drop') i.ball(0.3, C.white, [0, -0.1, 0], { scale: [1, 1, 0.4] }).cyl(0, 0.26, 0.5, C.white, [0, 0.24, 0], { scale: [1, 1, 0.4] });
  if (sign === 'heart') heart(i, 0, 0.04, 0, 1.3, C.white);
  if (sign === 'star') star(i, 0, 0, 0, 0.5);
  if (sign === 'ring') { i.torus(0.34, 0.13, C.white, [0, 0, 0]); for (let n = 0; n < 4; n++) { const a = (n / 4) * PI * 2 + PI / 4; i.box(0.2, 0.32, 0.3, C.red, [Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0], 0.05, { rot: [0, 0, a + PI / 2] }); } }
  if (sign === 'gear') { i.cyl(0.3, 0.3, 0.1, C.white, [0, 0, 0], { rot: [PI / 2, 0, 0] }); for (let n = 0; n < 8; n++) { const a = (n / 8) * PI * 2; i.box(0.16, 0.16, 0.1, C.white, [Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0], 0.03, { rot: [0, 0, a] }); } i.cyl(0.12, 0.12, 0.14, color, [0, 0, 0], { rot: [PI / 2, 0, 0] }); }
  if (sign === 'tower') towerIcon(i, 0, 0, 0, 0.9, C.white, color);
  if (sign === 'train') trainIcon(i, 0, 0.02, 0, 1, C.white, color);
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
const disc = (c: string) => new Kit().cyl(0.82, 0.82, 0.2, C.white, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 30 }).cyl(0.69, 0.69, 0.24, c, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 30 });
/** 困りごとの上に浮かぶ目印。色と形で種類を分ける */
export const markerModel = (icon: MarkerIcon) => once(`marker:${icon}`, () => {
  const z = 0.16;
  if (icon === 'help') { const k = disc(C.pink); heart(k, 0, -0.02, z, 1, C.white); return k.build(); }
  if (icon === 'water') { const k = disc(C.blue); return k.ball(0.27, C.white, [0, -0.12, z], { scale: [1, 1, 0.4] }).cyl(0, 0.235, 0.46, C.white, [0, 0.2, z], { scale: [1, 1, 0.4] }).build(); }
  if (icon === 'paw') { const k = disc(C.orange); k.ball(0.25, C.white, [0, -0.12, z], { scale: [1.15, 0.9, 0.4] }); for (const [x, y] of [[-0.33, 0.12], [-0.12, 0.31], [0.12, 0.31], [0.33, 0.12]] as const) k.ball(0.11, C.white, [x, y, z], { scale: [0.9, 1.15, 0.5], lo: true }); return k.build(); }
  if (icon === 'traffic') { const k = disc('#5b7fd0'); k.box(0.36, 0.84, 0.12, C.white, [0, 0, z], 0.12); [C.red, C.yellow, C.green].forEach((c, i) => k.ball(0.1, c, [0, 0.25 - i * 0.25, z + 0.07], { lo: true, scale: [1, 1, 0.5] })); return k.build(); }
  if (icon === 'anchor') { const k = disc('#3fa9c9'); return k.box(0.13, 0.76, 0.12, C.white, [0, -0.02, z], 0.05).torus(0.12, 0.055, C.white, [0, 0.42, z]).box(0.46, 0.12, 0.12, C.white, [0, 0.2, z], 0.05).torus(0.36, 0.07, C.white, [0, -0.06, z], { arc: PI, rot: [0, 0, PI] }).ball(0.1, C.white, [0.36, -0.06, z], { lo: true }).ball(0.1, C.white, [-0.36, -0.06, z], { lo: true }).build(); }
  if (icon === 'plane') { const k = disc('#4a8fe0'); planeIcon(k, 0, 0, z, 1.06, C.white); return k.build(); }
  if (icon === 'tower') { const k = disc('#2fa6a0'); towerIcon(k, 0, -0.02, z, 1, C.white, '#2fa6a0'); return k.build(); }
  if (icon === 'train') { const k = disc('#3f8fe0'); trainIcon(k, 0, 0.02, z, 1.04, C.white, '#3f8fe0'); return k.build(); }
  if (icon === 'gondola') { const k = disc('#2fa98f'); gondolaIcon(k, 0, 0, z, 1, C.white, '#2fa98f'); return k.build(); }
  if (icon === 'rock') { const k = disc('#b98558'); rockIcon(k, 0, 0.02, z, 1, C.white, '#b98558'); return k.build(); }
  if (icon === 'bag') { const k = disc('#b07be0'); return k.box(0.8, 0.52, 0.14, C.white, [0, -0.09, z], 0.1).torus(0.17, 0.055, C.white, [0, 0.19, z], { arc: PI }).cube(0.06, 0.52, 0.16, '#b07be0', [0.22, -0.09, z]).cube(0.06, 0.52, 0.16, '#b07be0', [-0.22, -0.09, z]).build(); }
  if (icon === 'plant') { const k = disc(C.green); return k.box(0.14, 0.42, 0.1, C.white, [0, -0.3, z], 0.05).ball(0.3, C.white, [0, 0.2, z], { scale: [1, 1, 0.4] }).ball(0.21, C.white, [0.25, 0.03, z], { scale: [1, 1, 0.4], lo: true }).ball(0.21, C.white, [-0.25, 0.03, z], { scale: [1, 1, 0.4], lo: true }).build(); }
  if (icon === 'party') { const k = disc('#ff7a9c'); star(k, 0, 0, z, 0.5); return k.build(); }
  if (icon === 'box') { const k = disc('#4a8fe0'); return k.box(0.78, 0.6, 0.14, C.white, [0, -0.04, z], 0.06).cube(0.16, 0.6, 0.18, '#ffcf3a', [0, -0.04, z]).cube(0.78, 0.05, 0.16, '#4a8fe0', [0, 0.12, z]).build(); }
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

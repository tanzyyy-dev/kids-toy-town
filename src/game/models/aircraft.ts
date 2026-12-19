import * as THREE from 'three';
import { C } from '../config/palette';
import type { AircraftKind } from '../config/vehicles';
import { Kit, once } from './kit';

const PI = Math.PI;
/** 飛行機の正面は +z。車輪の下が y=0。 */
export interface AircraftModel {
  body: THREE.BufferGeometry;
  /** 車輪の足。しまうときは、上へ縮む */
  gear: THREE.BufferGeometry;
  wheels: readonly (readonly [number, number, number, number])[];
  props: readonly { geo: THREE.BufferGeometry; at: readonly [number, number, number] }[];
  /** 胴のまんなかの高さ。かたむくときの軸 */
  axis: number;
}

/** 左右がつながった翼。根もとの前後、先の前後、片側の長さ */
function wing(k: Kit, y: number, half: number, root: readonly [number, number], tip: readonly [number, number], t: number, color: string) {
  const s = new THREE.Shape(), [a, b] = root, [c, d] = tip;
  s.moveTo(0, -a); s.lineTo(half - 0.12, -c); s.quadraticCurveTo(half, -c, half, -c + 0.14); s.lineTo(half, -d); s.lineTo(0, -b); s.lineTo(-half, -d); s.lineTo(-half, -c + 0.14); s.quadraticCurveTo(-half, -c, -half + 0.12, -c); s.closePath();
  k.slab(s, t, color, y, { bevel: Math.min(0.035, t / 3) });
}
/** 垂直の尾翼。(z, y) の形 */
function fin(k: Kit, pts: readonly (readonly [number, number])[], t: number, color: string, x = 0) {
  const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2 }); g.rotateY(-PI / 2); g.translate(t / 2, 0, 0);
  k.add(g, color, { at: [x, 0, 0] });
}
/** 胴。前と後ろがまるい筒に、おなかの色をかさねる */
function tube(k: Kit, r: number, len: number, y: number, top: string, belly: string, up = 0.16) {
  const L = len - r * 2;
  k.capsule(r, L * 0.62, top, [0, y, L * 0.19], { rot: [PI / 2, 0, 0] });
  // うしろは細くなって、少し上がる
  k.cyl(r * 0.26, r * 0.985, L * 0.56, top, [0, y + up * 0.5, -L * 0.385], { rot: [-PI / 2 - up / (L * 0.56), 0, 0], seg: 22 }).ball(r * 0.27, top, [0, y + up, -L * 0.665]);
  k.capsule(r * 0.97, L * 0.6, belly, [0, y - r * 0.13, L * 0.19], { rot: [PI / 2, 0, 0] });
}
/** 操縦席の窓と、にっこりした口、ほっぺ */
function nose(k: Kit, r: number, y: number, z: number) {
  k.ball(r * 0.82, C.glassDark, [0, y + r * 0.34, z - r * 0.42], { scale: [0.98, 0.62, 0.96], rough: 0.1, glow: 'night' });
  k.box(r * 0.07, r * 0.46, r * 0.5, C.white, [0, y + r * 0.6, z - r * 0.02], 0.02, { rot: [-0.75, 0, 0] });
  k.torus(r * 0.3, r * 0.065, C.dark, [0, y - r * 0.2, z + r * 0.23], { arc: PI, rot: [0.5, 0, PI] });
  for (const s of [1, -1]) k.ball(r * 0.15, '#ffa9a0', [s * r * 0.52, y - r * 0.22, z + r * 0.08], { scale: [1, 0.7, 0.5], lo: true });
}
const windows = (k: Kit, r: number, y: number, z0: number, n: number, step: number) => { for (let i = 0; i < n; i++) for (const s of [1, -1]) k.box(0.04, r * 0.34, r * 0.28, C.glassDark, [s * r * 0.985, y + r * 0.2, z0 - i * step], 0.03, { glow: 'night', rough: 0.15 }); };
const engine = (k: Kit, x: number, y: number, z: number, r: number, color: string) => k.cyl(r, r * 0.82, r * 3, color, [x, y, z], { rot: [PI / 2, 0, 0], seg: 18 }).torus(r * 0.9, r * 0.18, C.white, [x, y, z + r * 1.5]).cyl(r * 0.78, r * 0.78, 0.04, C.dark, [x, y, z + r * 1.46], { rot: [PI / 2, 0, 0], seg: 16 }).ball(r * 0.26, C.metal, [x, y, z + r * 1.5], { lo: true });
const propeller = (r: number, n: number, tip: string) => { const k = new Kit().ball(r * 0.2, C.yellow, [0, 0, 0.03], { scale: [1, 1, 1.3] }); for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; k.box(r * 0.22, r * 0.86, 0.05, C.white, [-Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5, 0], 0.02, { rot: [0, 0.3, a] }).box(r * 0.23, r * 0.18, 0.055, tip, [-Math.sin(a) * r * 0.88, Math.cos(a) * r * 0.88, 0], 0.02, { rot: [0, 0.3, a] }); } return k.build(); };
const legs = (list: readonly (readonly [number, number, number, number])[], y: number) => { const k = new Kit(); for (const [x, , z, r] of list) k.cyl(0.05, 0.05, y - r, C.metal, [x * 0.86, -(y - r) / 2, z], { seg: 8 }).cyl(r * 0.3, r * 0.3, 0.2, C.metal, [x * 0.93, -(y - r), z], { rot: [0, 0, PI / 2], seg: 8 }); return k.build(); };

function build(kind: AircraftKind, color: string): AircraftModel {
  const k = new Kit(), W = C.white;
  switch (kind) {
    case 'jumbo': {
      // 2階建ての、ふとっちょ旅客機。エンジンが4つ
      const r = 0.66, y = 1.16;
      tube(k, r, 5.3, y, W, color, 0.24); k.capsule(0.4, 1, W, [0, y + 0.46, 1.05], { rot: [PI / 2, 0, 0] }); nose(k, r, y + 0.06, 2.42);
      windows(k, r, y - 0.02, 1.35, 8, 0.36); for (let i = 0; i < 4; i++) for (const s of [1, -1]) k.box(0.04, 0.16, 0.16, C.glassDark, [s * 0.4, y + 0.56, 1.3 - i * 0.3], 0.03, { glow: 'night' });
      k.box(r * 2.02, 0.1, 3.2, color, [0, y - 0.2, 0.5], 0.04);
      wing(k, y - 0.42, 2.15, [0.95, -0.75], [-0.42, -0.92], 0.13, '#c3d3e6'); for (const [x, z] of [[0.98, 0.42], [1.58, 0.02]] as const) for (const s of [1, -1]) engine(k, s * x, y - 0.62, z, 0.21, color);
      for (const s of [1, -1]) k.box(0.07, 0.4, 0.4, color, [s * 2.11, y - 0.18, -0.68], 0.03);
      wing(k, y + 0.24, 1, [-1.85, -2.4], [-2.3, -2.6], 0.1, '#c3d3e6'); fin(k, [[-1.5, y + 0.3], [-2.16, y + 1.5], [-2.6, y + 1.5], [-2.5, y + 0.3]], 0.12, color); k.ball(0.22, C.yellow, [0, y + 1.02, -2.25], { scale: [0.5, 1, 1] });
      const w = [[0, 0.2, 1.75, 0.2], [0.5, 0.23, -0.25, 0.23], [-0.5, 0.23, -0.25, 0.23]] as const;
      return { body: k.build(), gear: legs(w, y - 0.4), wheels: w, props: [], axis: y };
    }
    case 'freighter': {
      // 荷物をはこぶ、ずんぐりした飛行機。翼が背中にあり、プロペラが2つ
      const r = 0.68, y = 1.02;
      tube(k, r, 4.9, y, color, '#e9f6ef', 0.42); nose(k, r, y + 0.02, 2.2);
      k.box(1.42, 0.18, 1.5, W, [0, y + 0.6, 0.25], 0.08); wing(k, y + 0.68, 2.1, [0.72, -0.5], [0.42, -0.4], 0.14, W); wing(k, y + 1.52, 1.05, [-1.9, -2.5], [-2.1, -2.5], 0.1, W);
      fin(k, [[-1.45, y + 0.4], [-1.95, y + 1.55], [-2.42, y + 1.55], [-2.4, y + 0.4]], 0.14, color);
      for (const s of [1, -1]) { k.capsule(0.24, 0.6, color, [s * 1.12, y + 0.56, 0.42], { rot: [PI / 2, 0, 0] }).box(0.05, 0.7, 0.8, W, [s * 0.67, y - 0.02, 0.5], 0.04).box(0.06, 0.3, 0.36, '#d99c61', [s * 0.68, y - 0.06, 0.5], 0.03).box(0.065, 0.3, 0.05, '#a9714a', [s * 0.685, y - 0.06, 0.5], 0.01); }
      for (let i = 0; i < 5; i++) k.box(0.2, 0.06, 0.06, i % 2 ? C.dark : C.yellow, [-0.4 + i * 0.2, y - 0.2, -1.62 - 0.02], 0.02);
      const w = [[0, 0.2, 1.5, 0.2], [0.56, 0.24, -0.2, 0.24], [-0.56, 0.24, -0.2, 0.24]] as const, p = propeller(0.62, 4, C.orange);
      return { body: k.build(), gear: legs(w, y - 0.36), wheels: w, props: [{ geo: p, at: [1.12, y + 0.56, 1.02] }, { geo: p, at: [-1.12, y + 0.56, 1.02] }], axis: y };
    }
    case 'prop': {
      // 高い翼の、小さなプロペラ機
      const r = 0.48, y = 0.82;
      k.capsule(r, 0.9, color, [0, y, 0.5], { rot: [PI / 2, 0, 0] }).cyl(0.13, r * 0.97, 1.7, color, [0, y + 0.1, -0.78], { rot: [-PI / 2 - 0.1, 0, 0], seg: 20 }).capsule(r * 0.96, 0.8, W, [0, y - 0.09, 0.5], { rot: [PI / 2, 0, 0] });
      k.box(0.82, 0.48, 1, C.glassDark, [0, y + 0.5, 0.22], 0.16, { rough: 0.1, glow: 'night' }).box(0.86, 0.12, 0.9, W, [0, y + 0.74, 0.1], 0.05); for (const s of [1, -1]) k.box(0.06, 0.46, 0.1, W, [s * 0.4, y + 0.5, 0.2], 0.03);
      wing(k, y + 0.76, 1.9, [0.55, -0.42], [0.42, -0.3], 0.12, W); for (const s of [1, -1]) k.box(0.5, 0.135, 0.84, color, [s * 1.62, y + 0.825, 0.06], 0.05).cyl(0.035, 0.035, 1.22, W, [s * 0.78, y + 0.34, 0.1], { rot: [0, 0, -s * 0.98], seg: 6 });
      wing(k, y + 0.2, 0.78, [-1.2, -1.66], [-1.34, -1.64], 0.08, W); fin(k, [[-1.02, y + 0.1], [-1.38, y + 0.86], [-1.68, y + 0.86], [-1.62, y + 0.1]], 0.1, W); k.ball(0.14, C.red, [0, y + 0.58, -1.45], { scale: [0.7, 1, 1] });
      k.torus(0.15, 0.033, C.dark, [0, y - 0.12, 1.4], { arc: PI, rot: [0.3, 0, PI] }); for (const s of [1, -1]) k.ball(0.08, C.light, [s * 0.24, y + 0.12, 1.36], { glow: 'always', lo: true }).ball(0.07, '#ffa9a0', [s * 0.29, y - 0.1, 1.34], { lo: true, scale: [1, 0.7, 0.5] });
      const w = [[0, 0.19, 0.95, 0.19], [0.52, 0.22, 0, 0.22], [-0.52, 0.22, 0, 0.22]] as const;
      return { body: k.build(), gear: legs(w, y - 0.3), wheels: w, props: [{ geo: propeller(0.62, 3, C.red), at: [0, y, 1.5] }], axis: y };
    }
    case 'stunt': {
      // 航空ショーの複葉機。ゴーグルをかけた操縦士が乗っている
      const y = 0.62, r = 0.32;
      k.capsule(r, 0.5, color, [0, y, 0.4], { rot: [PI / 2, 0, 0] }).cyl(0.08, r * 0.96, 1.3, color, [0, y + 0.04, -0.5], { rot: [-PI / 2 - 0.05, 0, 0], seg: 16 }).cyl(r + 0.03, r + 0.03, 0.2, W, [0, y, 0.72], { rot: [PI / 2, 0, 0], seg: 18 });
      wing(k, y - 0.22, 1.1, [0.5, -0.05], [0.42, -0.02], 0.08, W); wing(k, y + 0.5, 1.2, [0.62, 0.06], [0.54, 0.08], 0.08, color);
      for (const x of [0.36, 0.86]) for (const s of [1, -1]) for (const z of [0.12, 0.46]) k.cyl(0.02, 0.02, 0.7, W, [s * x, y + 0.16, z], { seg: 5 });
      for (const s of [1, -1]) k.ball(0.16, W, [s * 0.9, y + 0.6, 0.32], { scale: [1.2, 0.12, 1.2] });
      k.ball(0.19, C.skin, [0, y + 0.42, -0.14]).ball(0.2, C.brown, [0, y + 0.47, -0.17], { scale: [1.02, 0.9, 1] }).box(0.28, 0.09, 0.08, C.glass, [0, y + 0.45, 0.03], 0.03);
      wing(k, y + 0.08, 0.52, [-0.78, -1.12], [-0.88, -1.1], 0.06, W); fin(k, [[-0.72, y + 0.06], [-0.94, y + 0.52], [-1.16, y + 0.52], [-1.12, y + 0.06]], 0.07, W);
      const w = [[0.3, 0.15, 0.4, 0.15], [-0.3, 0.15, 0.4, 0.15]] as const;
      return { body: k.build(), gear: legs(w, y - 0.22), wheels: w, props: [{ geo: propeller(0.44, 2, C.red), at: [0, y, 0.98] }], axis: y };
    }
    default: {
      // すらっとした、小さな旅客機
      const r = 0.52, y = 1;
      tube(k, r, 4.5, y, W, color, 0.22); nose(k, r, y, 2.1); windows(k, r, y, 1.2, 7, 0.32); k.box(r * 2.03, 0.08, 2.7, color, [0, y - 0.13, 0.45], 0.03);
      wing(k, y - 0.34, 2.05, [0.72, -0.5], [-0.5, -0.95], 0.11, '#c3d3e6'); for (const s of [1, -1]) { engine(k, s * 0.98, y - 0.5, 0.22, 0.23, color); k.box(0.06, 0.42, 0.38, color, [s * 2.01, y - 0.1, -0.74], 0.03); }
      wing(k, y + 0.2, 0.9, [-1.5, -1.98], [-1.86, -2.14], 0.08, '#c3d3e6'); fin(k, [[-1.2, y + 0.24], [-1.82, y + 1.26], [-2.2, y + 1.26], [-2.1, y + 0.24]], 0.1, color); k.ball(0.17, W, [0, y + 0.86, -1.9], { scale: [0.55, 1, 1] });
      const w = [[0, 0.18, 1.5, 0.18], [0.46, 0.21, -0.2, 0.21], [-0.46, 0.21, -0.2, 0.21]] as const;
      return { body: k.build(), gear: legs(w, y - 0.32), wheels: w, props: [], axis: y };
    }
  }
}
export const aircraftModel = (kind: AircraftKind, color: string) => once(`air:${kind}:${color}`, () => build(kind, color));

// ───────── 駐機中の世話をする車 ─────────

const cab = (k: Kit, z: number, c: string) => k.box(0.9, 0.5, 0.7, c, [0, 0.52, z], 0.14).box(0.78, 0.36, 0.52, C.glassDark, [0, 0.9, z - 0.04], 0.1, { glow: 'night', rough: 0.15 }).box(0.8, 0.08, 0.56, C.white, [0, 1.11, z - 0.04], 0.03);
const tyres = (k: Kit, zs: readonly number[], w = 0.42) => { for (const z of zs) for (const s of [1, -1]) k.cyl(0.2, 0.2, 0.16, C.tire, [s * w, 0.2, z], { rot: [0, 0, PI / 2], seg: 14 }).cyl(0.09, 0.09, 0.18, C.hub, [s * w, 0.2, z], { rot: [0, 0, PI / 2], seg: 8 }); };
const bag = (k: Kit, x: number, y: number, z: number, c: string, s = 1, rot: readonly [number, number, number] = [0, 0, 0]) => { const b = new Kit().box(0.44, 0.34, 0.2, c, [0, 0.17, 0], 0.07).torus(0.08, 0.025, C.dark, [0, 0.35, 0], { arc: PI }).cube(0.04, 0.35, 0.21, C.white, [0.11, 0.17, 0]).cube(0.04, 0.35, 0.21, C.white, [-0.11, 0.17, 0]); k.kit(b, { at: [x, y, z], rot, scale: s }); };
export const BAGS = ['#ff7d7d', '#4dabf7', '#ffc93c', '#69c98c', '#b197fc', '#ff9d5c'] as const;
/** 階段の車。正面 +z の上が、飛行機の入口 */
export const stairsCar = () => once('stairsCar', () => {
  const k = new Kit(); cab(k, -0.75, '#ffb52e'); k.box(0.86, 0.2, 2, C.white, [0, 0.36, 0], 0.06); tyres(k, [-0.7, 0.6]);
  for (let i = 0; i < 6; i++) k.box(0.66, 0.1, 0.24, i % 2 ? '#4dabf7' : '#6fbdf9', [0, 0.46 + i * 0.12, -0.26 + i * 0.2], 0.03);
  k.box(0.7, 0.08, 0.34, C.white, [0, 1.1, 0.96], 0.03); for (const s of [1, -1]) k.box(0.05, 0.06, 1.5, C.white, [s * 0.36, 1.14, 0.32], 0.02, { rot: [-0.52, 0, 0] });
  return k.build();
});
/** 荷物をはこぶ小さな車と、2両の荷車 */
export const baggageCar = () => once('baggageCar', () => {
  const k = new Kit(); cab(k, 1.5, '#69c98c'); tyres(k, [1.25, 1.75]);
  for (const z of [0.4, -0.7]) { k.box(0.82, 0.1, 0.86, C.metal, [0, 0.36, z], 0.04).box(0.86, 0.07, 0.9, C.white, [0, 1.12, z], 0.04).cube(0.06, 0.06, 0.3, C.dark, [0, 0.32, z + 0.55]); tyres(k, [z], 0.36); for (const s of [1, -1]) for (const d of [0.38, -0.38]) k.cyl(0.025, 0.025, 0.74, C.white, [s * 0.36, 0.76, z + d], { seg: 5 }); for (let i = 0; i < 4; i++) bag(k, -0.17 + (i % 2) * 0.35, 0.41 + Math.floor(i / 2) * 0.32, z, BAGS[(i + (z > 0 ? 2 : 0)) % 6]!, 0.86, [0, PI / 2, 0]); }
  return k.build();
});
/** 燃料の車 */
export const fuelCar = () => once('fuelCar', () => {
  const k = new Kit(); cab(k, 1, '#f2685a'); tyres(k, [1, -0.3, -0.75]); k.box(0.8, 0.14, 2.4, C.dark, [0, 0.36, 0], 0.04).capsule(0.42, 1, C.white, [0, 0.84, -0.36], { rot: [PI / 2, 0, 0] }).torus(0.43, 0.05, C.yellow, [0, 0.84, -0.05]).torus(0.43, 0.05, C.yellow, [0, 0.84, -0.7]);
  return k.build();
});
/** 飛行機を押す、ひらたい車。正面 +z を機首の車輪につける */
export const pushCar = () => once('pushCar', () => {
  const k = new Kit(); k.box(1.1, 0.42, 1.7, '#ffcf3a', [0, 0.42, 0], 0.14).box(0.62, 0.36, 0.5, C.glassDark, [-0.16, 0.8, -0.4], 0.1, { glow: 'night' }).box(0.66, 0.08, 0.54, C.orange, [-0.16, 1, -0.4], 0.03); tyres(k, [0.5, -0.5], 0.5);
  for (let i = 0; i < 5; i++) k.box(0.18, 0.12, 0.03, i % 2 ? C.dark : C.white, [-0.4 + i * 0.2, 0.42, 0.86], 0.01);
  return k.cyl(0.05, 0.05, 1, C.red, [0, 0.3, 1.3], { rot: [PI / 2, 0, 0], seg: 8 }).ball(0.1, C.orange, [0.3, 0.72, -0.5], { glow: 'always', lo: true }).build();
});
/** 輪止めと三角コーン。こわれた飛行機には、工具箱とばんそうこうも置く */
export const chocks = () => once('chocks', () => { const k = new Kit(); for (const [x, z] of [[2.2, 0.4], [-2.2, 0.4], [0.5, -2.5], [-0.5, -2.5]] as const) k.box(0.3, 0.05, 0.3, C.orange, [x, 0.03, z], 0.02).cyl(0.03, 0.12, 0.38, C.orange, [x, 0.22, z], { seg: 12 }).cyl(0.065, 0.09, 0.1, C.white, [x, 0.24, z], { seg: 12 }); return k.build(); });
export const oops = () => once('oops', () => {
  const k = new Kit(); k.box(0.62, 0.3, 0.36, C.red, [1.1, 0.2, 1.8], 0.06).torus(0.13, 0.03, C.dark, [1.1, 0.36, 1.8], { arc: PI }).box(0.1, 0.04, 0.5, C.metal, [1.5, 0.05, 1.5], 0.02, { rot: [0, 0.7, 0] }).cyl(0.12, 0.12, 0.3, C.blue, [-1.2, 0.16, 1.8], { seg: 12 });
  for (const r of [0.6, -0.6]) k.box(0.86, 0.22, 0.06, '#f6c89b', [0, 1.72, 0.4], 0.03, { rot: [-PI / 2, 0, r] });
  return k.build();
});

// ───────── 滑走路の落とし物 ─────────

export const luggageModel = () => once('luggage', () => {
  const k = new Kit(); ([[-0.8, 0.3, 0.4, 0.2, 0], [0.1, 0.5, 1.4, 0, 0], [0.8, 0.1, 2.4, 0, 1.5], [-0.3, -0.5, 0.2, 1.5, 0], [0.6, -0.7, -0.6, 0, 0], [-1.1, -0.6, 0.9, 0, 1.5]] as const).forEach(([x, z, ry, rx, rz], i) => bag(k, x, rx || rz ? 0.12 : 0.02, z, BAGS[i]!, 1.35, [rx, ry, rz]));
  return k.ball(0.2, C.yellow, [0.2, 0.22, -0.1], { lo: true }).ball(0.13, C.white, [1.3, 0.14, 0.6], { lo: true }).build();
});
/** 荷車がひっくり返って、人が荷物にうもれている */
export const cartModel = () => once('cart', () => {
  const k = new Kit(), c = new Kit().box(1.3, 0.12, 0.9, C.metal, [0, 0.36, 0], 0.04).cyl(0.04, 0.04, 0.9, C.dark, [-0.62, 0.74, 0.3], { seg: 6 }).cyl(0.04, 0.04, 0.9, C.dark, [-0.62, 0.74, -0.3], { seg: 6 }).box(0.07, 0.07, 0.7, C.red, [-0.62, 1.18, 0], 0.03); tyres(c, [0.3, -0.3], 0.5); k.kit(c, { at: [-1.1, 0.5, -0.6], rot: [0.2, 0.7, 1.4] });
  ([[0.7, 0.4, 0.5], [0.8, -0.5, 2], [0.1, -0.75, 1.1], [-0.7, 0.55, 0.2], [0.15, 0.75, 2.6]] as const).forEach(([x, z, r], i) => bag(k, x, 0.02, z, BAGS[i]!, 1.4, [0, r, i % 2 ? 0.2 : 0]));
  return k.build();
});
export const runwayDebris = () => once('runwayDebris', () => {
  const k = new Kit().box(0.7, 0.12, 0.5, C.metal, [-0.5, 0.08, 0.2], 0.04, { rot: [0, 0.6, 0.1] }).torus(0.34, 0.14, C.tire, [0.5, 0.14, 0.1], { rot: [PI / 2, 0, 0] }).box(0.9, 0.1, 0.2, C.orange, [0.1, 0.08, -0.6], 0.04, { rot: [0, -0.4, 0] }).box(0.5, 0.36, 0.4, C.wood, [-0.2, 0.2, 0.8], 0.04, { rot: [0.1, 1, 0] });
  for (const [x, z, c] of [[1, -0.5, C.blue], [-1, -0.4, C.yellow], [0.9, 0.8, C.metal]] as const) k.cyl(0.12, 0.12, 0.1, c, [x, 0.06, z], { seg: 6 });
  return k.build();
});

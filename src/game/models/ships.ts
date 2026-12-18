import * as THREE from 'three';
import { C } from '../config/palette';
import type { ShipKind } from '../config/vehicles';
import { heart, star } from './facilities';
import { Kit, once } from './kit';

const PI = Math.PI;
/** 船首は +z、水面は y=0。動く部品は pivot に付く（車と同じ形） */
export interface ShipModel { body: THREE.BufferGeometry; parts: Record<string, { geo: THREE.BufferGeometry; pivot: readonly [number, number, number]; on?: string }> }

/** 上から見た船の形。先はまるくとがり、うしろは角まる */
function plan(w: number, len: number, blunt = 0.36): THREE.Shape {
  const s = new THREE.Shape(), x = w / 2, f = len / 2, b = len / 2, k = len * blunt, r = w * 0.22;
  // slab は z を反転するので、船首（+z）は -y の側に描く
  s.moveTo(-x + r, b); s.lineTo(x - r, b); s.quadraticCurveTo(x, b, x, b - r);
  s.lineTo(x, -f + k); s.bezierCurveTo(x, -f + k * 0.4, x * 0.42, -f, 0, -f);
  s.bezierCurveTo(-x * 0.42, -f, -x, -f + k * 0.4, -x, -f + k); s.lineTo(-x, b - r); s.quadraticCurveTo(-x, b, -x + r, b);
  return s;
}
interface Hull { w: number; len: number; h: number; color: string; belt?: string; deck?: string; blunt?: number; rim?: string }
function hull(k: Kit, { w, len, h, color, belt = '#d9524a', deck = '#e8c48f', blunt, rim = C.white }: Hull) {
  k.slab(plan(w * 0.86, len * 0.93, blunt), 0.42, belt, -0.4, { bevel: 0.06 }).slab(plan(w * 0.94, len * 0.97, blunt), h, color, 0, { bevel: 0.08 });
  k.slab(plan(w * 0.94, len * 0.97, blunt), 0.12, rim, h - 0.06, { bevel: 0.05 }).slab(plan(w * 0.82, len * 0.89, blunt), 0.06, deck, h + 0.03, { rough: 0.75 });
  // 船首の、にっこり顔
  for (const s of [1, -1]) k.ball(0.085, C.white, [s * w * 0.2, h * 0.62, len * 0.43], { lo: true }).ball(0.05, C.dark, [s * w * 0.2, h * 0.62, len * 0.43 + 0.075], { lo: true });
}
/** 窓をめぐらせた船室 */
function cabin(k: Kit, w: number, h: number, d: number, y: number, z: number, roof: string, wall: string = C.white, n = Math.max(2, Math.round(w / 0.5))) {
  k.box(w, h, d, wall, [0, y + h / 2, z], 0.12).box(w + 0.16, 0.12, d + 0.18, roof, [0, y + h + 0.03, z], 0.06);
  k.box(w * 0.84, h * 0.42, 0.05, C.glassDark, [0, y + h * 0.6, z + d / 2 + 0.005], 0.03, { glow: 'night', rough: 0.12 });
  for (const s of [1, -1]) k.box(0.05, h * 0.42, d * 0.78, C.glassDark, [s * (w / 2 + 0.005), y + h * 0.6, z], 0.03, { glow: 'night', rough: 0.12 });
  for (let i = 1; i < n; i++) k.cube(0.07, h * 0.46, 0.04, wall, [-w * 0.42 + (w * 0.84 * i) / n, y + h * 0.6, z + d / 2 + 0.025]);
}
/** 手すり */
function rail(k: Kit, w: number, y: number, z0: number, z1: number, c: string = C.white) {
  for (const s of [1, -1]) { k.cube(0.045, 0.045, z1 - z0, c, [s * w / 2, y + 0.26, (z0 + z1) / 2]); for (let z = z0; z <= z1 + 0.01; z += 0.5) k.cube(0.045, 0.28, 0.045, c, [s * w / 2, y + 0.13, z]); }
}
const funnel = (k: Kit, y: number, z: number, c: string, r = 0.18, h = 0.6) => k.cyl(r, r * 1.1, h, c, [0, y + h / 2, z]).cyl(r * 1.02, r * 1.06, h * 0.26, C.white, [0, y + h * 0.66, z]).cyl(r * 0.8, r * 0.8, 0.03, C.dark, [0, y + h + 0.01, z]);
const mast = (k: Kit, y: number, z: number, h: number) => k.cyl(0.035, 0.05, h, C.white, [0, y + h / 2, z], { seg: 7 }).box(0.5, 0.05, 0.05, C.white, [0, y + h * 0.7, z], 0.02).ball(0.07, C.red, [0, y + h, z], { glow: 'always', lo: true });
/** 浮き輪 */
export const lifeRing = (k: Kit, at: readonly [number, number, number], r = 0.2, rot: readonly [number, number, number] = [0, 0, 0]) => {
  const o = new Kit().torus(r, r * 0.34, C.white, [0, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + PI / 4; o.box(r * 0.5, r * 0.76, r * 0.76, '#ff6a4d', [Math.cos(a) * r, Math.sin(a) * r, 0], r * 0.2, { rot: [0, 0, a + PI / 2] }); }
  return k.kit(o, { at, rot });
};
const beacon = (c: string) => new Kit().cyl(0.11, 0.13, 0.06, C.dark, [0, 0, 0]).capsule(0.1, 0.05, c, [0, 0.1, 0], { glow: 'always', rough: 0.15 }).build();
const cannon = (c: string) => new Kit().cyl(0.17, 0.2, 0.16, C.dark, [0, 0.06, 0]).box(0.26, 0.24, 0.34, c, [0, 0.26, 0], 0.08).cyl(0.07, 0.1, 0.66, C.yellow, [0, 0.38, 0.36], { rot: [PI / 2 - 0.45, 0, 0] }).cyl(0.11, 0.09, 0.1, C.dark, [0, 0.53, 0.68], { rot: [PI / 2 - 0.45, 0, 0] }).build();
/** 積んであるコンテナ。側面に波のすじ */
export function containerBox(k: Kit, w: number, h: number, d: number, c: string, at: readonly [number, number, number]) {
  k.box(w, h, d, c, at, 0.05);
  const n = Math.round(w / 0.34);
  for (let i = 0; i < n; i++) for (const s of [1, -1]) k.cube(0.12, h * 0.76, 0.03, '#ffffff', [at[0] - w / 2 + (w / n) * (i + 0.5), at[1], at[2] + s * (d / 2 + 0.006)], { rough: 0.5 });
}
export const BOX_COLORS = ['#f2685a', '#4dabf7', '#ffc93c', '#5ec98c', '#b197fc', '#ff9a4d'] as const;

function build(kind: ShipKind, color: string): ShipModel {
  const k = new Kit(), parts: ShipModel['parts'] = {}, B = '#3f7fe0';
  switch (kind) {
    case 'cargo': {
      hull(k, { w: 2.5, len: 7.6, h: 0.82, color, deck: '#b9c4d2', blunt: 0.26 });
      let n = 0;
      for (let z = 0; z < 4; z++) for (const x of [0.52, -0.52]) for (let y = 0; y < (z === 0 ? 1 : 2); y++) {
        const b = new Kit(); containerBox(b, 1.02, 0.52, 0.94, BOX_COLORS[(n++ * 5 + z) % 6]!, [0, 0, 0]);
        k.kit(b, { at: [x, 1.14 + y * 0.53, 2.2 - z * 1.08], rot: [0, 0, 0] });
      }
      cabin(k, 1.9, 1.5, 1.1, 0.86, -2.75, color); cabin(k, 1.4, 0.6, 0.8, 2.42, -2.75, color); funnel(k, 2.4, -3.35, color, 0.24, 0.7); mast(k, 3.05, -2.6, 0.7);
      rail(k, 2.1, 0.88, 2.7, 3.2); lifeRing(k, [0.98, 1.3, -2.75], 0.17, [0, PI / 2, 0]);
      break;
    }
    case 'ferry': {
      hull(k, { w: 2, len: 5, h: 0.66, color: C.white, rim: color, deck: '#dfe9f2' });
      cabin(k, 1.66, 0.72, 3.1, 0.7, -0.35, color); cabin(k, 1.36, 0.56, 1.9, 1.52, -0.1, color); funnel(k, 2.12, -0.75, color, 0.2, 0.46); mast(k, 2.1, 0.45, 0.6);
      [[0.3, C.pink], [-0.34, C.yellow], [0.1, C.blue]].forEach(([x, c], i) => k.box(0.24, 0.3, 0.2, c as string, [x as number, 1.68, -1.35 - i * 0.16], 0.08).ball(0.13, C.skin, [x as number, 1.92, -1.35 - i * 0.16], { lo: true }));
      rail(k, 1.56, 1.5, -1.85, -1.1); lifeRing(k, [0.86, 1.02, 0.9], 0.15, [0, PI / 2, 0]);
      break;
    }
    case 'fishing': {
      hull(k, { w: 1.3, len: 3.2, h: 0.46, color }); cabin(k, 0.78, 0.66, 0.8, 0.48, -0.25, C.red); mast(k, 1.14, -0.35, 0.9);
      k.box(0.64, 0.22, 0.46, C.blue, [0, 0.62, -1.02], 0.05); for (const [x, z] of [[0.14, -0.95], [-0.14, -1.06], [0, -0.9]] as const) k.ball(0.12, '#cfe3ef', [x, 0.76, z], { lo: true, scale: [0.7, 0.6, 1.4] });
      for (const z of [0.55, 0.85]) k.ball(0.11, C.light, [0, 1.5, z - 0.6], { glow: 'always', lo: true });
      k.cyl(0.03, 0.04, 1.2, C.wood, [0.2, 1, 0.85], { rot: [0.7, 0, 0], seg: 6 }).ball(0.13, C.orange, [0.4, 0.6, 0.5], { lo: true }).ball(0.13, C.yellow, [-0.4, 0.6, 0.65], { lo: true });
      break;
    }
    case 'yacht': {
      hull(k, { w: 1.1, len: 2.8, h: 0.38, color: C.white, rim: color, belt: color }); k.box(0.56, 0.3, 0.8, C.white, [0, 0.54, 0], 0.12).box(0.58, 0.12, 0.5, C.glassDark, [0, 0.58, 0], 0.04, { rough: 0.1 });
      k.cyl(0.04, 0.05, 2.7, C.wood, [0, 1.75, 0.1], { seg: 8 }).ball(0.07, C.yellow, [0, 3.12, 0.1], { lo: true });
      const sail = (z0: number, z1: number, h: number, c: string, y: number) => { const s = new THREE.Shape(); s.moveTo(z0, 0); s.lineTo(z1, 0); s.lineTo(z0, h); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1 }); g.rotateY(-PI / 2); k.add(g, c, { at: [0.02, y, 0] }); };
      sail(0.02, -1.15, 2.1, color, 0.85); sail(0.2, 1.15, 1.7, C.white, 0.8); k.cyl(0.03, 0.03, 1.2, C.wood, [0, 0.82, -0.5], { rot: [PI / 2, 0, 0], seg: 6 });
      k.box(0.22, 0.26, 0.18, C.blue, [0, 0.6, -0.95], 0.07).ball(0.13, C.skin, [0, 0.84, -0.95], { lo: true });
      break;
    }
    case 'tug': {
      hull(k, { w: 1.5, len: 2.9, h: 0.6, color, deck: '#c9b08a', blunt: 0.44 }); cabin(k, 0.98, 0.72, 0.92, 0.64, 0.1, C.yellow); funnel(k, 0.64, -0.62, C.red, 0.2, 0.9); mast(k, 1.42, 0.1, 0.5);
      for (const s of [1, -1]) for (const z of [0.5, -0.2, -0.85]) k.torus(0.15, 0.065, C.tire, [s * 0.74, 0.36, z], { rot: [0, PI / 2, 0], rough: 0.8 });
      break;
    }
    case 'fireboat': case 'fireship': {
      const big = kind === 'fireship', L = big ? 5 : 3.8, W = big ? 1.9 : 1.5, h = big ? 0.66 : 0.52;
      hull(k, { w: W, len: L, h, color: C.red, belt: '#3b4a66', deck: '#f3dcc4' }); cabin(k, W * 0.66, big ? 0.8 : 0.66, big ? 1.5 : 1.1, h + 0.04, big ? -0.5 : -0.3, C.red);
      if (big) { cabin(k, 0.9, 0.5, 0.8, 1.62, -0.45, C.red); mast(k, 2.24, -0.6, 0.7); k.box(0.5, 0.1, 1.2, C.metal, [0, 0.8, -1.75], 0.04); } else mast(k, 1.3, -0.5, 0.5);
      // しずくの印
      for (const s of [1, -1]) k.ball(0.15, C.blue, [s * (W / 2 - 0.03), h * 0.5, 0.1], { scale: [0.4, 1, 1] }).cyl(0, 0.13, 0.24, C.blue, [s * (W / 2 - 0.03), h * 0.5 + 0.17, 0.1], { scale: [0.4, 1, 1], seg: 10 });
      lifeRing(k, [W * 0.33 + 0.05, h + 0.34, big ? -0.9 : -0.6], 0.14, [0, PI / 2, 0]); rail(k, W * 0.8, h + 0.06, big ? 0.6 : 0.5, big ? 1.1 : 0.9);
      parts.gun = { geo: cannon(C.white), pivot: [0, h + 0.06, big ? 1.1 : 0.85] };
      if (big) parts.gun2 = { geo: cannon(C.white), pivot: [0, 0.86, -1.8] };
      parts.beaconL = { geo: beacon(C.red), pivot: [0.24, big ? 2.28 : 1.36, big ? -0.2 : 0] }; parts.beaconR = { geo: beacon(C.red), pivot: [-0.24, big ? 2.28 : 1.36, big ? -0.2 : 0] };
      break;
    }
    case 'rescueboat': case 'rescueship': {
      const big = kind === 'rescueship', L = big ? 4.8 : 3.4, W = big ? 1.8 : 1.5, h = big ? 0.64 : 0.5, o = '#ff8f3d';
      hull(k, { w: W, len: L, h, color: big ? C.white : o, rim: big ? o : C.white, belt: '#3b4a66', deck: '#dbe7ef' }); cabin(k, W * 0.62, 0.68, big ? 1.5 : 1, h + 0.04, big ? -0.1 : 0.05, o);
      if (big) { cabin(k, 0.86, 0.46, 0.74, 1.48, 0.15, o); mast(k, 2.02, 0, 0.6); k.cyl(0.6, 0.6, 0.06, '#5d6b85', [0, 0.72, -1.5], { seg: 24 }); const hs = new Kit(); heart(hs, 0, 0, 0, 0.75, C.white); k.kit(hs, { at: [0, 0.74, -1.5], rot: [-PI / 2, 0, 0] }); } else mast(k, 1.26, -0.2, 0.46);
      for (const s of [1, -1]) { const hs = new Kit(); heart(hs, 0, 0, 0, 0.42, big ? C.red : C.white); k.kit(hs, { at: [s * (W / 2 - 0.02), h * 0.5, 0], rot: [0, s * PI / 2, 0] }); lifeRing(k, [s * (W * 0.31 + 0.05), h + 0.34, big ? -0.5 : -0.2], 0.15, [0, PI / 2, 0]); }
      lifeRing(k, [0, h + 0.12, L * 0.28], 0.24, [PI / 2, 0, 0]);
      k.box(0.24, 0.3, 0.2, o, [0.2, h + 0.2, big ? -2 : -1.1], 0.08).ball(0.14, C.skin, [0.2, h + 0.46, big ? -2 : -1.1], { lo: true }).ball(0.15, C.white, [0.2, h + 0.51, big ? -2 : -1.12], { lo: true, scale: [1, 0.8, 1] });
      parts.beaconL = { geo: beacon(C.red), pivot: [0.2, big ? 2.1 : 1.34, big ? 0.35 : 0.2] }; parts.beaconR = { geo: beacon(C.red), pivot: [-0.2, big ? 2.1 : 1.34, big ? 0.35 : 0.2] };
      break;
    }
    case 'craneship': {
      hull(k, { w: 2.4, len: 5.6, h: 0.6, color: C.yellow, belt: C.dark, deck: '#aeb8c8', blunt: 0.18 }); cabin(k, 1.5, 0.9, 1, 0.64, -1.95, C.orange); funnel(k, 1.6, -2.2, C.orange, 0.16, 0.5);
      for (let i = 0; i < 6; i++) for (const s of [1, -1]) k.cube(0.02, 0.24, 0.3, i % 2 ? C.dark : C.yellow, [s * 1.14, 0.34, -1.5 + i * 0.3]);
      parts.turret = { geo: new Kit().cyl(0.66, 0.74, 0.3, C.dark, [0, 0.14, 0]).box(1.04, 0.9, 1.2, C.orange, [0, 0.74, -0.1], 0.18).box(0.64, 0.46, 0.08, C.glassDark, [0, 0.86, 0.51], 0.05, { glow: 'night', rough: 0.12 }).build(), pivot: [0, 0.66, 0.5] };
      const b = new Kit(), n = 3.9; b.box(0.32, 0.32, n, C.orange, [0, 0, n / 2], 0.08); for (let z = 0.4; z < n - 0.1; z += 0.52) b.box(0.335, 0.16, 0.16, C.white, [0, 0, z], 0.03); b.cyl(0.16, 0.16, 0.4, C.dark, [0, 0, n], { rot: [0, 0, PI / 2] });
      parts.boom = { geo: b.build(), pivot: [0, 1.05, 0.15], on: 'turret' };
      parts.hook = { geo: new Kit().cyl(0.022, 0.022, 1.3, C.dark, [0, -0.65, 0], { seg: 6 }).box(0.24, 0.26, 0.24, C.red, [0, -1.36, 0], 0.08).torus(0.13, 0.05, C.metal, [0, -1.6, 0], { arc: 4.4, rot: [0, 0, 2.4] }).build(), pivot: [0, 0, n], on: 'boom' };
      parts.beaconL = { geo: beacon(C.orange), pivot: [0, 1.66, -1.7] };
      break;
    }
    case 'guardboat': case 'guardship': {
      const big = kind === 'guardship', L = big ? 5 : 3.5, W = big ? 1.8 : 1.4, h = big ? 0.64 : 0.5;
      hull(k, { w: W, len: L, h, color: C.white, rim: B, belt: B, deck: '#cfdcf0' }); cabin(k, W * 0.64, 0.68, big ? 1.6 : 1, h + 0.04, big ? -0.2 : -0.1, B);
      if (big) { cabin(k, 0.86, 0.48, 0.8, 1.48, 0, B); mast(k, 2.04, -0.15, 0.8); k.torus(0.3, 0.04, C.metal, [0, 2.5, -0.15], { rot: [-0.5, 0, 0], scale: [1.4, 0.6, 1] }); } else mast(k, 1.26, -0.3, 0.5);
      for (const s of [1, -1]) { const st = new Kit(); star(st, 0, 0, 0, 0.24); k.kit(st, { at: [s * (W / 2 - 0.02), h * 0.5, 0.1], rot: [0, s * PI / 2, 0] }); for (const z of [0.5, 0.72]) k.cube(0.02, 0.34, 0.12, B, [s * (W / 2 - 0.015), h * 0.5, z], { rot: [0.35, 0, 0] }); }
      rail(k, W * 0.8, h + 0.06, big ? 0.9 : 0.6, big ? 1.4 : 1);
      parts.beaconL = { geo: beacon('#4f9dff'), pivot: [0.2, big ? 2.12 : 1.34, big ? 0.2 : 0.1] }; parts.beaconR = { geo: beacon(C.red), pivot: [-0.2, big ? 2.12 : 1.34, big ? 0.2 : 0.1] };
      break;
    }
  }
  return { body: k.build(), parts };
}
export const shipModel = (kind: ShipKind, color: string) => once(`ship:${kind}:${color}`, () => build(kind, color));

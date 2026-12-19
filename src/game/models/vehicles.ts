import * as THREE from 'three';
import { C } from '../config/palette';
import type { VehicleKind } from '../config/vehicles';
import { excavatorModel } from './excavator';
import { Kit, once } from './kit';

/** 車の正面は +z。地面は y=0。 */
export interface VehicleModel {
  body: THREE.BufferGeometry;
  /** タイヤの位置 [x, y, z, 半径]。前輪が先 */
  wheels: readonly (readonly [number, number, number, number])[];
  /** 動く部品。pivot は車体座標での取り付け位置 */
  parts: Record<string, { geo: THREE.BufferGeometry; pivot: readonly [number, number, number] }>;
}
const PI = Math.PI, S1 = Math.sin;
/** 厚みのある星 */
const STAR5 = () => once('star5', () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2 + PI / 2, r = i % 2 ? 0.45 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false });
});

interface BodyOpt { w?: number; len: number; front: number; rear: number; r?: number }
const wheelsAt = ({ w = 1.34, front, rear, r = 0.3 }: BodyOpt) =>
  [[w / 2 - 0.07, r, front, r], [-w / 2 + 0.07, r, front, r], [w / 2 - 0.07, r, rear, r], [-w / 2 + 0.07, r, rear, r]] as const;

/** 前後のランプ、バンパー、ナンバー、にっこりグリル、ホイールアーチ */
function face(k: Kit, o: BodyOpt, y: number, bumper: string = C.white) {
  const w = o.w ?? 1.34, zf = o.len / 2, zr = -o.len / 2;
  k.box(w * 0.96, 0.17, 0.2, bumper, [0, 0.3, zf - 0.02], 0.08).box(w * 0.96, 0.17, 0.2, bumper, [0, 0.3, zr + 0.02], 0.08);
  for (const s of [1, -1]) {
    k.cyl(0.165, 0.165, 0.09, C.white, [s * w * 0.31, y, zf - 0.005], { rot: [PI / 2, 0, 0] });
    k.ball(0.125, C.light, [s * w * 0.31, y, zf + 0.03], { glow: 'always', scale: [1, 1, 0.45], rough: 0.15 });
    k.box(0.2, 0.15, 0.08, C.tail, [s * w * 0.36, y, zr + 0.005], 0.04, { glow: 'always', rough: 0.2 });
    for (const z of [o.front, o.rear]) k.cyl((o.r ?? 0.3) + 0.09, (o.r ?? 0.3) + 0.09, 0.05, C.dark, [s * (w / 2 - 0.012), o.r ?? 0.3, z], { rot: [0, 0, PI / 2], rough: 0.7 });
  }
  k.torus(0.15, 0.028, C.dark, [0, y + 0.03, zf + 0.004], { arc: PI, rot: [0, 0, PI], rough: 0.5 });
  k.box(0.34, 0.12, 0.03, C.white, [0, 0.34, zf + 0.085], 0.02);
  k.box(0.34, 0.12, 0.03, C.white, [0, 0.34, zr - 0.085], 0.02);
}

/** 窓をめぐらせたキャビン。上がすこし細い、飴のような形 */
function cabin(k: Kit, w: number, h: number, len: number, z: number, y: number, roof: string) {
  k.box(w, h, len, C.glassDark, [0, y + h / 2, z], 0.17, { rough: 0.12, glow: 'night' });
  k.box(w * 0.97, 0.15, len * 0.95, roof, [0, y + h + 0.01, z], 0.075);
  // ピラー
  for (const s of [1, -1]) {
    k.box(0.09, h * 0.95, 0.13, roof, [s * (w / 2 - 0.02), y + h / 2, z - len * 0.06], 0.04);
    k.box(0.12, h * 0.95, 0.12, roof, [s * (w / 2 - 0.07), y + h / 2, z + len / 2 - 0.07], 0.05);
    k.box(0.12, h * 0.95, 0.12, roof, [s * (w / 2 - 0.07), y + h / 2, z - len / 2 + 0.07], 0.05);
    // ミラー
    k.ball(0.09, roof, [s * (w / 2 + 0.11), y + 0.1, z + len / 2 - 0.12], { lo: true, scale: [1, 1, 0.7] });
  }
  // 窓のハイライト
  k.box(w * 0.2, h * 0.5, 0.02, '#dff3fb', [w * 0.2, y + h * 0.5, z + len / 2 + 0.002], 0.01, { rot: [0, 0, -0.35], rough: 0.1 });
}

const chassis = (k: Kit, o: BodyOpt) => k.box((o.w ?? 1.34) - 0.16, 0.2, o.len - 0.2, C.dark, [0, 0.27, 0], 0.06, { rough: 0.7 });

function beacon(color: string) { return new Kit().cyl(0.13, 0.15, 0.06, C.dark, [0, 0, 0]).capsule(0.11, 0.06, color, [0, 0.11, 0], { glow: 'always', rough: 0.15 }).build(); }

function build(kind: VehicleKind, color: string): VehicleModel {
  const k = new Kit();
  const parts: VehicleModel['parts'] = {};
  let o: BodyOpt;
  switch (kind) {
    case 'mini': {
      o = { len: 2.1, front: 0.62, rear: -0.62 };
      chassis(k, o);
      k.box(1.34, 0.56, 2.1, color, [0, 0.58, 0], 0.26);
      cabin(k, 1.16, 0.5, 1.26, -0.16, 0.78, C.white);
      face(k, o, 0.62);
      k.cyl(0.02, 0.02, 0.4, C.dark, [0.4, 1.5, -0.7], { rot: [-0.4, 0, 0], seg: 6 }).ball(0.05, C.red, [0.4, 1.69, -0.78], { lo: true });
      break;
    }
    case 'sedan': case 'taxi': {
      o = { len: 2.5, front: 0.76, rear: -0.76 };
      chassis(k, o);
      k.box(1.34, 0.5, 2.5, color, [0, 0.56, 0], 0.22);
      cabin(k, 1.14, 0.46, 1.3, -0.1, 0.76, kind === 'taxi' ? C.white : color);
      face(k, o, 0.6);
      if (kind === 'taxi') {
        k.box(0.5, 0.2, 0.22, C.yellow, [0, 1.4, -0.1], 0.08, { glow: 'always' });
        for (let i = 0; i < 6; i++) for (const s of [1, -1]) k.box(0.02, 0.1, 0.16, i % 2 ? C.dark : C.white, [s * 0.672, 0.58, -0.4 + i * 0.16], 0.004);
      } else k.box(0.22, 0.02, 2.2, C.white, [0.28, 0.805, 0], 0.01).box(0.22, 0.02, 1.1, C.white, [0.28, 1.315, -0.1], 0.01);
      break;
    }
    case 'van': {
      o = { len: 2.5, front: 0.78, rear: -0.74 };
      chassis(k, o);
      k.box(1.36, 0.62, 2.5, color, [0, 0.6, 0], 0.22);
      cabin(k, 1.24, 0.56, 2.1, -0.12, 0.84, C.white);
      face(k, o, 0.62);
      for (const s of [1, -1]) k.box(0.05, 0.05, 1.5, C.metal, [s * 0.42, 1.55, -0.2], 0.02);
      for (const z of [0.3, -0.7]) k.box(0.9, 0.04, 0.06, C.metal, [0, 1.54, z], 0.02);
      k.box(0.6, 0.22, 0.5, C.brown, [-0.05, 1.66, -0.3], 0.07).box(0.36, 0.16, 0.4, C.blue, [0.1, 1.62, 0.2], 0.06);
      break;
    }
    case 'pickup': {
      o = { len: 2.6, front: 0.82, rear: -0.8 };
      chassis(k, o);
      k.box(1.34, 0.46, 2.6, color, [0, 0.54, 0], 0.18);
      cabin(k, 1.16, 0.5, 0.9, 0.25, 0.72, color);
      for (const s of [1, -1]) k.box(0.1, 0.28, 1.1, color, [s * 0.6, 0.86, -0.74], 0.05);
      k.box(1.24, 0.28, 0.1, color, [0, 0.86, -1.24], 0.05).box(1.1, 0.06, 1, C.brown, [0, 0.78, -0.72], 0.02);
      // 荷台いっぱいの野菜
      const veg = [C.orange, C.red, C.green, C.yellow, C.purple, C.orange, C.green, C.red];
      veg.forEach((c, i) => k.ball(0.19, c, [-0.36 + (i % 4) * 0.24, 0.94 + (i % 3) * 0.04, -0.94 + Math.floor(i / 4) * 0.4], { lo: true }));
      face(k, o, 0.58);
      break;
    }
    case 'bus': {
      o = { w: 1.46, len: 3.5, front: 1.12, rear: -1.1 };
      chassis(k, o);
      k.box(1.46, 0.78, 3.5, color, [0, 0.68, 0], 0.2);
      k.box(1.48, 0.14, 3.42, C.white, [0, 0.82, 0], 0.06);
      cabin(k, 1.38, 0.62, 3.3, 0, 1.02, C.white);
      for (let i = 0; i < 4; i++) for (const s of [1, -1]) k.box(0.06, 0.6, 0.1, C.white, [s * 0.68, 1.34, -1.2 + i * 0.72], 0.02);
      face(k, o, 0.56);
      k.box(0.8, 0.2, 0.06, C.yellow, [0, 1.68, 1.64], 0.04, { glow: 'always' });
      // 乗っている子どもたち
      [[0.4, 0.6, C.pink], [-0.4, 0.1, C.blue], [0.4, -0.6, C.yellow], [-0.4, -1, C.green]].forEach(([x, z, c]) => k.ball(0.16, c as string, [x as number, 1.86, z as number], { lo: true, scale: [1, 0.7, 1] }));
      break;
    }
    case 'icecream': {
      o = { len: 2.7, front: 0.86, rear: -0.8 };
      chassis(k, o);
      k.box(1.36, 0.5, 2.7, C.pink, [0, 0.56, 0], 0.18);
      cabin(k, 1.2, 0.5, 0.8, 0.72, 0.76, C.white);
      k.box(1.36, 1.02, 1.66, color, [0, 1.16, -0.46], 0.16);
      for (const s of [1, -1]) {
        k.box(0.04, 0.46, 0.94, C.glassDark, [s * 0.68, 1.28, -0.46], 0.02, { glow: 'night', rough: 0.15 });
        for (let i = 0; i < 5; i++) k.box(0.34, 0.06, 0.22, i % 2 ? C.white : C.pink, [s * 0.8, 1.6, -0.9 + i * 0.22], 0.03, { rot: [0, 0, -s * 0.45] });
        k.box(0.2, 0.05, 1, C.yellow, [s * 0.76, 1.02, -0.46], 0.02);
      }
      // 屋根の大きなソフトクリーム
      k.cyl(0.3, 0.12, 0.5, '#e8a75a', [0, 1.9, -0.46]).torus(0.23, 0.12, C.white, [0, 2.16, -0.46], { rot: [PI / 2, 0, 0] })
        .ball(0.27, C.white, [0, 2.24, -0.46]).torus(0.14, 0.1, '#ffd9e6', [0, 2.38, -0.46], { rot: [PI / 2, 0, 0] }).ball(0.16, '#ffd9e6', [0, 2.46, -0.46]).ball(0.1, C.red, [0, 2.65, -0.46]);
      face(k, o, 0.6);
      break;
    }
    case 'dump': {
      o = { w: 1.46, len: 2.8, front: 0.86, rear: -0.76, r: 0.36 };
      k.box(1.2, 0.24, 2.6, C.dark, [0, 0.42, 0], 0.08, { rough: 0.7 });
      k.box(1.42, 0.5, 1, color, [0, 0.72, 0.86], 0.16);
      cabin(k, 1.22, 0.54, 0.78, 0.82, 0.92, color);
      face(k, o, 0.72, C.dark);
      for (let i = 0; i < 6; i++) k.box(0.18, 0.1, 0.03, i % 2 ? C.dark : C.yellow, [-0.45 + i * 0.18, 0.46, 1.44], 0.01);
      const bed = new Kit();
      bed.box(1.5, 0.12, 1.7, C.orange, [0, 0.06, 0.78], 0.05);
      for (const s of [1, -1]) {
        bed.box(0.12, 0.6, 1.7, C.orange, [s * 0.7, 0.36, 0.78], 0.05);
        for (const z of [0.3, 0.8, 1.3]) bed.box(0.05, 0.5, 0.1, '#e57f2d', [s * 0.77, 0.36, z], 0.02);
      }
      bed.box(1.5, 0.7, 0.12, C.orange, [0, 0.4, 1.6], 0.05).box(1.5, 0.1, 0.5, C.orange, [0, 0.74, 1.78], 0.04);
      bed.ball(0.62, C.dirt, [0, 0.3, 0.85], { scale: [0.98, 0.72, 1.15], rough: 0.95 }).ball(0.3, C.dirtDark, [0.3, 0.55, 0.6], { lo: true, rough: 0.95 }).ball(0.26, '#c99152', [-0.3, 0.5, 1.15], { lo: true, rough: 0.95 });
      parts.bed = { geo: bed.build(), pivot: [0, 0.6, -1.28] };
      break;
    }
    case 'fire': case 'ladder': {
      const big = kind === 'ladder';
      o = { w: 1.46, len: big ? 3.4 : 3, front: big ? 1.08 : 0.94, rear: big ? -1 : -0.84, r: 0.34 };
      const zf = o.len / 2;
      chassis(k, o);
      k.box(1.46, 0.62, o.len, C.red, [0, 0.66, 0], 0.17);
      k.box(1.49, 0.12, o.len - 0.06, C.white, [0, 0.66, 0], 0.05);
      cabin(k, 1.34, 0.58, 1, zf - 0.6, 0.94, C.red);
      const rearLen = o.len - 1.2;
      const rz = -o.len / 2 + rearLen / 2;
      k.box(1.42, big ? 0.36 : 0.66, rearLen, C.red, [0, big ? 1.04 : 1.2, rz], 0.12);
      for (const s of [1, -1]) {
        // 側面のシャッターと計器
        for (let i = 0; i < (big ? 3 : 2); i++) k.box(0.04, big ? 0.24 : 0.42, 0.5, C.metal, [s * 0.715, big ? 1.04 : 1.2, rz - rearLen / 2 + 0.42 + i * 0.6], 0.02, { rough: 0.3 });
        if (!big) {
          // 小さなはしごとホース
          k.box(0.06, 0.06, 1.5, C.white, [s * 0.22 + 0.2, 1.66, rz], 0.02);
          k.torus(0.16, 0.07, C.yellow, [s * 0.75, 0.95, 0.12], { rot: [0, PI / 2, 0] });
        }
        k.box(0.1, 0.1, 0.1, C.yellow, [s * 0.6, 0.98, -o.len / 2 + 0.02], 0.03, { glow: 'always' });
      }
      if (!big) {
        for (let i = 0; i < 6; i++) k.box(0.44, 0.05, 0.06, C.white, [0.2, 1.66, rz - 0.62 + i * 0.25], 0.02);
        k.cyl(0.09, 0.12, 0.2, C.yellow, [-0.42, 1.62, rz + 0.3]).cyl(0.06, 0.08, 0.42, C.yellow, [-0.42, 1.78, rz + 0.48], { rot: [PI / 2 - 0.3, 0, 0] });
      } else {
        for (const s of [1, -1]) for (const z of [0.2, -1.4]) k.box(0.3, 0.1, 0.16, C.yellow, [s * 0.76, 0.42, z], 0.04);
        const base = new Kit().cyl(0.46, 0.52, 0.22, C.metal, [0, 0.11, 0]).box(0.5, 0.34, 0.5, C.white, [0, 0.36, 0], 0.1);
        parts.turret = { geo: base.build(), pivot: [0, 1.2, -1] };
        const ladder = (len: number, w: number, c: string) => {
          const l = new Kit();
          for (const s of [1, -1]) l.box(0.08, 0.14, len, c, [s * w / 2, 0, len / 2], 0.03);
          for (let z = 0.16; z < len; z += 0.24) l.box(w, 0.05, 0.06, c, [0, 0, z], 0.02);
          return l;
        };
        parts.boom = { geo: ladder(2.35, 0.5, C.white).build(), pivot: [0, 0.5, 0] };
        parts.tip = { geo: ladder(2.1, 0.36, C.metal).box(0.6, 0.34, 0.4, C.yellow, [0, 0.12, 2.16], 0.08).box(0.5, 0.3, 0.3, C.dark, [0, 0.16, 2.16], 0.05).build(), pivot: [0, 0.06, 0.1] };
      }
      face(k, o, 0.62);
      k.box(0.5, 0.16, 0.05, C.yellow, [0, 0.9, zf + 0.005], 0.03);
      parts.beaconL = { geo: beacon(C.red), pivot: [0.36, 1.63, zf - 0.55] };
      parts.beaconR = { geo: beacon(C.red), pivot: [-0.36, 1.63, zf - 0.55] };
      break;
    }
    case 'crane': {
      o = { w: 1.44, len: 3.1, front: 1, rear: -0.92, r: 0.33 };
      const zf = o.len / 2, c = C.orange, len = 2.9;
      chassis(k, o);
      k.box(1.42, 0.5, o.len, C.yellow, [0, 0.62, 0], 0.16);
      cabin(k, 1.24, 0.54, 0.86, zf - 0.55, 0.84, C.yellow);
      face(k, o, 0.6, C.dark);
      k.box(1.36, 0.14, o.len - 1.2, C.metal, [0, 0.94, -0.56], 0.05);
      for (const s of [1, -1]) for (const z of [0.15, -1.3]) k.box(0.34, 0.12, 0.2, C.dark, [s * 0.74, 0.42, z], 0.04);
      parts.turret = { geo: new Kit().cyl(0.4, 0.46, 0.2, C.dark, [0, 0.1, 0]).box(0.62, 0.5, 0.74, c, [0, 0.42, -0.06], 0.13).box(0.4, 0.28, 0.06, C.glassDark, [0, 0.5, 0.33], 0.04, { glow: 'night', rough: 0.15 }).build(), pivot: [0, 1, -0.75] };
      const boom = new Kit().box(0.24, 0.24, len, c, [0, 0, len / 2], 0.07);
      for (let z = 0.35; z < len - 0.1; z += 0.42) boom.box(0.25, 0.13, 0.12, C.dark, [0, 0, z], 0.03);
      boom.cyl(0.11, 0.11, 0.3, C.dark, [0, 0, len], { rot: [0, 0, PI / 2] });
      parts.boom = { geo: boom.build(), pivot: [0, 0.6, 0.05] };
      parts.hook = { geo: new Kit().cyl(0.018, 0.018, 0.9, C.dark, [0, -0.45, 0], { seg: 6 }).box(0.17, 0.2, 0.17, C.red, [0, -0.95, 0], 0.06).torus(0.09, 0.035, C.metal, [0, -1.12, 0], { arc: 4.4, rot: [0, 0, 2.4] }).build(), pivot: [0, 0, len] };
      parts.beaconL = { geo: beacon(C.orange), pivot: [0, 1.5, zf - 0.55] };
      break;
    }
    case 'ambulance': {
      o = { w: 1.42, len: 2.8, front: 0.9, rear: -0.82, r: 0.32 };
      chassis(k, o);
      k.box(1.4, 0.52, 2.8, C.white, [0, 0.6, 0], 0.18);
      cabin(k, 1.24, 0.5, 0.86, 0.72, 0.8, C.white);
      k.box(1.4, 1.08, 1.74, C.white, [0, 1.18, -0.48], 0.17).box(1.44, 0.16, 2.74, C.pink, [0, 0.72, 0], 0.06);
      // ハートのしるし。どの国でも「たすける車」と分かる形にする
      for (const s of [1, -1]) {
        for (const d of [1, -1]) k.ball(0.17, C.red, [s * 0.69, 1.32, -0.5 + d * 0.125], { scale: [0.3, 1, 1] });
        k.box(0.1, 0.26, 0.26, C.red, [s * 0.69, 1.24, -0.5], 0.05, { rot: [PI / 4, 0, 0] });
        k.box(0.04, 0.3, 0.4, C.glassDark, [s * 0.7, 1.4, -1.08], 0.02, { glow: 'night', rough: 0.15 });
      }
      face(k, o, 0.6);
      k.box(0.9, 0.12, 0.3, C.dark, [0, 1.76, 0.2], 0.05);
      parts.beaconL = { geo: beacon(C.red), pivot: [0.3, 1.82, 0.2] };
      parts.beaconR = { geo: beacon(C.red), pivot: [-0.3, 1.82, 0.2] };
      break;
    }
    case 'patrol': {
      o = { len: 2.5, front: 0.76, rear: -0.76 };
      chassis(k, o);
      k.box(1.34, 0.5, 2.5, C.white, [0, 0.56, 0], 0.22).box(1.37, 0.26, 2.3, '#3f7fe0', [0, 0.46, 0], 0.1);
      cabin(k, 1.14, 0.46, 1.3, -0.1, 0.76, C.white);
      for (const s of [1, -1]) k.add(STAR5(), C.yellow, { at: [s * 0.665, 0.66, -0.1], rot: [0, s * PI / 2, 0], scale: 0.19 });
      face(k, o, 0.62);
      k.box(0.86, 0.1, 0.24, C.dark, [0, 1.34, -0.1], 0.04);
      parts.beaconL = { geo: beacon('#4f9dff'), pivot: [0.28, 1.38, -0.1] };
      parts.beaconR = { geo: beacon(C.red), pivot: [-0.28, 1.38, -0.1] };
      break;
    }
    case 'bike': {
      o = { w: 0.14, len: 1.7, front: 0.56, rear: -0.56, r: 0.3 };
      k.capsule(0.2, 0.7, C.white, [0, 0.66, 0.06], { rot: [PI / 2, 0, 0] }).box(0.36, 0.14, 0.6, C.dark, [0, 0.82, -0.28], 0.06).box(0.5, 0.5, 0.1, C.white, [0, 0.96, 0.6], 0.06, { rot: [-0.3, 0, 0] }).box(0.36, 0.26, 0.06, C.glass, [0, 1.22, 0.54], 0.03, { rot: [-0.4, 0, 0], rough: 0.1 });
      k.box(0.7, 0.07, 0.07, C.dark, [0, 1.06, 0.44], 0.03).ball(0.12, C.light, [0, 0.9, 0.72], { glow: 'always' }).box(0.5, 0.3, 0.36, '#3f7fe0', [0, 0.76, -0.66], 0.08).ball(0.06, C.tail, [0, 0.74, -0.86], { glow: 'always', lo: true });
      // 乗っている人
      k.box(0.46, 0.52, 0.34, '#3f7fe0', [0, 1.2, -0.18], 0.14).ball(0.24, C.skin, [0, 1.64, -0.12]).ball(0.27, C.white, [0, 1.71, -0.15], { scale: [1, 0.86, 1] }).box(0.42, 0.07, 0.06, '#3f7fe0', [0, 1.7, 0.11], 0.02);
      for (const s of [1, -1]) k.capsule(0.07, 0.4, '#3f7fe0', [s * 0.28, 1.18, 0.12], { rot: [1.1, 0, 0] }).capsule(0.09, 0.3, '#2f4a86', [s * 0.24, 0.78, 0], { rot: [1, 0, 0] }).ball(0.035, C.dark, [s * 0.09, 1.65, 0.115], { lo: true });
      parts.beaconL = { geo: beacon('#4f9dff'), pivot: [0, 0.94, -0.72] };
      break;
    }
    case 'forklift': {
      o = { w: 1.2, len: 2, front: 0.5, rear: -0.5, r: 0.27 };
      k.box(1.2, 0.5, 1.5, color === C.white || color === '#ffffff' ? C.orange : color, [0, 0.56, -0.2], 0.16).box(1.1, 0.42, 0.4, C.dark, [0, 0.92, -0.78], 0.14);
      // 屋根つきの運転席と、運転手
      for (const x of [0.48, -0.48]) for (const z of [0.36, -0.6]) k.box(0.08, 1.06, 0.08, C.dark, [x, 1.3, z], 0.02);
      k.box(1.12, 0.1, 1.14, C.yellow, [0, 1.86, -0.12], 0.05);
      k.box(0.4, 0.44, 0.3, C.blue, [0, 1.06, -0.26], 0.12).ball(0.2, C.skin, [0, 1.42, -0.22]).ball(0.22, C.yellow, [0, 1.5, -0.24], { scale: [1, 0.8, 1] }).ball(0.03, C.dark, [0.07, 1.42, -0.03], { lo: true }).ball(0.03, C.dark, [-0.07, 1.42, -0.03], { lo: true });
      for (const x of [0.36, -0.36]) k.ball(0.1, C.light, [x, 0.66, 0.56], { glow: 'always', scale: [1, 1, 0.5] }).cube(0.08, 1.7, 0.1, C.metal, [x, 1, 0.68]);
      k.cube(0.8, 0.08, 0.1, C.metal, [0, 1.84, 0.68]);
      const fork = new Kit().box(0.94, 0.3, 0.1, C.dark, [0, 0.12, 0.06], 0.03);
      for (const x of [0.26, -0.26]) fork.box(0.14, 0.06, 0.8, C.metal, [x, 0, 0.46], 0.02);
      fork.box(0.82, 0.5, 0.66, C.brown, [0, 0.31, 0.48], 0.06).cube(0.84, 0.07, 0.68, C.wood, [0, 0.31, 0.48]);
      parts.fork = { geo: fork.build(), pivot: [0, 0.24, 0.68] };
      parts.beaconL = { geo: beacon(C.orange), pivot: [0, 1.93, -0.12] };
      break;
    }
    case 'trailer': {
      // コンテナをのせて走るトラック
      o = { w: 1.42, len: 3.6, front: 1.2, rear: -1.1, r: 0.32 };
      chassis(k, o);
      k.box(1.4, 0.5, 1.02, C.white, [0, 0.62, 1.28], 0.16); cabin(k, 1.24, 0.6, 0.82, 1.26, 0.84, C.white); face(k, o, 0.6, C.dark);
      k.box(1.3, 0.12, 2.5, C.dark, [0, 0.62, -0.52], 0.03).box(1.4, 1.12, 2.42, color, [0, 1.24, -0.54], 0.07);
      for (let i = 0; i < 7; i++) for (const x of [0.71, -0.71]) k.cube(0.04, 0.92, 0.12, C.white, [x, 1.24, -1.56 + i * 0.34], { rough: 0.5 });
      break;
    }
    case 'excavator': {
      // 車輪で走るショベルカー
      o = { w: 1.4, len: 2.8, front: 0.82, rear: -0.82, r: 0.36 };
      k.box(1.1, 0.34, 2.5, C.dark, [0, 0.48, 0], 0.1).box(1.36, 0.12, 0.5, C.orange, [0, 0.72, 0.9], 0.05).box(1.36, 0.12, 0.5, C.orange, [0, 0.72, -0.9], 0.05);
      const e = excavatorModel();
      parts.turret = { geo: e.top, pivot: [0, 0.74, -0.2] };
      parts.boom = { geo: e.boom, pivot: [0.22, 0.5, 0.45] };
      parts.arm = { geo: e.arm, pivot: [0, 0, 1.56] };
      parts.bucket = { geo: e.bucket, pivot: [0, 0, 1.25] };
      break;
    }
    case 'airfire': {
      // 空港の大きな消防車。6輪で、屋根の放水銃が遠くまで届く
      o = { w: 1.6, len: 3.7, front: 1.16, rear: -1.14, r: 0.37 };
      k.box(1.3, 0.26, 3.4, C.dark, [0, 0.44, 0], 0.08, { rough: 0.7 }).box(1.58, 0.82, 3.7, '#ff5f4a', [0, 0.92, 0], 0.22).box(1.62, 0.16, 3.5, C.yellow, [0, 0.76, 0], 0.06);
      k.box(1.46, 0.62, 1, C.glassDark, [0, 1.5, 1.2], 0.2, { rough: 0.12, glow: 'night' }).box(1.42, 0.14, 1, '#ff5f4a', [0, 1.84, 1.16], 0.07).box(1.5, 0.5, 2.3, '#ff5f4a', [0, 1.5, -0.6], 0.14).box(1.2, 0.08, 1.9, C.white, [0, 1.78, -0.6], 0.04);
      for (const s of [1, -1]) { for (let i = 0; i < 3; i++) k.box(0.05, 0.36, 0.5, C.metal, [s * 0.765, 1.48, -1.3 + i * 0.64], 0.02); k.box(0.1, 0.6, 0.1, '#ff5f4a', [s * 0.68, 1.5, 1.62], 0.04); }
      face(k, o, 0.8, C.yellow);
      parts.cannon = { geo: new Kit().cyl(0.26, 0.3, 0.2, C.dark, [0, 0.1, 0]).cyl(0.09, 0.13, 1.1, C.yellow, [0, 0.34, 0.5], { rot: [PI / 2 - 0.18, 0, 0] }).cyl(0.13, 0.13, 0.12, C.white, [0, 0.46, 1.02], { rot: [PI / 2 - 0.18, 0, 0] }).build(), pivot: [0, 1.8, -0.1] };
      parts.beaconL = { geo: beacon(C.red), pivot: [0.5, 1.93, 1.1] }; parts.beaconR = { geo: beacon(C.red), pivot: [-0.5, 1.93, 1.1] };
      k.cyl(0.37, 0.37, 0.24, C.tire, [0.7, 0.37, -0.3], { rot: [0, 0, PI / 2], seg: 18 }).cyl(0.37, 0.37, 0.24, C.tire, [-0.7, 0.37, -0.3], { rot: [0, 0, PI / 2], seg: 18 });
      break;
    }
    case 'rescuetruck': {
      // 救助の道具と、ふくらむすべり台を積んだ車
      o = { w: 1.48, len: 3.4, front: 1.08, rear: -1, r: 0.34 };
      chassis(k, o); k.box(1.46, 0.56, 3.4, '#ff9fbf', [0, 0.62, 0], 0.17); cabin(k, 1.3, 0.56, 0.94, 1.1, 0.86, C.white);
      k.box(1.46, 1.06, 2.1, C.white, [0, 1.36, -0.58], 0.16).box(1.49, 0.2, 2, '#ff9d3d', [0, 1, -0.58], 0.05);
      for (const s of [1, -1]) { for (const d of [1, -1]) k.ball(0.2, C.red, [s * 0.72, 1.52, -0.58 + d * 0.145], { scale: [0.3, 1, 1] }); k.box(0.1, 0.3, 0.3, C.red, [s * 0.72, 1.43, -0.58], 0.05, { rot: [PI / 4, 0, 0] }).torus(0.2, 0.07, C.orange, [s * 0.75, 1.42, 0.22], { rot: [0, PI / 2, 0] }); }
      k.capsule(0.2, 1.4, C.yellow, [0.3, 2.04, -0.6], { rot: [PI / 2, 0, 0] }).capsule(0.2, 1.4, C.yellow, [-0.3, 2.04, -0.6], { rot: [PI / 2, 0, 0] }); for (const z of [0, -1.2]) k.box(1, 0.07, 0.14, C.dark, [0, 2.22, z], 0.03);
      face(k, o, 0.6); parts.beaconL = { geo: beacon(C.red), pivot: [0.36, 1.55, 1.1] }; parts.beaconR = { geo: beacon(C.red), pivot: [-0.36, 1.55, 1.1] };
      break;
    }
    case 'planetug': {
      // 飛行機を押したり引いたりする、ひらたい力もち
      o = { w: 1.5, len: 2.4, front: 0.72, rear: -0.72, r: 0.33 };
      k.box(1.3, 0.22, 2.2, C.dark, [0, 0.36, 0], 0.08).box(1.5, 0.46, 2.4, C.yellow, [0, 0.66, 0], 0.2).box(1.52, 0.1, 2.2, C.orange, [0, 0.6, 0], 0.04);
      k.box(0.66, 0.5, 0.74, C.glassDark, [-0.34, 1.12, -0.3], 0.14, { glow: 'night', rough: 0.12 }).box(0.72, 0.1, 0.8, C.orange, [-0.34, 1.4, -0.3], 0.05).box(0.5, 0.1, 1.5, C.white, [0.4, 0.92, 0], 0.04);
      for (let i = 0; i < 6; i++) k.box(0.2, 0.14, 0.04, i % 2 ? C.dark : C.white, [-0.5 + i * 0.2, 0.44, 1.2], 0.01);
      k.cyl(0.06, 0.06, 0.9, C.red, [0, 0.42, 1.5], { rot: [PI / 2, 0, 0], seg: 8 }).torus(0.11, 0.04, C.metal, [0, 0.42, 2], { rot: [PI / 2, 0, 0] }); face(k, o, 0.74, C.dark);
      parts.beaconL = { geo: beacon(C.orange), pivot: [-0.34, 1.46, -0.3] };
      break;
    }
    case 'lifttruck': {
      // 荷台が上がって、高いつばさまで手が届く
      o = { w: 1.44, len: 3, front: 0.96, rear: -0.86, r: 0.33 };
      chassis(k, o); k.box(1.42, 0.44, 3, C.orange, [0, 0.58, 0], 0.16); cabin(k, 1.24, 0.52, 0.84, 0.94, 0.78, C.orange); face(k, o, 0.6, C.dark); k.box(1.34, 0.1, 1.9, C.metal, [0, 0.84, -0.5], 0.04);
      const x = new Kit(); for (const s of [0.5, -0.5]) for (const a of [0.5, -0.5]) x.box(0.07, 1.06, 0.1, C.yellow, [s, 0.5, 0], 0.02, { rot: [a * 2, 0, 0] }); x.cyl(0.05, 0.05, 1, C.dark, [0, 0.5, 0], { rot: [0, 0, PI / 2], seg: 8 });
      parts.scissor = { geo: x.build(), pivot: [0, 0.88, -0.5] };
      const d = new Kit().box(1.4, 0.1, 1.9, C.white, [0, 0.05, 0], 0.04).box(0.5, 0.26, 0.3, C.red, [0.3, 0.22, -0.5], 0.05); for (const s of [0.66, -0.66]) { for (const z of [0.88, 0, -0.88]) d.cyl(0.03, 0.03, 0.46, C.yellow, [s, 0.32, z], { seg: 6 }); d.box(0.06, 0.06, 1.86, C.yellow, [s, 0.55, 0], 0.02); }
      // 整備の人が乗っている
      d.box(0.36, 0.4, 0.26, '#4f8fe0', [-0.2, 0.42, 0.2], 0.1).ball(0.19, C.skin, [-0.2, 0.78, 0.2]).ball(0.21, C.yellow, [-0.2, 0.85, 0.18], { scale: [1, 0.8, 1] });
      parts.lift = { geo: d.build(), pivot: [0, 1.06, -0.5] }; parts.beaconL = { geo: beacon(C.orange), pivot: [0, 1.46, 0.94] };
      break;
    }
    case 'roller': {
      // 前の大きなローラーで、滑走路をぺったんこにする
      o = { w: 1.4, len: 2.9, front: 0.9, rear: -0.84, r: 0.44 };
      k.box(1.24, 0.6, 1.5, C.yellow, [0, 0.86, -0.6], 0.16).box(0.7, 0.36, 0.5, C.yellow, [0, 0.84, 0.3], 0.1); for (const x of [0.5, -0.5]) for (const z of [0, -1]) k.box(0.08, 0.86, 0.08, C.dark, [x, 1.5, z], 0.02);
      k.box(1.3, 0.12, 1.36, C.orange, [0, 1.98, -0.5], 0.05).box(0.4, 0.44, 0.3, '#4f8fe0', [0, 1.36, -0.56], 0.12).ball(0.2, C.skin, [0, 1.72, -0.52]).ball(0.22, C.white, [0, 1.79, -0.54], { scale: [1, 0.8, 1] });
      for (const s of [1, -1]) k.box(0.1, 0.22, 1.1, C.dark, [s * 0.76, 0.56, 0.72], 0.04).ball(0.1, C.light, [s * 0.4, 1.02, 0.18], { glow: 'always', scale: [1, 1, 0.5] });
      const drum = new Kit().cyl(0.56, 0.56, 1.36, C.metal, [0, 0, 0], { rot: [0, 0, PI / 2], seg: 24, rough: 0.3 }); for (const s of [1, -1]) { drum.cyl(0.4, 0.4, 0.06, C.orange, [s * 0.68, 0, 0], { rot: [0, 0, PI / 2], seg: 18 }); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; drum.ball(0.07, C.white, [s * 0.72, Math.cos(a) * 0.24, Math.sin(a) * 0.24], { lo: true }); } }
      parts.drum = { geo: drum.build(), pivot: [0, 0.56, 0.9] }; parts.beaconL = { geo: beacon(C.orange), pivot: [0, 2.05, -0.5] };
      return { body: k.build(), wheels: wheelsAt({ ...o, front: -0.84 }).slice(0, 2), parts };
    }
    case 'followme': {
      // 「ついてきてね」の看板をのせた案内の車
      o = { len: 2.4, front: 0.74, rear: -0.72 };
      chassis(k, o); k.box(1.34, 0.5, 2.4, C.yellow, [0, 0.56, 0], 0.22); cabin(k, 1.14, 0.46, 1.1, 0, 0.76, C.white); face(k, o, 0.6);
      for (let i = 0; i < 8; i++) for (const s of [1, -1]) k.cube(0.02, 0.14, 0.2, i % 2 ? C.dark : C.white, [s * 0.672, 0.5, -0.7 + i * 0.2]);
      const b = new Kit().cyl(0.05, 0.05, 0.3, C.dark, [0, 0.1, 0], { seg: 8 }).box(1.1, 0.66, 0.14, C.dark, [0, 0.54, 0], 0.08);
      // 両面に、光る矢印
      for (const s of [1, -1]) b.box(0.12, 0.34, 0.04, C.yellow, [0, 0.46, s * 0.08], 0.02, { glow: 'always' }).cyl(0, 0.2, 0.22, C.yellow, [0, 0.7, s * 0.08], { seg: 3, scale: [1, 1, 0.2], rot: [0, PI, 0], glow: 'always' });
      parts.sign = { geo: b.build(), pivot: [0, 1.3, -0.3] }; parts.beaconL = { geo: beacon(C.orange), pivot: [0, 1.32, 0.32] };
      break;
    }
    case 'jeep': {
      // 山道もへっちゃらな、大きなタイヤの救助車
      o = { w: 1.44, len: 2.7, front: 0.84, rear: -0.82, r: 0.4 };
      chassis(k, o); k.box(1.42, 0.54, 2.7, C.white, [0, 0.74, 0], 0.16).box(1.46, 0.16, 2.5, C.pink, [0, 0.74, 0], 0.05); cabin(k, 1.26, 0.6, 1.66, -0.3, 0.98, C.white); face(k, o, 0.78, C.dark);
      for (const s of [1, -1]) for (const z of [0.84, -0.82]) k.box(0.2, 0.14, 1, C.dark, [s * 0.7, 0.92, z], 0.06); k.box(0.7, 0.2, 0.24, C.metal, [0, 0.5, 1.4], 0.05).cyl(0.14, 0.14, 0.5, C.yellow, [0, 0.64, 1.42], { rot: [0, 0, PI / 2] });
      // 屋根には、たんかとロープ
      k.box(1.2, 0.06, 1.5, C.dark, [0, 1.72, -0.34], 0.02).box(0.46, 0.12, 1.4, C.orange, [0.28, 1.82, -0.34], 0.05).torus(0.2, 0.07, C.yellow, [-0.3, 1.82, -0.5], { rot: [PI / 2, 0, 0] }).cyl(0.34, 0.34, 0.2, C.tire, [0, 0.98, -1.42], { rot: [PI / 2, 0, 0] }).cyl(0.18, 0.18, 0.22, C.pink, [0, 0.98, -1.43], { rot: [PI / 2, 0, 0] });
      parts.beaconL = { geo: beacon(C.red), pivot: [0.36, 1.7, 0.4] }; parts.beaconR = { geo: beacon(C.blue), pivot: [-0.36, 1.7, 0.4] };
      break;
    }
    case 'forestfire': {
      // 大きなタイヤと水のタンクの、山の消防車
      o = { w: 1.46, len: 3, front: 0.96, rear: -0.92, r: 0.42 };
      chassis(k, o); k.box(1.44, 0.5, 3, C.red, [0, 0.76, 0], 0.15).box(1.48, 0.12, 2.8, C.yellow, [0, 0.82, 0], 0.04); cabin(k, 1.3, 0.6, 0.96, 0.82, 1, C.red); face(k, o, 0.8, C.dark);
      k.cyl(0.56, 0.56, 1.5, C.red, [0, 1.36, -0.56], { rot: [PI / 2, 0, 0], seg: 22, scale: [1.12, 1, 1] }); for (const z of [0.04, -0.56, -1.16]) k.torus(0.57, 0.05, C.white, [0, 1.36, z], { scale: [1.12, 1, 1] }); k.box(0.5, 0.06, 1.4, C.dark, [0, 1.94, -0.56], 0.02);
      for (const s of [1, -1]) { for (const z of [0.96, -0.92]) k.box(0.2, 0.14, 1.04, C.dark, [s * 0.72, 0.96, z], 0.06); k.torus(0.2, 0.07, C.yellow, [s * 0.7, 1.06, 0.1], { rot: [0, PI / 2, 0] }); }
      parts.cannon = { geo: new Kit().cyl(0.16, 0.2, 0.2, C.dark, [0, 0.06, 0]).cyl(0.07, 0.11, 0.9, C.yellow, [0, 0.26, 0.4], { rot: [PI / 2 - 0.12, 0, 0] }).torus(0.1, 0.035, C.white, [0, 0.31, 0.84]).build(), pivot: [0, 1.96, -0.2] };
      parts.beaconL = { geo: beacon(C.blue), pivot: [0.38, 1.72, 0.84] }; parts.beaconR = { geo: beacon(C.blue), pivot: [-0.38, 1.72, 0.84] };
      break;
    }
    case 'sweeper': {
      // くるくるブラシで、滑走路の落とし物をきれいにする
      o = { w: 1.42, len: 2.8, front: 0.88, rear: -0.8, r: 0.32 };
      chassis(k, o); k.box(1.4, 0.5, 2.8, '#4fb6c9', [0, 0.6, 0], 0.17); cabin(k, 1.24, 0.52, 0.84, 0.84, 0.82, C.white); k.box(1.4, 0.8, 1.7, C.white, [0, 1.1, -0.5], 0.2).box(1.43, 0.16, 1.6, '#4fb6c9', [0, 1.1, -0.5], 0.05).cyl(0.16, 0.2, 0.3, C.dark, [0.3, 1.6, -0.9]); face(k, o, 0.62);
      for (const n of ['brushL', 'brushR']) { const g = new Kit().cyl(0.16, 0.16, 0.16, C.yellow, [0, 0.12, 0]); for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; g.box(0.08, 0.08, 0.34, i % 2 ? C.orange : C.yellow, [S1(a) * 0.28, 0.06, Math.cos(a) * 0.28], 0.02, { rot: [0.2, a, 0] }); } parts[n] = { geo: g.build(), pivot: [n === 'brushL' ? 0.5 : -0.5, 0, 1.5] }; }
      parts.beaconL = { geo: beacon(C.orange), pivot: [0, 1.44, 0.84] };
      break;
    }
    default: {
      // パレードの山車
      o = { w: 1.5, len: 2.8, front: 0.84, rear: -0.84 };
      const c = { floatStar: C.blue, floatCake: C.pink, floatDrum: C.red, floatBalloon: C.purple, floatPlane: '#4dabf7', floatTrain: '#3f8fe0' }[kind as 'floatStar'];
      chassis(k, o);
      k.box(1.5, 0.5, 2.8, c, [0, 0.58, 0], 0.2).box(1.56, 0.12, 2.6, C.white, [0, 0.5, 0], 0.05).box(1.3, 0.14, 2.4, C.yellow, [0, 0.88, 0], 0.06);
      for (let i = 0; i < 7; i++) for (const s of [1, -1]) k.ball(0.11, [C.yellow, C.white, C.green][i % 3]!, [s * 0.75, 0.74, -1.14 + i * 0.38], { lo: true });
      face(k, o, 0.58);
      const top = new Kit();
      if (kind === 'floatStar') {
        for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + PI / 2; top.cyl(0, 0.36, 0.72, C.yellow, [Math.cos(a) * 0.56, 1.1 + Math.sin(a) * 0.56, 0], { rot: [0, 0, a - PI / 2], scale: [1, 1, 0.55] }); }
        top.ball(0.5, C.yellow, [0, 1.1, 0], { scale: [1, 1, 0.5] });
        for (const s of [1, -1]) for (const z of [1, -1]) top.ball(0.07, C.dark, [s * 0.16, 1.16, z * 0.24], { lo: true });
        for (const z of [0.25, -0.25]) top.torus(0.12, 0.03, C.red, [0, 1.04, z], { arc: PI, rot: [0, 0, PI] });
        top.cyl(0.1, 0.14, 0.5, C.white, [0, 0.25, 0]);
      } else if (kind === 'floatTrain') {
        // 山をこえていく、金色の機関車
        top.cyl(0.02, 0.86, 0.9, C.green, [0, 0.46, -0.5], { seg: 7 }).cyl(0.01, 0.32, 0.34, C.white, [0, 0.76, -0.5], { seg: 7 }).box(0.6, 0.16, 1.3, C.dark, [0, 0.28, 0.4], 0.05);
        top.cyl(0.3, 0.3, 0.8, C.yellow, [0, 0.7, 0.62], { rot: [PI / 2, 0, 0], seg: 20 }).box(0.66, 0.74, 0.5, C.red, [0, 0.78, 0.02], 0.1).box(0.78, 0.1, 0.64, C.white, [0, 1.18, 0.02], 0.04).cyl(0.13, 0.08, 0.34, C.dark, [0, 1.12, 0.84]).ball(0.26, C.white, [0.05, 1.42, 0.8]).ball(0.19, C.white, [-0.12, 1.66, 0.7]).cyl(0.11, 0.11, 0.08, C.light, [0, 0.76, 1.04], { rot: [PI / 2, 0, 0], glow: 'always' });
        for (const s of [1, -1]) { for (const z of [0.1, 0.5, 0.86]) top.cyl(0.17, 0.17, 0.1, C.red, [s * 0.34, 0.3, z], { rot: [0, 0, PI / 2] }); top.box(0.04, 0.3, 0.26, C.glassDark, [s * 0.33, 0.9, 0.02], 0.02, { glow: 'night' }); }
      } else if (kind === 'floatPlane') {
        // 雲の上を飛ぶ、大きなおもちゃの飛行機
        for (const [x, z, r] of [[0.3, 0.6, 0.34], [-0.34, 0.4, 0.38], [0.3, -0.4, 0.4], [-0.26, -0.7, 0.32], [0, 0, 0.42]] as const) top.ball(r, C.white, [x, 0.24, z], { scale: [1, 0.7, 1] });
        top.capsule(0.32, 1, C.white, [0, 1.06, 0.1], { rot: [PI / 2, 0, 0] }).capsule(0.315, 0.9, C.red, [0, 1.01, 0.1], { rot: [PI / 2, 0, 0] }).ball(0.26, C.glassDark, [0, 1.2, 0.6], { scale: [1, 0.6, 1] }).box(2.3, 0.09, 0.56, C.yellow, [0, 1.02, 0.1], 0.04).box(0.9, 0.07, 0.3, C.yellow, [0, 1.14, -0.68], 0.03).box(0.08, 0.5, 0.34, C.red, [0, 1.42, -0.72], 0.03).torus(0.1, 0.025, C.dark, [0, 1, 0.94], { arc: PI, rot: [0, 0, PI] }).cyl(0.08, 0.12, 0.6, C.white, [0, 0.6, 0]);
        for (const s of [1, -1]) top.cyl(0.13, 0.11, 0.4, C.red, [s * 0.66, 0.9, 0.24], { rot: [PI / 2, 0, 0] });
      } else if (kind === 'floatCake') {
        top.cyl(0.62, 0.62, 0.42, C.cream, [0, 0.24, 0], { seg: 26 }).torus(0.62, 0.08, C.pink, [0, 0.45, 0], { rot: [PI / 2, 0, 0] }).cyl(0.42, 0.42, 0.4, C.white, [0, 0.66, 0], { seg: 24 }).torus(0.42, 0.07, C.pink, [0, 0.86, 0], { rot: [PI / 2, 0, 0] });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; top.ball(0.11, C.red, [Math.cos(a) * 0.52, 0.55, Math.sin(a) * 0.52], { lo: true }); }
        for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; top.cyl(0.04, 0.04, 0.34, [C.blue, C.green, C.yellow][i]!, [Math.cos(a) * 0.2, 1.06, Math.sin(a) * 0.2], { seg: 8 }).ball(0.07, C.light, [Math.cos(a) * 0.2, 1.29, Math.sin(a) * 0.2], { glow: 'always', lo: true, scale: [1, 1.5, 1] }); }
      } else if (kind === 'floatDrum') {
        top.cyl(0.6, 0.6, 0.7, C.blue, [0, 0.62, 0], { seg: 26 });
        for (const y of [0.3, 0.94]) top.torus(0.6, 0.06, C.yellow, [0, y, 0], { rot: [PI / 2, 0, 0] });
        top.cyl(0.56, 0.56, 0.04, C.white, [0, 0.98, 0], { seg: 26 }).cyl(0.2, 0.3, 0.26, C.red, [0, 0.13, 0]);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; top.box(0.05, 0.66, 0.05, C.white, [Math.cos(a) * 0.6, 0.62, Math.sin(a) * 0.6], 0.02, { rot: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35] }); }
        for (const s of [1, -1]) top.cyl(0.035, 0.035, 0.7, C.wood, [s * 0.2, 1.2, 0], { rot: [0.5 * s, 0, 0.9 * s], seg: 8 }).ball(0.1, C.cream, [s * 0.46, 1.4, s * 0.14], { lo: true });
      } else {
        const cols = [C.red, C.yellow, C.blue, C.green, C.pink, C.orange, C.white];
        cols.forEach((b, i) => {
          const a = (i / 6) * PI * 2, r = i === 6 ? 0 : 0.42, y = i === 6 ? 1.9 : 1.35 + (i % 2) * 0.28;
          top.cyl(0.012, 0.012, y, C.white, [Math.cos(a) * r * 0.5, y / 2, Math.sin(a) * r * 0.5], { seg: 5, rot: [Math.sin(a) * r * 0.5, 0, -Math.cos(a) * r * 0.5] });
          top.ball(0.31, b, [Math.cos(a) * r, y, Math.sin(a) * r], { scale: [1, 1.15, 1], rough: 0.18 });
        });
        top.box(0.5, 0.4, 0.5, C.wood, [0, 0.2, 0], 0.1);
      }
      parts.top = { geo: top.build(), pivot: [0, 0.94, 0] };
    }
  }
  return { body: k.build(), wheels: wheelsAt(o), parts };
}

export const vehicleModel = (kind: VehicleKind, color: string) => once(`car:${kind}:${color}`, () => build(kind, color));

export const wheelGeometry = () => once('wheel', () => {
  const k = new Kit();
  const r: Opt3 = [0, 0, PI / 2];
  k.cyl(0.93, 0.93, 0.62, C.tire, [0, 0, 0], { rot: r, seg: 22, rough: 0.8 });
  for (const s of [1, -1]) {
    k.torus(0.83, 0.15, C.tire, [s * 0.27, 0, 0], { rot: [0, PI / 2, 0], rough: 0.8 });
    k.cyl(0.56, 0.56, 0.1, C.hub, [s * 0.31, 0, 0], { rot: r, seg: 18, rough: 0.25 });
    k.cyl(0.17, 0.17, 0.12, C.yellow, [s * 0.34, 0, 0], { rot: r, seg: 10 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; k.cube(0.06, 0.16, 0.16, C.metal, [s * 0.36, Math.cos(a) * 0.36, Math.sin(a) * 0.36], { rot: [a, 0, 0] }); }
  }
  return k.build();
});
type Opt3 = [number, number, number];

/** 施設のヘリ（正面 +z） */
export const heliModel = (color: 'red' | 'white' | 'blue' = 'red') => once(`heli:${color}`, () => {
  const k = new Kit();
  const main = { red: C.red, white: '#ffffff', blue: '#3f7fe0' }[color], band = { red: C.white, white: C.pink, blue: C.white }[color];
  k.ball(0.72, main, [0, 0.95, 0.1], { scale: [0.92, 0.9, 1.15] });
  k.ball(0.58, C.glassDark, [0, 1.02, 0.5], { scale: [0.95, 0.86, 0.95], rough: 0.1, glow: 'night' });
  k.box(1.36, 0.1, 1.2, band, [0, 0.82, -0.02], 0.05);
  k.cyl(0.1, 0.24, 1.5, main, [0, 1.1, -1.2], { rot: [-PI / 2 - 0.08, 0, 0] });
  k.box(0.08, 0.62, 0.36, band, [0, 1.38, -1.9], 0.04).box(0.7, 0.07, 0.26, band, [0, 1.16, -1.75], 0.03);
  for (const s of [1, -1]) {
    k.capsule(0.06, 1.35, C.metal, [s * 0.46, 0.08, 0.05], { rot: [PI / 2, 0, 0] });
    for (const z of [0.4, -0.35]) k.cyl(0.035, 0.035, 0.42, C.metal, [s * 0.42, 0.27, z], { seg: 8, rot: [0, 0, s * 0.18] });
    k.ball(0.07, C.light, [s * 0.25, 0.55, 0.78], { glow: 'always', lo: true });
  }
  k.cyl(0.07, 0.11, 0.3, C.metal, [0, 1.7, 0]);
  const rotor = new Kit().ball(0.13, C.dark, [0, 0, 0], { lo: true });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; rotor.box(0.2, 0.035, 1.6, C.white, [Math.sin(a) * 0.84, 0, Math.cos(a) * 0.84], 0.015, { rot: [0, a, 0] }).box(0.2, 0.037, 0.24, C.yellow, [Math.sin(a) * 1.5, 0, Math.cos(a) * 1.5], 0.015, { rot: [0, a, 0] }); }
  const tail = new Kit().box(0.05, 0.62, 0.08, C.dark, [0, 0, 0], 0.02).box(0.05, 0.08, 0.62, C.dark, [0, 0, 0], 0.02);
  return { body: k.build(), rotor: rotor.build(), tail: tail.build() };
});

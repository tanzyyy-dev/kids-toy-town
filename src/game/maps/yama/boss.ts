import { C } from '../../config/palette';
import { Kit, once } from '../../models/kit';

const PI = Math.PI, INK = '#2e3142';
type V = readonly [number, number, number];
const FUR = '#8a76c9', DARK = '#7562b3', FACE = '#ffdcb8';

/** 目・にこにこの目・ぐるぐるの目。大きさだけ変えて、親と子で使う */
function eyes(s: number, y: number, z: number, gap: number) {
  const open = new Kit(), happy = new Kit(), dizzy = new Kit();
  for (const d of [1, -1]) {
    open.ball(0.34 * s, C.white, [d * gap, y, z], { scale: [1, 1.15, 0.5] }).ball(0.21 * s, INK, [d * gap * 0.94, y - 0.02, z + 0.17 * s], { scale: [1, 1.15, 0.4], rough: 0.1 }).ball(0.07 * s, C.white, [d * gap * 0.94 + 0.07 * s, y + 0.1 * s, z + 0.26 * s], { lo: true });
    happy.torus(0.25 * s, 0.062 * s, INK, [d * gap, y - 0.1 * s, z + 0.2 * s], { arc: PI });
    dizzy.torus(0.27 * s, 0.05 * s, INK, [d * gap, y, z + 0.2 * s], { arc: 5 }).torus(0.12 * s, 0.045 * s, INK, [d * gap, y, z + 0.22 * s], { arc: 4.6, rot: [0, 0, 2.4] });
  }
  return { eyes: open.build(), happy: happy.build(), dizzy: dizzy.build() };
}
/** 羽かざりの付いた、緑の山ぼうし */
const hat = (k: Kit, y: number, s: number, tilt = 0.16) => k.kit(new Kit().cyl(1.02, 1.1, 0.14, '#3fa873', [0, 0, 0], { seg: 26 }).cyl(0.5, 0.74, 0.72, '#4fbf7a', [0, 0.38, 0], { seg: 22 }).cyl(0.73, 0.77, 0.18, C.red, [0, 0.16, 0], { seg: 22 }).ball(0.5, '#4fbf7a', [0, 0.72, 0], { scale: [1, 0.36, 1] }).box(0.16, 0.9, 0.08, C.yellow, [0.66, 0.62, 0.1], 0.06, { rot: [-0.3, 0, -0.3] }).ball(0.16, C.white, [0.6, 0.2, 0.42], { lo: true }).ball(0.07, C.yellow, [0.64, 0.22, 0.56], { lo: true }), { at: [0, y, 0], rot: [0, 0, -tilt], scale: s });

/**
 * 山のゴリラ、ヤマゴロン。まんまるな体に、とびきり大きな腕。山ぼうしとリュックで、いつも山のぼり気分。
 * 牙や爪はなく、得意なのは胸をぽこぽこ鳴らすこと。
 */
export const gorillaModel = () => once('boss', () => {
  const body = new Kit().ball(2.1, FUR, [0, 0, 0], { scale: [1.12, 1.08, 1] }).ball(1.7, FACE, [0, -0.16, 0.6], { scale: [0.98, 1.0, 0.92] }).ball(0.07, '#d9a57c', [0, -0.7, 2.14], { lo: true });
  for (const s of [1, -1]) body.ball(0.9, FUR, [s * 1.62, 1.05, 0.05], { scale: [1, 0.86, 1] }).ball(0.62, '#ffcfa6', [s * 0.62, 0.42, 1.74], { scale: [1, 0.8, 0.5] }).capsule(0.15, 1.7, C.red, [s * 1.28, 0.72, 1.12], { rot: [-0.5, 0, s * 0.16] });
  // 背中のリュックと、まるめた寝ぶくろ
  body.box(2, 1.9, 1, C.red, [0, 0.4, -2.1], 0.4).box(1.3, 0.8, 0.3, '#ff8a7a', [0, 0, -2.66], 0.14).capsule(0.4, 1.5, C.yellow, [0, 1.62, -1.9], { rot: [0, 0, PI / 2] }).torus(0.4, 0.06, C.white, [0.5, 1.62, -1.9], { rot: [0, PI / 2, 0] }).torus(0.4, 0.06, C.white, [-0.5, 1.62, -1.9], { rot: [0, PI / 2, 0] });
  const head = new Kit().ball(1.42, FUR, [0, 0, 0], { scale: [1.08, 0.96, 1] }).ball(1.05, FACE, [0, -0.12, 0.55], { scale: [1.04, 0.9, 0.9] }).ball(0.78, '#ffe8cf', [0, -0.46, 1.06], { scale: [1.24, 0.72, 0.72] }).box(1.7, 0.2, 0.3, DARK, [0, 0.66, 1.22], 0.1);
  for (const s of [1, -1]) head.ball(0.4, FUR, [s * 1.46, 0.06, 0], { scale: [0.6, 1, 1] }).ball(0.26, FACE, [s * 1.6, 0.06, 0.06], { scale: [0.5, 1, 1] }).ball(0.24, '#ffab9a', [s * 1.0, -0.3, 1.08], { scale: [1, 0.65, 0.4] }).ball(0.075, '#a5694a', [s * 0.16, -0.2, 1.62], { lo: true });
  hat(head, 1.16, 0.94);
  const E = eyes(1, 0.24, 1.3, 0.46);
  const smile = new Kit().torus(0.44, 0.05, '#8a4b3a', [0, -0.42, 1.6], { arc: PI, rot: [0, 0, PI] });
  const open = new Kit().ball(0.46, '#a8483f', [0, -0.62, 1.42], { scale: [1.2, 0.9, 0.6] }).ball(0.3, '#ff8d8d', [0, -0.8, 1.54], { scale: [1.1, 0.6, 0.5] }).box(0.6, 0.14, 0.1, C.white, [0, -0.34, 1.64], 0.04);
  // 長くて大きな腕。先は、まんまるなこぶし
  const arm = new Kit().capsule(0.5, 1, FUR, [0, -0.6, 0]).capsule(0.56, 0.4, DARK, [0, -1.36, 0]).ball(0.68, FUR, [0, -2, 0.06], { scale: [1.05, 0.95, 1.1] }); for (const x of [-0.36, 0, 0.36]) arm.ball(0.2, '#6b5aa6', [x, -2.36, 0.4], { scale: [0.9, 0.9, 1], lo: true });
  const leg = new Kit().capsule(0.62, 0.2, FUR, [0, -0.3, 0]).ball(0.8, DARK, [0, -0.74, 0.24], { scale: [1, 0.56, 1.3] }); for (const x of [-0.36, 0, 0.36]) leg.ball(0.19, FACE, [x, -0.84, 1.16], { scale: [1, 0.8, 0.8], lo: true });
  const flag = new Kit().cyl(0.05, 0.05, 2.1, C.wood, [0, -0.5, 0.2], { seg: 8 }).box(1.2, 0.8, 0.06, C.white, [0.62, 0.15, 0.2], 0.03);
  return {
    body: body.build(), head: head.build(), ...E, smile: smile.build(), open: open.build(), arm: arm.build(), leg: leg.build(), flag: flag.build(),
    pos: { body: [0, 3.1, 0] as V, head: [0, 2.6, 0.5] as V, armL: [2.1, 1.1, 0.3] as V, armR: [-2.1, 1.1, 0.3] as V, legL: [1.05, -1.8, 0.1] as V, legR: [-1.05, -1.8, 0.1] as V },
  };
});
/** いたずら子ゴリラ。頭でっかちで、手はまだ小さい */
export const kidModel = () => once('littleGorilla', () => {
  const body = new Kit().ball(0.42, '#a08cdc', [0, 0.5, 0], { scale: [1, 1, 0.94] }).ball(0.32, FACE, [0, 0.46, 0.15], { scale: [1, 1, 0.9] }).ball(0.5, '#a08cdc', [0, 1.16, 0.04], { scale: [1.06, 0.94, 1] }).ball(0.37, FACE, [0, 1.1, 0.24], { scale: [1.08, 0.9, 0.8] }).torus(0.1, 0.022, '#8a4b3a', [0, 0.98, 0.53], { arc: PI, rot: [0, 0, PI] });
  for (const s of [1, -1]) body.ball(0.15, FACE, [s * 0.52, 1.18, 0.02], { scale: [0.5, 1, 1] }).ball(0.17, '#8a76c9', [s * 0.2, 0.14, 0.1], { scale: [1, 0.7, 1.3] }); hat(body, 1.56, 0.36, 0.3);
  return { body: body.build(), ...eyes(0.36, 1.18, 0.5, 0.17), arm: new Kit().capsule(0.11, 0.34, '#8a76c9', [0, -0.2, 0]).ball(0.16, '#8a76c9', [0, -0.46, 0.02]).build() };
});

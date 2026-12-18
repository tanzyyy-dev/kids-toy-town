import { C } from '../../config/palette';
import { Kit, once } from '../../models/kit';

const PI = Math.PI;
type V = readonly [number, number, number];
/**
 * 怪獣モコドン。たまごのような丸い体、ひよこ色のおなか、頭の双葉、短い手足。
 * 大きいけれど、とがったところがなく、いつも少しとぼけた顔をしている。
 */
export const bossModel = () => once('boss', () => {
  const skin = '#38c3ab', light = '#ffe9a8', spot = '#2aa593', hump = '#ff9d6b';
  const body = new Kit().ball(2.1, skin, [0, 0, 0], { scale: [1.06, 1.12, 1] }).ball(1.75, light, [0, -0.22, 0.52], { scale: [0.96, 1.06, 0.95] });
  for (const y of [0.6, 0.05, -0.5]) body.torus(1.2 - Math.abs(y) * 0.35, 0.05, '#f3cf78', [0, y - 0.2, 1.66 - Math.abs(y) * 0.3], { arc: 1.5, rot: [0.1, 0, PI * 1.5 - 0.75], scale: [1, 1, 0.5] });
  for (const [x, y, z, r] of [[1.7, 0.9, -0.6, 0.36], [-1.8, 0.4, -0.5, 0.42], [1.95, -0.3, -0.3, 0.3], [-1.6, 1.1, -0.8, 0.26]] as const) body.ball(r, spot, [x, y, z], { scale: [0.6, 1, 1] });
  // 背中の、まんまるなこぶ
  for (const [y, z, r] of [[1.9, -1.25, 0.42], [1.1, -1.95, 0.5], [0.1, -2.2, 0.5]] as const) body.ball(r, hump, [0, y, z], { scale: [0.7, 1, 1] });
  const head = new Kit().ball(1.5, skin, [0, 0, 0], { scale: [1.1, 0.92, 1] }).ball(0.95, light, [0, -0.42, 0.8], { scale: [1.15, 0.68, 0.82] });
  for (const s of [1, -1]) head.ball(0.28, '#ffab9a', [s * 1.12, -0.28, 0.9], { scale: [1, 0.65, 0.4] }).ball(0.07, '#2b7f74', [s * 0.22, -0.08, 1.56], { lo: true }).ball(0.3, hump, [s * 1.1, 1.0, -0.1], { scale: [0.75, 1.1, 0.75] });
  const leaf = new Kit().cyl(0.06, 0.09, 0.6, '#4fae55', [0, 0.28, 0]);
  for (const s of [1, -1]) leaf.ball(0.46, '#7ad36a', [s * 0.4, 0.72, 0], { scale: [1, 0.26, 0.6], rot: [0, 0, s * 0.5] });
  const eyes = new Kit(), happy = new Kit(), dizzy = new Kit();
  for (const s of [1, -1]) {
    eyes.ball(0.36, C.white, [s * 0.56, 0.3, 1.18], { scale: [1, 1.15, 0.5] }).ball(0.22, '#2e3142', [s * 0.52, 0.28, 1.36], { scale: [1, 1.15, 0.4], rough: 0.1 }).ball(0.075, C.white, [s * 0.52 + 0.07, 0.38, 1.45], { lo: true });
    happy.torus(0.26, 0.065, '#2e3142', [s * 0.56, 0.2, 1.4], { arc: PI, rot: [-0.05, s * 0.3, 0] });
    dizzy.torus(0.28, 0.05, '#2e3142', [s * 0.56, 0.28, 1.4], { arc: 5 }).torus(0.13, 0.045, '#2e3142', [s * 0.56, 0.28, 1.42], { arc: 4.6, rot: [0, 0, 2.4] });
  }
  const smile = new Kit().torus(0.4, 0.05, '#8a4b3a', [0, -0.34, 1.55], { arc: PI, rot: [0, 0, PI] }).box(0.2, 0.2, 0.1, C.white, [0.14, -0.66, 1.55], 0.05);
  const open = new Kit().ball(0.5, '#a8483f', [0, -0.48, 1.32], { scale: [1.15, 0.9, 0.6] }).ball(0.34, '#ff8d8d', [0, -0.7, 1.45], { scale: [1.1, 0.6, 0.5] }).box(0.22, 0.2, 0.1, C.white, [0.24, -0.16, 1.6], 0.05).box(0.22, 0.2, 0.1, C.white, [-0.24, -0.16, 1.6], 0.05);
  const arm = new Kit().capsule(0.36, 0.7, skin, [0, -0.5, 0]).ball(0.42, skin, [0, -1, 0.05]);
  for (const x of [-0.2, 0, 0.2]) arm.ball(0.11, light, [x, -1.22, 0.3], { lo: true });
  const leg = new Kit().capsule(0.62, 0.3, skin, [0, -0.3, 0]).ball(0.74, skin, [0, -0.72, 0.24], { scale: [1, 0.6, 1.25] });
  for (const x of [-0.34, 0, 0.34]) leg.ball(0.17, light, [x, -0.82, 1.05], { scale: [1, 0.8, 0.8], lo: true });
  const tail = [0.95, 0.74, 0.54, 0.36].map((r, i) => new Kit().ball(r, skin, [0, 0, -r * 0.5], { scale: [1, 0.94, 1.15] }).ball(r * 0.36, hump, [0, r * 0.82, -r * 0.5], { scale: [0.7, 1, 1], lo: i > 1 }).build());
  const flag = new Kit().cyl(0.05, 0.05, 2.1, C.wood, [0, -0.5, 0.2], { seg: 8 }).box(1.2, 0.8, 0.06, C.white, [0.62, 0.15, 0.2], 0.03);
  return {
    body: body.build(), head: head.build(), leaf: leaf.build(), eyes: eyes.build(), happy: happy.build(), dizzy: dizzy.build(), smile: smile.build(), open: open.build(),
    arm: arm.build(), leg: leg.build(), tail, flag: flag.build(),
    pos: { body: [0, 3.2, 0] as V, head: [0, 2.75, 0.45] as V, armL: [1.95, 0.85, 0.5] as V, armR: [-1.95, 0.85, 0.5] as V, legL: [1, -1.9, 0.1] as V, legR: [-1, -1.9, 0.1] as V, tail: [0, -1.1, -1.5] as V, steps: [0, 0.95, 0.78, 0.58] },
  };
});

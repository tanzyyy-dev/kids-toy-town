import { C } from '../config/palette';
import { Kit, once } from './kit';

const PI = Math.PI;
/** ショベルカーの上半分。車体と、お店の絵の両方で使う */
export const excavatorModel = () => once('excavator', () => {
  const top = new Kit();
  top.box(1.3, 0.62, 1.5, '#ff8a3d', [0, 0.36, -0.22], 0.17).box(1.1, 0.5, 0.36, C.white, [0, 0.42, -0.9], 0.14);
  top.box(0.6, 0.86, 0.76, C.glassDark, [-0.34, 0.9, 0.16], 0.12, { glow: 'night', rough: 0.12 }).box(0.7, 0.12, 0.88, '#ff8a3d', [-0.34, 1.37, 0.16], 0.06).ball(0.08, C.yellow, [-0.34, 1.48, 0.1], { glow: 'always', lo: true });
  const boom = new Kit().box(0.26, 0.3, 1.6, '#ff8a3d', [0, 0, 0.78], 0.1).cyl(0.17, 0.17, 0.34, C.dark, [0, 0, 1.56], { rot: [0, 0, PI / 2], seg: 12 }).cyl(0.05, 0.05, 0.9, C.metal, [0, 0.2, 0.6], { rot: [PI / 2, 0, 0], seg: 8 });
  const arm = new Kit().box(0.22, 0.24, 1.3, C.white, [0, 0, 0.6], 0.08);
  const bucket = new Kit().box(0.66, 0.14, 0.56, C.yellow, [0, -0.1, 0.24], 0.05).box(0.66, 0.5, 0.12, C.yellow, [0, -0.3, 0.02], 0.05);
  for (const s of [1, -1]) bucket.box(0.08, 0.42, 0.5, C.yellow, [s * 0.31, -0.28, 0.22], 0.03);
  for (const x of [-0.22, 0, 0.22]) bucket.box(0.1, 0.22, 0.08, C.white, [x, -0.2, 0.52], 0.03);
  return { top: top.build(), boom: boom.build(), arm: arm.build(), bucket: bucket.build() };
});

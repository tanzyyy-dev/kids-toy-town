import { C } from '../config/palette';
import { Kit, once } from './kit';

/** 街の人の部品。色のつく部品（服・ズボン・髪・帽子）は白で作り、インスタンスの色をかける。 */
const PI = Math.PI;
export const peopleParts = () => once('people', () => ({
  torso: new Kit().cyl(0.2, 0.31, 0.62, '#ffffff', [0, 0.86, 0], { seg: 16 }).ball(0.21, '#ffffff', [0, 1.16, 0]).ball(0.12, '#ffffff', [0.25, 1.08, 0], { lo: true }).ball(0.12, '#ffffff', [-0.25, 1.08, 0], { lo: true }).build(),
  head: new Kit().ball(0.33, C.skin, [0, 0.3, 0]).ball(0.042, C.dark, [0.12, 0.32, 0.305], { lo: true }).ball(0.042, C.dark, [-0.12, 0.32, 0.305], { lo: true })
    .ball(0.06, '#ff9f9f', [0.2, 0.22, 0.255], { lo: true, scale: [1, 0.7, 0.5] }).ball(0.06, '#ff9f9f', [-0.2, 0.22, 0.255], { lo: true, scale: [1, 0.7, 0.5] }).torus(0.06, 0.016, '#a0554a', [0, 0.22, 0.318], { arc: PI, rot: [0, 0, PI] }).build(),
  hair: new Kit().ball(0.352, '#ffffff', [0, 0.36, -0.045], { scale: [1, 0.92, 0.98] }).ball(0.13, '#ffffff', [0.16, 0.6, 0.14], { lo: true }).ball(0.13, '#ffffff', [-0.1, 0.62, 0.14], { lo: true }).build(),
  hat: new Kit().ball(0.355, '#ffffff', [0, 0.42, -0.02], { scale: [1, 0.82, 1] }).cyl(0.3, 0.33, 0.05, '#ffffff', [0, 0.47, 0.17], { seg: 20 }).build(),
  arm: new Kit().capsule(0.085, 0.36, C.skin, [0, -0.2, 0]).ball(0.11, C.skin, [0, -0.44, 0], { lo: true }).build(),
  leg: new Kit().capsule(0.115, 0.3, '#ffffff', [0, -0.22, 0]).build(),
  shoe: new Kit().ball(0.14, '#ffffff', [0, -0.46, 0.05], { scale: [0.95, 0.6, 1.35], lo: true }).build(),
  hammer: new Kit().cyl(0.035, 0.035, 0.6, C.wood, [0, -0.62, 0.1], { rot: [PI / 2, 0, 0], seg: 6 }).box(0.16, 0.34, 0.18, C.red, [0, -0.62, 0.4], 0.05).build(),
  bucket: new Kit().cyl(0.2, 0.15, 0.28, C.blue, [0, -0.62, 0.08], { seg: 14 }).cyl(0.17, 0.17, 0.03, C.water, [0, -0.49, 0.08], { seg: 14, rough: 0.1 }).torus(0.17, 0.02, C.white, [0, -0.48, 0.08], { arc: PI }).build(),
  torch: new Kit().cyl(0.035, 0.045, 0.5, C.wood, [0, -0.62, 0.1], { rot: [PI / 2, 0, 0], seg: 6 }).ball(0.13, '#ff8a3c', [0, -0.62, 0.42], { lo: true }).ball(0.08, '#ffe07a', [0, -0.62, 0.5], { lo: true }).build(),
  // いたずら者の覆面としま模様、背中のふくろ
  mask: new Kit().ball(0.35, '#7a6fd0', [0, 0.43, -0.05], { scale: [1, 0.86, 1] }).torus(0.31, 0.06, '#5d53b0', [0, 0.47, -0.03], { rot: [PI / 2 - 0.16, 0, 0] }).ball(0.12, '#ffd95e', [0, 0.77, -0.07], { lo: true })
    .cyl(0.338, 0.338, 0.15, '#4a4668', [0, 0.31, 0], { seg: 24 }).ball(0.1, '#ffffff', [0.12, 0.31, 0.3], { lo: true, scale: [1, 1, 0.6] }).ball(0.1, '#ffffff', [-0.12, 0.31, 0.3], { lo: true, scale: [1, 1, 0.6] })
    .ball(0.052, C.dark, [0.105, 0.3, 0.352], { lo: true }).ball(0.052, C.dark, [-0.105, 0.3, 0.352], { lo: true }).build(),
  stripes: new Kit().cyl(0.278, 0.295, 0.1, '#7a6fd0', [0, 0.68, 0], { seg: 16 }).cyl(0.243, 0.26, 0.1, '#7a6fd0', [0, 0.88, 0], { seg: 16 }).cyl(0.213, 0.228, 0.1, '#7a6fd0', [0, 1.07, 0], { seg: 16 }).ball(0.27, '#6fc28c', [0.05, 0.92, -0.36], { lo: true }).ball(0.09, '#6fc28c', [0.08, 1.2, -0.32], { lo: true }).build(),
  broom: new Kit().cyl(0.03, 0.03, 1.1, C.wood, [0, -0.5, 0.12], { rot: [0.35, 0, 0], seg: 6 }).box(0.34, 0.24, 0.12, C.yellow, [0, -1.02, -0.06], 0.04, { rot: [0.35, 0, 0] }).build(),
}));

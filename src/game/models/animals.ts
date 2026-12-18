import type * as THREE from 'three';
import { C } from '../config/palette';
import type { AnimalKind } from '../systems/events/animal';
import { Kit, once } from './kit';

const PI = Math.PI;
export interface AnimalModel {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  earL: THREE.BufferGeometry; earR: THREE.BufferGeometry;
  eyesOpen: THREE.BufferGeometry; eyesHappy: THREE.BufferGeometry;
  nose: THREE.BufferGeometry;
  mouth: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
  tail: THREE.BufferGeometry[];
  pos: { body: V; head: V; earL: V; earR: V; legs: readonly V[]; tail: V; tailStep: number };
}
type V = readonly [number, number, number];

function cat(): AnimalModel {
  const fur = '#ffb45c', dark = '#f08a35', cream = '#fff3df';
  const body = new Kit();
  body.ball(1, fur, [0, 0, 0], { scale: [1.12, 1.02, 1.72] }).ball(0.9, cream, [0, -0.26, 0.2], { scale: [1.02, 0.94, 1.6] });
  // 背中のしま
  for (const z of [-0.95, -0.4, 0.15, 0.68]) {
    // その場所の胴の太さにぴったり沿わせる
    const r = Math.sqrt(1 - (z / 1.72) ** 2);
    body.torus(1, 0.075, dark, [0, 0, z], { arc: 1.7, rot: [0, 0, PI / 2 - 0.85], scale: [1.02 * r - 0.035, 1.12 * r - 0.035, 1.5] });
  }
  body.torus(0.74, 0.12, '#3fa9f5', [0, 0.28, 1.36], { rot: [0.5, 0, 0] }).ball(0.2, C.yellow, [0, -0.38, 1.82]).box(0.2, 0.03, 0.05, C.brown, [0, -0.42, 2.01], 0.01);

  const head = new Kit();
  head.ball(1.12, fur, [0, 0, 0], { scale: [1.14, 0.95, 0.98] });
  head.ball(0.46, cream, [0.24, -0.3, 0.88], { scale: [0.95, 0.75, 0.6] }).ball(0.46, cream, [-0.24, -0.3, 0.88], { scale: [0.95, 0.75, 0.6] }).ball(0.4, cream, [0, -0.55, 0.78], { scale: [1.1, 0.6, 0.6] });
  for (const x of [-0.3, 0, 0.3]) head.capsule(0.07, 0.34, dark, [x, 0.78 - Math.abs(x) * 0.22, 0.66 - Math.abs(x) * 0.1], { rot: [-0.82, 0, -x * 0.5], scale: [1, 1, 0.6] });
  for (const s of [1, -1]) {
    head.ball(0.21, '#ff9f9f', [s * 0.82, -0.24, 0.69], { scale: [1, 0.65, 0.35], lo: true });
    for (const y of [0.02, -0.14]) head.cyl(0.018, 0.012, 0.85, C.white, [s * 1.12, -0.28 + y, 0.82], { rot: [0.2, -s * 0.3, PI / 2 + s * y * 1.4], seg: 5 });
  }
  const ear = (s: number) => new Kit().cyl(0.06, 0.46, 0.78, fur, [0, 0.28, 0], { seg: 20, scale: [1, 1, 0.5] }).cyl(0.03, 0.29, 0.5, '#ff9fb0', [0, 0.24, 0.13], { seg: 16, scale: [1, 1, 0.4] }).ball(0.07, fur, [s * 0, 0.66, 0], { lo: true, scale: [1, 1, 0.7] }).build();
  const eyes = new Kit(), happy = new Kit();
  for (const s of [1, -1]) {
    eyes.ball(0.23, '#2e3142', [s * 0.47, 0.07, 0.91], { scale: [0.85, 1.12, 0.42], rough: 0.1 }).ball(0.08, C.white, [s * 0.47 + 0.06, 0.17, 1.0], { lo: true }).ball(0.04, C.white, [s * 0.47 - 0.06, -0.02, 1.0], { lo: true });
    happy.torus(0.19, 0.05, '#2e3142', [s * 0.47, 0, 0.99], { arc: PI, rot: [-0.05, s * 0.3, 0] });
  }
  const mouth = new Kit();
  for (const s of [1, -1]) mouth.torus(0.12, 0.028, '#7a4a3a', [s * 0.12, -0.3, 1.165], { arc: PI, rot: [0, 0, PI] });
  const tail = [0.21, 0.2, 0.19, 0.18, 0.19].map((r, i) => new Kit().capsule(r, 0.42, i % 2 ? dark : fur, [0, 0, -0.22], { rot: [PI / 2, 0, 0] }).build());
  return {
    body: body.build(), head: head.build(), earL: ear(1), earR: ear(-1), eyesOpen: eyes.build(), eyesHappy: happy.build(),
    nose: new Kit().ball(0.12, '#ff7f92', [0, 0, 0], { scale: [1.2, 0.8, 0.7] }).build(), mouth: mouth.build(),
    leg: new Kit().capsule(0.36, 0.62, fur, [0, -0.45, 0]).ball(0.43, cream, [0, -0.98, 0.1], { scale: [1, 0.62, 1.2] }).build(), tail,
    pos: { body: [0, 1.95, 0], head: [0, 0.95, 1.85], earL: [0.64, 0.72, 0], earR: [-0.64, 0.72, 0], legs: [[0.58, -0.7, 1.05], [-0.58, -0.7, 1.05], [0.6, -0.7, -1.05], [-0.6, -0.7, -1.05]], tail: [0, 0.38, -1.55], tailStep: 0.42 },
  };
}

function dog(): AnimalModel {
  const fur = '#fffaf0', patch = '#b9784a', cream = '#fff0d8';
  const body = new Kit();
  body.ball(1, fur, [0, 0, 0], { scale: [1.04, 1.0, 1.6] });
  body.ball(0.8, patch, [0.1, 0.32, -0.55], { scale: [1.08, 0.86, 1] }).ball(0.5, cream, [0, -0.3, 1.1], { scale: [1.2, 1.1, 0.8] });
  body.torus(0.72, 0.13, C.red, [0, 0.34, 1.22], { rot: [0.55, 0, 0] }).ball(0.2, C.yellow, [0, -0.36, 1.7], { scale: [1, 1, 0.4] });
  const head = new Kit();
  head.ball(1.06, fur, [0, 0, 0], { scale: [1.08, 0.98, 0.98] });
  head.ball(0.62, patch, [0.5, 0.26, 0.4], { scale: [0.85, 1.05, 0.95] });
  head.ball(0.56, cream, [0, -0.3, 0.92], { scale: [1.05, 0.76, 0.92] });
  for (const s of [1, -1]) head.ball(0.2, '#ffb0a0', [s * 0.8, -0.28, 0.6], { scale: [1, 0.6, 0.35], lo: true });
  // 垂れ耳。付け根で回る
  const ear = () => new Kit().ball(0.5, patch, [0, -0.42, 0], { scale: [0.46, 1.16, 0.78] }).build();
  const eyes = new Kit(), happy = new Kit();
  for (const s of [1, -1]) {
    eyes.ball(0.2, '#2e3142', [s * 0.42, 0.14, 0.93], { scale: [0.88, 1.1, 0.45], rough: 0.1 }).ball(0.07, C.white, [s * 0.42 + 0.05, 0.23, 1.01], { lo: true });
    happy.torus(0.17, 0.05, '#2e3142', [s * 0.42, 0.08, 1.0], { arc: PI, rot: [-0.05, s * 0.3, 0] });
  }
  const mouth = new Kit();
  for (const s of [1, -1]) mouth.torus(0.13, 0.03, '#6b4a3a', [s * 0.13, -0.36, 1.4], { arc: PI, rot: [0.1, 0, PI] });
  mouth.ball(0.17, '#ff8796', [0, -0.56, 1.26], { scale: [0.85, 1.15, 0.5] });
  const tail = [0.25, 0.25, 0.24, 0.2].map((r, i) => new Kit().capsule(r, 0.3, i === 3 ? fur : patch, [0, 0, -0.17], { rot: [PI / 2, 0, 0] }).build());
  return {
    body: body.build(), head: head.build(), earL: ear(), earR: ear(), eyesOpen: eyes.build(), eyesHappy: happy.build(),
    nose: new Kit().ball(0.2, '#2e3142', [0, 0, 0], { scale: [1.2, 0.85, 0.8], rough: 0.12 }).build(), mouth: mouth.build(),
    leg: new Kit().capsule(0.33, 0.72, fur, [0, -0.45, 0]).ball(0.4, patch, [0, -1.0, 0.1], { scale: [1, 0.62, 1.2] }).build(), tail,
    pos: { body: [0, 2, 0], head: [0, 1, 1.62], earL: [0.98, 0.5, 0], earR: [-0.98, 0.5, 0], legs: [[0.54, -0.68, 0.95], [-0.54, -0.68, 0.95], [0.56, -0.68, -0.95], [-0.56, -0.68, -0.95]], tail: [0, 0.5, -1.4], tailStep: 0.32 },
  };
}
export const animalModel = (kind: AnimalKind) => once(`animal:${kind}`, kind === 'cat' ? cat : dog);
export const nosePos = (kind: AnimalKind): V => (kind === 'cat' ? [0, -0.1, 1.2] : [0, -0.12, 1.5]);

/** 毛糸玉とボール */
export const toyModel = (kind: AnimalKind) => once(`toy:${kind}`, () => {
  const k = new Kit();
  if (kind === 'cat') {
    k.ball(0.7, '#ff7fa8', [0, 0, 0]);
    for (let i = 0; i < 6; i++) k.torus(0.69, 0.05, i % 2 ? '#ffa6c3' : '#f2608d', [0, 0, 0], { rot: [i * 0.5, i * 0.9, i * 0.35] });
  } else {
    k.ball(0.44, C.yellow, [0, 0, 0]);
    k.torus(0.43, 0.045, C.red, [0, 0, 0]).torus(0.43, 0.045, C.blue, [0, 0, 0], { rot: [0, PI / 2, 0] });
  }
  return k.build();
});

export const duckModel = () => once('duck', () => new Kit()
  .ball(0.36, C.yellow, [0, 0.16, 0], { scale: [0.9, 0.72, 1.2] }).ball(0.25, C.yellow, [0, 0.5, 0.2]).cyl(0, 0.16, 0.3, C.yellow, [0, 0.26, -0.42], { rot: [-1, 0, 0], seg: 10 })
  .ball(0.11, C.orange, [0, 0.46, 0.45], { scale: [1.2, 0.5, 1], lo: true }).ball(0.035, C.dark, [0.11, 0.56, 0.4], { lo: true }).ball(0.035, C.dark, [-0.11, 0.56, 0.4], { lo: true })
  .ball(0.2, '#ffe07a', [0.28, 0.2, -0.04], { scale: [0.4, 0.7, 1.1], lo: true }).ball(0.2, '#ffe07a', [-0.28, 0.2, -0.04], { scale: [0.4, 0.7, 1.1], lo: true }).build());
export const personModel = (color: string) => once(`person:${color}`, () => new Kit()
  .cyl(0.17, 0.27, 0.62, color, [0, 0.31, 0], { seg: 16 }).ball(0.18, color, [0, 0.62, 0], { lo: true }).ball(0.25, C.skin, [0, 0.86, 0])
  .ball(0.265, ['#7a4b32', '#4a3a3a', '#d99a4e'][color.charCodeAt(2) % 3]!, [0, 0.93, -0.05], { scale: [1, 0.86, 0.95] })
  .ball(0.032, C.dark, [0.09, 0.87, 0.235], { lo: true }).ball(0.032, C.dark, [-0.09, 0.87, 0.235], { lo: true }).ball(0.04, '#ff9f9f', [0.15, 0.79, 0.2], { lo: true }).ball(0.04, '#ff9f9f', [-0.15, 0.79, 0.2], { lo: true }).build());

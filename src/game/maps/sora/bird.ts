import { C } from '../../config/palette';
import { Kit, once } from '../../models/kit';

const PI = Math.PI, DARK = '#2e3142';
/**
 * 大きな鳥のソラポッポ。空色のまんまるな体に、雲みたいな飾り羽と、飛行士の赤いマフラー。
 * くちばしもつばさも角がまるく、つめはない。原点は足もと。
 */
export const PLUME = { main: '#6cc6f2', dark: '#4aa6dd', light: '#fff6df', tip: '#ffffff' };

const eyes = (k: Kit, s: number, y: number, z: number, gap: number) => { for (const d of [1, -1]) k.ball(0.56 * s, C.white, [d * gap * s, y, z], { scale: [1, 1.14, 0.5] }).ball(0.35 * s, DARK, [d * (gap - 0.05) * s, y - 0.02 * s, z + 0.22 * s], { scale: [1, 1.12, 0.4], rough: 0.1 }).ball(0.12 * s, C.white, [d * (gap - 0.05) * s + 0.12 * s, y + 0.17 * s, z + 0.35 * s], { lo: true }).ball(0.06 * s, C.white, [d * (gap - 0.05) * s - 0.12 * s, y - 0.14 * s, z + 0.35 * s], { lo: true }); };
const happy = (k: Kit, s: number, y: number, z: number, gap: number) => { for (const d of [1, -1]) k.torus(0.36 * s, 0.085 * s, DARK, [d * gap * s, y - 0.12 * s, z + 0.22 * s], { arc: PI, rot: [-0.05, d * 0.25, 0] }); };

/** 羽を3枚かさねた、まるいつばさ。+x へのびる。内がわと外がわで2つに折れる */
const feather = (k: Kit, x: number, z: number, len: number, w: number, a: number, c: string, y = 0) => k.capsule(w, len, c, [x + Math.cos(a) * len * 0.5, y, z - Math.sin(a) * len * 0.5], { rot: [0, a, PI / 2], scale: [1, 1, 1] });
export const birdModel = () => once('poppo', () => {
  const { main, dark, light, tip } = PLUME, body = new Kit();
  // 体：しもぶくれの、まんまる
  body.ball(2.1, main, [0, 2.2, -0.1], { scale: [1.02, 1, 1.04] }).ball(1.72, light, [0, 1.94, 0.52], { scale: [0.98, 0.94, 0.96] });
  for (const [x, y, z] of [[-0.7, 1.6, 2.04], [0, 1.4, 2.12], [0.7, 1.6, 2.04], [-0.36, 1.06, 1.95], [0.36, 1.06, 1.95]] as const) body.torus(0.17, 0.045, '#f0d9a8', [x, y, z - 0.04], { arc: PI, rot: [0.2, 0, PI] });
  // しっぽ
  for (const [a, l] of [[0, 1.2], [0.42, 1], [-0.42, 1]] as const) body.capsule(0.36, l, a ? dark : main, [Math.sin(a) * 0.9, 1.9, -2.3 - Math.cos(a) * 0.3], { rot: [PI / 2 - 0.3, 0, a], scale: [1, 1, 0.6] }).ball(0.34, tip, [Math.sin(a) * 1.5, 2.2 + 0.1, -3 - Math.cos(a) * 0.1], { scale: [1, 0.6, 0.8] });
  const head = new Kit();
  head.ball(1.62, main, [0, 0.9, 0], { scale: [1.08, 0.98, 1] }).ball(1.1, light, [0, 0.5, 0.62], { scale: [1.1, 0.8, 0.8] });
  // 雲みたいな飾り羽
  for (const [x, y, z, r] of [[0, 2.62, 0.1, 0.42], [-0.44, 2.5, -0.1, 0.34], [0.46, 2.46, 0, 0.32], [0.1, 2.98, -0.16, 0.3], [0.5, 2.82, -0.2, 0.2]] as const) head.ball(r, tip, [x, y, z]);
  for (const d of [1, -1]) head.ball(0.32, '#ffb3ac', [d * 1.16, 0.44, 1.12], { scale: [1, 0.64, 0.4] });
  // 額にあげたゴーグル
  head.torus(1.5, 0.11, C.brown, [0, 1.84, -0.04], { rot: [PI / 2 - 0.24, 0, 0], scale: [0.92, 0.9, 1] }); for (const d of [1, -1]) head.cyl(0.42, 0.42, 0.22, C.yellow, [d * 0.46, 1.98, 1.26], { rot: [PI / 2 - 0.5, 0, 0], seg: 20 }).cyl(0.31, 0.31, 0.26, '#bfeaff', [d * 0.46, 1.99, 1.28], { rot: [PI / 2 - 0.5, 0, 0], seg: 18, rough: 0.05 });
  const E = { eyes: new Kit(), happy: new Kit(), dizzy: new Kit() }; eyes(E.eyes, 1, 1.1, 1.42, 0.72); happy(E.happy, 1, 1.12, 1.46, 0.72);
  for (const d of [1, -1]) E.dizzy.torus(0.4, 0.07, DARK, [d * 0.72, 1.1, 1.62], { arc: 5 }).torus(0.19, 0.06, DARK, [d * 0.72, 1.1, 1.64], { arc: 4.6, rot: [0, 0, 2.4] });
  const beak = { up: new Kit().ball(0.42, '#ffb52e', [0, 0.08, 0.24], { scale: [1.15, 0.62, 1.2] }).ball(0.07, '#e8941e', [0.16, 0.26, 0.5], { lo: true }).ball(0.07, '#e8941e', [-0.16, 0.26, 0.5], { lo: true }), low: new Kit().ball(0.34, '#f79a2a', [0, -0.06, 0.22], { scale: [1.1, 0.46, 1.1] }), tongue: new Kit().ball(0.26, '#e0645f', [0, 0, 0.14], { scale: [1.1, 0.8, 0.7] }) };
  const inner = new Kit().ball(0.78, main, [0.5, 0, 0], { scale: [1.3, 0.42, 1.25] }), outer = new Kit();
  feather(inner, 0.5, -0.34, 1.1, 0.36, 0.5, dark); feather(inner, 0.7, 0.16, 0.9, 0.4, 0.12, main, 0.04);
  feather(outer, 0, 0.34, 1.35, 0.4, -0.06, main, 0.04); feather(outer, 0, -0.18, 1.2, 0.38, 0.3, dark); feather(outer, -0.1, -0.6, 0.8, 0.34, 0.66, tip, -0.04); outer.ball(0.4, tip, [1.62, 0.05, 0.42], { scale: [1.1, 0.8, 1] }).ball(0.36, tip, [1.46, 0, -0.5], { scale: [1.1, 0.8, 1] });
  const leg = new Kit().cyl(0.13, 0.16, 0.6, C.orange, [0, -0.3, 0]); for (const a of [-0.5, 0, 0.5]) leg.capsule(0.13, 0.42, C.orange, [Math.sin(a) * 0.36, -0.58, Math.cos(a) * 0.36], { rot: [PI / 2, 0, -a] });
  const scarf = new Kit().torus(1.28, 0.3, C.red, [0, 0, 0], { rot: [PI / 2 - 0.1, 0, 0], scale: [1, 1, 0.8] }).ball(0.36, C.red, [0.7, -0.12, 1.22]);
  const tail = new Kit().box(0.6, 0.14, 1.5, C.red, [0, 0, -0.75], 0.06).box(0.62, 0.15, 0.2, C.white, [0, 0, -1.16], 0.05);
  return {
    body: body.build(), head: head.build(), eyes: E.eyes.build(), happy: E.happy.build(), dizzy: E.dizzy.build(), up: beak.up.build(), low: beak.low.build(), tongue: beak.tongue.build(), inner: inner.build(), outer: outer.build(), leg: leg.build(), scarf: scarf.build(), tail: tail.build(),
    flag: new Kit().cyl(0.07, 0.07, 2.9, C.wood, [0, 0.9, 0], { seg: 8 }).box(1.7, 1.1, 0.08, C.white, [0.88, 1.7, 0], 0.03).build(),
  };
});
/** いたずら小鳥。ソラポッポの弟分で、きいろい */
export const chickModel = (c: 'yellow' | 'flock' = 'yellow') => once(`chick:${c}`, () => {
  const m = c === 'yellow' ? '#ffd75e' : '#8fd3f5', body = new Kit().ball(0.56, m, [0, 0.66, 0], { scale: [1, 0.98, 1.04] }).ball(0.42, '#fff9e8', [0, 0.54, 0.2], { scale: [1, 0.92, 0.9] }).capsule(0.12, 0.3, m, [0, 0.72, -0.62], { rot: [PI / 2 - 0.5, 0, 0] }).ball(0.11, m, [0.04, 1.26, 0], { lo: true }).ball(0.08, m, [-0.1, 1.24, -0.04], { lo: true });
  for (const d of [1, -1]) body.cyl(0.035, 0.035, 0.2, C.orange, [d * 0.18, 0.1, 0], { seg: 6 }).box(0.14, 0.05, 0.22, C.orange, [d * 0.18, 0.03, 0.06], 0.02).ball(0.1, '#ffab9a', [d * 0.36, 0.66, 0.42], { lo: true, scale: [1, 0.7, 0.5] });
  body.cyl(0, 0.13, 0.26, C.orange, [0, 0.74, 0.64], { rot: [PI / 2, 0, 0], seg: 10 });
  const e = new Kit(), h = new Kit(); for (const d of [1, -1]) e.ball(0.1, DARK, [d * 0.22, 0.88, 0.45], { lo: true }).ball(0.035, C.white, [d * 0.22 + 0.03, 0.92, 0.53], { lo: true }); happy(h, 0.3, 0.9, 0.42, 0.74);
  return { body: body.build(), eyes: e.build(), happy: h.build(), wing: new Kit().ball(0.34, c === 'yellow' ? '#ffbf3f' : '#5fb4ea', [0.24, 0, -0.02], { scale: [1.1, 0.28, 0.8] }).build() };
});
/** 滑走路でひなたぼっこする、小鳥の家族 */
export const flockModel = () => once('flock', () => {
  const k = new Kit();
  for (const [x, z, r, s, c] of [[-0.6, 0.2, 0.5, 1.1, '#8fd3f5'], [0.6, 0.3, -0.5, 1, '#ffd75e'], [0, -0.7, 2.6, 1.05, '#ffb3c7'], [0.2, 0.95, 0.2, 0.62, '#ffd75e']] as const) {
    const b = new Kit().ball(0.46, c, [0, 0.5, 0], { scale: [1, 0.96, 1.08] }).ball(0.34, '#fff9e8', [0, 0.4, 0.17]).ball(0.07, DARK, [0.17, 0.68, 0.38], { lo: true }).ball(0.07, DARK, [-0.17, 0.68, 0.38], { lo: true }).cyl(0, 0.1, 0.2, C.orange, [0, 0.56, 0.55], { rot: [PI / 2, 0, 0], seg: 8 }).capsule(0.1, 0.26, c, [0, 0.6, -0.5], { rot: [PI / 2 - 0.5, 0, 0] });
    for (const d of [1, -1]) b.ball(0.26, c, [d * 0.4, 0.48, -0.04], { scale: [0.4, 0.8, 1.1] }).box(0.12, 0.05, 0.2, C.orange, [d * 0.15, 0.03, 0.06], 0.02);
    k.kit(b, { at: [x, 0, z], rot: [0, r, 0], scale: s });
  }
  return k.build();
});

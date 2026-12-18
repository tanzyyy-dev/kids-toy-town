import * as THREE from 'three';
import { C } from '../../config/palette';
import { Kit, once } from '../../models/kit';

const PI = Math.PI;
const DARK = '#2e3142';
/**
 * 大ダコのタコポン。まんまるの頭に、船長さんの帽子。くちびるをとがらせた、いたずらっ子の顔。
 * こわくならないように、牙や角はなく、腕の先はいつもくるんと丸まっている。原点は水面。
 */
export const SKIN = { main: '#ff7f8e', dark: '#ef6079', light: '#ffd9cf' };
const faces = (k: { eyes: Kit; happy: Kit; dizzy: Kit; smile: Kit; open: Kit }, s: number, y: number, z: number) => {
  for (const d of [1, -1]) {
    k.eyes.ball(0.5 * s, C.white, [d * 0.74 * s, y, z], { scale: [1, 1.14, 0.5] }).ball(0.3 * s, DARK, [d * 0.68 * s, y - 0.02 * s, z + 0.22 * s], { scale: [1, 1.14, 0.4], rough: 0.1 }).ball(0.1 * s, C.white, [d * 0.68 * s + 0.1 * s, y + 0.14 * s, z + 0.34 * s], { lo: true });
    k.happy.torus(0.36 * s, 0.085 * s, DARK, [d * 0.74 * s, y - 0.1 * s, z + 0.2 * s], { arc: PI, rot: [-0.05, d * 0.25, 0] });
    k.dizzy.torus(0.38 * s, 0.07 * s, DARK, [d * 0.74 * s, y, z + 0.2 * s], { arc: 5 }).torus(0.18 * s, 0.06 * s, DARK, [d * 0.74 * s, y, z + 0.22 * s], { arc: 4.6, rot: [0, 0, 2.4] });
  }
  // ふだんは、とがったおちょぼ口
  k.smile.torus(0.2 * s, 0.13 * s, '#ffb0a8', [0, y - 0.82 * s, z + 0.12 * s]).ball(0.13 * s, '#b8485a', [0, y - 0.82 * s, z + 0.1 * s], { scale: [1, 1, 0.4] });
  k.open.ball(0.46 * s, '#b8485a', [0, y - 0.9 * s, z - 0.08 * s], { scale: [1.2, 0.95, 0.55] }).ball(0.3 * s, '#ff9ba6', [0, y - 1.12 * s, z + 0.02 * s], { scale: [1.1, 0.6, 0.5] });
};
export const octopusModel = () => once('octopus', () => {
  const { main, dark, light } = SKIN, head = new Kit();
  head.ball(2.25, main, [0, 2.75, -0.1], { scale: [1.02, 1.08, 0.98] }).ball(1.75, main, [0, 0.9, 0], { scale: [1.06, 0.8, 1.04] }).ball(1.2, light, [0, 1.3, 1.1], { scale: [1.15, 0.72, 0.7] });
  for (const [x, y, z, r] of [[1.5, 4.1, 0.4, 0.34], [-1.75, 3.4, 0.5, 0.4], [1.95, 2.7, -0.6, 0.3], [-0.9, 4.6, -0.7, 0.36], [0.4, 3.6, -2.1, 0.42], [-1.6, 2.2, -1.3, 0.3]] as const) head.ball(r, dark, [x, y, z], { scale: [1, 1, 0.8] });
  for (const d of [1, -1]) head.ball(0.4, '#ffb0a8', [d * 1.42, 1.94, 1.5], { scale: [1, 0.62, 0.4] });
  const hat = new Kit().cyl(1.02, 0.86, 0.42, C.white, [0, 0.4, 0], { seg: 26 }).cyl(1.12, 1.02, 0.12, C.white, [0, 0.62, 0], { seg: 26 }).cyl(0.88, 0.88, 0.2, '#3f6fc0', [0, 0.14, 0], { seg: 26 }).ball(0.16, C.yellow, [0, 0.4, 0.92], { scale: [1, 1, 0.5] }).box(1.1, 0.07, 0.46, '#2f4a86', [0, 0.06, 0.86], 0.03, { rot: [0.22, 0, 0] });
  const f = { eyes: new Kit(), happy: new Kit(), dizzy: new Kit(), smile: new Kit(), open: new Kit() };
  faces(f, 1, 2.86, 1.86);
  return {
    head: head.build(), hat: hat.build(), eyes: f.eyes.build(), happy: f.happy.build(), dizzy: f.dizzy.build(), smile: f.smile.build(), open: f.open.build(),
    flag: new Kit().cyl(0.06, 0.06, 2.6, C.wood, [0, 0.7, 0], { seg: 8 }).box(1.5, 1, 0.07, C.white, [0.78, 1.45, 0], 0.03).build(),
  };
});
/** いたずらこだこ。タコポンの弟分で、オレンジ色 */
export const squirtModel = () => once('squirt', () => {
  const c = '#ff9f5a', k = new Kit().ball(0.72, c, [0, 0.82, 0], { scale: [1.02, 1.06, 0.98] }).ball(0.5, '#ffe0c2', [0, 0.52, 0.3], { scale: [1.1, 0.7, 0.8] }).torus(0.4, 0.07, '#4dabf7', [0, 1.4, 0], { rot: [PI / 2, 0, 0] }).ball(0.1, '#4dabf7', [0.4, 1.42, 0], { lo: true });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.5; k.ball(0.2, c, [Math.sin(a) * 0.66, 0.12, Math.cos(a) * 0.66], { scale: [1, 0.8, 1] }).ball(0.12, c, [Math.sin(a) * 0.95, 0.2, Math.cos(a) * 0.95], { lo: true }); }
  for (const d of [1, -1]) k.ball(0.12, '#ff7a66', [d * 0.46, 0.62, 0.52], { scale: [1, 0.6, 0.4], lo: true });
  const f = { eyes: new Kit(), happy: new Kit(), dizzy: new Kit(), smile: new Kit(), open: new Kit() };
  faces(f, 0.36, 0.94, 0.62);
  f.dizzy.build().dispose(); f.open.build().dispose();
  return { body: k.build(), eyes: f.eyes.build(), happy: f.happy.build(), mouth: f.smile.build() };
});

const N = 16, R = 9;
const a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), t = new THREE.Vector3();
/** 曲線にそって形が変わる腕。頂点の数は決まっていて、毎フレーム位置だけを書きかえる */
export class Arm {
  readonly geo = new THREE.BufferGeometry();
  readonly pts = Array.from({ length: N + 1 }, () => new THREE.Vector3());
  private readonly pos: THREE.BufferAttribute;
  private readonly nor: THREE.BufferAttribute;
  constructor(private readonly r0: number, private readonly r1: number, main: string = SKIN.main, light: string = SKIN.light) {
    const n = (N + 1) * (R + 1) + 1, col = new Float32Array(n * 3), fx = new Float32Array(n * 2), idx: number[] = [], c = new THREE.Color();
    for (let i = 0; i <= N; i++) for (let j = 0; j <= R; j++) { const q = i * (R + 1) + j; c.set(j >= 3 && j <= 5 ? light : main).toArray(col, q * 3); fx[q * 2 + 1] = 0.42; if (i < N && j < R) idx.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); }
    const tip = n - 1; c.set(main).toArray(col, tip * 3); fx[tip * 2 + 1] = 0.42;
    for (let j = 0; j < R; j++) idx.push(N * (R + 1) + j, N * (R + 1) + j + 1, tip);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.geo.setAttribute('position', this.pos); this.geo.setAttribute('normal', this.nor); this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.geo.setAttribute('aFx', new THREE.BufferAttribute(fx, 2)); this.geo.setIndex(idx);
  }
  get tip() { return this.pts[N]!; }
  /** 根もとから、向き yaw へのびる。pitch(u) は、その場所での上向きの角度 */
  bend(x: number, y: number, z: number, yaw: number, len: number, sway: (u: number) => number, pitch: (u: number) => number) {
    const p = this.pts; p[0]!.set(x, y, z);
    for (let i = 1; i <= N; i++) { const u = i / N, e = pitch(u), h = yaw + sway(u), d = len / N; p[i]!.set(p[i - 1]!.x + Math.sin(h) * Math.cos(e) * d, p[i - 1]!.y + Math.sin(e) * d, p[i - 1]!.z + Math.cos(h) * Math.cos(e) * d); }
  }
  /** (x, y, z) まで、弓なりにのばす。k は 0〜1 */
  reach(x: number, y: number, z: number, k: number) {
    const p0 = a.copy(this.pts[0]!), d = Math.hypot(x - p0.x, z - p0.z), top = 2.6 + d * 0.28;
    for (let i = 1; i <= N; i++) {
      const u = i / N, v = 1 - u, c1 = 3 * v * v * u, c2 = 3 * v * u * u, c3 = u ** 3, c0 = v ** 3;
      b.set(p0.x * c0 + (p0.x + (x - p0.x) * 0.25) * c1 + (p0.x + (x - p0.x) * 0.85) * c2 + x * c3, p0.y * c0 + (p0.y + top) * c1 + (y + top) * c2 + y * c3, p0.z * c0 + (p0.z + (z - p0.z) * 0.25) * c1 + (p0.z + (z - p0.z) * 0.85) * c2 + z * c3);
      this.pts[i]!.lerp(b, k);
    }
  }
  /** 中心線から、太さのある形を作る */
  skin(scale = 1) {
    const P = this.pos.array as Float32Array, Q = this.nor.array as Float32Array;
    side.set(0, 0, 0);
    for (let i = 0; i <= N; i++) {
      const u = i / N, p = this.pts[i]!; t.copy(this.pts[Math.min(N, i + 1)]!).sub(this.pts[Math.max(0, i - 1)]!).normalize();
      // 前の輪と向きをそろえて、ねじれを防ぐ
      if (i === 0) { side.set(t.z, 0, -t.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); } else side.addScaledVector(t, -side.dot(t));
      side.normalize(); up.crossVectors(t, side);
      const r = (this.r0 + (this.r1 - this.r0) * u ** 0.8) * scale;
      for (let j = 0; j <= R; j++) { const w = (j / R) * PI * 2 + PI / 2, cs = Math.cos(w), sn = Math.sin(w), q = (i * (R + 1) + j) * 3; for (let m = 0; m < 3; m++) { const v = side.getComponent(m) * cs + up.getComponent(m) * sn; Q[q + m] = v; P[q + m] = p.getComponent(m) + v * r; } }
    }
    const q = (N + 1) * (R + 1) * 3; for (let m = 0; m < 3; m++) { P[q + m] = this.pts[N]!.getComponent(m) + t.getComponent(m) * this.r1 * scale; Q[q + m] = t.getComponent(m); }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

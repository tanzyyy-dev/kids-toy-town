import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { MAP } from '../maps';
import { Kit, once } from '../models/kit';
import { plastic } from '../models/materials';
import type { ToyTownSim } from '../sim';
import type { Battle, Blast, Shot } from '../systems/boss/battle';
import { clamp01, lerp, smooth } from '../../utils/math';
import { fxMaterials, noise, Pool, releaseBattleFx } from './battleFx';
import { reducedMotion, useSim } from './context';

const S = Math.sin, TAU = Math.PI * 2, SIZE = [1.25, 2.3, 6.2] as const;
/** 屋根にのせる、おもちゃの砲。正面は +z。色は、車の武器の色で染まる */
const cannon = () => once('battle-cannon', () => new Kit()
  .cyl(0.3, 0.36, 0.14, '#6f7a8c', [0, -0.2, 0]).ball(0.26, '#ffffff', [0, 0, 0]).cyl(0.14, 0.18, 1, '#f4f7fb', [0, 0.05, 0.55], { rot: [Math.PI / 2, 0, 0] })
  .torus(0.2, 0.08, '#ffffff', [0, 0.05, 1.05], { glow: 'always' }).torus(0.19, 0.05, '#7d8798', [0, 0.05, 0.6]).torus(0.2, 0.05, '#7d8798', [0, 0.05, 0.3]).build());

class Painter {
  private readonly plane = new THREE.PlaneGeometry(1, 1);
  readonly gun = new Pool(cannon().clone(), plastic, 32);
  readonly orb = new Pool(new THREE.IcosahedronGeometry(1, 2), fxMaterials.solid, 640);
  readonly puff = new Pool(new THREE.IcosahedronGeometry(1, 2), fxMaterials.puff, 460);
  readonly ring = new Pool(new THREE.RingGeometry(0.84, 1, 48).rotateX(-Math.PI / 2), fxMaterials.fade, 40, true, 3);
  readonly halo = new Pool(new THREE.RingGeometry(0.88, 1, 40), fxMaterials.halo, 24, true, 4);
  readonly beam = new Pool(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), fxMaterials.fade, 48, true, 4);
  readonly glow = new Pool(this.plane, fxMaterials.glow, 150, true, 5);
  readonly all = [this.gun, this.orb, this.puff, this.ring, this.halo, this.beam, this.glow];
  private readonly q = new THREE.Quaternion(); private readonly d = new THREE.Vector3(); private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private face = new THREE.Quaternion();
  constructor(private readonly calm: boolean) {}

  private spark(x: number, y: number, z: number, r: number, color: string, a = 1) { this.glow.put(x, y, z, r * 2, r * 2, 1, color, { q: this.face, a }); }
  private along(dx: number, dy: number, dz: number) { return this.q.setFromUnitVectors(FWD, this.d.set(dx, dy, dz).normalize()); }

  draw(sim: ToyTownSim, b: Battle, camera: THREE.Camera) {
    const t = sim.time, e = sim.encounter!, target = b.target;
    this.face = camera.quaternion;
    for (const f of b.fighters) {
      const d = Math.hypot(target.x - f.x, target.z - f.z), pitch = -Math.atan2(target.y - f.y, d), lit = e.specialReady ? 0.35 + 0.25 * S(t * 4) : b.charge;
      const ax = S(f.aim) * Math.cos(pitch), ay = -S(pitch), az = Math.cos(f.aim) * Math.cos(pitch);
      if (f.mount) {
        const back = f.kick * 0.22, big = 1.25 + b.charge * 0.35 + f.kick * 0.12;
        this.gun.put(f.x - ax * back, f.y, f.z - az * back, big, big, big, f.arm.color, { q: this.q.setFromEuler(this.e.set(pitch, f.aim, 0)) });
      }
      const mx = f.x + ax * 1.4, my = f.y + ay * 1.4, mz = f.z + az * 1.4;
      // 撃った瞬間の、砲口の光
      if (f.kick > 0.45) this.spark(mx, my, mz, 0.5 + f.kick * 0.9, f.arm.color, (f.kick - 0.45) * 1.8);
      // 必殺技：光の粒が砲口へ吸いこまれる
      if (lit > 0.02) {
        this.spark(mx, my, mz, 0.4 + lit * 1.5, f.arm.color, 0.4 + lit * 0.6);
        if (b.charge > 0.02) for (let i = 0; i < 4; i++) { const u = (t * 1.5 + i / 4) % 1, r = (1 - u) * 1.9, a = i * 1.57 + t * 3; this.orb.put(mx + Math.cos(a) * r, my + S(a * 1.3) * r * 0.8, mz + S(a) * r, 0.13 * b.charge, 0.13 * b.charge, 0.13 * b.charge, f.arm.color); }
      }
    }
    if (b.core > 0.01) {
      const r = 0.5 + b.core * 2.9 + S(t * 24) * 0.08, c = MAP.boss.battle.finale.color;
      this.spark(target.x, target.y, target.z, r * 1.9, c, 0.9);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t * 5, h = S(i * 2.1 + t * 3); this.orb.put(target.x + Math.cos(a) * r, target.y + h * r * 0.7, target.z + S(a) * r, 0.2, 0.2, 0.2, i % 2 ? '#ffffff' : c); }
      this.halo.put(target.x, target.y, target.z, r * 1.3, r * 1.3, 1, c, { q: this.face, a: 0.8 });
    }
    for (const s of b.shots) if (s.t > 0) this.shot(s, t);
    for (const x of b.blasts) if (x.t < x.life) this.blast(x);
    this.sweat(e.power, t, sim);
  }

  /** 弱ってくると、頭から汗がとぶ */
  private sweat(power: number, t: number, sim: ToyTownSim) {
    const e = sim.encounter!, b = e.boss;
    if (power < 0.55 || b.act === 'walk' || e.surrendered) return;
    const n = power > 0.78 ? 6 : 3, top = b.y + MAP.boss.battle.body.head, r = MAP.boss.battle.body.r * 0.62;
    for (let i = 0; i < n; i++) {
      const u = (t * 0.9 + i / n) % 1, a = i * 2.4 + b.heading + Math.floor(t * 0.9 + i / n) * 1.3, d = r + u * 1.4, k = 0.17 * (1 - u * 0.5);
      this.orb.put(b.x + S(a) * d, top - 0.7 + u * 1.5 - u * u * 2.8, b.z + Math.cos(a) * d, k, k * 1.5, k, '#7fd6ff');
    }
  }

  private shot(s: Shot, time: number) {
    const { from: a, to: b } = s, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz) || 1, u = clamp01(s.t / s.reach), big = ([1.3, 1.95, 2.5] as const)[s.might];
    const at = (k: number) => [a.x + dx * k, a.y + dy * k + s.arc * 4 * k * (1 - k), a.z + dz * k] as const;
    if (s.weapon === 'beam') {
      const left = clamp01((s.life - s.t) / 0.16), w = 0.15 * big * left * (1 + S(time * 40) * 0.12), L = len * u, q = this.along(dx, dy, dz);
      this.beam.put(a.x, a.y, a.z, w * 2.5, w * 2.5, L, s.color, { q, a: 0.5 }); this.beam.put(a.x, a.y, a.z, w * 1.5, w * 1.5, L, s.color, { q, a: 0.75 }); this.beam.put(a.x, a.y, a.z, w * 0.75, w * 0.75, L, '#ffffff', { q, a: 1 });
      const p = at(u); this.spark(p[0], p[1], p[2], 1.1 * big * left, s.color, 0.9);
      for (let i = 0; i < 5; i++) { const k = (time * 2.6 + i / 5) % 1; if (k < u) { const r = at(k), c = time * 12 + i * 2; this.orb.put(r[0] + Math.cos(c) * w * 3, r[1] + S(c) * w * 3, r[2], 0.1 * big * left, 0.1 * big * left, 0.1 * big * left, '#ffffff'); } }
      return;
    }
    if (s.weapon === 'water') {
      const tail = clamp01((s.t - (s.life - s.reach * 0.8)) / (s.reach * 0.8)), n = s.might === 2 ? 14 : 20;
      for (let i = 0; i < n; i++) {
        const k = (i / n + time * 1.9) % 1;
        if (k > u || k < tail) continue;
        const p = at(k), r = (0.17 + k * 0.17) * big;
        this.orb.put(p[0], p[1], p[2], r, r, r, i % 3 ? s.color : '#f2fcff');
      }
      if (u >= 1) { const p = at(1); this.spark(p[0], p[1], p[2], 1 * big, '#d9f7ff', 0.8 * (1 - tail)); }
      return;
    }
    if (u >= 1) return;
    const p = at(u);
    if (s.weapon === 'orb') { this.orbShot(s, p, u, time); return; }
    if (s.weapon === 'bolt') {
      const q = this.along(dx, dy, dz);
      this.orb.put(p[0], p[1], p[2], 0.15 * big, 0.15 * big, 0.5 * big, '#ffffff', { q }); this.spark(p[0], p[1], p[2], 0.62 * big, s.color, 0.95);
      for (let i = 1; i < 5; i++) { const k = u - i * 0.035; if (k > 0) { const r = at(k), w = 0.15 * big * (1 - i / 5); this.orb.put(r[0], r[1], r[2], w, w, w * 2, s.color, { q }); } }
      return;
    }
    // エネルギー弾：白い芯と色つきの光、うしろに粒の尾
    const r = 0.32 * big * (1 + S(time * 30) * 0.08);
    this.orb.put(p[0], p[1], p[2], r, r, r, '#fffbe6'); this.spark(p[0], p[1], p[2], r * 3.4, s.color, 1);
    for (let i = 1; i < 8; i++) { const k = u - i * 0.03; if (k > 0) { const v = at(k), w = r * 0.85 * (1 - i / 8); this.orb.put(v[0], v[1], v[2], w, w, w, s.color); } }
  }
  private orbShot(s: Shot, p: readonly [number, number, number], u: number, time: number) {
    const [x, y, z] = p;
    if (s.look === 'twister') {
      // 地面をすべる、つむじ風
      const base = Math.min(s.to.y, y), grow = smooth(u * 4);
      for (let i = 0; i < 9; i++) { const h = i / 8, r = (0.35 + h * 1.15) * grow, w = time * 9 - h * 3; this.ring.put(x + Math.cos(w) * 0.22 * h, base + h * 3.1 * grow, z + S(w) * 0.22 * h, r, 1, r, i % 2 ? '#ffffff' : '#a9d8ea', { a: 0.85 }); }
      for (let i = 0; i < 8; i++) { const w = time * 11 + i * 0.8, h = i / 8; this.orb.put(x + Math.cos(w) * (0.5 + h * 1.1), base + h * 3, z + S(w) * (0.5 + h * 1.1), 0.12, 0.12, 0.12, i % 2 ? '#8fcf7a' : '#ffffff'); }
      return;
    }
    const spin = this.q.setFromEuler(this.e.set(time * 9, time * 5, 0));
    if (s.look === 'rock') { this.puff.put(x, y, z, 0.62, 0.52, 0.56, '#a97f58', { q: spin }); this.puff.put(x + 0.2, y + 0.18, z, 0.36, 0.32, 0.36, '#c79a6e'); }
    else if (s.look === 'bubble') { this.orb.put(x, y, z, 0.5, 0.5 + S(time * 14) * 0.06, 0.5, '#6cc9f5'); this.orb.put(x - 0.14, y + 0.2, z + 0.2, 0.2, 0.2, 0.2, '#ffffff'); this.spark(x, y, z, 1.1, '#bdeeff', 0.7); }
    else { this.orb.put(x, y, z, 0.42, 0.42, 0.42, '#fff1b0'); this.spark(x, y, z, 1.35, '#ff9a2e', 1); }
    for (let i = 1; i < 6; i++) { const k = u - i * 0.04; if (k <= 0) break; const q = [s.from.x + (s.to.x - s.from.x) * k, s.from.y + (s.to.y - s.from.y) * k + s.arc * 4 * k * (1 - k), s.from.z + (s.to.z - s.from.z) * k] as const, w = 0.34 * (1 - i / 6); if (s.look === 'fire') this.orb.put(q[0], q[1], q[2], w, w, w, i < 3 ? '#ffc23d' : '#ff8a3c'); else this.puff.put(q[0], q[1], q[2], w, w, w, s.look === 'bubble' ? '#d6f3ff' : '#e3cfae'); }
  }

  private blast(b: Blast) {
    const big = b.might === 2, R = SIZE[b.might], t = b.t, out = 1 - Math.pow(1 - clamp01(t / (big ? 0.55 : 0.28)), 3), less = this.calm ? 0.5 : 1;
    if (b.ring) for (let i = 0; i < (big ? 3 : 1); i++) {
      const k = clamp01((t - i * 0.16) / (big ? 1 : 0.8)), r = b.ring * (1 - (1 - k) ** 2);
      if (k > 0 && k < 1) { this.ring.put(b.x, b.floor + 0.3 + i * 0.05, b.z, r, 1, r, b.kind === 'water' ? '#e8faff' : i ? b.color : '#fff6d8', { a: (1 - k) * 0.95 }); this.ring.put(b.x, b.floor + 0.26, b.z, r * 0.86, 1, r * 0.86, b.color, { a: (1 - k) * 0.6 }); }
    }
    if (b.kind === 'dust') {
      const n = 16, k = clamp01(t / b.life), r = b.ring * (1 - (1 - k) ** 2) * 0.92;
      for (let i = 0; i < n; i++) { const a = (i + noise(b.seed, i)) / n * TAU, w = (0.28 + noise(b.seed, i + 40) * 0.3) * S(k * Math.PI) * 1.4; this.puff.put(b.x + Math.cos(a) * r, b.floor + 0.3 + k * 0.6, b.z + S(a) * r, w, w, w, '#f0e2c8'); }
      return;
    }
    if (b.kind === 'water') {
      const n = Math.round((big ? 80 : b.might ? 20 : 11) * less);
      for (let i = 0; i < n; i++) {
        const a = noise(b.seed, i) * TAU, v = R * (0.7 + noise(b.seed, i + 30) * (big ? 1.5 : 1.7)), vy = R * (big ? 1.4 + noise(b.seed, i + 60) * 2.2 : 1.8 + noise(b.seed, i + 60) * 2), g = big ? 9 : 7 * Math.max(1, R), y = b.y + vy * t - g * t * t / 2, w = (big ? 0.5 : 0.2 + b.might * 0.07) * (0.5 + noise(b.seed, i + 90)) * (1 - clamp01(t / b.life) * 0.8);
        if (y > b.floor) this.orb.put(b.x + Math.cos(a) * v * t, y, b.z + S(a) * v * t, w, w * 1.25, w, (['#5cc8f7', '#a6e6ff', '#ffffff'] as const)[i % 3]!);
      }
      const m = big ? 16 : 5, k = clamp01(t / (b.life * 0.7)); if (k < 1) for (let i = 0; i < m; i++) { const a = i / m * TAU + b.seed, w = R * 0.4 * S(Math.sqrt(k) * Math.PI); this.puff.put(b.x + Math.cos(a) * R * out * 0.8, b.y + S(i * 2.4) * R * 0.3 + k * 0.8, b.z + S(a) * R * out * 0.8, w, w, w, '#e4f7ff', { hot: 1.15 }); }
      if (t < 0.16) this.spark(b.x, b.y, b.z, R * 1.8, '#c9f3ff', 1 - t / 0.16);
      return;
    }
    // 火の玉：白 → 黄 → だいだい → けむり。丸いかたまりがふくらんで、上へほどける
    const flash = big ? 0.4 : 0.15;
    if (t < flash) this.spark(b.x, b.y, b.z, R * (big ? 2.4 : 2.1) * (0.7 + t / flash * 0.5), '#fff3b8', 1 - t / flash);
    const n = big ? 110 : b.might ? 22 : 12;
    for (let i = 0; i < n; i++) {
      const late = noise(b.seed, i) * (big ? 0.5 : 0.14), k = clamp01((t - late) / ((b.life - late) * (0.65 + noise(b.seed, i + 70) * 0.35)));
      if (k <= 0 || k >= 1) continue;
      const a = noise(b.seed, i + 20) * TAU, h = noise(b.seed, i + 50) * 2 - 0.8, c = Math.sqrt(Math.max(0, 1 - h * h * 0.6)), r = R * out * (0.35 + noise(b.seed, i + 80) * 0.6), rise = k * k * R * (big ? 0.75 : 0.5);
      const w = R * (big ? 0.1 + noise(b.seed, i + 11) ** 2 * 0.24 : 0.22 + noise(b.seed, i + 11) * 0.2) * Math.min(1, k * 9) * (1 - smooth((k - 0.5) / 0.5)), heat = k + noise(b.seed, i + 33) * 0.14;
      this.puff.put(b.x + Math.cos(a) * c * r, Math.max(b.floor + w * 0.4, b.y + h * r * 0.8 + rise), b.z + S(a) * c * r, w, w, w, heat < 0.13 ? '#fff7cf' : heat < 0.26 ? '#ffd84a' : heat < 0.42 ? '#ff9d2e' : heat < 0.54 ? '#f2703a' : heat < 0.7 ? '#b9a59b' : '#d5d2d4', { hot: lerp(2, 1, clamp01(heat / 0.5)) });
    }
    const sparks = Math.round((big ? 44 : 6 + b.might * 6) * less), ks = clamp01(t / (big ? 1.5 : 0.6));
    if (ks < 1) for (let i = 0; i < sparks; i++) {
      const a = noise(b.seed, i + 100) * TAU, h = noise(b.seed, i + 130) * 1.4 - 0.3, d = R * (1 - (1 - ks) ** 2) * (1.3 + noise(b.seed, i + 160) * 1.1), w = (big ? 0.26 : 0.12) * (1 - ks);
      this.orb.put(b.x + Math.cos(a) * d, b.y + h * d - ks * ks * R * 0.3, b.z + S(a) * d, w, w, w, i % 3 ? '#ffe36b' : b.color);
    }
    if (b.might) { const k = clamp01(t / (big ? 0.8 : 0.4)); if (k < 1) this.halo.put(b.x, b.y, b.z, R * (0.6 + out * 1.7), R * (0.6 + out * 1.7), 1, big ? '#fff0b0' : '#ffe9a8', { q: this.face, a: (1 - k) * 0.85 }); }
  }
  flush() { for (const p of this.all) p.flush(); }
  dispose() { for (const p of this.all) p.dispose(); releaseBattleFx(); }
}
const FWD = new THREE.Vector3(0, 0, 1);

function Show() {
  const sim = useSim(), paint = useMemo(() => new Painter(reducedMotion()), []);
  useEffect(() => () => paint.dispose(), [paint]);
  useFrame(({ camera }) => { const b = sim.battle; if (b) paint.draw(sim, b, camera); paint.flush(); });
  return <>{paint.all.map((p, i) => <primitive key={i} object={p.mesh} />)}</>;
}
/** 再戦のあいだだけ置く。ふだんは、描画も計算もしない */
export function BattleLayer() {
  const sim = useSim(), [on, set] = useState(sim.phase === 'BOSS_BATTLE');
  // 「おいかえす」を押した瞬間に引っかからないよう、その前の場面から用意しておく
  useEffect(() => sim.on((e) => { if (e.type === 'phase') set(e.phase === 'BOSS_READY' || e.phase === 'BOSS_BATTLE'); }), [sim]);
  return on || sim.phase === 'BOSS_READY' ? <Show /> : null;
}

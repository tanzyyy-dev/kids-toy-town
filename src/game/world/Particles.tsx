import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { FxKind } from '../sim';
import { clamp01 } from '../../utils/math';
import { particleMaterial } from '../models/materials';
import { reducedMotion, useSim } from './context';

const MAX = 140;
interface Bit { on: boolean; t: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; size: number; rx: number; ry: number; spin: number }

const extrude = (s: THREE.Shape, d = 0.16) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 8 }).center();
function star() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.22 : 0.48; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return extrude(s);
}
function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42); s.bezierCurveTo(-0.7, 0.05, -0.46, 0.52, -0.2, 0.46); s.bezierCurveTo(-0.08, 0.44, 0, 0.32, 0, 0.24);
  s.bezierCurveTo(0, 0.32, 0.08, 0.44, 0.2, 0.46); s.bezierCurveTo(0.46, 0.52, 0.7, 0.05, 0, -0.42);
  return extrude(s);
}
function note() {
  const s = new THREE.Shape();
  s.absarc(-0.14, -0.3, 0.17, 0, Math.PI * 1.75, false); s.lineTo(0, -0.2); s.lineTo(0, 0.42); s.lineTo(0.34, 0.28); s.lineTo(0.34, 0.12); s.lineTo(0.1, 0.22); s.lineTo(0.1, -0.3); s.closePath();
  return extrude(s, 0.1);
}
function zed() {
  const s = new THREE.Shape([[-0.3, 0.36], [0.3, 0.36], [0.3, 0.22], [-0.08, -0.22], [0.3, -0.22], [0.3, -0.36], [-0.3, -0.36], [-0.3, -0.22], [0.08, 0.22], [-0.3, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)));
  return extrude(s, 0.1);
}
const KINDS: Record<FxKind, { geo: () => THREE.BufferGeometry; colors: string[]; faceCamera: boolean }> = {
  star: { geo: star, colors: ['#ffd43b', '#ffe38a', '#ffb347'], faceCamera: true },
  heart: { geo: heart, colors: ['#ff6b8b', '#ff9ec4', '#ff5470'], faceCamera: true },
  note: { geo: note, colors: ['#4dabf7', '#ff8787', '#51cf8a', '#b197fc'], faceCamera: true },
  zzz: { geo: zed, colors: ['#7c9cff', '#9fb6ff'], faceCamera: true },
  puff: { geo: () => new THREE.IcosahedronGeometry(0.4, 2), colors: ['#ffffff', '#f6efe2', '#eef3f8'], faceCamera: false },
  smoke: { geo: () => new THREE.IcosahedronGeometry(0.42, 2), colors: ['#a9afbd', '#bcc1cc', '#989fb0'], faceCamera: false },
  water: { geo: () => new THREE.IcosahedronGeometry(0.12, 1), colors: ['#8fdcff', '#c5efff', '#6ccbf7'], faceCamera: false },
  confetti: { geo: () => new THREE.BoxGeometry(0.24, 0.03, 0.16), colors: ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#ff9ec4', '#b197fc'], faceCamera: false },
  leaf: { geo: () => new THREE.SphereGeometry(0.15, 8, 5).scale(1, 0.25, 0.6), colors: ['#69c96a', '#8fdf7c', '#4fb35a'], faceCamera: false },
};

export function Particles() {
  const sim = useSim();
  const names = useMemo(() => Object.keys(KINDS) as FxKind[], []);
  const geos = useMemo(() => Object.fromEntries(names.map((n) => [n, KINDS[n].geo()])) as Record<FxKind, THREE.BufferGeometry>, [names]);
  const meshes = useRef<Partial<Record<FxKind, THREE.InstancedMesh | null>>>({});
  const pools = useRef(Object.fromEntries(names.map((n) => [n, { next: 0, live: 0, bits: Array.from({ length: MAX }, (): Bit => ({ on: false, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, size: 1, rx: 0, ry: 0, spin: 0 })) }])) as Record<FxKind, { next: number; live: number; bits: Bit[] }>);
  const calm = useMemo(reducedMotion, []);
  const T = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), c: new THREE.Color() }), []);

  useEffect(() => sim.on((e) => {
    if (e.type !== 'fx') return;
    const pool = pools.current[e.kind], mesh = meshes.current[e.kind];
    if (!mesh) return;
    const n = calm ? Math.ceil(e.n / 3) : e.n;
    for (let i = 0; i < n; i++) {
      const k = pool.next++ % MAX, b = pool.bits[k]!;
      const r = Math.random, a = r() * Math.PI * 2;
      Object.assign(b, { on: true, t: 0, x: e.x, y: e.y, z: e.z, rx: r() * 6, ry: r() * 6, spin: (r() - 0.5) * 6, size: 0.8 + r() * 0.5 });
      if (e.kind === 'water' && e.tx !== undefined) {
        // 放物線で、目標の花だんに落とす
        b.life = 0.85 + r() * 0.15; b.g = 9;
        b.vx = (e.tx - e.x + (r() - 0.5) * 1.1) / b.life; b.vz = (e.tz! - e.z + (r() - 0.5) * 1.1) / b.life;
        b.vy = (0.3 - e.y + 0.5 * b.g * b.life * b.life) / b.life;
      } else if (e.kind === 'puff') {
        b.life = 0.7 + r() * 0.4; b.g = -0.4; const v = 1 + r() * 1.6; b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = 0.6 + r();
      } else if (e.kind === 'smoke') {
        b.life = 2 + r() * 0.6; b.g = 0; b.vx = 0.35; b.vz = -0.1; b.vy = 0.9 + r() * 0.3;
      } else if (e.kind === 'zzz') {
        b.life = 2.2; b.g = 0; b.t = -i * 0.45; b.vx = 0.35; b.vz = 0.1; b.vy = 1; b.size = 0.8 + i * 0.22;
      } else {
        const v = e.kind === 'confetti' ? 2.2 : 1.5;
        b.life = e.kind === 'confetti' ? 1.8 + r() * 0.8 : 1.1 + r() * 0.5;
        b.g = e.kind === 'confetti' || e.kind === 'leaf' ? 5 : 1.6;
        b.vx = Math.cos(a) * v * (0.4 + r()); b.vz = Math.sin(a) * v * (0.4 + r()); b.vy = (e.kind === 'leaf' ? 1.5 : 2.6) + r() * 1.8;
      }
      mesh.setColorAt(k, T.c.set(KINDS[e.kind].colors[k % KINDS[e.kind].colors.length]!));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    pool.live = 4;
  }), [sim, calm, T]);

  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.1);
    for (const n of names) {
      const pool = pools.current[n], mesh = meshes.current[n];
      if (!mesh) continue;
      mesh.visible = pool.live > 0;
      if (pool.live <= 0) continue;
      pool.live -= dt;
      pool.bits.forEach((b, i) => {
        if (b.on) {
          b.t += dt;
          if (b.t > b.life) b.on = false;
          if (b.t > 0) { b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; }
        }
        const u = clamp01(b.t / b.life);
        const grow = n === 'puff' || n === 'smoke' ? 0.5 + u * 1.2 : 1;
        const s = b.on && b.t > 0 ? b.size * grow * Math.min(1, u * 8) * (1 - Math.max(0, u - 0.6) / 0.4) : 0;
        if (KINDS[n].faceCamera) { T.q.copy(camera.quaternion); T.q.multiply(_roll(T.e, Math.sin(b.t * 3 + b.rx) * 0.3)); }
        else T.q.setFromEuler(T.e.set(b.rx + b.t * b.spin, b.ry + b.t * b.spin, 0));
        T.m.compose(T.p.set(b.x, Math.max(0.1, b.y), b.z), T.q, T.s.setScalar(Math.max(s, 0)));
        mesh.setMatrixAt(i, T.m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return <>{names.map((n) => <instancedMesh key={n} ref={(m) => { meshes.current[n] = m; }} args={[geos[n], particleMaterial, MAX]} frustumCulled={false} visible={false} />)}</>;
}
const q = new THREE.Quaternion();
function _roll(e: THREE.Euler, a: number) { return q.setFromEuler(e.set(0, 0, a)); }

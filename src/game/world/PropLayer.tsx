import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TREES } from '../config/layout';
import { clockHand, clockModel, houseModel, lampModel, shopModel, SIGNAL_LAMPS, signalModel, signModel } from '../models/buildings';
import { plastic } from '../models/materials';
import { fixMarker, treeModel } from '../models/scenery';
import type { Prop } from '../systems/repair/props';
import { clamp01, easeOutBack, easeOutBounce, smooth } from '../../utils/math';
import { useSim } from './context';

const HALF: Record<Prop['kind'], number> = { house: 1.45, shop: 2.75, clock: 1, tree: 0.12, signal: 0.15, lamp: 0.12, sign: 0.3 };
const LAMP_COLORS = { green: ['#2df59a', '#35695c'], yellow: ['#ffd21f', '#75673f'], red: ['#ff4a40', '#7a424c'] } as const;
const UP = new THREE.Vector3(0, 1, 0);
const tmp = { axis: new THREE.Vector3(), e: new THREE.Vector3(), re: new THREE.Vector3(), q: new THREE.Quaternion(), h: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), m: new THREE.Matrix4(), l: new THREE.Matrix4() };

/** 0: 立っている … 1: 倒れきった */
function tilt(p: Prop, work: number): number {
  if (p.state === 'standing') return 0;
  if (p.state === 'falling') { const t = clamp01(p.t / 1.1); return t < 0.35 ? -0.05 * Math.sin((t / 0.35) * Math.PI) : easeOutBounce((t - 0.35) / 0.65); }
  if (p.state === 'repairing') return 1 - smooth((p.t / work - 0.25) / 0.6);
  return 1;
}

/** 倒れるものの行列。倒れる側の底のふちを軸に回す */
function propMatrix(p: Prop, work: number, sway: number, scale: number, out: THREE.Matrix4) {
  const t = tilt(p, work);
  const fx = Math.sin(p.fall), fz = Math.cos(p.fall);
  const angle = t * (Math.PI / 2) * 0.97 + Math.sin(p.wiggle * 16) * p.wiggle * 0.07 + sway;
  tmp.q.setFromAxisAngle(tmp.axis.set(fz, 0, -fx), angle);
  tmp.e.set(fx, 0, fz).multiplyScalar(angle >= 0 ? HALF[p.kind] : -HALF[p.kind]);
  tmp.re.copy(tmp.e).applyQuaternion(tmp.q);
  const lift = p.state === 'repairing' ? Math.sin(clamp01((p.t / work - 0.2) / 0.7) * Math.PI) * 0.7 : 0;
  tmp.p.set(p.x, 0.06 + lift, p.z).add(tmp.e).sub(tmp.re);
  tmp.q.multiply(tmp.h.setFromAxisAngle(UP, p.heading));
  const sq = 1 + Math.sin(p.wiggle * 12) * p.wiggle * 0.06;
  out.compose(tmp.p, tmp.q, tmp.s.set(scale, scale * sq, scale));
}

const geometryOf = (p: Prop): THREE.BufferGeometry => {
  switch (p.kind) {
    case 'house': return houseModel(p.variant ?? 0);
    case 'shop': return shopModel();
    case 'clock': return clockModel();
    case 'lamp': return lampModel();
    case 'sign': return signModel();
    case 'signal': return signalModel();
    case 'tree': return treeModel((p.variant ?? 0) as 0 | 1);
  }
};

export function PropLayer() {
  const sim = useSim();
  const props = useMemo(() => [...sim.props.props.values()], [sim]);
  const solid = useMemo(() => props.filter((p) => p.kind !== 'tree'), [props]);
  const signals = useMemo(() => props.filter((p) => p.kind === 'signal'), [props]);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const lamps = useRef<THREE.InstancedMesh>(null);
  const hands = useRef<(THREE.Mesh | null)[]>([]);
  const lampGeo = useMemo(() => new THREE.SphereGeometry(0.205, 12, 8).scale(1, 1, 1.5), []);
  const lampMat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  const color = useMemo(() => new THREE.Color(), []);
  const markers = useRef<(THREE.Mesh | null)[]>([]);
  const settled = useRef(new Set<string>());

  // 木は2種類のインスタンスにまとめる。前半が倒れる木、後半が飾り
  const trees = useMemo(() => ([0, 1] as const).map((type) => ({
    type,
    tippable: props.filter((p) => p.kind === 'tree' && (p.variant ?? 0) === type),
    fixed: TREES.filter((t) => t[3] === type).map(([x, z, s], i) => ({
      scale: s, phase: i * 1.7,
      prop: { id: '', kind: 'tree', x, z, heading: i * 2.1, fall: i * 0.7, state: 'standing', t: 0, wiggle: 0 } satisfies Prop,
    })),
  })), [props]);
  const treeRefs = useRef<(THREE.InstancedMesh | null)[]>([]);

  useLayoutEffect(() => { settled.current.clear(); }, [sim]);

  useFrame(({ camera }) => {
    const work = sim.props.workDuration;
    const M = tmp.m;
    solid.forEach((p, i) => {
      const mesh = refs.current[i];
      if (!mesh) return;
      const still = p.state === 'standing' && p.wiggle === 0;
      if (still && settled.current.has(p.id)) return;
      if (still) settled.current.add(p.id); else settled.current.delete(p.id);
      propMatrix(p, work, 0, 1, mesh.matrix);
      mesh.matrixWorldNeedsUpdate = true;
    });
    for (const t of trees) {
      const im = treeRefs.current[t.type];
      if (!im) continue;
      let n = 0;
      for (const p of t.tippable) { propMatrix(p, work, Math.sin(sim.time * 1.1 + p.x) * 0.022, 1.02, M); im.setMatrixAt(n++, M); }
      for (const f of t.fixed) { propMatrix(f.prop, work, Math.sin(sim.time * 1.1 + f.phase + f.prop.x * 0.3) * 0.028, f.scale, M); im.setMatrixAt(n++, M); }
      im.instanceMatrix.needsUpdate = true;
    }
    const L = lamps.current;
    if (L) {
      let n = 0;
      for (const p of signals) {
        propMatrix(p, work, 0, 1, M);
        const ctl = sim.traffic.signals.get(p.node!)!;
        const now = ctl.lampFor(p.from!);
        (['green', 'yellow', 'red'] as const).forEach((c, i) => {
          // 青信号が下、赤信号が上
          tmp.l.makeTranslation(0, SIGNAL_LAMPS[2 - i]!, 0);
          L.setMatrixAt(n, tmp.l.premultiply(M));
          L.setColorAt(n, color.set(LAMP_COLORS[c][ctl.working && now === c ? 0 : 1]));
          n++;
        });
      }
      L.instanceMatrix.needsUpdate = true;
      if (L.instanceColor) L.instanceColor.needsUpdate = true;
    }
    // 直せるものの上で、目印がぽよぽよ弾む
    const fallen = props.filter((p) => p.state === 'fallen' && p.t > 0.4);
    markers.current.forEach((mk, i) => {
      const p = fallen[i];
      if (!mk) return;
      mk.visible = !!p;
      if (!p) return;
      mk.position.set(p.x + Math.sin(p.fall) * 1.7, 3 + Math.abs(Math.sin(sim.time * 3 + i)) * 0.5, p.z + Math.cos(p.fall) * 1.7);
      mk.quaternion.copy(camera.quaternion);
      mk.scale.setScalar(1.1 * easeOutBack(clamp01((p.t - 0.4) * 2)));
    });
    const a = sim.time * 0.25;
    hands.current.forEach((h, i) => { if (h) h.rotation.z = -(i % 2 ? a : a / 12 + 1); });
  });

  return (
    <>
      {solid.map((p, i) => (
        <mesh key={p.id} ref={(m) => { refs.current[i] = m; settled.current.delete(p.id); }} geometry={geometryOf(p)} material={plastic} matrixAutoUpdate={false} castShadow receiveShadow={p.kind === 'house' || p.kind === 'shop'}>
          {p.kind === 'clock' && [0, 1, 2, 3].map((n) => (
            <group key={n} position={n < 2 ? [0, 4.5, 0.96 + (n % 2) * 0.03] : [0.96 + (n % 2) * 0.03, 4.5, 0]} rotation={[0, n < 2 ? 0 : Math.PI / 2, 0]}>
              <mesh ref={(m) => { hands.current[n] = m; }} geometry={clockHand(n % 2 === 1)} material={plastic} />
            </group>
          ))}
        </mesh>
      ))}
      {trees.map((t) => (
        <instancedMesh key={t.type} ref={(m) => { treeRefs.current[t.type] = m; }} args={[treeModel(t.type), plastic, t.tippable.length + t.fixed.length]} castShadow receiveShadow frustumCulled={false} />
      ))}
      {[0, 1, 2, 3].map((i) => <mesh key={i} ref={(m) => { markers.current[i] = m; }} geometry={fixMarker()} material={plastic} visible={false} />)}
      <instancedMesh ref={lamps} args={[lampGeo, lampMat, signals.length * 3]} frustumCulled={false} />
    </>
  );
}

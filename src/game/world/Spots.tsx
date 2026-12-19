import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import { groundY } from '../config/layout';
import type { IncidentKind } from '../maps/types';
import { smooth } from '../../utils/math';
import { SOLID } from './Common';
import { useSim } from './context';

/** 地面に現れる物（落とし物・落ちてきた岩・動けなくなった人）。片づくと、すうっと小さくなる。live は、ぴょこぴょこ動く生きもの */
export function Spots({ models, live: alive = [] }: { models: Partial<Record<IncidentKind, THREE.BufferGeometry>>; live?: readonly IncidentKind[] }) {
  const sim = useSim(), refs = useRef<(THREE.Mesh | null)[]>([]), first = Object.values(models)[0]!, S = Math.sin;
  useFrame(() => sim.floats.forEach((f, n) => {
    const m = refs.current[n], at = sim.spots[n]!, geo = f.kind && models[f.kind];
    if (!m) return;
    m.visible = !!geo && f.k > 0.02;
    if (!geo || !m.visible) return;
    const live = alive.includes(f.kind!), t = sim.time * 3 + n;
    m.geometry = geo; m.position.set(at[0], 0.1 + groundY(at[0], at[1]) + (live ? Math.max(0, S(t * 2)) * 0.16 : 0), at[1]); m.rotation.y = n * 1.7 + (live ? S(t * 0.4) * 0.5 : 0); m.scale.setScalar(Math.max(0.02, smooth(f.k)) * (live ? 1.15 : 1));
  }));
  return <>{sim.floats.map((_, i) => <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={first} {...SOLID} visible={false} />)}</>;
}

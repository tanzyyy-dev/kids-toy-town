import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import { groundY } from '../config/layout';
import { MAP } from '../maps';
import { SOLID } from './Common';
import { useSim } from './context';
import { VIEW } from './mapView';

/** 「おてつだい」の場所。仕事が進むと、はじめの荷物が減って、できあがりが育つ */
export function Jobs() {
  const sim = useSim(), before = useRef<(THREE.Mesh | null)[]>([]), after = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => sim.jobs.forEach((j, n) => {
    const [x, z] = MAP.jobs[n]!.at, sea = !!sim.sea?.inWater(x, z), y = sea ? MAP.sea!.y + Math.sin(sim.time * 1.6) * 0.06 : 0.1 + groundY(x, z);
    ([[before.current[n], j.before], [after.current[n], j.after]] as const).forEach(([m, k]) => {
      if (!m) return;
      m.visible = k > 0.02; m.position.set(x, y, z); m.scale.setScalar(Math.max(0.02, k));
      if (sea) m.rotation.y = Math.sin(sim.time * 0.3) * 0.2;
    });
  }));
  return <>{MAP.jobs.map((j, n) => { const L = VIEW.jobs[j.kind]!; return <group key={n}><mesh ref={(m) => { before.current[n] = m; }} geometry={L.before()} {...SOLID} visible={false} /><mesh ref={(m) => { after.current[n] = m; }} geometry={L.after()} {...SOLID} visible={false} /></group>; })}</>;
}

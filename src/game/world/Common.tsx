import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { groundY } from '../config/layout';
import { blobMaterial, nightUniform, plastic } from '../models/materials';
import { tableToys } from '../models/scenery';
import { useSim } from './context';
import { view } from './Stage';

/** どのマップの景色でも使う、つやのある物の設定 */
export const SOLID = { material: plastic, castShadow: true, receiveShadow: true } as const;

/** 街に加わったもの（ボスを追い返したお祝い）が変わったときだけ再描画する */
export function useGifts(): ReadonlySet<string> {
  const sim = useSim();
  const [set, update] = useState<ReadonlySet<string>>(() => new Set(sim.gifts));
  useEffect(() => { update(new Set(sim.gifts)); return sim.on((e) => { if (e.type === 'structure') update(new Set(sim.gifts)); }); }, [sim]);
  return set;
}

/** 夜だけ、街灯の足もとがほんのり明るくなる */
function LampPools() {
  const sim = useSim();
  const ref = useRef<THREE.InstancedMesh>(null);
  const lamps = useMemo(() => [...sim.props.props.values()].filter((p) => p.kind === 'lamp'), [sim]);
  const geo = useMemo(() => new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), []);
  const mat = useMemo(() => { const m = blobMaterial().clone(); m.color.set('#ffca6b'); m.blending = THREE.AdditiveBlending; m.opacity = 0; return m; }, []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    const im = ref.current!;
    im.visible = nightUniform.value > 0.05;
    if (!im.visible) return;
    mat.opacity = nightUniform.value * 0.75;
    lamps.forEach((p, i) => {
      const s = p.state === 'standing' ? 1 : 0.001;
      im.setMatrixAt(i, m4.makeScale(s, 1, s).setPosition(p.x + Math.sin(p.heading) * 0.8, 0.15 + groundY(p.x, p.z), p.z + Math.cos(p.heading) * 0.8));
    });
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, lamps.length]} frustumCulled={false} renderOrder={2} />;
}
/** 地面と、机の上のおもちゃ。街灯の明かり */
export function Ground({ geo }: { geo: THREE.BufferGeometry }) {
  const bDef = view.buildDef;
  const extDir = !bDef ? 'none' : bDef.site.offset[1] < -20 ? 'north' : 'east';
  return <><mesh geometry={geo} material={plastic} receiveShadow /><mesh geometry={tableToys(extDir)} material={plastic} /><LampPools /></>;
}

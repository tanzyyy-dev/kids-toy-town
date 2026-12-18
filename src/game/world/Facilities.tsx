import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BALANCE } from '../config/balance';
import { toyModel } from '../models/animals';
import { towerCraneModel } from '../models/buildings';
import { facilityModel, haltModel, lotModel, scaffoldModel } from '../models/facilities';
import { plastic } from '../models/materials';
import { heliModel } from '../models/vehicles';
import type { Facility } from '../systems/facilities/facilities';
import type { Helicopter } from '../systems/facilities/helicopter';
import { clamp01, easeOutBack, smooth } from '../../utils/math';
import { useSim } from './context';

const S = { material: plastic, castShadow: true, receiveShadow: true } as const;

function FacilityView({ f }: { f: Facility }) {
  const sim = useSim();
  const now = useRef<THREE.Mesh>(null), scaffold = useRef<THREE.Mesh>(null), halt = useRef<THREE.Mesh>(null), jib = useRef<THREE.Group>(null), load = useRef<THREE.Group>(null);
  const model = (n: number) => (n ? facilityModel(f.def.id, n) : lotModel(f.def.id, f.def.color));
  useFrame(() => {
    const m = now.current!, T = BALANCE.facilities.buildTime, u = f.build / T, h = f.hop;
    // 足場が立つ → 中で前の建物が新しい建物に変わる → ぽよんと完成
    const done = u >= 0.62, k = done ? clamp01((f.build - T * 0.62) / 0.9) : 1 - smooth((u - 0.3) / 0.3) * 0.94;
    m.geometry = model(done ? f.level : f.from);
    const y = done ? (f.build > T + 1 ? 1 : easeOutBack(k)) : Math.max(0.06, k);
    m.scale.set(1 - Math.sin(h * 9) * h * 0.03, y * (1 + Math.sin(h * 9) * h * 0.06), 1 - Math.sin(h * 9) * h * 0.03);
    const s = scaffold.current!;
    s.visible = u < 1; if (s.visible) s.scale.set(1, Math.max(0.01, smooth(u / 0.22) * (1 - smooth((u - 0.8) / 0.2))), 1);
    halt.current!.visible = f.halted;
    if (jib.current) {
      const t = sim.time; jib.current.rotation.y = 0.5 + Math.sin(t * 0.2) * 1.15;
      load.current!.position.set(0, -1.4 - Math.sin(t * 0.4) * 0.6, 3.4 + Math.sin(t * 0.27 + 1) * 1.2);
    }
  });
  const crane = f.def.id === 'works' && f.level >= 3 && f.build >= BALANCE.facilities.buildTime, cr = crane ? towerCraneModel() : null;
  return (
    <group position={[f.def.x, 0.06, f.def.z]}>
      <mesh ref={now} geometry={model(f.level)} {...S} />
      <mesh ref={scaffold} geometry={scaffoldModel()} visible={false} {...S} />
      <mesh ref={halt} geometry={haltModel()} position={[0, 0, 1.9]} visible={false} {...S} />
      {cr && (
        <group position={[3.4, 0, -2.2]} scale={0.8}>
          <mesh geometry={cr.mast} {...S} />
          <group ref={jib} position={[0, 7.5, 0]}><mesh geometry={cr.jib} {...S} /><group ref={load}><mesh geometry={cr.load} {...S} /></group></group>
        </group>
      )}
    </group>
  );
}

function HeliView({ h }: { h: Helicopter }) {
  const sim = useSim(), m = heliModel(h.color);
  const g = useRef<THREE.Group>(null), rotor = useRef<THREE.Mesh>(null), tail = useRef<THREE.Mesh>(null), load = useRef<THREE.Group>(null), toy = useRef<THREE.Mesh>(null), basket = useRef<THREE.Mesh>(null);
  useFrame(() => {
    g.current!.position.set(h.x, h.y + Math.sin(sim.time * 2.4) * 0.08 * h.spin, h.z);
    g.current!.rotation.set(h.tilt, h.heading, Math.sin(sim.time * 1.7) * 0.03 * h.spin, 'YXZ');
    rotor.current!.rotation.y = h.rotor; tail.current!.rotation.x = h.rotor * 1.3;
    const u = sim.facilities.units.find((x) => x.heli === h), i = u?.incident ? sim.incidents.all.get(u.incident) : null;
    const pet = i?.kind === 'animal', lift = !!i && (i.kind === 'rooftop' || i.kind === 'rescue');
    load.current!.visible = pet || (lift && h.mode === 'work');
    toy.current!.visible = pet; basket.current!.visible = !pet;
    if (pet && sim.animal) toy.current!.geometry = toyModel(sim.animal.kind);
    load.current!.rotation.x = -h.tilt + Math.sin(sim.time * 2) * 0.1;
    load.current!.scale.y = lift ? 1.1 + Math.sin((i?.progress ?? 0) * Math.PI) * 0.8 : 1;
  });
  return (
    <group ref={g}>
      <mesh geometry={m.body} {...S} />
      <mesh ref={rotor} geometry={m.rotor} position={[0, 1.88, 0]} {...S} />
      <mesh ref={tail} geometry={m.tail} position={[0.1, 1.4, -1.95]} material={plastic} />
      <group ref={load} visible={false} position={[0, 0.2, 0]}>
        <mesh position={[0, -0.75, 0]}><cylinderGeometry args={[0.025, 0.025, 1.5, 5]} /><meshStandardMaterial color="#5b6478" /></mesh>
        <mesh ref={toy} geometry={toyModel('cat')} position={[0, -2, 0]} material={plastic} castShadow />
        <mesh ref={basket} position={[0, -1.65, 0]} castShadow><cylinderGeometry args={[0.42, 0.34, 0.4, 14, 1, false]} /><meshStandardMaterial color="#ffd43b" roughness={0.5} /></mesh>
      </group>
    </group>
  );
}

/** 4つの施設。更地から少しずつ立派になっていく */
export function Facilities() {
  const sim = useSim();
  const [, bump] = useState(0);
  useEffect(() => sim.on((e) => { if (e.type === 'structure') bump((n) => n + 1); }), [sim]);
  return <>{sim.facilities.list.map((f) => <FacilityView key={f.def.id} f={f} />)}{sim.facilities.helis.map((h) => <HeliView key={h.color} h={h} />)}</>;
}

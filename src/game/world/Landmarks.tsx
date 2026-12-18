import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { DUCKS, RAIL } from '../config/layout';
import { duckModel } from '../models/animals';
import { castleModel, ferrisModel, fountainModel, gasModel, playBase, stationPlatform, swingModel } from '../models/buildings';
import { blobMaterial, nightUniform, plastic } from '../models/materials';
import { gateModel, groundModel, tableToys } from '../models/scenery';
import { trainModel } from '../models/vehicles';
import { TRAIN_OFFSETS } from '../systems/traffic/train';
import { useSim } from './context';

type V3 = [number, number, number];
const S = { material: plastic, castShadow: true, receiveShadow: true } as const;

/** 街に加わったもの（ボスを追い返したお祝い）が変わったときだけ再描画する */
function useGifts(): ReadonlySet<string> {
  const sim = useSim();
  const [set, update] = useState<ReadonlySet<string>>(() => new Set(sim.gifts));
  useEffect(() => { update(new Set(sim.gifts)); return sim.on((e) => { if (e.type === 'structure') update(new Set(sim.gifts)); }); }, [sim]);
  return set;
}

function Park() {
  const sim = useSim();
  const up = useGifts();
  const swing = useRef<THREE.Mesh>(null), play = useRef<THREE.Group>(null), wheel = useRef<THREE.Group>(null), pods = useRef<(THREE.Mesh | null)[]>([]);
  const drops = useRef<THREE.InstancedMesh>(null);
  const spin = useRef(0);
  const ball = useMemo(() => new THREE.SphereGeometry(0.075, 8, 6), []);
  const water = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b5ebff', roughness: 0.1 }), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const F = ferrisModel(), sw = swingModel();
  useFrame((_, dt) => {
    const t = sim.time;
    swing.current!.rotation.x = Math.sin(t * 2) * (0.38 + sim.playHop * 0.5);
    const h = sim.playHop;
    play.current!.scale.set(1 - Math.sin(h * 15) * h * 0.05, 1 + Math.sin(h * 15) * h * 0.08, 1 - Math.sin(h * 15) * h * 0.05);
    if (wheel.current) {
      spin.current += Math.min(dt, 0.1) * (0.22 + sim.ferrisBoost * 1.6);
      wheel.current.rotation.z = spin.current;
      pods.current.forEach((p, i) => { if (p) p.rotation.z = -spin.current - (i / 8) * 0 + Math.sin(t * 2 + i) * 0.06 * (1 + sim.ferrisBoost * 2); });
    }
    const d = drops.current!;
    const power = 1 + sim.fountain * 0.9;
    for (let i = 0; i < 28; i++) {
      const u = (t * 0.95 + i / 28 * 4) % 1, a = (i / 7) * Math.PI * 2 + Math.floor(i / 7) * 0.4, r = u * 0.82;
      m.makeScale(1.2 - u * 0.5, 1.2 - u * 0.5, 1.2 - u * 0.5).setPosition(Math.cos(a) * r, 1.3 + (u * 2.6 - u * u * 3.5) * power, Math.sin(a) * r);
      d.setMatrixAt(i, m);
    }
    d.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group position={[-8.2, 0.08, 15.4]}>
        <mesh geometry={fountainModel()} {...S} />
        <instancedMesh ref={drops} args={[ball, water, 28]} frustumCulled={false} />
      </group>
      <group position={[-11.3, 0.08, 15.5]}>
        <mesh geometry={sw.frame} {...S} />
        <mesh ref={swing} geometry={sw.seat} position={[0, 1.76, 0]} {...S} />
      </group>
      <group ref={play} position={[-4.9, 0.08, 15.6]}>
        {up.has('castle')
          ? <mesh geometry={castleModel()} rotation={[0, 0.25, 0]} {...S} />
          : <mesh geometry={playBase()} rotation={[0, 0.5, 0]} {...S} />}
      </group>
      {up.has('ferris') && (
        <group position={[-15.6, 0.08, 15]} rotation={[0, 0.42, 0]}>
          <mesh geometry={F.stand} {...S} />
          <group ref={wheel} position={[0, 4, 0]}>
            <mesh geometry={F.wheel} {...S} />
            {F.gondolas.map((g, i) => {
              const a = (i / 8) * Math.PI * 2;
              return <mesh key={i} ref={(r) => { pods.current[i] = r; }} geometry={g} position={[Math.cos(a) * F.R, Math.sin(a) * F.R, 0]} {...S} />;
            })}
          </group>
        </group>
      )}
    </>
  );
}

function Train() {
  const sim = useSim();
  const refs = useRef<(THREE.Mesh | null)[]>([]), gates = useRef<(THREE.Mesh | null)[]>([]);
  const M = trainModel(), G = gateModel();
  useFrame(() => {
    TRAIN_OFFSETS.forEach((o, i) => {
      const m = refs.current[i];
      if (!m) return;
      const p = sim.train.sample(o);
      m.position.set(p.x, 0.02 + Math.max(0, Math.sin(sim.train.hop * Math.PI * 2 - i * 0.7)) * 0.3 * sim.train.hop + Math.sin(sim.time * 9 + i) * 0.008 * sim.train.speed, p.z);
      m.rotation.y = p.heading;
    });
    gates.current.forEach((g, i) => { if (g) g.rotation.x = -(1 - sim.train.gates[i >> 1]!) * 1.35; });
  });
  // 踏切：線路の両側、道路をはさんで2本ずつ
  const posts: { at: V3; ry: number }[] = [1, -1].flatMap((s) => [
    { at: [s * (RAIL.halfX - 1.35), 0.06, 2.5] as V3, ry: Math.PI },
    { at: [s * (RAIL.halfX - 1.35), 0.06, -2.5] as V3, ry: 0 },
  ]);
  return (
    <>
      {M.cars.map((g, i) => <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={g} {...S} />)}
      {posts.map((p, i) => (
        <group key={i} position={p.at} rotation={[0, p.ry, 0]}>
          <mesh geometry={G.post} {...S} />
          <mesh ref={(m) => { gates.current[i] = m; }} geometry={G.arm} position={[0, 0.95, 0]} {...S} />
        </group>
      ))}
      <mesh geometry={stationPlatform()} position={[RAIL.halfX - 1.85, 0.06, RAIL.stationZ]} {...S} />
    </>
  );
}

function Life() {
  const sim = useSim();
  const ducks = useRef<(THREE.Mesh | null)[]>([]), gas = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = sim.time;
    DUCKS.forEach(([x, z], i) => {
      const m = ducks.current[i];
      if (!m) return;
      const a = t * 0.35 + i * 2.1;
      m.position.set(x + Math.cos(a) * 0.32, 0.15 + Math.sin(t * 2 + i) * 0.02 + Math.abs(Math.sin(sim.duckHop * Math.PI * 3 + i)) * 0.45 * Math.min(1, sim.duckHop * 2), z + Math.sin(a) * 0.32);
      m.rotation.y = -a;
    });
    const h = sim.gasHop;
    gas.current!.scale.set(1 - Math.sin(h * 12) * h * 0.02, 1 + Math.sin(h * 12) * h * 0.05, 1);
  });
  return (
    <>
      {DUCKS.map((_, i) => <mesh key={i} ref={(m) => { ducks.current[i] = m; }} geometry={duckModel()} {...S} />)}
      <mesh ref={gas} geometry={gasModel()} position={[7.2, 0.06, 14.2]} {...S} />
    </>
  );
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
      im.setMatrixAt(i, m4.makeScale(s, 1, s).setPosition(p.x + Math.sin(p.heading) * 0.8, 0.15, p.z + Math.cos(p.heading) * 0.8));
    });
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, lamps.length]} frustumCulled={false} renderOrder={2} />;
}

export function Landmarks() {
  return (
    <>
      <mesh geometry={groundModel()} material={plastic} receiveShadow />
      <mesh geometry={tableToys()} material={plastic} />
      <Park /><Train /><Life /><LampPools />
    </>
  );
}

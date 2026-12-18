import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { DUCKS, RAIL } from '../config/layout';
import type { UpgradeId } from '../config/upgrades';
import { duckModel, personModel, toyModel } from '../models/animals';
import { bulldozerModel, castleModel, excavatorModel, ferrisModel, floorModel, fountainModel, gasModel, heliPadModel, playBase, shutterModel, siteRoof, stationModel, stationPlatform, swingModel, towerCraneModel } from '../models/buildings';
import { blobMaterial, nightUniform, plastic } from '../models/materials';
import { gateModel, groundModel, tableToys } from '../models/scenery';
import { heliModel, trainModel } from '../models/vehicles';
import { TRAIN_OFFSETS } from '../systems/traffic/train';
import { clamp01, easeOutBack, easeOutBounce } from '../../utils/math';
import { useSim } from './context';

type V3 = [number, number, number];
const S = { material: plastic, castShadow: true, receiveShadow: true } as const;

/** パワーアップの解放状況が変わったときだけ再描画する */
function useUpgrades(): ReadonlySet<UpgradeId> {
  const sim = useSim();
  const [set, update] = useState<ReadonlySet<UpgradeId>>(() => new Set(sim.upgrades));
  useEffect(() => { update(new Set(sim.upgrades)); return sim.on((e) => { if (e.type === 'structure') update(new Set(sim.upgrades)); }); }, [sim]);
  return set;
}

/** 解放したものが、空からぽよんと落ちてくる */
function Reveal({ id, at, rot = 0, children }: { id: UpgradeId; at: V3; rot?: number; children: ReactNode }) {
  const sim = useSim();
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const t = sim.reveal.get(id) ?? 99;
    const k = clamp01((t - 0.5) / 1.3);
    g.visible = t > 0.5;
    g.position.set(at[0], at[1] + (1 - easeOutBounce(k)) * 11, at[2]);
    g.scale.setScalar(t > 3 ? 1 : Math.max(0.01, easeOutBack(clamp01((t - 0.5) / 0.9))));
  });
  return <group ref={ref} position={at} rotation={[0, rot, 0]}>{children}</group>;
}

function Station() {
  const sim = useSim();
  const up = useUpgrades();
  const root = useRef<THREE.Group>(null);
  const doors = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    const h = sim.stationHop;
    root.current!.scale.set(1 - Math.sin(h * Math.PI * 3) * 0.02 * h, 1 + Math.sin(h * Math.PI * 3) * 0.04 * h, 1);
    [sim.fire.door, sim.ladder?.door ?? 0].forEach((d, i) => { const m = doors.current[i]; if (m) m.scale.y = Math.max(0.06, 1 - d * 0.95); });
  });
  return (
    <group ref={root} position={[-7.3, 0.06, -3.95]}>
      <mesh geometry={stationModel()} {...S} />
      {[-1.5, 1.5].map((x, i) => <mesh key={x} ref={(m) => { doors.current[i] = m; }} geometry={shutterModel()} position={[x, 2.5, -0.06]} {...S} />)}
      {up.has('fire_heli') && <Reveal id="fire_heli" at={[0.8, 3.32, -2.35]}><mesh geometry={heliPadModel()} {...S} /></Reveal>}
    </group>
  );
}

function Heli() {
  const sim = useSim();
  const up = useUpgrades();
  const g = useRef<THREE.Group>(null), rotor = useRef<THREE.Mesh>(null), tail = useRef<THREE.Mesh>(null), load = useRef<THREE.Group>(null), toy = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const h = sim.heli;
    if (!h || !g.current) return;
    g.current.position.set(h.x, h.y + Math.sin(sim.time * 2.4) * 0.08 * h.spin, h.z);
    g.current.rotation.set(h.tilt, h.heading, Math.sin(sim.time * 1.7) * 0.03 * h.spin, 'YXZ');
    rotor.current!.rotation.y = h.rotor;
    tail.current!.rotation.x = h.rotor * 1.3;
    load.current!.visible = h.carrying;
    load.current!.rotation.x = -h.tilt + Math.sin(sim.time * 2) * 0.1;
    if (sim.animal) toy.current!.geometry = toyModel(sim.animal.kind);
  });
  if (!up.has('fire_heli')) return null;
  const m = heliModel();
  return (
    <group ref={g}>
      <mesh geometry={m.body} {...S} />
      <mesh ref={rotor} geometry={m.rotor} position={[0, 1.88, 0]} {...S} />
      <mesh ref={tail} geometry={m.tail} position={[0.1, 1.4, -1.95]} material={plastic} />
      <group ref={load} visible={false} position={[0, 0.2, 0]}>
        <mesh position={[0, -0.75, 0]} material={plastic}><cylinderGeometry args={[0.02, 0.02, 1.5, 5]} /></mesh>
        <mesh ref={toy} geometry={toyModel('cat')} position={[0, -2, 0]} material={plastic} castShadow />
      </group>
    </group>
  );
}

function Site() {
  const sim = useSim();
  const up = useUpgrades();
  const floors = useRef<(THREE.Mesh | null)[]>([]), roof = useRef<THREE.Mesh>(null), dozer = useRef<THREE.Mesh>(null);
  const x = useRef<Record<string, THREE.Object3D | null>>({});
  useFrame(() => {
    const s = sim.site, t = sim.time, busy = s.work > 0 ? 1 : 0;
    floors.current.forEach((f, i) => {
      if (!f) return;
      const fresh = i === s.floors - 1;
      f.visible = i < Math.min(s.floors, 3);
      f.scale.setScalar(fresh ? Math.max(0.01, easeOutBack(s.pop)) : 1);
      f.position.y = 0.1 + i * 1.24 + (fresh ? (1 - easeOutBounce(s.pop)) * 3 : 0);
    });
    roof.current!.visible = s.floors >= 4;
    roof.current!.position.y = 0.1 + 3 * 1.24 + (1 - easeOutBounce(s.pop)) * 4;
    // ブルドーザーは土の山の前を、ゆっくり行ったり来たり
    const d = dozer.current!;
    d.position.x = 6 + Math.sin(t * (busy ? 1.1 : 0.45)) * 0.75;
    d.position.y = 0.09 + busy * Math.abs(Math.sin(t * 14)) * 0.025;
    const e = x.current;
    if (e.top) {
      // すくう → 回る → おろす
      const c = (t * (busy ? 0.3 : 0.12)) % 1, dig = Math.sin(c * Math.PI * 2);
      e.top.rotation.y = -0.5 + Math.sin(c * Math.PI * 2 + 1.2) * 0.85;
      e.boom!.rotation.x = -0.75 + dig * 0.22;
      e.arm!.rotation.x = 1.75 + dig * 0.3;
      e.bucket!.rotation.x = 0.4 + Math.cos(c * Math.PI * 2) * 0.6;
    }
    if (e.jib) {
      e.jib.rotation.y = 0.5 + Math.sin(t * (busy ? 0.5 : 0.16)) * 1.15;
      const trolley = 3.4 + Math.sin(t * (busy ? 0.7 : 0.23) + 1) * 1.4;
      e.hook!.position.z = trolley;
      const len = 1.6 + (Math.sin(t * (busy ? 0.9 : 0.3)) + 1) * 0.8;
      e.hook!.scale.y = len;
      e.load!.position.set(0, 0.3 - len, trolley);
      e.load!.rotation.y = Math.sin(t * 0.8) * 0.4;
    }
  });
  const ex = excavatorModel(), cr = towerCraneModel();
  return (
    <>
      <group position={[9.6, 0, 7.05]}>
        {[0, 1, 2].map((i) => <mesh key={i} ref={(m) => { floors.current[i] = m; }} geometry={floorModel(i)} {...S} />)}
        <mesh ref={roof} geometry={siteRoof()} {...S} />
      </group>
      <mesh ref={dozer} geometry={bulldozerModel()} position={[6, 0.09, 6.7]} rotation={[0, -Math.PI / 2, 0]} {...S} />
      {up.has('site_excavator') && (
        <Reveal id="site_excavator" at={[7.1, 0.09, 4.5]}>
          <mesh geometry={ex.base} {...S} />
          <group ref={(r) => { x.current.top = r; }} position={[0, 0.66, 0]}>
            <mesh geometry={ex.top} {...S} />
            <group ref={(r) => { x.current.boom = r; }} position={[0.22, 0.5, 0.45]}>
              <mesh geometry={ex.boom} {...S} />
              <group ref={(r) => { x.current.arm = r; }} position={[0, 0, 1.56]}>
                <mesh geometry={ex.arm} {...S} />
                <group ref={(r) => { x.current.bucket = r; }} position={[0, 0, 1.25]}><mesh geometry={ex.bucket} {...S} /></group>
              </group>
            </group>
          </group>
        </Reveal>
      )}
      {up.has('site_crane') && (
        <Reveal id="site_crane" at={[7, 0.06, 7.95]}>
          <mesh geometry={cr.mast} {...S} />
          <group ref={(r) => { x.current.jib = r; }} position={[0, 7.5, 0]}>
            <mesh geometry={cr.jib} {...S} />
            <group ref={(r) => { x.current.hook = r; }} position={[0, 0.4, 3]}><mesh geometry={cr.hook} material={plastic} /></group>
            <group ref={(r) => { x.current.load = r; }}><mesh geometry={cr.load} {...S} /></group>
          </group>
        </Reveal>
      )}
    </>
  );
}

function Park() {
  const sim = useSim();
  const up = useUpgrades();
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
      <group position={[-7, 0.08, 5.2]}>
        <mesh geometry={fountainModel()} {...S} />
        <instancedMesh ref={drops} args={[ball, water, 28]} frustumCulled={false} />
      </group>
      <group position={[-4, 0.08, 3.7]}>
        <mesh geometry={sw.frame} {...S} />
        <mesh ref={swing} geometry={sw.seat} position={[0, 1.76, 0]} {...S} />
      </group>
      <group ref={play} position={[-3.9, 0.08, 7]}>
        {up.has('park_playground')
          ? <Reveal id="park_playground" at={[-0.3, 0, 0]} rot={0.25}><mesh geometry={castleModel()} {...S} /></Reveal>
          : <mesh geometry={playBase()} rotation={[0, 0.5, 0]} {...S} />}
      </group>
      {up.has('park_ferris') && (
        <Reveal id="park_ferris" at={[-9.8, 0.08, 6.7]} rot={0.42}>
          <mesh geometry={F.stand} {...S} />
          <group ref={wheel} position={[0, 4, 0]}>
            <mesh geometry={F.wheel} {...S} />
            {F.gondolas.map((g, i) => {
              const a = (i / 8) * Math.PI * 2;
              return <mesh key={i} ref={(r) => { pods.current[i] = r; }} geometry={g} position={[Math.cos(a) * F.R, Math.sin(a) * F.R, 0]} {...S} />;
            })}
          </group>
        </Reveal>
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
  const people = useRef<(THREE.Mesh | null)[]>([]), ducks = useRef<(THREE.Mesh | null)[]>([]), gas = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = sim.time;
    sim.people.forEach((p, i) => {
      const m = people.current[i];
      if (!m) return;
      m.position.set(p.x, 0.1 + Math.abs(Math.sin(p.hop * Math.PI * 2)) * 0.5 + Math.max(0, Math.sin(t * 1.5 + p.phase)) * 0.03, p.z);
      m.rotation.set(0, 0.6 + Math.sin(t * 0.5 + p.phase) * 0.7 + p.hop * 6.28, Math.sin(t * 1.5 + p.phase) * 0.05);
    });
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
      {sim.people.map((p, i) => <mesh key={i} ref={(m) => { people.current[i] = m; }} geometry={personModel(p.color)} {...S} />)}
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

const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#b197fc'];
function Rainbow() {
  const sim = useSim();
  const g = useRef<THREE.Group>(null);
  const mats = useMemo(() => RAINBOW.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })), []);
  useFrame(() => {
    const r = sim.rainbow;
    g.current!.visible = r.level > 0.02;
    g.current!.position.set(r.x, 0.2, r.z);
    g.current!.scale.setScalar(0.75 + r.level * 0.25);
    for (const m of mats) m.opacity = r.level * 0.72;
  });
  return (
    <group ref={g} rotation={[0, 0.65, 0]} visible={false}>
      {RAINBOW.map((_, i) => <mesh key={i} material={mats[i]}><torusGeometry args={[2.75 - i * 0.17, 0.085, 8, 36, Math.PI]} /></mesh>)}
    </group>
  );
}

export function Landmarks() {
  return (
    <>
      <mesh geometry={groundModel()} material={plastic} receiveShadow />
      <mesh geometry={tableToys()} material={plastic} />
      <Station /><Heli /><Site /><Park /><Train /><Life /><LampPools /><Rainbow />
    </>
  );
}

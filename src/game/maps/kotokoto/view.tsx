import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BALANCE } from '../../config/balance';
import { C } from '../../config/palette';
import { duckModel } from '../../models/animals';
import { houseModel } from '../../models/buildings';
import { Kit, roundRect } from '../../models/kit';
import { grove, partyBoxes, saplings, stall } from '../../models/jobs';
import { plastic } from '../../models/materials';
import { gateModel } from '../../models/railway';
import { treeModel } from '../../models/scenery';
import { car, mesh } from '../../models/still';
import type { Facility } from '../../systems/facilities/facilities';
import { TRAIN_OFFSETS } from '../../systems/traffic/train';
import { Ground, SOLID, useGifts } from '../../world/Common';
import { useSim } from '../../world/context';
import type { MapView } from '../../world/mapView';
import { BossView } from './BossView';
import { DUCKS, RAIL } from './layout';
import { castleModel, facilityModel, ferrisModel, fountainModel, gasModel, groundModel, playBase, stationPlatform, swingModel, towerCraneModel, trainModel } from './models';

type V3 = [number, number, number];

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
    swing.current!.rotation.x = Math.sin(t * 2) * (0.38 + sim.toys.play! * 0.5);
    const h = sim.toys.play!;
    play.current!.scale.set(1 - Math.sin(h * 15) * h * 0.05, 1 + Math.sin(h * 15) * h * 0.08, 1 - Math.sin(h * 15) * h * 0.05);
    if (wheel.current) {
      spin.current += Math.min(dt, 0.1) * (0.22 + sim.toys.ferris! * 1.6);
      wheel.current.rotation.z = spin.current;
      pods.current.forEach((p, i) => { if (p) p.rotation.z = -spin.current - (i / 8) * 0 + Math.sin(t * 2 + i) * 0.06 * (1 + sim.toys.ferris! * 2); });
    }
    const d = drops.current!;
    const power = 1 + sim.toys.fountain! * 0.9;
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
        <mesh geometry={fountainModel()} {...SOLID} />
        <instancedMesh ref={drops} args={[ball, water, 28]} frustumCulled={false} />
      </group>
      <group position={[-11.3, 0.08, 15.5]}>
        <mesh geometry={sw.frame} {...SOLID} />
        <mesh ref={swing} geometry={sw.seat} position={[0, 1.76, 0]} {...SOLID} />
      </group>
      <group ref={play} position={[-4.9, 0.08, 15.6]}>
        {up.has('castle')
          ? <mesh geometry={castleModel()} rotation={[0, 0.25, 0]} {...SOLID} />
          : <mesh geometry={playBase()} rotation={[0, 0.5, 0]} {...SOLID} />}
      </group>
      {up.has('ferris') && (
        <group position={[-15.6, 0.08, 15]} rotation={[0, 0.42, 0]}>
          <mesh geometry={F.stand} {...SOLID} />
          <group ref={wheel} position={[0, 4, 0]}>
            <mesh geometry={F.wheel} {...SOLID} />
            {F.gondolas.map((g, i) => {
              const a = (i / 8) * Math.PI * 2;
              return <mesh key={i} ref={(r) => { pods.current[i] = r; }} geometry={g} position={[Math.cos(a) * F.R, Math.sin(a) * F.R, 0]} {...SOLID} />;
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
      const p = sim.train!.sample(o);
      m.position.set(p.x, 0.02 + Math.max(0, Math.sin(sim.train!.hop * Math.PI * 2 - i * 0.7)) * 0.3 * sim.train!.hop + Math.sin(sim.time * 9 + i) * 0.008 * sim.train!.speed, p.z);
      m.rotation.y = p.heading;
    });
    gates.current.forEach((g, i) => { if (g) g.rotation.x = -(1 - sim.train!.gates[i >> 1]!) * 1.35; });
  });
  // 踏切：線路の両側、道路をはさんで2本ずつ
  const posts: { at: V3; ry: number }[] = [1, -1].flatMap((s) => [
    { at: [s * (RAIL.halfX - 1.35), 0.06, 2.5] as V3, ry: Math.PI },
    { at: [s * (RAIL.halfX - 1.35), 0.06, -2.5] as V3, ry: 0 },
  ]);
  return (
    <>
      {M.cars.map((g, i) => <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={g} {...SOLID} />)}
      {posts.map((p, i) => (
        <group key={i} position={p.at} rotation={[0, p.ry, 0]}>
          <mesh geometry={G.post} {...SOLID} />
          <mesh ref={(m) => { gates.current[i] = m; }} geometry={G.arm} position={[0, 0.95, 0]} {...SOLID} />
        </group>
      ))}
      <mesh geometry={stationPlatform()} position={[RAIL.halfX - 1.85, 0.06, RAIL.stationZ]} {...SOLID} />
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
      m.position.set(x + Math.cos(a) * 0.32, 0.15 + Math.sin(t * 2 + i) * 0.02 + Math.abs(Math.sin(sim.toys.ducks! * Math.PI * 3 + i)) * 0.45 * Math.min(1, sim.toys.ducks! * 2), z + Math.sin(a) * 0.32);
      m.rotation.y = -a;
    });
    const h = sim.toys.gas!;
    gas.current!.scale.set(1 - Math.sin(h * 12) * h * 0.02, 1 + Math.sin(h * 12) * h * 0.05, 1);
  });
  return (
    <>
      {DUCKS.map((_, i) => <mesh key={i} ref={(m) => { ducks.current[i] = m; }} geometry={duckModel()} {...SOLID} />)}
      <mesh ref={gas} geometry={gasModel()} position={[7.2, 0.06, 14.2]} {...SOLID} />
    </>
  );
}

const TOWER = { at: [3.4, 0, -2.2], scale: 0.8, jib: 7.5 } as const;
/** けんせつがいしゃが最後まで育つと立つ、タワークレーン */
function Tower({ f }: { f: Facility }) {
  const sim = useSim(), jib = useRef<THREE.Group>(null), load = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!jib.current) return;
    const t = sim.time; jib.current.rotation.y = 0.5 + Math.sin(t * 0.2) * 1.15;
    load.current!.position.set(0, -1.4 - Math.sin(t * 0.4) * 0.6, 3.4 + Math.sin(t * 0.27 + 1) * 1.2);
  });
  if (f.def.id !== 'works' || f.level < 3 || f.build < BALANCE.facilities.buildTime) return null;
  const c = towerCraneModel();
  return (
    <group position={[...TOWER.at]} scale={TOWER.scale}>
      <mesh geometry={c.mast} {...SOLID} />
      <group ref={jib} position={[0, TOWER.jib, 0]}><mesh geometry={c.jib} {...SOLID} /><group ref={load}><mesh geometry={c.load} {...SOLID} /></group></group>
    </group>
  );
}

function preview() {
  const g = new THREE.Group(), put = (o: THREE.Object3D, x: number, z: number, ry = 0, s = 1) => { o.position.set(x, 0.06, z); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); };
  const base = new Kit().slab(roundRect(15, 10.4, 2), 0.6, C.white, -0.7, { bevel: 0.14 }).slab(roundRect(14.2, 9.6, 1.7), 0.14, C.grass, -0.08, { rough: 0.85 }).slab(roundRect(14, 2.5, 0.2, 0, 2.5), 0.06, C.roadEdge, 0.04).slab(roundRect(14, 2, 0.1, 0, 2.5), 0.08, C.road, 0.05);
  for (let x = -6; x < 7; x += 1.5) base.flat(0.8, 0.13, C.mark, x, 0.14, 2.5);
  g.add(mesh(base.build()));
  put(mesh(facilityModel('fire', 2)), -2.2, -1.7, 0, 0.82); put(mesh(houseModel(1)), 4.7, -1.6, 0, 0.95); put(mesh(treeModel(0)), 2.2, -3.4, 0, 0.9); put(mesh(treeModel(1)), 6.3, 0.3, 0, 0.7); put(mesh(treeModel(0)), -6.4, -3.2, 0, 0.8);
  put(car('fire'), 0.4, 2.9, Math.PI / 2, 1.25); put(car('mini', '#ffd43b'), -4.4, 2.1, -Math.PI / 2, 1.1);
  return g;
}

const view: MapView = {
  preview,
  Scene: () => <><Ground geo={groundModel()} /><Park /><Train /><Life /></>,
  Boss: BossView,
  facility: facilityModel,
  jobs: { festival: { before: partyBoxes, after: stall }, plant: { before: saplings, after: grove } },
  signs: { fire: 'drop', hospital: 'heart', police: 'star', works: 'gear' },
  Extra: Tower,
  rest(id, level) {
    if (id !== 'works' || level < 3) return null;
    const c = towerCraneModel(), g = new THREE.Group(), jib = new THREE.Mesh(c.jib, plastic);
    jib.position.y = TOWER.jib; g.add(new THREE.Mesh(c.mast, plastic), jib); g.position.set(...TOWER.at); g.scale.setScalar(TOWER.scale);
    return g;
  },
};
export default view;

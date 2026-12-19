import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { driftwood, flowerRing, looseBoxes, stackedBoxes } from '../../models/jobs';
import { nightUniform, plastic } from '../../models/materials';
import { houseModel } from '../../models/buildings';
import { Kit, once, roundRect } from '../../models/kit';
import { mesh } from '../../models/still';
import { C } from '../../config/palette';
import { bunting } from '../../models/scenery';
import { lifeRing, shipModel } from '../../models/ships';
import type { Prop } from '../../systems/repair/props';
import { clamp, clamp01, damp, smooth } from '../../../utils/math';
import { Ground, SOLID, useGifts } from '../../world/Common';
import { useSim } from '../../world/context';
import type { MapView, PropLook } from '../../world/mapView';
import { propMatrix, tilt } from '../../world/PropLayer';
import { buildShip, SeaLayer } from '../../world/SeaLayer';
import { BossView, SquirtView } from './BossView';
import { QUAY, SEA_Y } from './layout';
import { beamGeometry, boatModel, BOX, containerModel, CRANE, debrisModel, dolphinModel, facilityModel, gantryModel, groundModel, gullModel, LIGHT, lighthouseModel, pierModel, sealModel, spreaderModel, trolleyModel, warehouseModel, waterGeometry } from './models';
import { rings } from './rings';

const S = Math.sin;

/** 積んだコンテナ。4つが別々に転がり、直すときは1つずつ積み上がる */
const STACK = [[0, 0, 0.52], [0, 0, -0.52], [0, 1, 0.52], [0, 1, -0.52]] as const;
const FALLEN = [[-0.5, 0, 1.15, 0.35, 0], [0.5, 0, -1.2, -0.3, 0], [-0.9, 0.06, -0.1, 1.25, 0.1], [0.95, 0.62, 0.2, -0.75, 0.38]] as const;
function Containers() {
  const sim = useSim(), list = useMemo(() => [...sim.props.props.values()].filter((p) => p.kind === 'container'), [sim]);
  const refs = useRef<(THREE.Mesh | null)[]>([]), still = useRef(new Set<string>());
  useFrame(() => list.forEach((p, n) => {
    const rest = p.state === 'standing' && p.wiggle === 0;
    if (rest && still.current.has(p.id)) return;
    if (rest) still.current.add(p.id); else still.current.delete(p.id);
    const k = tilt(p);
    STACK.forEach(([sx, sy, sz], i) => {
      const m = refs.current[n * 4 + i], [fx, fy, fz, ry, rz] = FALLEN[i]!;
      if (!m) return;
      // 下の箱から順に戻る
      const u = p.state === 'repairing' ? 1 - smooth((p.raise - 0.08 - i * 0.2) / 0.22) : Math.max(0, k), wob = S(p.wiggle * 16 + i) * p.wiggle * 0.07, arc = S(clamp01(u) * Math.PI) * (p.state === 'repairing' ? 1 : 0.35);
      m.position.set(p.x + sx + (fx - sx) * u, 0.08 + BOX.h / 2 + sy * BOX.h * (1 - u) + fy * u + arc, p.z + sz + (fz - sz) * u); m.rotation.set(0, ry * u, rz * u + wob);
    });
  }));
  return <>{list.flatMap((p, n) => STACK.map((_, i) => <mesh key={`${p.id}${i}`} ref={(m) => { refs.current[n * 4 + i] = m; still.current.delete(p.id); }} geometry={containerModel((p.variant ?? 0) * 2 + i * (1 + ((p.variant ?? 0) % 2)))} {...SOLID} />))}</>;
}

/** 岸壁の大きなクレーン。貨物船が泊まっているあいだ、荷物を行ったり来たりさせる */
const CRANE_LOOK: PropLook = { half: 1.4, geo: gantryModel, lean: 0.2 };
const cargo = (p: Prop) => p.state === 'standing' && p.wiggle === 0;
function Crane() {
  const sim = useSim(), p = sim.props.get('crane')!, ship = sim.sea!.ships.find((s) => s.kind === 'cargo')!;
  const root = useRef<THREE.Group>(null), trolley = useRef<THREE.Mesh>(null), gear = useRef<THREE.Mesh>(null), box = useRef<THREE.Mesh>(null), line = useRef<THREE.Mesh>(null), st = useRef({ z: 0, drop: 0.4, t: 0 });
  useFrame((_, raw) => {
    const s = st.current, dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4);
    propMatrix(p, 0, 1, root.current!.matrix, CRANE_LOOK); root.current!.matrixWorldNeedsUpdate = true;
    const on = cargo(p) && ship.state === 'dock' && !ship.hidden && !ship.frozen && sim.life > 0.5;
    if (on) s.t += dt; 
    // 船の上(0)で下ろす → 上げる → 岸へ(1) → 下ろす → もどる
    const u = (s.t / 9) % 1, z = on ? (u < 0.25 ? 0 : u < 0.5 ? smooth((u - 0.25) / 0.2) : u < 0.75 ? 1 : 1 - smooth((u - 0.8) / 0.2)) : 0.55, drop = on ? (u < 0.25 ? S((u / 0.25) * Math.PI) * 0.78 : u > 0.5 && u < 0.75 ? S(((u - 0.5) / 0.25) * Math.PI) * 0.62 : 0.08) : 0.1;
    s.z = damp(s.z, z, 6, dt); s.drop = damp(s.drop, drop, 8, dt);
    const tz = CRANE.z1 - 0.8 - s.z * (CRANE.z1 - 0.8 + 0.4), len = 0.7 + s.drop * 3.4;
    trolley.current!.position.set(0, CRANE.boom - 0.26, tz); line.current!.position.set(0, CRANE.boom - 0.3 - len / 2, tz); line.current!.scale.y = len; gear.current!.position.set(0, CRANE.boom - 0.3 - len, tz);
    box.current!.visible = on && u > 0.125 && u < 0.625;
  });
  return (
    <group ref={root} matrixAutoUpdate={false}>
      <mesh geometry={gantryModel()} {...SOLID} /><mesh ref={trolley} geometry={trolleyModel()} {...SOLID} />
      <mesh ref={line} material={plastic} geometry={once('craneLine', () => new Kit().cube(0.04, 1, 0.04, '#4a5164', [0.55, 0, 0]).cube(0.04, 1, 0.04, '#4a5164', [-0.55, 0, 0]).build())} />
      <mesh ref={gear} geometry={spreaderModel()} {...SOLID}><mesh ref={box} geometry={containerModel(1)} position={[0, -0.5, 0]} scale={[0.76, 0.8, 0.8]} visible={false} {...SOLID} /></mesh>
    </group>
  );
}

function Lighthouse() {
  const sim = useSim(), body = useRef<THREE.Mesh>(null), beams = useRef<THREE.Group>(null), spin = useRef(0);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff0a8', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), []);
  useFrame((_, raw) => {
    const h = sim.toys.lighthouse!, b = body.current!; b.scale.set(1 - S(h * 12) * h * 0.03, 1 + S(h * 12) * h * 0.06, 1 - S(h * 12) * h * 0.03);
    spin.current += Math.min(raw, 0.1) * (0.5 + h * 2.2); const g = beams.current!; g.rotation.y = spin.current;
    mat.opacity = clamp(nightUniform.value * 0.34 + h * 0.2, 0, 0.36); g.visible = mat.opacity > 0.01;
  });
  return (
    <group position={[LIGHT.x, 0.1, LIGHT.z]}>
      <mesh ref={body} geometry={lighthouseModel()} {...SOLID} />
      <group ref={beams} position={[0, LIGHT.y, 0]}><mesh geometry={beamGeometry()} material={mat} /><mesh geometry={beamGeometry()} material={mat} rotation={[0, Math.PI, 0]} /></group>
    </group>
  );
}

/** カモメ。防波堤で休む3羽と、港をゆっくり回る3羽 */
const PERCH = [[20.4, 5.6], [21.4, 6.5], [20.2, 7.2]] as const;
function Gulls() {
  const sim = useSim(), g = gullModel(), refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => refs.current.forEach((o, i) => {
    if (!o) return;
    const t = sim.time, fly = i >= 3, h = sim.toys.gulls!;
    if (fly) { const a = t * 0.16 + i * 2.1, rx = 11 + (i % 3) * 3.4, x = Math.cos(a) * rx + 1, z = S(a) * 4.6 + 10; o.position.set(x, 5.4 + (i % 3) * 0.9 + S(t * 0.7 + i) * 0.5, z); o.rotation.set(0, Math.atan2(-S(a) * rx, Math.cos(a) * 4.6), -0.22); } else { const u = S(Math.min(1, h * 1.2) * Math.PI); o.position.set(PERCH[i]![0] + S(t * 2 + i) * u, 0.1 + u * (1.6 + i * 0.4), PERCH[i]![1]); o.rotation.y = 1 + i * 1.9 + S(t * 0.5 + i) * 0.5; }
    const flap = fly ? S(t * 5 + i) * 0.45 * (0.6 + 0.4 * S(t * 0.4 + i)) : h > 0.02 ? S(t * 22 + i) * 0.8 : 1.35;
    (o.children[1] as THREE.Object3D).rotation.z = fly || h > 0.02 ? flap : -flap; (o.children[2] as THREE.Object3D).rotation.z = fly || h > 0.02 ? -flap : flap;
  }));
  return <>{[0, 1, 2, 3, 4, 5].map((i) => <group key={i} ref={(o) => { refs.current[i] = o; }} scale={1.25}><mesh geometry={g.body} material={plastic} castShadow /><mesh geometry={g.wing} material={plastic} position={[0.14, 0.4, 0]} castShadow /><group position={[-0.14, 0.4, 0]}><mesh geometry={g.wing} material={plastic} rotation={[0, Math.PI, 0]} castShadow /></group></group>)}</>;
}
/** お祝いのイルカ。3頭が順番に、弧をえがいて跳ねる */
function Dolphins() {
  const sim = useSim(), refs = useRef<(THREE.Mesh | null)[]>([]), wet = useRef([0, 0, 0]);
  useFrame(() => refs.current.forEach((o, i) => {
    if (!o) return;
    const t = sim.time, h = sim.toys.dolphins!, calm = !sim.encounter && !sim.parade, u = ((t * (0.16 + h * 0.2) + i * 0.16) % 1) / 0.34, a = 0.5 + i * 0.35;
    o.visible = u < 1 && calm;
    if (!o.visible) { wet.current[i] = 0; return; }
    const d = (u - 0.5) * 5, x = 1 + S(a) * d + (i - 1) * 1.3, z = 13.6 + Math.cos(a) * d + (i - 1) * 0.8;
    o.position.set(x, SEA_Y - 1 + S(u * Math.PI) * 2.9, z); o.rotation.set((u - 0.5) * 2.1, a, 0, 'YXZ');
    const step = u < 0.25 ? 1 : u > 0.78 ? 3 : 2; if (step !== wet.current[i] && step !== 2) rings.add(x, z, 0.4, 1.8, 1.6, 0.7); wet.current[i] = step;
  }));
  return <>{[0, 1, 2].map((i) => <mesh key={i} ref={(o) => { refs.current[i] = o; }} geometry={dolphinModel()} {...SOLID} visible={false} />)}</>;
}
const swimRing = () => once('swimRing', () => { const k = new Kit(); lifeRing(k, [0, 0, 0], 0.5, [Math.PI / 2, 0, 0]); return k.build(); });

function Scene() {
  const up = useGifts();
  return (
    <>
      <Ground geo={groundModel()} />
      <SeaLayer water={waterGeometry()} rings={rings} floats={{ swim: swimRing(), debris: debrisModel(), seal: sealModel() }} />
      <Containers /><Crane /><Lighthouse /><Gulls /><SquirtView />
      {up.has('dolphins') && <Dolphins />}
      {up.has('flags') && <mesh geometry={bunting(5, 3.3)} position={[-15.4, 0.06, QUAY - 0.5]} {...SOLID} />}
    </>
  );
}
function preview() {
  const g = new THREE.Group(), put = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); };
  const base = new Kit().slab(roundRect(15, 10.4, 2), 0.6, C.white, -1, { bevel: 0.14 }).slab(roundRect(14.2, 9.6, 1.7), 0.16, '#5cc4ea', -0.46, { rough: 0.2 }).slab(roundRect(14.2, 4.6, 0.8, 0, -2.5), 0.5, '#d5d9e0', -0.44, { rough: 0.8 });
  for (let i = 0; i < 17; i++) base.cube(0.42, 0.05, 0.2, i % 2 ? C.dark : C.yellow, [-6.6 + i * 0.82, 0.08, -0.34]);
  g.add(mesh(base.build()));
  put(mesh(gantryModel()), 0.6, 0.06, -1.9, 0, 0.82); for (const [i, x, y, z] of [[0, -2.6, 0.5, -1.2], [1, -2.6, 0.5, -2.3], [2, -2.5, 1.45, -1.8], [3, 4, 0.5, -3.6], [5, 4, 0.5, -2.5]] as const) put(mesh(containerModel(i)), x, y, z, 0, 0.94);
  put(mesh(lighthouseModel()), 5.6, 0.06, -1.6, 0, 0.8); put(mesh(warehouseModel(1)), -5, 0.06, -3, 0, 0.72);
  put(buildShip(shipModel('cargo', '#e8604f')).root, 0.2, -0.3, 1.9, Math.PI / 2, 0.95); put(buildShip(shipModel('tug', '#b197fc')).root, -4.9, -0.3, 3.6, 1.2, 0.95); put(buildShip(shipModel('yacht', '#ff9ec4')).root, 4.6, -0.3, 3.8, 1.9, 0.9);
  return g;
}

const view: MapView = {
  preview,
  Scene,
  Boss: BossView,
  facility: facilityModel,
  jobs: { cargo: { before: looseBoxes, after: stackedBoxes }, seaclean: { before: driftwood, after: flowerRing } },
  signs: { fire: 'drop', rescue: 'ring', works: 'gear', guard: 'star' },
  props: {
    // うしろがすぐ枠なので、外へはみ出さないように、かたむくだけにする
    house: { half: 1.45, geo: houseModel, lean: 0.5, sink: 0.3, shade: true },
    warehouse: { half: 1.75, geo: warehouseModel, lean: 0.3, sink: 0.1, shade: true },
    pier: { half: 0.7, geo: pierModel, lean: 0.34, sink: 0.36, y: 0.06, shade: true },
    boat: { half: 0.5, geo: boatModel, lean: 1.0, sink: 0.22, y: SEA_Y, afloat: true, shade: true, flame: 0.95 },
  },
  ship: (kind) => { const s = buildShip(shipModel(kind, '#ffffff')); if (s.parts.boom) { s.parts.boom.rotation.x = -0.6; s.parts.hook!.rotation.x = 0.6; s.parts.hook!.scale.y = 0.6; } return s.root; },
};
export default view;

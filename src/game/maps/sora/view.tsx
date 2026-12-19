import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { clamp01 } from '../../../utils/math';
import { BALANCE } from '../../config/balance';
import { C } from '../../config/palette';
import { aircraftModel, cartModel, luggageModel, runwayDebris } from '../../models/aircraft';
import { houseModel } from '../../models/buildings';
import { Kit, roundRect } from '../../models/kit';
import { carpet, carpetRoll, loadedCart, parcels } from '../../models/jobs';
import { plastic } from '../../models/materials';
import { bunting, treeModel } from '../../models/scenery';
import { car, mesh } from '../../models/still';
import type { Facility } from '../../systems/facilities/facilities';
import { AirLayer, buildAircraft } from '../../world/AirLayer';
import { Ground, SOLID, useGifts } from '../../world/Common';
import { useSim } from '../../world/context';
import type { MapView, PropLook } from '../../world/mapView';
import { propMatrix } from '../../world/PropLayer';
import { flockModel } from './bird';
import { BossView, SquirtView } from './BossView';
import { balloonModel, cargohallModel, facilityModel, groundModel, hangarModel, RADAR_AT, radarModel, runlightModel, terminalModel, towerModel, windsockModel } from './models';

const S = Math.sin;

/** まわるレーダーと、風にゆれる吹き流し。倒れると、止まる */
const RADAR: PropLook = { half: 0.9, geo: () => radarModel().base, lean: 0.9 }, SOCK: PropLook = { half: 0.2, geo: () => windsockModel().pole, lean: 1.3 };
function Moving() {
  const sim = useSim(), radar = sim.props.get('radar')!, sock = sim.props.get('windsock')!, R = radarModel(), W = windsockModel();
  const a = useRef<THREE.Group>(null), dish = useRef<THREE.Mesh>(null), b = useRef<THREE.Group>(null), parts = useRef<(THREE.Group | null)[]>([]), spin = useRef(0);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), t = sim.time;
    propMatrix(radar, 0, 1, a.current!.matrix, RADAR); propMatrix(sock, 0, 1, b.current!.matrix, SOCK); a.current!.matrixWorldNeedsUpdate = b.current!.matrixWorldNeedsUpdate = true;
    if (radar.state === 'standing') spin.current += dt * 1.1; dish.current!.rotation.y = spin.current;
    const up = sock.state === 'standing' ? 1 : 0; parts.current.forEach((p, i) => { if (p) p.rotation.set((1 - up) * 0.5 + 0.1 + S(t * 2.3 - i * 0.8) * 0.12 * up, i ? S(t * 1.7 - i) * 0.14 * up : -1.2 + S(t * 0.5) * 0.3 * up, 0); });
  });
  const tube = (i: number): React.ReactElement => <group ref={(o) => { parts.current[i] = o; }} position={i ? [0, 0, 0.4] : [0, 2.8, 0]}><mesh geometry={W.sock[i]!} {...SOLID} />{i < 3 && tube(i + 1)}</group>;
  return <><group ref={a} matrixAutoUpdate={false}><mesh geometry={R.base} {...SOLID} /><mesh ref={dish} geometry={R.dish} position={[0, 2.2, 0]} {...SOLID} /></group><group ref={b} matrixAutoUpdate={false}><mesh geometry={W.pole} {...SOLID} />{tube(0)}</group></>;
}
/** 追い返したお祝いの熱気球。ふわふわ浮かんで、さわると、くるんと回る */
function Balloon() {
  const sim = useSim(), ref = useRef<THREE.Group>(null), spin = useRef(0);
  useFrame((_, raw) => { const t = sim.time, h = sim.toys.balloon!, g = ref.current!; spin.current += Math.min(raw, 0.1) * (0.16 + h * 5); g.position.set(-20.6 + S(t * 0.5) * 0.14, 5.4 + S(t * 0.9) * 0.22 + S(clamp01(h) * Math.PI) * 0.7, 5.2); g.rotation.set(S(t * 0.7) * 0.03, spin.current, S(t * 0.6) * 0.04); });
  return <group ref={ref}><mesh geometry={balloonModel()} {...SOLID} /></group>;
}
/** かんりセンターが最後まで育つと、屋上で大きなレーダーが回る */
function Radar({ f }: { f: Facility }) {
  const sim = useSim(), ref = useRef<THREE.Mesh>(null);
  useFrame(() => { if (ref.current) ref.current.rotation.y = -sim.time * 0.9; });
  if (f.def.id !== 'control' || f.level < 3 || f.build < BALANCE.facilities.buildTime) return null;
  return <mesh ref={ref} geometry={radarModel().dish} position={[...RADAR_AT]} {...SOLID} />;
}
function Scene() {
  const up = useGifts();
  return (
    <>
      <Ground geo={groundModel()} /><AirLayer spots={{ debris: runwayDebris(), luggage: luggageModel(), stuck: cartModel(), flock: flockModel() }} /><Moving /><SquirtView />
      {up.has('balloon') && <Balloon />}
      {up.has('flags') && <mesh geometry={bunting(5, 4.6)} position={[-11.5, 0.1, 13.4]} {...SOLID} />}
    </>
  );
}
function preview() {
  const g = new THREE.Group(), put = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); };
  const base = new Kit().slab(roundRect(15, 10.4, 2), 0.6, C.white, -0.7, { bevel: 0.14 }).slab(roundRect(14.2, 9.6, 1.7), 0.14, C.grass, -0.08, { rough: 0.85 }).slab(roundRect(13.6, 4.6, 0.6, 0, -2.2), 0.06, '#d3d8e0', 0.03).slab(roundRect(14.2, 3, 0.4, 0, 2.4), 0.08, '#5f6a82', 0.04);
  for (let x = -5; x < 6; x += 2) base.flat(1.2, 0.16, C.white, x, 0.13, 2.4); for (const s of [1, -1]) for (let i = 0; i < 4; i++) base.flat(1, 0.3, C.white, s * 6.2, 0.13, 1.5 + i * 0.6); for (let x = -6; x <= 6; x += 2) base.ball(0.1, C.yellow, [x, 0.14, 4.2], { glow: 'always', lo: true }).ball(0.1, C.yellow, [x, 0.14, 0.6], { glow: 'always', lo: true });
  g.add(mesh(base.build()));
  put(mesh(terminalModel(0)), -3.1, 0.06, -2.9, 0, 0.8); put(mesh(terminalModel(1)), -0.5, 0.06, -2.9, 0, 0.8); put(mesh(terminalModel(2)), 2.1, 0.06, -2.9, 0, 0.8); put(mesh(towerModel()), -5.9, 0.06, -1.5, 0, 0.72); put(mesh(treeModel(0)), 6.1, 0.06, -3.6, 0, 0.8);
  put(buildAircraft(aircraftModel('prop', '#ffd43b')).root, 4.9, 0.1, -1.1, 2.5, 0.86); put(buildAircraft(aircraftModel('jet', '#4dabf7')).root, -1.4, 0.12, 2.5, Math.PI / 2, 1.15);
  const up = buildAircraft(aircraftModel('jumbo', '#ff8a5c')); up.gear.visible = false; up.tip.rotation.set(-0.3, 0, 0.16); put(up.root, 4, 4.2, 1.2, 1.9, 0.86); put(car('planetug', '#ffffff'), 4.6, 0.1, 2.8, -Math.PI / 2, 0.8);
  return g;
}

const view: MapView = {
  preview, Scene, Boss: BossView, facility: facilityModel,
  jobs: { welcome: { before: carpetRoll, after: carpet }, loading: { before: parcels, after: loadedCart } },
  signs: { fire: 'drop', rescue: 'heart', works: 'gear', control: 'tower' },
  props: {
    house: { half: 1.45, geo: houseModel, lean: 0.5, sink: 0.3, shade: true },
    // 道路や駐機場をふさがないように、かたむくだけにする
    terminal: { half: 1.5, geo: terminalModel, lean: 0.2, sink: 0.12, shade: true, flame: 3.4 },
    warehouse: { half: 1.7, geo: cargohallModel, lean: 0.34, sink: 0.12, shade: true },
    hangar: { half: 1.9, geo: hangarModel, lean: 0.3, sink: 0.12, shade: true, flame: 3.3 },
    tower: { half: 1.2, geo: towerModel, lean: 0.46, sink: 0.14, shade: true },
    runlight: { half: 0.12, geo: runlightModel, lean: 1.25 },
  },
  Extra: Radar,
  rest(id, level) { if (id !== 'control' || level < 3) return null; const m = new THREE.Mesh(radarModel().dish, plastic); m.position.set(...RADAR_AT); m.rotation.y = 0.5; return m; },
};
export default view;

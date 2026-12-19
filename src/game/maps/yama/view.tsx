import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp01 } from '../../../utils/math';
import { houseModel } from '../../models/buildings';
import { Kit } from '../../models/kit';
import { grove, loadedCart, carpet, carpetRoll, parcels, saplings } from '../../models/jobs';
import { gateModel, gondolaModel, trainCars } from '../../models/railway';
import { bunting } from '../../models/scenery';
import { mesh } from '../../models/still';
import { Ground, SOLID, useGifts } from '../../world/Common';
import { useSim } from '../../world/context';
import type { MapView } from '../../world/mapView';
import { RailLayer } from '../../world/RailLayer';
import { Spots } from '../../world/Spots';
import { BossView, SquirtView } from './BossView';
import { mountY } from './layout';
import { balloonModel, bridgeModel, facilityModel, groundModel, hutModel, lookoutModel, previewBase, railBreak, rockModel, ropewayModel, snagModel, stationModel } from './models';

const S = Math.sin;

/** 滝のあわ。上から下へ、ゆっくり流れる */
function Foam() {
  const sim = useSim(), ref = useRef<THREE.InstancedMesh>(null), N = 12, geo = useMemo(() => new Kit().ball(1, '#ffffff', [0, 0, 0], { lo: true }).build(), []), m = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    for (let i = 0; i < N; i++) {
      const pool = i >= 9, u = (sim.time * (pool ? 0.35 : 0.28) + i * (pool ? 0.33 : 0.111)) % 1, x = pool ? -6.8 + S(i * 2) * 0.3 : -10.6 + u * 3.7, z = -14.3 + S(i * 5.1) * (pool ? 0.5 : 0.34), r = pool ? 0.1 + u * 0.26 : 0.09 + S(u * Math.PI) * 0.07;
      ref.current!.setMatrixAt(i, m.makeScale(r, pool ? r * 0.3 : r, r).setPosition(x, pool ? 0.15 : Math.max(0.16, mountY(x, z) + 0.26), z));
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, SOLID.material, N]} frustumCulled={false} />;
}
/** 追い返したお祝いの熱気球。さわると、くるんと回る */
function Balloon() {
  const sim = useSim(), ref = useRef<THREE.Group>(null), spin = useRef(0);
  useFrame((_, raw) => { const t = sim.time, h = sim.toys.balloon!, g = ref.current!; spin.current += Math.min(raw, 0.1) * (0.16 + h * 5); g.position.set(-11.9 + S(t * 0.5) * 0.14, 5.4 + S(t * 0.9) * 0.22 + S(clamp01(h) * Math.PI) * 0.7, 18.2); g.rotation.set(S(t * 0.7) * 0.03, spin.current, S(t * 0.6) * 0.04); });
  return <group ref={ref}><mesh geometry={balloonModel()} {...SOLID} /></group>;
}
function Scene() {
  const up = useGifts();
  return (
    <>
      <Ground geo={groundModel()} /><Foam /><RailLayer /><Spots models={{ rockfall: rockModel(), stuck: snagModel() }} /><SquirtView />
      {up.has('balloon') && <Balloon />}
      {up.has('flags') && <mesh geometry={bunting(3, 4)} position={[5.6, 0.1, 10.6]} {...SOLID} />}
    </>
  );
}
function preview() {
  const g = new THREE.Group(), put = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, s = 1) => { const o = mesh(geo); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); };
  g.add(mesh(previewBase().build())); put(bridgeModel(), -3.6, -0.66, 2.5, 0, 1);
  trainCars('passenger').forEach((c, i) => put(c, -3.4 + [0, 3.05, 5.75, 8.45][i]!, 0.64, 2.5, -Math.PI / 2));
  put(houseModel(1), 2.6, 0.06, -0.9, 0, 0.8); put(hutModel(), 4.9, 0.06, -1.7, 0, 0.74);
  // 山の上と、ふもとをむすぶロープウェイ
  const a = new THREE.Vector3(3.6, 4.2, -3), b = new THREE.Vector3(-2.3, 5.2, -1.9), d = b.clone().sub(a), k = new Kit();
  k.cube(0.07, 0.07, d.length(), '#5b6478', [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], { rot: new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize())).toArray().slice(0, 3) as [number, number, number] }).cyl(0.14, 0.2, 4.2, '#ffffff', [a.x, 2.1, a.z]).box(0.9, 0.2, 0.3, '#f2604f', [a.x, 4.2, a.z], 0.06).cyl(0.12, 0.14, 1.6, '#a86f44', [b.x, 4.5, b.z]);
  g.add(mesh(k.build())); put(gondolaModel('#ffc02e'), 1, 4.62, -2.5, Math.atan2(d.x, d.z), 1.2);
  return g;
}

const view: MapView = {
  preview, Scene, Boss: BossView, facility: facilityModel,
  jobs: { welcome: { before: carpetRoll, after: carpet }, loading: { before: parcels, after: loadedCart }, plant: { before: saplings, after: grove } },
  signs: { fire: 'drop', rescue: 'heart', works: 'gear', railway: 'train' },
  crack: (i) => (i < 3 ? railBreak() : null),
  props: {
    house: { half: 1.45, geo: houseModel, lean: 0.5, sink: 0.3, shade: true },
    bridge: { half: 0.9, geo: () => bridgeModel(), broken: () => bridgeModel(true), y: 0, lean: 0.05, sink: 0, shade: true },
    station: { half: 0.8, geo: (v) => stationModel(v), broken: (v) => stationModel(v, true), lean: 0.06, sink: 0.04, shade: true },
    gate: { half: 0.14, geo: () => gateModel().post, lean: 1.2 },
    ropeway: { half: 1.1, geo: ropewayModel, lean: 0.2, sink: 0.16, shade: true },
    hut: { half: 1.3, geo: hutModel, lean: 0.42, sink: 0.24, shade: true, flame: 2.9 },
    lookout: { half: 1, geo: lookoutModel, lean: 0.5, sink: 0.2, shade: true },
  },
};
export default view;

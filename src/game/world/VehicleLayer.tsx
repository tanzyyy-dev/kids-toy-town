import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { VEHICLE_SPECS } from '../config/vehicles';
import { blobMaterial, plastic } from '../models/materials';
import { ROAD_Y } from '../models/scenery';
import { vehicleModel, wheelGeometry, type VehicleModel } from '../models/vehicles';
import type { ToyTownSim } from '../sim';
import type { Vehicle } from '../systems/traffic/traffic';
import { clamp01, damp, dampAngle, easeOutBounce } from '../../utils/math';
import { useSim } from './context';

const MAX = 48;
/** 親部品の上に付く部品 */
const PARENT: Record<string, string> = { boom: 'turret', tip: 'boom', hook: 'boom', arm: 'boom', bucket: 'arm' };

interface Rig { root: THREE.Group; parts: Record<string, THREE.Object3D>; model: VehicleModel; a: number; b: number }

function buildRig(v: Vehicle): Rig {
  const model = vehicleModel(v.kind, v.color);
  const root = new THREE.Group();
  const body = new THREE.Mesh(model.body, plastic);
  body.castShadow = true;
  root.add(body);
  const parts: Record<string, THREE.Object3D> = {};
  for (const [name, p] of Object.entries(model.parts)) {
    const m = new THREE.Mesh(p.geo, plastic);
    m.castShadow = true;
    m.position.set(...p.pivot);
    m.rotation.order = 'YXZ';
    parts[name] = m;
  }
  for (const [name, m] of Object.entries(parts)) (parts[PARENT[name] ?? ''] ?? root).add(m);
  return { root, parts, model, a: 0, b: 0 };
}

/** 車種ごとの動く部品 */
function animate(v: Vehicle, r: Rig, sim: ToyTownSim, dt: number) {
  const p = r.parts;
  const on = v.priority && !v.parked;
  for (const n of ['beaconL', 'beaconR']) if (p[n]) {
    // 点滅ではなく、ゆっくり大きくなったり小さくなったり
    const k = on ? 1 + 0.35 * Math.sin(sim.time * 7 + (n === 'beaconL' ? 0 : Math.PI)) : 0.85;
    p[n]!.scale.setScalar(k);
  }
  if (p.bed) { r.a = damp(r.a, v.workAt ? 0.5 + 0.5 * Math.sin(sim.time * 1.8) : 0, 4, dt); p.bed.rotation.x = -r.a * 0.75; }
  if (p.top) {
    p.top.position.y = 0.94 + Math.abs(Math.sin(sim.time * 4 + v.id)) * 0.12;
    p.top.rotation.y = Math.sin(sim.time * 1.6 + v.id) * 0.5;
  }
  // 現場のほうを向いて働く。帰るときは、腕をたたむ
  const t = v.workAt, aim = t ? Math.atan2(t.x - v.x, t.z - v.z) - v.heading : 0;
  if (v.kind === 'ladder') {
    r.a = damp(r.a, t ? 1 : 0, 1.8, dt); r.b = dampAngle(r.b, aim, 2.5, dt);
    p.turret!.rotation.y = r.b; p.boom!.rotation.x = -0.06 - r.a * 0.72; p.tip!.position.z = 0.1 + r.a * 1.75;
  }
  if (v.kind === 'crane') {
    r.a = damp(r.a, t ? 1 : 0, 2, dt); r.b = dampAngle(r.b, aim, 2.5, dt);
    p.turret!.rotation.y = r.b; p.boom!.rotation.x = -(0.06 + r.a * (0.62 + Math.sin(sim.time * 2.2) * 0.12));
    p.hook!.rotation.x = -p.boom!.rotation.x + Math.sin(sim.time * 2.6) * 0.12 * r.a; p.hook!.scale.y = 0.35 + r.a * 0.75;
  }
  if (p.fork) { r.a = damp(r.a, t ? 0.5 + 0.5 * Math.sin(sim.time * 2.4) : v.speed > 0.2 ? 0.12 : 0, 4, dt); p.fork.position.y = 0.24 + r.a * 1.05; }
  if (p.cannon) { r.a = damp(r.a, t ? 1 : 0, 3, dt); r.b = dampAngle(r.b, aim, 2.5, dt); p.cannon.rotation.set(-r.a * (0.22 + Math.sin(sim.time * 2) * 0.06), r.b, 0); }
  if (p.lift) { r.a = damp(r.a, t ? 0.82 + Math.sin(sim.time * 1.2) * 0.18 : 0, 1.8, dt); p.lift.position.y = 1.06 + r.a * 0.95; p.scissor!.scale.set(1, 0.24 + r.a * 0.95, 1.5 - r.a * 0.6); }
  if (p.drum) { p.drum.rotation.x = v.wheel * 0.6 + (t ? Math.sin(sim.time * 1.6) * 1.2 : 0); }
  if (p.sign) { p.sign.position.y = 1.3 + Math.abs(Math.sin(sim.time * 2.4)) * 0.06; if (t) p.sign.rotation.y = Math.sin(sim.time * 2) * 0.6; else p.sign.rotation.y *= 0.9; }
  if (p.brushL) { r.a = damp(r.a, t || v.speed > 0.3 ? 1 : 0, 3, dt); r.b += r.a * dt * 7; p.brushL.rotation.y = r.b; p.brushR!.rotation.y = -r.b; }
  if (v.kind === 'excavator') {
    r.a = damp(r.a, t ? 1 : 0, 3, dt); r.b = dampAngle(r.b, aim, 2.5, dt);
    const c = sim.time * 2.6, dig = Math.sin(c) * r.a;
    p.turret!.rotation.y = r.b; p.boom!.rotation.x = -0.85 + dig * 0.24; p.arm!.rotation.x = 1.95 + dig * 0.35; p.bucket!.rotation.x = 0.4 + Math.cos(c) * 0.6 * r.a;
  }
}

/** 全車両。車が増減したときだけ React が動き、走行中の更新は Object3D に直接書く。 */
export function VehicleLayer() {
  const sim = useSim();
  const [, bump] = useState(0);
  const rigs = useRef(new Map<number, Rig>());
  const group = useRef<THREE.Group>(null);
  const wheels = useRef<THREE.InstancedMesh>(null);
  const blobs = useRef<THREE.InstancedMesh>(null);
  const blobGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), w: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), s: new THREE.Vector3() }), []);

  useEffect(() => {
    const sync = () => {
      const alive = new Set(sim.traffic.vehicles.map((v) => v.id));
      for (const [id, r] of rigs.current) if (!alive.has(id)) { r.root.removeFromParent(); rigs.current.delete(id); }
      for (const v of sim.traffic.vehicles) if (!rigs.current.has(v.id)) {
        const r = buildRig(v);
        rigs.current.set(v.id, r);
        group.current?.add(r.root);
      }
      bump((n) => n + 1);
    };
    sim.traffic.onListChange = sync;
    sync();
    const map = rigs.current;
    return () => { sim.traffic.onListChange = () => {}; map.forEach((r) => r.root.removeFromParent()); map.clear(); };
  }, [sim]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const W = wheels.current, B = blobs.current;
    if (!W || !B) return;
    let wi = 0, bi = 0;
    for (const v of sim.traffic.vehicles) {
      const r = rigs.current.get(v.id);
      if (!r) continue;
      const drop = v.appear < 1 ? (1 - easeOutBounce(clamp01(v.appear))) * 9 : 0;
      const hop = Math.sin(Math.min(v.hop, 1) * Math.PI) * 0.45;
      const squash = 1 + Math.sin(v.hop * Math.PI * 2) * 0.09;
      const bob = v.speed > 0.3 ? Math.sin(sim.time * 13 + v.id) * 0.012 : 0;
      const lx = Math.cos(v.heading) * v.nudge, lz = -Math.sin(v.heading) * v.nudge;
      r.root.position.set(v.x + lx, v.y + ROAD_Y + hop + drop + bob, v.z + lz);
      r.root.rotation.set(-v.pitch, v.heading + v.nudge * 0.12, Math.sin(v.wobble * 18) * v.wobble * 0.14 - v.steer * Math.min(v.speed, 3) * 0.035, 'YXZ');
      r.root.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      r.root.visible = !v.hidden;
      animate(v, r, sim, dt);
      if (v.hidden) continue;
      r.root.updateMatrix();
      r.model.wheels.forEach(([x, y, z, rad], i) => {
        tmp.e.set(v.wheel, i < 2 ? v.steer : 0, 0);
        tmp.m.compose(tmp.p.set(x, y, z), tmp.q.setFromEuler(tmp.e), tmp.s.setScalar(rad));
        W.setMatrixAt(wi++, tmp.w.multiplyMatrices(r.root.matrix, tmp.m));
      });
      const k = 1 - Math.min(0.5, drop * 0.06 + hop * 0.4);
      tmp.e.set(-v.pitch, v.heading, 0);
      tmp.m.compose(tmp.p.set(v.x + lx, v.y + ROAD_Y + 0.012, v.z + lz), tmp.q.setFromEuler(tmp.e), tmp.s.set(2.25 * k, 1, (VEHICLE_SPECS[v.kind].length + 0.9) * k));
      B.setMatrixAt(bi++, tmp.m);
    }
    W.count = wi; B.count = bi;
    W.instanceMatrix.needsUpdate = B.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <group ref={group} />
      <instancedMesh ref={wheels} args={[wheelGeometry(), plastic, MAX * 4]} frustumCulled={false} />
      <instancedMesh ref={blobs} args={[blobGeo, blobMaterial(), MAX]} frustumCulled={false} renderOrder={1} />
    </>
  );
}

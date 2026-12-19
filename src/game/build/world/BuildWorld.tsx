import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { C } from '../../config/palette';
import { blobMaterial, nightUniform, particleMaterial, plastic } from '../../models/materials';
import { peopleParts } from '../../models/people';
import { wheelGeometry } from '../../models/vehicles';
import { clamp, clamp01, damp, smooth } from '../../../utils/math';
import { findBlock } from '../index';
import { blocksUpToStage } from '../logic';
import { LANES, laneAt } from '../paths';
import type { BuildEvent, BuildSiteSim } from '../sim';
import type { BlockDef, BlockShape, BuildWorkDef, BuildWorkSave } from '../types';
import {
  blockGeometry,
  buildSiteCraneModel,
  buildSiteGroundModel,
  buildTruckModel,
  castleDoorGeo,
  drawbridgeGeo,
  flagGeo,
  miniFloatGeo,
  siteGearModel,
  unownedLotGeo,
} from './blockModels';
import { doneDecorModel, lampSpots } from './siteDecor';
import { DinoGimmicks, ShipGimmicks, SpaceGimmicks } from './themeGimmicks';

const SHAPES: readonly BlockShape[] = ['brick', 'slab', 'arch', 'cone', 'turret', 'battlement', 'prow', 'cabin', 'rail', 'funnel', 'lifeboat'];
const SOLID = { material: plastic, castShadow: true, receiveShadow: true } as const;
const MAX_PARTICLES = 180;

interface Bit {
  on: boolean; t: number; life: number; x: number; y: number; z: number;
  vx: number; vy: number; vz: number; g: number; size: number; rx: number; ry: number; spin: number;
}

/**
 * 設置済みブロックを形状ごとの InstancedMesh でまとめて描画。
 * 300ブロックすべてを描いても、ドローコールは使っている形の数だけ。
 */
function PlacedBlocks({ sim, def, getSave }: { sim: BuildSiteSim; def: BuildWorkDef; getSave: () => BuildWorkSave }) {
  const meshRefs = useRef<Partial<Record<BlockShape, THREE.InstancedMesh | null>>>({});
  const allBlocks = useMemo(() => blocksUpToStage(def, def.stages.length - 1), [def]);
  const byShape = useMemo(() => {
    const out = Object.fromEntries(SHAPES.map((s) => [s, [] as BlockDef[]])) as Record<BlockShape, BlockDef[]>;
    for (const b of allBlocks) out[b.shape].push(b);
    return out;
  }, [allBlocks]);
  const geos = useMemo(() => Object.fromEntries(SHAPES.filter((s) => byShape[s].length).map((s) => [s, blockGeometry(s)])) as Record<BlockShape, THREE.BufferGeometry>, [byShape]);
  const T = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), c: new THREE.Color() }), []);

  const drawn = useRef({ key: '', moving: false });
  useFrame(() => {
    const ws = getSave(), d = drawn.current;
    // 置いたブロックが変わったときと、弾んでいるあいだだけ描き直す
    const key = `${ws.placed.length}:${ws.placed.at(-1) ?? ''}`, moving = sim.bounces.size > 0;
    if (key === d.key && !moving && !d.moving) return;
    d.key = key; d.moving = moving;
    const placedSet = new Set(ws.placed);
    const [ox, oz] = def.site.origin;
    for (const shape of SHAPES) {
      const mesh = meshRefs.current[shape];
      const list = byShape[shape];
      if (!mesh) continue;
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        if (!placedSet.has(b.id)) {
          T.m.makeScale(0, 0, 0);
          mesh.setMatrixAt(i, T.m);
          continue;
        }
        const rem = sim.bounces.get(b.id) ?? 0;
        const bounce = rem > 0 ? Math.sin((rem / 0.42) * Math.PI * 2) * (rem / 0.42) * 0.14 : 0;
        const sx = b.scale[0] * (1 + bounce * 0.6);
        const sy = b.scale[1] * (1 - bounce * 0.8);
        const sz = b.scale[2] * (1 + bounce * 0.6);
        T.m.compose(
          T.p.set(ox + b.pos[0], b.pos[1], oz + b.pos[2]),
          T.q.setFromEuler(T.e.set(0, b.rotY, 0)),
          T.s.set(sx, sy, sz),
        );
        mesh.setMatrixAt(i, T.m);
        mesh.setColorAt(i, T.c.set(b.color));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      {SHAPES.map((shape) => {
        const count = byShape[shape].length;
        return count > 0 && (
          <instancedMesh
            key={shape}
            ref={(m) => { meshRefs.current[shape] = m; }}
            args={[geos[shape], plastic, count]}
            castShadow
            receiveShadow
            frustumCulled={false}
          />
        );
      })}
    </>
  );
}

/** 搬入トラック・荷降ろしパレット上のブロック・タワークレーン（移動中ブロック含む） */
function CraneAndTruck({ sim, def }: { sim: BuildSiteSim; def: BuildWorkDef }) {
  const mastH = def.site.theme === 'space' ? 13.2 : 10.6;
  const craneTopY = mastH + 0.8;
  const craneM = useMemo(() => buildSiteCraneModel(mastH), [mastH]);
  const truckM = useMemo(buildTruckModel, []);
  const wheelGeo = useMemo(wheelGeometry, []);
  const craneRef = useRef<THREE.Group>(null), jibRef = useRef<THREE.Group>(null);
  const trolleyRef = useRef<THREE.Group>(null);
  const cableRef = useRef<THREE.Mesh>(null);
  const hookRef = useRef<THREE.Group>(null);
  const heldRef = useRef<THREE.Mesh>(null);
  const heldMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 }), []);
  const truckRef = useRef<THREE.Group>(null);
  const palletMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const cargoMeshes = useRef<(THREE.Mesh | null)[]>([]);
  const brickGeo = useMemo(() => blockGeometry('brick'), []);
  const cableGeo = useMemo(() => new THREE.CylinderGeometry(0.032, 0.032, 1, 6), []);
  const cableMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3b4152', roughness: 0.7 }), []);
  const cargoMats = useMemo(() => Array.from({ length: 10 }, () => new THREE.MeshStandardMaterial({ roughness: 0.42 })), []);
  const palletMats = useMemo(() => Array.from({ length: 10 }, () => new THREE.MeshStandardMaterial({ roughness: 0.42 })), []);

  useFrame(() => {
    const c = sim.crane;
    // 大完成したら、クレーンは小さくたたまれていなくなる
    if (craneRef.current) { craneRef.current.visible = sim.tidy < 1; craneRef.current.scale.setScalar(Math.max(0.001, 1 - smooth(sim.tidy * 1.6))); }
    if (jibRef.current) jibRef.current.rotation.y = c.yaw;
    if (trolleyRef.current) trolleyRef.current.position.set(0, 0.1, clamp(c.reach, 1.5, 17.2));
    const drop = Math.max(0.4, craneTopY - c.hookY);
    if (cableRef.current) {
      cableRef.current.position.y = -drop / 2 + 0.3;
      cableRef.current.scale.set(1, drop, 1);
    }
    if (hookRef.current) hookRef.current.position.y = -drop + 0.1;

    if (heldRef.current) {
      const b = c.blockId ? findBlock(def, c.blockId) : undefined;
      if (b) {
        heldRef.current.visible = true;
        heldRef.current.geometry = blockGeometry(b.shape);
        heldMat.color.set(b.color);
        heldRef.current.position.set(0, -b.scale[1] - 0.12, 0);
        heldRef.current.scale.set(b.scale[0], b.scale[1], b.scale[2]);
        heldRef.current.rotation.y = b.rotY - c.yaw;
      } else {
        heldRef.current.visible = false;
      }
    }

    if (truckRef.current) {
      truckRef.current.visible = sim.truck.visible;
      truckRef.current.position.set(sim.truck.x, 0.08, sim.truck.z);
      truckRef.current.rotation.y = sim.truck.heading;
      for (let i = 0; i < 10; i++) {
        const m = cargoMeshes.current[i];
        const id = sim.truck.cargo[i];
        if (!m) continue;
        if (!id) { m.visible = false; continue; }
        const b = findBlock(def, id);
        if (!b) { m.visible = false; continue; }
        m.visible = true;
        cargoMats[i]!.color.set(b.color);
        const col = i % 2, row = Math.floor(i / 2) % 3, tier = Math.floor(i / 6);
        m.position.set((col - 0.5) * 0.72, 0.72 + tier * 0.58, -1.35 + row * 0.68);
        m.scale.set(0.62, 0.52, 0.6);
      }
    }

    for (let i = 0; i < 10; i++) {
      const m = palletMeshes.current[i];
      const id = sim.pallet[i];
      if (!m) continue;
      if (!id) { m.visible = false; continue; }
      const b = findBlock(def, id);
      if (!b) { m.visible = false; continue; }
      m.visible = true;
      palletMats[i]!.color.set(b.color);
      const col = i % 3, row = Math.floor(i / 3) % 2, tier = Math.floor(i / 6);
      m.position.set(def.site.unloadAt[0] + (col - 1) * 0.72, 0.28 + tier * 0.58, def.site.unloadAt[1] + (row - 0.5) * 0.74);
      m.scale.set(0.64, 0.54, 0.64);
    }
  });

  useEffect(() => () => {
    heldMat.dispose(); cableGeo.dispose(); cableMat.dispose();
    cargoMats.forEach((m) => m.dispose());
    palletMats.forEach((m) => m.dispose());
  }, [heldMat, cableGeo, cableMat, cargoMats, palletMats]);

  const [kx, kz] = def.site.craneAt;
  return (
    <>
      <group ref={craneRef} position={[kx, 0.08, kz]}>
        <mesh geometry={craneM.mast} {...SOLID} />
        <group ref={jibRef} position={[0, mastH + 0.35, 0]}>
          <mesh geometry={craneM.jib} {...SOLID} />
          <group ref={trolleyRef}>
            <mesh geometry={craneM.trolley} {...SOLID} />
            <mesh ref={cableRef} geometry={cableGeo} material={cableMat} />
            <group ref={hookRef}>
              <mesh geometry={craneM.hook} {...SOLID} />
              <mesh ref={heldRef} geometry={brickGeo} material={heldMat} castShadow visible={false} />
            </group>
          </group>
        </group>
      </group>

      <group ref={truckRef} visible={false}>
        <mesh geometry={truckM} {...SOLID} />
        {[[-0.78, 0.34, 1.18], [0.78, 0.34, 1.18], [-0.78, 0.34, -1.05], [0.78, 0.34, -1.05]].map(([wx, wy, wz], i) => (
          <mesh key={i} geometry={wheelGeo} position={[wx, wy, wz]} scale={0.38} {...SOLID} />
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={i} ref={(m) => { cargoMeshes.current[i] = m; }} geometry={brickGeo} material={cargoMats[i]} castShadow visible={false} />
        ))}
      </group>

      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} ref={(m) => { palletMeshes.current[i] = m; }} geometry={brickGeo} material={palletMats[i]} castShadow visible={false} />
      ))}
    </>
  );
}

/** 現場で応援したり働くおもちゃの作業員 */
function Workers({ sim }: { sim: BuildSiteSim }) {
  const parts = useMemo(peopleParts, []);
  const refs = useRef<(THREE.Group | null)[]>([]), hatRefs = useRef<(THREE.Mesh | null)[]>([]), hairRefs = useRef<(THREE.Mesh | null)[]>([]);
  const hair = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a5238', roughness: 0.6 }), []);
  const shirts = useMemo(() => ['#ff9a3d', '#3f9ee8', '#4fbf7a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 })), []);
  const hats = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffcf3a', roughness: 0.35 }), []);
  const pants = useMemo(() => new THREE.MeshStandardMaterial({ color: '#33507a', roughness: 0.55 }), []);

  useEffect(() => () => { shirts.forEach((m) => m.dispose()); hats.dispose(); hair.dispose(); pants.dispose(); }, [shirts, hats, hair, pants]);

  useFrame(() => {
    sim.workers.forEach((w, i) => {
      const g = refs.current[i];
      if (!g) return;
      const hop = w.cheer > 0 ? Math.abs(Math.sin(w.bob)) * 0.45 : Math.abs(Math.sin(w.bob)) * 0.06;
      g.position.set(w.x, 0.08 + hop, w.z);
      g.rotation.y = w.heading;
      // 工事が終わったら、ヘルメットをぬいで作品を眺める
      const off = sim.tidy > 0.5;
      hatRefs.current[i]!.visible = !off; hairRefs.current[i]!.visible = off;
    });
  });

  return (
    <>
      {sim.workers.map((w, i) => (
        <group key={w.id} ref={(g) => { refs.current[i] = g; }} scale={1.1}>
          <mesh geometry={parts.torso} material={shirts[i % shirts.length]} castShadow />
          <mesh geometry={parts.head} position={[0, 1.32, 0]} {...SOLID} />
          <mesh ref={(m) => { hatRefs.current[i] = m; }} geometry={parts.hat} position={[0, 1.32, 0]} material={hats} castShadow />
          <mesh ref={(m) => { hairRefs.current[i] = m; }} geometry={parts.hair} position={[0, 1.32, 0]} material={hair} castShadow visible={false} />
          <mesh geometry={parts.leg} position={[-0.12, 0.54, 0]} material={pants} castShadow />
          <mesh geometry={parts.leg} position={[0.12, 0.54, 0]} material={pants} castShadow />
        </group>
      ))}
    </>
  );
}

/** 段階完成ごとに解放される、お城の楽しいギミック */
function CastleGimmicks({ sim, def, getSave }: { sim: BuildSiteSim; def: BuildWorkDef; getSave: () => BuildWorkSave }) {
  const doorL = useRef<THREE.Mesh>(null), doorR = useRef<THREE.Mesh>(null);
  const gDoorL = useRef<THREE.Mesh>(null), gDoorR = useRef<THREE.Mesh>(null);
  const bridge = useRef<THREE.Mesh>(null);
  const flag1 = useRef<THREE.Mesh>(null), flag2 = useRef<THREE.Mesh>(null), flag3 = useRef<THREE.Mesh>(null);
  const fDrops = useRef<THREE.InstancedMesh>(null);
  const floatRefs = useRef<(THREE.Mesh | null)[]>([]);
  const lanternMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe57f', emissive: '#ffcf3a', emissiveIntensity: 0.65, roughness: 0.2 }), []);
  const waterMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a8ecff', roughness: 0.1 }), []);
  const dropGeo = useMemo(() => new THREE.SphereGeometry(0.09, 7, 5), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const [vis, setVis] = useState({ s1: false, s2: false, s3: false });

  useFrame(() => {
    const ws = getSave();
    const s1 = ws.completedStages.includes(0);
    const s2 = ws.completedStages.includes(1);
    const s3 = ws.completedStages.includes(2);
    if (s1 !== vis.s1 || s2 !== vis.s2 || s3 !== vis.s3) setVis({ s1, s2, s3 });

    const t = sim.time;
    const gm = sim.gimmick;
    if (doorL.current) doorL.current.rotation.y = -gm.gateAngle;
    if (doorR.current) doorR.current.rotation.y = Math.PI + gm.gateAngle;
    if (gDoorL.current) gDoorL.current.rotation.y = -gm.grandGateAngle;
    if (gDoorR.current) gDoorR.current.rotation.y = Math.PI + gm.grandGateAngle;
    if (bridge.current) bridge.current.rotation.x = -gm.drawbridgeAngle;

    const fw = 0.16 + gm.flagBoost * 0.45;
    if (flag1.current) flag1.current.rotation.y = Math.sin(t * 3.2) * fw;
    if (flag2.current) flag2.current.rotation.y = Math.sin(t * 3.6 + 1) * fw;
    if (flag3.current) flag3.current.rotation.y = Math.sin(t * 2.9 + 2) * (fw + 0.08);

    lanternMat.emissiveIntensity = 0.55 + Math.sin(t * 3) * 0.18 + gm.lightsPulse * 1.4;

    if (fDrops.current && s3) {
      const power = 1 + gm.fountainBoost * 0.9;
      for (let i = 0; i < 24; i++) {
        const u = (t * 0.95 + i / 24 * 3) % 1;
        const a = (i / 6) * Math.PI * 2 + Math.floor(i / 6) * 0.45;
        const r = u * 0.85;
        m.makeScale(1.1 - u * 0.5, 1.1 - u * 0.5, 1.1 - u * 0.5)
          .setPosition(Math.cos(a) * r, 1.55 + (u * 2.2 - u * u * 3.1) * power, Math.sin(a) * r);
        fDrops.current.setMatrixAt(i, m);
      }
      fDrops.current.instanceMatrix.needsUpdate = true;
    }

    if (s3) {
      const pr = gm.paradeOn ? 1.55 : 0.45;
      floatRefs.current.forEach((f, i) => {
        if (!f) return;
        const a = gm.paradeT * pr + (i / 3) * Math.PI * 2 + t * 0.25;
        const p = laneAt(LANES.castle, a);
        f.position.set(p.x, 0.06, p.z);
        f.rotation.y = p.yaw;
      });
    }
  });

  useEffect(() => () => { lanternMat.dispose(); waterMat.dispose(); dropGeo.dispose(); }, [lanternMat, waterMat, dropGeo]);

  const [ox, oz] = def.site.origin;
  const innerDoor = useMemo(() => castleDoorGeo(0.56, 1.0), []);
  const grandDoor = useMemo(() => castleDoorGeo(0.76, 1.2), []);
  const bridgeG = useMemo(drawbridgeGeo, []);
  const fRed = useMemo(() => flagGeo(C.red), []);
  const fBlue = useMemo(() => flagGeo(C.blue), []);
  const fYellow = useMemo(() => flagGeo(C.yellow), []);
  const fl1 = useMemo(() => miniFloatGeo(C.pink), []);
  const fl2 = useMemo(() => miniFloatGeo(C.blue), []);
  const fl3 = useMemo(() => miniFloatGeo(C.yellow), []);

  return (
    <group position={[ox, 0, oz]}>
      {vis.s1 && (
        <>
          <mesh ref={doorL} geometry={innerDoor} position={[-0.56, 0.4, 1.62]} {...SOLID} />
          <mesh ref={doorR} geometry={innerDoor} position={[0.56, 0.4, 1.62]} {...SOLID} />
          <mesh ref={flag1} geometry={fRed} position={[0, 5.88, -0.35]} {...SOLID} />
          <mesh ref={flag2} geometry={fBlue} position={[-1.65, 3.82, -1.55]} {...SOLID} />
        </>
      )}
      {vis.s2 && (
        <>
          <mesh ref={bridge} geometry={bridgeG} position={[0, 0.3, 4.1]} {...SOLID} />
          <mesh ref={gDoorL} geometry={grandDoor} position={[-0.76, 0.38, 3.68]} {...SOLID} />
          <mesh ref={gDoorR} geometry={grandDoor} position={[0.76, 0.38, 3.68]} {...SOLID} />
          {[[-4.3, 3.6], [4.3, 3.6], [-4.3, -4.1], [4.3, -4.1]].map(([lx, lz], i) => (
            <mesh key={i} material={lanternMat} position={[lx, 2.75, lz! + (lz! > 0 ? 0.85 : -0.85)]}>
              <sphereGeometry args={[0.2, 10, 8]} />
            </mesh>
          ))}
        </>
      )}
      {vis.s3 && (
        <>
          <mesh ref={flag3} geometry={fYellow} position={[0, 10.02, -4.98]} scale={1.25} {...SOLID} />
          <group position={[0, 0, 6.2]}>
            <instancedMesh ref={fDrops} args={[dropGeo, waterMat, 24]} frustumCulled={false} />
          </group>
          {[fl1, fl2, fl3].map((geo, i) => (
            <mesh key={i} ref={(m) => { floatRefs.current[i] = m; }} geometry={geo} {...SOLID} />
          ))}
        </>
      )}
    </group>
  );
}

/** 工事の物と、大完成したあとの景色を入れかえる。夜は街灯の足もとも明るくする */
function SiteScenery({ sim, def }: { sim: BuildSiteSim; def: BuildWorkDef }) {
  const gear = useRef<THREE.Mesh>(null), done = useRef<THREE.Mesh>(null), pools = useRef<THREE.InstancedMesh>(null);
  const [tidied, setTidied] = useState(sim.tidy > 0);
  const gearGeo = useMemo(() => siteGearModel(def.site), [def]);
  const doneGeo = useMemo(() => (tidied ? doneDecorModel(def.site) : null), [def, tidied]);
  const poolGeo = useMemo(() => new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), []);
  const poolMat = useMemo(() => { const m = blobMaterial().clone(); m.color.set('#ffca6b'); m.blending = THREE.AdditiveBlending; m.opacity = 0; return m; }, []);
  const spots = useMemo(() => lampSpots(def.site.theme, tidied), [def, tidied]);
  useEffect(() => { const m = new THREE.Matrix4(); spots.forEach(([x, z], i) => pools.current!.setMatrixAt(i, m.makeTranslation(x, 0.19, z))); pools.current!.instanceMatrix.needsUpdate = true; }, [spots]);
  useEffect(() => () => { poolGeo.dispose(); poolMat.dispose(); }, [poolGeo, poolMat]);
  useFrame(() => {
    if (sim.tidy > 0 !== tidied) setTidied(sim.tidy > 0);
    const g = gear.current!;
    g.visible = sim.tidy < 1; g.scale.y = Math.max(0.001, 1 - smooth(sim.tidy * 1.8));
    // 低いところから、ぽんと育つ
    if (done.current) { const u = clamp01(sim.tidy * 1.7 - 0.7); done.current.scale.y = u >= 1 ? 1 : Math.max(0.001, smooth(u) + Math.sin(u * Math.PI) * 0.12); }
    const p = pools.current!;
    p.visible = nightUniform.value > 0.05; poolMat.opacity = nightUniform.value * 0.5;
  });
  return (
    <>
      <mesh ref={gear} geometry={gearGeo} {...SOLID} visible={sim.tidy < 1} />
      {doneGeo && <mesh ref={done} geometry={doneGeo} {...SOLID} />}
      <instancedMesh key={spots.length} ref={pools} args={[poolGeo, poolMat, spots.length]} frustumCulled={false} renderOrder={2} visible={false} />
    </>
  );
}

/** 建築現場のパーティクル（星・紙吹雪・花火・しぶき・土けむり） */
function BuildParticles({ sim }: { sim: BuildSiteSim }) {
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.24, 1), []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const pool = useRef({ next: 0, live: 0, bits: Array.from({ length: MAX_PARTICLES }, (): Bit => ({ on: false, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, size: 1, rx: 0, ry: 0, spin: 0 })) });
  const T = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), c: new THREE.Color() }), []);

  useEffect(() => sim.on((e: BuildEvent) => {
    if (e.type !== 'fx' || !mesh.current) return;
    const p = pool.current;
    const palette = e.kind === 'water'
      ? ['#8fdcff', '#c5efff', '#6ccbf7']
      : e.kind === 'puff'
        ? ['#fffdf7', '#f0e9da']
        : ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#ff9ec4', '#b197fc'];
    for (let i = 0; i < e.n; i++) {
      const k = p.next++ % MAX_PARTICLES;
      const b = p.bits[k]!;
      const a = Math.random() * Math.PI * 2;
      const spd = e.kind === 'firework' ? 2.8 + Math.random() * 2.5 : e.kind === 'confetti' ? 2.2 + Math.random() * 2.0 : 1.4 + Math.random() * 1.6;
      Object.assign(b, {
        on: true, t: 0, x: e.x, y: e.y, z: e.z,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd,
        vy: e.kind === 'firework' ? (Math.random() - 0.15) * 4.2 : e.kind === 'puff' ? 0.9 + Math.random() : 2.8 + Math.random() * 2.4,
        g: e.kind === 'firework' ? 2.2 : e.kind === 'confetti' ? 4.2 : e.kind === 'puff' ? 0.2 : 5.5,
        life: e.kind === 'firework' ? 1.5 + Math.random() * 0.6 : e.kind === 'confetti' ? 2.1 + Math.random() * 0.9 : 0.95 + Math.random() * 0.4,
        size: e.kind === 'firework' ? 1.15 : e.kind === 'puff' ? 1.45 : 0.95,
        rx: Math.random() * 6, ry: Math.random() * 6, spin: (Math.random() - 0.5) * 6,
      });
      mesh.current.setColorAt(k, T.c.set(palette[k % palette.length]!));
    }
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    p.live = 4;
  }), [sim, T]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    const p = pool.current;
    if (!mesh.current) return;
    mesh.current.visible = p.live > 0;
    if (p.live <= 0) return;
    p.live -= dt;
    p.bits.forEach((b, i) => {
      if (b.on) {
        b.t += dt;
        if (b.t >= b.life) b.on = false;
        b.vy -= b.g * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      }
      const u = clamp01(b.t / b.life);
      const s = b.on ? b.size * Math.min(1, u * 6) * (1 - Math.max(0, u - 0.6) / 0.4) : 0;
      T.m.compose(
        T.p.set(b.x, Math.max(0.15, b.y), b.z),
        T.q.setFromEuler(T.e.set(b.rx + b.t * b.spin, b.ry + b.t * b.spin, 0)),
        T.s.setScalar(Math.max(0, s)),
      );
      mesh.current!.setMatrixAt(i, T.m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  useEffect(() => () => geo.dispose(), [geo]);
  return <instancedMesh ref={mesh} args={[geo, particleMaterial, MAX_PARTICLES]} frustumCulled={false} visible={false} />;
}

/**
 * 既存タウンの隣に物理的につながる建築エリア。
 * 同一 Canvas・同一カメラ・同一照明の中で、タウンと同時にシミュレーションを進める。
 */
export function BuildWorld({
  sim,
  def,
  owned,
  getSave,
}: {
  sim: BuildSiteSim;
  def: BuildWorkDef;
  owned: boolean;
  getSave: () => BuildWorkSave;
}) {
  const groundGeo = useMemo(() => buildSiteGroundModel(def.site), [def.site]);
  const unownedGeo = useMemo(() => unownedLotGeo(def.site), [def.site]);
  const rootRef = useRef<THREE.Group>(null);
  const wasOwned = useRef(owned);
  const slideX = useRef(0);
  const slideZ = useRef(0);
  const isNorth = def.site.offset[1] < -20;

  // 用地を新しく購入したとき、隣の方向からスライドしてカチッと接続する
  useEffect(() => {
    if (!wasOwned.current && owned) {
      if (isNorth) slideZ.current = -18;
      else slideX.current = 18;
    }
    wasOwned.current = owned;
  }, [owned, isNorth]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    if (owned) sim.update(dt);
    if (rootRef.current) {
      slideX.current = damp(slideX.current, 0, 5.5, dt);
      slideZ.current = damp(slideZ.current, 0, 5.5, dt);
      const slide = Math.abs(slideX.current) + Math.abs(slideZ.current);
      const snapBounce = slide > 0.08 ? Math.sin(slide * 0.5) * 0.08 : 0;
      rootRef.current.position.set(def.site.offset[0] + slideX.current, snapBounce, def.site.offset[1] + slideZ.current);
    }
  }, -1);

  return (
    <group ref={rootRef} position={[def.site.offset[0], 0, def.site.offset[1]]}>
      {!owned ? (
        <mesh geometry={unownedGeo} material={plastic} receiveShadow />
      ) : (
        <>
          <mesh geometry={groundGeo} {...SOLID} />
          <SiteScenery sim={sim} def={def} />
          <PlacedBlocks sim={sim} def={def} getSave={getSave} />
          {def.site.theme === 'ship' ? (
            <ShipGimmicks sim={sim} def={def} getSave={getSave} />
          ) : def.site.theme === 'space' ? (
            <SpaceGimmicks sim={sim} def={def} getSave={getSave} />
          ) : def.site.theme === 'dino' ? (
            <DinoGimmicks sim={sim} def={def} getSave={getSave} />
          ) : (
            <CastleGimmicks sim={sim} def={def} getSave={getSave} />
          )}
          <CraneAndTruck sim={sim} def={def} />
          <Workers sim={sim} />
          <BuildParticles sim={sim} />
        </>
      )}
    </group>
  );
}

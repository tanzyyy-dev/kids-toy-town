import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { C } from '../../config/palette';
import { nightUniform, particleMaterial, plastic } from '../../models/materials';
import { peopleParts } from '../../models/people';
import { wheelGeometry } from '../../models/vehicles';
import { clamp, clamp01, damp, lerp, smooth } from '../../../utils/math';
import { findBlock } from '../index';
import { blocksUpToStage } from '../logic';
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
} from './blockModels';

const SHAPES: readonly BlockShape[] = ['brick', 'slab', 'arch', 'cone', 'turret', 'battlement'];
const SOLID = { material: plastic, castShadow: true, receiveShadow: true } as const;
const MAX_PARTICLES = 180;

interface Bit {
  on: boolean; t: number; life: number; x: number; y: number; z: number;
  vx: number; vy: number; vz: number; g: number; size: number; rx: number; ry: number; spin: number;
}

/** 建築現場専用のカメラ（縦画面・横画面・お祝い周回に対応） */
function BuildCamera({ sim, def }: { sim: BuildSiteSim; def: BuildWorkDef }) {
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const size = useThree((s) => s.size);
  const st = useRef({ yaw: 0.62, zoom: 1 });
  useEffect(() => {
    const cam = { zoom: 1, panX: 0, panZ: 0 };
    if (__DEBUG_TOOLS__) Object.assign(window, { __buildView: cam });
  }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    const aspect = size.width / size.height;
    const wide = smooth((aspect - 0.7) / 0.75);

    const celeb = sim.celebrating;
    const baseAz = lerp(0.55, 0.62, wide);
    const targetAz = celeb
      ? baseAz + Math.sin(celeb.t * (celeb.stage === 2 ? 0.85 : 0.65)) * (celeb.stage === 2 ? 0.85 : 0.35)
      : baseAz;
    st.current.yaw = damp(st.current.yaw, targetAz, 2.2, dt);

    const targetZoom = celeb ? def.stages[celeb.stage]?.celebration.cameraZoom ?? 1.1 : 1;
    st.current.zoom = damp(st.current.zoom, targetZoom, 2.4, dt);

    const az = st.current.yaw;
    const el = lerp(0.68, 0.62, wide);
    const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const up = new THREE.Vector3().crossVectors(dir, right);

    const hx = lerp(11.8, def.site.tray.halfX + 0.6, wide);
    const hz = lerp(10.8, def.site.tray.halfZ + 0.6, wide);
    let w = 0, lo = Infinity, hi = -Infinity;
    for (const x of [-hx, hx]) {
      for (const z of [-hz, hz]) {
        for (const y of [0, 10.5]) {
          if (y && z > 0) continue;
          const p = new THREE.Vector3(x, y, z);
          w = Math.max(w, Math.abs(p.dot(right)));
          lo = Math.min(lo, p.dot(up));
          hi = Math.max(hi, p.dot(up));
        }
      }
    }
    const padX = 16;
    const isShort = size.height <= 500;
    const topPad = isShort ? 56 : lerp(108, 74, wide);
    const bottomPad = isShort ? 74 : lerp(148, 108, wide);
    const fit = Math.min((size.width - padX * 2) / (w * 2), (size.height - topPad - bottomPad) / (hi - lo));

    const mid = (lo + hi) / 2 + (bottomPad - topPad) / 2 / fit * -1;
    const center = new THREE.Vector3(def.site.origin[0], 0.8, def.site.origin[1] + 0.4).addScaledVector(up, mid / st.current.zoom);
    camera.position.copy(center).addScaledVector(dir, 82);
    camera.up.set(0, 1, 0);
    camera.lookAt(center);
    camera.zoom = Math.max(6, fit * st.current.zoom);
    camera.near = 1;
    camera.far = 200;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }, -2);
  return null;
}

/** 明るい柔らかい照明（外部HDRなし） */
function BuildLights({ shadows }: { shadows: boolean }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.background = new THREE.Color('#ccebf8');
    nightUniform.value = 0;
  }, [scene]);
  return (
    <>
      <hemisphereLight args={['#eef8ff', '#f3dfb9', 1.1]} />
      <directionalLight
        position={[-14, 28, 20]}
        castShadow={shadows}
        intensity={2.15}
        color="#fff2dc"
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
        shadow-radius={3}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={5}
        shadow-camera-far={70}
      />
      <Environment resolution={64} frames={1}>
        <color attach="background" args={['#b9d9ea']} />
        <Lightformer form="rect" intensity={3.2} position={[0, 8, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[9, 5, 1]} />
        <Lightformer form="rect" intensity={2} color="#fff0dc" position={[-7, 4, 5]} rotation={[0, -0.9, 0]} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={1.1} color="#ffd9c4" position={[7, 1, -3]} rotation={[0, 1.2, 0]} scale={[5, 4, 1]} />
      </Environment>
    </>
  );
}

/**
 * 設置済みブロックを形状ごとの InstancedMesh でまとめて描画。
 * 300ブロックすべてを描いてもドローコールは6回だけ。
 */
function PlacedBlocks({ sim, def, getSave }: { sim: BuildSiteSim; def: BuildWorkDef; getSave: () => BuildWorkSave }) {
  const meshRefs = useRef<Partial<Record<BlockShape, THREE.InstancedMesh | null>>>({});
  const allBlocks = useMemo(() => blocksUpToStage(def, def.stages.length - 1), [def]);
  const byShape = useMemo(() => {
    const out = Object.fromEntries(SHAPES.map((s) => [s, [] as BlockDef[]])) as Record<BlockShape, BlockDef[]>;
    for (const b of allBlocks) out[b.shape].push(b);
    return out;
  }, [allBlocks]);
  const geos = useMemo(() => Object.fromEntries(SHAPES.map((s) => [s, blockGeometry(s)])) as Record<BlockShape, THREE.BufferGeometry>, []);
  const T = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), c: new THREE.Color() }), []);

  useFrame(() => {
    const ws = getSave();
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
        const count = Math.max(1, byShape[shape].length);
        return (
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
  const craneM = useMemo(buildSiteCraneModel, []);
  const truckM = useMemo(buildTruckModel, []);
  const wheelGeo = useMemo(wheelGeometry, []);
  const jibRef = useRef<THREE.Group>(null);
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

  const craneTopY = 11.4;
  useFrame(() => {
    const c = sim.crane;
    if (jibRef.current) jibRef.current.rotation.y = c.yaw;
    if (trolleyRef.current) trolleyRef.current.position.set(0, 0.1, clamp(c.reach, 1.5, 16.5));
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

    // トラック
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

    // パレット待機ブロック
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
      <group position={[kx, 0.08, kz]}>
        <mesh geometry={craneM.mast} {...SOLID} />
        <group ref={jibRef} position={[0, 10.95, 0]}>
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
  const refs = useRef<(THREE.Group | null)[]>([]);
  const shirts = useMemo(() => ['#ff9a3d', '#3f9ee8', '#4fbf7a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 })), []);
  const hats = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffcf3a', roughness: 0.35 }), []);
  const pants = useMemo(() => new THREE.MeshStandardMaterial({ color: '#33507a', roughness: 0.55 }), []);

  useEffect(() => () => { shirts.forEach((m) => m.dispose()); hats.dispose(); pants.dispose(); }, [shirts, hats, pants]);

  useFrame(() => {
    sim.workers.forEach((w, i) => {
      const g = refs.current[i];
      if (!g) return;
      const hop = w.cheer > 0 ? Math.abs(Math.sin(w.bob)) * 0.45 : Math.abs(Math.sin(w.bob)) * 0.06;
      g.position.set(w.x, 0.08 + hop, w.z);
      g.rotation.y = w.heading;
    });
  });

  return (
    <>
      {sim.workers.map((w, i) => (
        <group key={w.id} ref={(g) => { refs.current[i] = g; }} scale={1.1}>
          <mesh geometry={parts.torso} material={shirts[i % shirts.length]} castShadow />
          <mesh geometry={parts.head} position={[0, 1.32, 0]} {...SOLID} />
          <mesh geometry={parts.hat} position={[0, 1.32, 0]} material={hats} castShadow />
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
        f.position.set(Math.cos(a) * 4.9, 0.26, 6.9 + Math.sin(a) * 1.4);
        f.rotation.y = -a;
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

/** タップ判定：解放済みのギミックに触れると楽しく動く */
function BuildTouch({ sim, def, getSave }: { sim: BuildSiteSim; def: BuildWorkDef; getSave: () => BuildWorkSave }) {
  const { camera, gl, size } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const v = new THREE.Vector3();
    const down = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      const ws = getSave();
      const zoom = (camera as THREE.OrthographicCamera).zoom;
      let best: string | null = null, bestScore = 1;
      for (const s of def.stages) {
        for (const g of s.gimmicks) {
          if (!ws.gimmicks.includes(g.id)) continue;
          v.set(def.site.origin[0] + g.at[0], g.at[1], def.site.origin[1] + g.at[2]).project(camera);
          const d = Math.hypot((v.x * 0.5 + 0.5) * size.width - px, (-v.y * 0.5 + 0.5) * size.height - py);
          const sc = d / Math.max(g.r * zoom, 32);
          if (sc < bestScore) { bestScore = sc; best = g.id; }
        }
      }
      if (best) sim.tapGimmick(best);
    };
    el.addEventListener('pointerdown', down);
    return () => el.removeEventListener('pointerdown', down);
  }, [camera, gl, size, sim, def, getSave]);
  return null;
}

function Driver({ sim, onReady }: { sim: BuildSiteSim; onReady: () => void }) {
  const frames = useRef(0);
  useFrame(({ gl }, dt) => {
    sim.update(dt);
    if (__DEBUG_TOOLS__) Object.assign(window, { __gl: gl.info.render, __mem: gl.info.memory });
    if (++frames.current === 2) onReady();
  }, -1);
  return null;
}

export function BuildCanvas({
  sim,
  def,
  getSave,
  onReady,
}: {
  sim: BuildSiteSim;
  def: BuildWorkDef;
  getSave: () => BuildWorkSave;
  onReady: () => void;
}) {
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const f = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  const groundGeo = useMemo(() => buildSiteGroundModel(def.site), [def.site]);

  return (
    <Canvas
      orthographic
      dpr={[1, 1.75]}
      shadows="percentage"
      frameloop={visible ? 'always' : 'never'}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }}
      style={{ touchAction: 'none' }}
      aria-label="ブロックの こうじば"
      role="img"
    >
      <BuildCamera sim={sim} def={def} />
      <Driver sim={sim} onReady={onReady} />
      <BuildTouch sim={sim} def={def} getSave={getSave} />
      <BuildLights shadows />
      <mesh geometry={groundGeo} material={plastic} receiveShadow />
      <PlacedBlocks sim={sim} def={def} getSave={getSave} />
      <CastleGimmicks sim={sim} def={def} getSave={getSave} />
      <CraneAndTruck sim={sim} def={def} />
      <Workers sim={sim} />
      <BuildParticles sim={sim} />
    </Canvas>
  );
}

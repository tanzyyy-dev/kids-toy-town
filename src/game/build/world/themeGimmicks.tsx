import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { C } from '../../config/palette';
import { Kit, once } from '../../models/kit';
import { plastic } from '../../models/materials';
import type { BuildSiteSim } from '../sim';
import type { BuildWorkDef, BuildWorkSave } from '../types';
import { flagGeo } from './blockModels';

const SOLID = { material: plastic, castShadow: true, receiveShadow: true } as const;
const PI = Math.PI;

/** 小さなおもちゃの護衛ボート（豪華客船のまわりをくるくる） */
const miniBoatGeo = (color: string) =>
  once(`bminiboat:${color}`, () => {
    const k = new Kit();
    k.box(0.65, 0.24, 1.15, C.white, [0, 0.12, 0], 0.12)
      .box(0.46, 0.28, 0.56, color, [0, 0.34, -0.05], 0.08)
      .cyl(0.08, 0.1, 0.22, C.yellow, [0, 0.52, -0.15], { seg: 8 });
    return k.build();
  });

/** みなとタウン：豪華客船のギミック */
export function ShipGimmicks({ sim, def, getSave }: { sim: BuildSiteSim; def: BuildWorkDef; getSave: () => BuildWorkSave }) {
  const fRed = useMemo(() => flagGeo(C.red), []);
  const fBlue = useMemo(() => flagGeo('#4dabf7'), []);
  const fYellow = useMemo(() => flagGeo(C.yellow), []);
  const boat1 = useMemo(() => miniBoatGeo(C.red), []);
  const boat2 = useMemo(() => miniBoatGeo(C.yellow), []);
  const f1 = useRef<THREE.Mesh>(null), f2 = useRef<THREE.Mesh>(null), f3 = useRef<THREE.Mesh>(null);
  const b1 = useRef<THREE.Mesh>(null), b2 = useRef<THREE.Mesh>(null);
  const steamRef = useRef<THREE.InstancedMesh>(null);
  const poolRef = useRef<THREE.InstancedMesh>(null);
  const lightMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff3a8', emissive: '#ffd24a', emissiveIntensity: 0.55, roughness: 0.2 }), []);
  const steamMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, transparent: true, opacity: 0.85 }), []);
  const waterMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9eeaff', roughness: 0.12 }), []);
  const puffGeo = useMemo(() => new THREE.IcosahedronGeometry(0.24, 1), []);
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
    const fw = 0.18 + gm.shipFlagsBoost * 0.45 + gm.shipHornPulse * 0.2;
    if (f1.current) f1.current.rotation.y = Math.sin(t * 3.1) * fw;
    if (f2.current) f2.current.rotation.y = Math.sin(t * 3.5 + 1.2) * fw;
    if (f3.current) f3.current.rotation.y = Math.sin(t * 2.8 + 2.1) * (fw + 0.08);

    lightMat.emissiveIntensity = 0.45 + Math.sin(t * 2.6) * 0.18 + gm.shipLightsPulse * 1.5 + gm.shipHornPulse * 0.7;

    if (steamRef.current && s2) {
      const boost = 1 + gm.shipSteamBoost * 0.85;
      for (let i = 0; i < 12; i++) {
        const funnelX = i % 2 === 0 ? -1.4 : 1.4;
        const u = (t * 0.55 + (i * 0.17)) % 1;
        const sc = (0.55 + u * 1.15) * (1 - Math.max(0, u - 0.7) / 0.3) * boost;
        m.makeScale(sc, sc, sc).setPosition(
          funnelX + Math.sin(t * 1.8 + i) * 0.22 + u * 0.85,
          (s3 ? 6.6 : 5.3) + u * 2.6,
          -0.25 + Math.cos(t * 1.5 + i) * 0.18,
        );
        steamRef.current.setMatrixAt(i, m);
      }
      steamRef.current.instanceMatrix.needsUpdate = true;
    }

    if (poolRef.current && s3) {
      const power = 1 + gm.shipPoolBoost * 0.8;
      for (let i = 0; i < 16; i++) {
        const u = (t * 1.05 + i * 0.19) % 1;
        const a = (i / 8) * PI * 2;
        const r = u * 0.58;
        const sc = 0.9 - u * 0.4;
        m.makeScale(sc, sc, sc).setPosition(
          Math.cos(a) * r,
          3.55 + (u * 1.35 - u * u * 1.7) * power,
          0.95 + Math.sin(a) * r,
        );
        poolRef.current.setMatrixAt(i, m);
      }
      poolRef.current.instanceMatrix.needsUpdate = true;
    }

    if (s3) {
      const sp = gm.shipParadeOn ? 0.95 : 0.38;
      if (b1.current) {
        const a1 = gm.shipParadeT * sp + t * 0.25;
        b1.current.position.set(Math.cos(a1) * 8.4, -0.26 + Math.sin(t * 3) * 0.04, 1.2 + Math.sin(a1) * 3.8);
        b1.current.rotation.y = Math.atan2(-Math.sin(a1) * 8.4, Math.cos(a1) * 3.8);
      }
      if (b2.current) {
        const a2 = gm.shipParadeT * sp + t * 0.25 + PI;
        b2.current.position.set(Math.cos(a2) * 8.4, -0.26 + Math.sin(t * 3 + 1.5) * 0.04, 1.2 + Math.sin(a2) * 3.8);
        b2.current.rotation.y = Math.atan2(-Math.sin(a2) * 8.4, Math.cos(a2) * 3.8);
      }
    }
  });

  useEffect(() => () => { lightMat.dispose(); steamMat.dispose(); waterMat.dispose(); puffGeo.dispose(); dropGeo.dispose(); }, [lightMat, steamMat, waterMat, puffGeo, dropGeo]);

  const [ox, oz] = def.site.origin;
  return (
    <group position={[ox, 0, oz]}>
      {vis.s1 && (
        <>
          <mesh ref={f1} geometry={fRed} position={[0, 4.15, -0.2]} {...SOLID} />
          <mesh ref={f2} geometry={fBlue} position={[-3.2, 2.25, 0.2]} scale={0.9} {...SOLID} />
          {[[-2.4, 2.2, 1.5], [0, 2.2, 1.5], [2.4, 2.2, 1.5]].map(([lx, ly, lz], i) => (
            <mesh key={i} material={lightMat} position={[lx, ly, lz]}>
              <sphereGeometry args={[0.17, 10, 8]} />
            </mesh>
          ))}
        </>
      )}
      {vis.s2 && (
        <>
          <instancedMesh ref={steamRef} args={[puffGeo, steamMat, 12]} frustumCulled={false} />
          {[[-4.2, 3.3, 1.9], [-1.4, 3.3, 1.9], [1.4, 3.3, 1.9], [4.2, 3.3, 1.9]].map(([lx, ly, lz], i) => (
            <mesh key={i} material={lightMat} position={[lx, ly, lz]}>
              <sphereGeometry args={[0.18, 10, 8]} />
            </mesh>
          ))}
        </>
      )}
      {vis.s3 && (
        <>
          <mesh ref={f3} geometry={fYellow} position={[0, 7.65, -0.25]} scale={1.2} {...SOLID} />
          <instancedMesh ref={poolRef} args={[dropGeo, waterMat, 16]} frustumCulled={false} />
          <mesh ref={b1} geometry={boat1} {...SOLID} />
          <mesh ref={b2} geometry={boat2} {...SOLID} />
          {/* かわいいカラフルパラソル */}
          {[[-2.8, 3.4, 0.85, C.red], [2.8, 3.4, 0.85, '#4dabf7']].map(([px, py, pz, col], i) => (
            <group key={i} position={[px as number, py as number, pz as number]}>
              <mesh material={plastic} position={[0, 0.35, 0]}><cylinderGeometry args={[0.04, 0.04, 0.7, 6]} /></mesh>
              <mesh material={plastic} position={[0, 0.7, 0]}><coneGeometry args={[0.58, 0.28, 8]} /></mesh>
              <mesh position={[0, 0.72, 0]}>
                <coneGeometry args={[0.56, 0.26, 8]} />
                <meshStandardMaterial color={col as string} roughness={0.4} />
              </mesh>
            </group>
          ))}
        </>
      )}
    </group>
  );
}

/** そらタウン：ロケット＆宇宙基地のギミック */
const radarDishGeo = () =>
  once('bspace-dish', () => {
    const k = new Kit();
    k.cyl(0.18, 0.26, 0.9, C.white, [0, 0.45, 0], { seg: 10 })
      .box(0.24, 0.35, 0.24, '#5b6478', [0, 0.95, 0], 0.05)
      .cyl(0.85, 0.16, 0.35, C.white, [0, 1.25, 0.32], { rot: [PI / 2 - 0.5, 0, 0], seg: 16 })
      .cyl(0.05, 0.05, 0.55, C.red, [0, 1.4, 0.58], { rot: [PI / 2 - 0.5, 0, 0], seg: 6 })
      .ball(0.11, C.orange, [0, 1.54, 0.82], { glow: 'always', lo: true });
    return k.build();
  });

const roverGeo = () =>
  once('bspace-rover', () => {
    const k = new Kit();
    k.box(0.78, 0.28, 1.05, C.white, [0, 0.36, 0], 0.09)
      .box(0.58, 0.22, 0.52, '#4dabf7', [0, 0.56, -0.14], 0.05)
      .cyl(0.05, 0.05, 0.52, C.metal, [0.18, 0.72, 0.26], { seg: 8 })
      .box(0.32, 0.16, 0.18, C.yellow, [0.18, 0.96, 0.26], 0.05)
      .ball(0.06, C.dark, [0.12, 0.96, 0.35], { lo: true })
      .ball(0.06, C.dark, [0.24, 0.96, 0.35], { lo: true });
    for (const sx of [-0.42, 0.42]) {
      for (const sz of [-0.36, 0, 0.36]) {
        k.cyl(0.15, 0.15, 0.14, C.tire, [sx, 0.16, sz], { rot: [0, 0, PI / 2], seg: 10 });
      }
    }
    return k.build();
  });

const gantryArmGeo = () =>
  once('bspace-arm', () => {
    const k = new Kit();
    k.box(2.1, 0.22, 0.56, C.orange, [-1.05, 0, 0], 0.05)
      .box(0.38, 0.34, 0.68, C.yellow, [-2.05, 0, 0], 0.06);
    return k.build();
  });

export function SpaceGimmicks({ sim, def, getSave }: { sim: BuildSiteSim; def: BuildWorkDef; getSave: () => BuildWorkSave }) {
  const dishG = useMemo(radarDishGeo, []);
  const roverG = useMemo(roverGeo, []);
  const armG = useMemo(gantryArmGeo, []);
  const dishRef = useRef<THREE.Mesh>(null);
  const roverRef = useRef<THREE.Mesh>(null);
  const armRef = useRef<THREE.Mesh>(null);
  const steamRef = useRef<THREE.InstancedMesh>(null);
  const puffGeo = useMemo(() => new THREE.IcosahedronGeometry(0.28, 1), []);
  const steamMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, transparent: true, opacity: 0.82 }), []);
  const beaconMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7cc4ff', emissive: '#4dabf7', emissiveIntensity: 0.65, roughness: 0.2 }), []);
  const countMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe57f', emissive: '#ff9a3d', emissiveIntensity: 0.5, roughness: 0.2 }), []);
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
    // やさしいカウントダウンライト（強い点滅はしない）
    countMat.emissiveIntensity = 0.4 + Math.sin(t * 2.4) * 0.2 + gm.rocketCountdown * 1.4;
    beaconMat.emissiveIntensity = 0.5 + Math.sin(t * 3.0) * 0.18 + gm.controlLightsPulse * 1.5;

    if (steamRef.current && s1) {
      const boost = 1 + gm.rocketSteamBoost * 0.95 + gm.rocketCountdown * 0.7;
      for (let i = 0; i < 14; i++) {
        const u = (t * 0.52 + i * 0.14) % 1;
        const a = (i / 14) * PI * 2;
        const r = 1.0 + u * 2.2 * boost;
        const sc = (0.65 + u * 1.2) * (1 - Math.max(0, u - 0.65) / 0.35) * Math.min(1.5, boost);
        m.makeScale(sc, sc * 0.75, sc).setPosition(
          -2.2 + Math.cos(a) * r,
          0.45 + u * 1.15,
          -0.5 + Math.sin(a) * r,
        );
        steamRef.current.setMatrixAt(i, m);
      }
      steamRef.current.instanceMatrix.needsUpdate = true;
    }

    if (armRef.current && s2) {
      armRef.current.rotation.y = gm.gantryAngle;
    }
    if (dishRef.current && s3) {
      dishRef.current.rotation.y = t * (0.7 + gm.dishBoost * 2.2);
    }
    if (roverRef.current && s3) {
      const rt = gm.roverT * 0.55;
      const rx = 1.0 + Math.cos(rt) * 3.6;
      const rz = 4.6 + Math.sin(rt) * 1.3;
      roverRef.current.position.set(rx, 0.12, rz);
      roverRef.current.rotation.y = Math.atan2(-Math.sin(rt) * 3.6, Math.cos(rt) * 1.3);
    }
  });

  useEffect(() => () => { puffGeo.dispose(); steamMat.dispose(); beaconMat.dispose(); countMat.dispose(); }, [puffGeo, steamMat, beaconMat, countMat]);

  const [ox, oz] = def.site.origin;
  return (
    <group position={[ox, 0, oz]}>
      {vis.s1 && (
        <>
          <instancedMesh ref={steamRef} args={[puffGeo, steamMat, 14]} frustumCulled={false} />
          {[[-4.2, 0.85, 1.5], [-0.2, 0.85, 1.5]].map(([lx, ly, lz], i) => (
            <mesh key={i} material={countMat} position={[lx, ly, lz]}>
              <sphereGeometry args={[0.22, 10, 8]} />
            </mesh>
          ))}
        </>
      )}
      {vis.s2 && (
        <>
          <mesh ref={armRef} geometry={armG} position={[0.45, 5.2, -0.5]} {...SOLID} />
          {[[2.4, 2.8, 1.9], [4.2, 2.8, 1.9]].map(([lx, ly, lz], i) => (
            <mesh key={i} material={beaconMat} position={[lx, ly, lz]}>
              <sphereGeometry args={[0.2, 10, 8]} />
            </mesh>
          ))}
        </>
      )}
      {vis.s3 && (
        <>
          <mesh ref={dishRef} geometry={dishG} position={[3.8, 3.0, -3.2]} {...SOLID} />
          <mesh ref={roverRef} geometry={roverG} {...SOLID} />
        </>
      )}
    </group>
  );
}

/** やまタウン：かわいい恐竜パークのギミック */
const cuteDinoGeo = (bodyColor: string, bellyColor: string, longNeck = false) =>
  once(`bdino:${bodyColor}:${longNeck ? 'L' : 'S'}`, () => {
    const body = new Kit();
    // まるい胴体と4本の足（ぜんぜん怖くない、おもちゃの恐竜）
    body.box(0.85, 0.68, 1.15, bodyColor, [0, 0.72, 0], 0.28)
      .box(0.58, 0.44, 0.9, bellyColor, [0, 0.52, 0.04], 0.2);
    for (const sx of [-0.28, 0.28]) {
      for (const sz of [-0.32, 0.32]) {
        body.cyl(0.14, 0.16, 0.46, bodyColor, [sx, 0.23, sz], { seg: 10 });
      }
    }
    // しっぽ
    body.cyl(0.08, 0.24, 0.95, bodyColor, [0, 0.68, -0.82], { rot: [-1.15, 0, 0], seg: 10 });

    const head = new Kit();
    if (longNeck) {
      head.cyl(0.18, 0.26, 1.65, bodyColor, [0, 0.75, 0.25], { rot: [0.35, 0, 0], seg: 12 })
        .box(0.46, 0.42, 0.62, bodyColor, [0, 1.56, 0.68], 0.18);
      for (const s of [-0.17, 0.17]) {
        head.ball(0.075, C.white, [s, 1.62, 0.85], { lo: true })
          .ball(0.042, C.dark, [s, 1.62, 0.91], { lo: true });
      }
      head.ball(0.07, C.pink, [-0.21, 1.52, 0.78], { lo: true })
        .ball(0.07, C.pink, [0.21, 1.52, 0.78], { lo: true });
    } else {
      head.cyl(0.2, 0.24, 0.55, bodyColor, [0, 0.22, 0.16], { rot: [0.45, 0, 0], seg: 10 })
        .box(0.5, 0.44, 0.62, bodyColor, [0, 0.52, 0.42], 0.18);
      for (const s of [-0.18, 0.18]) {
        head.ball(0.08, C.white, [s, 0.58, 0.58], { lo: true })
          .ball(0.045, C.dark, [s, 0.58, 0.64], { lo: true });
      }
      head.ball(0.07, C.pink, [-0.22, 0.46, 0.52], { lo: true })
        .ball(0.07, C.pink, [0.22, 0.46, 0.52], { lo: true });
    }
    return { body: body.build(), head: head.build() };
  });

const tourTramGeo = () =>
  once('bdino-tram', () => {
    const k = new Kit();
    k.box(0.82, 0.36, 1.45, C.yellow, [0, 0.34, 0], 0.12)
      .box(0.76, 0.28, 1.25, '#ff8a5c', [0, 0.58, 0], 0.1)
      .box(0.84, 0.12, 1.38, C.white, [0, 0.96, 0], 0.06);
    for (const sx of [-0.34, 0.34]) {
      for (const sz of [-0.48, 0.48]) {
        k.cyl(0.05, 0.05, 0.34, C.dark, [sx, 0.78, sz], { seg: 6 })
          .cyl(0.14, 0.14, 0.12, C.tire, [sx + Math.sign(sx) * 0.08, 0.15, sz], { rot: [0, 0, PI / 2], seg: 10 });
      }
    }
    return k.build();
  });

const parkDoorGeo = () =>
  once('bdino-gate-door', () => {
    const k = new Kit();
    k.box(0.78, 0.92, 0.12, '#c98d5b', [0.39, 0.46, 0], 0.04)
      .box(0.74, 0.12, 0.16, '#8a5a3c', [0.39, 0.28, 0], 0.02)
      .box(0.74, 0.12, 0.16, '#8a5a3c', [0.39, 0.68, 0], 0.02);
    return k.build();
  });

export function DinoGimmicks({ sim, def, getSave }: { sim: BuildSiteSim; def: BuildWorkDef; getSave: () => BuildWorkSave }) {
  const babyM = useMemo(() => cuteDinoGeo('#69db7c', '#d8f5a2', false), []);
  const bigM = useMemo(() => cuteDinoGeo('#ffa94d', '#fff3bf', false), []);
  const longM = useMemo(() => cuteDinoGeo('#4dabf7', '#d0ebff', true), []);
  const doorG = useMemo(parkDoorGeo, []);
  const tramG = useMemo(tourTramGeo, []);
  const babyRef = useRef<THREE.Group>(null), babyHead = useRef<THREE.Mesh>(null);
  const bigRef = useRef<THREE.Group>(null), bigHead = useRef<THREE.Mesh>(null);
  const longRef = useRef<THREE.Group>(null), longHead = useRef<THREE.Mesh>(null);
  const gateL = useRef<THREE.Mesh>(null), gateR = useRef<THREE.Mesh>(null);
  const tramRef = useRef<THREE.Mesh>(null);
  const fallRef = useRef<THREE.InstancedMesh>(null);
  const waterMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9eeaff', roughness: 0.14 }), []);
  const dropGeo = useMemo(() => new THREE.SphereGeometry(0.14, 7, 5), []);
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
    if (gateL.current) gateL.current.rotation.y = -gm.dinoGateAngle;
    if (gateR.current) gateR.current.rotation.y = PI + gm.dinoGateAngle;

    if (babyRef.current && babyHead.current && s1) {
      const hop = Math.sin(gm.dinoBabyPulse * PI) * 0.45;
      babyRef.current.position.y = 0.08 + hop;
      babyHead.current.rotation.x = Math.sin(t * 2.2) * 0.14 - gm.dinoBabyPulse * 0.25;
      babyHead.current.rotation.y = Math.sin(t * 1.4) * 0.22;
    }
    if (bigRef.current && bigHead.current && s2) {
      const hop = Math.sin(gm.dinoBigPulse * PI) * 0.35;
      bigRef.current.position.y = 0.08 + hop;
      bigHead.current.rotation.x = Math.sin(t * 1.8 + 1) * 0.12 - gm.dinoBigPulse * 0.22;
      bigHead.current.rotation.y = Math.sin(t * 1.1 + 0.8) * 0.2;
    }
    if (longRef.current && longHead.current && s3) {
      const hop = Math.sin(gm.dinoLongneckPulse * PI) * 0.25;
      longRef.current.position.y = 0.08 + hop;
      longHead.current.rotation.x = Math.sin(t * 1.3 + 2) * 0.14 - gm.dinoLongneckPulse * 0.2;
      longHead.current.rotation.y = Math.sin(t * 0.85) * 0.26;
    }
    if (fallRef.current && s3) {
      const sp = 0.9 + gm.waterfallBoost * 0.7;
      for (let i = 0; i < 18; i++) {
        const u = (t * sp + i / 18) % 1;
        const sc = 0.85 + Math.sin(u * PI) * 0.55;
        m.makeScale(sc, sc * 0.8, sc).setPosition(
          -5.0 + Math.sin(i * 1.9) * 0.42 + u * 0.65,
          2.6 - u * 2.4,
          -4.5 + u * 0.8 + Math.cos(i * 2.3) * 0.24,
        );
        fallRef.current.setMatrixAt(i, m);
      }
      fallRef.current.instanceMatrix.needsUpdate = true;
    }
    if (tramRef.current && s3) {
      const a = gm.dinoTramT * 0.42;
      const rx = Math.cos(a) * 6.4;
      const rz = 0.5 + Math.sin(a) * 5.2;
      tramRef.current.position.set(rx, 0.08, rz);
      tramRef.current.rotation.y = Math.atan2(-Math.sin(a) * 6.4, Math.cos(a) * 5.2);
    }
  });

  useEffect(() => () => { waterMat.dispose(); dropGeo.dispose(); }, [waterMat, dropGeo]);

  const [ox, oz] = def.site.origin;
  return (
    <group position={[ox, 0, oz]}>
      {vis.s1 && (
        <>
          <mesh ref={gateL} geometry={doorG} position={[-0.78, 0.08, 4.1]} {...SOLID} />
          <mesh ref={gateR} geometry={doorG} position={[0.78, 0.08, 4.1]} {...SOLID} />
          <group ref={babyRef} position={[-1.4, 0.08, 0.2]} rotation={[0, 0.55, 0]} scale={1.15}>
            <mesh geometry={babyM.body} {...SOLID} />
            <mesh ref={babyHead} geometry={babyM.head} position={[0, 0.82, 0.45]} {...SOLID} />
          </group>
        </>
      )}
      {vis.s2 && (
        <group ref={bigRef} position={[2.2, 0.08, -0.4]} rotation={[0, -0.5, 0]} scale={1.55}>
          <mesh geometry={bigM.body} {...SOLID} />
          <mesh ref={bigHead} geometry={bigM.head} position={[0, 0.82, 0.45]} {...SOLID} />
        </group>
      )}
      {vis.s3 && (
        <>
          <group ref={longRef} position={[-0.3, 0.08, -1.8]} rotation={[0, 0.25, 0]} scale={2.15}>
            <mesh geometry={longM.body} {...SOLID} />
            <mesh ref={longHead} geometry={longM.head} position={[0, 0.82, 0.42]} {...SOLID} />
          </group>
          <instancedMesh ref={fallRef} args={[dropGeo, waterMat, 18]} frustumCulled={false} />
          <mesh ref={tramRef} geometry={tramG} {...SOLID} />
        </>
      )}
    </group>
  );
}

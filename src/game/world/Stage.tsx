import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TRAY } from '../config/layout';
import type { BuildWorkDef } from '../build/types';
import { MAP } from '../maps';
import { nightUniform } from '../models/materials';
import { useGame } from '../state/store';
import { clamp, clamp01, damp, lerp, smooth } from '../../utils/math';
import { reducedMotion, useSim } from './context';

export type CameraMode = 'town' | 'build' | 'all';

/** 1日の長さ（秒）。ほとんどが昼で、夕方と夜はみじかい */
const DAY_LENGTH = 260;
export const view = {
  /** ピンチやホイールでの拡大と、ずらした量 */
  zoom: 1, panX: 0, panZ: 0,
  /** 同一ワールド内のカメラ視点（画面遷移ではない） */
  camMode: 'town' as CameraMode,
  /** 隣接建築エリアのワールド範囲（ないマップは null） */
  buildDef: null as BuildWorkDef | null,
  /** デバッグ用：時刻を固定する（0〜1） */
  fixedDay: null as number | null,
  /** デバッグ用：船の航路を線で見せる */
  routes: false,
};
export function setCamMode(mode: CameraMode) {
  view.camMode = mode;
  view.zoom = 1;
  view.panX = 0;
  view.panZ = 0;
  // 明示的なカメラ操作時は、通常案内の自動フォーカスを解除して操作を優先する
  const g = useGame.getState();
  if (g.focus) g.setFocus(null);
}
let cam: { camera: THREE.Camera; w: number; h: number } | null = null;
/** 街の中の場所が、画面のどこに見えるか（コインが飛ぶ演出に使う） */
export function toScreen(x: number, y: number, z: number) {
  if (!cam) return null;
  const v = new THREE.Vector3(x, y, z).project(cam.camera);
  return { x: (v.x * 0.5 + 0.5) * cam.w, y: (0.5 - v.y * 0.5) * cam.h };
}

/** 昼 0、夕方 0.5 付近、夜 1 */
function nightness(p: number) {
  return smooth((p - 0.6) / 0.12) * (1 - smooth((p - 0.84) / 0.12));
}

export function Lights({ shadows, buildDef }: { shadows: boolean; buildDef?: BuildWorkDef | null }) {
  const sim = useSim();
  const sun = useRef<THREE.DirectionalLight>(null), sky = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const c = useMemo(() => ({
    day: new THREE.Color('#fff0d8'), dusk: new THREE.Color('#ffae7a'), night: new THREE.Color('#a9bcff'),
    bgDay: new THREE.Color('#c9ebf7'), bgDusk: new THREE.Color('#ffd5bd'), bgNight: new THREE.Color('#7486c4'), dust: new THREE.Color('#d8cdc4'), battle: new THREE.Color('#cdbbe8'), party: new THREE.Color('#ffd9c2'), bg: new THREE.Color('#c9ebf7'),
  }), []);
  const table = useRef<THREE.Mesh>(null);
  const bKey = buildDef ? `${buildDef.site.offset[0]}:${buildDef.site.offset[1]}:${buildDef.site.tray.halfX}:${buildDef.site.tray.halfZ}` : 'none';
  const bounds = useMemo(() => {
    let minX = -TRAY.halfX, maxX = TRAY.halfX, minZ = -TRAY.halfZ, maxZ = TRAY.halfZ;
    if (buildDef) {
      const [ox, oz] = buildDef.site.offset;
      const b = buildDef.site.tray;
      minX = Math.min(minX, ox - b.halfX);
      maxX = Math.max(maxX, ox + b.halfX);
      minZ = Math.min(minZ, oz - b.halfZ);
      maxZ = Math.max(maxZ, oz + b.halfZ);
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const pw = Math.max(160, (maxX - minX) * 2.8);
    const pd = Math.max(160, (maxZ - minZ) * 2.8);
    const shHalfX = Math.max(27, (maxX - minX) / 2 + 12);
    const shHalfZ = Math.max(24, (maxZ - minZ) / 2 + 12);
    return { cx, cz, pw, pd, shHalfX, shHalfZ };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bKey]);
  const floor = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
    const { cx, cz, pw, pd } = bounds;
    const sx = 512 / pw;
    const sz = 512 / pd;
    const px = (v: number) => 256 + (v - cx) * sx;
    const pz = (v: number) => 256 + (v - cz) * sz;
    g.filter = 'blur(9px)'; g.fillStyle = 'rgba(40,90,120,.42)';
    g.beginPath(); g.roundRect(px(-TRAY.halfX - 1.4), pz(-TRAY.halfZ - 1.2), (TRAY.halfX * 2 + 2.8) * sx, (TRAY.halfZ * 2 + 3.2) * sz, 12); g.fill();
    if (buildDef) {
      const [ox, oz] = buildDef.site.offset;
      const b = buildDef.site.tray;
      g.beginPath(); g.roundRect(px(ox - b.halfX - 1.2), pz(oz - b.halfZ - 1.0), (b.halfX * 2 + 2.4) * sx, (b.halfZ * 2 + 2.6) * sz, 12); g.fill();
    }
    g.filter = 'none';
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bKey, bounds]);
  const look = useRef({ n: 0, dust: 0, battle: 0, party: 0, peace: 0 });
  useFrame((_, raw) => {
    // 昼と夜がめぐるのは、平和になってから。パレードは夕暮れの明かりの中を進む
    const dt = Math.min(raw, 0.1), L = look.current, ph = sim.phase, peace = ph === 'PEACEFUL';
    L.peace = peace ? L.peace + dt : 0;
    const want = view.fixedDay !== null ? nightness(view.fixedDay) : peace ? nightness((L.peace / DAY_LENGTH) % 1) : ph === 'VICTORY_PARADE' ? 0.34 : 0;
    L.n = view.fixedDay !== null ? want : damp(L.n, want, 1.2, dt);
    L.dust = damp(L.dust, ph === 'BOSS_INVASION' || ph === 'SESSION_END_INVASION' || ph === 'COOLDOWN' ? 0.6 : ph === 'DEVASTATED' || ph === 'RECOVERY' ? 1 - sim.life : 0, 1.4, dt);
    L.battle = damp(L.battle, ph === 'BOSS_BATTLE' || ph === 'BOSS_READY' ? 0.75 : 0, 1.2, dt);
    L.party = damp(L.party, ph === 'VICTORY_PARADE' ? 0.5 : 0, 1.2, dt);
    const n = L.n;
    const dusk = clamp01(1 - Math.abs(n - 0.42) / 0.42);
    nightUniform.value = n;
    sun.current!.color.copy(c.day).lerp(c.dusk, dusk * 0.8).lerp(c.night, clamp01(n * 1.8 - 0.8));
    sun.current!.intensity = lerp(2.15, 1.05, n);
    sky.current!.intensity = lerp(0.95, 0.85, n);
    scene.environmentIntensity = lerp(0.62, 0.42, n);
    c.bg.copy(c.bgDay).lerp(c.bgDusk, dusk * 0.9).lerp(c.bgNight, clamp01(n * 1.8 - 0.8));
    c.bg.lerp(c.dust, L.dust * 0.85).lerp(c.battle, L.battle * 0.75).lerp(c.party, L.party * 0.4);
    sun.current!.intensity *= 1 - L.dust * 0.2;
    floor.color.copy(c.bg);
    (scene.background as THREE.Color | null)?.copy(c.bg);
  });
  useEffect(() => { scene.background = new THREE.Color('#c9ebf7'); }, [scene]);
  useEffect(() => {
    if (sun.current) {
      if (!sun.current.target.parent) scene.add(sun.current.target);
      sun.current.target.position.set(bounds.cx, 0, bounds.cz);
      sun.current.target.updateMatrixWorld();
      sun.current.shadow.camera.updateProjectionMatrix();
    }
  }, [bounds, scene]);
  return (
    <>
      <hemisphereLight ref={sky} args={['#eaf7ff', '#f3d9b5', 1.05]} />
      <directionalLight
        ref={sun} position={buildDef ? [bounds.cx - 10, 38, bounds.cz + 24] : [-13, 30, 19]} castShadow={shadows} intensity={2.5}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.04} shadow-radius={3.5}
        shadow-camera-left={-bounds.shHalfX} shadow-camera-right={bounds.shHalfX}
        shadow-camera-top={bounds.shHalfZ} shadow-camera-bottom={-bounds.shHalfZ}
        shadow-camera-near={5} shadow-camera-far={115}
      />
      {/* 写り込み用の照明。外部のHDR画像は使わない */}
      <Environment resolution={64} frames={1}>
        <color attach="background" args={['#b9d7e6']} />
        <Lightformer form="rect" intensity={3.2} position={[0, 8, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[9, 5, 1]} />
        <Lightformer form="rect" intensity={2} color="#fff0dc" position={[-7, 4, 5]} rotation={[0, -0.9, 0]} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={1.1} color="#ffd9c4" position={[7, 1, -3]} rotation={[0, 1.2, 0]} scale={[5, 4, 1]} />
      </Environment>
      <mesh ref={table} rotation={[-Math.PI / 2, 0, 0]} position={[bounds.cx, TRAY.tableY - 0.02, bounds.cz]} material={floor}><planeGeometry args={[bounds.pw, bounds.pd]} /></mesh>
    </>
  );
}

const V = new THREE.Vector3();
/**
 * 同一ワールドを見渡す共通カメラ。
 * 'town'（既存タウン）/ 'build'（隣接建築エリア）/ 'all'（両方同時）を滑らかに補間する。
 */
export function CameraRig() {
  const sim = useSim();
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const size = useThree((s) => s.size);
  const st = useRef({ cx: 0, cz: 0, panX: 0, panZ: 0, zoom: 1, fit: 18, ready: false });
  const still = useMemo(reducedMotion, []);

  useFrame((_, raw) => {
    const now = performance.now() / 1000;
    const dt = Math.min(raw, 0.1), aspect = size.width / size.height, s = st.current;
    const wide = smooth((aspect - 0.7) / 0.75);
    const bDef = view.buildDef;
    const mode: CameraMode = bDef ? view.camMode : 'town';

    const az = mode === 'all' ? lerp(0.85, 0.44, wide) : mode === 'build' ? lerp(0.56, 0.62, wide) : lerp(1.36, 0.62, wide);
    const el = mode === 'all' ? lerp(0.82, 0.64, wide) : mode === 'build' ? lerp(0.7, 0.62, wide) : lerp(0.86, 0.68, wide);
    const right = V.set(Math.cos(az), 0, -Math.sin(az)).clone();
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const up = new THREE.Vector3().crossVectors(dir, right);

    // 表示モードごとのワールド境界ボックス [x0, x1, z0, z1, topY, baseCx, baseCz]
    let x0: number, x1: number, z0: number, z1: number, topY: number, baseCx: number, baseCz: number;
    const tallTop = bDef?.site.theme === 'space' ? 13.8 : 10.6;
    if (mode === 'build' && bDef) {
      const [ox, oz] = bDef.site.offset;
      const hx = lerp(11.8, bDef.site.tray.halfX + 0.8, wide);
      const hz = lerp(11.0, bDef.site.tray.halfZ + 0.8, wide);
      x0 = ox - hx; x1 = ox + hx; z0 = oz - hz; z1 = oz + hz; topY = tallTop;
      baseCx = ox; baseCz = oz + 0.4;
    } else if (mode === 'all' && bDef) {
      const [ox, oz] = bDef.site.offset;
      x0 = Math.min(-TRAY.halfX, ox - bDef.site.tray.halfX) - 0.8;
      x1 = Math.max(TRAY.halfX, ox + bDef.site.tray.halfX) + 0.8;
      z0 = Math.min(-TRAY.halfZ, oz - bDef.site.tray.halfZ) - 0.8;
      z1 = Math.max(TRAY.halfZ, oz + bDef.site.tray.halfZ) + 0.8;
      topY = bDef.site.theme === 'space' ? 13.0 : 10.2;
      baseCx = (x0 + x1) / 2;
      baseCz = (z0 + z1) / 2;
    } else {
      const hx = lerp(MAP.frame.x, TRAY.halfX + 0.6, wide), hz = lerp(MAP.frame.z, TRAY.halfZ + 0.6, wide);
      x0 = -hx; x1 = hx; z0 = -hz; z1 = hz; topY = 3.4;
      baseCx = 0; baseCz = (MAP.frame.cz ?? 0) * (1 - wide);
    }

    let minX = Infinity, maxX = -Infinity, lo = Infinity, hi = -Infinity;
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, topY]) {
      if (y && z > (z0 + z1) / 2) continue;
      const p = new THREE.Vector3(x - baseCx, y, z - baseCz);
      minX = Math.min(minX, p.dot(right)); maxX = Math.max(maxX, p.dot(right));
      lo = Math.min(lo, p.dot(up)); hi = Math.max(hi, p.dot(up));
    }
    const spanW = maxX - minX;
    const padX = 14;
    const top = mode === 'build' ? lerp(86, 36, wide) : lerp(62, 22, wide);
    const bottom = mode === 'build' ? lerp(155, 110, wide) : lerp(76, 56, wide);
    const targetFit = Math.max(4, Math.min((size.width - padX * 2) / spanW, (size.height - top - bottom) / (hi - lo)));

    // フォーカス演出（建築画面を見ているときは、街の通常案内でカメラを奪わない）
    const focus = useGame.getState().focus;
    const allowFocus = mode === 'town' || sim.phase === 'BOSS_INVASION' || sim.phase === 'SESSION_END_INVASION';
    const active = focus && now < focus.until && !still && allowFocus;
    if (focus && now >= focus.until) useGame.getState().setFocus(null);

    const rate = s.ready && !still ? 4.2 : 1e6;
    const targetCx = active ? focus.x : baseCx;
    const targetCz = active ? focus.z : baseCz;
    const targetZoom = active ? Math.max(view.zoom, focus.zoom ?? 1.75) : view.zoom;

    s.cx = damp(s.cx, targetCx, rate, dt || 0.016);
    s.cz = damp(s.cz, targetCz, rate, dt || 0.016);
    s.panX = damp(s.panX, active ? 0 : view.panX, rate * 1.4, dt || 0.016);
    s.panZ = damp(s.panZ, active ? 0 : view.panZ, rate * 1.4, dt || 0.016);
    s.fit = damp(s.fit, targetFit, rate, dt || 0.016);
    s.zoom = damp(s.zoom, targetZoom, rate, dt || 0.016);
    s.ready = true;

    const mid = (lo + hi) / 2 + (bottom - top) / 2 / s.fit * -1;
    const center = new THREE.Vector3(s.cx + s.panX, 0, s.cz + s.panZ).addScaledVector(up, mid * (1 / s.zoom));
    // どすん、と小さく揺れる。動きを減らす設定では揺らさない
    if (!still && sim.quake > 0.01) center.addScaledVector(up, Math.sin(now * 34) * sim.quake * 0.13).addScaledVector(right, Math.sin(now * 27) * sim.quake * 0.05);
    camera.position.copy(center).addScaledVector(dir, 110);
    camera.up.set(0, 1, 0);
    camera.lookAt(center);
    camera.zoom = s.fit * s.zoom;
    camera.near = 1; camera.far = 260;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    cam = { camera, w: size.width, h: size.height };
  }, -2);
  return null;
}

export function setZoom(z: number) {
  view.zoom = clamp(z, 0.75, 3);
  clampPan();
}
export function pan(dx: number, dz: number) { view.panX += dx; view.panZ += dz; clampPan(); }
function clampPan() {
  const bDef = view.buildDef;
  const minX = bDef ? Math.min(-TRAY.halfX, bDef.site.offset[0] - bDef.site.tray.halfX) : -TRAY.halfX;
  const maxX = bDef ? Math.max(TRAY.halfX, bDef.site.offset[0] + bDef.site.tray.halfX) : TRAY.halfX;
  const minZ = bDef ? Math.min(-TRAY.halfZ, bDef.site.offset[1] - bDef.site.tray.halfZ) : -TRAY.halfZ;
  const maxZ = bDef ? Math.max(TRAY.halfZ, bDef.site.offset[1] + bDef.site.tray.halfZ) : TRAY.halfZ;
  const spanX = (maxX - minX) / 2;
  const spanZ = (maxZ - minZ) / 2;
  const lim = Math.max(0.45, 1 - 1 / (view.zoom + 0.45));
  view.panX = clamp(view.panX, -spanX * lim * 1.15, spanX * lim * 1.15);
  view.panZ = clamp(view.panZ, -spanZ * lim * 1.2, spanZ * lim * 1.2);
}

import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TRAY } from '../config/layout';
import { MAP } from '../maps';
import { nightUniform } from '../models/materials';
import { useGame } from '../state/store';
import { clamp, clamp01, damp, lerp, smooth } from '../../utils/math';
import { reducedMotion, useSim } from './context';

/** 1日の長さ（秒）。ほとんどが昼で、夕方と夜はみじかい */
const DAY_LENGTH = 260;
export const view = {
  /** ピンチやホイールでの拡大と、ずらした量 */
  zoom: 1, panX: 0, panZ: 0,
  /** デバッグ用：時刻を固定する（0〜1） */
  fixedDay: null as number | null,
  /** デバッグ用：船の航路を線で見せる */
  routes: false,
};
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

export function Lights({ shadows }: { shadows: boolean }) {
  const sim = useSim();
  const sun = useRef<THREE.DirectionalLight>(null), sky = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const c = useMemo(() => ({
    day: new THREE.Color('#fff0d8'), dusk: new THREE.Color('#ffae7a'), night: new THREE.Color('#a9bcff'),
    bgDay: new THREE.Color('#c9ebf7'), bgDusk: new THREE.Color('#ffd5bd'), bgNight: new THREE.Color('#7486c4'), dust: new THREE.Color('#d8cdc4'), battle: new THREE.Color('#cdbbe8'), party: new THREE.Color('#ffd9c2'), bg: new THREE.Color('#c9ebf7'),
  }), []);
  const table = useRef<THREE.Mesh>(null);
  const floor = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
    // トレイの影と、プレイマットの水玉
    g.fillStyle = 'rgba(255,255,255,1)';
    const px = (v: number) => 256 + v * 3.2;
    g.filter = 'blur(9px)'; g.fillStyle = 'rgba(40,90,120,.42)';
    g.beginPath(); g.roundRect(px(-TRAY.halfX - 1.4), px(-TRAY.halfZ - 1.2), (TRAY.halfX * 2 + 2.8) * 3.2, (TRAY.halfZ * 2 + 3.2) * 3.2, 14); g.fill();
    g.filter = 'none';
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  }, []);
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
  return (
    <>
      <hemisphereLight ref={sky} args={['#eaf7ff', '#f3d9b5', 1.05]} />
      <directionalLight
        ref={sun} position={[-13, 30, 19]} castShadow={shadows} intensity={2.5}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.04} shadow-radius={3.5}
        shadow-camera-left={-27} shadow-camera-right={27} shadow-camera-top={24} shadow-camera-bottom={-24} shadow-camera-near={5} shadow-camera-far={70}
      />
      {/* 写り込み用の照明。外部のHDR画像は使わない */}
      <Environment resolution={64} frames={1}>
        <color attach="background" args={['#b9d7e6']} />
        <Lightformer form="rect" intensity={3.2} position={[0, 8, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[9, 5, 1]} />
        <Lightformer form="rect" intensity={2} color="#fff0dc" position={[-7, 4, 5]} rotation={[0, -0.9, 0]} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={1.1} color="#ffd9c4" position={[7, 1, -3]} rotation={[0, 1.2, 0]} scale={[5, 4, 1]} />
      </Environment>
      <mesh ref={table} rotation={[-Math.PI / 2, 0, 0]} position={[0, TRAY.tableY - 0.02, 0]} material={floor}><planeGeometry args={[160, 160]} /></mesh>
    </>
  );
}

const V = new THREE.Vector3();
/** 街全体がちょうど入るように、斜め上から見下ろす。縦画面では街を回して、車が小さくなりすぎないようにする */
export function CameraRig() {
  const sim = useSim();
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const size = useThree((s) => s.size);
  const st = useRef({ x: 0, z: 0, mul: 1, ready: false });
  const still = useMemo(reducedMotion, []);

  useFrame((_, raw) => {
    const now = performance.now() / 1000;
    const dt = Math.min(raw, 0.1), aspect = size.width / size.height, s = st.current;
    const wide = smooth((aspect - 0.7) / 0.75);
    const az = lerp(1.36, 0.62, wide), el = lerp(0.86, 0.68, wide);
    const right = V.set(Math.cos(az), 0, -Math.sin(az)).clone();
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const up = new THREE.Vector3().crossVectors(dir, right);
    // 縦画面は、まわりの線路を少し画面の外に出して街を大きく見せる
    const hx = lerp(MAP.frame.x, TRAY.halfX + 0.6, wide), hz = lerp(MAP.frame.z, TRAY.halfZ + 0.6, wide);
    let w = 0, lo = Infinity, hi = -Infinity;
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) for (const y of [0, 3.4]) {
      if (y && z > 0) continue;
      const p = new THREE.Vector3(x, y, z);
      w = Math.max(w, Math.abs(p.dot(right)));
      lo = Math.min(lo, p.dot(up)); hi = Math.max(hi, p.dot(up));
    }
    const padX = 14, top = lerp(62, 22, wide), bottom = lerp(70, 22, wide);
    const fit = Math.min((size.width - padX * 2) / (w * 2), (size.height - top - bottom) / (hi - lo));

    const focus = useGame.getState().focus;
    const active = focus && now < focus.until && !still;
    if (focus && now >= focus.until) useGame.getState().setFocus(null);
    const rate = s.ready ? 2.6 : 1e6;
    s.x = damp(s.x, active ? focus.x : view.panX, active ? rate : rate * 1.6, dt || 0.016);
    s.z = damp(s.z, active ? focus.z : view.panZ, active ? rate : rate * 1.6, dt || 0.016);
    s.mul = damp(s.mul, active ? Math.max(view.zoom, focus.zoom ?? 1.75) : view.zoom, rate, dt || 0.016);
    s.ready = true;

    // マップによっては、縦画面で見せる範囲のまんなかが少し南にある
    const cz = (MAP.frame.cz ?? 0) * (1 - wide);
    const mid = (lo + hi) / 2 + (bottom - top) / 2 / fit * -1;
    const center = new THREE.Vector3(s.x, 0, s.z + cz).addScaledVector(up, mid * (1 / s.mul));
    // どすん、と小さく揺れる。動きを減らす設定では揺らさない
    if (!still && sim.quake > 0.01) center.addScaledVector(up, Math.sin(now * 34) * sim.quake * 0.13).addScaledVector(right, Math.sin(now * 27) * sim.quake * 0.05);
    camera.position.copy(center).addScaledVector(dir, 90);
    camera.up.set(0, 1, 0);
    camera.lookAt(center);
    camera.zoom = fit * s.mul;
    camera.near = 1; camera.far = 220;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    cam = { camera, w: size.width, h: size.height };
  }, -2);
  return null;
}

export function setZoom(z: number) {
  view.zoom = clamp(z, 1, 3);
  clampPan();
}
export function pan(dx: number, dz: number) { view.panX += dx; view.panZ += dz; clampPan(); }
function clampPan() {
  const lim = 1 - 1 / (view.zoom + 0.35);
  view.panX = clamp(view.panX, -TRAY.halfX * lim * 1.2, TRAY.halfX * lim * 1.2);
  view.panZ = clamp(view.panZ, -TRAY.halfZ * lim * 1.2, TRAY.halfZ * lim * 1.2);
}

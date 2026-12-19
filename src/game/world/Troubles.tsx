import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { groundY } from '../config/layout';
import { MAP } from '../maps';
import { flameGeometry, markerModel, roadCrack } from '../models/facilities';
import { plastic } from '../models/materials';
import type { IncidentOn } from '../maps/types';
import type { Incident } from '../systems/incidents/incidents';
import { clamp01, damp, easeOutBack } from '../../utils/math';
import { useSim } from './context';
import { VIEW } from './mapView';

/** 目印の高さ。書いていないものは、建物の高さに合わせる */
const TOP: Partial<Record<IncidentOn, number>> = { person: 2.1, road: 1.7, animal: 5.4, node: 2.4, float: 1.9, plane: 3.4, job: 3 };
/** 火が乗る、屋根の高さ */
const ROOF = 2.9;
/** 同時に出す目印の数。多すぎると、どれを押すか迷う */
const SHOW = 6;
const WIDE: readonly IncidentOn[] = ['prop', 'facility', 'roof', 'float', 'plane', 'job'];
const flat = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, depthWrite: false });

function Flames() {
  const sim = useSim();
  const ref = useRef<THREE.InstancedMesh>(null);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  const T = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color(), e: new THREE.Euler() }), []);
  useFrame(({ camera }) => {
    const im = ref.current!, v = camera.getWorldDirection(new THREE.Vector3());
    let n = 0;
    for (const p of sim.props.props.values()) {
      if (p.flame < 0.02 || n > 54) continue;
      // ゆらゆら、ろうそくのように揺れる。点滅はさせない
      const roof = VIEW.props?.[p.kind]?.flame ?? ROOF, fit = roof < ROOF ? 0.62 : 1, base = roof + groundY(p.x, p.z);
      [[0, 0, 1.75], [0.95, 0.5, 1.2], [-0.9, 0.5, 1.3]].forEach(([dx, dz, size], i) => {
        const w = sim.time * 4 + i * 2 + p.x, k = p.flame * size! * fit * (1 + Math.sin(w) * 0.1);
        for (const [scale, color, front] of [[1, '#ff8a3d', 0], [0.6, '#ffd84a', 1.2]] as const) {
          T.p.set(p.x + dx! * fit, base - Math.abs(dx!) * 0.75 * fit, p.z + dz! * fit).addScaledVector(v, -4 - front);
          im.setMatrixAt(n, T.m.compose(T.p, T.q.setFromEuler(T.e.set(0, 0, Math.sin(w * 0.8) * 0.12)), T.s.set(k * scale * 1.15, k * scale * (1 + Math.sin(w * 1.3) * 0.08), k * scale * 1.15)));
          im.setColorAt(n++, T.c.set(color));
        }
      });
    }
    im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[flameGeometry(), mat, 60]} frustumCulled={false} />;
}

function Cracks() {
  const sim = useSim();
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => sim.cracks.forEach((c, i) => { const m = refs.current[i]; if (m) { m.visible = c > 0.02; m.scale.setScalar(0.35 + c * 0.85); } }));
  return <>{MAP.roadSpots.map(([x, z], i) => { const own = VIEW.crack?.(i); return <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={own ?? roadCrack()} material={plastic} position={[x, (own ? 0.05 : 0.125) + groundY(x, z), z]} rotation={[0, own ? 0 : i * 1.3, 0]} castShadow={!!own} receiveShadow visible={false} />; })}</>;
}

/** 進み具合の輪。描く三角形の数を変えて、ぐるっとたまっていく */
function Gauge({ refs, i }: { refs: React.RefObject<(THREE.Group | null)[]>; i: number }) {
  const geo = useMemo(() => new THREE.RingGeometry(0.92, 1.22, 48, 1, Math.PI / 2, -Math.PI * 2), []);
  const mats = useMemo(() => [flat('#ffffff'), Object.assign(flat('#43c46f'), { side: THREE.DoubleSide })] as const, []);
  return (
    <group ref={(g) => { refs.current[i] = g; }} visible={false}>
      <mesh material={mats[0]} renderOrder={20}><ringGeometry args={[0.84, 1.3, 40]} /></mesh>
      <mesh geometry={geo} material={mats[1]} position={[0, 0, 0.05]} renderOrder={21} />
    </group>
  );
}

/** 困りごとの目印。勧める1つだけを大きく、指のヒントつきで見せる */
function Markers() {
  const sim = useSim();
  const marks = useRef<(THREE.Mesh | null)[]>([]), gauges = useRef<(THREE.Group | null)[]>([]);
  const hand = useRef<THREE.Mesh>(null), halo = useRef<THREE.Group>(null), up = useRef<THREE.Mesh>(null);
  const haloMats = useMemo(() => [flat('#ffe14a'), flat('#fff6b8')] as const, []);
  const T = useMemo(() => ({ d: new THREE.Vector3(), grow: new Map<string, number>(), h: 0 }), []);

  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.1), t = sim.time, g = sim.goal(), d = camera.getWorldDirection(T.d);
    // 平行投影なので、カメラのほうへ寄せても画面の位置は変わらない。建物に隠れなくなる
    const front = (o: THREE.Object3D, x: number, y: number, z: number, by = 24) => { o.position.set(x, y, z).addScaledVector(d, -by); o.quaternion.copy(camera.quaternion); };
    const top = (i: Incident) => groundY(i.x, i.z) + (TOP[i.def.on] ?? (i.def.burns ? (VIEW.props?.[sim.props.get(i.target)?.kind ?? 'house']?.flame ?? ROOF) + 2 : i.kind === 'tree' ? 2 : i.y + 2.8));
    const list = sim.incidents.list, quiet = sim.phase === 'BOSS_INVASION' || sim.phase === 'SESSION_END_INVASION' || sim.phase === 'COOLDOWN';
    const open = quiet ? [] : list.filter((i) => i.state !== 'working' && !(i.state === 'open' && sim.phase === 'BOSS_BATTLE'))
      .sort((a, b) => Number(b.id === g?.id) - Number(a.id === g?.id) || Number(a.state === 'open') - Number(b.state === 'open') || a.def.priority - b.def.priority || a.id.localeCompare(b.id, 'en', { numeric: true })).slice(0, SHOW);
    marks.current.forEach((m, n) => {
      const i = open[n];
      if (!m) return;
      m.visible = !!i;
      if (!i) return;
      const best = i.id === g?.id, want = best ? 1.35 : i.state === 'open' ? 0.72 : 0.6;
      const k = damp(T.grow.get(i.id) ?? 0, want, 9, dt);
      T.grow.set(i.id, k);
      m.geometry = markerModel(i.def.icon);
      front(m, i.x, top(i) + (best ? 0.85 + Math.abs(Math.sin(t * 3.2)) * 0.4 : Math.sin(t * 2 + n) * 0.08), i.z, best ? 30 : 24);
      if (i.state !== 'open') m.rotateZ(Math.sin(t * 7) * 0.16);
      m.scale.setScalar(Math.max(0.01, k));
    });
    if (T.grow.size > 80) T.grow.clear();
    const busy = quiet ? [] : list.filter((i) => i.state === 'working').slice(0, SHOW);
    gauges.current.forEach((o, n) => {
      const i = busy[n];
      if (!o) return;
      o.visible = !!i;
      if (!i) return;
      front(o, i.x, top(i) + 0.4, i.z, 26);
      o.scale.setScalar(0.85 * easeOutBack(clamp01(i.t * 3)));
      (o.children[1] as THREE.Mesh).geometry.setDrawRange(0, Math.ceil(i.progress * 48) * 6);
    });
    // 足もとの光の輪と、指
    const at = g && (g.type === 'build' || sim.incidents.all.has(g.id)) && !quiet ? g : null, build = at?.type === 'build';
    halo.current!.visible = !!at; up.current!.visible = build;
    T.h = damp(T.h, at && sim.hint ? 1 : 0, 8, dt);
    hand.current!.visible = T.h > 0.03 && !!at;
    if (!at) return;
    const size = build ? 4.4 : WIDE.includes(sim.incidents.all.get(at.id)?.def.on ?? 'person') ? 2.3 : 1.15;
    halo.current!.position.set(at.x, 0.2 + groundY(at.x, at.z), at.z);
    halo.current!.children.forEach((c, i) => { const u = (t * 0.7 + i * 0.5) % 1; c.scale.setScalar(size * (0.8 + u * 0.55)); haloMats[i]!.opacity = (1 - u) * 0.9; });
    const y = build ? at.y + 3.4 : top(sim.incidents.all.get(at.id)!) + 0.85;
    if (build) { front(up.current!, at.x, y + Math.abs(Math.sin(t * 3.2)) * 0.5, at.z, 30); up.current!.scale.setScalar(1.7); }
    const press = Math.abs(Math.sin(t * 2.6));
    front(hand.current!, at.x, y, at.z, 34);
    hand.current!.translateX(1.15).translateY(0.1 + press * 0.75 - 0.3);
    hand.current!.rotateZ(-0.55); hand.current!.scale.setScalar(T.h * 1.35);
  });
  return (
    <>
      {Array.from({ length: SHOW }, (_, i) => <mesh key={i} ref={(m) => { marks.current[i] = m; }} geometry={markerModel('wrench')} material={plastic} visible={false} />)}
      {Array.from({ length: SHOW }, (_, i) => <Gauge key={i} refs={gauges} i={i} />)}
      <mesh ref={up} geometry={markerModel('up')} material={plastic} visible={false} />
      <mesh ref={hand} geometry={markerModel('hand')} material={plastic} visible={false} />
      <group ref={halo} visible={false}>{haloMats.map((m, i) => <mesh key={i} material={m} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}><ringGeometry args={[0.78, 1, 40]} /></mesh>)}</group>
    </>
  );
}
export const Troubles = () => <><Cracks /><Flames /><Markers /></>;

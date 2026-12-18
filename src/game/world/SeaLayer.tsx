import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MAP } from '../maps';
import type { IncidentKind } from '../maps/types';
import { nightUniform, plastic } from '../models/materials';
import { shipModel, type ShipModel } from '../models/ships';
import type { Ship } from '../systems/sea/ship';
import { clamp, clamp01, damp, dampAngle, easeOutBack, wrapAngle } from '../../utils/math';
import { useSim } from './context';
import { view } from './Stage';

/**
 * 海のあるマップで使う、水面・船・航跡・海に浮かぶもの・ロープ。
 * 波は水面の明るさだけで見せる。動きはゆっくりで、点滅はしない。
 */
const time = { value: 0 };
function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#4fbfe8', roughness: 0.16, metalness: 0, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vP; uniform float uT;
        float swell(vec2 p) { return sin(p.x * 0.9 + sin(p.y * 0.7 + uT * 0.5) * 1.3 + uT * 0.6) * 0.5 + sin(p.y * 1.5 - uT * 0.8 + sin(p.x * 0.5) * 1.6) * 0.5; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float w = swell(vP);
        // おもちゃのさざ波。白っぽい細い帯が、ゆっくり流れる
        float crest = smoothstep(0.62, 0.8, w) * (1.0 - smoothstep(0.84, 0.94, w));
        // 輪にならないように、ところどころ切る
        crest *= smoothstep(0.0, 0.7, sin(vP.x * 1.35 - vP.y * 1.1 + uT * 0.25));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.52, 0.80), smoothstep(0.1, 1.0, -w) * 0.22);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.93, 1.0), crest * 0.42);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 g = vec2(swell(vP + vec2(0.1, 0.0)) - w, swell(vP + vec2(0.0, 0.1)) - w) * 0.55;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz);`);
  };
  return m;
}
function Water({ geo }: { geo: THREE.BufferGeometry }) {
  const mat = useMemo(waterMaterial, []), sim = useSim();
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(() => { time.value = sim.time; });
  return <mesh geometry={geo} material={mat} position={[0, MAP.sea!.y, 0]} receiveShadow />;
}

// ───────── 航跡と波紋 ─────────

const MAX = 260;
interface Bit { t: number; life: number; x: number; z: number; from: number; to: number; alpha: number }
/** 泡。新しいものから順に入れ替わる */
export class Foam {
  readonly bits: Bit[] = Array.from({ length: MAX }, () => ({ t: 1, life: 1, x: 0, z: 0, from: 0, to: 0, alpha: 0 }));
  private next = 0;
  add(x: number, z: number, from: number, to: number, life: number, alpha = 0.7) { Object.assign(this.bits[this.next++ % MAX]!, { t: 0, life, x, z, from, to, alpha }); }
}
const foam = () => {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, toneMapped: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aA;\nvarying float vA;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vA;');
  };
  return m;
};
function FoamView({ pool, geo }: { pool: Foam; geo: THREE.BufferGeometry }) {
  const sim = useSim(), ref = useRef<THREE.InstancedMesh>(null), mat = useMemo(foam, []);
  const a = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1), []);
  useMemo(() => { geo.setAttribute('aA', a); }, [geo, a]);
  useEffect(() => () => { mat.dispose(); geo.dispose(); }, [mat, geo]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), im = ref.current!, e = im.instanceMatrix.array as Float32Array, y = MAP.sea!.y + 0.015;
    mat.color.setScalar(1 - nightUniform.value * 0.45);
    let n = 0;
    for (const b of pool.bits) {
      if (b.t >= b.life) continue;
      b.t += dt;
      const u = clamp01(b.t / b.life), s = b.from + (b.to - b.from) * (1 - (1 - u) ** 2), o = n * 16;
      e.fill(0, o, o + 16); e[o] = e[o + 10] = s; e[o + 5] = 1; e[o + 12] = b.x; e[o + 13] = y + n * 0.00002; e[o + 14] = b.z; e[o + 15] = 1;
      a.array[n++] = b.alpha * (1 - u) * Math.min(1, u * 6);
    }
    im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; a.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, MAX]} frustumCulled={false} renderOrder={1} />;
}

// ───────── 船 ─────────

interface Rig { root: THREE.Group; parts: Record<string, THREE.Object3D>; model: ShipModel; a: number; b: number; roll: number; last: number; trail: number; drift: number }
export function buildShip(model: ShipModel): { root: THREE.Group; parts: Record<string, THREE.Object3D> } {
  const root = new THREE.Group(), body = new THREE.Mesh(model.body, plastic), parts: Record<string, THREE.Object3D> = {};
  body.castShadow = body.receiveShadow = true; root.add(body);
  for (const [n, p] of Object.entries(model.parts)) { const m = new THREE.Mesh(p.geo, plastic); m.castShadow = true; m.position.set(...p.pivot); parts[n] = m; }
  for (const [n, p] of Object.entries(model.parts)) (parts[p.on ?? ''] ?? root).add(parts[n]!);
  return { root, parts };
}
function Ships({ trail, rings }: { trail: Foam; rings: Foam }) {
  const sim = useSim(), sea = sim.sea!, group = useRef<THREE.Group>(null), rigs = useRef(new Map<number, Rig>());
  useEffect(() => {
    const map = rigs.current;
    const sync = () => {
      const alive = new Set(sea.ships.map((s) => s.id));
      for (const [id, r] of map) if (!alive.has(id)) { r.root.removeFromParent(); map.delete(id); }
      for (const s of sea.ships) if (!map.has(s.id)) { const model = shipModel(s.kind, s.color), r: Rig = { ...buildShip(model), model, a: 0, b: 0, roll: 0, last: s.heading, trail: 0, drift: s.id }; map.set(s.id, r); group.current?.add(r.root); }
    };
    sea.onListChange = sync; sync();
    return () => { sea.onListChange = () => {}; map.forEach((r) => r.root.removeFromParent()); map.clear(); };
  }, [sea]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), t = sim.time, y = sea.def.y;
    for (const s of sea.ships) {
      const r = rigs.current.get(s.id);
      if (!r) continue;
      r.root.visible = !s.hidden;
      if (s.hidden) continue;
      const hop = Math.sin(Math.min(1, s.hop) * Math.PI) * 0.4, size = s.appear < 1 ? Math.max(0.02, easeOutBack(clamp01(s.appear))) : 1, soft = 1 / Math.sqrt(s.spec.length);
      r.roll = damp(r.roll, clamp(wrapAngle(s.heading - r.last) / Math.max(dt, 1e-3) * s.speed * 0.05, -0.16, 0.16), 3, dt); r.last = s.heading;
      r.root.position.set(s.x, y + Math.sin(t * 1.3 + s.id * 2) * 0.06 + hop, s.z);
      r.root.rotation.set(Math.sin(t * 1.1 + s.id) * 0.05 * soft - Math.min(0.09, s.speed * 0.013), s.heading, Math.sin(t * 1.5 + s.id * 1.3) * 0.11 * soft + r.roll, 'YXZ');
      r.root.scale.setScalar(size);
      animate(s, r, t, dt);
      // 船尾から泡が広がり、船首が水を切る
      r.trail += s.speed * dt; r.drift += dt;
      const fx = Math.sin(s.heading), fz = Math.cos(s.heading), L = s.spec.length / 2, W = s.spec.width / 2;
      if (r.trail > 0.42) {
        r.trail = 0;
        const k = Math.min(1, s.speed / 2.2);
        trail.add(s.x - fx * L, s.z - fz * L, W * 0.5, W * (1 + k * 0.7), 2.1, 0.5 * k);
        for (const d of [1, -1]) trail.add(s.x + fx * L * 0.6 + fz * d * W * 0.95, s.z + fz * L * 0.6 - fx * d * W * 0.95, 0.1, 0.34 + 0.2 * k, 1.3, 0.55 * k);
      }
      if (s.speed < 0.15 && r.drift > 2.6) { r.drift = 0; rings.add(s.x, s.z, L * 0.7, L * 1.25, 2.8, 0.3); }
    }
  });
  return <group ref={group} />;
}
function animate(s: Ship, r: Rig, t: number, dt: number) {
  const p = r.parts, at = s.workAt, aim = at ? Math.atan2(at.x - s.x, at.z - s.z) - s.heading : 0;
  for (const n of ['beaconL', 'beaconR']) p[n]?.scale.setScalar(s.priority ? 1 + 0.35 * Math.sin(t * 7 + (n === 'beaconL' ? 0 : Math.PI)) : 0.85);
  r.b = dampAngle(r.b, aim, 2.5, dt); r.a = damp(r.a, at ? 1 : 0, 2, dt);
  if (p.gun) p.gun.rotation.y = r.b;
  if (p.gun2) p.gun2.rotation.y = at ? r.b : dampAngle(p.gun2.rotation.y, Math.PI, 2, dt);
  if (p.turret) {
    p.turret.rotation.y = r.b; p.boom!.rotation.x = -(0.24 + r.a * (0.42 + Math.sin(t * 1.9) * 0.14));
    p.hook!.rotation.x = -p.boom!.rotation.x + Math.sin(t * 2.2) * 0.1 * r.a; p.hook!.scale.y = 0.4 + r.a * 0.75;
  }
}

// ───────── 浮いているもの・ロープ ─────────

function Floats({ models, rings }: { models: Partial<Record<IncidentKind, THREE.BufferGeometry>>; rings: Foam }) {
  const sim = useSim(), refs = useRef<(THREE.Mesh | null)[]>([]), wait = useRef(0), first = Object.values(models)[0]!;
  useFrame((_, raw) => {
    wait.current -= raw;
    const ring = wait.current < 0; if (ring) wait.current = 1.1;
    sim.floats.forEach((f, n) => {
      const m = refs.current[n], at = MAP.sea!.spots[n]!, t = sim.time + n;
      if (!m) return;
      const geo = f.kind && models[f.kind];
      m.visible = !!geo && f.k > 0.02;
      if (!geo || !m.visible) return;
      m.geometry = geo;
      const person = !!f.who || (MAP.incidents[f.kind!]?.person ?? false);
      m.position.set(at[0], MAP.sea!.y + 0.06 + Math.sin(t * 1.8) * 0.06 - (1 - f.k) * 1.6, at[1]);
      m.rotation.set(Math.sin(t * 1.2) * 0.08, person ? 0 : n * 1.7 + Math.sin(t * 0.5) * 0.4, Math.cos(t * 1.4) * 0.08);
      if (ring) rings.add(at[0], at[1], 0.7, 1.9, 2.4, 0.5);
    });
  });
  return <>{sim.floats.map((_, i) => <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={first} material={plastic} castShadow visible={false} />)}</>;
}
/** 岸の人や船から、現場へのびるロープ */
function Ropes() {
  const sim = useSim(), ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.CylinderGeometry(0.045, 0.045, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), []), mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff3cf', roughness: 0.8 }), []);
  const T = useMemo(() => ({ o: new THREE.Object3D(), b: new THREE.Vector3() }), []);
  useFrame(() => {
    const im = ref.current!, y = MAP.sea!.y;
    let n = 0;
    const tie = (x: number, h: number, z: number, i: { x: number; z: number }) => {
      if (n >= 16) return;
      T.o.position.set(x, h, z); T.o.lookAt(T.b.set(i.x, y + 0.45, i.z)); T.o.scale.set(1, 1, T.o.position.distanceTo(T.b)); T.o.updateMatrix(); im.setMatrixAt(n++, T.o.matrix);
    };
    if (!sim.encounter) {
      for (const p of sim.people.list) { const i = p.act === 'rope' && p.state === 'work' && p.task ? sim.incidents.all.get(p.task) : null; if (i) tie(p.x, 0.95, p.z, i); }
      for (const u of sim.facilities.units) { const i = u.ship?.state === 'hold' && u.incident ? sim.incidents.all.get(u.incident) : null; if (i && i.def.act === 'rope') tie(u.ship!.x, y + 0.8, u.ship!.z, i); }
    }
    im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, 16]} frustumCulled={false} visible={false} />;
}

/** デバッグ用：航路の網と、船のいまの行き先 */
function Routes() {
  const sim = useSim(), ref = useRef<THREE.LineSegments>(null), geo = useMemo(() => new THREE.BufferGeometry(), []), mat = useMemo(() => new THREE.LineBasicMaterial({ color: '#ff2d55', depthTest: false, transparent: true }), []);
  useFrame(() => {
    ref.current!.visible = view.routes;
    if (!view.routes) return;
    const p: number[] = [], y = 0.3, N = MAP.sea!.nodes;
    for (const [a, b] of MAP.sea!.edges) p.push(N[a]![0], y, N[a]![1], N[b]![0], y, N[b]![1]);
    for (const s of sim.sea!.ships) if (s.path) for (let d = s.s; d < s.path.length; d += 0.8) { const a = s.path.sample(d), b = s.path.sample(Math.min(s.path.length, d + 0.4)); p.push(a.x, y + 0.3, a.z, b.x, y + 0.3, b.z); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  });
  return <lineSegments ref={ref} args={[geo, mat]} frustumCulled={false} renderOrder={40} visible={false} />;
}
/** rings は、ボスや海の生きものの波紋を足すために、外から渡す */
export function SeaLayer({ water, floats, rings }: { water: THREE.BufferGeometry; floats: Partial<Record<IncidentKind, THREE.BufferGeometry>>; rings: Foam }) {
  const trail = useMemo(() => new Foam(), []);
  const disc = useMemo(() => new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), []), ring = useMemo(() => new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), []);
  return <><Water geo={water} /><FoamView pool={trail} geo={disc} /><FoamView pool={rings} geo={ring} /><Ships trail={trail} rings={rings} /><Floats models={floats} rings={rings} /><Ropes />{__DEBUG_TOOLS__ && <Routes />}</>;
}

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MAP } from '../maps';
import type { IncidentKind } from '../maps/types';
import { aircraftModel, baggageCar, chocks, fuelCar, oops, pushCar, stairsCar, type AircraftModel } from '../models/aircraft';
import { nightUniform, plastic } from '../models/materials';
import { wheelGeometry } from '../models/vehicles';
import type { Aircraft } from '../systems/air/aircraft';
import { clamp01, damp, dampAngle, smooth } from '../../utils/math';
import { useSim } from './context';
import { view } from './Stage';

/** 空港のあるマップで使う、飛行機・駐機場の世話・ひこうき雲・滑走路の落とし物 */
const SOLID = { material: plastic, castShadow: true } as const;
const S = Math.sin;
/** 地面の高さ。駐機場と滑走路の舗装の上 */
const Y = 0.1;
/** 小さな画面でも見つけやすいように、飛行機だけ少し大きく描く */
const BIG = 1.1;

interface Rig { root: THREE.Group; tip: THREE.Group; gear: THREE.Mesh; props: THREE.Mesh[]; model: AircraftModel; lean: number }
/** 空の絵や街選びの絵にも使う、組み立てた飛行機 */
export function buildAircraft(model: AircraftModel): Omit<Rig, 'lean' | 'model'> {
  const root = new THREE.Group(), tip = new THREE.Group(), body = new THREE.Mesh(model.body, plastic), gear = new THREE.Mesh(model.gear, plastic);
  root.rotation.order = tip.rotation.order = 'YXZ'; body.castShadow = body.receiveShadow = gear.castShadow = true; root.scale.setScalar(BIG);
  // 胴のまんなかを軸にかたむける
  tip.position.y = model.axis; body.position.y = -model.axis; gear.position.y = Math.max(...model.wheels.map((w) => w[3])) + 0.36 - model.axis; tip.add(body, gear); root.add(tip);
  const props = model.props.map((p) => { const m = new THREE.Mesh(p.geo, plastic); m.position.set(p.at[0], p.at[1] - model.axis, p.at[2]); m.castShadow = true; tip.add(m); return m; });
  return { root, tip, gear, props };
}

const MAX = 12;
function Planes({ trail }: { trail: Trail }) {
  const sim = useSim(), air = sim.air!, group = useRef<THREE.Group>(null), wheels = useRef<THREE.InstancedMesh>(null), rigs = useRef(new Map<number, Rig>()), puff = useRef(new Map<number, number>());
  const T = useMemo(() => ({ m: new THREE.Matrix4(), w: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3() }), []);
  useEffect(() => {
    const map = rigs.current;
    const sync = () => {
      const alive = new Set(air.planes.map((a) => a.id));
      for (const [id, r] of map) if (!alive.has(id)) { r.root.removeFromParent(); map.delete(id); }
      for (const a of air.planes) if (!map.has(a.id)) { const model = aircraftModel(a.kind, a.color), r: Rig = { ...buildAircraft(model), model, lean: 0 }; map.set(a.id, r); group.current?.add(r.root); }
    };
    air.onListChange = sync; sync();
    return () => { air.onListChange = () => {}; map.forEach((r) => r.root.removeFromParent()); map.clear(); };
  }, [air]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), W = wheels.current!, t = sim.time;
    let n = 0;
    for (const a of air.planes) {
      const r = rigs.current.get(a.id);
      if (!r) continue;
      r.root.visible = !a.hidden;
      if (a.hidden) continue;
      const hop = S(Math.min(1, a.hop) * Math.PI) * 0.4, air1 = clamp01(a.y / 2), shake = a.speed > 0.3 && a.y < 0.05 ? S(t * 12 + a.id) * 0.012 : 0;
      r.lean = damp(r.lean, a.broken ? 1 : 0, 3, dt);
      r.root.position.set(a.x, a.y + Y + hop + shake + S(t * 1.6 + a.id * 2) * 0.1 * air1, a.z);
      r.root.rotation.set(0, a.heading, 0); r.tip.rotation.set(a.pitch + r.lean * 0.07, 0, a.roll + r.lean * 0.09 + S(a.hop * 14) * a.hop * 0.06);
      r.gear.visible = a.gear > 0.04; r.gear.scale.y = Math.max(0.04, a.gear);
      r.props.forEach((p, i) => { p.rotation.z = a.prop * (i % 2 ? -1 : 1); });
      if (a.gear > 0.06) {
        r.root.updateMatrixWorld(true); const g = r.model.axis;
        for (const [x, y, z, rad] of r.model.wheels) if (n < MAX * 3) W.setMatrixAt(n++, T.w.multiplyMatrices(r.tip.matrixWorld, T.m.compose(T.p.set(x, y - g + (1 - a.gear) * (g - 0.5), z), T.q.setFromEuler(T.e.set(a.wheel, 0, 0)), T.s.setScalar(rad * (0.5 + a.gear * 0.5)))));
      }
      // 航空ショーの、色つきのひこうき雲。ふだんの離陸では、白いものが少しだけ
      const high = a.y > 5 && (a.state === 'CLIMB' || a.state === 'CRUISE' || a.state === 'LEAVE');
      if (a.smoke || high) {
        const d = (puff.current.get(a.id) ?? 0) + a.speed * dt, gap = a.smoke ? 0.62 : 1.5;
        puff.current.set(a.id, d > gap ? 0 : d);
        if (d > gap) { const f = Math.cos(a.pitch), L = a.spec.length * 0.5; trail.add(a.x - S(a.heading) * f * L, a.y + Y + r.model.axis + S(a.pitch) * L, a.z - Math.cos(a.heading) * f * L, a.smoke ? (a.role === 'show' ? 0.34 : 0.26) : 0.11, a.smoke ? 2.7 : 1.5, a.smoke ? a.color : '#ffffff'); }
      }
    }
    W.count = n; W.visible = n > 0; W.instanceMatrix.needsUpdate = true;
  });
  return <><group ref={group} /><instancedMesh ref={wheels} args={[wheelGeometry(), plastic, MAX * 3]} frustumCulled={false} /></>;
}

// ───────── ひこうき雲 ─────────

const PUFFS = 460;
class Trail {
  readonly bits = Array.from({ length: PUFFS }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, r: 0, c: '#ffffff' }));
  private next = 0;
  add(x: number, y: number, z: number, r: number, life: number, c: string) { Object.assign(this.bits[this.next++ % PUFFS]!, { t: 0, life, x, y, z, r, c }); }
}
function TrailView({ trail }: { trail: Trail }) {
  const sim = useSim(), ref = useRef<THREE.InstancedMesh>(null), geo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []), mat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []), c = useMemo(() => new THREE.Color(), []), w = useMemo(() => new THREE.Color('#ffffff'), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), im = ref.current!, e = im.instanceMatrix.array as Float32Array;
    mat.color.setScalar(1 - nightUniform.value * 0.3);
    let n = 0;
    for (const b of trail.bits) {
      if (b.t >= b.life) continue;
      b.t += dt;
      // ふわっとふくらんで、小さくなって消える
      const u = clamp01(b.t / b.life), s = b.r * (0.5 + Math.min(1, u * 4) * 0.5 + u * 0.5) * (1 - smooth((u - 0.6) / 0.4)), o = n * 16;
      e.fill(0, o, o + 16); e[o] = e[o + 5] = e[o + 10] = s; e[o + 12] = b.x; e[o + 13] = b.y; e[o + 14] = b.z; e[o + 15] = 1;
      im.setColorAt(n++, c.set(b.c).lerp(w, 0.3 + u * 0.4));
    }
    im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, PUFFS]} frustumCulled={false} />;
}

// ───────── 駐機場 ─────────

/** 駐機中の世話。階段の車・荷物の車・燃料の車が、順番に来て、出発の前に離れる。押し出すときは、前の車が付いていく */
function Ramp({ a }: { a: Aircraft }) {
  const sim = useSim(), air = sim.air!, r = useRef<Record<string, THREE.Object3D | null>>({}), set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; }, st = useRef({ stairs: 0, bags: 0, fuel: 0, push: 0, px: 0, pz: 0, ph: 0 });
  useFrame((_, raw) => {
    const o = r.current, s = st.current, dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), root = o.root!;
    const there = a.parked && !a.hidden && a.stand !== null, at = there ? air.def.stands[a.stand!]! : null, u = air.service(a), care = there && !a.broken && !sim.encounter && !air.show && sim.life > 0.35 && (a.state === 'SERVICING' || a.t < 1);
    const go = (k: 'stairs' | 'bags' | 'fuel', on: boolean) => { s[k] = damp(s[k], on ? 1 : 0, 2.6, dt); return s[k]; };
    const side = a.spec.span * 0.16, L = a.spec.length;
    const A = go('stairs', care && u > 0.08 && u < 0.86), B = go('bags', care && u > 0.2 && u < 0.78), F = go('fuel', care && sim.facilities.active(MAP.incidents.plane?.facility ?? null) >= 2 && u > 0.3 && u < 0.7);
    root.visible = !!at; if (at) { root.position.set(at.at[0], Y, at.at[1]); root.rotation.y = at.heading; }
    // 横から近づいて、ぴたっと止まる。荷物は、ことこと上下する
    o.stairs!.visible = A > 0.03; o.stairs!.position.set(side + 1.06 + (1 - A) * 1.3, 0, L * 0.2); o.stairs!.rotation.y = -Math.PI / 2; o.stairs!.scale.setScalar(smooth(A * 2.2) * 0.92);
    o.bags!.visible = B > 0.03; o.bags!.position.set(-side - 1.05, S(sim.time * 5) * 0.012 * B, -L * 0.18 - (1 - B) * 1.2); o.bags!.scale.setScalar(smooth(B * 2.2) * 0.82);
    o.fuel!.visible = F > 0.03; o.fuel!.position.set(side + 1.12, 0, -L * 0.24 - (1 - F) * 1.2); o.fuel!.scale.setScalar(smooth(F * 2.2) * 0.82);
    o.cone!.visible = there && !air.show; o.oops!.visible = there && a.broken;
    const push = o.push!, on = a.state === 'PUSHBACK' || (a.state === 'PARKED' && a.t > 0.2 && !a.broken && sim.life > 0.35);
    // 押す車は、機首の車輪につく。役目がすむと、その場からバックで離れて小さくなる
    const was = s.push; s.push = damp(s.push, on ? 1 : 0, on ? 4 : 2, dt); push.visible = s.push > 0.04;
    const fx = S(a.heading), fz = Math.cos(a.heading), d = L * 0.36 + 1.6;
    if (on) { s.px = a.x + fx * d; s.pz = a.z + fz * d; s.ph = was < 0.05 ? a.heading + Math.PI : dampAngle(s.ph, a.heading + Math.PI, 12, dt); }
    push.position.set(s.px + fx * (1 - s.push) * 1.4, Y, s.pz + fz * (1 - s.push) * 1.4); push.rotation.y = s.ph; push.scale.setScalar(smooth(s.push * 1.8) * 0.9);
  });
  return (
    <>
      <group ref={set('root')} visible={false}>
        <mesh ref={set('stairs')} geometry={stairsCar()} {...SOLID} /><mesh ref={set('bags')} geometry={baggageCar()} {...SOLID} /><mesh ref={set('fuel')} geometry={fuelCar()} {...SOLID} />
        <mesh ref={set('cone')} geometry={chocks()} material={plastic} /><mesh ref={set('oops')} geometry={oops()} {...SOLID} />
      </group>
      <mesh ref={set('push')} geometry={pushCar()} {...SOLID} visible={false} />
    </>
  );
}

/** 落とし物・荷物・小鳥など、地面の決まった場所に現れるもの */
function Spots({ models }: { models: Partial<Record<IncidentKind, THREE.BufferGeometry>> }) {
  const sim = useSim(), refs = useRef<(THREE.Mesh | null)[]>([]), first = Object.values(models)[0]!;
  useFrame(() => sim.floats.forEach((f, n) => {
    const m = refs.current[n], at = sim.spots[n]!, geo = f.kind && models[f.kind];
    if (!m) return;
    m.visible = !!geo && f.k > 0.02;
    if (!geo || !m.visible) return;
    const live = f.kind === 'flock', t = sim.time * 3 + n;
    m.geometry = geo; m.position.set(at[0], Y + (live ? Math.max(0, S(t * 2)) * 0.16 : 0), at[1]); m.rotation.y = n * 1.7 + (live ? S(t * 0.4) * 0.5 : 0); m.scale.setScalar(Math.max(0.02, smooth(f.k)) * (live ? 1.15 : 1));
  }));
  return <>{sim.floats.map((_, i) => <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={first} {...SOLID} visible={false} />)}</>;
}

/** デバッグ用：飛行機のいまの道と、滑走路の予約（赤）・駐機場の予約（黄） */
function Routes() {
  const sim = useSim(), ref = useRef<THREE.LineSegments>(null), geo = useMemo(() => new THREE.BufferGeometry(), []), mat = useMemo(() => new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }), []);
  useFrame(() => {
    ref.current!.visible = view.routes;
    if (!view.routes) return;
    const p: number[] = [], c: number[] = [], air = sim.air!, color = new THREE.Color(), seg = (a: readonly number[], b: readonly number[]) => { p.push(...a, ...b); for (let i = 0; i < 2; i++) c.push(color.r, color.g, color.b); };
    const box = (x0: number, z0: number, x1: number, z1: number) => { const q = [[x0, 0.4, z0], [x1, 0.4, z0], [x1, 0.4, z1], [x0, 0.4, z1]]; q.forEach((v, i) => seg(v, q[(i + 1) % 4]!)); };
    for (const a of air.planes) if (a.course && !a.hidden) { color.set(a.color); for (let d = a.s; d < a.course.length; d += 0.9) { const u = a.course.sample(d), v = a.course.sample(Math.min(a.course.length, d + 0.5)); seg([u.x, u.y + 0.3, u.z], [v.x, v.y + 0.3, v.z]); } }
    color.set(air.runway !== null ? '#ff2d55' : air.field.runway ? '#22c55e' : '#888888'); box(...air.def.runway);
    color.set('#ffb300'); for (const a of air.planes) if (a.stand !== null) { const [x, z] = air.def.stands[a.stand]!.at; box(x - 2, z - 2.4, x + 2, z + 2.4); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  });
  return <lineSegments ref={ref} args={[geo, mat]} frustumCulled={false} renderOrder={40} visible={false} />;
}

export function AirLayer({ spots }: { spots: Partial<Record<IncidentKind, THREE.BufferGeometry>> }) {
  const sim = useSim(), trail = useMemo(() => new Trail(), []);
  return <><Planes trail={trail} /><TrailView trail={trail} />{sim.air!.civil.map((a) => <Ramp key={a.id} a={a} />)}<Spots models={spots} />{__DEBUG_TOOLS__ && MAP.air && <Routes />}</>;
}

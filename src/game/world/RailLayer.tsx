import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Kit } from '../models/kit';
import { garland, gateLamp, gateModel, gondolaModel, pulleyModel, railCarModel, trainCars } from '../models/railway';
import type { CarPose, RailCar } from '../systems/rail/railway';
import { clamp01, damp, dampAngle, easeOutBounce } from '../../utils/math';
import { SOLID } from './Common';
import { useSim } from './context';
import { propMatrix } from './PropLayer';

/** 鉄道のあるマップで使う、列車・線路の作業車・踏切と、ロープウェイ */
const S = Math.sin;
const put = (o: THREE.Object3D, p: CarPose, up: number, roll: number) => { o.position.set(p.x, p.y + 0.02 + up, p.z); o.rotation.set(-p.pitch, p.heading, roll, 'YXZ'); };

function Trains() {
  const sim = useSim(), R = sim.railway!, refs = useRef<(THREE.Group | null)[]>([]), extra = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    let n = 0;
    for (const t of R.trains) t.spec.cars.forEach((o, i) => {
      const g = refs.current[n], f = extra.current[n]; n++;
      if (!g) return;
      put(g, t.pose(o), Math.max(0, S(t.hop * Math.PI * 2 - i * 0.7)) * 0.3 * t.hop + S(sim.time * 9 + i) * 0.007 * t.speed, S(sim.time * 3.4 + i * 0.8) * 0.006 * t.speed);
      if (f) f.visible = R.festive;
    });
  });
  let n = 0;
  return <>{R.trains.flatMap((t) => trainCars(t.kind).map((geo, i) => { const at = n++; return <group key={`${t.id}:${i}`} ref={(g) => { refs.current[at] = g; }}><mesh geometry={geo} {...SOLID} /><mesh ref={(m) => { extra.current[at] = m; }} geometry={garland()} position={[0, i || t.kind === 'passenger' ? 1.1 : 1.2, i ? 0 : -0.8]} scale={i ? 1 : [1, 1, 0.5]} {...SOLID} visible={false} /></group>; }))}</>;
}

/** 線路の作業車。現場のほうへ、腕や作業台をのばす */
function WorkCar({ c }: { c: RailCar }) {
  const sim = useSim(), m = railCarModel(c.kind), r = useRef<Partial<Record<string, THREE.Object3D | null>>>({}), st = useRef({ a: 0, b: 0 });
  const set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; };
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), o = r.current, g = o.root!, p = c.pose, s = st.current, t = sim.time, at = c.workAt;
    put(g, p, S(Math.min(c.hop, 1) * Math.PI) * 0.4 + (c.appear < 1 ? (1 - easeOutBounce(clamp01(c.appear))) * 9 : 0), 0);
    s.a = damp(s.a, at ? 1 : 0, 2.4, dt); s.b = dampAngle(s.b, at ? Math.atan2(at.x - p.x, at.z - p.z) - p.heading : 0, 2.5, dt);
    o.lamp!.scale.setScalar(c.state === 'home' ? 0.85 : 1 + 0.35 * S(t * 7));
    if (o.lift) o.lift.position.y = 1 + s.a * (0.72 + S(t * 1.6) * 0.18);
    if (o.turret) { o.turret.rotation.y = s.b; o.boom!.rotation.x = -(0.12 + s.a * (0.62 + S(t * 2.2) * 0.12)); o.hook!.rotation.x = -o.boom!.rotation.x + S(t * 2.6) * 0.12 * s.a; o.hook!.scale.y = 0.3 + s.a * 0.7; }
  });
  const P = m.parts, at = (n: keyof typeof P) => [...P[n]!.at] as [number, number, number];
  return (
    <group ref={set('root')}>
      <mesh geometry={m.body} {...SOLID} /><mesh ref={set('lamp')} geometry={P.lamp!.geo} position={at('lamp')} {...SOLID} />
      {P.lift && <mesh ref={set('lift')} geometry={P.lift.geo} position={at('lift')} {...SOLID} />}
      {P.turret && <mesh ref={set('turret')} geometry={P.turret.geo} position={at('turret')} {...SOLID}><mesh ref={set('boom')} geometry={P.boom!.geo} position={at('boom')} {...SOLID}><mesh ref={set('hook')} geometry={P.hook!.geo} position={at('hook')} {...SOLID} /></mesh></mesh>}
    </group>
  );
}

/** 踏切。倒れることのある遮断機は PropLayer が柱を描き、ここでは腕だけを動かす */
function Gates() {
  const sim = useSim(), R = sim.railway!, G = gateModel(), roots = useRef<(THREE.Group | null)[]>([]), arms = useRef<(THREE.Mesh | null)[]>([]), lamps = useRef<(THREE.Mesh | null)[]>([]);
  const list = useMemo(() => {
    const props = [...sim.props.props.values()].filter((p) => p.kind === 'gate');
    const fixed = R.def.crossings.flatMap((c, n) => (props.some((p) => p.variant === n) ? [] : [[-1, -Math.PI / 2], [1, Math.PI / 2]].map(([s, ry]) => ({ n, x: c.at[0] + s! * 1.5, z: c.at[1] + s! * 2.2, ry: ry! }))));
    return [...props.map((p) => ({ n: p.variant ?? 0, prop: p })), ...fixed.map((f) => ({ n: f.n, fixed: f }))];
  }, [sim, R]);
  useFrame(() => list.forEach((q, i) => {
    const g = roots.current[i], a = arms.current[i], l = lamps.current[i];
    if (!g || !a || !l) return;
    const broken = 'prop' in q && q.prop.state !== 'standing';
    if ('prop' in q) { propMatrix(q.prop, 0, 1, g.matrix); g.matrixWorldNeedsUpdate = true; }
    a.rotation.x = broken ? 0.3 : -(1 - R.gates[q.n]!) * 1.35;
    l.visible = !broken && R.closing[q.n]!; l.scale.setScalar(1 + S(sim.time * 3) * 0.05);
  }));
  return <>{list.map((q, i) => (
    <group key={i} ref={(g) => { roots.current[i] = g; }} matrixAutoUpdate={!('prop' in q)} position={'fixed' in q ? [q.fixed.x, 0.06, q.fixed.z] : undefined} rotation={'fixed' in q ? [0, q.fixed.ry, 0] : undefined}>
      {'fixed' in q && <mesh geometry={G.post} {...SOLID} />}
      <mesh ref={(m) => { lamps.current[i] = m; }} geometry={gateLamp()} {...SOLID} visible={false} />
      <group rotation={[0, Math.PI / 2, 0]}><mesh ref={(m) => { arms.current[i] = m; }} geometry={G.arm} position={[0, 0.95, 0]} {...SOLID} /></group>
    </group>
  ))}</>;
}

/** 2台のゴンドラと、ロープと滑車 */
function Ropeway() {
  const sim = useSim(), W = sim.ropeway!, cars = useRef<(THREE.Group | null)[]>([]), flags = useRef<(THREE.Mesh | null)[]>([]), wheels = useRef<(THREE.Mesh | null)[]>([]), spin = useRef(0);
  const { cable, heading } = useMemo(() => {
    const { low: a, high: b, gap } = W.def, k = new Kit(), dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), n = 18;
    const at = (u: number, s: number) => new THREE.Vector3(a[0] + dx * u + (-dz / len) * s, a[1] + (b[1] - a[1]) * u - S(u * Math.PI) * 0.45 + 0.1, a[2] + dz * u + (dx / len) * s);
    for (const s of [gap / 2, -gap / 2]) for (let i = 0; i < n; i++) { const p = at(i / n, s), q = at((i + 1) / n, s), d = q.clone().sub(p), l = d.length(), m = p.add(q).multiplyScalar(0.5); k.cube(0.06, 0.06, l + 0.02, '#5b6478', [m.x, m.y, m.z], { rot: new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize())).toArray().slice(0, 3) as [number, number, number] }); }
    return { cable: k.build(), heading: Math.atan2(dx, dz) };
  }, [W]);
  useEffect(() => () => cable.dispose(), [cable]);
  useFrame((_, raw) => {
    W.gondolas.forEach((g, i) => { const o = cars.current[i]; if (!o) return; o.position.set(g.x, g.y + 0.1, g.z); o.rotation.set(0, heading, g.sway, 'YXZ'); if (flags.current[i]) flags.current[i]!.visible = W.festive; });
    if (W.moving) spin.current += Math.min(raw, 0.1) * Math.min(sim.speed, 4) * 1.6;
    wheels.current.forEach((w) => { if (w) w.rotation.y = spin.current; });
  });
  return (
    <>
      <mesh geometry={cable} {...SOLID} />
      {[W.def.low, W.def.high].map((p, i) => <mesh key={i} ref={(m) => { wheels.current[i] = m; }} geometry={pulleyModel()} position={[p[0], p[1] + 0.1, p[2]]} {...SOLID} />)}
      {['#f2604f', '#ffc02e'].map((c, i) => <group key={c} ref={(g) => { cars.current[i] = g; }}><mesh geometry={gondolaModel(c)} {...SOLID} /><mesh ref={(m) => { flags.current[i] = m; }} geometry={garland()} position={[0, -1.7, 0]} scale={0.8} {...SOLID} visible={false} /></group>)}
    </>
  );
}

export function RailLayer() {
  const sim = useSim(), [, bump] = useState(0);
  useEffect(() => sim.on((e) => { if (e.type === 'structure') bump((n) => n + 1); }), [sim]);
  return <><Trains />{sim.railway!.cars.map((c) => <WorkCar key={c.id} c={c} />)}<Gates />{sim.ropeway && <Ropeway />}</>;
}

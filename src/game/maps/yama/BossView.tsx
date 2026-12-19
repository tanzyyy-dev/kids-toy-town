import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clamp01, damp, lerp, smooth } from '../../../utils/math';
import { groundY } from '../../config/layout';
import { blobMaterial, bossPlastic, plastic } from '../../models/materials';
import { ROAD_Y } from '../../models/scenery';
import { useSim } from '../../world/context';
import { reactBoss } from '../../world/battleMood';
import { gorillaModel, kidModel } from './boss';

type V3 = [number, number, number];
const B = { material: bossPlastic, castShadow: true } as const, P = { material: plastic, castShadow: true } as const, S = Math.sin;

/** ヤマゴロン。ゆっさゆっさ歩いて、胸をぽこぽこたたく */
export function BossView() {
  const sim = useSim(), m = gorillaModel(), r = useRef<Record<string, THREE.Object3D | null>>({}), blob = useRef<THREE.Mesh>(null);
  const set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; };
  const memo = useRef<{ weak?: number }>({});
  const st = useRef({ walk: 0, roar: 0, laugh: 0, bow: 0, flag: 0, dizzy: 0, stomp: 0, pitch: 0 });
  const blobGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  useFrame((_, raw) => {
    const b = sim.encounter?.boss, o = r.current, root = o.root;
    if (!root || !blob.current) return;
    root.visible = blob.current.visible = !!b;
    if (!b) return;
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), t = sim.time, s = st.current;
    const to = (k: keyof typeof s, on: boolean, rate = 8) => { s[k] = damp(s[k], on ? 1 : 0, rate, dt); };
    s.walk = damp(s.walk, clamp01(b.speed / 3), 8, dt);
    to('roar', b.act === 'roar'); to('laugh', b.act === 'laugh' || b.tickle > 0.5); to('bow', b.act === 'bow', 6); to('dizzy', b.act === 'dizzy'); to('stomp', b.act === 'stomp');
    to('flag', b.act === 'surrender' || b.act === 'bow' || (!!sim.encounter?.surrendered && b.act === 'walk'), 5);
    // 山を登るときは、ぐっと前かがみになる
    const f = [Math.sin(b.heading) * 1.4, Math.cos(b.heading) * 1.4] as const, rise = groundY(b.x + f[0], b.z + f[1]) - groundY(b.x - f[0], b.z - f[1]);
    s.pitch = damp(s.pitch, Math.max(-0.3, Math.min(0.42, rise * 0.14)) * s.walk, 4, dt);
    const g = b.gait, beat = b.t * 2.2 * Math.PI, hop = s.stomp * Math.abs(S(beat)) * 0.7 + s.laugh * Math.abs(S(t * 11)) * 0.16 + s.walk * Math.abs(S(g)) * 0.22;
    root.position.set(b.x, b.y + ROAD_Y + hop, b.z); root.rotation.y = b.heading;
    const oops = reactBoss(sim, root, memo.current, dt);
    const body = o.body!, breath = S(t * 2.2) * 0.012, squash = s.stomp * Math.max(0, -S(beat * 2)) * 0.05;
    // 歩くときは、大きな腕を地面につくように前かがみ。胸をたたくときは、ぐっとそる
    body.scale.set(1 + squash - breath, 1 - squash + breath, 1 + squash - breath);
    body.rotation.set(s.walk * 0.2 + s.pitch - s.roar * 0.16 + s.bow * 0.42, S(g) * 0.12 * s.walk, S(g) * 0.1 * s.walk + S(t * 11) * 0.035 * s.laugh + S(t * 3.2) * 0.13 * s.dizzy);
    o.head!.rotation.set(-s.walk * 0.14 - s.roar * 0.24 + s.bow * 0.3 + S(g * 2) * 0.03 * s.walk, S(t * 0.9) * 0.14 * (1 - s.roar), S(t * 3.2 + 0.6) * 0.2 * s.dizzy - S(g) * 0.05 * s.walk + S(t * 9) * 0.05 * s.laugh);
    const mouth = oops || s.roar > 0.35 || s.laugh > 0.4, happy = !oops && (s.laugh > 0.4 || s.bow > 0.5), dizzy = s.dizzy > 0.5, blink = S(t * 1.3) > 0.992;
    o.open!.visible = mouth; o.smile!.visible = !mouth;
    o.dizzy!.visible = dizzy; o.happy!.visible = !dizzy && (happy || blink); o.eyes!.visible = !dizzy && !o.happy!.visible;
    const swing = S(g) * 0.55 * s.walk;
    for (const [n, d] of [['armL', 1], ['armR', -1]] as const) {
      const up = d > 0 ? s.flag : 0, hit = Math.max(0, S(b.t * 13 + (d > 0 ? 0 : Math.PI)));
      // こぶしが、胸のまえに届く角度
      const x = lerp(-0.4 - d * swing - s.laugh * 0.5 - s.stomp * 0.9, -1.25 - hit * 0.36, s.roar), z = lerp(0.3 + s.stomp * 0.3, -0.64 + hit * 0.5, s.roar);
      o[n]!.rotation.set(x - up * (1.95 + S(t * 6) * 0.1), 0, d * z + up * S(t * 6) * 0.32);
    }
    o.legL!.rotation.x = -S(g) * 0.6 * s.walk - s.stomp * Math.max(0, S(beat)) * 0.5; o.legR!.rotation.x = S(g) * 0.6 * s.walk - s.stomp * Math.max(0, -S(beat)) * 0.5;
    o.flag!.visible = s.flag > 0.1; o.flag!.scale.setScalar(Math.max(0.01, s.flag));
    const k = 1 - hop * 0.2; blob.current.visible = b.y < 1.6; blob.current.position.set(b.x, b.y + ROAD_Y + 0.016, b.z); blob.current.scale.set(7.8 * k, 1, 7.2 * k);
  });
  return (
    <>
      <group ref={set('root')} visible={false}>
        <group ref={set('body')} position={m.pos.body as V3}>
          <mesh geometry={m.body} {...B} receiveShadow />
          <group ref={set('head')} position={m.pos.head as V3}>
            <mesh geometry={m.head} {...B} /><mesh ref={set('eyes')} geometry={m.eyes} material={plastic} /><mesh ref={set('happy')} geometry={m.happy} material={plastic} visible={false} /><mesh ref={set('dizzy')} geometry={m.dizzy} material={plastic} visible={false} />
            <mesh ref={set('smile')} geometry={m.smile} material={plastic} /><mesh ref={set('open')} geometry={m.open} material={plastic} visible={false} />
          </group>
          <group ref={set('armL')} position={m.pos.armL as V3}><mesh geometry={m.arm} {...B} /><mesh ref={set('flag')} geometry={m.flag} material={plastic} position={[0, -2.1, 0.1]} rotation={[Math.PI, 0, 0]} /></group>
          <mesh ref={set('armR')} geometry={m.arm} position={m.pos.armR as V3} {...B} />
          <mesh ref={set('legL')} geometry={m.leg} position={m.pos.legL as V3} {...B} /><mesh ref={set('legR')} geometry={m.leg} position={m.pos.legR as V3} {...B} />
        </group>
      </group>
      <mesh ref={blob} geometry={blobGeo} material={blobMaterial()} renderOrder={1} visible={false} />
    </>
  );
}

/** いたずら子ゴリラ。ぴょーんと跳んできて、ぽこんとたたいて、笑って跳んで帰る */
export function SquirtView() {
  const sim = useSim(), m = kidModel(), r = useRef<Record<string, THREE.Object3D | null>>({}), set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; };
  useFrame(() => {
    const q = sim.squirt, o = r.current, g = o.root;
    if (!g) return;
    g.visible = !!q && q.up > 0.02;
    if (!q) return;
    const t = sim.time, laugh = q.stage === 'laugh', far = 1 - smooth(q.up), d = Math.max(0, Math.hypot(q.target.x - q.at.x, q.target.z - q.at.z) - 1.2), reach = smooth(q.reach), go = d * reach * 0.8 - far * 5, x = q.at.x + S(q.heading) * go, z = q.at.z + Math.cos(q.heading) * go;
    g.position.set(x, 0.1 + groundY(x, z) + S(far * Math.PI) * 2.6 + S(Math.min(1, q.hop) * Math.PI) * 0.6 + S(reach * Math.PI) * 0.5 + (laugh ? Math.abs(S(t * 11)) * 0.24 : 0), z);
    g.rotation.set(reach * 0.3, q.heading + (q.stage === 'dive' ? Math.PI : 0) + (q.stage === 'look' ? S(t * 5) * 0.4 : 0), q.stage === 'look' ? S(t * 4) * 0.16 : 0, 'YXZ'); g.scale.setScalar(1.5 * (1 - far * 0.4));
    o.happy!.visible = laugh; o.eyes!.visible = !laugh;
    const drum = laugh || q.stage === 'look' ? 1 : 0;
    for (const [n, s] of [['l', 1], ['r', -1]] as const) { const hit = Math.max(0, S(t * 15 + (s > 0 ? 0 : Math.PI))); o[n]!.rotation.set(lerp(-0.3 - reach * 2.2 - far * 1.4, -1.2 - hit * 0.4, drum), 0, s * lerp(0.4, -0.6 + hit * 0.5, drum)); }
  });
  return (
    <group ref={set('root')} visible={false}>
      <mesh geometry={m.body} {...P} /><mesh ref={set('eyes')} geometry={m.eyes} material={plastic} /><mesh ref={set('happy')} geometry={m.happy} material={plastic} visible={false} /><mesh geometry={m.dizzy} material={plastic} visible={false} />
      <mesh ref={set('l')} geometry={m.arm} position={[0.42, 0.7, 0.06]} {...P} /><mesh ref={set('r')} geometry={m.arm} position={[-0.42, 0.7, 0.06]} {...P} />
    </group>
  );
}

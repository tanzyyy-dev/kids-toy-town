import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { bossModel } from './boss';
import { blobMaterial, bossPlastic, plastic } from '../../models/materials';
import { ROAD_Y } from '../../models/scenery';
import { clamp01, damp } from '../../../utils/math';
import { useSim } from '../../world/context';
import { reactBoss } from '../../world/battleMood';

type V3 = [number, number, number];
const B = { material: bossPlastic, castShadow: true } as const;

/** 怪獣のモコドン。大きな体をゆさゆささせて、どこか楽しそうに動く */
export function BossView() {
  const sim = useSim(), m = bossModel();
  const r = useRef<Record<string, THREE.Object3D | null>>({});
  const set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; };
  const tail = useRef<(THREE.Group | null)[]>([]), blob = useRef<THREE.Mesh>(null);
  const memo = useRef<{ weak?: number }>({});
  const st = useRef({ walk: 0, roar: 0, laugh: 0, bow: 0, flag: 0, dizzy: 0, stomp: 0 });
  const blobGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);

  useFrame((_, raw) => {
    const b = sim.encounter?.boss, o = r.current, root = o.root;
    if (!root || !blob.current) return;
    root.visible = blob.current.visible = !!b;
    if (!b) return;
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), t = sim.time, s = st.current, S = Math.sin;
    const to = (k: keyof typeof s, on: boolean, rate = 8) => { s[k] = damp(s[k], on ? 1 : 0, rate, dt); };
    s.walk = damp(s.walk, clamp01(b.speed / 3), 8, dt);
    to('roar', b.act === 'roar'); to('laugh', b.act === 'laugh' || b.tickle > 0.5); to('bow', b.act === 'bow', 6); to('dizzy', b.act === 'dizzy'); to('stomp', b.act === 'stomp');
    to('flag', b.act === 'surrender' || b.act === 'bow' || (!!sim.encounter?.surrendered && b.act === 'walk'), 5);
    const g = b.gait, beat = b.t * 2.2 * Math.PI, hop = s.stomp * Math.abs(S(beat)) * 0.7 + s.laugh * Math.abs(S(t * 11)) * 0.16 + s.walk * Math.abs(S(g)) * 0.22;
    root.position.set(b.x, b.y + ROAD_Y + hop, b.z);
    root.rotation.y = b.heading;
    const oops = reactBoss(sim, root, memo.current, dt);
    const body = o.body!, breath = S(t * 2.2) * 0.012, squash = s.stomp * Math.max(0, -S(beat * 2)) * 0.05;
    body.scale.set(1 + squash - breath, 1 - squash + breath, 1 + squash - breath);
    body.rotation.set(-s.roar * 0.14 + s.bow * 0.42, 0, S(g) * 0.1 * s.walk + S(t * 11) * 0.035 * s.laugh + S(t * 3.2) * 0.13 * s.dizzy);
    o.head!.rotation.set(-s.roar * 0.22 + s.bow * 0.3 + S(g * 2) * 0.03 * s.walk, S(t * 0.9) * 0.14 * (1 - s.roar), S(t * 3.2 + 0.6) * 0.2 * s.dizzy - S(g) * 0.05 * s.walk + S(t * 9) * 0.05 * s.laugh);
    o.leaf!.rotation.set(S(t * 2.6) * 0.14 - hop * 0.4, 0, S(t * 3.1) * 0.12 + S(g) * 0.3 * s.walk);
    const mouth = oops || s.roar > 0.35 || s.laugh > 0.4, happy = !oops && (s.laugh > 0.4 || s.bow > 0.5), dizzy = s.dizzy > 0.5, blink = S(t * 1.3) > 0.992;
    o.open!.visible = mouth; o.smile!.visible = !mouth;
    o.open!.scale.setScalar(1 + s.roar * 0.16 * S(t * 26) * 0.4);
    o.dizzy!.visible = dizzy; o.happy!.visible = !dizzy && (happy || blink); o.eyes!.visible = !dizzy && !o.happy!.visible;
    const swing = S(g) * 0.6 * s.walk, up = s.roar * 2.1 + s.laugh * 0.5;
    o.armL!.rotation.set(-0.5 - swing - up - s.flag * (1.75 + S(t * 6) * 0.1), 0, 0.5 - s.laugh * 0.3 + s.flag * S(t * 6) * 0.32);
    o.armR!.rotation.set(-0.5 + swing - up * 1, 0, -0.5 + s.laugh * 0.3 - s.bow * 0.2);
    o.legL!.rotation.x = -S(g) * 0.6 * s.walk - s.stomp * Math.max(0, S(beat)) * 0.5; o.legR!.rotation.x = S(g) * 0.6 * s.walk - s.stomp * Math.max(0, -S(beat)) * 0.5;
    tail.current.forEach((q, i) => { if (q) q.rotation.set(i ? 0.14 : 0.28, S(t * (2.4 + s.laugh * 5) - i * 0.7) * (0.2 + s.walk * 0.1), 0); });
    o.flag!.visible = s.flag > 0.1; o.flag!.scale.setScalar(Math.max(0.01, s.flag));
    const k = 1 - hop * 0.2;
    blob.current.position.set(b.x, b.y + ROAD_Y + 0.016, b.z); blob.current.scale.set(7.4 * k, 1, 7.4 * k);
  });
  const seg = (i: number): React.ReactNode => i >= m.tail.length ? null : (
    <group ref={(q) => { tail.current[i] = q; }} position={i === 0 ? m.pos.tail as V3 : [0, 0, -m.pos.steps[i]!]}><mesh geometry={m.tail[i]} {...B} />{seg(i + 1)}</group>
  );
  return (
    <>
      <group ref={set('root')} visible={false}>
        <group ref={set('body')} position={m.pos.body as V3}>
          <mesh geometry={m.body} {...B} receiveShadow />
          <group ref={set('head')} position={m.pos.head as V3}>
            <mesh geometry={m.head} {...B} />
            <mesh ref={set('leaf')} geometry={m.leaf} position={[0, 1.3, 0]} {...B} />
            <mesh ref={set('eyes')} geometry={m.eyes} material={plastic} /><mesh ref={set('happy')} geometry={m.happy} material={plastic} visible={false} /><mesh ref={set('dizzy')} geometry={m.dizzy} material={plastic} visible={false} />
            <mesh ref={set('smile')} geometry={m.smile} material={plastic} /><mesh ref={set('open')} geometry={m.open} material={plastic} visible={false} />
          </group>
          <group ref={set('armL')} position={m.pos.armL as V3}><mesh geometry={m.arm} {...B} /><mesh ref={set('flag')} geometry={m.flag} material={plastic} position={[0, -1.1, 0.1]} rotation={[Math.PI, 0, 0]} /></group>
          <mesh ref={set('armR')} geometry={m.arm} position={m.pos.armR as V3} {...B} />
          <mesh ref={set('legL')} geometry={m.leg} position={m.pos.legL as V3} {...B} /><mesh ref={set('legR')} geometry={m.leg} position={m.pos.legR as V3} {...B} />
          {seg(0)}
        </group>
      </group>
      <mesh ref={blob} geometry={blobGeo} material={blobMaterial()} renderOrder={1} visible={false} />
    </>
  );
}

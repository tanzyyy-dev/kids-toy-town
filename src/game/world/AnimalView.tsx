import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { groundY } from '../config/layout';
import { animalModel, nosePos, toyModel } from '../models/animals';
import { blobMaterial, plastic } from '../models/materials';
import { ROAD_Y } from '../models/scenery';
import type { AnimalKind } from '../systems/events/animal';
import { clamp01, damp } from '../../utils/math';
import { useSim } from './context';

/** 頭・耳・目・足・尻尾が別々に動く、巨大な動物 */
function Rig({ kind }: { kind: AnimalKind }) {
  const sim = useSim();
  const m = animalModel(kind);
  const root = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null);
  const earL = useRef<THREE.Mesh>(null), earR = useRef<THREE.Mesh>(null), open = useRef<THREE.Mesh>(null), happy = useRef<THREE.Mesh>(null);
  const legs = useRef<(THREE.Mesh | null)[]>([]), tail = useRef<(THREE.Group | null)[]>([]);
  const blob = useRef<THREE.Mesh>(null);
  const st = useRef({ love: 0, swipe: 0, walk: 0 });
  const blobGeo = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);

  useFrame((_, raw) => {
    const a = sim.animal;
    if (root.current) root.current.visible = blob.current!.visible = a?.kind === kind;
    if (!a || a.kind !== kind || !root.current || !body.current || !head.current) return;
    const dt = Math.min(raw, 0.1), t = sim.time, s = st.current, cat = kind === 'cat';
    s.love = damp(s.love, a.act === 'love' ? 1 : 0, 8, dt);
    s.walk = damp(s.walk, clamp01(a.speed / 1.2), 8, dt);
    const play = a.phase === 'play' ? 1 : 0;
    s.swipe = a.act === 'swipe' ? Math.sin(clamp01((a.actT - 0.45) / 1) * Math.PI) : damp(s.swipe, 0, 10, dt);

    const bounce = s.love * Math.abs(Math.sin(t * 9)) * 0.55 + play * Math.abs(Math.sin(t * 6)) * 0.3;
    const g = a.gait * 1.5;
    const step = Math.abs(Math.sin(g)) * 0.12 * s.walk * (cat ? 1 : 1.9);
    root.current.position.set(a.x, a.y + groundY(a.x, a.z) + ROAD_Y + bounce + step, a.z);
    root.current.rotation.y = a.heading + (cat ? 0 : s.love * Math.sin(t * 9) * 0.25);
    // ごろんと横になる
    const lie = a.lie;
    body.current.position.set(lie * 0.3, m.pos.body[1] - lie * 0.82 + Math.sin(t * 2) * 0.025, 0);
    body.current.rotation.set(0, Math.sin(g) * 0.04 * s.walk, lie * 1.12 + Math.sin(g) * 0.035 * s.walk);
    body.current.scale.set(1, 1 + Math.sin(t * (lie > 0.5 ? 1.8 : 3)) * 0.015, 1);

    head.current.position.set(m.pos.head[0], m.pos.head[1] - lie * 0.45, m.pos.head[2]);
    // 寝ているときは、頭だけ起こして顔をこちらに向ける
    head.current.rotation.set(
      Math.sin(g * 2) * 0.05 * s.walk + play * Math.sin(t * 6) * 0.18 - s.love * 0.15,
      Math.sin(t * 0.8) * 0.16 * (1 - lie) + lie * 1.15,
      s.love * Math.sin(t * 7) * 0.22 - lie * 0.8 + Math.sin(t * 1.3) * 0.04,
      'ZYX',
    );
    const twitch = Math.max(0, Math.sin(t * 2.3) - 0.94) * 5;
    if (cat) {
      earL.current!.rotation.set(0, 0.3, -0.32 - twitch); earR.current!.rotation.set(0, -0.3, 0.32 + twitch * 0.6);
    } else {
      const flap = Math.abs(Math.sin(g)) * 0.4 * s.walk + s.love * Math.abs(Math.sin(t * 9)) * 0.8;
      earL.current!.rotation.set(0, 0, 0.16 + flap); earR.current!.rotation.set(0, 0, -0.16 - flap);
    }
    // ときどきまばたき。なでると、にっこり
    const smile = s.love > 0.4 || lie > 0.6 || play > 0;
    const blink = Math.sin(t * 1.1) > 0.993;
    happy.current!.visible = smile || blink;
    open.current!.visible = !happy.current!.visible;

    legs.current.forEach((l, i) => {
      if (!l) return;
      // 対角の足がそろって出る
      const phase = i === 0 || i === 3 ? 0 : Math.PI;
      const fold = lie * (i < 2 ? -0.75 : 0.75);
      l.rotation.x = Math.sin(g + phase) * (cat ? 0.5 : 0.72) * s.walk + fold - (i === 0 ? s.swipe * 1.75 : 0);
      l.rotation.z = i === 0 ? -s.swipe * 0.35 : 0;
    });
    const wag = cat ? 0.16 + s.love * 0.2 : 0.42 + s.love * 0.5 + play * 0.4;
    const rate = cat ? 2.2 + s.love * 5 : 13;
    tail.current.forEach((seg, i) => {
      if (!seg) return;
      seg.rotation.y = Math.sin(t * rate - i * 0.6) * wag;
      seg.rotation.x = i === 0 ? (cat ? 0.75 - lie * 0.6 : 0.9) : cat ? 0.12 + Math.sin(t * 1.6 - i * 0.7) * 0.14 : 0.42;
    });
    const k = 1 - Math.min(0.4, bounce * 0.4);
    blob.current!.position.set(a.x, a.y + groundY(a.x, a.z) + ROAD_Y + 0.016, a.z);
    blob.current!.rotation.y = a.heading;
    blob.current!.scale.set((4 + lie * 1.2) * k, 1, 6.2 * k);
  });

  const P = { material: plastic, castShadow: true } as const;
  const seg = (i: number): React.ReactNode => i >= m.tail.length ? null : (
    <group ref={(r) => { tail.current[i] = r; }} position={i === 0 ? m.pos.tail as [number, number, number] : [0, 0, -m.pos.tailStep]}>
      <mesh geometry={m.tail[i]} {...P} />
      {seg(i + 1)}
    </group>
  );
  return (
    <>
      <group ref={root} visible={false}>
        <group ref={body}>
          <mesh geometry={m.body} {...P} receiveShadow />
          <group ref={head}>
            <mesh geometry={m.head} {...P} />
            <mesh ref={earL} geometry={m.earL} position={m.pos.earL as [number, number, number]} {...P} />
            <mesh ref={earR} geometry={m.earR} position={m.pos.earR as [number, number, number]} {...P} />
            <mesh ref={open} geometry={m.eyesOpen} material={plastic} />
            <mesh ref={happy} geometry={m.eyesHappy} material={plastic} visible={false} />
            <mesh geometry={m.nose} material={plastic} position={nosePos(kind) as [number, number, number]} />
            <mesh geometry={m.mouth} material={plastic} />
          </group>
          {m.pos.legs.map((p, i) => <mesh key={i} ref={(r) => { legs.current[i] = r; }} geometry={m.leg} position={p as [number, number, number]} {...P} />)}
          {seg(0)}
        </group>
      </group>
      <mesh ref={blob} geometry={blobGeo} material={blobMaterial()} renderOrder={1} visible={false} />
    </>
  );
}

function Toy() {
  const sim = useSim();
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = ref.current, t = sim.toy;
    if (!m) return;
    m.visible = t.visible;
    if (!t.visible) return;
    m.geometry = toyModel(t.kind);
    m.position.set(t.x, t.y + groundY(t.x, t.z) + ROAD_Y, t.z);
    m.rotation.set(t.t * 3, sim.time, t.t * 2);
  });
  return <mesh ref={ref} visible={false} material={plastic} geometry={toyModel('cat')} castShadow />;
}
export const AnimalView = () => <><Rig kind="cat" /><Rig kind="dog" /><Toy /></>;

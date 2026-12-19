import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { bossPlastic, plastic } from '../../models/materials';
import { clamp, clamp01, damp, smooth } from '../../../utils/math';
import { useSim } from '../../world/context';
import { reactBoss } from '../../world/battleMood';
import { SEA_Y, TRAY } from './layout';
import { containerModel } from './models';
import { Arm, octopusModel, squirtModel } from './octopus';
import { rings } from './rings';

const B = { material: bossPlastic, castShadow: true } as const, P = { material: plastic, castShadow: true } as const;
const RIM = { x: TRAY.halfX - 0.9, z: TRAY.halfZ - 0.9 };
const ARMS = 8, S = Math.sin;

/** 大ダコのタコポン。8本の腕を、波・いたずら・ばんざい・白旗に合わせて動かす */
export function BossView() {
  const sim = useSim(), m = octopusModel(), r = useRef<Record<string, THREE.Object3D | null>>({});
  const set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; };
  const arms = useMemo(() => Array.from({ length: ARMS }, (_, i) => new Arm(i % 2 ? 0.56 : 0.62, 0.17)), []);
  useEffect(() => () => arms.forEach((a) => a.geo.dispose()), [arms]);
  const memo = useRef<{ weak?: number }>({});
  const st = useRef({ walk: 0, roar: 0, laugh: 0, bow: 0, flag: 0, dizzy: 0, stomp: 0, ring: 0 });

  useFrame((_, raw) => {
    const e = sim.encounter, b = e?.boss, o = r.current, root = o.root;
    if (!root) return;
    root.visible = !!b;
    if (!b || !e) return;
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), t = sim.time, s = st.current;
    const to = (k: keyof typeof s, on: boolean, rate = 7) => { s[k] = damp(s[k], on ? 1 : 0, rate, dt); };
    s.walk = damp(s.walk, clamp01(b.speed / 2), 6, dt);
    to('roar', b.act === 'roar'); to('laugh', b.act === 'laugh' || b.tickle > 0.5); to('bow', b.act === 'bow', 5); to('dizzy', b.act === 'dizzy'); to('stomp', b.act === 'stomp');
    to('flag', b.act === 'surrender' || b.act === 'bow' || (e.surrendered && b.act === 'walk'), 5);
    const beat = b.t * 2.2 * Math.PI, bob = S(t * 1.6) * 0.14 + s.laugh * Math.abs(S(t * 10)) * 0.2 + s.stomp * Math.abs(S(beat)) * 0.3 + s.roar * 0.35;
    root.position.set(b.x, SEA_Y + b.y + bob, b.z); root.rotation.set(0, b.heading, 0);
    const oops = reactBoss(sim, root, memo.current, dt);
    const head = o.head!, breath = S(t * 2.2) * 0.02, sq = s.stomp * S(beat * 2) * 0.05 + s.roar * 0.07;
    head.scale.set(1 - sq * 0.6 + breath, 1 + sq - breath, 1 - sq * 0.6 + breath);
    head.rotation.set(-s.roar * 0.16 + s.bow * 0.5 + s.walk * 0.08, S(t * 0.8) * 0.12 * (1 - s.roar), S(t * 1.7) * 0.05 + S(t * 3.2) * 0.16 * s.dizzy + S(t * 11) * 0.04 * s.laugh);
    o.hat!.rotation.set(-0.16 - s.roar * 0.2, 0, 0.2 + S(t * 2.1) * 0.05 + S(t * 11) * 0.08 * s.laugh); o.hat!.position.y = 4.98 + s.roar * 0.5 + s.stomp * Math.abs(S(beat)) * 0.25;
    const mouth = oops || s.roar > 0.35 || s.laugh > 0.4, happy = !oops && (s.laugh > 0.4 || s.bow > 0.5), dizzy = s.dizzy > 0.5, blink = S(t * 1.3) > 0.992;
    o.open!.visible = mouth; o.smile!.visible = !mouth; o.dizzy!.visible = dizzy; o.happy!.visible = !dizzy && (happy || blink); o.eyes!.visible = !dizzy && !o.happy!.visible;

    // いたずらに使う腕：狙った場所へ、いちばん近い腕がのびる
    const used = new Map<number, { x: number; z: number; k: number }>(), ch = Math.cos(b.heading), sh = S(b.heading);
    for (let h = e.hits.length - 1; h >= 0; h--) {
      const hit = e.hits[h]!, age = e.t - hit.t;
      if (age > 1.5) break;
      const dx = hit.x - b.x, dz = hit.z - b.z, d = Math.hypot(dx, dz), far = Math.min(1, 11 / d), lx = (dx * ch - dz * sh) * far, lz = (dx * sh + dz * ch) * far, want = Math.atan2(lx, lz);
      let best = -1, bd = Infinity;
      for (let i = 0; i < ARMS; i++) { if (used.has(i)) continue; const q = Math.abs(S((want - ((i + 0.5) / ARMS) * Math.PI * 2) / 2)); if (q < bd) { bd = q; best = i; } }
      if (best >= 0 && bd < 0.75) used.set(best, { x: lx, z: lz, k: smooth(age / 0.3) * (1 - smooth((age - 0.8) / 0.7)) });
    }
    arms.forEach((arm, i) => {
      const yaw = ((i + 0.5) / ARMS) * Math.PI * 2, w = t * 1.5 + i * 1.9, front = i === 0 || i === ARMS - 1;
      const slap = s.stomp * Math.max(0, S(beat + i * 2.3)), joy = s.laugh * 0.6 + s.roar, flag = i === 0 ? s.flag : 0, lift = clamp01(slap * 0.9 + joy * (i % 2 ? 1 : 0.75) + flag), tuck = s.bow * (front ? 0.4 : 0);
      arm.bend(S(yaw) * 1.35, 0.3, Math.cos(yaw) * 1.35, yaw, front ? 5 : 5.6,
        (u) => S(w * 0.7 + u * 2.4) * 0.42 * u + s.walk * S(b.gait * 1.4 + i) * 0.3 * u,
        (u) => {
          // ふだん：水面を出入りして、先だけくるん。上げたとき：ばんざいして、先がゆれる
          const rest = 0.62 - u * 2.3 + (u > 0.62 ? (u - 0.62) * 9.4 : 0) + S(w + u * 3) * 0.2, high = 1.05 + S(w * 1.7 + u * 4) * 0.28 + u * 0.5 - (u > 0.75 ? (u - 0.75) * 5 : 0);
          return rest * (1 - lift) + (flag > 0.1 ? 1.25 + S(t * 4) * 0.12 : high) * lift - tuck;
        });
      // 海のふちで腕がつかえる。枠を突きぬけない
      for (const p of arm.pts) {
        const x = clamp(b.x + p.x * ch + p.z * sh, -RIM.x, RIM.x), z = Math.min(RIM.z, b.z - p.x * sh + p.z * ch);
        p.x = (x - b.x) * ch - (z - b.z) * sh; p.z = (x - b.x) * sh + (z - b.z) * ch;
      }
      const hit = used.get(i);
      if (hit && b.y > -3) arm.reach(hit.x, 0.9, hit.z, hit.k);
      arm.skin();
    });
    const tip = arms[0]!.tip; o.flag!.visible = s.flag > 0.1; o.flag!.position.copy(tip); o.flag!.scale.setScalar(Math.max(0.01, s.flag)); o.flag!.rotation.set(0, 0.3, S(t * 5) * 0.25);
    // いたずらの戦利品。コンテナを1つ、得意げに持ち上げている
    const loot = arms[3]!.tip, hold = e.kind === 'invasion' && !used.has(3); o.loot!.visible = hold && loot.y > -0.2; o.loot!.position.set(loot.x, loot.y + 0.45, loot.z); o.loot!.rotation.set(S(t * 2) * 0.2, yawOf(t), S(t * 1.7) * 0.2);
    s.ring -= dt;
    if (s.ring < 0 && b.onTray) { s.ring = 0.5; rings.add(b.x, b.z, 2, 4.6, 2.2, 0.55); }
  });
  return (
    <group ref={set('root')} visible={false}>
      <group ref={set('head')}>
        <mesh geometry={m.head} {...B} receiveShadow />
        <mesh ref={set('hat')} geometry={m.hat} position={[0.25, 4.98, 0.15]} {...B} />
        <mesh ref={set('eyes')} geometry={m.eyes} material={plastic} /><mesh ref={set('happy')} geometry={m.happy} material={plastic} visible={false} /><mesh ref={set('dizzy')} geometry={m.dizzy} material={plastic} visible={false} />
        <mesh ref={set('smile')} geometry={m.smile} material={plastic} /><mesh ref={set('open')} geometry={m.open} material={plastic} visible={false} />
      </group>
      {arms.map((a, i) => <mesh key={i} geometry={a.geo} {...B} frustumCulled={false} />)}
      <mesh ref={set('flag')} geometry={m.flag} {...B} visible={false} /><mesh ref={set('loot')} geometry={containerModel(2)} {...B} visible={false} />
    </group>
  );
}
const yawOf = (t: number) => S(t * 0.9) * 0.5;

/** いたずらこだこ。水から顔を出し、腕を1本のばして、ちょん */
export function SquirtView() {
  const sim = useSim(), m = squirtModel(), root = useRef<THREE.Group>(null), eyes = useRef<THREE.Mesh>(null), happy = useRef<THREE.Mesh>(null), ring = useRef(0);
  const arm = useMemo(() => new Arm(0.2, 0.09, '#ff9f5a', '#ffe0c2'), []);
  useEffect(() => () => arm.geo.dispose(), [arm]);
  useFrame((_, raw) => {
    const q = sim.squirt, g = root.current;
    if (!g) return;
    g.visible = !!q;
    if (!q) return;
    const t = sim.time, laugh = q.stage === 'laugh', hop = S(Math.min(1, q.hop) * Math.PI) * 0.7;
    // 小さな画面でも見つけやすいように、大きめに描く
    g.position.set(q.at.x, SEA_Y - (1 - smooth(q.up)) * 2.6 + S(t * 2.4) * 0.06 + hop + (laugh ? Math.abs(S(t * 11)) * 0.22 : 0), q.at.z);
    g.rotation.set(0, q.heading + (q.stage === 'look' ? S(t * 5) * 0.5 : 0), laugh ? S(t * 11) * 0.12 : 0); g.scale.setScalar(1.45);
    happy.current!.visible = laugh; eyes.current!.visible = !laugh;
    arm.bend(0.4, 0.35, 0.35, 0.5, 1.4, (u) => S(t * 3 + u * 3) * 0.3, (u) => 0.9 + S(t * 3 + u * 2) * 0.3);
    const d = Math.hypot(q.target.x - q.at.x, q.target.z - q.at.z) / 1.45;
    if (q.reach > 0.01) arm.reach(0, 0.7, d, smooth(q.reach * 1.4));
    arm.skin();
    ring.current -= raw; if (ring.current < 0 && q.up > 0.4) { ring.current = 0.7; rings.add(q.at.x, q.at.z, 0.9, 2.1, 1.8, 0.6); }
  });
  return (
    <group ref={root} visible={false}>
      <mesh geometry={m.body} {...P} /><mesh ref={eyes} geometry={m.eyes} material={plastic} /><mesh ref={happy} geometry={m.happy} material={plastic} visible={false} /><mesh geometry={m.mouth} material={plastic} /><mesh geometry={arm.geo} {...P} frustumCulled={false} />
    </group>
  );
}

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import { bossPlastic, plastic } from '../../models/materials';
import { clamp01, damp, dampAngle, smooth, wrapAngle } from '../../../utils/math';
import { useSim } from '../../world/context';
import { reactBoss } from '../../world/battleMood';
import { birdModel, chickModel } from './bird';

const B = { material: bossPlastic, castShadow: true } as const, P = { material: plastic, castShadow: true } as const;
const S = Math.sin, mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** 大きな鳥のソラポッポ。空ではばたき、滑走路におりて、首をかしげる */
export function BossView() {
  const sim = useSim(), m = birdModel(), r = useRef<Record<string, THREE.Object3D | null>>({});
  const set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; };
  const memo = useRef<{ weak?: number }>({});
  const st = useRef({ fly: 1, walk: 0, roar: 0, laugh: 0, bow: 0, flag: 0, dizzy: 0, stomp: 0, idle: 0, flap: 0, bank: 0, last: 0 });
  useFrame((_, raw) => {
    const e = sim.encounter, b = e?.boss, o = r.current, root = o.root;
    if (!root) return;
    root.visible = !!b;
    if (!b || !e) return;
    const dt = Math.min(raw, 0.1) * Math.min(sim.speed, 4), t = sim.time, s = st.current;
    const to = (k: 'roar' | 'laugh' | 'bow' | 'dizzy' | 'stomp' | 'flag' | 'idle', on: boolean, rate = 7) => { s[k] = damp(s[k], on ? 1 : 0, rate, dt); };
    s.fly = damp(s.fly, smooth(b.y / 1.6), 8, dt); s.walk = damp(s.walk, clamp01(b.speed / 2) * (1 - s.fly), 6, dt);
    to('roar', b.act === 'roar'); to('laugh', b.act === 'laugh' || b.tickle > 0.5); to('bow', b.act === 'bow', 5); to('dizzy', b.act === 'dizzy'); to('stomp', b.act === 'stomp'); to('idle', b.act === 'idle', 3);
    to('flag', b.act === 'surrender' || b.act === 'bow', 5);
    s.bank = damp(s.bank, Math.max(-0.5, Math.min(0.5, -wrapAngle(b.heading - s.last) / Math.max(dt, 1e-3) * 0.32)) * s.fly, 4, dt); s.last = b.heading;
    // 高いところでは、ときどき羽を広げてすうっと滑る
    const glide = s.fly * smooth((S(t * 0.9) - 0.1) / 0.5) * smooth((b.y - 6) / 3); s.flap += dt * mix(mix(7, 2.2, glide), 11, Math.max(s.stomp, s.laugh * 0.6));
    const beat = S(s.flap), quake = Math.abs(S(b.t * 2.2 * Math.PI)), hop = s.stomp * quake * 0.9 + s.laugh * Math.abs(S(t * 10)) * 0.28 + s.walk * Math.abs(S(b.gait * 1.5)) * 0.2 + s.fly * (-beat * 0.2 * (1 - glide));
    root.position.set(b.x, b.y + 0.1 + hop, b.z); root.rotation.set(0, b.heading, 0);
    const oops = reactBoss(sim, root, memo.current, dt);
    const tip = o.tip!; tip.rotation.set(s.fly * 0.52 + s.bow * 0.44 - s.roar * 0.14, 0, s.bank + s.walk * S(b.gait * 1.5) * 0.1 + S(t * 3) * 0.1 * s.dizzy, 'YXZ');
    const sq = s.stomp * (quake - 0.5) * 0.12 + S(t * 2.1) * 0.014 * (1 - s.fly); o.body!.scale.set(1 - sq * 0.6, 1 + sq, 1 - sq * 0.6);
    // 不思議そうに、首をかしげる
    const curious = s.idle * smooth((S(t * 1.1) + 0.2) / 0.6) * (S(t * 0.55) > 0 ? 1 : -1);
    o.head!.rotation.set(-s.fly * 0.44 - s.roar * 0.3 + s.bow * 0.3, dampAngle(o.head!.rotation.y, S(t * 0.8) * 0.24 * (1 - s.roar) * (1 - s.fly), 6, dt), curious * 0.36 + S(t * 3.2) * 0.2 * s.dizzy + S(t * 11) * 0.06 * s.laugh); o.head!.position.y = 3.5 + s.roar * 0.16;
    const open = clamp01((oops ? 0.9 : 0) + s.roar + s.laugh * (0.5 + 0.5 * Math.abs(S(t * 10))) + s.stomp * 0.4); o.up!.rotation.x = -open * 0.34; o.low!.rotation.x = open * 0.6; o.tongue!.visible = open > 0.2;
    const cheer = !oops && (s.laugh > 0.4 || s.bow > 0.5), dizzy = s.dizzy > 0.5, blink = S(t * 1.3) > 0.992; o.dizzy!.visible = dizzy; o.happy!.visible = !dizzy && (cheer || blink); o.eyes!.visible = !dizzy && !o.happy!.visible;
    // つばさ。とじる／ばさばさ／広げる／ばんざい
    const up = Math.max(s.roar * 0.9, s.stomp, s.laugh * 0.7, s.flag), wave = (k: number) => S(s.flap + k);
    for (const d of [1, -1]) {
      const fly = wave(0) * mix(0.62, 0.1, glide) + 0.12, ground = mix(-1.2, 0.5 + (s.stomp + s.laugh * 0.6) * wave(0) * 0.6 + s.flag * 0.42, up), a = mix(ground, fly, s.fly);
      const I = o[d > 0 ? 'innerL' : 'innerR']!, O = o[d > 0 ? 'outerL' : 'outerR']!;
      I.rotation.set(0, mix((1 - up) * 0.5, 0, s.fly), a); O.rotation.set(0, (1 - up) * (1 - s.fly) * 0.24, mix(up * 0.2 - (1 - up) * 0.14, wave(-0.9) * mix(0.5, 0.08, glide), s.fly));
    }
    for (const [n, d] of [['legL', 1], ['legR', -1]] as const) { const l = o[n]!; l.rotation.x = s.fly * 1.5 + S(b.gait * 1.5 + (d > 0 ? 0 : Math.PI)) * 0.6 * s.walk; l.position.y = 0.66 + s.fly * 0.2; }
    o.tail!.rotation.set(0.5 - s.fly * 0.5 + S(t * (3 + s.fly * 6)) * 0.14, S(t * (2.4 + s.fly * 4)) * 0.3, 0);
    o.flag!.visible = s.flag > 0.08; o.flag!.scale.setScalar(Math.max(0.01, s.flag)); o.flag!.rotation.z = -0.2 + S(t * 5) * 0.22;
  });
  return (
    <group ref={set('root')} visible={false}>
      <group ref={set('tip')}>
        <mesh ref={set('body')} geometry={m.body} {...B} receiveShadow />
        <group position={[0, 3.3, 0.06]}><mesh geometry={m.scarf} {...B} /><group ref={set('tail')} position={[-0.8, 0, -1]}><mesh geometry={m.tail} {...B} /></group></group>
        <group ref={set('head')} position={[0, 3.5, 0.22]}>
          <mesh geometry={m.head} {...B} receiveShadow /><mesh ref={set('eyes')} geometry={m.eyes} material={plastic} /><mesh ref={set('happy')} geometry={m.happy} material={plastic} visible={false} /><mesh ref={set('dizzy')} geometry={m.dizzy} material={plastic} visible={false} />
          <group position={[0, 0.44, 1.4]}><mesh ref={set('up')} geometry={m.up} {...B} /><mesh ref={set('low')} geometry={m.low} {...B} /><mesh ref={set('tongue')} geometry={m.tongue} material={plastic} visible={false} /></group>
        </group>
        {([1, -1] as const).map((d) => (
          <group key={d} position={[d * 1.72, 2.9, -0.1]} scale={[d, 1, 1]}>
            <group ref={set(d > 0 ? 'innerL' : 'innerR')}><mesh geometry={m.inner} {...B} />
              <group ref={set(d > 0 ? 'outerL' : 'outerR')} position={[1.36, 0, 0]}><mesh geometry={m.outer} {...B} />{d > 0 && <mesh ref={set('flag')} geometry={m.flag} {...B} position={[1.5, 0, 0.3]} visible={false} />}</group>
            </group>
          </group>
        ))}
        {([1, -1] as const).map((d) => <mesh key={d} ref={set(d > 0 ? 'legL' : 'legR')} geometry={m.leg} {...B} position={[d * 0.78, 0.66, 0.1]} />)}
      </group>
    </group>
  );
}

/** いたずら小鳥。空からぱたぱたおりてきて、くちばしで、つん */
export function SquirtView() {
  const sim = useSim(), m = chickModel(), r = useRef<Record<string, THREE.Object3D | null>>({}), set = (n: string) => (o: THREE.Object3D | null) => { r.current[n] = o; };
  useFrame(() => {
    const q = sim.squirt, o = r.current, g = o.root;
    if (!g) return;
    g.visible = !!q;
    if (!q) return;
    const t = sim.time, laugh = q.stage === 'laugh', air = 1 - smooth(q.up), hop = S(Math.min(1, q.hop) * Math.PI) * 0.6, d = Math.max(0, Math.hypot(q.target.x - q.at.x, q.target.z - q.at.z) - 1), reach = smooth(q.reach), leave = q.stage === 'dive' ? 1 : -1;
    g.position.set(q.at.x + S(q.heading) * d * reach * 0.8 + air * 5 * leave, 0.1 + air * 8 + hop + reach * 0.5 + (laugh ? Math.abs(S(t * 11)) * 0.24 : 0), q.at.z + Math.cos(q.heading) * d * reach * 0.8 - air * 4);
    g.rotation.set(reach * 0.7, air > 0.02 ? Math.atan2(leave > 0 ? 5 : -5, -4 * leave) : q.heading + (q.stage === 'look' ? S(t * 5) * 0.4 : 0), q.stage === 'look' ? S(t * 4) * 0.2 : 0, 'YXZ'); g.scale.setScalar(1.5);
    o.happy!.visible = laugh; o.eyes!.visible = !laugh;
    const flap = air > 0.02 || reach > 0.1 || laugh ? S(t * 26) * 0.9 : -1.1; o.wl!.rotation.z = flap; o.wr!.rotation.z = flap;
  });
  return (
    <group ref={set('root')} visible={false}>
      <mesh geometry={m.body} {...P} /><mesh ref={set('eyes')} geometry={m.eyes} material={plastic} /><mesh ref={set('happy')} geometry={m.happy} material={plastic} visible={false} />
      <group position={[0.46, 0.74, 0]}><mesh ref={set('wl')} geometry={m.wing} {...P} /></group><group position={[-0.46, 0.74, 0]} scale={[-1, 1, 1]}><mesh ref={set('wr')} geometry={m.wing} {...P} /></group>
    </group>
  );
}

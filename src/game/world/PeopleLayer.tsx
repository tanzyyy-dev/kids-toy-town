import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { groundY } from '../config/layout';
import { MAP } from '../maps';
import { blobMaterial, plastic } from '../models/materials';
import { peopleParts } from '../models/people';
import type { Person } from '../systems/population/people';
import { clamp01, easeOutBounce, smooth } from '../../utils/math';
import { useSim } from './context';

type Part = keyof ReturnType<typeof peopleParts>;
const COUNT: Record<Part, number> = { torso: 1, head: 1, hair: 1, hat: 1, arm: 2, leg: 2, shoe: 2, hammer: 1, bucket: 1, broom: 1, torch: 1, mask: 1, stripes: 1 };
const PARTS = Object.keys(COUNT) as Part[];

interface Pose { y: number; pitch: number; roll: number; lean: number; head: number; nod: number; armL: number; armR: number; outL: number; outR: number; legL: number; legR: number; crouch: number; tool: Part | null }

/** いまの状態から、手足の角度を決める */
function pose(p: Person, time: number, o: Pose) {
  const s = Math.sin, t = time + p.id * 1.7;
  Object.assign(o, { y: 0, pitch: 0, roll: 0, lean: 0, head: s(t * 0.7) * 0.25, nod: 0, armL: s(t * 1.6) * 0.05, armR: -s(t * 1.6) * 0.05, outL: 0.12, outR: 0.12, legL: 0, legR: 0, crouch: 0, tool: null });
  switch (p.state) {
    case 'walk': {
      if (p.speed < 2 && p.staff === null && p.hat) {
        // ぬき足、さし足
        const c = s(p.gait * 1.5); o.legL = c * 0.9; o.legR = -c * 0.9; o.armL = o.armR = -1.35 + c * 0.15; o.outL = o.outR = -0.1; o.crouch = 0.14; o.lean = 0.38; o.y = Math.abs(c) * 0.16; o.head = s(t * 3) * 0.6;
        break;
      }
      const run = p.speed > 2, a = run ? 1 : 0.62;
      o.legL = s(p.gait) * a; o.legR = -o.legL; o.armL = -o.legL * 0.95; o.armR = -o.legR * 0.95; o.lean = run ? 0.24 : 0.05; o.y = Math.abs(s(p.gait)) * (run ? 0.12 : 0.05); o.head = 0;
      break;
    }
    case 'down': {
      // ぽてっと転んで、足をばたばた。片手をふって助けを呼ぶ
      const f = clamp01(p.t / 0.65);
      o.pitch = -easeOutBounce(f) * 1.45; o.y = s(f * Math.PI) * 0.7 + f * 0.26; o.lean = 0.12; o.head = s(t * 1.5) * 0.35; o.nod = 0.3;
      o.armL = -2.5 + s(t * 5) * 0.4; o.outL = 0.4; o.armR = -0.3; o.outR = 0.9; o.legL = -0.35 + s(t * 4) * 0.3; o.legR = -0.35 - s(t * 4) * 0.3;
      break;
    }
    case 'up': { const f = smooth(p.t / 0.6); o.pitch = -1.45 * (1 - f); o.y = s(f * Math.PI) * 0.55 + (1 - f) * 0.26; o.armL = o.armR = -2.6 * s(f * Math.PI); break; }
    case 'cheer': { const j = Math.abs(s(p.t * 7)); if (p.t < 0) break; o.y = j * 0.34; o.armL = o.armR = -2.75; o.outL = 0.28 + j * 0.3; o.outR = 0.28 + j * 0.3; o.legL = -0.2 * j; o.legR = 0.2 * j; o.nod = -0.15; break; }
    case 'hide': o.crouch = 0.28; o.lean = 0.3; o.nod = 0.35; o.armL = o.armR = -2.55; o.outL = o.outR = -0.25; break;
    case 'work': {
      o.head = 0;
      if (p.act === 'hammer') { const c = s(t * 7.5); o.tool = 'hammer'; o.armR = -1.5 - c * 0.85; o.armL = -0.6; o.lean = 0.12 - c * 0.1; o.crouch = 0.06; }
      else if (p.act === 'bucket') { const c = s(t * 5); o.tool = 'bucket'; o.armR = o.armL = -1.0 - c * 0.75; o.outL = o.outR = -0.12; o.lean = c * 0.22; o.y = Math.max(0, c) * 0.1; }
      else if (p.act === 'sweep') { const c = s(t * 5.5); o.tool = 'broom'; o.armR = -0.75 + c * 0.45; o.armL = -0.75 + c * 0.35; o.outL = -0.2; o.roll = c * 0.1; o.lean = 0.1; }
      else if (p.act === 'torch') { o.tool = 'torch'; o.armR = -1.5 + s(t * 6) * 0.12; o.armL = -0.5; o.lean = 0.2; o.crouch = 0.08; }
      else if (p.act === 'boo') { o.armL = o.armR = -2.5; o.outL = o.outR = 0.5; o.y = Math.abs(s(p.t * 9)) * 0.4; }
      else if (p.act === 'guide') { const c = s(t * 5); o.armR = -2.2; o.outR = 0.4 + c * 0.5; o.armL = -1.2 + c * 0.2; o.y = Math.abs(s(t * 5)) * 0.05; }
      else if (p.act === 'rope') { const c = s(t * 3.4); o.armR = -1.35 + c * 0.35; o.armL = -1.15 - c * 0.35; o.outL = o.outR = -0.2; o.lean = -0.16 + c * 0.1; o.crouch = 0.08; o.legL = 0.3; o.legR = -0.35; }
      else if (p.act === 'float') { o.armL = o.armR = -1.4; o.outL = o.outR = 0.5 + s(t * 2.2) * 0.1; o.legL = s(t * 4) * 0.5; o.legR = -o.legL; if (s(t * 0.8) > 0.2) { o.armR = -2.7; o.outR = 0.3 + s(t * 5) * 0.35; } }
      else { o.crouch = 0.26; o.lean = 0.5; o.armL = o.armR = -1.25 + s(t * 4) * 0.25; o.nod = 0.15; o.legL = 0.4; o.legR = -0.5; }
      break;
    }
    case 'idle': if (p.task) { o.armL = -2.6; o.outL = 0.5 + s(t * 6) * 0.4; } else if (s(t * 0.43) > 0.93) { o.armR = -2.7; o.outR = 0.35 + s(t * 8) * 0.35; } break;
  }
  if (p.hop > 0) o.y += Math.abs(s(p.hop * Math.PI * 2)) * 0.45;
}

const R = new THREE.Matrix4(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), S = new THREE.Vector3(), COLOR = new THREE.Color();

/** 街の人。部品ごとのインスタンスにまとめ、何人いても描画は10回ほどで済ませる。 */
export function PeopleLayer() {
  const sim = useSim();
  const parts = peopleParts(), MAX = useMemo(() => MAP.people.length + MAP.facilities.reduce((a, f) => a + f.staffAt.length, 0) + 1, []);
  const refs = useRef<Partial<Record<Part, THREE.InstancedMesh | null>>>({});
  const blobs = useRef<THREE.InstancedMesh>(null);
  const blobGeo = useMemo(() => new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), []);
  const o = useMemo(() => ({}) as Pose, []);

  useFrame(() => {
    const n = Object.fromEntries(PARTS.map((k) => [k, 0])) as Record<Part, number>;
    const put = (k: Part, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
      const im = refs.current[k];
      if (!im) return;
      M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), ONE).premultiply(R);
      im.setMatrixAt(n[k], M); im.setColorAt(n[k], COLOR.set(color)); n[k]++;
    };
    const all = [...sim.people.list, ...sim.people.guests].slice(0, MAX);
    all.forEach((p, i) => {
      pose(p, sim.time, o);
      // いたずら者は、小さな画面でも見つけやすいように大きくする
      const guest = i >= sim.people.list.length, big = guest ? 1.5 : 1, floor = groundY(p.x, p.z);
      R.compose(P.set(p.x, floor + p.y + 0.1 + (o.y - o.crouch + (p.hop > 0 && guest ? 0.2 : 0)) * big, p.z), Q.setFromEuler(E.set(o.pitch, p.heading, o.roll)), S.set(big, big, big));
      const hip = 0.55, L = o.lean, sx = Math.sin(L), cx = Math.cos(L);
      // 上半身は、腰を軸に前へかたむく
      const up = (y: number, z = 0): [number, number] => [hip + (y - hip) * cx - z * sx, (y - hip) * sx + z * cx];
      const [ty, tz] = up(0), [hy, hz] = up(1.22), [ay, az] = up(1.08);
      put('torso', p.shirt, 0, ty, tz, L);
      put('head', '#ffffff', 0, hy, hz, o.nod + L * 0.4, o.head);
      if (guest) put('mask', '#ffffff', 0, hy, hz, o.nod, o.head); else if (p.hat) put('hat', p.hat, 0, hy, hz, o.nod + L * 0.4, o.head); else put('hair', p.hair, 0, hy, hz, o.nod + L * 0.4, o.head);
      put('arm', '#ffffff', 0.27, ay, az, o.armL, 0, o.outL); put('arm', '#ffffff', -0.27, ay, az, o.armR, 0, -o.outR);
      if (guest) put('stripes', '#ffffff', 0, ty, tz, L);
      for (const [d, a] of [[0.14, o.legL], [-0.14, o.legR]] as const) { const bend = a - o.crouch * 2; put('leg', p.pants, d, hip, 0, bend); put('shoe', '#5a5568', d, hip, 0, bend); }
      if (o.tool) put(o.tool, '#ffffff', o.tool === 'hammer' || o.tool === 'torch' ? -0.27 : 0, ay, az, o.armR, 0, o.tool === 'hammer' || o.tool === 'torch' ? -o.outR : 0);
      const k = guest ? 1.5 : p.state === 'down' ? 1.5 : 1 - Math.min(0.4, o.y * 0.6);
      blobs.current?.setMatrixAt(i, M.compose(P.set(p.x, p.y > 0.5 || p.act === 'float' ? -9 : floor + 0.135 + Math.min(0, p.y), p.z), Q.identity(), S.set(k, 1, k)));
    });
    for (const k of PARTS) { const im = refs.current[k]; if (!im) continue; im.count = n[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    if (blobs.current) { blobs.current.count = all.length; blobs.current.instanceMatrix.needsUpdate = true; }
  });
  return (
    <>
      {PARTS.map((k) => <instancedMesh key={k} ref={(m) => { refs.current[k] = m; if (m && !m.instanceColor) m.setColorAt(0, COLOR.set('#ffffff')); }} args={[parts[k], plastic, MAX * COUNT[k]]} castShadow={k !== 'shoe'} frustumCulled={false} />)}
      <instancedMesh ref={blobs} args={[blobGeo, blobMaterial(), MAX]} frustumCulled={false} renderOrder={1} />
    </>
  );
}

import * as THREE from 'three';
import { C } from '../../config/palette';
import { door, shrub, windowUnit } from '../../models/buildings';
import { apron, type Draw, flag, heart, PAD, trainIcon } from '../../models/facilities';
import { Kit, once, roundRect } from '../../models/kit';
import { ROAD_Y } from '../../models/scenery';
import type { Course } from '../../systems/air/course';
import { yardLines } from '../../systems/rail/railway';
import { loopOf } from '../../systems/rail/track';
import { NODE_TRIM, ROAD_HALF } from '../roads';
import { BAYS, EDGES, ground, hillY, LOTS, MOUNT, mountY, NODES, RAIL_E, RAIL_W, RAILWAY, ROPEWAY, TOP, TRAY, WALKS } from './layout';

/** やまタウンだけで使う模型。山と高台、線路、鉄橋、駅、ロープウェイ、4つの施設 */
const PI = Math.PI, W = C.white, L = 0.06;
const X = TRAY.halfX, Z = TRAY.halfZ, ROCK = '#c7a68b', STONE = '#b9b3c4', STONE_D = '#948da3', LOG = '#c98d5b', LOG_D = '#a86f44', RAIL = '#6b7fa8', TIE = '#b98a5e', BED = '#e0d2b8';
const rect = (x0: number, z0: number, x1: number, z1: number, r = 0.02) => roundRect(x1 - x0, z1 - z0, r, (x0 + x1) / 2, (z0 + z1) / 2);
type P3 = readonly [number, number, number];

/** 三角形の並びから、かくばった面の形を作る */
const faces = (p: readonly number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
const quad = (out: number[], a: P3, b: P3, c: P3, d: P3) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
/** 地面や坂にそう、細長い帯 */
function ribbon(k: Kit, pts: readonly P3[], half: number, color: string, rough = 0.85) {
  const v: number[] = [], side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = ((b[2] - a[2]) / l) * half, nz = (-(b[0] - a[0]) / l) * half; return [[p[0] + nx, p[1], p[2] + nz], [p[0] - nx, p[1], p[2] - nz]] as const; });
  for (let i = 0; i + 1 < side.length; i++) quad(v, side[i]![0], side[i + 1]![0], side[i + 1]![1], side[i]![1]);
  k.add(faces(v), color, { rough });
}

// ───────── 地形 ─────────

/** ごつごつした、おもちゃの大きな山。上は雪、下は草 */
function mountain(k: Kit) {
  const N = 30, rings = [1, 0.93, 0.84, 0.74, 0.63, 0.52, 0.41, 0.31, 0.21, 0.11, 0], at = (i: number, j: number): P3 => {
    const a = (j / N) * PI * 2, e = rings[i]!, w = i === 0 || i === rings.length - 1 ? 0 : 1, x = MOUNT.x + Math.cos(a) * MOUNT.rx * e, z = MOUNT.z + Math.sin(a) * MOUNT.rz * e, n = Math.sin(j * 12.9 + i * 7.7) * 0.5 + Math.sin(j * 5.3 + i * 3.1) * 0.5;
    return [x + n * 0.12 * w, i === 0 ? -0.02 : mountY(x, z) + n * 0.22 * w, z + n * 0.1 * w];
  };
  const tone: Record<string, number[]> = {}, paint = (a: P3, b: P3, c: P3, j: number) => {
    const y = (a[1] + b[1] + c[1]) / 3, snow = 5.7 + Math.sin(j * 2.1) * 0.55, grass = 2.5 + Math.sin(j * 1.7 + 1) * 0.5;
    const col = y > snow ? W : y > grass ? (j % 3 ? '#b99c8c' : '#a98b80') : j % 2 ? '#79c25f' : '#6db85a';
    (tone[col] ??= []).push(...a, ...b, ...c);
  };
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < N; j++) { const a = at(i, j), b = at(i, (j + 1) % N), c = at(i + 1, (j + 1) % N), d = at(i + 1, j); paint(a, d, b, j); if (i + 2 < rings.length) paint(b, d, c, j); }
  for (const [c, v] of Object.entries(tone)) k.add(faces(v), c, { rough: c === W ? 0.5 : 0.85 });
}
/** 高台と坂。角は、台の丸い角に合わせる */
function plateau(k: Kit) {
  const xs = [-2.5, -2.2, -1.9, -1, -0.2, 0, 0.35, 0.6, 2, 3.3, 4.6, 5.7, 5.95, 8, 10, 12, 15, 15.25, 17, 18.5, 19.8, 20.6, 21.4, 22.2, X], zs = [-Z, -19, -18, -17, -16, -14, -12, -10.6, -10, -9.95, -9.4, -9, -8.5, -8, -7.5, -7, -6.5, -6, -5.5, -5, -4.5, -4, -3.6];
  const R = 3.2, at = (x: number, z: number): P3 => { const y = hillY(x, z) + L; const cx = X - R, cz = -Z + R; if (x > cx && z < cz) { const d = Math.hypot(x - cx, z - cz); if (d > R) { x = cx + ((x - cx) / d) * R; z = cz + ((z - cz) / d) * R; } } return [x, y, z]; };
  const grass: number[] = [], rock: number[] = [], n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const tri = (a: P3, b: P3, c: P3) => {
    if (Math.max(a[1], b[1], c[1]) < L + 0.004) return;
    n.crossVectors(u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])); if (n.lengthSq() < 1e-9) return;
    (n.normalize().y > 0.8 ? grass : rock).push(...a, ...b, ...c);
  };
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) { const a = at(xs[i]!, zs[j]!), b = at(xs[i]!, zs[j + 1]!), c = at(xs[i + 1]!, zs[j + 1]!), d = at(xs[i + 1]!, zs[j]!); tri(a, b, c); tri(a, c, d); }
  // 台のふちの、切り立った面
  const edge = [...xs.map((x) => at(x, -Z)), ...zs.map((z) => at(X, z))]; for (let i = 0; i + 1 < edge.length; i++) { const a = edge[i]!, b = edge[i + 1]!; quad(rock, [b[0], b[1], b[2]], [b[0], -0.1, b[2]], [a[0], -0.1, a[2]], [a[0], a[1], a[2]]); }
  k.add(faces(grass), '#8ed06c', { rough: 0.88 }).add(faces(rock), ROCK, { rough: 0.8 });
  // がけの、まるい岩
  for (const [x, z, r] of [[7.4, -9.3, 0.42], [8.1, -9.2, 0.28], [11, -9.3, 0.36], [13.7, -9.2, 0.44], [14.3, -9.3, 0.3], [-2.6, -11.8, 0.4], [-2.6, -14, 0.5], [-2.7, -16, 0.34]] as const) k.ball(r, STONE, [x, 0.2 + r * 0.3, z], { lo: true, scale: [1.2, 1, 1] });
}
/** とんがった木。山のすそに植える */
const pine = (k: Kit, x: number, z: number, s: number, y = ground(x, z)) => k.cyl(0.08 * s, 0.1 * s, 0.4 * s, C.brown, [x, y + 0.16 * s, z], { seg: 6 }).cyl(0.16 * s, 0.56 * s, 0.7 * s, C.leafB, [x, y + 0.62 * s, z], { seg: 9, rough: 0.7 }).cyl(0.02, 0.42 * s, 0.7 * s, '#54c48a', [x, y + 1.1 * s, z], { seg: 9, rough: 0.7 });

// ───────── 線路 ─────────

const dry = (x: number, z: number) => Math.abs(z + 18) < 0.4 && x > -7.75 && x < -1.45;
const inLot = (x: number, z: number) => Math.abs(x - LOTS.railway[0]) < 4.55 && Math.abs(z - LOTS.railway[1]) < 3.05;
const onRoad = (x: number, z: number) => RAILWAY.crossings.some((c) => Math.abs(c.at[0] - x) < 0.5 && Math.abs(c.at[1] - z) < ROAD_HALF + 0.2);
/** 1本の線を、枕木とレールで描く。もう描いた場所と、鉄橋・基地の中はとばす */
function rails(k: Kit, c: Course, done: { x: number; z: number }[], loop: boolean) {
  const n = Math.round(c.length / 0.62), bed: number[] = [];
  for (let i = 0; i < n + (loop ? 0 : 1); i++) {
    const p = c.sample(Math.min(c.length, (i / n) * c.length)), q = c.sample(Math.min(c.length, (i / n) * c.length + 0.2)), o = c.sample(Math.max(0, (i / n) * c.length - 0.2)), h = Math.atan2(q.x - o.x, q.z - o.z), pitch = Math.atan2(q.y - o.y, Math.hypot(q.x - o.x, q.z - o.z) || 1);
    if (dry(p.x, p.z) || inLot(p.x, p.z) || done.some((d) => Math.hypot(d.x - p.x, d.z - p.z) < 0.24)) continue;
    done.push(p);
    const road = onRoad(p.x, p.z), rot = [-pitch, h, 0] as const, f = new THREE.Vector3(Math.sin(h), Math.tan(pitch), Math.cos(h)).multiplyScalar(0.34), s = [Math.cos(h) * 1.05, -Math.sin(h) * 1.05] as const;
    // 回転の順は XYZ なので、坂と向きを別々にかける
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], 0, 'YXZ'))), r: P3 = [e.x, e.y, e.z];
    if (!road) { k.cube(1.7, 0.1, 0.3, TIE, [p.x, p.y + 0.1, p.z], { rot: r, rough: 0.8 }); const y = p.y + 0.075; quad(bed, [p.x - f.x + s[0], y - f.y, p.z - f.z + s[1]], [p.x - f.x - s[0], y - f.y, p.z - f.z - s[1]], [p.x + f.x - s[0], y + f.y, p.z + f.z - s[1]], [p.x + f.x + s[0], y + f.y, p.z + f.z + s[1]]); }
    for (const d of [1, -1]) k.cube(0.14, 0.1, 0.66, RAIL, [p.x + Math.cos(h) * d * 0.46, p.y + (road ? 0.1 : 0.18), p.z - Math.sin(h) * d * 0.46], { rot: r, rough: 0.3 });
  }
  if (bed.length) { const g = faces(bed); const nn = g.getAttribute('normal'); for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); k.add(g, BED, { rough: 0.95 }); }
}
/** 石のトンネルの口。正面は +z、レールの高さが y=0 */
function portal(k: Kit, x: number, y: number, z: number, ry: number, len: number) {
  const t = new Kit(), s = new THREE.Shape(), hole = new THREE.Path();
  s.moveTo(-1.75, -0.4); s.lineTo(-1.75, 1.9); s.quadraticCurveTo(-1.6, 3.3, 0, 3.35); s.quadraticCurveTo(1.6, 3.3, 1.75, 1.9); s.lineTo(1.75, -0.4); s.closePath();
  hole.moveTo(-1.02, -0.3); hole.lineTo(-1.02, 1.5); hole.absarc(0, 1.5, 1.02, PI, 0, true); hole.lineTo(1.02, -0.3); hole.closePath(); s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 10 }); g.translate(0, 0, -len);
  t.add(g, STONE, { rough: 0.8 });
  for (let i = 0; i < 9; i++) { const a = (i / 8) * PI; t.box(0.34, 0.46, 0.22, i % 2 ? STONE_D : W, [Math.cos(a) * 1.24, 1.5 + Math.sin(a) * 1.24, 0.06], 0.05, { rot: [0, 0, a - PI / 2] }); }
  for (const d of [1, -1]) for (let i = 0; i < 3; i++) t.box(0.42, 0.38, 0.22, i % 2 ? W : STONE_D, [d * 1.26, 0.2 + i * 0.42, 0.06], 0.05);
  // 中は暗く、口の上に丸いあかり
  t.box(2.1, 2.7, 0.06, '#4a4660', [0, 1, -0.28], 0.02, { rough: 1 }).ball(0.13, C.light, [0, 2.96, 0.1], { glow: 'always', lo: true });
  for (const [dx, yy, dz, r] of [[-1.9, 0, -0.4, 0.5], [1.95, 0, -0.5, 0.55], [1.6, 3, -len * 0.6, 0.6], [-1.5, 3, -len * 0.6, 0.55], [0, 3.2, -len * 0.7, 0.6]] as const) t.ball(r, yy > 1 ? '#79c25f' : ROCK, [dx, yy, dz], { lo: true, scale: [1.2, 0.8, 1.1] });
  k.kit(t, { at: [x, y, z], rot: [0, ry, 0] });
}

// ───────── 地面 ─────────

const HILL = NODES.n.z, MAIN = NODES.w.z, FOOT = NODES.sw.z, MID = NODES.n.x, EAST = NODES.ne.x, WEST = NODES.w.x;
function roads(k: Kit) {
  const hard = { rough: 0.82 }, curb = ROAD_HALF + 0.3, cx = (WEST + EAST) / 2, cz = (MAIN + FOOT) / 2, w = EAST - WEST, d = FOOT - MAIN;
  const ring = (h: number) => { const s = roundRect(w + h * 2, d + h * 2, 2.4 + (h - ROAD_HALF), cx, cz); s.holes.push(roundRect(w - h * 2, d - h * 2, 1, cx, cz)); return s; };
  for (const [h, y, c] of [[curb, 0.055, C.roadEdge], [ROAD_HALF, ROAD_Y - 0.06, C.road]] as const) {
    k.slab(ring(h), 0.06, c, y, hard).slab(rect(MID - h, MAIN, MID + h, FOOT), 0.06, c, y, hard).slab(rect(-X - 0.1, MAIN - h, WEST, MAIN + h), 0.06, c, y, hard).slab(rect(EAST, MAIN - h, X + 0.1, MAIN + h), 0.06, c, y, hard);
    // 高台の道と、2本の坂道
    k.slab(rect(MID - h, HILL - h, EAST + h, HILL + h, 1.7), 0.06, c, TOP + y, hard);
    for (const x of [MID, EAST]) { k.slab(rect(x - h, HILL, x + h, -10.05), 0.06, c, TOP + y, hard).slab(rect(x - h, -3.6, x + h, MAIN), 0.06, c, y, hard); ribbon(k, Array.from({ length: 23 }, (_, i): P3 => { const z = -3.55 - i * 0.3; return [x, hillY(x, z) + y + 0.061, z]; }), h, c); }
  }
  const M = ROAD_Y + 0.006, dash = (x: number, z: number, hx: number, hz: number) => ribbon(k, [-1, 0, 1].map((s): P3 => [x + hx * s, hillY(x, z + hz * s) + M + (hz && hillY(x, z) > 0.02 && hillY(x, z) < TOP - 0.02 ? 0.012 : 0), z + hz * s]), 0.065, C.mark);
  for (const [a, b] of EDGES) {
    const P = NODES[a] as { x: number; z: number; signal?: boolean }, Q = NODES[b] as typeof P, flat = P.z === Q.z, len = Math.abs(flat ? Q.x - P.x : Q.z - P.z), dir = Math.sign(flat ? Q.x - P.x : Q.z - P.z);
    for (let s = NODE_TRIM + 1; s < len - NODE_TRIM - 0.6; s += 1.5) { const x = flat ? P.x + dir * s : P.x, z = flat ? P.z : P.z + dir * s; if (Math.abs(x) < X && !RAILWAY.crossings.some((c) => Math.abs(c.at[0] - x) < 1.6 && Math.abs(c.at[1] - z) < 1)) dash(x, z, flat ? 0.4 : 0, flat ? 0 : 0.4); }
    for (const [n, s] of [[P, dir], [Q, -dir]] as const) if (n.signal) for (let i = 0; i < 6; i++) { const o = -1.55 + i * 0.62; if (flat) k.flat(0.75, 0.32, C.mark, n.x + s * 2.2, M, n.z + o); else k.flat(0.32, 0.75, C.mark, n.x + o, M, n.z + s * 2.2); }
  }
  // 踏切の手前の、止まる線
  for (const { at: [x, z] } of RAILWAY.crossings) for (const s of [1, -1]) if (Math.abs(x + s * 1.5) < X) k.flat(0.22, ROAD_HALF - 0.15, C.mark, x + s * 1.5, M, z + s * ROAD_HALF / 2);
}
export const groundModel = () => once('ground', () => {
  const k = new Kit(), y = TRAY.tableY, grass = { rough: 0.88 };
  k.slab(roundRect(X * 2 + 1.5, Z * 2 + 1.5, 3.9), 1.16, C.tray, y, { bevel: 0.16 }).slab(roundRect(X * 2, Z * 2, 3.2), 0.12, C.grass, L - 0.12, grass);
  for (const [x0, z0, x1, z1] of [[-19.5, 10.6, -11.6, 19.2], [-7.6, 1.6, 0.8, 5.8], [5.8, 1.6, 15.2, 5.8], [6, 10.6, 20, 12.5], [-17.6, 1.6, -11.9, 5.8]] as const) k.slab(rect(x0, z0, x1, z1, 1), 0.02, '#8fd270', L - 0.01, grass);
  // みずうみと、山から落ちる滝
  k.slab(rect(-7.7, -19.8, -2.25, -10.3, 1.5), 0.05, C.sand, L - 0.01, { rough: 0.9 }).slab(rect(-7.3, -19.5, -2.6, -10.7, 1.3), 0.05, C.water, L + 0.015, { rough: 0.06 });
  mountain(k); plateau(k); roads(k);
  const fall = (o: number): P3[] => Array.from({ length: 15 }, (_, i) => { const x = -10.7 + i * 0.28, z = -14.3 + Math.sin(i * 0.9) * 0.07; return [x, Math.max(0.13, mountY(x, z) + 0.2 + o), z]; });
  ribbon(k, fall(0), 0.62, '#8fdcf8', 0.1); ribbon(k, fall(0.03), 0.3, '#d9f5ff', 0.1);
  for (const [x, z, r] of [[-7.1, -13.5, 0.4], [-7, -15.2, 0.46], [-6.9, -12.4, 0.3], [-3, -11.4, 0.3], [-3.1, -19, 0.36], [-6.9, -19.2, 0.32], [-9.6, -13.4, 0.36], [-9.4, -15.2, 0.4]] as const) k.ball(r, STONE, [x, ground(x, z) + r * 0.3, z], { lo: true, scale: [1.25, 0.8, 1] });
  for (const [x, z] of [[-3.4, -12.6], [-3.1, -15.4], [-5.9, -11.5]] as const) k.cyl(0.27, 0.27, 0.03, C.leafB, [x, 0.145, z], { seg: 14 }).ball(0.1, C.pink, [x + 0.05, 0.2, z], { lo: true });
  // 小さなボート
  k.kit(new Kit().capsule(0.3, 0.8, C.red, [0, 0.14, 0], { rot: [PI / 2, 0, 0], scale: [1, 1, 0.7] }).box(0.44, 0.06, 1, '#ffe3b5', [0, 0.28, 0], 0.03).box(0.44, 0.08, 0.16, LOG, [0, 0.33, 0], 0.03), { at: [-4.2, 0.08, -14.2], rot: [0, 0.6, 0] });

  // 線路
  const done: { x: number; z: number }[] = [], [A, B] = RAILWAY.stations, [S0, S1] = RAILWAY.sections;
  for (const i of [0, 1]) rails(k, loopOf([...A.tracks[i]!, ...S0, ...B.tracks[i]!, ...S1]), done, true);
  BAYS.forEach((_, i) => yardLines(RAILWAY, i).forEach((c) => rails(k, c, done, false)));
  portal(k, RAIL_W, 0.1, -10.6, 0, 2.2); portal(k, -7.9, TOP, -18, PI / 2, 2.2);

  // 山の上の駅。雪の上の、小さな小屋
  const [hx, hy, hz] = ROPEWAY.high, a = Math.atan2(ROPEWAY.low[0] - hx, ROPEWAY.low[2] - hz), st = new Kit();
  st.box(2.9, 0.3, 2.5, LOG, [0, hy - 2.25, -0.5], 0.06); for (const s of [1, -1]) { st.cyl(0.12, 0.14, 3, LOG_D, [s * 1.2, hy - 3.6, 0.5], { seg: 8 }).box(0.16, 2.5, 0.16, LOG_D, [s * 1.3, hy - 0.9, -1.4], 0.04).box(0.16, 2.5, 0.16, LOG_D, [s * 1.3, hy - 0.9, 0.55], 0.04); st.box(0.1, 0.5, 1.8, W, [s * 1.36, hy - 1.8, -0.4], 0.03); }
  st.box(2.6, 1.5, 0.2, '#ffe9c9', [0, hy - 1.35, -1.6], 0.06).cyl(0.1, 0.1, 0.6, C.dark, [0, hy + 0.36, 0], { seg: 8 }); gable(st, 0, hy + 0.5, -0.4, 3.2, 2.9, 0.95, C.red); st.ball(0.16, C.light, [0, hy + 0.2, 0.9], { glow: 'always', lo: true });
  flag(st, 1.2, hy + 1, -1, C.yellow); k.kit(st, { at: [hx, 0, hz], rot: [0, a, 0] }); for (const [dx, dz, r] of [[-1.5, 1, 0.5], [0.4, 1.5, 0.45], [1.6, -0.6, 0.4]] as const) k.ball(r, W, [hx + dx, mountY(hx + dx, hz + dz) + 0.1, hz + dz], { lo: true });
  // ロープをささえる柱。みずうみの小島に立つ
  const u = 0.46, px = ROPEWAY.low[0] + (hx - ROPEWAY.low[0]) * u, pz = ROPEWAY.low[2] + (hz - ROPEWAY.low[2]) * u, py = ROPEWAY.low[1] + (hy - ROPEWAY.low[1]) * u - Math.sin(u * PI) * 0.45;
  k.ball(0.9, '#7fc763', [px, -0.1, pz], { scale: [1.1, 0.5, 1] }).cyl(0.11, 0.2, py, W, [px, py / 2, pz], { seg: 10 }).kit(new Kit().box(1.9, 0.14, 0.2, C.red, [0, 0, 0], 0.05).cyl(0.13, 0.13, 0.2, C.dark, [0.75, 0.04, 0], { rot: [PI / 2, 0, 0] }).cyl(0.13, 0.13, 0.2, C.dark, [-0.75, 0.04, 0], { rot: [PI / 2, 0, 0] }), { at: [px, py - 0.02, pz], rot: [0, a, 0] });

  // 山すその木、さんぽ道、草花
  for (const [x, z, s] of [[-20.6, -12, 0.9], [-19.4, -11, 1], [-21.2, -14.2, 0.8], [-17.6, -10.6, 0.9], [-18.8, -12.2, 0.8], [-13.4, -10.4, 0.8], [-12.6, -11.2, 0.9], [-21.4, -16.4, 0.8], [-19.6, -13.4, 0.75], [-16.2, -11.4, 0.85], [-11.6, -19.3, 0.8], [-13.2, -19.5, 0.9], [-9.4, -19.4, 0.8], [-17.4, -19.4, 0.8]] as const) pine(k, x, z, s);
  for (const [x0, z0, x1, z1] of WALKS) if (z1 < 18 && x0 < 0) ribbon(k, Array.from({ length: 5 }, (_, i): P3 => [x0 + ((x1 - x0) * i) / 4, L + 0.014, z0 + ((z1 - z0) * i) / 4]), 0.55, C.sand, 0.95);
  k.cyl(0.62, 0.62, 0.02, C.sand, [-17.2, L + 0.006, 13.6], { seg: 18, rough: 0.95 });
  const bench = (x: number, z: number, ry: number) => k.kit(new Kit().box(1.2, 0.12, 0.4, LOG, [0, 0.4, 0], 0.05).box(1.2, 0.34, 0.1, LOG, [0, 0.64, -0.18], 0.04).cube(0.1, 0.36, 0.34, LOG_D, [0.45, 0.2, 0]).cube(0.1, 0.36, 0.34, LOG_D, [-0.45, 0.2, 0]), { at: [x, ground(x, z) + L, z], rot: [0, ry, 0] });
  bench(-18.9, 10.9, 0); bench(9.2, 2.4, PI); bench(-13.2, 2.6, PI); bench(7.6, -10.2, 0);
  const flowers = (x: number, z: number, w: number, d: number, cols: readonly string[]) => {
    const g = ground(x, z); k.box(w, 0.2, d, '#c98d5b', [x, g + 0.13, z], 0.08).box(w - 0.16, 0.12, d - 0.16, C.leafB, [x, g + 0.2, z], 0.05, { rough: 0.9 });
    for (let i = 0; i * 0.36 < w - 0.3; i++) for (let j = 0; j * 0.36 < d - 0.2; j++) k.ball(0.11, cols[(i + j) % cols.length]!, [x - w / 2 + 0.24 + i * 0.36, g + 0.34 + ((i * 7 + j * 3) % 3) * 0.03, z - d / 2 + 0.2 + j * 0.36], { lo: true });
  };
  flowers(10.5, 4.6, 1.5, 0.7, [C.red, C.yellow, W]); flowers(-7.9, 5, 0.7, 1.1, [C.purple, W]); flowers(11.9, -10.3, 1.4, 0.6, [C.pink, W, C.yellow]); flowers(12.4, 12.1, 1.4, 0.6, [C.orange, W]);
  for (const [x, z, r] of [[-22, 9.4, 0.34], [-11.9, 13.4, 0.3], [-21.4, 14.8, 0.36], [6.2, 2.6, 0.3], [-0.2, 2.8, 0.28], [22.2, 8.6, 0.3], [-7.6, 10.4, 0.28], [19.4, 10.6, 0.3], [-12.4, -3.7, 0.2]] as const) shrub(k, x, z, r, z > 0 ? C.yellow : undefined);
  // 積んだ丸太
  for (const [dx, dy] of [[0, 0], [0.5, 0], [1, 0], [0.25, 0.42], [0.75, 0.42], [0.5, 0.84]] as const) k.cyl(0.25, 0.25, 2, LOG_D, [-21.6 + dx, 0.31 + dy, 5.6], { rot: [PI / 2, 0, 0], seg: 14 }).cyl(0.19, 0.19, 2.03, '#ffe0b0', [-21.6 + dx, 0.31 + dy, 5.6], { rot: [PI / 2, 0, 0], seg: 12 });
  for (let i = 0; i < 70; i++) { const x = -21.6 + ((i * 7.31) % 43.2), z = i % 2 ? 19.65 - ((i * 3.77) % 0.4) : 11 + ((i * 2.3) % 1.4); if (Math.abs(x - RAIL_W) < 1.6 || Math.abs(x - RAIL_E) < 1.6 || (i % 2 === 0 && x > -8 && x < 4.6)) continue; k.ball(0.08, [W, C.yellow, C.pink, '#b7ecff'][i % 4]!, [x, 0.13, z], { lo: true }); }
  return k.build();
});

// ───────── 倒れることがある設備 ─────────

const block = (k: Kit, x: number, z: number, w: number, h: number, d: number, wall: string, roof: string, y = 0.06) => k.box(w, h, d, wall, [x, y + h / 2, z], 0.12).box(w + 0.2, 0.18, d + 0.2, roof, [x, y + h + 0.06, z], 0.07);
/** 三角屋根。棟は x 方向（turn なら z 方向） */
function gable(k: Kit, x: number, y: number, z: number, w: number, d: number, rise: number, color: string, turn = false) {
  const len = turn ? d : w, span = turn ? w : d, s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(0, rise); s.lineTo(span / 2, 0); s.lineTo(span / 2 - 0.1, -0.12); s.lineTo(-span / 2 + 0.1, -0.12); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len - 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }); g.translate(0, 0, -(len - 0.12) / 2); if (!turn) g.rotateY(PI / 2);
  k.add(g, color, { at: [x, y, z] });
}
/** 赤い鉄橋。線路は y = TOP の高さ。原点は、まんなかの水面。こわれると、まんなかが「く」の字に落ちる */
export const bridgeModel = (broken = false) => once(`bridge${broken}`, () => {
  const k = new Kit(), r = '#f2604f', n = 6, w = 6.5, d = 1.05;
  if (broken) {
    for (const x of [-1.9, 1.9]) k.box(0.7, TOP, 1.5, STONE, [x, TOP / 2 - 0.1, 0], 0.1).box(0.9, 0.2, 1.8, STONE_D, [x, TOP - 0.12, 0], 0.06, { rot: [0, 0, x * 0.06] });
    for (const s of [1, -1]) {
      const half = new Kit(); for (const z of [d, -d]) { half.box(3.1, 0.22, 0.16, r, [0, 0, z], 0.05).box(3, 0.1, 0.12, r, [0, 0.7, z], 0.03); for (let i = 0; i < 4; i++) half.box(0.1, 0.7, 0.1, r, [-1.4 + i * 0.93, 0.34, z], 0.03); for (let i = 0; i < 3; i++) half.cube(0.07, 1.1, 0.07, W, [-0.95 + i * 0.95, 0.35, z], { rot: [0, 0, i % 2 ? 0.9 : -0.9] }); }
      for (let i = 0; i < 5; i++) half.cube(0.3, 0.1, 1.7, TIE, [-1.3 + i * 0.64, 0.1, 0], { rot: [0, i * 0.17 - 0.3, 0] }); for (const z of [0.46, -0.46]) half.cube(2.9, 0.1, 0.14, RAIL, [0, 0.2, z], { rot: [0, z * 0.1, 0] });
      k.kit(half, { at: [s * 1.75, TOP - 0.5, 0], rot: [0.05 * s, 0, s * 0.4] });
    }
    for (const [x, z, a] of [[-0.5, 1.3, 0.5], [0.6, -1.2, 1.4], [1.2, 1.5, 2.4]] as const) k.box(1.3, 0.1, 0.3, TIE, [x, 0.16, z], 0.03, { rot: [0, a, 0] });
    return k.build();
  }
  for (const x of [-1.9, 1.9]) k.box(0.7, TOP, 1.5, STONE, [x, TOP / 2 - 0.1, 0], 0.1).box(0.9, 0.2, 1.8, STONE_D, [x, TOP - 0.12, 0], 0.06);
  for (const s of [1, -1]) {
    k.box(w, 0.22, 0.16, r, [0, TOP + 0.02, s * d], 0.05);
    // 手前は低く、奥は大きなアーチ。走る列車が見える
    if (s > 0) { k.box(w, 0.1, 0.12, r, [0, TOP + 0.72, s * d], 0.03); for (let i = 0; i <= n; i++) k.box(0.1, 0.7, 0.1, r, [-w / 2 + 0.06 + (i * (w - 0.12)) / n, TOP + 0.36, s * d], 0.03); for (let i = 0; i < n; i++) k.cube(0.07, 1.18, 0.07, W, [-w / 2 + ((i + 0.5) * w) / n, TOP + 0.37, s * d], { rot: [0, 0, i % 2 ? 1.0 : -1.0] }); }
    else { const R = 3.9, y0 = TOP - 1.65; k.add(new THREE.TorusGeometry(R, 0.11, 6, 22, 2 * Math.acos((TOP - y0) / R)), r, { at: [0, y0, s * d], rot: [0, 0, PI / 2 - Math.acos((TOP - y0) / R)] }); for (let i = 1; i < 8; i++) { const x = -w / 2 + (i * w) / 8, h = Math.sqrt(R * R - x * x) + y0 - TOP; if (h > 0.2) k.box(0.08, h, 0.08, r, [x, TOP + h / 2, s * d], 0.03); } }
  }
  for (let x = -3.05; x <= 3.1; x += 0.61) k.cube(0.3, 0.1, 1.8, TIE, [x, TOP + 0.1, 0]); for (const s of [1, -1]) k.cube(w, 0.1, 0.14, RAIL, [0, TOP + 0.18, s * 0.46], { rough: 0.3 });
  return k.build();
});
/** 駅。線路は -z がわ。0: ふもと 1: やま */
export const stationModel = (v: number, broken = false) => once(`station${v}${broken}`, () => {
  const k = new Kit(), roof = v ? '#3fae8c' : '#f2604f', far = v ? -0.5 : -1, near = v ? 0.75 : 0.95, mid = (far + near) / 2;
  k.box(10.4, 0.1, near - far, '#ece3d2', [0, 0.04, mid], 0.04, { rough: 0.8 }).box(10.2, 0.03, 0.2, C.yellow, [0, 0.095, far + 0.16], 0.01);
  const bz = v ? 0.45 : 0.62;
  // 屋根。こわれると、片ほうがずり落ちる
  const c = new Kit();
  for (const x of [-3, 0, 3]) k.cyl(0.08, 0.1, broken && x > -3 ? 1.1 - x * 0.1 : 2.5, W, [x, broken && x > -3 ? 0.6 - x * 0.05 : 1.3, bz], { seg: 10, rot: [0, 0, broken ? -0.1 * (x + 4) / 4 : 0] }).box(0.1, 0.1, broken ? 0.5 : 1.3, W, [x, broken ? 0.16 : 2.4, bz - 0.35], 0.03);
  c.box(7.4, 0.16, 1.5, roof, [0, 0.09, 0], 0.07).box(7.46, 0.07, 1.56, W, [0, 0, 0], 0.03);
  // 駅の名前のかわりに、列車の絵
  for (const s of [1, -1]) { c.cyl(0.5, 0.5, 0.1, W, [0, 0.55, s * 0.04], { rot: [PI / 2, 0, 0], seg: 24 }).cyl(0.42, 0.42, 0.12, roof, [0, 0.55, s * 0.05], { rot: [PI / 2, 0, 0], seg: 24 }); const i = new Kit(); trainIcon(i, 0, 0, 0, 0.6, W, roof); c.kit(i, { at: [0, 0.55, s * 0.12], rot: [0, s > 0 ? 0 : PI, 0] }); }
  k.kit(c, broken ? { at: [0.2, 1.36, bz - 0.2], rot: [0.14, 0.05, -0.29] } : { at: [0, 2.47, bz - 0.3] });
  if (broken) for (const [x, r] of [[6, 0.5], [6.7, -0.45]] as const) k.box(1.5, 0.22, 0.1, LOG, [x, 1, far + 0.02], 0.04, { rot: [0, 0, r] });
  for (const x of [-1.5, 1.5]) k.box(1.3, 0.1, 0.36, LOG, [x, 0.46, bz + 0.1], 0.04).cube(0.1, 0.34, 0.3, C.dark, [x + 0.5, 0.26, bz + 0.1]).cube(0.1, 0.34, 0.3, C.dark, [x - 0.5, 0.26, bz + 0.1]);
  // 駅舎
  const hx = 6.35, w = 2.3, h = v ? 1.5 : 1.9, dz = near - far - 0.1; k.box(w, h, dz, v ? '#e7b987' : '#fff0d8', [hx, h / 2 + 0.06, mid], 0.1); if (v) for (let y = 0.3; y < h; y += 0.3) k.cube(w + 0.04, 0.05, dz + 0.04, LOG, [hx, y, mid]);
  gable(k, hx, h + 0.1, mid, w + 0.5, dz + 0.5, 0.8, roof);
  for (const s of [1, -1]) { const kk = new Kit(); door(kk, -0.5, 0, C.blue, 0.56); windowUnit(kk, 0.5, 0.95, 0, 0.7, 0.6); k.kit(kk, { at: [hx, 0.02, mid + s * (dz / 2)], rot: [0, s > 0 ? 0 : PI, 0] }); }
  k.cyl(0.3, 0.3, 0.1, W, [hx, h + 0.34, mid + dz / 2 + 0.12], { rot: [PI / 2, 0, 0], seg: 20 }).cyl(0.3, 0.3, 0.1, W, [hx, h + 0.34, mid - dz / 2 - 0.12], { rot: [PI / 2, 0, 0], seg: 20 }); for (const s of [1, -1]) k.cube(0.05, 0.2, 0.04, C.dark, [hx, h + 0.42, mid + s * (dz / 2 + 0.18)]).cube(0.14, 0.05, 0.04, C.dark, [hx + 0.05, h + 0.34, mid + s * (dz / 2 + 0.18)]);
  return k.build();
});
/** ロープウェイの、ふもとの駅。ゴンドラは -z がわから入ってくる。滑車は y=2.64 */
export const ropewayModel = () => once('ropewaySt', () => {
  const k = new Kit(), r = '#3f8fe0';
  k.box(3, 0.36, 2.6, '#ece3d2', [0, 0.18, 0.3], 0.08).box(2.9, 0.06, 0.2, C.yellow, [0, 0.38, -0.86], 0.02);
  for (const s of [1, -1]) { k.box(0.2, 2.9, 0.2, W, [s * 1.36, 1.7, 1.4], 0.05).box(0.2, 2.9, 0.2, W, [s * 1.36, 1.7, -0.7], 0.05).box(0.12, 0.6, 2, r, [s * 1.38, 0.75, 0.35], 0.04); }
  k.box(2.7, 1.5, 0.2, '#fff0d8', [0, 1.1, 1.5], 0.06); windowUnit(k, 0.6, 1.2, 1.6, 0.8, 0.6); door(k, -0.5, 1.6, C.yellow, 0.6); k.cyl(0.12, 0.12, 0.6, C.dark, [0, 2.95, 0]);
  gable(k, 0, 3.22, 0.35, 3.4, 3, 0.9, r, true); const ic = new Kit(); ic.cyl(0.46, 0.46, 0.1, W, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 24 }).box(0.46, 0.34, 0.1, C.red, [0, -0.08, 0.08], 0.08).box(0.36, 0.14, 0.12, W, [0, -0.03, 0.09], 0.03).cube(0.04, 0.2, 0.06, C.dark, [0, 0.16, 0.08]).cube(0.6, 0.04, 0.06, C.dark, [0, 0.26, 0.08], { rot: [0, 0, 0.2] });
  return k.kit(ic, { at: [0, 3.5, 1.86] }).build();
});
/** 丸太の山小屋 */
export const hutModel = () => once('hut', () => {
  const k = new Kit(), w = 3, d = 2.4; k.box(w + 0.5, 0.2, d + 0.5, STONE, [0, 0.1, 0], 0.06);
  for (let i = 0; i < 6; i++) { const y = 0.36 + i * 0.28; for (const s of [1, -1]) k.cyl(0.155, 0.155, w + 0.3, i % 2 ? LOG : '#d69b66', [0, y, s * (d / 2)], { rot: [0, 0, PI / 2], seg: 10 }).cyl(0.155, 0.155, d + 0.3, i % 2 ? '#d69b66' : LOG, [s * (w / 2), y + 0.04, 0], { rot: [PI / 2, 0, 0], seg: 10 }); }
  k.box(w - 0.1, 1.7, d - 0.1, LOG_D, [0, 1.05, 0], 0.05); gable(k, 0, 2.02, 0, w + 0.9, d + 0.9, 1.25, '#3fa873'); gable(k, 0, 2.5, 0.1, 1.2, d + 1, 0.7, '#4fbf7a', true);
  door(k, -0.6, d / 2 + 0.14, C.red, 0.66); windowUnit(k, 0.7, 1.15, d / 2 + 0.16, 0.8, 0.66); k.box(0.46, 1.5, 0.46, STONE, [1, 2.9, -0.5], 0.06).box(0.58, 0.16, 0.58, STONE_D, [1, 3.66, -0.5], 0.04);
  for (const x of [-0.9, -0.5, 0.9]) k.cyl(0.14, 0.14, 0.5, LOG, [x, 0.34, d / 2 + 0.55], { rot: [PI / 2, 0, 0], seg: 10 }); return k.build();
});
/** 展望台。らせんの階段と、大きな望遠鏡 */
export const lookoutModel = () => once('lookout', () => {
  const k = new Kit(), h = 3; for (const x of [0.75, -0.75]) for (const z of [0.75, -0.75]) k.box(0.2, h, 0.2, LOG_D, [x, h / 2, z], 0.05, { rot: [z * 0.06, 0, -x * 0.06] }); for (const y of [0.9, 1.9]) for (const s of [1, -1]) k.box(1.8, 0.12, 0.1, LOG, [0, y, s * 0.82], 0.03).box(0.1, 0.12, 1.8, LOG, [s * 0.82, y, 0], 0.03);
  k.box(2.4, 0.18, 2.4, LOG, [0, h, 0], 0.05); for (const s of [1, -1]) { k.box(2.4, 0.1, 0.1, W, [0, h + 0.62, s * 1.14], 0.03).box(0.1, 0.1, 2.4, W, [s * 1.14, h + 0.62, 0], 0.03); for (const d of [-1.1, -0.37, 0.37, 1.1]) k.box(0.08, 0.6, 0.08, W, [d, h + 0.34, s * 1.14], 0.02).box(0.08, 0.6, 0.08, W, [s * 1.14, h + 0.34, d], 0.02); }
  for (const x of [1, -1]) for (const z of [1, -1]) k.box(0.12, 1.7, 0.12, LOG_D, [x, h + 0.9, z], 0.03); k.cyl(0.05, 1.9, 1, '#ff9441', [0, h + 2.2, 0], { seg: 4, rot: [0, PI / 4, 0] }); flag(k, 0, h + 2.5, 0, C.red);
  k.cyl(0.05, 0.08, 0.7, C.metal, [0.5, h + 0.4, 0.5], { seg: 8 }).cyl(0.14, 0.18, 0.7, C.blue, [0.56, h + 0.86, 0.6], { rot: [1.2, 0.6, 0] }); for (let i = 0; i < 9; i++) k.box(0.7, 0.07, 0.3, LOG, [1.55, 0.3 + i * 0.32, 1.3 - i * 0.28], 0.02); return k.build();
});
/** 落ちてきた岩。ごろん、ごろん */
export const rockModel = () => once('rocks', () => {
  const k = new Kit(); for (const [x, y, z, r, c] of [[0, 0.62, 0, 0.82, '#b5a195'], [0.9, 0.3, 0.5, 0.42, '#a08d84'], [-0.85, 0.28, 0.45, 0.4, '#c7b5a8'], [0.3, 0.22, 1, 0.3, '#a08d84'], [-0.6, 0.24, -0.75, 0.36, '#b5a195']] as const) k.add(new THREE.IcosahedronGeometry(r, 1), c, { at: [x, y, z], scale: [1.12, 0.9, 1], rot: [x, z, y], rough: 0.8 });
  return k.ball(0.34, '#79c25f', [-0.1, 1.26, 0.05], { scale: [1.5, 0.35, 1.2], lo: true }).build();
});
/** 人が動けなくなった場所。倒れた丸太と岩が、まわりをふさいでいる（まんなかに、本物の人が立つ） */
export const snagModel = () => once('snag', () => {
  const k = new Kit(); for (const [x, z, r, c] of [[-0.95, 0.35, 0.46, '#b5a195'], [0.9, -0.5, 0.52, '#c7b5a8'], [-0.5, -0.9, 0.36, '#a08d84'], [0.6, 0.95, 0.28, '#b5a195']] as const) k.add(new THREE.IcosahedronGeometry(r, 1), c, { at: [x, r * 0.55, z], scale: [1.2, 0.9, 1], rot: [x, z, 0], rough: 0.8 });
  k.cyl(0.2, 0.24, 2, LOG_D, [0.1, 0.3, 0.72], { rot: [0.1, 0.2, PI / 2], seg: 12 }).cyl(0.15, 0.15, 2.04, '#ffe0b0', [0.1, 0.3, 0.72], { rot: [0.1, 0.2, PI / 2], seg: 10 }).ball(0.24, C.leafB, [1.1, 0.46, 0.5], { lo: true }).ball(0.2, '#54c48a', [0.9, 0.62, 0.62], { lo: true });
  return k.box(0.42, 0.46, 0.28, '#4fbf7a', [-0.5, 0.3, 1.05], 0.1, { rot: [0.2, 0.4, 0] }).box(0.3, 0.18, 0.1, C.yellow, [-0.46, 0.26, 1.2], 0.04, { rot: [0.2, 0.4, 0] }).build();
});
/** 線路のこわれたところ。レールが曲がって、枕木がばらばら */
export const railBreak = () => once('railBreak', () => {
  const k = new Kit(); k.box(2.1, 0.22, 2.1, '#cdb894', [0, 0.1, 0], 0.1, { rough: 0.95 });
  for (const [x, z, r, t] of [[0.1, -0.7, 0.3, 0.1], [-0.25, -0.1, -0.5, -0.16], [0.3, 0.45, 0.7, 0.14], [-0.5, 0.75, -0.2, 0.05]] as const) k.box(1.5, 0.11, 0.28, TIE, [x, 0.27, z], 0.03, { rot: [0, r, t] });
  for (const [x, z, ry, rx] of [[0.5, -0.55, 0.5, -0.36], [-0.42, -0.6, -0.3, -0.2], [0.75, 0.6, -0.6, 0.3], [-0.3, 0.6, 0.34, 0.4]] as const) k.cube(0.14, 0.1, 0.95, RAIL, [x, 0.46, z], { rot: [rx, ry, 0], rough: 0.3 });
  for (const s of [1, -1]) k.box(0.42, 0.06, 0.42, C.orange, [s * 1.3, 0.05, s * 0.9], 0.02).cyl(0.04, 0.17, 0.54, C.orange, [s * 1.3, 0.32, s * 0.9], { seg: 14 }).cyl(0.09, 0.125, 0.14, W, [s * 1.3, 0.34, s * 0.9], { seg: 14 }); return k.build();
});

// ───────── 施設 ─────────

/** 車庫。柱とひさしだけで、車がまっすぐ出入りする */
const bays = (k: Kit, xs: readonly number[], z: number, d: number, h: number, wall: string, roof: string) => {
  for (const x of xs) { for (const s of [1.12, -1.12]) k.box(0.2, h, d, wall, [x + s, h / 2 + 0.06, z], 0.06); k.box(2.44, 0.36, d + 0.1, wall, [x, h - 0.06, z], 0.08); for (const s of [0.86, -0.86]) k.cube(0.09, 0.02, 1.3, C.yellow, [x + s, 0.085, z + d / 2 + 0.6]); }
  const x0 = Math.min(...xs) - 1.32, x1 = Math.max(...xs) + 1.32; k.box(x1 - x0, 0.16, d + 0.34, roof, [(x0 + x1) / 2, h + 0.18, z], 0.07);
};
const drop = (k: Kit, x: number, y: number, z: number, s: number, c: string) => k.ball(0.2 * s, c, [x, y, z], { scale: [1, 1, 0.5] }).cyl(0, 0.165 * s, 0.34 * s, c, [x, y + 0.23 * s, z], { scale: [1, 1, 0.5], seg: 12 });
const badge = (k: Kit, x: number, y: number, z: number, r: number, c: string) => k.cyl(r, r, 0.14, W, [x, y, z], { rot: [PI / 2, 0, 0], seg: 28 }).cyl(r * 0.84, r * 0.84, 0.18, c, [x, y, z], { rot: [PI / 2, 0, 0], seg: 26 });
const stones = (k: Kit, x: number, z: number, w: number, d: number) => k.box(w + 0.12, 0.5, d + 0.12, STONE, [x, 0.28, z], 0.1, { rough: 0.8 });

/** やまの しょうぼうしょ：車庫は x = 0.6 と 3.2。火の見やぐらが、育つたびにのびる */
const fire: Draw = (k, lv) => {
  const r = '#f2604f', pale = '#fff1e0', yl = '#ffd24a'; apron(k, '#d8d2c8');
  const tower = (h: number) => { const x = -3.6, z = -1; stones(k, x, z, 1.5, 1.5); k.box(1.4, h, 1.4, pale, [x, h / 2, z], 0.1).box(1.9, 0.18, 1.9, r, [x, h, z], 0.06); for (const sx of [1, -1]) for (const sz of [1, -1]) k.cyl(0.07, 0.07, 1, W, [x + sx * 0.75, h + 0.55, z + sz * 0.75], { seg: 8 }); k.ball(0.24, yl, [x, h + 0.7, z], { scale: [1, 1.1, 1] }).cyl(0.05, 1.5, 0.9, r, [x, h + 1.45, z], { seg: 4, rot: [0, PI / 4, 0] }); windowUnit(k, x, h - 0.7, z + 0.7, 0.7, 0.66); };
  if (lv === 1) { bays(k, [0.6], -0.3, 3.4, 2.2, r, W); gable(k, 0.6, 2.4, -0.3, 2.9, 3.8, 0.9, r, true); stones(k, -2.3, -1, 2.8, 2.3); k.box(2.8, 1.8, 2.3, pale, [-2.3, 0.96, -1], 0.1); gable(k, -2.3, 1.9, -1, 3.3, 2.8, 1, r); door(k, -3, 0.16, C.blue, 0.6); windowUnit(k, -1.7, 1.15, 0.16, 0.9, 0.7); badge(k, 0.6, 2.9, 1.62, 0.46, yl); drop(k, 0.6, 2.82, 1.74, 1.2, C.blue); flag(k, 3, 0.1, -1.6, r); shrub(k, 3.4, 1.2, 0.36, C.yellow); return; }
  bays(k, [0.6, 3.2], -0.3, 3.5, 2.3, r, yl); tower(lv === 3 ? 4.6 : 3.1);
  stones(k, -1.75, -1, 2, 2.3); door(k, -1.75, 0.2, C.blue, 0.6);
  if (lv === 2) { k.box(2, 2.2, 2.3, pale, [-1.75, 1.16, -1], 0.1); gable(k, -1.75, 2.3, -1, 2.3, 2.8, 0.9, r); k.box(4.6, 1.1, 2.4, pale, [1.9, 3.1, -0.9], 0.1); for (const x of [0.5, 1.9, 3.3]) windowUnit(k, x, 3.15, 0.32, 0.76, 0.62); gable(k, 1.9, 3.7, -0.9, 5.1, 3, 1.1, r); badge(k, 1.9, 4.3, 0.5, 0.5, yl); drop(k, 1.9, 4.22, 0.62, 1.3, C.blue); }
  else {
    k.box(7.1, 1.96, 3.1, pale, [0.8, 3.5, -0.6], 0.12).box(2, 2.4, 2.3, pale, [-1.75, 1.26, -1], 0.1).box(7.3, 0.18, 3.3, r, [0.8, 4.52, -0.6], 0.07); for (let i = 0; i < 5; i++) windowUnit(k, -1.9 + i * 1.3, 3.5, 0.97, 0.8, 0.74); windowUnit(k, 4.35, 3.5, -0.6, 1.6, 0.7, W, PI / 2);
    PAD(k, -0.6, 4.62, -0.7, r); k.box(2, 1, 2.4, pale, [3.2, 5.1, -0.7], 0.1); gable(k, 3.2, 5.66, -0.7, 2.6, 2.9, 1, r, true); badge(k, 3.2, 5.6, 0.62, 0.5, yl); drop(k, 3.2, 5.52, 0.74, 1.3, C.blue);
  }
  shrub(k, -4, 1.9, 0.28, W); shrub(k, -2, 2.3, 0.24, C.yellow);
};
/** やまの きゅうじょたい：車庫は x = -1.6 と 1.6。雪山の救助犬もいる */
const rescue: Draw = (k, lv) => {
  const p = '#ff8fb0', pale = '#fff7f2', o = '#ff9d5c'; apron(k, '#e9edf3'); const hs = new Kit(); heart(hs, 0, 0, 0, 1, W);
  const dog = (x: number, z: number) => { const d = new Kit().ball(0.34, W, [0, 0.34, 0], { scale: [0.9, 1, 1.2] }).ball(0.28, W, [0, 0.82, 0.18]).ball(0.13, '#c98d5b', [0.25, 0.8, 0.12], { scale: [0.6, 1.4, 0.9] }).ball(0.13, '#c98d5b', [-0.25, 0.8, 0.12], { scale: [0.6, 1.4, 0.9] }).ball(0.06, C.dark, [0, 0.8, 0.46], { lo: true }).cyl(0.12, 0.12, 0.24, C.red, [0, 0.5, 0.36], { rot: [0, 0, PI / 2] }); for (const s of [1, -1]) d.ball(0.035, C.dark, [s * 0.1, 0.9, 0.42], { lo: true }).ball(0.12, W, [s * 0.16, 0.12, 0.3], { lo: true }); k.kit(d, { at: [x, 0.06, z], rot: [0, 0.4, 0] }); };
  if (lv === 1) { bays(k, [-1.6], -0.5, 3, 2.1, p, W); gable(k, -1.6, 2.3, -0.5, 2.9, 3.4, 0.9, p, true); stones(k, 1.9, -1.1, 2.9, 2.3); k.box(2.9, 1.8, 2.3, pale, [1.9, 0.96, -1.1], 0.1); gable(k, 1.9, 1.9, -1.1, 3.4, 2.8, 1, p); door(k, 2.6, 0.06, C.blue, 0.6); windowUnit(k, 1.3, 1.15, 0.06, 0.9, 0.7); badge(k, -1.6, 2.8, 1.24, 0.46, p); k.kit(hs, { at: [-1.6, 2.8, 1.36], scale: 0.62 }); flag(k, 3.9, 0.1, -1.6, p); dog(3.6, 1.4); shrub(k, -3.8, 1.4, 0.3, C.pink); return; }
  bays(k, [-1.6, 1.6], -0.5, 3.2, 2.2, p, W); const h = lv === 3 ? 4.6 : 3.1; stones(k, -3.7, -1.2, 1.5, 2.3); k.box(1.5, h, 2.3, pale, [-3.7, h / 2, -1.2], 0.1); gable(k, -3.7, h + 0.02, -1.2, 2, 2.8, 1, p, true); door(k, -3.7, -0.02, C.blue, 0.6); for (let y = 1.95; y < h - 0.2; y += 1.2) windowUnit(k, -3.7, y, -0.04, 0.8, 0.66);
  if (lv === 2) { k.box(5.4, 1.2, 2.2, pale, [0.2, 3, -1.1], 0.1); for (const x of [-1.8, -0.5, 0.9, 2.2]) windowUnit(k, x, 3.05, 0.02, 0.8, 0.64); gable(k, 0.2, 3.64, -1.1, 6, 2.9, 1.1, p); badge(k, 0.2, 4.3, 0.26, 0.56, W); const s = new Kit(); heart(s, 0, 0, 0, 1, p); k.kit(s, { at: [0.2, 4.3, 0.4], scale: 0.8 }); }
  else { block(k, 0.5, -1.1, 6.4, 2.06, 3.2, pale, p, 2.4); for (let i = 0; i < 5; i++) windowUnit(k, -1.9 + i * 1.2, 3.46, 0.54, 0.8, 0.74); windowUnit(k, 3.7, 3.46, -1.1, 1.6, 0.7, W, PI / 2); PAD(k, 1.2, 4.62, -1.6, p); badge(k, -1.6, 5.3, -0.1, 0.74, p); k.kit(hs, { at: [-1.6, 5.3, 0.04], scale: 1 }); flag(k, 3.5, 4.6, -2.4, o); k.cyl(0.06, 0.06, 2.6, W, [3.5, 5.6, 0], { seg: 6 }).ball(0.14, C.red, [3.5, 6.94, 0], { glow: 'always', lo: true }); }
  // そりと、ロープの輪
  k.kit(new Kit().box(0.6, 0.12, 1.3, C.red, [0, 0.24, 0], 0.05).capsule(0.05, 1.2, C.metal, [0.24, 0.1, 0], { rot: [PI / 2, 0, 0] }).capsule(0.05, 1.2, C.metal, [-0.24, 0.1, 0], { rot: [PI / 2, 0, 0] }), { at: [4, 0.06, 1], rot: [0, 0.5, 0] }); dog(0, 1.9); shrub(k, -4.1, 1.5, 0.28, C.pink);
};
/** やまの けんせつがいしゃ：車庫は x = -2.6・-0.2・2.2 */
const works: Draw = (k, lv) => {
  const o = '#ff9a3d', yl = '#ffcc33', pale = '#fff4de', xs = [-2.6, -0.2, 2.2].slice(0, lv); k.box(9.1, 0.07, 6.2, '#d8cdb9', [0, 0.035, 0], 0.03, { rough: 0.95 }); bays(k, xs, -0.3, 3.2, 2.1, o, yl);
  const gear = (x: number, y: number, z: number, r: number) => { k.cyl(r * 0.82, r * 0.82, 0.2, yl, [x, y, z], { rot: [PI / 2, 0, 0], seg: 24 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; k.box(r * 0.36, r * 0.36, 0.2, yl, [x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, z], 0.04, { rot: [0, 0, a] }); } k.cyl(r * 0.34, r * 0.34, 0.24, W, [x, y, z], { rot: [PI / 2, 0, 0] }); };
  if (lv === 1) { stones(k, 1.5, -1.1, 3.6, 2.3); k.box(3.6, 1.8, 2.3, pale, [1.5, 0.96, -1.1], 0.1); gable(k, 1.5, 1.9, -1.1, 4.1, 2.8, 1, o); door(k, 0.4, 0.06, C.blue, 0.6); windowUnit(k, 1.5, 1.15, 0.06, 0.9, 0.7); windowUnit(k, 2.6, 1.15, 0.06, 0.8, 0.7); gear(-2.6, 2.75, 1.2, 0.44); }
  else if (lv === 2) { stones(k, 2.6, -1.1, 2.9, 2.5); k.box(2.9, 3.1, 2.5, pale, [2.6, 1.6, -1.1], 0.1); gable(k, 2.6, 3.2, -1.1, 3.4, 3, 1.1, o); door(k, 1.9, 0.16, C.blue, 0.6); windowUnit(k, 3.2, 1.15, 0.16, 0.9, 0.7); for (const x of [1.9, 3.2]) windowUnit(k, x, 2.45, 0.16, 0.8, 0.66); k.box(4.8, 1, 2.2, pale, [-1.4, 2.85, -0.8], 0.1); gable(k, -1.4, 3.4, -0.8, 5.2, 2.7, 0.9, o); for (const x of [-3, -1.9, -0.9, 0.2]) windowUnit(k, x, 2.86, 0.32, 0.7, 0.56); gear(-1.4, 4.05, 0.5, 0.5); }
  else {
    k.box(7.6, 1.8, 3, pale, [-0.2, 3.2, -0.7], 0.1); for (let i = 0; i < 6; i++) windowUnit(k, -3.3 + i * 1.24, 3.2, 0.82, 0.8, 0.7); for (const x of [-2.6, -0.2, 2.2]) gable(k, x, 4.12, -0.7, 2.5, 3.5, 1.3, o, true); gear(-0.2, 4.62, 1.1, 0.5); windowUnit(k, 3.6, 3.2, -0.7, 1.6, 0.7, W, PI / 2);
    // 屋上より高い、赤いクレーンの柱
    for (const s of [1, -1]) for (const d of [1, -1]) k.box(0.1, 6.6, 0.1, C.red, [4.05 + s * 0.22, 3.3, -2.2 + d * 0.22], 0.03); for (let y = 0.6; y < 6.4; y += 0.7) k.cube(0.5, 0.07, 0.5, C.red, [4.05, y, -2.2]); k.box(4.4, 0.16, 0.2, C.red, [2.6, 6.8, -2.2], 0.05).box(0.7, 0.6, 0.6, yl, [4.2, 6.6, -2.2], 0.1).cyl(0.02, 0.02, 1.2, C.dark, [0.9, 6.1, -2.2], { seg: 5 }).box(0.3, 0.3, 0.3, yl, [0.9, 5.4, -2.2], 0.06);
  }
  // 丸太と、岩の山。育つほど増える
  const n = lv + 1; for (let i = 0; i < n; i++) k.cyl(0.2, 0.2, 1.5, LOG_D, [4, 0.28 + (i > 1 ? 0.36 : 0), 1.6 + (i % 2) * 0.42 + (i > 1 ? 0.2 : 0)], { rot: [0, 0, PI / 2], seg: 12 }).cyl(0.15, 0.15, 1.53, '#ffe0b0', [4, 0.28 + (i > 1 ? 0.36 : 0), 1.6 + (i % 2) * 0.42 + (i > 1 ? 0.2 : 0)], { rot: [0, 0, PI / 2], seg: 10 }); for (const [x, r] of [[-4.1, 0.34], [-3.95, 0.24]] as const) k.ball(r, STONE, [x, r * 0.8, 1.8 + r], { lo: true });
};
/** てつどう きち：線路は東西に3本（z = -1.4・0.3・2.0）。西がわが屋根の下で、車の鼻先が見える */
const railway: Draw = (k, lv) => {
  const b = '#3f8fe0', yl = '#ffcf3a', pale = '#f4f8ff'; k.box(9.1, 0.07, 6.2, '#d9d0c0', [0, 0.035, 0], 0.03, { rough: 0.9 });
  BAYS.forEach((zw, i) => {
    const z = zw - LOTS.railway[1], on = i < lv; if (!on) { k.box(0.3, 0.4, 1.3, C.red, [-4.2, 0.3, z], 0.06).box(0.3, 0.4, 1.3, C.red, [4.2, 0.3, z], 0.06); if (lv === 1 && i === 2) return; }
    for (let x = -4.4; x <= 4.5; x += 0.62) k.cube(0.3, 0.08, 1.6, TIE, [x, 0.08, z], { rough: 0.8 }); for (const s of [1, -1]) k.cube(9.1, 0.1, 0.14, RAIL, [0, 0.12, z + s * 0.46], { rough: 0.3 });
    if (on) { for (const x of [-4, -0.9]) for (const s of [0.82, -0.82]) k.box(0.18, 2.2, 0.16, W, [x, 1.16, z + s], 0.05); k.box(3.4, 0.3, 0.16, b, [-2.45, 2.2, z + 0.84], 0.05).box(0.2, 0.34, 1.8, yl, [-0.86, 2.16, z], 0.06); gable(k, -2.45, 2.36, z, 3.5, 1.86, 0.62, b); }
  });
  const sign = (x: number, y: number, z: number, r: number, ry = 0) => { const s = new Kit(); badge(s, 0, 0, 0, r, b); trainIcon(s, 0, 0, 0.13, r * 1.35, W, b); k.kit(s, { at: [x, y, z], rot: [0, ry, 0] }); };
  if (lv < 3) { const h = lv === 1 ? 1.7 : 3; const z = 2.15, x = 2.4, w = 3.4; stones(k, x, z, w, 1.4); k.box(w, h, 1.4, pale, [x, h / 2 + 0.06, z], 0.1); gable(k, x, h + 0.1, z, w + 0.5, 1.9, 0.8, b); door(k, x + 0.9, z + 0.7, yl, 0.6); windowUnit(k, x - 0.5, 1.1, z + 0.7, 1, 0.66); if (lv === 2) for (const d of [-0.9, 0.1, 1.1]) windowUnit(k, x + d, 2.4, z + 0.7, 0.7, 0.62); sign(x - 0.9, h + 0.5, z + 0.86, 0.46); }
  else {
    // 大きな丸屋根の車両基地と、時計台
    k.box(3.5, 1.5, 5, pale, [-2.45, 3.5, 0.2], 0.1); for (let i = 0; i < 4; i++) windowUnit(k, -0.68, 3.5, -1.6 + i * 1.2, 0.8, 0.7, W, PI / 2); for (const x of [-3.5, -2.45, -1.4]) windowUnit(k, x, 3.5, 2.72, 0.76, 0.7);
    const a = new THREE.Shape(); a.moveTo(-2.8, 0); a.quadraticCurveTo(-2.6, 1.7, 0, 1.75); a.quadraticCurveTo(2.6, 1.7, 2.8, 0); a.closePath(); const g = new THREE.ExtrudeGeometry(a, { depth: 3.7, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -1.85); g.rotateY(PI / 2); k.add(g, b, { at: [-2.45, 4.26, 0.2] });
    sign(-0.54, 4.86, 0.2, 0.66, PI / 2); k.box(1.3, 3.2, 1.3, pale, [-3.4, 6, -1.4], 0.1); gable(k, -3.4, 7.64, -1.4, 1.8, 1.8, 0.8, yl, true); for (const [dx, dz, ry] of [[0, 0.68, 0], [0.68, 0, PI / 2]] as const) { const c = new Kit().cyl(0.46, 0.46, 0.08, W, [0, 0, 0], { rot: [PI / 2, 0, 0], seg: 24 }).cube(0.07, 0.32, 0.05, C.dark, [0, 0.13, 0.05]).cube(0.24, 0.07, 0.05, C.dark, [0.1, 0, 0.05]); k.kit(c, { at: [-3.4 + dx, 6.9, -1.4 + dz], rot: [0, ry, 0] }); }
    sign(-2.1, 4.96, 2.12, 0.6);
  }
  // 腕木の信号と、水のタンク
  for (const [z, c] of [[-2.6, C.green], [2.9, C.red]] as const) k.cyl(0.06, 0.08, 2.2, W, [3.9, 1.1, z], { seg: 8 }).box(0.8, 0.16, 0.06, c, [3.56, 2, z], 0.03, { rot: [0, 0, -0.3] }).ball(0.1, c, [3.9, 1.96, z + 0.08], { glow: 'always', lo: true });
};
const DRAW: Record<string, Draw> = { fire, rescue, works, railway };
export const facilityModel = (id: string, level: number) => once(`fac:${id}:${level}`, () => { const k = new Kit(); DRAW[id]!(k, level); return k.build(); });

/** 追い返したお祝いの、山の形の気球 */
export const balloonModel = () => once('balloon', () => {
  const k = new Kit(), cols = [C.red, W, C.yellow, W, '#4dabf7', W];
  for (let i = 0; i < 12; i++) k.add(new THREE.SphereGeometry(1.5, 4, 18, (i / 12) * PI * 2, PI / 6 + 0.005), cols[i % 6]!, { scale: [1, 1.12, 1] });
  k.cyl(0.62, 0.36, 0.5, '#ff8a5c', [0, -1.72, 0], { seg: 18 }); for (const [x, z] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]] as const) k.cyl(0.02, 0.02, 0.8, C.wood, [x, -2.24, z], { seg: 5 });
  return k.box(0.8, 0.54, 0.8, C.wood, [0, -2.82, 0], 0.1).box(0.86, 0.12, 0.86, C.brown, [0, -2.56, 0], 0.04).ball(0.2, C.skin, [0.12, -2.34, 0.1]).ball(0.21, C.blue, [0.12, -2.26, 0.07], { scale: [1, 0.8, 1] }).cyl(0.015, 0.015, 1.6, C.cream, [0.3, -3.7, 0.3], { seg: 4 }).build();
});

/** マップえらびの箱にかざる、小さな山の景色の土台 */
export const previewBase = () => {
  const k = new Kit().slab(roundRect(15, 10.4, 2), 0.6, W, -0.7, { bevel: 0.14 }).slab(roundRect(14.2, 9.6, 1.7), 0.14, C.grass, -0.08, { rough: 0.85 });
  const m = new Kit(); mountain(m); k.kit(m, { at: [-2.9 - MOUNT.x * 0.6, 0.04, -1.8 - MOUNT.z * 0.6], scale: 0.6 });
  k.slab(roundRect(5.4, 3, 1, -3.8, 2.7), 0.05, C.sand, 0.05).slab(roundRect(5, 2.7, 0.9, -3.8, 2.7), 0.05, C.water, 0.07, { rough: 0.06 });
  k.box(9.2, 0.62, 2.1, '#8ed06c', [2.8, 0.33, 2.5], 0.2); for (let x = -0.9; x < 7; x += 0.62) k.cube(0.3, 0.1, 1.6, TIE, [x, 0.7, 2.5]); for (const s of [1, -1]) k.cube(7.9, 0.1, 0.14, RAIL, [3.05, 0.78, 2.5 + s * 0.46]); k.box(1, 0.62, 2, '#8ed06c', [-6.7, 0.33, 2.5], 0.2); k.cube(0.8, 0.1, 1.2, TIE, [-6.6, 0.68, 2.5]);
  for (const [x, z, s] of [[-6.3, -0.2, 0.9], [-5.6, 0.6, 0.8], [0.4, 0.2, 0.9], [1.2, -3.8, 1.1], [6.2, -3.6, 1.2], [6.5, 0.3, 0.9], [-6.2, -3.8, 1]] as const) pine(k, x, z, s * 1.3, 0.04);
  return k;
};

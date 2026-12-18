import { MAP, perMap } from '../../maps';
import type { RailDef } from '../../maps/types';
import { damp } from '../../../utils/math';
import { Path, type P2 } from './path';

function railLoop(rail: RailDef): Path {
  const { halfX: X, halfZ: Z, radius: R } = rail;
  const pts: P2[] = [];
  // 上から見て時計回り
  const corner = (cx: number, cz: number, a0: number) => {
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (i / 10) * (Math.PI / 2);
      pts.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R });
    }
  };
  corner(X - R, -Z + R, -Math.PI / 2);
  corner(X - R, Z - R, 0);
  corner(-X + R, Z - R, Math.PI / 2);
  corner(-X + R, -Z + R, Math.PI);
  pts.push({ ...pts[0]! });
  return new Path(pts);
}
/** 線路のないマップでは null。電車（TrainSystem）も作られない */
export let RAIL_PATH: Path;
export const TRAIN_OFFSETS = [0, 3.05, 5.75, 8.45];

let L = 1, STATION = 0, CROSSINGS: number[] = [];
const mod = (s: number) => ((s % L) + L) % L;
const findS = (x: number, z: number) => {
  let best = 0, bd = Infinity;
  for (let s = 0; s < L; s += 0.1) {
    const p = RAIL_PATH.sample(s);
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
};
const railCache = new Map<string, number>();
/** 地図上の点にいちばん近い、線路の位置 */
export function railPosition(x: number, z: number): number {
  const key = `${x},${z}`;
  let v = railCache.get(key);
  if (v === undefined) railCache.set(key, (v = findS(x, z)));
  return v;
}
perMap(() => {
  const r = MAP.rail;
  railCache.clear();
  if (!r) return;
  RAIL_PATH = railLoop(r); L = RAIL_PATH.length;
  CROSSINGS = [findS(r.halfX, 0), findS(-r.halfX, 0)];
  // 電車のまんなかがホームに合う位置
  STATION = mod(findS(r.halfX, r.stationZ) + 3.4);
});

export class TrainSystem {
  s = mod(STATION - 12);
  speed = 0;
  wheel = 0;
  hop = 0;
  gates = [0, 0];
  /** 襲来のあとは、街が落ち着くまで止まる */
  halt = false;
  private stopT = 0;
  private leaving = 0;
  onDepart: () => void = () => {};

  sample(offset: number) {
    const s = mod(this.s - offset);
    const a = RAIL_PATH.sample(mod(s + 0.6)), b = RAIL_PATH.sample(mod(s - 0.6));
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, heading: Math.atan2(a.x - b.x, a.z - b.z) };
  }

  /** 電車が、線路上の位置 at の近くを走っているか */
  near(at: number) { return mod(at - this.s) < 7 || mod(this.s - at) < 13; }

  /** blocked: 踏切の上に動物やパレードがいるか（東, 西） / stops: 線路をふさいでいる場所 */
  update(dt: number, blocked: readonly [boolean, boolean], stops: readonly number[] = []) {
    this.hop = Math.max(0, this.hop - dt * 2);
    this.leaving -= dt;
    let target = 3;
    const toStation = mod(STATION - this.s);
    if (this.leaving <= 0 && toStation < 5) {
      target = Math.min(target, Math.sqrt(toStation) * 1.4);
      if (toStation < 0.12) {
        target = 0;
        this.stopT += dt;
        if (this.stopT > 6) { this.stopT = 0; this.leaving = 8; this.onDepart(); }
      }
    }
    CROSSINGS.forEach((c, i) => {
      const ahead = mod(c - this.s);
      const behind = mod(this.s - c);
      if (blocked[i] && ahead > 2.4 && ahead < 8) target = Math.min(target, Math.max(0, (ahead - 4) * 0.9));
      const near = !blocked[i] && (ahead < 10 || behind < 12);
      this.gates[i] = damp(this.gates[i]!, near ? 1 : 0, 3, dt);
    });
    for (const at of stops) {
      const ahead = mod(at - this.s);
      if (ahead < 9) target = Math.min(target, Math.max(0, (ahead - 4.6) * 0.9));
    }
    if (this.halt) target = 0;
    this.speed = damp(this.speed, target, target < this.speed ? 6 : 1.2, dt);
    this.s = mod(this.s + this.speed * dt);
    this.wheel += (this.speed * dt) / 0.32;
  }
}

import type { BuildTheme } from './types';

/** 完成した作品のまわりを走るもの（カート・ボート・探査車・トラム）の周回コース。作品の原点からの楕円 */
export interface Lane { cx: number; cz: number; rx: number; rz: number; /** 走るものの半径。作品や作業員にぶつからないかの確認に使う */ r: number }

/**
 * 作品の手前（カメラ側）に置く。作品のブロックを足したり動かしたりしたら、
 * build.test.ts の「めりこまない」テストで確かめる。
 */
export const LANES: Record<BuildTheme, Lane> = {
  castle: { cx: 0, cz: 10.2, rx: 4.9, rz: 1.2, r: 0.65 },
  ship: { cx: 0, cz: 6.4, rx: 8.4, rz: 2.7, r: 0.7 },
  space: { cx: 1, cz: 8.5, rx: 3.8, rz: 0.9, r: 0.65 },
  dino: { cx: 1.5, cz: 9.7, rx: 6.2, rz: 1.5, r: 0.85 },
};

/** 周回コースの上の位置と、進む向き（正面は +z） */
export function laneAt(l: Lane, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  return { x: l.cx + c * l.rx, z: l.cz + s * l.rz, yaw: Math.atan2(-s * l.rx, c * l.rz) };
}

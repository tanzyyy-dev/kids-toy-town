export type VehicleKind =
  | 'mini' | 'sedan' | 'van' | 'pickup' | 'taxi' | 'bus' | 'icecream' | 'dump'
  | 'fire' | 'ladder' | 'repair' | 'crane'
  | 'floatStar' | 'floatCake' | 'floatDrum' | 'floatBalloon';
export type VehicleRole = 'civil' | 'service' | 'parade';

/** 車体の長さ（車間と前後輪の位置に使う）と、音の高さ */
export const VEHICLE_SPECS: Record<VehicleKind, { length: number; pitch: number }> = {
  mini: { length: 2.1, pitch: 1.2 }, sedan: { length: 2.5, pitch: 1 }, van: { length: 2.5, pitch: 0.92 },
  pickup: { length: 2.6, pitch: 0.95 }, taxi: { length: 2.5, pitch: 1.08 }, bus: { length: 3.5, pitch: 0.8 },
  icecream: { length: 2.7, pitch: 1.3 }, dump: { length: 2.8, pitch: 0.75 },
  fire: { length: 3, pitch: 0.85 }, ladder: { length: 3.4, pitch: 0.75 },
  repair: { length: 2.6, pitch: 0.9 }, crane: { length: 3.1, pitch: 0.72 },
  floatStar: { length: 2.8, pitch: 1.1 }, floatCake: { length: 2.8, pitch: 1 },
  floatDrum: { length: 2.8, pitch: 0.9 }, floatBalloon: { length: 2.8, pitch: 1.2 },
};

/** 最初から街にいる車 */
export const INITIAL_CARS: readonly { kind: VehicleKind; color: string }[] = [
  { kind: 'mini', color: '#ff6b6b' }, { kind: 'sedan', color: '#4dabf7' }, { kind: 'van', color: '#ffd43b' },
  { kind: 'taxi', color: '#ffa94d' }, { kind: 'pickup', color: '#63d2a1' }, { kind: 'mini', color: '#b197fc' },
  { kind: 'dump', color: '#ffc531' }, { kind: 'sedan', color: '#fff4e0' }, { kind: 'van', color: '#ff9ec4' },
];
export const PARADE_FLOATS: readonly VehicleKind[] = ['floatDrum', 'floatStar', 'floatCake', 'floatBalloon'];

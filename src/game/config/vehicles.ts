export type VehicleKind =
  | 'mini' | 'sedan' | 'van' | 'pickup' | 'taxi' | 'bus' | 'icecream'
  | 'fire' | 'ladder' | 'ambulance' | 'dump' | 'excavator' | 'crane' | 'patrol' | 'bike'
  | 'floatStar' | 'floatCake' | 'floatDrum' | 'floatBalloon';
/** civil: ふだんの車 / service: 施設の車 / parade: 山車 */
export type VehicleRole = 'civil' | 'service' | 'parade';

/** 車体の長さ（車間と前後輪の位置に使う）と、音の高さ */
export const VEHICLE_SPECS: Record<VehicleKind, { length: number; pitch: number }> = {
  mini: { length: 2.1, pitch: 1.2 }, sedan: { length: 2.5, pitch: 1 }, van: { length: 2.5, pitch: 0.92 },
  pickup: { length: 2.6, pitch: 0.95 }, taxi: { length: 2.5, pitch: 1.08 }, bus: { length: 3.5, pitch: 0.8 },
  icecream: { length: 2.7, pitch: 1.3 }, dump: { length: 2.8, pitch: 0.75 },
  fire: { length: 3, pitch: 0.85 }, ladder: { length: 3.4, pitch: 0.75 },
  ambulance: { length: 2.8, pitch: 1.05 }, excavator: { length: 2.8, pitch: 0.8 }, patrol: { length: 2.5, pitch: 1.1 }, bike: { length: 1.7, pitch: 1.4 }, crane: { length: 3.1, pitch: 0.72 },
  floatStar: { length: 2.8, pitch: 1.1 }, floatCake: { length: 2.8, pitch: 1 },
  floatDrum: { length: 2.8, pitch: 0.9 }, floatBalloon: { length: 2.8, pitch: 1.2 },
};


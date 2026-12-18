export type VehicleKind =
  | 'mini' | 'sedan' | 'van' | 'pickup' | 'taxi' | 'bus' | 'icecream'
  | 'fire' | 'ladder' | 'ambulance' | 'dump' | 'excavator' | 'crane' | 'patrol' | 'bike'
  | 'forklift' | 'trailer'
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
  forklift: { length: 2.3, pitch: 1.15 }, trailer: { length: 3.6, pitch: 0.7 },
  floatStar: { length: 2.8, pitch: 1.1 }, floatCake: { length: 2.8, pitch: 1 },
  floatDrum: { length: 2.8, pitch: 0.9 }, floatBalloon: { length: 2.8, pitch: 1.2 },
};


/** 船。長さと幅は、すれ違いと岸壁との間合いに使う */
export type ShipKind = 'cargo' | 'ferry' | 'fishing' | 'yacht' | 'tug'
  | 'fireboat' | 'fireship' | 'rescueboat' | 'rescueship' | 'craneship' | 'guardboat' | 'guardship';
export type ShipRole = 'civil' | 'service' | 'parade';
export const SHIP_SPECS: Record<ShipKind, { length: number; width: number; speed: number; pitch: number }> = {
  cargo: { length: 7.6, width: 2.5, speed: 1.7, pitch: 0.72 }, ferry: { length: 5, width: 2, speed: 2, pitch: 0.85 },
  fishing: { length: 3.2, width: 1.3, speed: 2.3, pitch: 1.25 }, yacht: { length: 2.8, width: 1.1, speed: 2, pitch: 1.4 }, tug: { length: 2.9, width: 1.5, speed: 2.1, pitch: 1.1 },
  fireboat: { length: 3.8, width: 1.5, speed: 5.2, pitch: 1.05 }, fireship: { length: 5, width: 1.9, speed: 6, pitch: 0.9 },
  rescueboat: { length: 3.4, width: 1.5, speed: 5.4, pitch: 1.2 }, rescueship: { length: 4.8, width: 1.8, speed: 6, pitch: 1 },
  craneship: { length: 5.6, width: 2.4, speed: 5, pitch: 0.75 },
  guardboat: { length: 3.5, width: 1.4, speed: 5.8, pitch: 1.15 }, guardship: { length: 5, width: 1.8, speed: 6.4, pitch: 0.95 },
};

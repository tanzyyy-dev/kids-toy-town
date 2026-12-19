export type VehicleKind =
  | 'mini' | 'sedan' | 'van' | 'pickup' | 'taxi' | 'bus' | 'icecream'
  | 'fire' | 'ladder' | 'ambulance' | 'dump' | 'excavator' | 'crane' | 'patrol' | 'bike'
  | 'forklift' | 'trailer'
  | 'airfire' | 'rescuetruck' | 'planetug' | 'lifttruck' | 'roller' | 'followme' | 'sweeper'
  | 'jeep' | 'forestfire'
  | 'floatStar' | 'floatCake' | 'floatDrum' | 'floatBalloon' | 'floatPlane' | 'floatTrain';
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
  airfire: { length: 3.7, pitch: 0.7 }, rescuetruck: { length: 3.4, pitch: 0.9 }, planetug: { length: 2.4, pitch: 0.95 }, lifttruck: { length: 3, pitch: 0.85 }, roller: { length: 2.9, pitch: 0.65 }, followme: { length: 2.4, pitch: 1.25 }, sweeper: { length: 2.8, pitch: 1 },
  jeep: { length: 2.7, pitch: 1.05 }, forestfire: { length: 3, pitch: 0.9 },
  floatStar: { length: 2.8, pitch: 1.1 }, floatCake: { length: 2.8, pitch: 1 },
  floatDrum: { length: 2.8, pitch: 0.9 }, floatBalloon: { length: 2.8, pitch: 1.2 }, floatPlane: { length: 2.8, pitch: 1.15 }, floatTrain: { length: 2.8, pitch: 0.85 },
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

/** 飛行機。長さとつばさの幅は、間合いに使う。speed は空での速さ、pitch は音の高さ */
export type AircraftKind = 'jet' | 'jumbo' | 'prop' | 'freighter' | 'stunt';
export const AIRCRAFT_SPECS: Record<AircraftKind, { length: number; span: number; speed: number; pitch: number; size: 'S' | 'L' }> = {
  jet: { length: 4.5, span: 4.1, speed: 8.6, pitch: 1.1, size: 'S' }, jumbo: { length: 5.3, span: 4.3, speed: 8.2, pitch: 0.85, size: 'L' },
  prop: { length: 3.4, span: 3.8, speed: 7.4, pitch: 1.2, size: 'S' }, freighter: { length: 4.9, span: 4.2, speed: 7.8, pitch: 0.75, size: 'L' },
  stunt: { length: 2.4, span: 2.4, speed: 13, pitch: 1.45, size: 'S' },
};

/** 列車。cars は、先頭車のまんなかから、それぞれの車両のまんなかまでの距離 */
export type TrainKind = 'passenger' | 'freight';
export const TRAIN_SPECS: Record<TrainKind, { cars: readonly number[]; speed: number; pitch: number }> = {
  passenger: { cars: [0, 3.05, 5.75, 8.45], speed: 3.5, pitch: 1 }, freight: { cars: [0, 3.05, 5.75, 8.45], speed: 3.1, pitch: 0.82 },
};
/** 線路の作業車 */
export type RailKind = 'inspector' | 'repaircar' | 'railcrane';
export const RAIL_SPECS: Record<RailKind, { length: number; pitch: number }> = { inspector: { length: 2, pitch: 1.25 }, repaircar: { length: 2.7, pitch: 1 }, railcrane: { length: 3.1, pitch: 0.8 } };

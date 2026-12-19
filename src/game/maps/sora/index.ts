import type { MapDef } from '../types';
import { AIR, DUTY, EDGES, LOTS, NODES, PEOPLE, POIS, PROPS, ROAD_SPOTS, RUNWAY, SPOTS, TRAY, TREES, WALKS } from './layout';

const all = (kind: string, ids: readonly (string | number)[]) => ids.map((i) => `${kind}|${i}`);
const PRICES = [30, 50, 70] as const;
const lot = ([x, z]: readonly [number, number]) => ({ x, z });

/** 飛行機と空港で働く車のマップ。ボスは大きな鳥の「ソラポッポ」。値段と作業の重さは、ほかのマップと同じ */
export const sora: MapDef = {
  id: 'sora',
  name: 'そらタウン',
  tray: TRAY, frame: { x: 16.6, z: 18.2, cz: 1.4 }, nodes: NODES, edges: EDGES, entries: ['wo', 'eo'], pois: POIS, props: PROPS, trees: TREES, roadSpots: ROAD_SPOTS, walks: WALKS, duty: DUTY, spots: SPOTS, air: AIR, people: PEOPLE,
  hero: 0,
  cars: [
    { kind: 'taxi', color: '#ffa94d', lane: 'n>ne' }, { kind: 'mini', color: '#ff6b6b', lane: 'c>w' }, { kind: 'van', color: '#4dabf7', lane: 'nw>n' },
    { kind: 'sedan', color: '#fff4e0', lane: 'e>c' }, { kind: 'trailer', color: '#63d2a1', lane: 'w>nw' }, { kind: 'pickup', color: '#b197fc', lane: 'n>c' },
  ],
  facilities: [
    {
      id: 'fire', name: 'くうこう しょうぼうしょ', ...lot(LOTS.fire), color: '#f2544f', hat: '#ffcf3a', call: { name: 'siren', rate: 1 }, aid: 'water', staffAt: [[-13.6, 2.5], [-9, 2.6], [-6.2, 2.6]],
      levels: [
        { price: PRICES[0], name: 'ちいさな しょうぼうしょ', units: [{ kind: 'fire', poi: 'fireA' }], staff: 1, arrival: 'しょうぼうしゃ' },
        { price: PRICES[1], name: 'くうこう しょうぼうしょ', units: [{ kind: 'airfire', poi: 'fireB' }], staff: 2, arrival: 'おおきな くうこう しょうぼうしゃ' },
        { price: PRICES[2], name: 'くうこう しょうぼうセンター', units: [], heli: { pad: [-9.2, 5.02, -1.4], color: 'red' }, staff: 3, arrival: 'しょうぼうヘリ' },
      ],
    },
    {
      id: 'rescue', name: 'そらの きゅうじょセンター', ...lot(LOTS.rescue), color: '#ff7fa8', uniform: '#ff9fbf', hat: '#ffffff', call: { name: 'siren', rate: 1.15 }, aid: 'heart', staffAt: [[3.4, -8.9], [11.6, -8.9], [7.4, -8.8]],
      levels: [
        { price: PRICES[0], name: 'ちいさな きゅうじょじょ', units: [{ kind: 'ambulance', poi: 'rescueA' }], staff: 1, arrival: 'きゅうきゅうしゃ' },
        { price: PRICES[1], name: 'そらの きゅうじょセンター', units: [{ kind: 'rescuetruck', poi: 'rescueB' }], staff: 2, arrival: 'おおきな きゅうじょしゃ' },
        { price: PRICES[2], name: 'おおきな きゅうじょきち', units: [], heli: { pad: [8.6, 5.02, -13.4], color: 'white' }, staff: 3, arrival: 'きゅうじょヘリ' },
      ],
    },
    {
      id: 'works', name: 'ひこうきの せいびきち', ...lot(LOTS.works), color: '#ffb52e', uniform: '#ff9a3d', hat: '#ffe04a', call: { name: 'engine', rate: 1 }, aid: 'star', staffAt: [[13.4, 2.6], [6.4, 2.6], [10, 2.6]],
      levels: [
        { price: PRICES[0], name: 'ちいさな せいびじょ', units: [{ kind: 'planetug', poi: 'worksA' }], staff: 1, arrival: 'ひこうきを おす くるま' },
        { price: PRICES[1], name: 'ひこうきの せいびきち', units: [{ kind: 'lifttruck', poi: 'worksB' }], staff: 2, arrival: 'せいびの リフトカー' },
        { price: PRICES[2], name: 'おおきな せいびこうじょう', units: [{ kind: 'roller', poi: 'worksC' }], staff: 3, arrival: 'かっそうろの ローラーしゃ' },
      ],
    },
    {
      id: 'control', name: 'くうこう かんりセンター', ...lot(LOTS.control), color: '#3f9ee8', uniform: '#4f9fe6', hat: '#2f4a86', call: { name: 'siren', rate: 1.25 }, aid: 'star', staffAt: [[-11.8, -8.9], [-3.2, -8.9], [-7.6, -8.8]],
      levels: [
        { price: PRICES[0], name: 'ちいさな かんりじょ', units: [{ kind: 'followme', poi: 'controlA' }], staff: 1, arrival: 'あんないしゃ' },
        { price: PRICES[1], name: 'かんせいとうの センター', units: [{ kind: 'sweeper', poi: 'controlB' }], staff: 2, arrival: 'かんせいとうと そうじしゃ' },
        { price: PRICES[2], name: 'おおきな かんせいセンター', units: [{ kind: 'patrol', poi: 'controlC' }], staff: 3, arrival: 'みまわりの パトカー' },
      ],
    },
  ],
  police: 'control',
  first: ['rescue', 'plane'],
  hub: [0, 6],
  incidents: {
    rescue: { on: 'person', person: true, icon: 'help', prank: ['rascal'], facility: 'rescue', humanWork: 4, maxPeople: 1, reward: 10, act: 'help', priority: 1 },
    stuck: { on: 'float', spots: [4, 5, 6, 7], person: true, icon: 'help', facility: 'rescue', humanWork: 10, maxPeople: 2, reward: 10, act: 'help', priority: 1 },
    facility: { on: 'facility', icon: 'wrench', facility: null, humanWork: 8, maxPeople: 3, reward: 10, act: 'hammer', priority: -2 },
    fire: { on: 'prop', props: ['terminal', 'hangar', 'house'], burns: true, icon: 'water', prank: ['rascal'], facility: 'fire', humanWork: 14, maxPeople: 3, reward: 10, act: 'bucket', priority: 3 },
    flock: { on: 'float', spots: [0, 1, 2, 3], icon: 'paw', facility: 'control', humanWork: 8, maxPeople: 2, reward: 10, act: 'guide', priority: 4 },
    plane: { on: 'plane', icon: 'plane', prank: ['peck'], facility: 'works', humanWork: 18, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    runway: { on: 'road', spots: [0, 1, 2], icon: 'wrench', prank: ['peck'], facility: 'works', humanWork: 14, maxPeople: 2, reward: 10, act: 'hammer', priority: 5 },
    building: { on: 'prop', props: ['house', 'shop', 'terminal', 'hangar', 'warehouse', 'signal', 'lamp'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 20, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    control: { on: 'prop', props: ['tower', 'radar', 'runlight', 'windsock'], icon: 'tower', prank: ['peck'], facility: 'control', humanWork: 15, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    debris: { on: 'float', spots: [0, 1, 2, 3], icon: 'hand', facility: 'control', humanWork: 10, maxPeople: 2, reward: 10, act: 'sweep', priority: 5 },
    luggage: { on: 'float', spots: [4, 5, 6, 7], icon: 'bag', prank: ['dash'], facility: 'control', humanWork: 10, maxPeople: 2, reward: 10, act: 'sweep', priority: 6 },
    taxiway: { on: 'road', spots: [3, 4], icon: 'wrench', prank: ['peck'], facility: 'works', humanWork: 14, maxPeople: 2, reward: 10, act: 'hammer', priority: 6 },
    jam: { on: 'node', icon: 'traffic', facility: 'control', humanWork: 12, maxPeople: 1, reward: 10, act: 'guide', priority: 6 },
    road: { on: 'road', spots: [5, 6, 7], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 14, maxPeople: 2, reward: 10, act: 'hammer', priority: 7 },
    tree: { on: 'prop', props: ['tree'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 10, maxPeople: 2, reward: 10, act: 'sweep', priority: 8 },
    rooftop: { on: 'roof', props: ['terminal'], person: true, icon: 'help', facility: 'rescue', humanWork: 12, maxPeople: 2, reward: 10, act: 'help', priority: 1 },
    loading: { on: 'job', icon: 'box', facility: 'control', humanWork: 60, maxPeople: 3, reward: 30, act: 'sweep', priority: 0 },
    welcome: { on: 'job', icon: 'party', facility: 'fire', humanWork: 60, maxPeople: 3, reward: 30, act: 'bucket', priority: 0 },
  },
  boss: {
    id: 'sorapoppo', name: 'ソラポッポ', voice: 'bigbird', step: 'flap', little: 'chirp', medium: 'air', speed: 3, radius: 3.1,
    enter: [34, -26], center: [0, RUNWAY], exit: [-36, -22], stand: [0, RUNWAY], rally: 's', circle: [[10, -8], [-9, -5]],
    battle: { passive: 62, minTime: 24, perSolved: 0.06, perAttack: 0.03, waves: [2, 9, 16], raids: [['fire', 'rescue', 'plane', 'luggage'], ['rooftop', 'control', 'rescue', 'road'], ['stuck', 'plane', 'rescue', 'building']],
      body: { y: 2.9, head: 6.2, r: 2.2 }, counter: { act: 'stomp', look: 'twister', color: '#d9f3ff', orbs: 2 }, finale: { weapon: 'bolt', color: '#59d8ff' } },
  },
  wreck: [
    ...all('rescue', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    ...all('plane', [1, 3]),
    ...all('runway', [0, 1, 2]),
    ...all('building', ['houseB', 'cargohall', 'hangar', 'terminalA', 'shop', 'signal-c-w', 'lamp3']),
    ...all('control', ['tower', 'radar', 'lightsB']),
    ...all('fire', ['houseA', 'terminalB', 'terminalC']),
    ...all('debris', [0, 3]),
    ...all('luggage', [4]),
    ...all('taxiway', [4]),
    ...all('road', [5, 7]),
  ],
  sessionWreck: [
    ...all('rescue', [1, 4, 6, 9]),
    ...all('plane', [1, 3]),
    ...all('runway', [0, 2]),
    ...all('building', ['houseB', 'cargohall', 'hangar', 'terminalA']),
    ...all('control', ['tower', 'radar']),
    ...all('fire', ['houseA', 'terminalC']),
    ...all('debris', [1]),
    ...all('luggage', [4]),
    ...all('road', [5]),
  ],
  jobs: [{ kind: 'welcome', at: [0, 2.5] }, { kind: 'loading', at: [-20.2, 5.2] }],
  trickle: [
    { kind: 'rescue', weight: 2 }, { kind: 'stuck', weight: 1.5 }, { kind: 'plane', weight: 2.5 }, { kind: 'fire', weight: 2 }, { kind: 'control', weight: 1.5 }, { kind: 'luggage', weight: 1.5 }, { kind: 'debris', weight: 1 },
    { kind: 'runway', weight: 0.8 }, { kind: 'taxiway', weight: 0.5 }, { kind: 'road', weight: 0.7 }, { kind: 'jam', weight: 1 }, { kind: 'building', weight: 1 }, { kind: 'flock', weight: 1.5, minLevels: 2 },
  ],
  paradeRing: ['w', 'c', 'e', 'se', 's', 'sw'],
  paradeFloats: ['floatPlane', 'floatStar', 'floatBalloon'],
  gifts: ['flags', 'balloon', 'bus', 'icecream'],
  giftCars: { bus: { kind: 'bus', color: '#3f9ee8', lane: 'w>c' }, icecream: { kind: 'icecream', color: '#eafaff', lane: 'n>ne' } },
  toys: [
    { id: 'balloon', gift: 'balloon', x: -20.6, y: 5.4, z: 5.2, r: 2, fade: 0.3, sfx: ['bell', 1.3, 0.6], fx: { kind: 'heart', x: -20.6, y: 7, z: 5.2, n: 6 } },
  ],
  tour: [0, 0, 15, 11],
  bgm: { town: 'sky', invasion: 'poppo', recovery: 'skywork', battle: 'battle', parade: 'airshow' },
  sfx: ['takeoff', 'landing', 'propeller', 'planetug', 'bigbird', 'flap', 'chirp', 'flyby', 'container', 'winch', 'bell'],
  voice: { boss: 'sora/boss', alert: 'alert/sora', reopen: 'sora/reopen', parade: 'sora/parade' },
};

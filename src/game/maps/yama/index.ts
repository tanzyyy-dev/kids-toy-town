import type { MapDef } from '../types';
import { DUTY, EDGES, ground, LOTS, NODES, PEOPLE, POIS, PROPS, RAILWAY, ROAD_SPOTS, ROPEWAY, SPOTS, TRAY, TREES, WALKS } from './layout';

const all = (kind: string, ids: readonly (string | number)[]) => ids.map((i) => `${kind}|${i}`);
const PRICES = [30, 50, 70] as const;
const lot = ([x, z]: readonly [number, number]) => ({ x, z });

/** 山の鉄道とロープウェイのマップ。ボスは大きなゴリラの「ヤマゴロン」。値段と作業の重さは、ほかのマップと同じ */
export const yama: MapDef = {
  id: 'yama',
  name: 'やまタウン',
  tray: TRAY, frame: { x: 16.6, z: 18.2, cz: 0.6 }, nodes: NODES, edges: EDGES, entries: ['wo', 'eo'], pois: POIS, props: PROPS, trees: TREES, roadSpots: ROAD_SPOTS, walks: WALKS, duty: DUTY, spots: SPOTS,
  railway: RAILWAY, ropeway: ROPEWAY, ground, people: PEOPLE,
  hero: 0,
  cars: [
    { kind: 'taxi', color: '#ffa94d', lane: 'n>ne' }, { kind: 'mini', color: '#ff6b6b', lane: 'c>e' }, { kind: 'van', color: '#4dabf7', lane: 'se>s' },
    { kind: 'sedan', color: '#fff4e0', lane: 'w>sw' }, { kind: 'trailer', color: '#63d2a1', lane: 'ne>e' }, { kind: 'pickup', color: '#b197fc', lane: 's>c' },
  ],
  facilities: [
    {
      id: 'fire', name: 'やまの しょうぼうしょ', ...lot(LOTS.fire), color: '#f2544f', hat: '#ffcf3a', call: { name: 'siren', rate: 1 }, aid: 'water', staffAt: [[-18.6, -3.2], [-16.8, -3.2], [-13.7, -3.1]],
      levels: [
        { price: PRICES[0], name: 'ちいさな しょうぼうしょ', units: [{ kind: 'fire', poi: 'fireA' }], staff: 1, arrival: 'しょうぼうしゃ' },
        { price: PRICES[1], name: 'やまの しょうぼうしょ', units: [{ kind: 'forestfire', poi: 'fireB' }], staff: 2, arrival: 'やまみちの しょうぼうしゃ' },
        { price: PRICES[2], name: 'おおきな しょうぼうセンター', units: [], heli: { pad: [-16.2, 5.02, -7], color: 'red' }, staff: 3, arrival: 'しょうぼうヘリ' },
      ],
    },
    {
      id: 'rescue', name: 'やまの きゅうじょたい', ...lot(LOTS.rescue), color: '#ff7fa8', uniform: '#ff9fbf', hat: '#ffffff', call: { name: 'siren', rate: 1.15 }, aid: 'heart', staffAt: [[6.4, -3.2], [14.4, -3.2], [10.4, -3.1]],
      levels: [
        { price: PRICES[0], name: 'ちいさな きゅうじょじょ', units: [{ kind: 'ambulance', poi: 'rescueA' }], staff: 1, arrival: 'きゅうきゅうしゃ' },
        { price: PRICES[1], name: 'やまの きゅうじょたい', units: [{ kind: 'jeep', poi: 'rescueB' }], staff: 2, arrival: 'やまみちの きゅうじょしゃ' },
        { price: PRICES[2], name: 'おおきな きゅうじょきち', units: [], heli: { pad: [11.6, 5.02, -7.9], color: 'white' }, staff: 3, arrival: 'さんがく きゅうじょヘリ' },
      ],
    },
    {
      id: 'works', name: 'やまの けんせつがいしゃ', ...lot(LOTS.works), color: '#ffb52e', uniform: '#ff9a3d', hat: '#ffe04a', call: { name: 'engine', rate: 1 }, aid: 'star', staffAt: [[-8.2, -3.2], [-0.4, -3.2], [-3.3, -3.1]],
      levels: [
        { price: PRICES[0], name: 'ちいさな けんせつじょ', units: [{ kind: 'dump', poi: 'worksA' }], staff: 1, arrival: 'ダンプカー' },
        { price: PRICES[1], name: 'やまの けんせつがいしゃ', units: [{ kind: 'excavator', poi: 'worksB' }], staff: 2, arrival: 'ショベルカー' },
        { price: PRICES[2], name: 'おおきな けんせつきち', units: [{ kind: 'crane', poi: 'worksC' }], staff: 3, arrival: 'おおきな クレーンしゃ' },
      ],
    },
    {
      id: 'railway', name: 'てつどう きち', ...lot(LOTS.railway), color: '#3f9ee8', uniform: '#4f9fe6', hat: '#2f4a86', call: { name: 'train', rate: 1.3 }, aid: 'star', staffAt: [[-5.4, 10.9], [1.6, 10.9], [-1.9, 10.8]],
      levels: [
        { price: PRICES[0], name: 'ちいさな てつどうきち', units: [], rails: [{ kind: 'inspector', bay: 0 }], staff: 1, arrival: 'ちいさな ほせんしゃ' },
        { price: PRICES[1], name: 'てつどう きち', units: [], rails: [{ kind: 'repaircar', bay: 1 }], staff: 2, arrival: 'せんろの しゅうりしゃ' },
        { price: PRICES[2], name: 'おおきな てつどうきち', units: [], rails: [{ kind: 'railcrane', bay: 2 }], staff: 3, arrival: 'てつどう クレーンしゃ' },
      ],
    },
  ],
  police: 'rescue',
  first: ['rescue', 'track'],
  hub: [13, 5],
  incidents: {
    rescue: { on: 'person', person: true, icon: 'help', prank: ['rascal'], facility: 'rescue', humanWork: 4, maxPeople: 1, reward: 10, act: 'help', priority: 1 },
    stuck: { on: 'float', spots: [5, 6, 7, 8], person: true, icon: 'help', facility: 'rescue', humanWork: 10, maxPeople: 2, reward: 10, act: 'help', priority: 1 },
    facility: { on: 'facility', icon: 'wrench', facility: null, humanWork: 8, maxPeople: 3, reward: 10, act: 'hammer', priority: -2 },
    fire: { on: 'prop', props: ['house', 'shop', 'hut'], burns: true, icon: 'water', prank: ['rascal'], facility: 'fire', humanWork: 14, maxPeople: 3, reward: 10, act: 'bucket', priority: 3 },
    track: { on: 'road', spots: [0, 1, 2], icon: 'train', prank: ['peck'], facility: 'railway', humanWork: 14, maxPeople: 2, reward: 10, act: 'hammer', priority: 4 },
    bridge: { on: 'prop', props: ['bridge'], icon: 'train', facility: 'railway', humanWork: 18, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    crossing: { on: 'prop', props: ['gate'], icon: 'train', prank: ['peck'], facility: 'railway', humanWork: 15, maxPeople: 2, reward: 10, act: 'hammer', priority: 5 },
    station: { on: 'prop', props: ['station'], icon: 'train', prank: ['peck'], facility: 'railway', humanWork: 18, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    ropeway: { on: 'prop', props: ['ropeway'], icon: 'gondola', prank: ['peck'], facility: 'works', humanWork: 18, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    rockfall: { on: 'float', spots: [0, 1, 2, 3, 4], icon: 'rock', prank: ['peck'], facility: 'works', humanWork: 10, maxPeople: 2, reward: 10, act: 'sweep', priority: 5, sfx: 'rockfall', blocks: true },
    building: { on: 'prop', props: ['house', 'shop', 'hut', 'lookout', 'signal', 'lamp'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 20, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    road: { on: 'road', spots: [3, 4, 5, 6], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 14, maxPeople: 2, reward: 10, act: 'hammer', priority: 7 },
    tree: { on: 'prop', props: ['tree'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 10, maxPeople: 2, reward: 10, act: 'sweep', priority: 8 },
    rooftop: { on: 'roof', props: ['station'], person: true, icon: 'help', facility: 'rescue', humanWork: 12, maxPeople: 2, reward: 10, act: 'help', priority: 1 },
    welcome: { on: 'job', icon: 'party', facility: 'fire', humanWork: 60, maxPeople: 3, reward: 30, act: 'bucket', priority: 0 },
    loading: { on: 'job', icon: 'box', facility: 'railway', humanWork: 60, maxPeople: 3, reward: 30, act: 'sweep', priority: 0 },
    plant: { on: 'job', icon: 'plant', facility: 'works', humanWork: 60, maxPeople: 3, reward: 30, act: 'sweep', priority: 0 },
  },
  boss: {
    id: 'yamagoron', name: 'ヤマゴロン', voice: 'gorilla', step: 'stomp', beat: 'drumming', medium: 'land', speed: 3.8, radius: 2.4,
    enter: [-15, -27], roarAt: [-15.6, -11.4], center: [-2, 3.6], exit: [-16, -28], stand: [-2, 3.6], rally: 's',
    battle: { passive: 62, minTime: 24, perSolved: 0.06, perAttack: 0.03, waves: [2, 9, 16], raids: [['fire', 'rescue', 'track', 'rockfall'], ['rooftop', 'ropeway', 'rescue', 'road'], ['stuck', 'crossing', 'rescue', 'building']],
      body: { y: 2.9, head: 6, r: 2.3 }, counter: { act: 'roar', look: 'rock', color: '#c99a6b', orbs: 3 }, finale: { weapon: 'beam', color: '#ffc02e' } },
  },
  wreck: [
    ...all('rescue', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    ...all('track', [0, 1, 2]),
    ...all('bridge', ['bridge']),
    ...all('crossing', ['gateF1', 'gateM2']),
    ...all('station', ['stationB']),
    ...all('ropeway', ['ropeway']),
    ...all('rockfall', [0, 1, 2]),
    ...all('road', [3, 5]),
    ...all('building', ['houseB', 'houseC', 'lookout', 'signal-c-w', 'lamp1']),
    ...all('tree', ['treeA', 'treeC', 'treeD']),
    ...all('fire', ['houseA', 'shop', 'hut']),
  ],
  sessionWreck: [
    ...all('rescue', [1, 4, 6, 9]),
    ...all('track', [0, 2]),
    ...all('bridge', ['bridge']),
    ...all('crossing', ['gateM2']),
    ...all('station', ['stationB']),
    ...all('ropeway', ['ropeway']),
    ...all('rockfall', [1, 2]),
    ...all('building', ['houseB', 'houseC', 'lookout']),
    ...all('fire', ['houseA', 'hut']),
    ...all('tree', ['treeA']),
    ...all('road', [3]),
  ],
  jobs: [{ kind: 'welcome', at: [10.4, 11.9] }, { kind: 'loading', at: [18.7, 14.9] }, { kind: 'plant', at: [-14.8, 17.8] }],
  trickle: [
    { kind: 'rescue', weight: 2 }, { kind: 'stuck', weight: 1.5 }, { kind: 'track', weight: 2 }, { kind: 'crossing', weight: 0.8 }, { kind: 'station', weight: 0.6 }, { kind: 'fire', weight: 2 },
    { kind: 'rockfall', weight: 1.8 }, { kind: 'ropeway', weight: 1 }, { kind: 'road', weight: 0.7 }, { kind: 'building', weight: 1 }, { kind: 'tree', weight: 0.8 },
  ],
  paradeRing: ['c', 'n', 'ne', 'e', 'se', 's'], paradeLaps: 1.5,
  paradeFloats: ['floatTrain', 'floatStar', 'floatBalloon'],
  gifts: ['flags', 'balloon', 'bus', 'icecream'],
  giftCars: { bus: { kind: 'bus', color: '#3f9ee8', lane: 'c>n' }, icecream: { kind: 'icecream', color: '#eafaff', lane: 'e>ne' } },
  toys: [
    { id: 'balloon', gift: 'balloon', x: -11.9, y: 5.4, z: 18.2, r: 2, fade: 0.3, sfx: ['bell', 1.3, 0.6], fx: { kind: 'heart', x: -11.9, y: 7, z: 18.2, n: 6 } },
  ],
  tour: [2, 0, 15, 11],
  bgm: { town: 'mountain', invasion: 'gorori', recovery: 'railwork', battle: 'battle', parade: 'railparade' },
  sfx: ['train', 'railrun', 'crossing', 'ropeway', 'rockfall', 'gorilla', 'drumming', 'stomp', 'bell'],
  voice: { boss: 'yama/boss', alert: 'alert/yama', solved: { ropeway: 'yama/ropeway' }, reopen: 'yama/reopen', parade: 'yama/parade' },
};

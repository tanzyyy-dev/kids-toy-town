import type { MapDef } from '../types';
import { EDGES, NODES, PEOPLE, POIS, PROPS, ROAD_SPOTS, SEA, TRAY, TREES, WALKS } from './layout';

const all = (kind: string, ids: readonly (string | number)[]) => ids.map((i) => `${kind}|${i}`);
const PRICES = [30, 50, 70] as const;

/** 船と港で働く車のマップ。ボスは大きなタコの「タコポン」。値段と作業の重さは、ことことタウンと同じ */
export const minato: MapDef = {
  id: 'minato',
  name: 'みなとタウン',
  tray: TRAY, frame: { x: 15.6, z: 14.6 }, nodes: NODES, edges: EDGES, entries: ['wo', 'eo'], pois: POIS, props: PROPS, trees: TREES, roadSpots: ROAD_SPOTS, walks: WALKS, sea: SEA, people: PEOPLE,
  hero: 0,
  cars: [
    { kind: 'trailer', color: '#4dabf7', lane: 'n>ne' }, { kind: 'mini', color: '#ff6b6b', lane: 'c>w' }, { kind: 'pickup', color: '#63d2a1', lane: 'nw>n' },
    { kind: 'van', color: '#ffd43b', lane: 'e>c' }, { kind: 'trailer', color: '#ff8787', lane: 'w>nw' }, { kind: 'taxi', color: '#ffa94d', lane: 'n>c' },
  ],
  facilities: [
    {
      id: 'fire', name: 'みなとの しょうぼうしょ', x: -9.2, z: 0.3, color: '#f2544f', hat: '#ffcf3a', call: { name: 'siren', rate: 1 }, aid: 'water', staffAt: [[-4.5, 2.4], [-13, 3.4], [-9, 3.6]],
      levels: [
        { price: PRICES[0], name: 'ちいさな しょうぼうしょ', units: [{ kind: 'fire', poi: 'fireA' }], staff: 1, arrival: 'しょうぼうしゃ' },
        { price: PRICES[1], name: 'みなとの しょうぼうしょ', units: [], ships: [{ kind: 'fireboat', berth: 'fireS' }], staff: 2, arrival: 'しょうぼうてい' },
        { price: PRICES[2], name: 'うみの しょうぼうセンター', units: [], ships: [{ kind: 'fireship', berth: 'fireL' }], staff: 3, arrival: 'おおきな しょうぼうてい' },
      ],
    },
    {
      id: 'rescue', name: 'うみの きゅうじょセンター', x: 0.9, z: 0.3, color: '#ff8f3d', uniform: '#ff9d4a', hat: '#ffffff', call: { name: 'siren', rate: 1.15 }, aid: 'heart', staffAt: [[-2.6, 3.4], [4.6, 3.4], [1, 3.6]],
      levels: [
        { price: PRICES[0], name: 'ちいさな きゅうじょじょ', units: [], ships: [{ kind: 'rescueboat', berth: 'rescueS' }], staff: 1, arrival: 'きゅうじょてい' },
        { price: PRICES[1], name: 'うみの きゅうじょセンター', units: [], ships: [{ kind: 'rescueship', berth: 'rescueL' }], staff: 2, arrival: 'おおきな きゅうじょてい' },
        { price: PRICES[2], name: 'おおきな きゅうじょセンター', units: [], heli: { pad: [3.4, 4.3, -0.9], color: 'white' }, staff: 3, arrival: 'きゅうじょヘリ' },
      ],
    },
    {
      id: 'works', name: 'みなとの けんせつがいしゃ', x: 7.2, z: -10.8, color: '#ffb52e', uniform: '#ff9a3d', hat: '#ffe04a', call: { name: 'engine', rate: 1 }, aid: 'star', staffAt: [[3.1, -8], [11.2, -8.1], [6.5, -7.9]],
      levels: [
        { price: PRICES[0], name: 'ちいさな こうじば', units: [{ kind: 'forklift', poi: 'worksA' }], staff: 1, arrival: 'フォークリフト' },
        { price: PRICES[1], name: 'みなとの けんせつがいしゃ', units: [{ kind: 'crane', poi: 'worksB' }], staff: 2, arrival: 'おおきな クレーンしゃ' },
        { price: PRICES[2], name: 'おおきな みなとこうじ', units: [], ships: [{ kind: 'craneship', berth: 'craneL' }], staff: 3, arrival: 'クレーンせん' },
      ],
    },
    {
      id: 'guard', name: 'みなとの けいび', x: -7.2, z: -10.8, color: '#3f7fe0', hat: '#2f4a86', call: { name: 'siren', rate: 1.25 }, aid: 'star', staffAt: [[-11, -8], [-3.3, -8], [-7.2, -7.9]],
      levels: [
        { price: PRICES[0], name: 'ちいさな けいびじょ', units: [{ kind: 'patrol', poi: 'guardA' }], staff: 1, arrival: 'けいびの くるま' },
        { price: PRICES[1], name: 'みなとの けいびしょ', units: [{ kind: 'bike', poi: 'guardB' }], ships: [{ kind: 'guardboat', berth: 'guardS' }], staff: 2, arrival: 'じゅんしてい' },
        { price: PRICES[2], name: 'みなとの けいびほんぶ', units: [], ships: [{ kind: 'guardship', berth: 'guardL' }], staff: 3, arrival: 'おおきな じゅんしてい' },
      ],
    },
  ],
  police: 'guard',
  first: ['rescue', 'container'],
  incidents: {
    rescue: { on: 'person', person: true, icon: 'help', prank: ['rascal'], facility: 'rescue', humanWork: 4, maxPeople: 1, reward: 10, act: 'help', priority: 1 },
    swim: { on: 'float', person: true, icon: 'help', facility: 'rescue', humanWork: 10, maxPeople: 2, reward: 10, act: 'rope', priority: 1 },
    facility: { on: 'facility', icon: 'wrench', facility: null, humanWork: 8, maxPeople: 3, reward: 10, act: 'hammer', priority: -2 },
    fire: { on: 'prop', props: ['house', 'warehouse', 'boat'], burns: true, icon: 'water', prank: ['rascal'], facility: 'fire', humanWork: 14, maxPeople: 3, reward: 10, act: 'bucket', priority: 3 },
    seal: { on: 'float', icon: 'paw', facility: 'guard', humanWork: 8, maxPeople: 2, reward: 10, act: 'guide', priority: 4 },
    container: { on: 'prop', props: ['container'], icon: 'wrench', prank: ['dash', 'squirt'], facility: 'works', humanWork: 18, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    boat: { on: 'prop', props: ['boat'], icon: 'anchor', prank: ['squirt'], facility: 'guard', humanWork: 14, maxPeople: 3, reward: 10, act: 'rope', priority: 5 },
    building: { on: 'prop', props: ['house', 'warehouse', 'shop', 'crane', 'signal', 'lamp'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 20, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    pier: { on: 'prop', props: ['pier'], icon: 'wrench', prank: ['squirt'], facility: 'works', humanWork: 16, maxPeople: 3, reward: 10, act: 'hammer', priority: 6 },
    debris: { on: 'float', icon: 'anchor', facility: 'guard', humanWork: 10, maxPeople: 2, reward: 10, act: 'rope', priority: 6 },
    jam: { on: 'node', icon: 'traffic', facility: 'guard', humanWork: 12, maxPeople: 1, reward: 10, act: 'guide', priority: 6 },
    road: { on: 'road', icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 14, maxPeople: 2, reward: 10, act: 'hammer', priority: 7 },
    tree: { on: 'prop', props: ['tree'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 10, maxPeople: 2, reward: 10, act: 'sweep', priority: 8 },
    rooftop: { on: 'roof', props: ['warehouse'], person: true, icon: 'help', facility: 'rescue', humanWork: 12, maxPeople: 2, reward: 10, act: 'help', priority: 1 },
    cargo: { on: 'job', icon: 'box', facility: 'works', humanWork: 60, maxPeople: 3, reward: 30, act: 'hammer', priority: 0 },
    seaclean: { on: 'job', icon: 'anchor', facility: 'guard', humanWork: 60, maxPeople: 3, reward: 30, act: 'rope', priority: 0 },
  },
  boss: {
    id: 'takopon', name: 'タコポン', voice: 'octopus', step: 'splashdown', medium: 'sea', speed: 2.4, radius: 2.9, enter: [11.4, 15.6], center: [1, 13.2], exit: [-9.5, 15.6], stand: [1, 13.2], rally: 'c',
    battle: { passive: 62, minTime: 24, perSolved: 0.06, perAttack: 0.03, waves: [2, 9, 16], raids: [['fire', 'rescue', 'container', 'debris'], ['rooftop', 'boat', 'rescue', 'road'], ['swim', 'container', 'rescue', 'pier']],
      body: { y: 2.6, head: 6, r: 2.3 }, counter: { act: 'stomp', look: 'bubble', color: '#8fdcff', orbs: 3 }, finale: { weapon: 'ball', lob: 4.5, splash: true, color: '#8fe3ff' } },
  },
  wreck: [
    ...all('rescue', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    ...all('container', ['boxA', 'boxB', 'boxC', 'boxE']),
    ...all('building', ['houseB', 'warehouseA', 'warehouseC', 'market', 'crane', 'signal-c-w', 'lamp3']),
    ...all('pier', ['pierA', 'pierB']),
    ...all('boat', ['boatA', 'boatB']),
    ...all('fire', ['houseC', 'warehouseB', 'boatC']),
    ...all('debris', [0, 3]),
    ...all('road', [0, 1, 4]),
  ],
  sessionWreck: [
    ...all('rescue', [1, 4, 6, 9]),
    ...all('container', ['boxA', 'boxB', 'boxC', 'boxD']),
    ...all('building', ['houseB', 'warehouseA', 'market', 'crane']),
    ...all('pier', ['pierA']),
    ...all('boat', ['boatB', 'boatC']),
    ...all('fire', ['warehouseB', 'houseC']),
    ...all('debris', [0]),
    ...all('road', [0, 4]),
  ],
  jobs: [{ kind: 'cargo', at: [14.4, 3.3] }, { kind: 'seaclean', at: [-0.4, 13.4] }],
  trickle: [
    { kind: 'rescue', weight: 2 }, { kind: 'swim', weight: 1.5 }, { kind: 'container', weight: 2.5 }, { kind: 'fire', weight: 2 }, { kind: 'boat', weight: 1.5 }, { kind: 'debris', weight: 1.5 },
    { kind: 'pier', weight: 1 }, { kind: 'road', weight: 1 }, { kind: 'jam', weight: 1 }, { kind: 'building', weight: 1 }, { kind: 'seal', weight: 1.5, minLevels: 2 },
  ],
  paradeRing: ['nw', 'n', 'ne', 'e', 'c', 'w'],
  paradeFloats: ['floatDrum', 'floatStar', 'floatBalloon'],
  gifts: ['flags', 'dolphins', 'bus', 'icecream'],
  giftCars: { bus: { kind: 'bus', color: '#3f9ee8', lane: 'w>c' }, icecream: { kind: 'icecream', color: '#eafaff', lane: 'n>ne' } },
  toys: [
    { id: 'lighthouse', x: 21.2, y: 3, z: 14, r: 2.2, fade: 0.35, sfx: ['bell', 1, 0.7], fx: { kind: 'star', x: 21.2, y: 7, z: 14, n: 7 } },
    { id: 'gulls', x: 20.6, y: 0.8, z: 6.3, r: 1.3, fade: 0.3, sfx: ['gull', 1.05, 0.7], fx: { kind: 'note', x: 20.6, y: 2, z: 6.3, n: 3 } },
    { id: 'dolphins', gift: 'dolphins', x: 1, y: 0.8, z: 13.6, r: 2.2, fade: 0.25, sfx: ['splashdown', 1.3, 0.6], fx: { kind: 'heart', x: 1, y: 2.4, z: 13.6, n: 5 } },
  ],
  tour: [0, 1, 15, 12],
  bgm: { town: 'port', invasion: 'tako', recovery: 'portwork', battle: 'battle', parade: 'portparade' },
  sfx: ['waves', 'shiphorn', 'shipengine', 'dock', 'winch', 'container', 'octopus', 'splashdown', 'gull', 'seal', 'bell'],
  voice: { boss: 'minato/boss', alert: 'alert/minato', depart: { ship: 'minato/ship' }, peace: 'minato/peace' },
};

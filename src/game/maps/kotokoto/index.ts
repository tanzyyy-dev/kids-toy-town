import type { MapDef } from '../types';
import { EDGES, NODES, PEOPLE, POIS, PROPS, RAIL, ROAD_SPOTS, TRAY, TREES } from './layout';

const all = (kind: string, ids: readonly (string | number)[]) => ids.map((i) => `${kind}|${i}`);
const PRICES = [30, 50, 70] as const;

/** 街と働く車のマップ。ボスは大きな怪獣の「モコドン」 */
export const kotokoto: MapDef = {
  id: 'kotokoto',
  name: 'ことことタウン',
  tray: TRAY, frame: { x: 15.6, z: 13.4 }, nodes: NODES, edges: EDGES, entries: ['wo', 'eo'], pois: POIS, props: PROPS, trees: TREES, roadSpots: ROAD_SPOTS, rail: RAIL, people: PEOPLE,
  hero: 0,
  cars: [
    { kind: 'mini', color: '#ff6b6b', lane: 'nw>n' }, { kind: 'sedan', color: '#4dabf7', lane: 'c>w' }, { kind: 'van', color: '#ffd43b', lane: 'sw>s' },
    { kind: 'taxi', color: '#ffa94d', lane: 'ne>n' }, { kind: 'pickup', color: '#63d2a1', lane: 'n>c' }, { kind: 'mini', color: '#b197fc', lane: 'se>e' },
    { kind: 'sedan', color: '#fff4e0', lane: 'e>c' }, { kind: 'van', color: '#ff9ec4', lane: 'w>nw' },
  ],
  facilities: [
    {
      id: 'fire', call: { name: 'siren', rate: 1 }, aid: 'water', name: 'しょうぼうしょ', x: -7.2, z: -5.6, color: '#f2544f', hat: '#ffcf3a', staffAt: [[-10.6, -2.9], [-4.2, -2.9], [-7.3, -2.8]],
      levels: [
        { price: PRICES[0], name: 'ちいさな しょうぼうしょ', units: [{ kind: 'fire', poi: 'fireA' }], staff: 1, arrival: 'しょうぼうしゃ' },
        { price: PRICES[1], name: 'おおきな しょうぼうしょ', units: [{ kind: 'ladder', poi: 'fireB' }], staff: 2, arrival: 'はしごしゃ' },
        { price: PRICES[2], name: 'しょうぼうセンター', units: [], heli: { pad: [-6.5, 3.8, -6.3], color: 'red' }, staff: 3, arrival: 'しょうぼうヘリ' },
      ],
    },
    {
      id: 'hospital', call: { name: 'siren', rate: 1.15 }, aid: 'heart', name: 'びょういん', x: 7.2, z: -5.6, color: '#ff8fb0', uniform: '#ffffff', hat: '#ff8fb0', staffAt: [[3.2, -2.9], [10.9, -3], [6.5, -2.7]],
      levels: [
        { price: PRICES[0], name: 'ちいさな しんりょうじょ', units: [{ kind: 'ambulance', poi: 'hospitalA' }], staff: 1, arrival: 'きゅうきゅうしゃ' },
        { price: PRICES[1], name: 'びょういん', units: [{ kind: 'ambulance', poi: 'hospitalB' }], staff: 2, arrival: 'きゅうきゅうしゃ' },
        { price: PRICES[2], name: 'きゅうきゅうセンター', units: [], heli: { pad: [9.4, 5.1, -7.4], color: 'white' }, staff: 3, arrival: 'ドクターヘリ' },
      ],
    },
    {
      id: 'works', call: { name: 'engine', rate: 1 }, aid: 'star', name: 'けんせつがいしゃ', x: 7.2, z: 5.4, color: '#ffb52e', uniform: '#ff9a3d', hat: '#ffe04a', staffAt: [[3, 8.3], [11.4, 8.2], [6, 8.5]],
      levels: [
        { price: PRICES[0], name: 'ちいさな こうじば', units: [{ kind: 'dump', poi: 'worksA' }], staff: 1, arrival: 'ダンプカー' },
        { price: PRICES[1], name: 'けんせつがいしゃ', units: [{ kind: 'excavator', poi: 'worksB' }], staff: 2, arrival: 'ショベルカー' },
        { price: PRICES[2], name: 'おおきな けんせつきち', units: [{ kind: 'crane', poi: 'worksC' }], staff: 3, arrival: 'おおきな クレーン' },
      ],
    },
    {
      id: 'police', call: { name: 'siren', rate: 1.25 }, aid: 'star', name: 'けいさつしょ', x: -7.2, z: 5.4, color: '#3f7fe0', hat: '#2f4a86', staffAt: [[-11, 8.4], [-3.2, 8.3], [-7.9, 8.6]],
      levels: [
        { price: PRICES[0], name: 'こうばん', units: [{ kind: 'patrol', poi: 'policeA' }], staff: 1, arrival: 'パトカー' },
        { price: PRICES[1], name: 'けいさつしょ', units: [{ kind: 'patrol', poi: 'policeB' }, { kind: 'bike', poi: 'policeC' }], staff: 2, arrival: 'しろバイ' },
        { price: PRICES[2], name: 'けいさつほんぶ', units: [], heli: { pad: [-9.6, 5.1, 3.9], color: 'blue' }, staff: 3, arrival: 'けいさつヘリ' },
      ],
    },
  ],
  incidents: {
    rescue: { on: 'person', person: true, icon: 'help', prank: ['rascal'], facility: 'hospital', humanWork: 4, maxPeople: 1, reward: 10, act: 'help', priority: 1 },
    facility: { on: 'facility', icon: 'wrench', facility: null, humanWork: 8, maxPeople: 3, reward: 10, act: 'hammer', priority: -2 },
    fire: { on: 'prop', props: ['house'], burns: true, icon: 'water', prank: ['rascal'], facility: 'fire', humanWork: 14, maxPeople: 3, reward: 10, act: 'bucket', priority: 3 },
    animal: { on: 'animal', icon: 'paw', facility: 'police', humanWork: 8, maxPeople: 2, reward: 10, act: 'guide', priority: 4 },
    building: { on: 'prop', props: ['house', 'shop', 'clock', 'signal', 'lamp', 'sign'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 20, maxPeople: 3, reward: 10, act: 'hammer', priority: 5 },
    jam: { on: 'node', icon: 'traffic', facility: 'police', humanWork: 12, maxPeople: 1, reward: 10, act: 'guide', priority: 6 },
    road: { on: 'road', icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 14, maxPeople: 2, reward: 10, act: 'hammer', priority: 7 },
    tree: { on: 'prop', props: ['tree'], icon: 'wrench', prank: ['dash'], facility: 'works', humanWork: 10, maxPeople: 2, reward: 10, act: 'sweep', priority: 8 },
    rooftop: { on: 'roof', props: ['house'], person: true, icon: 'help', facility: 'fire', humanWork: 12, maxPeople: 2, reward: 10, act: 'help', priority: 1 },
    plant: { on: 'job', icon: 'plant', facility: 'works', humanWork: 60, maxPeople: 3, reward: 30, act: 'sweep', priority: 0 },
    festival: { on: 'job', icon: 'party', facility: 'fire', humanWork: 60, maxPeople: 3, reward: 30, act: 'hammer', priority: 0 },
  },
  boss: {
    id: 'mokodon', name: 'モコドン', voice: 'roar', step: 'stomp', medium: 'land', speed: 5, radius: 2.7, enter: [29, 0], center: [0, 0], exit: [-29, 0], stand: [0, -11], rally: 'n',
    battle: { passive: 62, minTime: 24, perSolved: 0.06, perAttack: 0.03, waves: [2, 9, 16], raids: [['fire', 'rescue', 'tree', 'building'], ['rooftop', 'fire', 'rescue', 'road'], ['rooftop', 'building', 'rescue', 'tree']],
      body: { y: 3.1, head: 6.6, r: 2.3 }, counter: { act: 'stomp', look: 'fire', color: '#ffb04d', orbs: 2 }, finale: { color: '#ffd23f' } },
  },
  wreck: [
    ...all('rescue', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    ...all('building', ['houseN1', 'houseN3', 'houseW1', 'clock', 'bakery', 'signal-c-w', 'signal-n-ne', 'signal-s-sw', 'lamp1', 'lamp4']),
    ...all('fire', ['houseN2', 'houseW2', 'houseW3']),
    ...all('tree', ['treeA', 'treeB', 'treeD', 'treeE', 'treeF']),
    ...all('road', [0, 1, 2, 3, 4]),
  ],
  sessionWreck: [
    ...all('rescue', [1, 3, 7, 10]),
    ...all('building', ['houseN1', 'houseN3', 'houseW1', 'clock', 'bakery', 'signal-c-w', 'signal-n-ne', 'lamp4']),
    ...all('fire', ['houseN2', 'houseW2']),
    ...all('tree', ['treeA', 'treeB', 'treeE']),
    ...all('road', [0, 1, 3]),
  ],
  jobs: [{ kind: 'festival', at: [-15, -15.2] }, { kind: 'plant', at: [-17.8, -11.4] }],
  trickle: [
    { kind: 'rescue', weight: 3 }, { kind: 'tree', weight: 3 }, { kind: 'fire', weight: 2 }, { kind: 'road', weight: 2 },
    { kind: 'jam', weight: 1.5 }, { kind: 'building', weight: 1.5 }, { kind: 'animal', weight: 1.5, minLevels: 2 },
  ],
  paradeRing: ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'],
  paradeFloats: ['floatDrum', 'floatStar', 'floatCake', 'floatBalloon'],
  gifts: ['ferris', 'castle', 'bus', 'icecream'],
  giftCars: { bus: { kind: 'bus', color: '#ff7043', lane: 'w>c' }, icecream: { kind: 'icecream', color: '#fff4f8', lane: 'c>e' } },
  police: 'police', first: ['rescue', 'building'],
  toys: [
    { id: 'gas', x: 7.4, y: 1.8, z: 14.4, r: 2.6, fade: 1.2, sfx: ['coin', 0.8, 0.5], fx: { kind: 'star', x: 7.4, y: 3.6, z: 14, n: 4 } },
    { id: 'ducks', x: 17.3, y: 0.3, z: 9.1, r: 2, fade: 0.7, sfx: ['duck', 1.1, 1], fx: { kind: 'note', x: 17.3, y: 1, z: 9.1, n: 3 } },
    { id: 'fountain', x: -8.2, y: 0.8, z: 15.4, r: 1.4, fade: 0.3, sfx: ['splash', 1.2, 0.5] },
    { id: 'play', x: -4.9, y: 1, z: 15.6, r: 1.8, fade: 0.8, sfx: ['tap', 1.2, 1], fx: { kind: 'star', x: -4.9, y: 2.4, z: 15.6, n: 5 } },
    { id: 'ferris', gift: 'ferris', x: -15.6, y: 4, z: 15, r: 2.8, fade: 0.2, sfx: ['powerup', 1.15, 0.45], fx: { kind: 'note', x: -15.6, y: 7, z: 15, n: 5 } },
  ],
  tour: [0, 0, 13, 10],
  bgm: { town: 'town', invasion: 'invasion', recovery: 'recovery', battle: 'battle', parade: 'parade' },
  sfx: ['train', 'duck'],
  voice: { boss: 'kotokoto/boss', alert: 'alert/kotokoto', depart: { fire: 'kotokoto/fire' }, peace: 'kotokoto/peace' },
};

import type { Motion } from '../game/physics';

export type WorldId = 'piliers' | 'sira' | 'coran';
export type IslandId = 'shahada' | 'salat' | 'zakat' | 'sawm' | 'hajj'
  | 'makkah' | 'hira' | 'hijra' | 'madina' | 'rahma'
  | 'revelation' | 'sourates' | 'recits' | 'signes' | 'lecture';
/** Végétation, chemin et particules d'une île. */
export type Biome = 'garden' | 'court' | 'souk' | 'night' | 'desert' | 'rock' | 'oasis' | 'roses' | 'meadow';
/** Grands décors inaccessibles autour d'une île. */
export type SceneId = 'waterfalls' | 'mosque' | 'souk' | 'nightIsles' | 'camps'
  | 'flocks' | 'mountain' | 'dunes' | 'oasis' | 'roses' | 'stars' | 'library' | 'ark' | 'hives' | 'school';
export type PropType = 'arch' | 'tree' | 'palm' | 'bush' | 'fountain' | 'stall' | 'granary' | 'lantern' | 'tent' | 'box'
  | 'well' | 'bench' | 'pots' | 'crate' | 'meal' | 'camel' | 'sheep' | 'rock' | 'shelf' | 'desk' | 'hive';

/** Coordonnées locales : le parcours avance vers -Z, `y` est le dessus de la plateforme. */
export interface PlatformDef { x: number; y: number; z: number; w: number; d: number; motion?: Motion }
export interface PropDef { type: PropType; x: number; z: number; end?: boolean; rot?: number }
export type ItemType = 'seeds' | 'jug' | 'cat' | 'dates' | 'bag' | 'lamb' | 'lamp' | 'bread' | 'sapling' | 'scope' | 'quill' | 'net' | 'flowers' | 'glasses';
/** Villageois posé sur le terrain de départ, et objets à lui rapporter. */
export interface QuestDef { x: number; z: number; robe: number; hat: number; style: 'cap' | 'turban' | 'scarf'; item: ItemType; items: [number, number, number][] }
export interface SkyDef { top: number; bottom: number; sun: number; sunPower: number; ambient: number; night: number }
export interface IslandDef {
  id: IslandId;
  biome: Biome;
  scene: SceneId;
  /** Fréquence des chants d'oiseaux. */
  birds: number;
  ground: number;
  platform: number;
  accent: number;
  sky: SkyDef;
  /** Hauteur du terrain d'arrivée, qui devient la base de l'île suivante. */
  endY: number;
  platforms: PlatformDef[];
  stars: [number, number, number][];
  coins?: [number, number, number][];
  quest: QuestDef;
  props: PropDef[];
}

export const PILLARS: IslandDef[] = [
  {
    id: 'shahada', biome: 'garden', scene: 'waterfalls', birds: 1.6, ground: 0x86cf5f, platform: 0xfff0cf, accent: 0x18b39b, endY: 0,
    sky: { top: 0x3fa9f0, bottom: 0xd9f3fb, sun: 0xfff1d6, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: 0, y: 0, z: -15, w: 5, d: 3.5 },
      { x: 1.5, y: 0.5, z: -20, w: 4, d: 3 },
      { x: -1, y: 1, z: -25, w: 4, d: 3 },
      { x: 0, y: 0.5, z: -30, w: 4, d: 3 },
    ],
    stars: [[0, 0, -8], [0, 0, -15], [1.5, 0.5, -20], [-1, 1, -25], [0, 0.5, -30], [-5, 0, -38]],
    quest: { x: 3.2, z: -5, robe: 0xc2572b, hat: 0xf6ead0, style: 'scarf', item: 'seeds', items: [[-3.5, 0, -6.5], [5.8, 0, -10.8], [-5.8, 0, -11]] },
    props: [
      { type: 'well', x: 4.7, z: -40.6, end: true },
      { type: 'arch', x: 0, z: -10 }, { type: 'tree', x: -5, z: -3 }, { type: 'tree', x: 5.2, z: -6 },
      { type: 'bush', x: -5.5, z: -8 }, { type: 'bush', x: 4.6, z: -2 }, { type: 'tree', x: 5, z: -37, end: true },
      { type: 'bush', x: -5.5, z: -41, end: true },
    ],
  },
  {
    id: 'salat', biome: 'court', scene: 'mosque', birds: 1, ground: 0x8fd39a, platform: 0xf3ead6, accent: 0x3b8df0, endY: 4.5,
    sky: { top: 0x2f9bf0, bottom: 0xcfeffc, sun: 0xffffff, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: 0, y: 0.9, z: -14.8, w: 4, d: 2.6 },
      { x: -1.5, y: 1.8, z: -19, w: 4, d: 2.6 },
      { x: 1.5, y: 2.7, z: -23.2, w: 4, d: 2.6 },
      { x: -1.5, y: 3.6, z: -27.4, w: 4, d: 2.6 },
      { x: 0, y: 4.5, z: -31.4, w: 4, d: 2.6 },
    ],
    stars: [[0, 0.9, -14.8], [-1.5, 1.8, -19], [1.5, 2.7, -23.2], [-1.5, 3.6, -27.4], [0, 4.5, -31.4], [5, 0, -9]],
    quest: { x: 3.4, z: -5, robe: 0x5b6fa8, hat: 0xffffff, style: 'cap', item: 'jug', items: [[-4, 0, -9]] },
    props: [
      { type: 'bench', x: 5.7, z: -7.4 }, { type: 'pots', x: -5.9, z: -10.8 },
      { type: 'fountain', x: -4, z: -6 }, { type: 'palm', x: 5.4, z: -3 }, { type: 'bush', x: 5.5, z: -11 },
      { type: 'palm', x: -5.4, z: -37, end: true }, { type: 'palm', x: 5.4, z: -37, end: true },
    ],
  },
  {
    id: 'zakat', biome: 'souk', scene: 'souk', birds: 0.5, ground: 0xf2c987, platform: 0xe0a062, accent: 0xf0703c, endY: 0,
    sky: { top: 0xff9a6b, bottom: 0xffe3b0, sun: 0xffd9a0, sunPower: 1.95, ambient: 0.35, night: 0 },
    platforms: [
      { x: -2, y: 0.8, z: -15, w: 3, d: 3 },
      { x: 1, y: 1.6, z: -20, w: 3, d: 3 },
      { x: 3, y: 0.8, z: -25, w: 3, d: 3 },
      { x: 0, y: 1.6, z: -29.8, w: 3, d: 2.6 },
    ],
    stars: [[-5.5, 0, -10], [-2, 1.6, -15], [1, 2.4, -20], [3, 1.6, -25], [0, 2.4, -29.8], [5.5, 0, -36]],
    coins: [[0, 0, -4], [0, 0, -9], [-2, 0.8, -15], [1, 1.6, -20], [3, 0.8, -25], [0, 1.6, -29.8]],
    quest: { x: -3.2, z: -8.5, robe: 0x7a4a8c, hat: 0xf2b134, style: 'scarf', item: 'cat', items: [[5.4, 0, -11.2]] },
    props: [
      { type: 'crate', x: -5.8, z: -7.8 }, { type: 'pots', x: 5.6, z: -40.4, end: true },
      { type: 'stall', x: -5, z: -5, rot: 1.57 }, { type: 'stall', x: 5, z: -4, rot: -1.57 }, { type: 'granary', x: 5, z: -9 },
      { type: 'palm', x: -5.7, z: -1.5 }, { type: 'box', x: 3, z: -40, end: true },
      { type: 'granary', x: -5, z: -39, end: true }, { type: 'palm', x: -5.5, z: -36, end: true },
    ],
  },
  {
    id: 'sawm', biome: 'night', scene: 'nightIsles', birds: 0, ground: 0x4c87a3, platform: 0xa79df0, accent: 0xf2b134, endY: 0.5,
    sky: { top: 0x141c5c, bottom: 0x6a5cc0, sun: 0xb9c8ff, sunPower: 1.5, ambient: 0.7, night: 1 },
    platforms: [
      { x: 0, y: 0, z: -15, w: 3, d: 3 },
      { x: 0, y: 0, z: -20.5, w: 3.5, d: 3, motion: { amp: 3, period: 6, phase: 0 } },
      { x: 0, y: 0.5, z: -25.5, w: 3, d: 3 },
      { x: 0, y: 0.5, z: -30, w: 3.5, d: 3, motion: { amp: 3, period: 5, phase: 0.5 } },
    ],
    stars: [[0, 0, -6], [0, 0, -15], [3, 0, -20.5], [0, 0.5, -25.5], [-3, 0.5, -30], [5, 0.5, -38]],
    quest: { x: -3.6, z: -6.5, robe: 0xe8743b, hat: 0xf6ead0, style: 'turban', item: 'dates', items: [[5.6, 0, -3], [5, 0, -11], [-5.6, 0, -10.6]] },
    props: [
      { type: 'meal', x: -5.2, z: -3 },
      { type: 'lantern', x: -3, z: -3 }, { type: 'lantern', x: 3, z: -3 }, { type: 'lantern', x: -3, z: -10 },
      { type: 'lantern', x: 3, z: -10 }, { type: 'palm', x: -5.6, z: -6 }, { type: 'palm', x: 5.6, z: -7 },
      { type: 'lantern', x: -3.5, z: -36, end: true }, { type: 'lantern', x: 3.5, z: -36, end: true },
    ],
  },
  {
    id: 'hajj', biome: 'desert', scene: 'camps', birds: 0.35, ground: 0xf6d9a0, platform: 0xf1e3c4, accent: 0xc98346, endY: 1.6,
    sky: { top: 0x6cb8f2, bottom: 0xffe6bf, sun: 0xffe4b8, sunPower: 2, ambient: 0.35, night: 0 },
    platforms: [
      { x: 0, y: 0.8, z: -14.8, w: 2.6, d: 2.6 },
      { x: 2.5, y: 1.6, z: -18.9, w: 2.6, d: 2.6 },
      { x: 0, y: 1.6, z: -23.6, w: 3, d: 2.8, motion: { amp: 2.5, period: 5, phase: 0 } },
      { x: -2, y: 2.4, z: -28.2, w: 2.6, d: 2.6 },
      { x: 0, y: 1.6, z: -31.9, w: 2.6, d: 2.4 },
    ],
    stars: [[0, 0.8, -14.8], [2.5, 1.6, -18.9], [0, 1.6, -23.6], [-2, 2.4, -28.2], [0, 1.6, -31.9], [5.5, 1.6, -40]],
    quest: { x: 3.2, z: -8, robe: 0xf7f3ea, hat: 0xd9b26f, style: 'turban', item: 'bag', items: [[0.8, 0.8, -14.8]] },
    props: [
      { type: 'camel', x: 5.7, z: -7.2, rot: 3.14 }, { type: 'camel', x: 4.6, z: -37, rot: -0.4, end: true },
      { type: 'tent', x: -4.8, z: -4 }, { type: 'tent', x: 4.8, z: -4 }, { type: 'tent', x: -4.8, z: -9 },
      { type: 'palm', x: 5.6, z: -10 }, { type: 'tent', x: -4.8, z: -38, end: true },
    ],
  },
];

import type { IslandDef } from './islands';

/** « La vie du Prophète ﷺ » : uniquement des lieux et des paysages, jamais de personnage historique. */
export const SIRA: IslandDef[] = [
  {
    id: 'makkah', biome: 'desert', scene: 'flocks', birds: 0.6, ground: 0xf3cf94, platform: 0xfbe6bf, accent: 0xd9803f, endY: 1,
    sky: { top: 0x55b4f2, bottom: 0xffe9c4, sun: 0xffecc8, sunPower: 2, ambient: 0.35, night: 0 },
    platforms: [
      { x: -1.5, y: 0.4, z: -15, w: 4, d: 3 },
      { x: 1.2, y: 0.9, z: -19.8, w: 3.6, d: 3 },
      { x: -0.8, y: 1.4, z: -24.8, w: 3.6, d: 3 },
      { x: 0.8, y: 1, z: -30, w: 4, d: 3 },
    ],
    stars: [[-1.5, 0.4, -15], [1.2, 0.9, -19.8], [-0.8, 1.4, -24.8], [0.8, 1, -30], [-5.8, 0, -10.8], [5.6, 1, -41]],
    quest: { x: 3.2, z: -5, robe: 0x2f8f83, hat: 0xffd9a0, style: 'scarf', item: 'lamb', items: [[5.9, 0, -11], [-5.6, 1, -41.2]] },
    props: [
      { type: 'tent', x: -4.8, z: -4 }, { type: 'sheep', x: 5.4, z: -3, rot: -0.8 }, { type: 'sheep', x: 4.8, z: -8, rot: 2.2 }, { type: 'sheep', x: -4.2, z: -8.4, rot: 0.6 },
      { type: 'rock', x: -5.7, z: -7 }, { type: 'palm', x: 5.7, z: -6.2 },
      { type: 'rock', x: 5.4, z: -36.4, end: true }, { type: 'sheep', x: -4.4, z: -37.5, rot: 1.2, end: true }, { type: 'well', x: 4.4, z: -39, end: true },
    ],
  },
  {
    id: 'hira', biome: 'rock', scene: 'mountain', birds: 0, ground: 0x7d78b4, platform: 0xc9c2ea, accent: 0xffc65c, endY: 5.2,
    sky: { top: 0x1b1f66, bottom: 0x7d6fd0, sun: 0xc8d2ff, sunPower: 1.6, ambient: 0.75, night: 1 },
    platforms: [
      { x: 0, y: 0.9, z: -14.6, w: 3.6, d: 2.6 },
      { x: 2, y: 1.8, z: -18.6, w: 3.2, d: 2.6 },
      { x: 0, y: 2.7, z: -22.6, w: 3.2, d: 2.6 },
      { x: -2, y: 3.6, z: -26.6, w: 3.2, d: 2.6 },
      { x: 0, y: 4.5, z: -30.8, w: 3.6, d: 2.8 },
    ],
    stars: [[0, 0.9, -14.6], [2, 1.8, -18.6], [0, 2.7, -22.6], [-2, 3.6, -26.6], [0, 4.5, -30.8], [5.4, 0, -10.6]],
    quest: { x: -3.2, z: -5.5, robe: 0x4b6fc4, hat: 0xffffff, style: 'cap', item: 'lamp', items: [[5.8, 0, -3], [-5.8, 0, -10.8], [5.6, 5.2, -41]] },
    props: [
      { type: 'rock', x: 5, z: -6.4 }, { type: 'rock', x: -5.6, z: -3 }, { type: 'lantern', x: 3, z: -10 }, { type: 'lantern', x: -3, z: -10 },
      { type: 'rock', x: -5, z: -38, end: true }, { type: 'lantern', x: 3.5, z: -36, end: true }, { type: 'lantern', x: -3.5, z: -36, end: true }, { type: 'rock', x: 4.8, z: -38.4, end: true },
    ],
  },
  {
    id: 'hijra', biome: 'souk', scene: 'dunes', birds: 0.2, ground: 0xf5bf7c, platform: 0xf0b676, accent: 0xc2553a, endY: -4,
    sky: { top: 0xff8f70, bottom: 0xffdca8, sun: 0xffd09a, sunPower: 1.95, ambient: 0.35, night: 0 },
    platforms: [
      { x: 0, y: -0.6, z: -15, w: 3, d: 3 },
      { x: -2.2, y: -1.3, z: -20, w: 3, d: 3 },
      { x: 0.4, y: -2, z: -25, w: 3.2, d: 3, motion: { amp: 2.4, period: 5.5, phase: 0 } },
      { x: 0, y: -3, z: -30, w: 3.2, d: 3 },
    ],
    stars: [[0, -0.6, -15], [-2.2, -1.3, -20], [0.4, -2, -25], [0, -3, -30], [5.6, 0, -10.8], [-5.6, -4, -41]],
    quest: { x: 3.2, z: -7.4, robe: 0x7a4a8c, hat: 0xf6ead0, style: 'turban', item: 'jug', items: [[-5.6, 0, -10.6], [5.6, -4, -41]] },
    props: [
      { type: 'camel', x: 5.4, z: -5.4, rot: 3.6 }, { type: 'rock', x: -5.4, z: -3 }, { type: 'palm', x: -5.6, z: -6.6 }, { type: 'rock', x: 5.6, z: -1.6 },
      { type: 'camel', x: -4.6, z: -37, rot: 0.5, end: true }, { type: 'palm', x: 5.4, z: -36.4, end: true }, { type: 'rock', x: -5.8, z: -35, end: true },
    ],
  },
  {
    id: 'madina', biome: 'oasis', scene: 'oasis', birds: 1.2, ground: 0xb9d873, platform: 0xe9cf9e, accent: 0x2f9e6b, endY: 0,
    sky: { top: 0x3fa9f0, bottom: 0xe4f6ea, sun: 0xfff1d6, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: 2, y: 0.6, z: -15, w: 3.2, d: 3 },
      { x: -0.8, y: 1.2, z: -20, w: 3, d: 3 },
      { x: -2.4, y: 0.6, z: -25, w: 3, d: 3 },
      { x: 0, y: 0.6, z: -30, w: 3.6, d: 3 },
    ],
    stars: [[2, 0.6, -15], [-0.8, 1.2, -20], [-2.4, 0.6, -25], [0, 0.6, -30], [-5.8, 0, -2], [5.6, 0, -41]],
    quest: { x: -3.2, z: -5, robe: 0xd9674f, hat: 0xffe3c0, style: 'scarf', item: 'bread', items: [[5.8, 0, -10.8], [-5.8, 0, -10.8], [-5.6, 0, -41]] },
    props: [
      { type: 'palm', x: 5.4, z: -3 }, { type: 'well', x: 4.6, z: -7.4 }, { type: 'palm', x: -5.6, z: -7.6 }, { type: 'crate', x: -5.6, z: -4.6 },
      { type: 'palm', x: -5.4, z: -36.4, end: true }, { type: 'palm', x: 5.4, z: -36.4, end: true }, { type: 'pots', x: -4.4, z: -40, end: true }, { type: 'bench', x: 5.6, z: -38.6, end: true },
    ],
  },
  {
    id: 'rahma', biome: 'roses', scene: 'roses', birds: 1.6, ground: 0x93d66b, platform: 0xfff1e2, accent: 0xef6f8f, endY: 1.2,
    sky: { top: 0x5bb0f5, bottom: 0xffe3ea, sun: 0xfff0e0, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: 0, y: 0.5, z: -14.8, w: 3.2, d: 2.8 },
      { x: 0, y: 0.9, z: -19.6, w: 3.4, d: 2.8, motion: { amp: 2.4, period: 6, phase: 0 } },
      { x: 1.6, y: 1.5, z: -24.4, w: 3, d: 2.8 },
      { x: 0, y: 1.2, z: -29.4, w: 3.4, d: 2.8, motion: { amp: 2.2, period: 5.4, phase: 0.5 } },
    ],
    stars: [[0, 0.5, -14.8], [0, 0.9, -19.6], [1.6, 1.5, -24.4], [0, 1.2, -29.4], [5.8, 0, -11], [-5.6, 1.2, -41]],
    quest: { x: 3.4, z: -5, robe: 0x5b6fa8, hat: 0xf2b134, style: 'cap', item: 'sapling', items: [[-5.8, 0, -10.8], [5.8, 0, -1.6], [5.6, 1.2, -41]] },
    props: [
      { type: 'fountain', x: -4, z: -5.4 }, { type: 'bush', x: 5.6, z: -6.6 }, { type: 'tree', x: -5.6, z: -1.6 }, { type: 'bush', x: -5.4, z: -8.8 }, { type: 'bush', x: 4.4, z: -9 },
      { type: 'tree', x: 5, z: -37, end: true }, { type: 'bush', x: -5.4, z: -38, end: true }, { type: 'bench', x: -5.6, z: -35.6, end: true },
    ],
  },
];

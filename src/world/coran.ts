import type { IslandDef } from './islands';

/** « Le Coran » : des lieux de savoir et de nature. Aucun verset ni livre sacré à terre ou à ramasser. */
export const QURAN: IslandDef[] = [
  {
    id: 'revelation', biome: 'night', scene: 'stars', birds: 0, ground: 0x4a7fb0, platform: 0xb9c4ff, accent: 0xffd166, endY: 0.8,
    sky: { top: 0x10185a, bottom: 0x5866c8, sun: 0xc4d4ff, sunPower: 1.6, ambient: 0.75, night: 1 },
    platforms: [
      { x: 0, y: 0.3, z: -15, w: 3.4, d: 3 },
      { x: -2, y: 0.9, z: -19.8, w: 3.2, d: 3 },
      { x: 0.8, y: 1.4, z: -24.8, w: 3, d: 3 },
      { x: 0, y: 0.9, z: -30, w: 3.4, d: 3 },
    ],
    stars: [[0, 0.3, -15], [-2, 0.9, -19.8], [0.8, 1.4, -24.8], [0, 0.9, -30], [-5.8, 0, -11], [5.6, 0.8, -41]],
    quest: { x: 3.4, z: -6.4, robe: 0x7a4a8c, hat: 0xffe3a8, style: 'scarf', item: 'scope', items: [[-5.6, 0.8, -41]] },
    props: [
      { type: 'lantern', x: -3, z: -3 }, { type: 'lantern', x: 3, z: -3 }, { type: 'lantern', x: -3, z: -10 }, { type: 'lantern', x: 3, z: -10 },
      { type: 'desk', x: 5.4, z: -8 }, { type: 'palm', x: -5.6, z: -6.4 }, { type: 'bench', x: -5.8, z: -3 },
      { type: 'lantern', x: -3.5, z: -36, end: true }, { type: 'lantern', x: 3.5, z: -36, end: true }, { type: 'palm', x: 5.6, z: -37.6, end: true },
    ],
  },
  {
    id: 'sourates', biome: 'court', scene: 'library', birds: 0.8, ground: 0x7fd6b4, platform: 0xfff4dc, accent: 0x0f9f9a, endY: 4,
    sky: { top: 0x35a4ee, bottom: 0xdaf5f2, sun: 0xffffff, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: 1.5, y: 0.8, z: -14.6, w: 3.8, d: 2.6 },
      { x: -1.2, y: 1.6, z: -18.7, w: 3.8, d: 2.6 },
      { x: 1.2, y: 2.4, z: -22.8, w: 3.8, d: 2.6 },
      { x: -1.2, y: 3.2, z: -27, w: 3.8, d: 2.6 },
      { x: 0, y: 3.7, z: -31.2, w: 3.8, d: 2.6 },
    ],
    stars: [[1.5, 0.8, -14.6], [-1.2, 1.6, -18.7], [1.2, 2.4, -22.8], [-1.2, 3.2, -27], [0, 3.7, -31.2], [5.8, 0, -11]],
    quest: { x: -3.4, z: -6, robe: 0x2f7a68, hat: 0xffffff, style: 'cap', item: 'quill', items: [[-5.8, 0, -11], [5.8, 0, -4.6], [5.6, 4, -41]] },
    props: [
      { type: 'shelf', x: -5.4, z: -3, rot: 1.57 }, { type: 'desk', x: -5.6, z: -7.4 }, { type: 'shelf', x: 5.8, z: -8.4 }, { type: 'palm', x: 5.6, z: -2 },
      { type: 'shelf', x: -5, z: -37, end: true }, { type: 'pots', x: 5.6, z: -36.6, end: true }, { type: 'bush', x: -5.4, z: -40.6, end: true },
    ],
  },
  {
    id: 'recits', biome: 'oasis', scene: 'ark', birds: 0.7, ground: 0xe9dc8f, platform: 0xc99a66, accent: 0x2f7fd0, endY: -2,
    sky: { top: 0x3b9be8, bottom: 0xc8eef8, sun: 0xfff6e0, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: 0, y: 0, z: -15, w: 3.2, d: 3 },
      { x: 0, y: -0.4, z: -20.3, w: 3.6, d: 3, motion: { amp: 2.6, period: 6, phase: 0 } },
      { x: 0, y: -1, z: -25.4, w: 3, d: 3 },
      { x: 0, y: -1.5, z: -30.2, w: 3.6, d: 3, motion: { amp: 2.6, period: 5.4, phase: 0.5 } },
    ],
    stars: [[0, 0, -15], [0, -0.4, -20.3], [0, -1, -25.4], [0, -1.5, -30.2], [-5.8, 0, -11], [5.6, -2, -41]],
    quest: { x: 3.4, z: -5, robe: 0xe8743b, hat: 0xd6f0ff, style: 'scarf', item: 'net', items: [[5.8, 0, -11], [-5.8, 0, -3], [-5.6, -2, -41]] },
    props: [
      { type: 'palm', x: 5.6, z: -2 }, { type: 'crate', x: 5.6, z: -7.4 }, { type: 'rock', x: -5.4, z: -7 }, { type: 'pots', x: -4.6, z: -9.4 },
      { type: 'palm', x: -5.6, z: -37, end: true }, { type: 'rock', x: 5.2, z: -36.6, end: true }, { type: 'bench', x: 5.8, z: -39, end: true },
    ],
  },
  {
    id: 'signes', biome: 'meadow', scene: 'hives', birds: 1.8, ground: 0x9ddc58, platform: 0xffe7a0, accent: 0xf2a51f, endY: 1.5,
    sky: { top: 0x3aa6f2, bottom: 0xe2f8ee, sun: 0xfff3d0, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: -2, y: 0.7, z: -15, w: 3.2, d: 3 },
      { x: 0.8, y: 1.3, z: -19.8, w: 3, d: 3 },
      { x: 2.4, y: 2, z: -24.6, w: 3, d: 3 },
      { x: 0, y: 1.7, z: -29.8, w: 3.2, d: 3 },
    ],
    stars: [[-2, 0.7, -15], [0.8, 1.3, -19.8], [2.4, 2, -24.6], [0, 1.7, -29.8], [5.8, 0, -11], [-5.6, 1.5, -41]],
    quest: { x: 3.4, z: -7.6, robe: 0xf6f1e4, hat: 0xffd34d, style: 'turban', item: 'flowers', items: [[-5.8, 0, -11], [-5.8, 0, -1.6], [5.6, 1.5, -41]] },
    props: [
      { type: 'hive', x: 5.4, z: -4 }, { type: 'hive', x: 5.6, z: -8.4 }, { type: 'tree', x: -5.2, z: -6 }, { type: 'bush', x: 4.6, z: -1.8 },
      { type: 'hive', x: -5, z: -37, end: true }, { type: 'tree', x: 5, z: -36.6, end: true }, { type: 'bush', x: 5.6, z: -39, end: true },
    ],
  },
  {
    id: 'lecture', biome: 'garden', scene: 'school', birds: 1.2, ground: 0x83d487, platform: 0xfdeee0, accent: 0x7b6fe0, endY: 2,
    sky: { top: 0x6fa8f7, bottom: 0xffe9d6, sun: 0xffeed0, sunPower: 2.05, ambient: 0.35, night: 0 },
    platforms: [
      { x: 0, y: 0.8, z: -14.8, w: 3, d: 2.8 },
      { x: -2, y: 1.5, z: -19.2, w: 3, d: 2.8 },
      { x: 0, y: 2, z: -24, w: 3.2, d: 2.8, motion: { amp: 2.2, period: 5.2, phase: 0 } },
      { x: 1.4, y: 2.6, z: -28.8, w: 3, d: 2.8 },
    ],
    stars: [[0, 0.8, -14.8], [-2, 1.5, -19.2], [0, 2, -24], [1.4, 2.6, -28.8], [-5.8, 0, -1.6], [5.6, 2, -41]],
    quest: { x: 3.4, z: -5.4, robe: 0x9a5fb8, hat: 0xf4e4ff, style: 'scarf', item: 'glasses', items: [[-5.7, 0, -10.8]] },
    props: [
      { type: 'fountain', x: -4, z: -5.4 }, { type: 'bench', x: 5.6, z: -5 }, { type: 'shelf', x: 5.4, z: -8.6 }, { type: 'bush', x: -4.4, z: -9.4 }, { type: 'tree', x: 5.2, z: -2 },
      { type: 'desk', x: -4.8, z: -38, end: true }, { type: 'desk', x: 4.8, z: -38, end: true }, { type: 'tree', x: -5.2, z: -35.6, end: true },
    ],
  },
];

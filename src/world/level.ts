// Transforme les données des îles en niveau jouable (positions monde). Aucun rendu ici.
import { makeSolid, type Solid, type Vec3 } from '../game/physics';
import type { IslandDef, PropDef, PropType, WorldId } from './islands';
import { WORLDS } from './worlds';

export type Difficulty = 'easy' | 'normal';

export const PITCH = 54;
export const GROUND_W = 14;
export const GROUND_D = 12;
export const GATE_Z = -43;
export const BRIDGE_Z = -50;
export const VIEW_Z = -59;
export const COINS_NEEDED = 3;

export interface Pickup { id: string; island: number; pos: Vec3 }
export interface PlacedProp extends PropDef { pos: Vec3 }
export interface LevelIsland {
  def: IslandDef;
  index: number;
  z: number;
  y: number;
  endY: number;
  start: Solid;
  end: Solid;
  platforms: Solid[];
  gate: Solid;
  bridge: Solid;
  props: PlacedProp[];
  npc: Vec3;
  spawn: Vec3;
  endSpawn: Vec3;
}
export interface Level { world: WorldId; islands: LevelIsland[]; solids: Solid[]; stars: Pickup[]; coins: Pickup[]; items: Pickup[]; view: Solid }

const COLLIDERS: Partial<Record<PropType, [number, number, number]>> = {
  tree: [0.6, 3, 0.6], palm: [0.5, 4, 0.5], fountain: [3, 0.8, 3], stall: [2.2, 2.4, 2.2], granary: [2.2, 3, 2.2],
  lantern: [0.4, 2.2, 0.4], tent: [2.8, 2, 2.8], box: [1, 1, 1],
  well: [1.6, 1, 1.6], bench: [0.5, 0.5, 1.6], pots: [1, 0.6, 0.8], crate: [0.9, 0.7, 0.9], camel: [1.1, 1.8, 2.2],
  sheep: [0.8, 0.8, 1.1], rock: [1.5, 1, 1.4], shelf: [2, 2.2, 0.7], desk: [1.3, 0.6, 0.8], hive: [0.8, 1.2, 0.8],
};

export function buildLevel(difficulty: Difficulty, world: WorldId = 'piliers'): Level {
  const easy = difficulty === 'easy';
  const grow = easy ? 0.8 : 0;
  const level: Level = { world, islands: [], solids: [], stars: [], coins: [], items: [], view: null! };
  let y = 0;
  WORLDS[world].forEach((def, index) => {
    const z = -index * PITCH;
    const endY = y + def.endY;
    const start = makeSolid(0, y, z - 6, GROUND_W, 2, GROUND_D);
    const end = makeSolid(0, endY, z - 40, GROUND_W, 2, GROUND_D);
    const platforms = def.platforms.map((p) => makeSolid(p.x, y + p.y, z + p.z, p.w + grow, 0.6, p.d + grow,
      p.motion && { ...p.motion, amp: p.motion.amp * (easy ? 0.6 : 1), period: p.motion.period * (easy ? 1.4 : 1) }));
    // Plus large que l'île : impossible de contourner la porte en sautant.
    const gate = makeSolid(0, endY + 10, z + GATE_Z, 26, 12, 0.8);
    const bridge = makeSolid(0, endY, z + BRIDGE_Z, 4, 0.5, 8);
    bridge.enabled = false;
    const props = def.props.map((p) => ({ ...p, pos: { x: p.x, y: p.end ? endY : y, z: z + p.z } }));
    const colliders: Solid[] = [];
    for (const p of props) {
      if (p.type === 'arch') {
        for (const side of [-2.6, 2.6]) colliders.push(makeSolid(p.pos.x + side, p.pos.y + 4, p.pos.z, 0.7, 4, 0.7));
        continue;
      }
      const c = COLLIDERS[p.type];
      if (c) colliders.push(makeSolid(p.pos.x, p.pos.y + c[1], p.pos.z, c[0], c[1], c[2]));
    }
    const npc = { x: def.quest.x, y, z: z + def.quest.z };
    colliders.push(makeSolid(npc.x, y + 1.6, npc.z, 0.7, 1.6, 0.7));
    level.solids.push(start, end, ...platforms, gate, bridge, ...colliders);
    const pick = (prefix: string) => ([px, py, pz]: [number, number, number], k: number): Pickup =>
      ({ id: `${prefix}${index}-${k}`, island: index, pos: { x: px, y: y + py + 0.9, z: z + pz } });
    level.stars.push(...def.stars.map(pick('s')));
    level.coins.push(...(def.coins ?? []).map(pick('c')));
    level.items.push(...def.quest.items.map(pick('q')));
    level.islands.push({
      def, index, z, y, endY, start, end, platforms, gate, bridge, props, npc,
      spawn: { x: 0, y, z: z - 2 }, endSpawn: { x: 0, y: endY, z: z - 36 },
    });
    y = endY;
  });
  const last = level.islands[level.islands.length - 1];
  level.view = makeSolid(0, last.endY, last.z + VIEW_Z, 10, 2, 10);
  level.solids.push(level.view);
  return level;
}

export function openGate(island: LevelIsland): void {
  island.gate.enabled = false;
  island.bridge.enabled = true;
}

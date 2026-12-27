// Transforme les données des îles en niveau jouable (positions monde). Aucun rendu ici.
import { makeFloor, makeWalkway, makeWall, type Floor, type Vec3, type Wall } from '../game/physics';
import type { IslandDef, PropDef, PropType, WorldId } from './islands';
import { WORLDS } from './worlds';

export type Difficulty = 'easy' | 'normal';

export const PITCH = 54;
export const GROUND_W = 14;
export const GROUND_D = 12;
export const GATE_Z = -43;
export const BRIDGE_Z = -50;
export const VIEW_Z = -59;
/** Demi-largeur des passerelles entre les étapes : large, pour jouer au pouce. */
const WALKWAY = 1.1;
export const COINS_NEEDED = 3;

export interface Pickup { id: string; island: number; pos: Vec3 }
export interface PlacedProp extends PropDef { pos: Vec3 }
export interface LevelIsland {
  def: IslandDef;
  index: number;
  z: number;
  y: number;
  endY: number;
  start: Floor;
  end: Floor;
  platforms: Floor[];
  walkways: Floor[];
  gate: Wall;
  bridge: Floor;
  props: PlacedProp[];
  npc: Vec3;
  spawn: Vec3;
  endSpawn: Vec3;
}
export interface Level { world: WorldId; islands: LevelIsland[]; floors: Floor[]; walls: Wall[]; stars: Pickup[]; coins: Pickup[]; items: Pickup[]; view: Floor }

const COLLIDERS: Partial<Record<PropType, [number, number, number]>> = {
  tree: [0.6, 3, 0.6], palm: [0.5, 4, 0.5], fountain: [3, 0.8, 3], stall: [2.2, 2.4, 2.2], granary: [2.2, 3, 2.2],
  lantern: [0.4, 2.2, 0.4], tent: [2.8, 2, 2.8], box: [1, 1, 1],
  well: [1.6, 1, 1.6], bench: [0.5, 0.5, 1.6], pots: [1, 0.6, 0.8], crate: [0.9, 0.7, 0.9], camel: [1.1, 1.8, 2.2],
  sheep: [0.8, 0.8, 1.1], rock: [1.5, 1, 1.4], shelf: [2, 2.2, 0.7], desk: [1.3, 0.6, 0.8], hive: [0.8, 1.2, 0.8],
};

export function buildLevel(world: WorldId = 'piliers'): Level {
  const level: Level = { world, islands: [], floors: [], walls: [], stars: [], coins: [], items: [], view: null! };
  let y = 0;
  WORLDS[world].forEach((def, index) => {
    const z = -index * PITCH;
    const endY = y + def.endY;
    const start = makeFloor(0, y, z - 6, GROUND_W, GROUND_D);
    const end = makeFloor(0, endY, z - 40, GROUND_W, GROUND_D);
    const platforms = def.platforms.map((p) => makeFloor(p.x, y + p.y, z + p.z, p.w, p.d));
    const stops = [start, ...platforms, end];
    const walkways = stops.slice(1).map((s, i) => makeWalkway(stops[i], s, WALKWAY));
    // Plus large que l'île : impossible de contourner la porte.
    const gate = makeWall(0, endY + 10, z + GATE_Z, 26, 12, 0.8);
    const bridge = makeFloor(0, endY, z + BRIDGE_Z, 3.4, 8);
    bridge.enabled = false;
    const props = def.props.map((p) => ({ ...p, pos: { x: p.x, y: p.end ? endY : y, z: z + p.z } }));
    const colliders: Wall[] = [];
    for (const p of props) {
      if (p.type === 'arch') {
        for (const side of [-2.6, 2.6]) colliders.push(makeWall(p.pos.x + side, p.pos.y + 4, p.pos.z, 0.7, 4, 0.7));
        continue;
      }
      const c = COLLIDERS[p.type];
      if (c) colliders.push(makeWall(p.pos.x, p.pos.y + c[1], p.pos.z, c[0], c[1], c[2]));
    }
    const npc = { x: def.quest.x, y, z: z + def.quest.z };
    colliders.push(makeWall(npc.x, y + 1.6, npc.z, 0.7, 1.6, 0.7));
    level.floors.push(start, end, ...platforms, ...walkways, bridge);
    level.walls.push(gate, ...colliders);
    const pick = (prefix: string) => ([px, py, pz]: [number, number, number], k: number): Pickup =>
      ({ id: `${prefix}${index}-${k}`, island: index, pos: { x: px, y: y + py + 0.9, z: z + pz } });
    level.stars.push(...def.stars.map(pick('s')));
    level.coins.push(...(def.coins ?? []).map(pick('c')));
    level.items.push(...def.quest.items.map(pick('q')));
    level.islands.push({
      def, index, z, y, endY, start, end, platforms, walkways, gate, bridge, props, npc,
      spawn: { x: 0, y, z: z - 2 }, endSpawn: { x: 0, y: endY, z: z - 36 },
    });
    y = endY;
  });
  const last = level.islands[level.islands.length - 1];
  level.view = makeFloor(0, last.endY, last.z + VIEW_Z, 10, 10);
  level.floors.push(level.view);
  return level;
}

export function openGate(island: LevelIsland): void {
  island.gate.enabled = false;
  island.bridge.enabled = true;
}

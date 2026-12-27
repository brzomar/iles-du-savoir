import { describe, expect, it } from 'vitest';
import { HALF, floorAt, makeFloor, makeWalkway, makeWall, overlaps, type Vec3 } from '../src/game/physics';
import { Player } from '../src/game/player';
import { buildLevel, openGate, type Level } from '../src/world/level';
import { WORLD_IDS } from '../src/world/worlds';

const DT = 1 / 120;

describe('marche', () => {
  it('s’arrête contre un mur et au bord du vide', () => {
    const floors = [makeFloor(0, 0, 0, 10, 10)], walls = [makeWall(3, 5, 0, 1, 5, 20)];
    const p = new Player({ x: 0, y: 0, z: 0 });
    for (let i = 0; i < 240; i++) p.step({ x: 1, z: 0 }, floors, walls, DT);
    expect(p.pos.x).toBeCloseTo(2.5 - HALF, 1);
    for (let i = 0; i < 360; i++) p.step({ x: 0, z: -1 }, floors, walls, DT);
    expect(p.pos.z).toBeCloseTo(-5, 1);
    expect(p.pos.y).toBe(0);
    expect(p.ground).toBe(floors[0]);
  });

  it('glisse le long d’une passerelle en biais jusqu’en haut', () => {
    const a = makeFloor(0, 0, 0, 4, 4), b = makeFloor(4, 1, -8, 4, 4);
    const floors = [a, b, makeWalkway(a, b, 1.1)];
    const p = new Player({ x: 0.9, y: 0, z: 0 });
    for (let i = 0; i < 300; i++) p.step({ x: 0, z: -1 }, floors, [], DT);
    expect(p.ground).toBe(b);
    expect(p.pos.y).toBe(1);
  });
});

/** Explore tout ce qui est accessible à pied depuis un point. */
function explore(level: Level, from: Vec3): Vec3[] {
  const S = 0.2, seen = new Set<string>(), out: Vec3[] = [], todo = [{ ...from }];
  while (todo.length) {
    const p = todo.pop()!;
    const key = `${Math.round(p.x / S)},${Math.round(p.z / S)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    for (const [dx, dz] of [[S, 0], [-S, 0], [0, S], [0, -S]]) {
      const to = { x: p.x + dx, y: p.y, z: p.z + dz };
      const at = floorAt(to, level.floors);
      if (!at) continue;
      to.y = at.y;
      if (!level.walls.some((w) => overlaps(to, w))) todo.push(to);
    }
  }
  return out;
}

describe.each(WORLD_IDS)('parcours %s', (world) => {
  it('tout s’atteint en marchant, et chaque porte fermée bloque', () => {
    const level = buildLevel(world);
    for (const isl of level.islands) {
      const area = explore(level, isl.spawn);
      expect(Math.min(...area.map((p) => p.z))).toBeGreaterThan(isl.gate.max.z);
      for (const it of [...level.stars, ...level.coins, ...level.items].filter((i) => i.island === isl.index)) {
        expect(area.some((p) => Math.hypot(p.x - it.pos.x, p.y + 0.75 - it.pos.y, p.z - it.pos.z) < 1), it.id).toBe(true);
      }
      expect(area.some((p) => Math.hypot(p.x - isl.npc.x, p.z - isl.npc.z) < 1.5)).toBe(true);
      openGate(isl);
    }
    expect(explore(level, level.islands[0].spawn).some((p) => floorAt(p, level.floors)?.floor === level.view)).toBe(true);
  });

  it('pousser simplement vers l’avant mène du départ à la vue finale', () => {
    const level = buildLevel(world);
    level.islands.forEach(openGate);
    const p = new Player(level.islands[0].spawn);
    for (let i = 0; i < 120 * 120 && p.ground !== level.view; i++) {
      p.step({ x: 0, z: -1 }, level.floors, level.walls, DT);
      expect(p.ground, JSON.stringify(p.pos)).not.toBeNull();
    }
    expect(p.ground, JSON.stringify(p.pos)).toBe(level.view);
  });
});

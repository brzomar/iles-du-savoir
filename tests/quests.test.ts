import { describe, expect, it } from 'vitest';
import { Quest } from '../src/game/quests';
import { floorAt, overlaps } from '../src/game/physics';
import { buildLevel } from '../src/world/level';
import { WORLD_IDS } from '../src/world/worlds';

const level = buildLevel();
const levels = WORLD_IDS.map((w) => buildLevel(w));
const quest = (i: number, done = false) => new Quest(level.islands[i], level.items.filter((x) => x.island === i), done);

describe('mini-quêtes', () => {
  it('suit demande, rappel, objets, remerciement', () => {
    const q = quest(0);
    const n = q.island.npc;
    const close = { x: n.x + 1, y: n.y, z: n.z }, far = { x: n.x - 6, y: n.y, z: n.z };
    q.collect(q.items[0].id);
    expect(q.found.size).toBe(0); // rien avant d'avoir accepté
    expect(q.visit(close)).toBe('ask');
    expect(q.visit(close)).toBeNull(); // pas de répétition sur place
    q.visit(far);
    expect(q.visit(close)).toBe('ask'); // « Plus tard » : redemande au retour
    q.accept();
    q.visit(far);
    expect(q.visit(close)).toBe('remind');
    for (const i of q.items) q.collect(i.id);
    q.visit(far);
    expect(q.visit(close)).toBe('thanks');
    q.visit(far);
    expect(q.visit(close)).toBeNull();
  });

  it('une quête sauvegardée reste terminée', () => {
    const q = quest(1, true);
    expect(q.visit(q.island.npc)).toBeNull();
  });

  it.each(levels)('objets et étoiles posés sur un sol, hors des décors ($world)', (level) => {
    expect(level.islands.flatMap((i) => i.props).some((p) => p.type === 'fountain')).toBe(true); // le jet d'eau s'y rattache
    for (const it of [...level.items, ...level.stars.filter((s) => !level.islands[s.island].def.coins)]) {
      const feet = { x: it.pos.x, y: it.pos.y - 0.9, z: it.pos.z };
      expect(floorAt(feet, level.floors)?.y, it.id).toBeCloseTo(feet.y);
      expect(level.walls.some((w) => overlaps(feet, w)), it.id).toBe(false);
    }
  });
});

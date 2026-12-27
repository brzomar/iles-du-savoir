import { describe, expect, it } from 'vitest';
import { Quest } from '../src/game/quests';
import { HALF, HEIGHT, overlaps } from '../src/game/physics';
import { buildLevel } from '../src/world/level';
import { WORLD_IDS } from '../src/world/worlds';

const level = buildLevel('normal');
const levels = WORLD_IDS.map((w) => buildLevel('normal', w));
const quest = (i: number, done = false) => new Quest(level.islands[i], level.items.filter((x) => x.island === i), done);

describe('mini-quêtes', () => {
  it('suit demande, rappel, objets, remerciement', () => {
    const q = quest(0);
    const n = q.island.npc;
    const close = { x: n.x + 1, y: n.y, z: n.z }, far = { x: n.x - 6, y: n.y, z: n.z };
    q.collect(q.items[0].id);
    expect(q.found.size).toBe(0); // rien avant d'avoir accepté
    expect(q.visit(close, true)).toBe('ask');
    expect(q.visit(close, true)).toBeNull(); // pas de répétition sur place
    q.visit(far, true);
    expect(q.visit(close, true)).toBe('ask'); // « Plus tard » : redemande au retour
    q.accept();
    q.visit(far, true);
    expect(q.visit(close, true)).toBe('remind');
    for (const i of q.items) q.collect(i.id);
    q.visit(far, true);
    expect(q.visit(close, true)).toBe('thanks');
    q.visit(far, true);
    expect(q.visit(close, true)).toBeNull();
  });

  it('une quête sauvegardée reste terminée', () => {
    const q = quest(1, true);
    expect(q.visit(q.island.npc, true)).toBeNull();
  });

  it.each(levels)('objets et étoiles posés sur un sol, hors des décors ($world)', (level) => {
    expect(level.islands.flatMap((i) => i.props).some((p) => p.type === 'fountain')).toBe(true); // le jet d'eau s'y rattache
    const onMover = (z: number) => level.solids.some((s) => s.motion && z > s.min.z && z < s.max.z);
    for (const it of [...level.items, ...level.stars.filter((s) => !level.islands[s.island].def.coins && !onMover(s.pos.z))]) {
      const feet = { x: it.pos.x, y: it.pos.y - 0.9, z: it.pos.z };
      const floor = level.solids.some((s) => Math.abs(s.max.y - feet.y) < 1e-6
        && feet.x - HALF > s.min.x && feet.x + HALF < s.max.x && feet.z - HALF > s.min.z && feet.z + HALF < s.max.z);
      expect(floor, it.id).toBe(true);
      expect(level.solids.some((s) => overlaps({ ...feet, y: feet.y + 0.01 }, s)), it.id).toBe(false);
      expect(HEIGHT).toBeGreaterThan(0.9);
    }
  });
});

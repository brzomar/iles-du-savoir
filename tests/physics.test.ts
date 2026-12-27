import { describe, expect, it } from 'vitest';
import { HALF, makeSolid, updateSolids, type Solid } from '../src/game/physics';
import { Player } from '../src/game/player';
import { WORLD_IDS } from '../src/world/worlds';
import { COINS_NEEDED, buildLevel, openGate } from '../src/world/level';

const DT = 1 / 120;
const still = { x: 0, z: 0, jump: false, held: false };

describe('collisions', () => {
  it('atterrit sur le sol et s’arrête contre un mur', () => {
    const solids = [makeSolid(0, 0, 0, 10, 1, 10), makeSolid(3, 5, 0, 1, 5, 10)];
    const p = new Player({ x: 0, y: 2, z: 0 });
    for (let i = 0; i < 240; i++) p.step({ ...still, x: 1 }, solids, DT);
    expect(p.pos.y).toBe(0);
    expect(p.ground).toBe(solids[0]);
    expect(p.pos.x).toBeCloseTo(2.5 - HALF);
  });

  it('est transporté par une plateforme mobile', () => {
    const solids = [makeSolid(0, 0, 0, 3, 1, 3, { amp: 4, period: 4, phase: 0 })];
    const p = new Player({ x: 0, y: 0, z: 0 });
    for (let i = 0; i <= 120; i++) { updateSolids(solids, i * DT); p.step(still, solids, DT); }
    expect(p.pos.x).toBeCloseTo(4, 1);
    expect(p.ground).toBe(solids[0]);
  });

  it('un appui court saute moins haut', () => {
    const apex = (held: boolean) => {
      const solids = [makeSolid(0, 0, 0, 9, 1, 9)];
      const p = new Player({ x: 0, y: 0, z: 0 });
      p.step(still, solids, DT);
      let max = 0;
      for (let i = 0; i < 100; i++) { p.step({ ...still, jump: i === 0, held }, solids, DT); max = Math.max(max, p.pos.y); }
      return max;
    };
    expect(apex(true)).toBeGreaterThan(1.6);
    expect(apex(false)).toBeLessThan(apex(true) * 0.6);
  });
});

/** Un robot joue tout le parcours avec la vraie physique : prouve que chaque saut est faisable. */
describe.each(WORLD_IDS.flatMap((w) => [[w, 'easy'], [w, 'normal']] as const))('parcours %s en mode %s', (world, difficulty) => {
  it('se termine de bout en bout sans chute', () => {
    const level = buildLevel(difficulty, world);
    const p = new Player(level.islands[0].spawn);
    const got = new Set<string>();
    let time = 0;
    const goTo = (target: Solid) => {
      for (let i = 0; i < 120 * 20; i++) {
        time += DT;
        updateSolids(level.solids, time);
        if (p.ground === target) {
          const cz = (target.min.z + target.max.z) / 2;
          if (p.pos.z < cz + 0.1) return;
        }
        const tx = (target.min.x + target.max.x) / 2;
        const from = p.ground;
        let mz = -1, jump = false;
        if (from && from !== target) {
          const edge = p.pos.z - from.min.z;
          const flat = Math.abs(from.min.z - target.max.z) < 0.01 && from.max.y === target.max.y;
          if ((from.motion || target.motion) && edge < 0.9 && Math.abs(tx - p.pos.x) > 1.2) mz = 0; // attend l'alignement
          else if (!flat && edge < 0.3) jump = true;
        }
        // En l'air, vise le centre de la cible au lieu de la survoler.
        if (!from) mz = Math.max(-1, Math.min(1, ((target.min.z + target.max.z) / 2 - p.pos.z) * 2));
        // Reste sur sa plateforme pendant l'attente.
        let mx = Math.max(-1, Math.min(1, (tx - p.pos.x) * 2));
        if (from && from !== target) {
          if (mx > 0 && p.pos.x > from.max.x - 0.3) mx = 0;
          if (mx < 0 && p.pos.x < from.min.x + 0.3) mx = 0;
        }
        p.step({ x: mx, z: mz, jump, held: true }, level.solids, DT);
        for (const c of [...level.coins, ...level.stars]) {
          if (Math.hypot(c.pos.x - p.pos.x, c.pos.y - p.pos.y - 0.75, c.pos.z - p.pos.z) < 1.1) got.add(c.id);
        }
        expect(p.pos.y, `chute vers z=${target.min.z}`).toBeGreaterThan(target.max.y - 3);
      }
      throw new Error(`cible jamais atteinte : z=${target.min.z}, joueur ${JSON.stringify(p.pos)}`);
    };
    for (const isl of level.islands) {
      for (const s of [isl.start, ...isl.platforms, isl.end]) goTo(s);
      // La porte fermée arrête le joueur.
      for (let i = 0; i < 240; i++) p.step({ x: 0, z: -1, jump: i === 60, held: true }, level.solids, DT);
      expect(p.pos.z).toBeGreaterThan(isl.gate.max.z);
      openGate(isl);
      goTo(isl.bridge);
    }
    goTo(level.view);
    if (level.coins.length) expect([...got].filter((id) => id.startsWith('c')).length).toBeGreaterThanOrEqual(COINS_NEEDED);
  });
});

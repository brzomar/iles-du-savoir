import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSave } from '../src/game/state';

describe('sauvegarde', () => {
  let stored: string | null = null;
  beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => stored, setItem: () => {} }); });

  it('reprend une partie commencée avant les voyages', () => {
    stored = JSON.stringify({ lang: 'fr', muted: false, difficulty: 'easy', progress: { difficulty: 'easy', gates: 3, stars: ['s0-0'], firstTry: 5 }, seen: ['salat-2'] });
    const s = loadSave();
    expect(s.world).toBe('piliers');
    expect(s.runs.piliers).toEqual({ difficulty: 'easy', gates: 3, stars: ['s0-0'], firstTry: 5, deeds: [] });
    expect(s).not.toHaveProperty('progress');
    expect(s.seen).toEqual(['salat-2']);
  });

  it('repart de zéro si la sauvegarde est illisible', () => {
    stored = '{oups';
    expect(loadSave().runs).toEqual({});
  });
});

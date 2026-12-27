import { describe, expect, it } from 'vitest';
import { LANGS, STRINGS } from '../src/i18n';
import { QUESTIONS } from '../src/quiz/questions';
import { PER_GATE, Quiz } from '../src/quiz/quiz';
import { WORLDS, WORLD_IDS } from '../src/world/worlds';

const leaves = (o: object, p = ''): [string, string][] => Object.entries(o)
  .flatMap(([k, v]) => typeof v === 'string' ? [[p + k, v] as [string, string]] : leaves(v, `${p}${k}.`));

describe('textes', () => {
  it.each(LANGS)('interface complète en %s', (lang) => {
    const ref = leaves(STRINGS.fr);
    const got = Object.fromEntries(leaves(STRINGS[lang]));
    for (const [k, v] of ref) {
      expect(got[k]?.trim(), k).toBeTruthy();
      expect(got[k].match(/\{\w+\}/g) ?? [], k).toEqual(v.match(/\{\w+\}/g) ?? []);
    }
  });

  it('chaque question est complète et sourcée dans les 3 langues', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    expect(QUESTIONS).toHaveLength(140);
    for (const q of QUESTIONS) {
      expect(q.sources.length, q.id).toBeGreaterThan(0);
      for (const lang of LANGS) {
        for (const t of [q.text, q.explain, ...q.answers]) expect(t[lang].trim(), q.id).toBeTruthy();
        expect(new Set(q.answers.map((a) => a[lang])).size, q.id).toBe(3);
      }
    }
  });
});

describe('quiz', () => {
  it('tire assez de questions pour chaque île et niveau', () => {
    for (const w of WORLD_IDS) for (const { id } of WORLDS[w]) for (const level of ['easy', 'normal'] as const) {
      expect(QUESTIONS.filter((q) => q.island === id && q.level === level)).toHaveLength(w === 'piliers' ? 6 : 4);
      const quiz = new Quiz(id, level);
      expect(quiz.rounds).toHaveLength(PER_GATE);
      expect(quiz.rounds.every((r) => r.question.island === id && r.question.level === level)).toBe(true);
      expect([...quiz.current.order].sort()).toEqual([0, 1, 2]);
    }
  });

  it('pose d’abord les questions jamais vues', () => {
    const pool = QUESTIONS.filter((q) => q.island === 'hajj' && q.level === 'easy').map((q) => q.id);
    const quiz = new Quiz('hajj', 'easy', Math.random, pool.slice(0, 4));
    expect(quiz.rounds.map((r) => r.question.id).sort()).toEqual(pool.slice(4).sort());
  });

  it('ne compte que les réussites du premier coup', () => {
    const quiz = new Quiz('salat', 'easy');
    expect(quiz.submit(2)).toBe(false);
    expect(quiz.submit(0)).toBe(true);
    expect(quiz.firstTry).toBe(0);
    quiz.next();
    expect(quiz.submit(0)).toBe(true);
    quiz.next();
    expect(quiz.firstTry).toBe(1);
    expect(quiz.done).toBe(true);
  });
});

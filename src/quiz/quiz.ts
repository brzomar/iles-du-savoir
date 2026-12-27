import type { Difficulty } from '../world/level';
import type { IslandId } from '../world/islands';
import type { Question } from './model';
import { QUESTIONS } from './questions';

export const PER_GATE = 2;

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface Round { question: Question; /** Indices des réponses dans l'ordre affiché ; 0 est la bonne. */ order: number[] }

export class Quiz {
  readonly rounds: Round[];
  index = 0;
  firstTry = 0;
  private missed = false;

  /** Les questions absentes de `seen` passent en premier, puis les plus anciennes : on varie d'une partie à l'autre. */
  constructor(island: IslandId, level: Difficulty, rng: () => number = Math.random, seen: readonly string[] = []) {
    const pool = QUESTIONS.filter((x) => x.island === island && x.level === level);
    const fresh = pool.filter((x) => !seen.includes(x.id));
    const old = pool.filter((x) => seen.includes(x.id)).sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id));
    this.rounds = [...shuffle(fresh, rng), ...old].slice(0, PER_GATE)
      .map((question) => ({ question, order: shuffle([0, 1, 2], rng) }));
  }

  get done(): boolean { return this.index >= this.rounds.length; }
  get current(): Round { return this.rounds[this.index]; }

  /** `answer` est l'indice d'origine de la réponse. */
  submit(answer: number): boolean {
    if (answer === 0) {
      if (!this.missed) this.firstTry++;
      return true;
    }
    this.missed = true;
    return false;
  }

  next(): void { this.index++; this.missed = false; }
}

import type { Loc } from '../i18n';
import type { Difficulty } from '../world/level';
import type { IslandId } from '../world/islands';

export type Source = { book: 'quran' | 'bukhari' | 'muslim'; ref: string };
export interface Question {
  id: string;
  island: IslandId;
  level: Difficulty;
  text: Loc;
  /** La première réponse est la bonne ; l'ordre est mélangé à l'affichage. */
  answers: [Loc, Loc, Loc];
  explain: Loc;
  sources: Source[];
}

/** En français, espace insécable avant la ponctuation double et dans les guillemets. */
export const nbsp = (fr: string) => fr.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
export const l = (fr: string, ar: string, en: string): Loc => ({ fr: nbsp(fr), ar, en });
export const same = (s: string): Loc => l(s, s, s);
export const q = (ref: string): Source => ({ book: 'quran', ref });
export const b = (ref: string): Source => ({ book: 'bukhari', ref });
export const m = (ref: string): Source => ({ book: 'muslim', ref });

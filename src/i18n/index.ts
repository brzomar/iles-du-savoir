import { fr } from './fr';
import { ar } from './ar';
import { en } from './en';

export type Lang = 'fr' | 'ar' | 'en';
export type Strings = typeof fr;
export type Loc = Record<Lang, string>;

export const LANGS: Lang[] = ['fr', 'ar', 'en'];
export const LANG_NAMES: Loc = { fr: 'Français', ar: 'العربية', en: 'English' };
export const STRINGS: Record<Lang, Strings> = { fr, ar, en };

export const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

export function detectLang(): Lang {
  const l = navigator.language.slice(0, 2);
  return (LANGS as string[]).includes(l) ? (l as Lang) : 'fr';
}

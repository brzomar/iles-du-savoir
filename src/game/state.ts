import type { Lang } from '../i18n';
import type { WorldId } from '../world/islands';
import type { Difficulty } from '../world/level';

export interface Progress {
  difficulty: Difficulty;
  /** Nombre de portes déjà ouvertes. */
  gates: number;
  stars: string[];
  firstTry: number;
  /** Îles dont le villageois a été aidé. */
  deeds: number[];
}
export interface Save {
  lang: Lang | null; muted: boolean;
  difficulty: Difficulty;
  world: WorldId;
  /** Partie en cours de chaque voyage. */
  runs: Partial<Record<WorldId, Progress>>;
  /** Voyages déjà terminés au moins une fois. */
  done: WorldId[];
  /** Questions déjà posées, de la plus ancienne à la plus récente. */
  seen: string[];
}

// Ancien nom du jeu, gardé pour ne pas perdre les parties en cours.
const KEY = 'iles-5-piliers-v1';

export function loadSave(): Save {
  const base: Save = { lang: null, muted: false, difficulty: 'easy', world: 'piliers', runs: {}, done: [], seen: [] };
  try {
    const { progress, ...stored } = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const s: Save = { ...base, ...stored };
    // Avant les voyages, il n'y avait qu'une partie, celle des piliers.
    if (progress) s.runs = { piliers: progress, ...s.runs };
    // Les parties commencées avant l'ajout des quêtes n'ont pas ce champ.
    for (const r of Object.values(s.runs)) r.deeds ??= [];
    return s;
  } catch {
    return base; // stockage indisponible ou illisible : on repart de zéro
  }
}

export function writeSave(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* navigation privée : pas de sauvegarde */ }
}

import { QURAN } from './coran';
import { PILLARS, type IslandDef, type WorldId } from './islands';
import { SIRA } from './sira';

/** Les voyages, dans l'ordre du menu. */
export const WORLD_IDS: WorldId[] = ['piliers', 'sira', 'coran'];
export const WORLDS: Record<WorldId, IslandDef[]> = { piliers: PILLARS, sira: SIRA, coran: QURAN };

// Mini-quêtes : un villageois par île demande un coup de main. Toujours facultatif.
import type { LevelIsland, Pickup } from '../world/level';
import type { Vec3 } from './physics';

export type QuestState = 'idle' | 'active' | 'done';
export type QuestEvent = 'ask' | 'remind' | 'thanks' | null;

const TALK = 2.1;
const LEAVE = 3.6;

export class Quest {
  state: QuestState;
  readonly found = new Set<string>();
  /** Vrai tant que le joueur n'est pas reparti, pour ne pas répéter le dialogue. */
  private greeted = false;

  constructor(readonly island: LevelIsland, readonly items: Pickup[], done: boolean) {
    this.state = done ? 'done' : 'idle';
  }

  get ready(): boolean { return this.state === 'active' && this.found.size === this.items.length; }

  /** À appeler à chaque image : renvoie ce que le villageois veut dire, une seule fois par visite. */
  visit(p: Vec3, grounded: boolean): QuestEvent {
    const n = this.island.npc;
    const d = Math.hypot(n.x - p.x, n.y - p.y, n.z - p.z);
    if (d > LEAVE) this.greeted = false;
    if (d > TALK || !grounded || this.greeted || this.state === 'done') return null;
    this.greeted = true;
    if (this.state === 'idle') return 'ask';
    if (!this.ready) return 'remind';
    this.state = 'done';
    return 'thanks';
  }

  accept(): void { if (this.state === 'idle') this.state = 'active'; }

  collect(id: string): void {
    if (this.state === 'active') this.found.add(id);
  }
}

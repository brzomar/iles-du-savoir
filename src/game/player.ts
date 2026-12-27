import { floorAt, walk, type Floor, type Vec3, type Wall } from './physics';

export const SPEED = 6;

/** Direction voulue dans le monde, longueur 0 à 1. */
export interface Move { x: number; z: number }

export class Player {
  pos: Vec3;
  vel = { x: 0, z: 0 };
  ground: Floor | null = null;
  facing = Math.PI;

  constructor(start: Vec3) { this.pos = { ...start }; }

  step(m: Move, floors: Floor[], walls: Wall[], dt: number): void {
    const k = 1 - Math.exp(-16 * dt);
    this.vel.x += (m.x * SPEED - this.vel.x) * k;
    this.vel.z += (m.z * SPEED - this.vel.z) * k;
    if (Math.hypot(m.x, m.z) > 0.1) this.facing = Math.atan2(m.x, m.z);
    const ground = walk(this.pos, this.vel.x * dt, this.vel.z * dt, floors, walls);
    if (!ground) this.vel = { x: 0, z: 0 };
    this.ground = ground ?? floorAt(this.pos, floors)?.floor ?? null;
  }

  place(at: Vec3): void {
    this.pos = { ...at };
    this.vel = { x: 0, z: 0 };
    this.ground = null;
  }
}

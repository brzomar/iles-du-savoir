import { moveBody, type Body, type Solid, type Vec3 } from './physics';

export const SPEED = 6;
export const JUMP = 9.5;
export const GRAVITY = 24;
const COYOTE = 0.12;
const BUFFER = 0.12;

export interface Move { x: number; z: number; jump: boolean; held: boolean }

export class Player implements Body {
  pos: Vec3;
  vel: Vec3 = { x: 0, y: 0, z: 0 };
  ground: Solid | null = null;
  checkpoint: Vec3;
  facing = Math.PI;
  jumped = false;
  landed = false;
  private coyote = 0;
  private buffer = 0;
  private rising = false;

  constructor(start: Vec3) {
    this.pos = { ...start };
    this.checkpoint = { ...start };
  }

  /** `m.x`/`m.z` : direction voulue dans le monde, longueur 0 à 1. */
  step(m: Move, solids: Solid[], dt: number): void {
    const wasGrounded = this.ground !== null;
    this.jumped = false;
    // Accélération vive au sol, un peu plus douce en l'air.
    const k = 1 - Math.exp(-(wasGrounded ? 16 : 9) * dt);
    this.vel.x += (m.x * SPEED - this.vel.x) * k;
    this.vel.z += (m.z * SPEED - this.vel.z) * k;
    if (Math.hypot(m.x, m.z) > 0.1) this.facing = Math.atan2(m.x, m.z);

    this.coyote = wasGrounded ? COYOTE : this.coyote - dt;
    this.buffer = m.jump ? BUFFER : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      this.vel.y = JUMP;
      this.ground = null;
      this.buffer = this.coyote = 0;
      this.jumped = this.rising = true;
    }
    // Relâcher tôt donne un petit saut.
    if (this.rising && !m.held && this.vel.y > 0) {
      this.vel.y *= 0.55;
      this.rising = false;
    }
    if (this.vel.y <= 0) this.rising = false;
    this.vel.y = Math.max(this.vel.y - GRAVITY * dt, -22);
    moveBody(this, solids, dt);
    this.landed = !wasGrounded && this.ground !== null;
  }

  respawn(): void {
    this.pos = { ...this.checkpoint };
    this.vel = { x: 0, y: 0, z: 0 };
    this.ground = null;
    this.buffer = this.coyote = 0;
  }
}

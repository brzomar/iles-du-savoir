// Physique minimale : le joueur est une boîte alignée sur les axes, les décors aussi.
export interface Vec3 { x: number; y: number; z: number }

export interface Motion { amp: number; period: number; phase: number }

export interface Solid {
  min: Vec3;
  max: Vec3;
  enabled: boolean;
  /** Mouvement sinusoïdal sur l'axe X. */
  motion?: Motion;
  baseX: number;
  /** Déplacement en X pendant le dernier pas. */
  dx: number;
}

export interface Body {
  pos: Vec3; // centre des pieds
  vel: Vec3;
  ground: Solid | null;
}

export const HALF = 0.3;
export const HEIGHT = 1.5;
const STEP = 0.05; // tolérance de marche, évite d'accrocher un bord

export function makeSolid(x: number, top: number, z: number, w: number, h: number, d: number, motion?: Motion): Solid {
  return {
    min: { x: x - w / 2, y: top - h, z: z - d / 2 },
    max: { x: x + w / 2, y: top, z: z + d / 2 },
    enabled: true, motion, baseX: x, dx: 0,
  };
}

export function updateSolids(solids: Solid[], time: number): void {
  for (const s of solids) {
    if (!s.motion) continue;
    const half = (s.max.x - s.min.x) / 2;
    const x = s.baseX + Math.sin((time / s.motion.period + s.motion.phase) * Math.PI * 2) * s.motion.amp;
    s.dx = x - (s.min.x + half);
    s.min.x = x - half;
    s.max.x = x + half;
  }
}

export function overlaps(p: Vec3, s: Solid): boolean {
  return s.enabled
    && p.x + HALF > s.min.x && p.x - HALF < s.max.x
    && p.z + HALF > s.min.z && p.z - HALF < s.max.z
    && p.y < s.max.y && p.y + HEIGHT > s.min.y;
}

const blocks = (p: Vec3, s: Solid) => overlaps(p, s) && p.y < s.max.y - STEP;

export function moveBody(b: Body, solids: Solid[], dt: number): void {
  const { pos, vel } = b;
  if (b.ground?.motion) pos.x += b.ground.dx;

  // Une plateforme mobile a pu entrer dans le joueur : on le repousse du côté le plus proche.
  for (const s of solids) {
    if (!s.motion || !blocks(pos, s)) continue;
    pos.x = pos.x < (s.min.x + s.max.x) / 2 ? s.min.x - HALF : s.max.x + HALF;
  }

  for (const axis of ['x', 'z'] as const) {
    const d = vel[axis] * dt;
    if (d === 0) continue;
    pos[axis] += d;
    for (const s of solids) {
      if (!blocks(pos, s)) continue;
      pos[axis] = d > 0 ? s.min[axis] - HALF : s.max[axis] + HALF;
      vel[axis] = 0;
    }
  }

  pos.y += vel.y * dt;
  b.ground = null;
  for (const s of solids) {
    if (!overlaps(pos, s)) continue;
    if (vel.y <= 0) {
      pos.y = s.max.y;
      b.ground = s;
    } else {
      pos.y = s.min.y - HEIGHT;
    }
    vel.y = 0;
  }
}

/** Hauteur du sol sous un point, ou null au-dessus du vide (sert à l'ombre du héros). */
export function groundBelow(p: Vec3, solids: Solid[]): number | null {
  let best: number | null = null;
  for (const s of solids) {
    if (s.enabled && p.x > s.min.x && p.x < s.max.x && p.z > s.min.z && p.z < s.max.z
      && s.max.y <= p.y + STEP && (best === null || s.max.y > best)) best = s.max.y;
  }
  return best;
}

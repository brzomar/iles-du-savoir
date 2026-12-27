// Déplacement minimal : le héros marche sur des sols, contourne des murs et ne peut pas tomber.
export interface Vec3 { x: number; y: number; z: number }

/** Bande de sol entre deux bords : `near` (z le plus grand) et `far`. Couvre terrains, plateformes et passerelles en pente. */
export interface Floor { near: Vec3; far: Vec3; half: number; enabled: boolean }

/** Obstacle en forme de boîte. */
export interface Wall { min: Vec3; max: Vec3; enabled: boolean }

export const HALF = 0.3;
export const HEIGHT = 1.5;
/** Écart de hauteur accepté en un pas : distingue deux sols superposés. */
const CLIMB = 0.35;
/** Déviations essayées, de la plus faible à la plus forte, pour glisser le long d'un bord. */
const TURNS = [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4].flatMap((a) => (a ? [a, -a] : [a]));

export function makeFloor(x: number, y: number, z: number, w: number, d: number): Floor {
  return { near: { x, y, z: z + d / 2 }, far: { x, y, z: z - d / 2 }, half: w / 2, enabled: true };
}

export function makeWall(x: number, top: number, z: number, w: number, h: number, d: number): Wall {
  return { min: { x: x - w / 2, y: top - h, z: z - d / 2 }, max: { x: x + w / 2, y: top, z: z + d / 2 }, enabled: true };
}

/** Passerelle du bord avant de `a` au bord arrière de `b`, la plus droite possible. */
export function makeWalkway(a: Floor, b: Floor, half: number): Floor {
  const clamp = (x: number, f: Floor, at: number) => Math.min(at + f.half - half, Math.max(at - f.half + half, x));
  const x = clamp(b.near.x, a, a.far.x);
  return { near: { ...a.far, x }, far: { ...b.near, x: clamp(x, b, b.near.x) }, half, enabled: true };
}

/** Sol sous un point et sa hauteur, ou null au-dessus du vide. */
export function floorAt(p: Vec3, floors: Floor[]): { floor: Floor; y: number } | null {
  let best: { floor: Floor; y: number } | null = null;
  for (const f of floors) {
    if (!f.enabled || p.z > f.near.z || p.z < f.far.z) continue;
    const t = (f.near.z - p.z) / (f.near.z - f.far.z);
    if (Math.abs(p.x - f.near.x - (f.far.x - f.near.x) * t) > f.half) continue;
    const y = f.near.y + (f.far.y - f.near.y) * t;
    if (Math.abs(y - p.y) <= CLIMB && (!best || y > best.y)) best = { floor: f, y };
  }
  return best;
}

export function overlaps(p: Vec3, w: Wall): boolean {
  return w.enabled
    && p.x + HALF > w.min.x && p.x - HALF < w.max.x
    && p.z + HALF > w.min.z && p.z - HALF < w.max.z
    && p.y < w.max.y && p.y + HEIGHT > w.min.y;
}

/** Portée du guidage : au bord d'une étape, le héros est ramené vers l'entrée de la passerelle. */
const GUIDE = 3;

/** Côté (-1, 0 ou 1) où se trouve la passerelle la plus proche quand on pousse vers un bord. */
function guide(pos: Vec3, dx: number, dz: number, floors: Floor[]): number {
  if (Math.abs(dz) < Math.abs(dx)) return 0;
  let gap = GUIDE, side = 0;
  for (const f of floors) {
    const mouth = dz < 0 ? f.near : f.far;
    if (!f.enabled || Math.abs(mouth.z - pos.z) > 0.2 || Math.abs(mouth.y - pos.y) > CLIMB) continue;
    const off = mouth.x - pos.x, d = Math.abs(off) - f.half;
    if (d >= 0 && d < gap) { gap = d; side = Math.sign(off); }
  }
  return side;
}

/** Avance de (dx, dz), en glissant le long des bords et des murs. Renvoie le nouveau sol, ou null si tout est bloqué. */
export function walk(pos: Vec3, dx: number, dz: number, floors: Floor[], walls: Wall[]): Floor | null {
  const tries = TURNS.map((a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [(dx * c - dz * s) * c, (dx * s + dz * c) * c];
  });
  tries.push([guide(pos, dx, dz, floors) * Math.hypot(dx, dz) * 0.7, 0]);
  for (const [mx, mz] of tries) {
    const to = { x: pos.x + mx, y: pos.y, z: pos.z + mz };
    const at = floorAt(to, floors);
    if (!at) continue;
    to.y = at.y;
    if (walls.some((w) => overlaps(to, w))) continue;
    Object.assign(pos, to);
    return at.floor;
  }
  return null;
}

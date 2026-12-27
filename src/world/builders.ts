// Décors en formes simples, générés par code.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ItemType, PropType, SceneId, WorldId } from './islands';

/** Horloge partagée par tous les shaders animés. */
export const clock = { value: 0 };

/** Hasard reproductible : le décor est identique d'une partie à l'autre. */
export function seeded(seed: number): () => number {
  let a = seed * 7919 + 13;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Teinte du liseré lumineux, suit la couleur du ciel. */
export const rim = { value: new THREE.Color(0xffffff) };

/**
 * Habille une matière standard d'un liseré doux et, au sol, de légères variations de teinte
 * qui évitent l'aplat uniforme.
 */
function soften(m: THREE.MeshStandardMaterial, painterly: boolean): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = rim;
    s.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vWn = mat3(modelMatrix) * objectNormal;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = `uniform vec3 uRim; varying vec3 vWp; varying vec3 vWn;
      float hsh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float vno(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
    ` + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>' + (painterly ? `
        float flatUp = smoothstep(.8, .98, normalize(vWn).y);
        diffuseColor.rgb *= mix(1., .84 + .32 * (vno(vWp.xz * .45) * .65 + vno(vWp.xz * 1.6) * .35), flatUp * .75);` : ''))
      .replace('#include <opaque_fragment>', `
        float fres = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6);
        outgoingLight += uRim * (diffuseColor.rgb * .5 + .04) * fres * smoothstep(-.5, .7, normalize(vWn).y) * .8;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `doux-${painterly}`;
  return m;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: number, glow = 0): THREE.MeshStandardMaterial {
  const key = `${color}-${glow}`;
  let m = mats.get(key);
  if (!m) {
    m = soften(new THREE.MeshStandardMaterial({ color, roughness: 0.72 }), false);
    if (glow) { m.emissive.setHex(color); m.emissiveIntensity = glow; }
    mats.set(key, m);
  }
  return m;
}

const vertexMat = soften(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), true);

/**
 * Fusionne un décor fixe en un ou deux maillages colorés par sommet :
 * beaucoup de détails pour presque aucun coût d'affichage.
 * `contact` assombrit le pied de l'objet, comme une ombre douce au contact du sol.
 */
export function bake(src: THREE.Object3D, contact = false): THREE.Group {
  src.updateMatrixWorld(true);
  const inv = src.matrixWorld.clone().invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  src.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    const from = o.geometry as THREE.BufferGeometry;
    const g = from.index ? from.toNonIndexed() : from.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const glowing = m.emissiveIntensity > 0 && m.emissive.getHex() !== 0;
    if (glowing) g.deleteAttribute('color');
    else if (!g.getAttribute('color')) {
      const n = g.getAttribute('position').count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) m.color.toArray(c, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    if (contact && !glowing) {
      const p = g.getAttribute('position'), c = g.getAttribute('color');
      for (let i = 0; i < p.count; i++) {
        const k = 0.62 + 0.38 * THREE.MathUtils.smoothstep(p.getY(i), -0.05, 0.7);
        c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
      }
    }
    g.deleteAttribute('uv');
    const target = glowing ? m : vertexMat;
    buckets.set(target, [...(buckets.get(target) ?? []), g]);
    from.dispose();
  });
  const out = new THREE.Group();
  for (const [m, list] of buckets) {
    const merged = new THREE.Mesh(mergeGeometries(list), m);
    merged.castShadow = merged.receiveShadow = true;
    out.add(merged);
    list.forEach((g) => g.dispose());
  }
  return out;
}

type P3 = [number, number, number];
function mesh(geo: THREE.BufferGeometry, m: THREE.Material, [x, y, z]: P3): THREE.Mesh {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
/** Vrai pendant la construction des décors lointains : mêmes formes, moins de facettes. */
let far = false;

/** Boîte aux arêtes arrondies. */
export const box = (w: number, h: number, d: number, c: number, p: P3, glow = 0) =>
  mesh(new RoundedBoxGeometry(w, h, d, far || Math.min(w, h, d) < 0.3 ? 1 : 2, Math.min(0.14, Math.min(w, h, d) * 0.32)), mat(c, glow), p);

/** Cylindre ou tronc de cône aux bords adoucis. */
export const cyl = (rt: number, rb: number, h: number, c: number, p: P3, seg = 10, glow = 0) => {
  const e = Math.min(0.1, h * 0.28, Math.max(rt, rb) * 0.4);
  const pts: [number, number][] = [[0, -h / 2], [Math.max(0, rb - e), -h / 2], [Math.max(0, rb - e * 0.3), -h / 2 + e * 0.3], [rb, -h / 2 + e], [rt, h / 2 - e], [Math.max(0, rt - e * 0.3), h / 2 - e * 0.3], [Math.max(0, rt - e), h / 2], [0, h / 2]];
  return mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), far ? 9 : Math.max(14, seg)), mat(c, glow), p);
};
export const ball = (r: number, c: number, p: P3, glow = 0, seg = 16) =>
  mesh(far && r < 1 ? new THREE.SphereGeometry(r, 9, 6) : new THREE.SphereGeometry(r, Math.max(seg, r > 0.1 ? 16 : 8), r > 0.1 ? Math.max(8, Math.round(seg * 0.7)) : 6), mat(c, glow), p);

/** Galet : sphère légèrement bosselée. */
export function blob(r: number, bump = 0.12): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, far ? 10 : 14, far ? 7 : 9);
  const p = g.getAttribute('position');
  const s = r * 37;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    const k = 1 + bump * (Math.sin(x * 2.6 + s) * Math.sin(y * 2.9 + s * 1.7) + Math.sin(z * 3.3 + s * 0.6) * 0.6);
    p.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Toit : lisse s'il est rond, à pans francs s'il a peu de côtés. */
const cone = (r: number, h: number, seg: number) => (seg > 6 ? new THREE.ConeGeometry(r, h, 24) : toCreasedNormals(new THREE.ConeGeometry(r, h, seg), 0.5));

/**
 * Feuillage touffu : des centaines de petites feuilles posées sur des boules,
 * éclairées comme un volume unique et dégradées de l'ombre vers la lumière.
 */
function foliage(balls: [number, number, number, number][], color: number, leaf = 0.2, density = 34): THREE.Mesh {
  const rnd = seeded(balls.length * 11 + color % 101 + balls[0][3] * 50);
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const lows = balls.map((b) => b[1] - b[3]), highs = balls.map((b) => b[1] + b[3]);
  const lo = Math.min(...lows), hi = Math.max(...highs);
  const base = new THREE.Color(color), dark = base.clone().multiplyScalar(0.5).lerp(new THREE.Color(0x1d5a5a), 0.25), light = base.clone().lerp(new THREE.Color(0xf4ff8a), 0.42), c = new THREE.Color();
  const n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), o = new THREE.Vector3();
  const tint = (y: number, j: number) => { const k = (y - lo) / (hi - lo); return k < 0.5 ? c.copy(dark).lerp(base, k * 2 + j) : c.copy(base).lerp(light, k * 2 - 1 + j); };
  for (const [x, y, z, r] of balls) {
    // Cœur plein, pour ne pas voir au travers.
    const core = blob(r * 0.9, 0.08).toNonIndexed(), cp = core.getAttribute('position'), cn = core.getAttribute('normal');
    for (let i = 0; i < cp.count; i++) {
      pos.push(cp.getX(i) + x, cp.getY(i) + y, cp.getZ(i) + z);
      nor.push(cn.getX(i), cn.getY(i), cn.getZ(i));
      tint(cp.getY(i) + y, -0.18).toArray(col, col.length);
    }
    const count = Math.round(density * r * r * (far ? 4 : 9));
    for (let i = 0; i < count; i++) {
      n.randomDirection();
      n.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
      o.set(x, y, z).addScaledVector(n, r * (0.9 + rnd() * 0.16));
      if (balls.some((q) => q[3] !== r && Math.hypot(o.x - q[0], o.y - q[1], o.z - q[2]) < q[3] * 0.85)) continue;
      t.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize();
      b.crossVectors(n, t).addScaledVector(n, 0.55).normalize(); // pointe relevée
      const s = leaf * (far ? 1.6 : 1.12) * (0.7 + rnd() * 0.6);
      const quad = [[0, -0.6], [0.5, 0.05], [0, 0.95], [-0.5, 0.05]].map(([u, w]) => v.copy(o).addScaledVector(t, u * s).addScaledVector(b, w * s).toArray());
      tint(o.y, (rnd() - 0.5) * 0.35);
      for (const k of [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]) { pos.push(...quad[k]); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return mesh(g, vertexMat, [0, 0, 0]);
}

/** Palme : ruban courbe et dentelé qui retombe. */
function frond(len: number, color: number): THREE.Mesh {
  const SEG = 9, pos: number[] = [], nor: number[] = [], col: number[] = [];
  const base = new THREE.Color(color), tip = base.clone().lerp(new THREE.Color(0xe8f28a), 0.45), c = new THREE.Color();
  const at = (i: number, s: number): number[] => {
    const u = i / SEG, w = Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI) * 0.36 * (i % 2 ? 1 : 0.72);
    return [s * w, 0.55 * Math.sin(u * 2.2) - u * u * 1.35 - Math.abs(s) * w * 0.35, u * len];
  };
  for (let i = 0; i < SEG; i++) for (const s of [-1, 1]) {
    const a = at(i, 0), b = at(i, s), d = at(i + 1, 0), e = at(i + 1, s);
    for (const tri of [[a, b, d], [b, e, d]]) for (const order of [[0, 1, 2], [2, 1, 0]]) for (const k of order) {
      pos.push(...tri[k]); nor.push(s * 0.35, 0.9, 0.25);
      c.copy(base).lerp(tip, tri[k][2] / len).multiplyScalar(tri[k][0] ? 1.08 : 0.8).toArray(col, col.length);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return mesh(g, vertexMat, [0, 0, 0]);
}
const group = (...parts: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...parts); return g; };

/** Étoile à huit branches, en épaisseur. */
export function starGeometry(r: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const k = i % 2 ? r * 0.765 : r;
    if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(k, 0);
  }
  s.closePath();
  const e = depth * 0.35;
  return toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: depth - e * 2, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelOffset: -e, bevelSegments: 3 }).translate(0, 0, -depth / 2 + e), 0.7);
}

/** Mur percé d'un arc brisé, pour les portes et les façades. */
function archWall(w: number, h: number, depth: number, openW: number, openH: number, color: number): THREE.Mesh {
  const s = new THREE.Shape();
  // Un seul contour, ouvert en bas : un trou au ras du bord ne supporterait pas les arêtes arrondies.
  const r = openW / 2, spring = openH * 0.5;
  s.moveTo(-w / 2, 0); s.lineTo(-r, 0); s.lineTo(-r, spring);
  s.quadraticCurveTo(-r, openH - r * 0.35, 0, openH);
  s.quadraticCurveTo(r, openH - r * 0.35, r, spring);
  s.lineTo(r, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  const e = Math.min(0.08, depth * 0.3);
  return mesh(toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: depth - e * 2, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -depth / 2 + e), 0.8), mat(color), [0, 0, 0]);
}

function slab(w: number, d: number, h: number, r: number, color: number, top: number): THREE.Mesh {
  const s = new THREE.Shape();
  const x = w / 2, y = d / 2, e = Math.min(0.12, h * 0.42);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - e * 2, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelOffset: -e, bevelSegments: 3, curveSegments: 6 }).rotateX(-Math.PI / 2).translate(0, top - h + e, 0);
  return mesh(toCreasedNormals(g, 0.9), mat(color), [0, 0, 0]);
}

/** Rocher suspendu sous une île : couches irrégulières, plus sombres vers la pointe. */
function rockBody(w: number, d: number, from: number, rock: number): THREE.Mesh {
  const SEG = far ? 24 : 40, LAY = far ? 8 : 12, s = w * 3.1 + d * 1.7;
  const h = Math.min(w, d) * 0.85;
  const g = new THREE.CylinderGeometry(1, 1, 1, SEG, LAY);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const light = new THREE.Color(rock).multiplyScalar(1.25), dark = new THREE.Color(rock).multiplyScalar(0.55), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), t = 0.5 - p.getY(i);
    const layer = Math.round(t * LAY);
    const a = Math.atan2(z, x);
    const k = 0.5 + 0.5 * Math.sin(a * 3 + s + t * 5) * Math.cos(a * 7 + s * 2 - t * 9);
    const n = 6 - Math.min(1, t * 2) * 4; // du rectangle arrondi vers le cercle
    const r = Math.hypot(x, z) < 0.01 ? 0 : (Math.abs(Math.cos(a)) ** n + Math.abs(Math.sin(a)) ** n) ** (-1 / n);
    const profile = (layer ? 0.86 + k * 0.14 + Math.sin(a * 5 + t * 8 + w) * 0.05 + Math.sin(t * 26) * 0.035 : 1) * (0.06 + 0.94 * (1 - t) ** 0.8);
    p.setXYZ(i, Math.cos(a) * r * (w / 2 - 0.25) * profile, from - t * h - (layer ? (k - 0.5) * 0.5 : 0), Math.sin(a) * r * (d / 2 - 0.25) * profile);
    c.copy(light).lerp(dark, Math.min(1, t * 1.2)).multiplyScalar(layer % 3 === 1 ? 1.16 : 0.97).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const smooth = mergeVertices(g, 1e-3); // sans couture
  smooth.computeVertexNormals();
  return mesh(smooth, vertexMat, [0, 0, 0]);
}

/** Île flottante : herbe ou sable, bord de terre, puis rocher. */
export function islet(w: number, d: number, top: number, thick: number, rock = 0xa9805c): THREE.Group {
  const lip = Math.min(0.5, thick * 0.5);
  const g = group(slab(w, d, lip, 0.6, top, 0), slab(w - 0.35, d - 0.35, thick - lip + 0.1, 0.6, new THREE.Color(rock).multiplyScalar(1.15).getHex(), -lip + 0.05), rockBody(w, d, -thick, rock));
  // Mottes qui débordent, pour casser la ligne droite du bord.
  const rnd = seeded(w + d * 3);
  const n = Math.round((w + d) * 1.5);
  for (let i = 0; i < n; i++) {
    const side = i % 4, u = rnd() - 0.5, s = 0.16 + rnd() * 0.26;
    const [x, z] = side < 2 ? [u * (w - 1.4), (side ? 1 : -1) * (d / 2 - 0.05)] : [(side === 2 ? 1 : -1) * (w / 2 - 0.05), u * (d - 1.4)];
    const tuft = mesh(blob(s), mat(top), [x, -lip - s * 0.15, z]);
    tuft.scale.set(side < 2 ? 1.2 : 0.35, 0.9 + rnd() * 0.8, side < 2 ? 0.35 : 1.2);
    g.add(tuft);
  }
  return g;
}

export function platform(w: number, d: number, color: number, accent: number): THREE.Group {
  const dark = new THREE.Color(color).multiplyScalar(0.8).getHex();
  const g = group(slab(w, d, 0.32, 0.22, color, 0), slab(w - 0.3, d - 0.3, 0.26, 0.2, accent, -0.3), slab(w * 0.72, d * 0.72, 0.02, 0.15, dark, 0.012), slab(w * 0.64, d * 0.64, 0.02, 0.15, color, 0.022));
  const rock = rockBody(w * 0.8, d * 0.8, -0.55, 0xa9805c);
  rock.scale.y = 0.75;
  rock.position.y = -0.1;
  g.add(rock);
  return g;
}

export function gate(accent: number): { root: THREE.Group; doors: [THREE.Group, THREE.Group] } {
  const stone = 0xf0e2c4;
  const root = group(archWall(5.4, 5.4, 0.8, 3, 4.3, stone), box(5.8, 0.35, 1.1, accent, [0, 5.55, 0]));
  for (const s of [-1, 1]) {
    root.add(box(4.3, 2.4, 0.5, stone, [s * 4.85, 1.2, 0]), box(4.3, 0.2, 0.7, accent, [s * 4.85, 2.5, 0]));
    const star = mesh(starGeometry(0.42, 0.12), mat(0xf2b134, 0.35), [s * 2.05, 4.6, 0.45]);
    root.add(star);
  }
  const doors = [-1, 1].map((s) => {
    const leaf = box(1.5, 4.3, 0.16, 0x7a4a2a, [-s * 0.75, 2.15, 0]);
    const inlay = mesh(starGeometry(0.42, 0.08), mat(0xf2b134, 0.25), [-s * 0.75, 2.2, 0.1]);
    const hinge = group(leaf, inlay);
    hinge.position.set(s * 1.5, 0, -0.1);
    return hinge;
  }) as [THREE.Group, THREE.Group];
  root.add(...doors);
  return { root, doors };
}

/** Passerelle de planches entre deux étapes, en escalier doux si elle monte ; l'origine est le bord de départ. */
export function walkway(w: number, dx: number, dy: number, length: number, accent: number): THREE.Group {
  const g = new THREE.Group();
  const n = Math.max(3, Math.round(length / 0.4)), step = length / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    g.add(box(w, 0.22, step * 0.94, i % 2 ? 0xb98a58 : 0xc99a66, [dx * t, dy * t - 0.11, -length * t]));
  }
  for (const s of [-1, 1]) {
    const rail = box(0.14, 0.14, Math.hypot(dx, dy, length), accent, [dx / 2 + s * (w / 2 + 0.02), dy / 2 + 0.06, -length / 2]);
    rail.rotation.set(Math.atan2(dy, Math.hypot(dx, length)), Math.atan2(-dx, length), 0, 'YXZ');
    g.add(rail);
  }
  return g;
}

export function bridge(accent: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 10; i++) g.add(box(3.6, 0.25, 0.7, i % 2 ? 0xb98a58 : 0xc99a66, [0, -0.125, -3.6 + i * 0.8]));
  for (const s of [-1, 1]) {
    g.add(box(0.15, 0.15, 8, accent, [s * 1.9, 0.75, 0]));
    for (let i = 0; i < 5; i++) g.add(box(0.15, 1, 0.15, accent, [s * 1.9, 0.3, -3.7 + i * 1.85]));
  }
  return g;
}

/** Fleur à cinq pétales tournée vers le ciel. */
function flower(r: number, c: number, x: number, y: number, z: number): THREE.Group {
  const g = group(ball(r * 0.42, 0xffc93c, [0, r * 0.2, 0], 0, 8));
  for (let i = 0; i < 5; i++) {
    const p = ball(r * 0.52, c, [Math.cos(i * 1.257) * r * 0.62, 0, Math.sin(i * 1.257) * r * 0.62], 0, 8);
    p.scale.y = 0.45;
    g.add(p);
  }
  g.position.set(x, y, z);
  g.rotation.set(z * 0.9, 0, -x * 0.9);
  return g;
}

function palm(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) g.add(cyl(0.17, 0.23, 0.85, i % 2 ? 0xb07a48 : 0xc18c58, [i * i * 0.02, 0.4 + i * 0.8, 0], 14));
  for (let i = 0; i < 11; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(0.35, 4.1, 0);
    pivot.rotation.y = (i / 11) * Math.PI * 2;
    pivot.add(frond(i % 2 ? 2.3 : 1.9, i % 2 ? 0x3fae5a : 0x63c45c));
    g.add(pivot);
  }
  for (const [x, z] of [[0.15, 0.2], [0.5, 0.15], [0.35, -0.22]]) g.add(ball(0.14, 0xa8562a, [x, 3.9, z]));
  return g;
}

function lantern(): THREE.Group {
  return group(
    cyl(0.08, 0.14, 1.5, 0x3a3350, [0, 0.75, 0], 6),
    cyl(0.28, 0.2, 0.55, 0xffc65c, [0, 1.8, 0], 8, 1.6),
    mesh(cone(0.36, 0.4, 8), mat(0xb5803a), [0, 2.27, 0]),
    cyl(0.3, 0.3, 0.08, 0xb5803a, [0, 1.5, 0], 8),
  );
}

export function prop(type: PropType, accent: number): THREE.Group {
  switch (type) {
    case 'tree': return group(cyl(0.2, 0.34, 1.7, 0x9a6b45, [0, 0.8, 0], 12),
      foliage([[0, 2.45, 0, 1.02], [0.72, 2.2, 0.25, 0.68], [-0.7, 2.15, 0.15, 0.7], [0.1, 2.15, -0.72, 0.66], [0.15, 3.2, 0.05, 0.72], [-0.1, 2.05, 0.75, 0.62]], 0x5cbf4e));
    case 'palm': return palm();
    case 'bush': return group(foliage([[0, 0.38, 0, 0.5], [0.42, 0.28, 0.12, 0.36], [-0.4, 0.27, 0.1, 0.38], [0.05, 0.28, 0.4, 0.34]], 0x55b85a, 0.15, 60),
      ...[[0.3, 0.72, 0.32, 0xff7f9c], [-0.32, 0.62, 0.36, 0xffd34d], [0.02, 0.92, 0.1, 0xff7f9c], [0.62, 0.5, 0.3, 0xffffff], [-0.6, 0.52, 0.28, 0xff7f9c], [0.1, 0.52, 0.72, 0xffd34d]].map(([x, y, z, c]) => flower(0.13, c, x, y, z)));
    case 'fountain': return group(cyl(1.6, 1.7, 0.6, 0xe9dcc0, [0, 0.3, 0], 8), cyl(1.4, 1.4, 0.06, 0x4fb3d9, [0, 0.6, 0], 8, 0.15),
      cyl(0.18, 0.25, 1.3, 0xe9dcc0, [0, 0.9, 0], 8), cyl(0.7, 0.3, 0.25, accent, [0, 1.55, 0], 8), cyl(0.6, 0.6, 0.05, 0x4fb3d9, [0, 1.68, 0], 8, 0.15));
    case 'stall': {
      const seller = person({ robe: 0x5b6fa8, hat: 0xf2b134, style: 'turban' }).root;
      seller.position.set(0, 0, -0.45);
      const g = group(seller, box(2.2, 0.9, 1.1, 0x9a6a3c, [0, 0.45, 0.4]));
      for (const x of [-1, 1]) for (const z of [-0.95, 0.95]) g.add(box(0.12, 2.2, 0.12, 0x7a4f2c, [x, 1.1, z]));
      for (let i = 0; i < 5; i++) {
        const strip = box(0.5, 0.08, 2.4, i % 2 ? 0xfff3dc : accent, [-1 + i * 0.5, 2.35, 0]);
        strip.rotation.x = 0.15;
        g.add(strip);
      }
      [0xe8743b, 0xf2b134, 0x6cb35e, 0xc0392b].forEach((c, i) => g.add(ball(0.2, c, [-0.75 + i * 0.5, 1.05, 0.45])));
      return g;
    }
    case 'granary': return group(cyl(1, 1.1, 2.2, 0xe2c08a, [0, 1.1, 0], 10), mesh(cone(1.3, 1, 10), mat(0xa8713a), [0, 2.7, 0]),
      box(0.6, 1, 0.1, 0x7a4f2c, [0, 0.6, 1.05]));
    case 'lantern': return lantern();
    case 'tent': {
      const roof = mesh(cone(2.05, 1.1, 4), mat(0xffffff), [0, 2, 0]);
      roof.rotation.y = Math.PI / 4;
      return group(box(2.7, 1.5, 2.7, 0xfaf5e8, [0, 0.75, 0]), roof, box(0.9, 1.2, 0.06, accent, [0, 0.6, 1.36]));
    }
    case 'box': return group(box(1, 0.7, 0.8, 0x7a4a2a, [0, 0.35, 0]), box(1.06, 0.22, 0.86, 0xf2b134, [0, 0.8, 0], 0.25),
      box(0.4, 0.05, 0.12, 0x2a1a10, [0, 0.92, 0]));
    case 'well': {
      const g = group(cyl(0.75, 0.8, 0.75, 0xe0cfa8, [0, 0.37, 0], 10), cyl(0.58, 0.58, 0.04, 0x3f9fc4, [0, 0.74, 0], 10), cyl(0.07, 0.07, 1.5, 0x7a5535, [0, 1.75, 0], 6));
      (g.children[2] as THREE.Mesh).rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) g.add(box(0.12, 1.4, 0.12, 0x7a5535, [s * 0.7, 1.2, 0]));
      const roof = mesh(cone(1.2, 0.7, 4), mat(accent), [0, 2.2, 0]);
      roof.rotation.y = Math.PI / 4;
      g.add(roof, cyl(0.14, 0.11, 0.24, 0x9a6a3c, [0, 1.2, 0], 8), cyl(0.015, 0.015, 0.45, 0xd9c79a, [0, 1.52, 0], 4));
      return g;
    }
    case 'bench': return group(box(0.5, 0.1, 1.6, 0x9a6a3c, [0, 0.45, 0]), box(0.4, 0.4, 0.15, 0xe9dcc0, [0, 0.2, -0.6]), box(0.4, 0.4, 0.15, 0xe9dcc0, [0, 0.2, 0.6]));
    case 'pots': return group(cyl(0.2, 0.28, 0.6, 0xc8754a, [0, 0.3, 0], 9), cyl(0.16, 0.12, 0.14, 0xb8623a, [0, 0.66, 0], 9),
      cyl(0.16, 0.22, 0.4, 0xd98f5c, [0.42, 0.2, 0.22], 9), cyl(0.18, 0.14, 0.3, accent, [-0.36, 0.15, 0.26], 9), ball(0.2, 0x4f9a52, [-0.36, 0.4, 0.26]), ball(0.07, 0xf27a8a, [-0.28, 0.56, 0.34]));
    case 'crate': return group(box(0.8, 0.6, 0.8, 0xa8713a, [0, 0.3, 0]), box(0.84, 0.08, 0.84, 0x7a4f2c, [0, 0.1, 0]), box(0.84, 0.08, 0.84, 0x7a4f2c, [0, 0.52, 0]),
      ...[[-0.2, -0.2], [0.2, -0.15], [0, 0.2], [-0.22, 0.18], [0.24, 0.2]].map(([x, z], i) => ball(0.17, [0xe8743b, 0xf2b134, 0xc0392b][i % 3], [x, 0.66, z])));
    case 'meal': {
      const g = group(slab(2.4, 1.7, 0.04, 0.1, 0xa83a3a, 0.04), slab(2.1, 1.4, 0.04, 0.1, 0xf2d7a0, 0.055), cyl(0.55, 0.5, 0.22, 0x9a6a3c, [0, 0.16, 0], 14));
      [[0, 0, 0x8a4424], [0.3, 0.1, 0xf6ead0], [-0.28, 0.16, 0xe8743b], [0.05, -0.32, 0x6cb35e], [-0.2, -0.22, 0xf2b134]].forEach(([x, z, c]) =>
        g.add(cyl(0.13, 0.08, 0.07, 0xffffff, [x, 0.3, z], 10), ball(0.09, c, [x, 0.34, z])));
      for (const [x, z] of [[-0.9, 0.5], [0.9, 0.5], [-0.9, -0.5], [0.9, -0.5]]) g.add(slab(0.42, 0.42, 0.1, 0.1, accent, 0.15).translateX(x).translateZ(z));
      return g;
    }
    case 'camel': {
      const fur = 0xc99a62, dark = 0xa87a48;
      const neck = cyl(0.13, 0.2, 1, fur, [0, 1.6, 0.95], 8);
      neck.rotation.x = 0.55;
      const g = group(box(0.62, 0.65, 1.5, fur, [0, 1.25, 0]), mesh(blob(0.42), mat(fur), [0, 1.65, -0.1]), neck,
        box(0.24, 0.26, 0.5, fur, [0, 2.1, 1.35]), box(0.2, 0.16, 0.14, dark, [0, 2.03, 1.62]), box(0.72, 0.12, 0.8, accent, [0, 1.62, -0.1]),
        box(0.74, 0.5, 0.6, 0xc0392b, [0, 1.38, -0.1]), cyl(0.03, 0.04, 0.6, dark, [0, 1.2, -0.8], 5));
      for (const x of [-0.2, 0.2]) { g.add(box(0.06, 0.12, 0.05, dark, [x * 0.55, 2.28, 1.18])); for (const z of [-0.55, 0.55]) g.add(box(0.16, 0.95, 0.16, dark, [x, 0.47, z])); }
      return g;
    }
    case 'sheep': {
      const wool = 0xfffaf0, skin = 0x5a4636;
      const g = group(...[[0, 0.62, 0, 0.38], [0, 0.66, -0.3, 0.32], [0, 0.66, 0.28, 0.32], [0.18, 0.72, 0, 0.28], [-0.18, 0.72, 0, 0.28]].map(([x, y, z, r]) => mesh(blob(r, 0.16), mat(wool), [x, y, z])),
        ball(0.19, skin, [0, 0.82, 0.62]), ball(0.17, wool, [0, 0.98, 0.54]));
      for (const x of [-1, 1]) { const ear = ball(0.09, skin, [x * 0.21, 0.86, 0.58]); ear.scale.set(1.3, 0.5, 0.7); g.add(ear); for (const z of [-0.26, 0.26]) g.add(cyl(0.055, 0.055, 0.36, skin, [x * 0.17, 0.18, z], 8)); }
      return g;
    }
    case 'rock': {
      const tone = 0xc4ad98;
      const g = group(mesh(blob(0.72, 0.2), mat(tone), [0, 0.3, 0]), mesh(blob(0.42, 0.18), mat(0xb39c88), [0.62, 0.18, 0.34]), mesh(blob(0.3, 0.18), mat(0xd6c2ae), [-0.6, 0.12, 0.4]));
      g.children[0].scale.set(1, 0.95, 0.9);
      return g;
    }
    case 'shelf': {
      const wood = 0xa8713a, g = group(box(2, 2.2, 0.1, 0x8a5a2b, [0, 1.1, -0.26]));
      for (const x of [-0.98, 0.98]) g.add(box(0.12, 2.3, 0.62, wood, [x, 1.15, 0]));
      for (let k = 0; k < 4; k++) g.add(box(2, 0.1, 0.6, wood, [0, 0.1 + k * 0.7, 0]));
      const tones = [accent, 0xe8743b, 0xf2b134, 0x3f7f9f, 0xb5485a, 0xfff3dc];
      for (let k = 0; k < 3; k++) for (let i = 0; i < 7; i++) {
        const h = 0.4 + ((i * 5 + k * 3) % 4) * 0.045;
        g.add(box(0.17, h, 0.36, tones[(i * 2 + k) % 6], [-0.74 + i * 0.245, 0.15 + k * 0.7 + h / 2, 0.02]));
      }
      return g;
    }
    case 'desk': {
      const g = group(box(1.3, 0.1, 0.8, 0xb5803a, [0, 0.55, 0]), box(0.55, 0.02, 0.42, 0xfffaf0, [-0.15, 0.62, 0.05]), cyl(0.08, 0.1, 0.13, 0x2a3350, [0.35, 0.66, -0.05], 10));
      for (const x of [-0.5, 0.5]) for (const z of [-0.28, 0.28]) g.add(box(0.1, 0.52, 0.1, 0x8a5a2b, [x, 0.26, z]));
      const pen = cyl(0.018, 0.008, 0.36, 0xd9a83a, [0.37, 0.86, -0.05], 6);
      pen.rotation.z = -0.3;
      g.add(pen);
      return g;
    }
    case 'hive': {
      const g = group(box(0.9, 0.12, 0.9, 0x9a6a3c, [0, 0.36, 0]));
      for (const x of [-0.32, 0.32]) for (const z of [-0.32, 0.32]) g.add(box(0.1, 0.34, 0.1, 0x8a5a2b, [x, 0.17, z]));
      [[0.42, 0.4], [0.44, 0.38], [0.4, 0.32], [0.31, 0.2], [0.18, 0.05]].forEach(([a, b], i) => g.add(cyl(b, a, 0.2, i % 2 ? 0xe0a63c : 0xf2bf55, [0, 0.52 + i * 0.18, 0], 16)));
      const door = ball(0.1, 0x4a2f18, [0, 0.58, 0.4]);
      door.scale.z = 0.4;
      g.add(door);
      for (const [x, y, z] of [[0.55, 1.1, 0.35], [-0.5, 0.9, 0.5], [0.15, 1.5, 0.45]]) g.add(ball(0.055, 0xffc21f, [x, y, z]), ball(0.04, 0x3a2a18, [x, y, z + 0.06]), box(0.14, 0.015, 0.06, 0xffffff, [x, y + 0.06, z]));
      return g;
    }
    case 'arch': {
      const g = new THREE.Group();
      for (const s of [-1, 1]) g.add(box(0.7, 3, 0.7, 0xf0e2c4, [s * 2.6, 1.5, 0]));
      const curve = new THREE.CatmullRomCurve3([[-2.6, 3], [-2.2, 4.1], [-1.1, 5], [0, 5.5], [1.1, 5], [2.2, 4.1], [2.6, 3]]
        .map(([x, y]) => new THREE.Vector3(x, y, 0)));
      g.add(mesh(new THREE.TubeGeometry(curve, 28, 0.24, 6), mat(0xffe08a, 0.9), [0, 0, 0]));
      return g;
    }
  }
}

function dome(r: number, color: number, p: P3): THREE.Group {
  const g = group(mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(color), [0, 0, 0]),
    cyl(0.05, 0.05, r * 0.5, 0xf2b134, [0, r * 1.2, 0], 5));
  g.position.set(...p);
  return g;
}

function minaret(h: number, accent: number, p: P3): THREE.Group {
  const g = group(box(1.8, h * 0.6, 1.8, 0xf3ead6, [0, h * 0.3, 0]), box(2.3, 0.3, 2.3, accent, [0, h * 0.6, 0]),
    cyl(0.7, 0.75, h * 0.3, 0xf3ead6, [0, h * 0.75, 0], 8), cyl(1, 1, 0.25, accent, [0, h * 0.9, 0], 8), dome(0.75, accent, [0, h * 0.92, 0]));
  g.position.set(...p);
  return g;
}

export function crescent(r: number): THREE.Mesh {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0.6, Math.PI * 2 - 0.6, false);
  const x = Math.cos(0.6) * r, y = Math.sin(0.6) * r;
  s.quadraticCurveTo(-r * 0.45, -y * 0.9, -r * 0.45, 0);
  s.quadraticCurveTo(-r * 0.45, y * 0.9, x, y);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: r * 0.15, bevelEnabled: false, curveSegments: 24 }),
    new THREE.MeshBasicMaterial({ color: 0xfff2c9, fog: false, transparent: true, opacity: 0 }));
  m.rotation.z = 0.5;
  m.name = 'moon';
  return m;
}

/** Habitant ou point d'eau à animer sur un décor lointain (coordonnées locales au décor). */
export interface Walker { obj: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; phase: number }
export interface Backdrop { root: THREE.Group; walkers: Walker[] }

const fallMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: clock },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += (1.-uv.y)*(1.-uv.y)*1.6; p.x *= 1. + (1.-uv.y)*.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.); }',
  fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float s = sin(vUv.x*38. + sin(vUv.y*9.+uTime*2.)*.7) * .5 + sin(vUv.y*46. + uTime*9. + vUv.x*13.)*.5; vec3 c = mix(vec3(.42,.76,.88), vec3(.95,.99,1.), smoothstep(.0,.8,s)); float edge = smoothstep(0.,.14,vUv.x)*smoothstep(1.,.86,vUv.x); gl_FragColor = vec4(c, .85*edge*smoothstep(0.,.45,vUv.y)); }',
});
/** Cascade qui tombe du bord d'une île vers la mer. */
function waterfall(w: number, h: number): THREE.Mesh {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 14).translate(0, -h / 2, 0), fallMat);
}

/** Grands décors inaccessibles, posés autour de chaque île. */
export function backdrop(scene: SceneId, accent: number, index: number): Backdrop {
  far = true;
  try { return buildBackdrop(scene, accent, index); } finally { far = false; }
}

/** Montagne aux flancs irréguliers ; `snow` blanchit le sommet. */
function mountain(r: number, h: number, color: number, snow = false): THREE.Mesh {
  const SEG = 36, LAY = 14, g = new THREE.CylinderGeometry(1, 1, 1, SEG, LAY);
  const p = g.getAttribute('position'), col: number[] = [], c = new THREE.Color();
  const dark = new THREE.Color(color).multiplyScalar(0.72), light = new THREE.Color(color).lerp(new THREE.Color(0xfff0d8), 0.35);
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, flat = Math.hypot(p.getX(i), p.getZ(i)) < 0.01, a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 + 0.16 * Math.sin(a * 3 + r) + 0.09 * Math.sin(a * 7 + t * 6) + 0.05 * Math.sin(a * 13 - t * 9);
    const q = flat ? 0 : r * k * (0.07 + 0.93 * (1 - t) ** 1.25);
    p.setXYZ(i, Math.cos(a) * q, t * h * (flat && t > 0.5 ? 1.03 : 1), Math.sin(a) * q);
    c.copy(dark).lerp(light, t);
    if (snow && t > 0.62 + 0.07 * Math.sin(a * 5)) c.setHex(0xffffff);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const smooth = mergeVertices(g, 1e-3);
  smooth.computeVertexNormals();
  return mesh(smooth, vertexMat, [0, 0, 0]);
}

/** Pose un élément dans un décor. */
const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0, s = 1): T => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); return o; };

/** Façade d'arcades posée sur z. */
function arcade(n: number, step: number, h: number, color: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) g.add(put(archWall(step, h, 0.6, step * 0.66, h * 0.8, color), (i - (n - 1) / 2) * step, 0, 0));
  return g;
}

/** Grand décor d'arrivée, au bout du dernier pont : toujours hors d'atteinte. */
export function finale(world: WorldId): THREE.Group {
  far = true;
  try {
    const plaza = islet(54, 40, world === 'coran' ? 0x9edf8f : 0xf7f3ea, 2);
    if (world === 'piliers') {
      plaza.add(box(11, 12, 12, 0x17171a, [0, 6, 0]), box(11.15, 1, 12.15, 0xd9a83a, [0, 9, 0], 0.25), box(11.8, 0.5, 12.8, 0xd8d2c4, [0, 0.25, 0]));
      plaza.add(put(arcade(11, 4.6, 7, 0xf3ead6), 0, 0, -17));
      for (const x of [-25, 25]) plaza.add(minaret(26, 0xc9b58a, [x, 0, -15]));
    } else if (world === 'sira') {
      // Médine aujourd'hui : arcades, minarets blancs et grands parasols.
      plaza.add(box(44, 8, 9, 0xfaf4e6, [0, 4, -13]), box(45, 0.7, 10, 0xd9b26f, [0, 8.2, -13]), put(arcade(9, 4.8, 7, 0xffffff), 0, 0, -8.2), box(43, 5.6, 0.2, 0x8a7a68, [0, 2.8, -8.45]));
      for (const [x, z] of [[-24, -9], [24, -9], [-12.5, -16], [12.5, -16]]) plaza.add(minaret(27, 0xd9b26f, [x, 0, z]));
      for (const x of [-15, -5, 5, 15]) for (const z of [1, 10]) {
        const top = mesh(cone(4.2, 1.3, 4), mat(0xfffaf0), [0, 0, 0]);
        top.rotation.x = Math.PI;
        const spin = group(top);
        plaza.add(put(spin, x, 6.4, z, Math.PI / 4), cyl(0.16, 0.24, 6, 0xd9b26f, [x, 3, z]));
      }
    } else {
      // La grande bibliothèque : le savoir au bout du voyage.
      plaza.add(box(30, 9, 12, 0xfff4dc, [0, 4.5, -8]), box(31, 0.8, 13, 0x0f9f9a, [0, 9.2, -8]), cyl(8, 8, 2.4, 0xfff4dc, [0, 10.6, -8], 24), dome(7.6, 0x14b0a6, [0, 11.6, -8]),
        put(arcade(6, 4.8, 8, 0xffffff), 0, 0, -1.8), box(28, 6.2, 0.2, 0x35506b, [0, 3.1, -2.05]));
      for (const x of [-19, 19]) plaza.add(box(7, 6, 10, 0xfff4dc, [x, 3, -8]), dome(3.2, 0xf2b134, [x, 6, -8]));
      for (const x of [-20, -12, 12, 20]) plaza.add(put(prop('tree', 0), x, 0, 7, x, 2));
    }
    const out = new THREE.Group();
    out.add(put(bake(plaza), 0, -4, -125));
    return out;
  } finally { far = false; }
}

function buildBackdrop(scene: SceneId, accent: number, index: number): Backdrop {
  const g = new THREE.Group();
  const walkers: Walker[] = [];
  const looks: Look[] = [
    { robe: 0xc2572b, hat: 0xffffff, style: 'cap' }, { robe: 0x7a4a8c, hat: 0xe7b7c8, style: 'scarf' }, { robe: 0x5b6fa8, hat: 0xf2b134, style: 'turban' },
    { robe: 0xf7f3ea, hat: 0xffffff, style: 'cap' }, { robe: 0x2f7a68, hat: 0xf6ead0, style: 'scarf' },
  ];
  /** Fusionne le décor, puis y ajoute promeneurs [x1, z1, x2, z2] et cascade. */
  const at = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0, paths: [number, number, number, number][] = [], fall?: [number, number, number]) => {
    const b = o instanceof THREE.Mesh ? o : bake(o);
    b.position.set(x, y, z);
    b.rotation.y = ry;
    paths.forEach(([ax, az, bx, bz], i) => {
      const obj = bake(person(looks[(i + index * 2 + walkers.length) % looks.length]).root);
      if (i % 3 === 2) obj.scale.setScalar(0.7); // un enfant
      b.add(obj);
      walkers.push({ obj, a: new THREE.Vector3(ax, 0, az), b: new THREE.Vector3(bx, 0, bz), phase: i * 3.7 + walkers.length });
    });
    if (fall) { const f = waterfall(fall[2], 30); f.position.set(fall[0], 0.02, fall[1]); b.add(f); }
    g.add(b);
    return b;
  };
  if (scene === 'waterfalls') {
    for (const [x, y, z, s] of [[-20, -3, -14, 9], [21, -1, -26, 11], [-22, 2, -40, 8]]) {
      const i = islet(s, s, 0x86cf5f, 1);
      i.add(prop('tree', accent));
      const t = prop('tree', accent); t.position.set(s * 0.25, 0, -s * 0.25); i.add(t);
      const b = prop('bush', accent); b.position.set(-s * 0.3, 0, s * 0.2); i.add(b);
      const pond = cyl(s * 0.2, s * 0.2, 0.06, 0x5fb9d6, [0, 0.02, s * 0.3], 14, 0.12); i.add(pond, box(s * 0.16, 0.05, s * 0.25, 0x5fb9d6, [0, 0.02, s * 0.4], 0.12));
      at(i, x, y, z, 0, [[-s * 0.35, -s * 0.05, s * 0.35, 0]], [0, s / 2 + 0.04, s * 0.17]);
    }
  } else if (scene === 'mosque') {
    const m = islet(20, 16, 0x8fd39a, 1.5);
    m.add(box(12, 5, 8, 0xf3ead6, [0, 2.5, 0]), box(12.6, 0.4, 8.6, accent, [0, 5.1, 0]), cyl(3.1, 3.1, 0.8, 0xf3ead6, [0, 5.6, 0], 16),
      dome(3, accent, [0, 6, 0]), dome(1.1, accent, [-4.4, 5.3, 2.4]), dome(1.1, accent, [4.4, 5.3, 2.4]), minaret(14, accent, [7.6, 0, 2]));
    for (let i = -2; i <= 2; i++) { const a = archWall(2.2, 3.6, 0.3, 1.4, 2.9, 0xfffaf0); a.position.set(i * 2.25, 0, 4.2); m.add(a); m.add(box(1.4, 2.6, 0.05, 0x35506b, [i * 2.25, 1.3, 4.04])); }
    at(m, 21, 0, -26, -Math.PI / 2 + 0.35, [[-8, 6.4, 6, 6], [5, 7, -5, 6.8], [-3, 5.6, 0, 7], [8.5, 5, 8.5, -4]]);
    const i = islet(9, 9, 0x8fd39a, 1); i.add(prop('palm', accent), cyl(2, 2, 0.06, 0x5fb9d6, [1.6, 0.02, 2.2], 14, 0.12), box(1.2, 0.05, 2.2, 0x5fb9d6, [1.6, 0.02, 3.4], 0.12)); at(i, -19, 1, -20, 0, [[-3, -3, 3, -2]], [1.6, 4.54, 1.2]);
  } else if (scene === 'souk') {
    const souk = (x: number, z: number, ry: number) => {
      const m = islet(16, 9, 0xf2c987, 1.2);
      [[-5, 3.4], [-1.6, 4.6], [2, 3], [5.4, 4]].forEach(([hx, h], k) => {
        m.add(box(3.2, h, 4, k % 2 ? 0xe8c990 : 0xdcb277, [hx, h / 2, -1.5]), box(0.8, 1.5, 0.1, 0x6b4226, [hx, 0.75, 0.55]),
          box(0.6, 0.6, 0.1, 0x3f7f7a, [hx + 0.8, h - 0.9, 0.55]));
        if (k % 2) m.add(dome(1.2, 0x3f7f7a, [hx, h, -1.5]));
      });
      at(m, x, -1, z, ry, [[-7, 1.6, 6, 2], [6.5, 2.8, -4, 3], [-2, 3.6, 3, 3.4], [0, 1.4, 7, 1.6], [-6, 3.2, -1, 2.4]]);
    };
    souk(-20, -22, Math.PI / 2 - 0.2); souk(21, -32, -Math.PI / 2 + 0.2);
  } else if (scene === 'nightIsles') {
    const moon = crescent(7); at(moon, -26, 30, -95);
    for (const [x, y, z] of [[-17, 0, -12], [18, 2, -22], [-19, 3, -32], [17, 1, -42]]) {
      const i = islet(6, 6, 0x4c87a3, 0.8, 0x4a4668); i.add(prop('lantern', accent));
      const l = prop('lantern', accent); l.position.set(1.5, 0, 1.2); i.add(l); at(i, x, y, z, 0, [[-2, -1.6, 2, -1.8]]);
    }
  } else if (scene === 'camps') {
    for (const [x, y, z] of [[-22, -2, -16], [23, -1, -30], [-22, 1, -44]]) {
      const i = islet(13, 11, 0xf6d9a0, 1);
      for (const [tx, tz] of [[-3.5, -2.5], [0, -2.5], [3.5, -2.5], [-3.5, 1.5], [0, 1.5], [3.5, 1.5]]) {
        const t = prop('tent', accent); t.position.set(tx, 0, tz); i.add(t);
      }
      const c = prop('camel', accent); c.position.set(5, 0, 3.8); c.rotation.y = -1.2; i.add(c);
      at(i, x, y, z, 0, [[-5, 4, 3, 4.2], [4, 0, -5, -0.3], [-2, 3.2, 1, 3]]);
    }
  } else if (scene === 'flocks') {
    for (const [x, y, z] of [[-21, -2, -15], [22, -1, -31]]) {
      const i = islet(14, 11, 0xf3cf94, 1);
      i.add(put(mountain(4, 6.5, 0xc08a62), -3.4, -0.1, -2.6), put(mountain(2.6, 3.6, 0xb58058), 0.6, -0.1, -3.4), put(prop('tent', accent), 3.6, 0, -2.4), put(prop('palm', accent), 5.6, 0, 0.6));
      [[-4, 2.6, 1], [-1.6, 3.6, 2.4], [1.2, 2.2, -0.7], [3.6, 3.6, 0.2]].forEach(([a, b, r]) => i.add(put(prop('sheep', accent), a, 0, b, r)));
      at(i, x, y, z, x > 0 ? -0.4 : 0.4, [[-5, 4.6, 4, 4.8]]);
    }
    const m = islet(20, 16, 0xe6bd84, 1.5);
    m.add(put(mountain(7, 12, 0xb98260), -2, -0.1, -1), put(mountain(5, 8, 0xc79068), 5, -0.1, 0), put(mountain(4, 6, 0xb07a58), -6.5, -0.1, 3));
    at(m, -27, -4, -44);
  } else if (scene === 'mountain') {
    at(crescent(6), 26, 30, -92);
    const m = islet(30, 26, 0x7d78b4, 2, 0x5c5488);
    m.add(put(mountain(12, 25, 0x8d86c0), 0, -0.2, -2), put(mountain(7, 11, 0x7f78b2), 9, -0.2, 3), put(mountain(6, 8, 0x766fa8), -9, -0.2, 4));
    // La grotte : une simple ouverture dans la roche, tournée vers le parcours.
    const mouth = ball(1.7, 0x15122e, [0, 14.5, 4.2], 0, 20);
    mouth.scale.set(0.8, 1, 0.36);
    mouth.rotation.x = -0.42; // suit la pente
    m.add(mouth, put(mesh(blob(0.95, 0.2), mat(0x9a93cc), [0, 0, 0]), 1.6, 13.1, 4.2), put(mesh(blob(0.8, 0.2), mat(0x9a93cc), [0, 0, 0]), -1.6, 13, 4.3));
    for (let i = 0; i < 9; i++) m.add(box(1.5, 0.3, 0.7, 0xc9c2ea, [Math.sin(i * 1.1) * 2.6, 1.6 + i * 1.35, 9.4 - i * 0.68]));
    at(m, -30, -6, -34, 1.05);
    for (const [x, y, z] of [[17, 1, -14], [19, 4, -36]]) { const i = islet(6, 6, 0x7d78b4, 0.8, 0x5c5488); i.add(put(prop('lantern', accent), 1.4, 0, 1), put(prop('rock', accent), -1.2, 0, -0.8, 1, 1.4)); at(i, x, y, z, 0, [[-2, 1.8, 1, 2.2]]); }
  } else if (scene === 'dunes') {
    const dune = (w: number, d: number, h: number, c: number) => { const m = mesh(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(c), [0, 0, 0]); const g = group(m); m.scale.set(w, h, d); return g; };
    for (const [x, y, z, r] of [[-22, -4, -20, 0.3], [23, -6, -36, -0.3]]) {
      const i = islet(18, 14, 0xf5bf7c, 1.2);
      i.add(put(dune(5, 3, 2.6, 0xf0b06a), -3.4, -0.05, -3.4), put(dune(4, 2.4, 1.8, 0xf8ca8c), 3.6, -0.05, -4), put(dune(3, 2, 1.2, 0xeaa862), 6, -0.05, 0.6));
      [-4.6, -1, 2.6].forEach((cx) => i.add(put(prop('camel', accent), cx, 0, 2.8, Math.PI / 2)));
      i.add(put(prop('palm', accent), -7.4, 0, 0.4));
      at(i, x, y, z, r, [[-7.4, 3.4, -6.2, 3.4], [-6, 5, 5, 5.2]]);
    }
    const m = islet(20, 18, 0xe8a86a, 1.5);
    const mouth = ball(1.3, 0x3a1f1a, [0, 6.4, 3.9], 0, 20);
    mouth.scale.set(1.1, 0.8, 0.45);
    mouth.rotation.x = -0.5;
    m.add(put(mountain(8, 13, 0xb86a48), 0, -0.2, 0), put(mountain(4.5, 7, 0xa85e40), 6, -0.2, 2), mouth);
    at(m, 27, -3, -14, -1.1);
  } else if (scene === 'oasis') {
    const grove = (x: number, y: number, z: number) => {
      const i = islet(13, 11, 0xb9d873, 1);
      for (const [a, b, s] of [[-4.4, -3, 1], [-1.4, -3.8, 1.2], [2, -3, 0.95], [4.6, -1.4, 1.1], [-5, 1, 1.05]]) i.add(put(prop('palm', accent), a, 0, b, a * 3, s));
      i.add(box(3, 2.4, 2.6, 0xe2b98a, [2.4, 1.2, 1.4]), box(0.7, 1.4, 0.1, 0x7a4f2c, [2.4, 0.7, 2.72]), cyl(1.9, 1.9, 0.06, 0x5fb9d6, [-1.8, 0.03, 2], 18, 0.12));
      at(i, x, y, z, 0, [[-4.6, 4.4, 5, 4.4], [5.4, 3.6, -0.4, 3.6]], [-1.8, 5.54, 1.4]);
    };
    grove(-20, -1, -12); grove(21, 1, -42);
    // Une première mosquée toute simple : briques de terre, troncs et palmes.
    const m = islet(20, 15, 0xc7dc82, 1.3), clay = 0xe0b684;
    m.add(box(13, 2.8, 0.7, clay, [0, 1.4, -4.6]), box(0.7, 2.8, 9, clay, [-6.4, 1.4, -0.4]), box(0.7, 2.8, 9, clay, [6.4, 1.4, -0.4]), box(4.6, 2.8, 0.7, clay, [-4.2, 1.4, 4]), box(4.6, 2.8, 0.7, clay, [4.2, 1.4, 4]));
    for (let k = 0; k < 9; k++) m.add(box(1.5, 0.16, 4.6, k % 2 ? 0x8fae4a : 0xa9c45e, [-5.6 + k * 1.4, 3, -2.8]));
    for (let k = 0; k < 5; k++) m.add(cyl(0.2, 0.26, 2.9, 0xa8744a, [-5 + k * 2.5, 1.45, -0.7]));
    m.add(put(prop('palm', accent), -8.4, 0, 3, 1, 1.1), put(prop('palm', accent), 8.4, 0, -3, 2, 1.2));
    at(m, 23, -1, -20, -1.1, [[-7, 5.8, 7, 5.6], [5, 6.4, -4, 6.4], [0, 5, 0, 1]]);
  } else if (scene === 'roses') {
    for (const [x, y, z, r] of [[-20, -1, -14, 0.3], [21, 0, -26, -0.3], [-21, 2, -42, 0.2]]) {
      const i = islet(13, 11, 0x93d66b, 1);
      i.add(box(3.8, 2.8, 3, 0xfff1e2, [-2.6, 1.4, -2.4]), box(4.2, 0.3, 3.4, accent, [-2.6, 2.9, -2.4]), box(0.8, 1.5, 0.1, 0x9a6a3c, [-2.6, 0.75, -0.86]), put(prop('tree', accent), 3.6, 0, -2.6));
      for (let k = 0; k < 7; k++) i.add(put(prop('bush', accent), -4.8 + k * 1.6, 0, 1.4 + Math.sin(k * 2) * 0.5, k, 0.9));
      at(i, x, y, z, r, [[-5, 3.4, 5, 3.6], [4, 4.4, -3, 4.4], [-1, 3, 2, 4]]);
    }
  } else if (scene === 'stars') {
    at(crescent(9), -20, 32, -98);
    for (const [x, y, z, s] of [[-17, 1, -10, 7], [18, 3, -20, 8], [-20, 5, -34, 8], [18, 2, -44, 7]]) {
      const i = islet(s, s, 0x4a7fb0, 0.9, 0x4a4678);
      i.add(put(prop('lantern', accent), -1.6, 0, 1.6), put(prop('lantern', accent), 1.8, 0, 1), put(prop('palm', accent), 1.4, 0, -1.8));
      for (let k = 0; k < 5; k++) i.add(put(mesh(starGeometry(0.42, 0.16), mat(0xffe08a, 1), [0, 0, 0]), Math.cos(k * 1.26) * s * 0.62, 4.6 + Math.sin(k * 2.2) * 1.2, Math.sin(k * 1.26) * s * 0.5, k));
      at(i, x, y, z, 0, [[-2.4, -0.6, 2.2, -0.4]]);
    }
  } else if (scene === 'library') {
    for (const [x, z, r] of [[-21, -16, 1.2], [22, -34, -1.2]]) {
      const i = islet(18, 12, 0x7fd6b4, 1.2);
      i.add(box(12, 5, 4, 0xfff4dc, [0, 2.5, -2.6]), box(12.6, 0.4, 4.6, accent, [0, 5.1, -2.6]), dome(2.2, accent, [0, 5.3, -2.6]), put(arcade(5, 2.4, 4, 0xffffff), 0, 0, -0.3), box(11.6, 3.2, 0.1, 0x35506b, [0, 1.6, -0.58]));
      for (const a of [-7.4, 7.4]) i.add(put(prop('shelf', accent), a, 0, 1.4, 0, 1.3));
      i.add(put(prop('desk', accent), -2.6, 0, 3), put(prop('desk', accent), 2.6, 0, 3));
      at(i, x, 1, z, r, [[-6, 4.6, 6, 4.4], [4, 2, -4, 1.8]]);
    }
    const t = islet(8, 8, 0x7fd6b4, 1);
    for (let k = 0; k < 4; k++) t.add(put(prop('shelf', accent), Math.sin(k * 1.571) * 1.5, 0, Math.cos(k * 1.571) * 1.5, k * 1.571, 1.5));
    at(t, 18, 0, -8, 0, [[-3, 3, 3, 3]]);
  } else if (scene === 'ark') {
    // L'arche posée sur la montagne, sans personne à bord.
    const m = islet(24, 18, 0xcfd47c, 1.5);
    m.add(put(mountain(8, 5, 0xa88a68), 0, -0.2, 0));
    const hull = mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0x9a5f34), [0, 7.2, 0]);
    hull.scale.set(8, 4, 3);
    const deck = cyl(1, 1, 0.3, 0xd9a066, [0, 7.25, 0], 28);
    deck.scale.set(8.1, 1, 3.1);
    m.add(hull, deck, box(7, 2, 2.6, 0xb98050, [0, 8.4, 0]), box(7.6, 0.4, 3.4, 0x7a4a2a, [0, 9.6, 0]));
    for (let k = -2; k <= 2; k++) m.add(box(0.6, 0.7, 0.1, 0x4a2f1c, [k * 1.3, 8.4, 1.32]));
    m.add(put(prop('palm', accent), -9, 0, 4), put(prop('tree', accent), 9, 0, 3));
    at(m, -26, -4, -24, 1, [[-9, 7, 8, 7.2]]);
    // La baleine, dans une grande vasque de mer suspendue.
    const w = islet(20, 17, 0xe9dc8f, 1.4), navy = 0x3f6fae;
    w.add(cyl(7.2, 7.2, 0.08, 0x3fa9d6, [0, 0.03, 0], 32, 0.1));
    const body = ball(1, navy, [0, 0.9, 0], 0, 28), belly = ball(1, 0xdcebf6, [0.3, 0.45, 0], 0, 24);
    body.scale.set(4.6, 2.3, 2.3); belly.scale.set(4.1, 2, 2.05);
    const tail = cyl(0.5, 1, 3, navy, [-4.8, 1.8, 0], 14);
    tail.rotation.z = 0.9;
    w.add(body, belly, tail);
    for (const k of [-1, 1]) { const f = ball(1, navy, [-6.3, 3.1, k * 0.9]); f.scale.set(0.7, 0.2, 1.2); f.rotation.y = k * 0.5; w.add(f, ball(0.17, 0x16202e, [3.4, 1.25, k * 1.62])); }
    for (let k = 0; k < 6; k++) w.add(ball(0.3 - k * 0.02, 0xdff5ff, [1.4 + Math.sin(k * 2) * k * 0.13, 3.4 + k * 0.42, Math.cos(k * 2) * k * 0.13], 0.2));
    w.add(put(prop('palm', accent), 7.6, 0, -6.4), put(prop('rock', accent), -8, 0, 6, 0, 1.4));
    at(w, 24, -5, -32, -0.5, [], [0, 8.54, 3]);
  } else if (scene === 'hives') {
    for (const [x, y, z, r] of [[-20, -1, -13, 0.3], [21, 0, -40, -0.3]]) {
      const i = islet(13, 11, 0x9ddc58, 1);
      for (let k = 0; k < 5; k++) i.add(put(prop('hive', accent), -4.6 + k * 2.3, 0, -1 + (k % 2) * 1.4, 0, 1.3));
      i.add(put(prop('tree', accent), -4.4, 0, -3.8), put(prop('tree', accent), 4.2, 0, -3.8, 2, 1.15));
      for (let k = 0; k < 5; k++) i.add(put(prop('bush', accent), -4.8 + k * 2.4, 0, 2.6, k, 0.8));
      at(i, x, y, z, r, [[-5, 4.2, 5, 4.2]]);
    }
    const m = islet(26, 20, 0x8fd35c, 1.6);
    m.add(put(mountain(8, 16, 0x8f9fb0, true), -2, -0.2, -3), put(mountain(6, 11, 0x9aa8b8, true), 6, -0.2, -3), put(mountain(5, 8, 0x8595a6, true), -9, -0.2, -1), cyl(3.4, 3.4, 0.06, 0x5fb9d6, [0, 0.03, 6], 22, 0.12), box(3, 0.05, 3, 0x5fb9d6, [0, 0.03, 8.6], 0.12));
    at(m, 27, -4, -18, -0.8, [], [0, 10.04, 2.8]);
  } else {
    for (const [x, y, z, r] of [[-21, -1, -18, 1.1], [22, 1, -32, -1.1]]) {
      const i = islet(19, 14, 0x83d487, 1.2);
      i.add(box(13, 4.4, 3.4, 0xfdeee0, [0, 2.2, -4.4]), box(13.6, 0.4, 4, accent, [0, 4.6, -4.4]), put(arcade(6, 2.15, 3.8, 0xffffff), 0, 0, -2.4), box(12.6, 3, 0.1, 0x4a4668, [0, 1.5, -2.68]), dome(1.6, accent, [0, 4.8, -4.4]));
      for (let k = 0; k < 6; k++) i.add(put(prop('desk', accent), -4 + (k % 3) * 4, 0, 0.8 + Math.floor(k / 3) * 2.4));
      i.add(put(prop('tree', accent), -8, 0, 1.6), put(prop('tree', accent), 8, 0, 2.4, 1));
      at(i, x, y, z, r, [[-6, 5.4, 6, 5.2], [5, 2, -5, 2], [2, 4.4, -2, 4.4]]);
    }
  }
  return { root: g, walkers };
}

export interface Look { robe?: number; hat?: number; style?: 'cap' | 'turban' | 'scarf'; pack?: boolean }

/** Personnage fictif, volontairement sans traits du visage. */
export function person({ robe = 0x1f8a7a, hat = 0xf6ead0, style = 'cap', pack = false }: Look = {}) {
  const skin = 0xe0a878, sand = 0xf6ead0, trim = 0xf2b134;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const head = new THREE.Group();
  head.position.y = 1.06;
  head.scale.setScalar(1.34);
  const inHead = (...parts: THREE.Object3D[]) => parts.forEach((o) => { o.position.y -= 1.06; head.add(o); });
  body.add(head);
  const lathe = (pts: [number, number][], c: number) => mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 18), mat(c), [0, 0, 0]);
  body.add(lathe([[0.001, 0.3], [0.33, 0.3], [0.35, 0.34], [0.3, 0.5], [0.24, 0.68], [0.25, 0.86], [0.23, 1], [0.12, 1.08], [0.001, 1.09]], robe),
    lathe([[0.335, 0.29], [0.36, 0.31], [0.355, 0.37], [0.335, 0.38]], trim), cyl(0.255, 0.265, 0.08, trim, [0, 0.68, 0], 18));
  inHead(ball(0.25, skin, [0, 1.27, 0], 0, 24));
  if (style === 'scarf') {
    const hood = ball(0.285, hat, [0, 1.3, -0.045], 0, 20);
    inHead(hood);
    body.add(lathe([[0.31, 0.88], [0.33, 0.93], [0.29, 1.06], [0.24, 1.18]], hat));
  } else if (style === 'turban') {
    for (const [y, r] of [[1.4, 0.2], [1.47, 0.17], [1.53, 0.11]]) {
      const ring = mesh(new THREE.TorusGeometry(r, 0.075, 8, 18), mat(hat), [0, y, 0]);
      ring.rotation.set(Math.PI / 2 + 0.12, 0, 0);
      inHead(ring);
    }
  } else {
    inHead(lathe([[0.255, 1.33], [0.262, 1.36], [0.24, 1.5], [0.2, 1.54], [0.001, 1.555]], hat), lathe([[0.262, 1.33], [0.272, 1.35], [0.266, 1.39]], trim));
  }
  const scarf: THREE.Group[] = [];
  if (pack) {
    const neck = mesh(new THREE.TorusGeometry(0.17, 0.065, 8, 18), mat(0xe8743b), [0, 1.08, 0]);
    neck.rotation.x = Math.PI / 2;
    body.add(neck, box(0.36, 0.4, 0.2, 0x9a6a3c, [0, 0.86, -0.31]), box(0.38, 0.14, 0.23, 0x7a4f2c, [0, 1, -0.31]), cyl(0.08, 0.08, 0.44, 0x2b6cb0, [0, 1.14, -0.3], 12));
    (body.children[body.children.length - 1] as THREE.Mesh).rotation.z = Math.PI / 2;
    // Pan d'écharpe en trois segments qui flotte derrière le héros.
    let parent: THREE.Object3D = body;
    for (let i = 0; i < 3; i++) {
      const s = group(box(0.15 - i * 0.015, 0.035, 0.2, i % 2 ? 0xf08a52 : 0xe8743b, [0, 0, -0.1]));
      s.position.set(i ? 0 : 0.17, i ? 0 : 1.1, i ? -0.19 : -0.08);
      parent.add(s);
      parent = s;
      scarf.push(s);
    }
  }
  const limb = (x: number, y: number, len: number, r: number, c: number, tip: THREE.Mesh) => {
    const g = group(cyl(r, r * 1.15, len, c, [0, -len / 2, 0], 10), tip);
    g.position.set(x, y, 0);
    body.add(g);
    return g;
  };
  const shoe = () => { const m = ball(0.1, 0x7a4a2a, [0, -0.31, 0.04], 0, 12); m.scale.set(0.85, 0.6, 1.35); return m; };
  const legs = [limb(-0.13, 0.37, 0.3, 0.065, sand, shoe()), limb(0.13, 0.37, 0.3, 0.065, sand, shoe())];
  const arms = [-1, 1].map((s) => limb(s * 0.27, 1, 0.34, 0.07, robe, ball(0.075, skin, [0, -0.38, 0], 0, 12)));
  for (const [i, a] of arms.entries()) a.rotation.z = i ? 0.12 : -0.12;
  return { root, body, legs, arms, scarf };
}

/** Repère flottant au-dessus d'un villageois ou d'un objet à trouver. */
export function marker(size = 0.2): THREE.Mesh {
  const m = mesh(new THREE.OctahedronGeometry(size), mat(0xf2b134, 0.9), [0, 0, 0]);
  m.scale.y = 1.5;
  m.castShadow = false;
  return m;
}

/** Objets des mini-quêtes, posés au sol. */
export function item(type: ItemType): THREE.Group {
  switch (type) {
    case 'seeds': return group(cyl(0.16, 0.26, 0.42, 0xc99a66, [0, 0.21, 0], 8), cyl(0.2, 0.14, 0.12, 0xb98a58, [0, 0.48, 0], 8),
      cyl(0.17, 0.17, 0.05, 0x4f9a52, [0, 0.41, 0], 8));
    case 'jug': {
      const handle = mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 10), mat(0xb8623a), [0.25, 0.36, 0]);
      return group(cyl(0.24, 0.15, 0.36, 0xc8754a, [0, 0.18, 0], 10), cyl(0.1, 0.24, 0.16, 0xc8754a, [0, 0.44, 0], 10),
        cyl(0.13, 0.1, 0.1, 0xb8623a, [0, 0.56, 0], 10), handle);
    }
    case 'cat': {
      const fur = 0xe39a4c, g = group(box(0.26, 0.26, 0.48, fur, [0, 0.27, 0]), ball(0.17, fur, [0, 0.47, 0.27]), box(0.16, 0.14, 0.06, 0xfff3dc, [0, 0.24, 0.24]));
      for (const s of [-1, 1]) {
        g.add(mesh(cone(0.065, 0.13, 4), mat(fur), [s * 0.09, 0.66, 0.27]), ball(0.025, 0x1a1a1a, [s * 0.065, 0.5, 0.425], 0, 6));
        for (const z of [-0.17, 0.17]) g.add(box(0.08, 0.16, 0.08, 0xfff3dc, [s * 0.08, 0.08, z]));
      }
      const tail = cyl(0.035, 0.045, 0.42, 0xc97f35, [0, 0.52, -0.3], 6);
      tail.rotation.x = -0.35;
      g.add(tail);
      return g;
    }
    case 'dates': {
      const g = group(cyl(0.32, 0.22, 0.26, 0xb98a58, [0, 0.13, 0], 10), cyl(0.34, 0.34, 0.05, 0x9a6a3c, [0, 0.26, 0], 10));
      for (let i = 0; i < 7; i++) g.add(ball(0.09, i % 2 ? 0x6b2f1a : 0x8a4424, [Math.cos(i) * 0.17, 0.3 + (i % 3) * 0.03, Math.sin(i) * 0.17], 0, 6));
      return g;
    }
    case 'lamb': { const g = prop('sheep', 0xffffff); g.scale.setScalar(0.62); return group(g); }
    case 'lamp': return group(cyl(0.16, 0.2, 0.1, 0xb5803a, [0, 0.05, 0]), cyl(0.15, 0.13, 0.3, 0xffc65c, [0, 0.25, 0], 10, 1.4), mesh(cone(0.19, 0.18, 8), mat(0xb5803a), [0, 0.49, 0]),
      mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 12), mat(0xb5803a), [0, 0.62, 0]));
    case 'bread': {
      const g = group(cyl(0.34, 0.26, 0.16, 0xb98a58, [0, 0.08, 0], 14));
      for (const [x, y, z] of [[-0.1, 0.2, 0], [0.12, 0.25, 0.05], [0, 0.32, -0.05]]) { const b = ball(0.22, 0xe8b060, [x, y, z]); b.scale.y = 0.35; g.add(b); }
      return g;
    }
    case 'sapling': return group(cyl(0.2, 0.15, 0.26, 0xc8754a, [0, 0.13, 0]), cyl(0.025, 0.035, 0.34, 0x8a5a2b, [0, 0.4, 0], 8), foliage([[0, 0.64, 0, 0.17], [0.11, 0.56, 0.04, 0.11], [-0.11, 0.57, 0, 0.11]], 0x5cbf4e, 0.09, 150));
    case 'scope': {
      const tube = group(cyl(0.08, 0.08, 0.4, 0x2b4a7a, [0, 0, 0]), cyl(0.11, 0.11, 0.24, 0xd9a83a, [0, 0.3, 0]));
      tube.rotation.x = 1;
      tube.position.y = 0.52;
      const g = group(tube);
      for (let i = 0; i < 3; i++) { const leg = cyl(0.02, 0.025, 0.55, 0x8a5a2b, [Math.sin(i * 2.1) * 0.13, 0.25, Math.cos(i * 2.1) * 0.13], 6); leg.rotation.set(-Math.cos(i * 2.1) * 0.4, 0, Math.sin(i * 2.1) * 0.4); g.add(leg); }
      return g;
    }
    case 'quill': {
      const pen = group(cyl(0.02, 0.01, 0.5, 0xd9a83a, [0, 0.25, 0], 6));
      const plume = ball(0.14, 0xffffff, [0, 0.5, 0]);
      plume.scale.set(0.5, 1.7, 0.16);
      pen.add(plume);
      pen.position.set(0.02, 0.2, 0);
      pen.rotation.z = -0.35;
      return group(cyl(0.13, 0.17, 0.24, 0x2a3350, [0, 0.12, 0], 12), pen);
    }
    case 'net': {
      const g = group(mesh(blob(0.26, 0.2), mat(0x4f9a8f), [0, 0.14, 0]));
      g.children[0].scale.y = 0.55;
      for (let i = 0; i < 4; i++) { const r = mesh(new THREE.TorusGeometry(0.2 + i * 0.025, 0.018, 6, 16), mat(0xdff5ea), [0, 0.17, 0]); r.rotation.set(1.2 + i * 0.25, i * 0.9, 0); g.add(r); }
      for (let i = 0; i < 3; i++) g.add(ball(0.07, 0xf0703c, [Math.cos(i * 2.1) * 0.28, 0.12, Math.sin(i * 2.1) * 0.28]));
      return g;
    }
    case 'flowers': return group(cyl(0.2, 0.15, 0.26, 0xc8754a, [0, 0.13, 0]), flower(0.13, 0xff7f9c, 0, 0.48, 0), flower(0.11, 0xffffff, 0.15, 0.4, 0.06), flower(0.11, 0xb58be0, -0.14, 0.4, 0.08),
      cyl(0.015, 0.015, 0.24, 0x4f9a52, [0, 0.36, 0], 6), ball(0.13, 0x5cbf4e, [0, 0.29, 0]));
    case 'glasses': {
      const g = new THREE.Group();
      for (const x of [-0.17, 0.17]) { g.add(mesh(new THREE.TorusGeometry(0.13, 0.028, 8, 20), mat(0x7b4fc0), [x, 0.2, 0]), box(0.025, 0.025, 0.34, 0x7b4fc0, [x * 1.75, 0.24, -0.17])); }
      g.add(box(0.1, 0.03, 0.03, 0x7b4fc0, [0, 0.22, 0]));
      return g;
    }
    case 'bag': return group(box(0.5, 0.36, 0.26, 0x8a5a2b, [0, 0.18, 0]), box(0.52, 0.16, 0.28, 0xb5803a, [0, 0.32, 0]),
      box(0.08, 0.1, 0.03, 0xf2b134, [0, 0.24, 0.15]), box(0.3, 0.05, 0.05, 0x6b4226, [0, 0.45, 0]));
  }
}

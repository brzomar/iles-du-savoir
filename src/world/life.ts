// Animaux, habitants, eau et bateaux : purement décoratif, aucune règle du jeu ici.
import * as THREE from 'three';
import type { Vec3 } from '../game/physics';
import { bake, ball, blob, box, clock, cyl, mat, type Walker } from './builders';
import type { Level } from './level';

/** Matière battant des ailes : la distance à l'axe du corps règle l'amplitude. */
function flapMaterial(speed: number, amp: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += abs(position.x) * sin(uTime*${speed.toFixed(1)} + float(gl_InstanceID)*1.7) * ${amp.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `flap-${speed}-${amp}`;
  return m;
}

function wingGeometry(span: number, chord: number, body: number): THREE.BufferGeometry {
  const p: number[] = [];
  for (const s of [-1, 1]) p.push(0, 0, chord, s * span, 0, -chord * 0.3, 0, 0, -chord * 0.6);
  p.push(-body, 0, 0, 0, 0, chord * 1.7, body, 0, 0, -body, 0, 0, body, 0, 0, 0, 0, -chord * 1.6);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

interface Pigeon { root: THREE.Group; wings: THREE.Mesh[]; home: THREE.Vector3; vel: THREE.Vector3; away: number; phase: number }
interface Flyer { center: THREE.Vector3; r: number; speed: number; phase: number; h: number }

export class Life {
  /** Vrai pendant l'image où des pigeons s'envolent, pour le bruitage. */
  startled = false;
  private birds: THREE.InstancedMesh;
  private butterflies: THREE.InstancedMesh;
  private drops: THREE.InstancedMesh;
  private flocks: Flyer[] = [];
  private flutter: Flyer[] = [];
  private pigeons: Pigeon[] = [];
  private boats: { obj: THREE.Object3D; x: number; z: number; phase: number }[] = [];
  private fountain: Vec3;
  private o = new THREE.Object3D();

  constructor(private root: THREE.Group, level: Level, private walkers: Walker[], low: boolean) {
    const c = new THREE.Color();
    for (let i = 0; i < 5; i++) for (let k = 0; k < (low ? 4 : 7); k++) {
      this.flocks.push({ center: new THREE.Vector3((i % 2 ? 9 : -11), 11 + i * 1.5, -20 - i * 52), r: 15 + k * 1.3, speed: (i % 2 ? 0.16 : -0.19), phase: k * 0.16 + i, h: k * 0.35 });
    }
    this.birds = new THREE.InstancedMesh(wingGeometry(0.85, 0.32, 0.09), flapMaterial(8, 0.55), this.flocks.length);
    this.flocks.forEach((_, i) => this.birds.setColorAt(i, c.setHex(i % 3 ? 0xffffff : 0xdfe6ea)));

    for (const [i, n] of [[0, 9], [1, 5]]) for (let k = 0; k < n; k++) {
      const isl = level.islands[i], end = k % 2;
      this.flutter.push({ center: new THREE.Vector3((k % 3 - 1) * 4.2, (end ? isl.endY : isl.y) + 0.9, isl.z - (end ? 39 : 5) - (k % 4)), r: 1 + (k % 3) * 0.5, speed: 0.7 + (k % 4) * 0.12, phase: k * 2.1, h: 0.4 });
    }
    this.butterflies = new THREE.InstancedMesh(wingGeometry(0.17, 0.13, 0.015), flapMaterial(17, 1.1), this.flutter.length);
    this.flutter.forEach((_, i) => this.butterflies.setColorAt(i, c.setHex([0xff8c42, 0x5bc0eb, 0xffd23f, 0xf25f9c][i % 4])));

    this.drops = new THREE.InstancedMesh(blob(0.06), mat(0xbfeaf7, 0.35), 36);
    for (const m of [this.birds, this.butterflies, this.drops]) { m.frustumCulled = false; root.add(m); }
    this.fountain = level.islands.flatMap((i) => i.props).find((p) => p.type === 'fountain')!.pos;

    for (const [i, end, x, z] of [[0, 1, 2.6, -37.5], [1, 0, 1.6, -9.6], [2, 0, 2.6, -6.6], [4, 0, -2.4, -6]]) {
      const isl = level.islands[i];
      for (let k = 0; k < (low ? 3 : 5); k++) this.addPigeon(new THREE.Vector3(x + Math.cos(k * 2.3) * (0.5 + k * 0.13), end ? isl.endY : isl.y, isl.z + z + Math.sin(k * 2.3) * (0.5 + k * 0.13)), k);
    }

    for (let i = 0; i < 7; i++) {
      const hull = new THREE.Group();
      const h = cyl(1.1, 0.5, 5, 0x7a4a2a, [0, 0.4, 0], 6);
      h.rotation.x = Math.PI / 2;
      h.scale.set(1, 1, 0.6);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5.5, 3), mat(i % 2 ? 0xfaf0dc : 0xf2c078));
      sail.position.set(0, 4.2, 0);
      sail.scale.x = 0.12;
      hull.add(h, box(1.5, 0.15, 4, 0xb98a58, [0, 0.9, 0]), cyl(0.09, 0.09, 6.5, 0x5a3a20, [0, 3.6, 0], 6), sail);
      const obj = bake(hull);
      obj.scale.setScalar(1.8);
      root.add(obj);
      this.boats.push({ obj, x: (i % 2 ? 1 : -1) * (26 + (i * 17) % 40), z: 10 - i * 44, phase: i * 1.9 });
    }
  }

  private addPigeon(home: THREE.Vector3, k: number): void {
    const tone = k % 3 ? 0xa9b4c2 : 0xf4f1ea;
    const src = new THREE.Group();
    const b = ball(0.14, tone, [0, 0.17, 0]);
    b.scale.set(0.8, 0.85, 1.35);
    const tail = box(0.11, 0.03, 0.17, 0x7f8a99, [0, 0.18, -0.23]);
    src.add(b, tail, ball(0.075, k % 3 ? 0x6f8f8a : tone, [0, 0.31, 0.15]), box(0.025, 0.025, 0.06, 0xe0913a, [0, 0.3, 0.24]), box(0.02, 0.08, 0.02, 0xd9694a, [-0.04, 0.04, 0]), box(0.02, 0.08, 0.02, 0xd9694a, [0.04, 0.04, 0]));
    const root = bake(src);
    const wings = [-1, 1].map((s) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.2).translate(s * 0.15, 0, 0), mat(0x8d99a8));
      w.position.set(s * 0.07, 0.22, 0);
      root.add(w);
      return w;
    });
    root.position.copy(home);
    root.rotation.y = k * 1.9;
    this.root.add(root);
    this.pigeons.push({ root, wings, home, vel: new THREE.Vector3(), away: 0, phase: k * 1.3 });
  }

  update(dt: number, t: number, p: Vec3): void {
    const { o } = this;
    this.flocks.forEach((f, i) => {
      const a = f.phase + t * f.speed;
      o.position.set(f.center.x + Math.cos(a) * f.r, f.center.y + f.h + Math.sin(t * 0.8 + i) * 0.5, f.center.z + Math.sin(a) * f.r);
      o.rotation.set(0, -a + (f.speed > 0 ? 0 : Math.PI), 0);
      o.updateMatrix();
      this.birds.setMatrixAt(i, o.matrix);
    });
    this.flutter.forEach((f, i) => {
      const a = f.phase + t * f.speed;
      const x = f.center.x + Math.cos(a) * f.r + Math.sin(a * 2.3) * 0.4, z = f.center.z + Math.sin(a * 1.3) * f.r;
      o.rotation.set(0, Math.atan2(-Math.sin(a), Math.cos(a * 1.3)), 0);
      o.position.set(x, f.center.y + Math.sin(a * 3.1) * f.h, z);
      o.updateMatrix();
      this.butterflies.setMatrixAt(i, o.matrix);
    });
    o.rotation.set(0, 0, 0);
    for (let i = 0; i < 36; i++) {
      const k = (t * 1.1 + i / 36) % 1, a = i * 2.4;
      o.position.set(this.fountain.x + Math.cos(a) * k * 1.05, this.fountain.y + 1.72 + k * 1.9 - k * k * 3, this.fountain.z + Math.sin(a) * k * 1.05);
      o.updateMatrix();
      this.drops.setMatrixAt(i, o.matrix);
    }
    for (const m of [this.birds, this.butterflies, this.drops]) m.instanceMatrix.needsUpdate = true;

    this.startled = false;
    for (const g of this.pigeons) this.updatePigeon(g, dt, t, p);

    for (const w of this.walkers) {
      // Aller-retour avec une courte pause à chaque bout.
      const len = w.a.distanceTo(w.b), s = (t * 0.9 + w.phase * 4) % (len * 2 + 5);
      const there = s < len + 2.5;
      const u = Math.min(1, there ? s / len : (s - len - 2.5) / len);
      const [from, to] = there ? [w.a, w.b] : [w.b, w.a];
      w.obj.position.lerpVectors(from, to, u);
      const moving = u < 1;
      w.obj.visible = Math.abs((w.obj.parent?.position.z ?? 0) + (w.obj.parent?.parent?.position.z ?? 0) - p.z) < 115;
      if (!w.obj.visible) continue;
      w.obj.position.y = moving ? Math.abs(Math.sin(t * 7 + w.phase)) * 0.06 : 0;
      w.obj.rotation.set(0, Math.atan2(to.x - from.x, to.z - from.z), moving ? Math.sin(t * 7 + w.phase) * 0.05 : 0);
    }
    for (const b of this.boats) {
      b.obj.position.set(b.x + Math.sin(t * 0.03 + b.phase) * 22, -30 + Math.sin(t * 0.9 + b.phase) * 0.25, b.z + Math.cos(t * 0.03 + b.phase) * 14);
      b.obj.rotation.set(Math.sin(t * 0.8 + b.phase) * 0.04, t * 0.03 + b.phase + Math.PI / 2, Math.sin(t + b.phase) * 0.06);
    }
  }

  private updatePigeon(g: Pigeon, dt: number, t: number, p: Vec3): void {
    const pos = g.root.position;
    g.root.visible = Math.hypot(pos.x - p.x, pos.z - p.z) < 45;
    if (!g.root.visible) return;
    const near = Math.hypot(g.home.x - p.x, g.home.z - p.z) < 2.6 && Math.abs(g.home.y - p.y) < 3;
    if (g.away === 0 && near) {
      g.away = 7 + g.phase;
      const a = Math.atan2(g.home.x - p.x, g.home.z - p.z) + Math.sin(g.phase * 5) * 0.6;
      g.vel.set(Math.sin(a) * 4, 4.2 + (g.phase % 1), Math.cos(a) * 4);
      g.root.rotation.y = a;
      this.startled = true;
    }
    if (g.away > 0) {
      g.away = Math.max(near ? 2.5 : 0.01, g.away - dt);
      if (g.away > 2) {
        if (pos.y < g.home.y + 9) pos.addScaledVector(g.vel, dt);
      } else {
        // Retour en douceur vers le point de départ.
        const to = g.home;
        g.root.rotation.y = Math.atan2(to.x - pos.x, to.z - pos.z);
        pos.lerp(to, 1 - Math.exp(-2.6 * dt));
        if (pos.distanceTo(to) < 0.06) { pos.copy(to); g.away = 0; }
      }
      const f = Math.sin(t * 26 + g.phase) * 0.9;
      g.wings[0].rotation.set(0, 0, -f);
      g.wings[1].rotation.set(0, 0, f);
      g.root.rotation.x = 0;
    } else {
      // Au sol : ailes repliées, petits coups de bec.
      g.wings[0].rotation.set(0, -1.25, 0.5);
      g.wings[1].rotation.set(0, 1.25, -0.5);
      g.root.rotation.x = Math.max(0, Math.sin(t * 1.7 + g.phase * 4)) ** 6 * Math.abs(Math.sin(t * 9)) * 0.55;
    }
  }
}

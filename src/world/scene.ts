import * as THREE from 'three';
import { groundBelow, type Vec3 } from '../game/physics';
import type { Player } from '../game/player';
import type { Quest } from '../game/quests';
import { backdrop, finale, bake, blob, bridge, clock, gate, islet, item, marker, mat, person, platform, prop, rim, starGeometry, type Walker } from './builders';
import { Life } from './life';
import { MOTES, decorate, motes, sea, windPlayer } from './terrain';
import { PILLARS, type IslandDef } from './islands';
import { BRIDGE_Z, GATE_Z, GROUND_D, GROUND_W, VIEW_Z, type Level } from './level';

type Person = ReturnType<typeof person>;
interface NpcView { who: Person; mark: THREE.Mesh; items: Map<string, THREE.Object3D>; reward: THREE.Object3D }
interface GateView { root: THREE.Group; doors: [THREE.Group, THREE.Group]; bridge: THREE.Group; open: number; target: number; y: number }

/** Vue 3D : lit l'état du niveau et du joueur, ne décide d'aucune règle. */
export class World {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
  readonly renderer: THREE.WebGLRenderer;
  private hemi = new THREE.HemisphereLight(0xffffff, 0xc9b090, 1.3);
  private sun = new THREE.DirectionalLight(0xffffff, 2.4);
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private nightStars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  /** Réglages allégés sur téléphone. */
  private low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  life: Life | null = null;
  /** Part de vue aérienne, de 0 à 1 : éclaircit la brume et le ciel. */
  overview = 0;
  private sea = sea();
  private motes = motes(this.low ? 50 : 110);
  private swayers: { obj: THREE.Object3D; phase: number }[] = [];
  private glows: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null = null;
  private lamps = [0, 1].map(() => new THREE.PointLight(0xffb04a, 0, 9, 1.6));
  private lampSpots: THREE.Vector3[] = [];
  private dustAt = 0;
  private slow = 12;
  private defs: IslandDef[] = PILLARS;
  /** Herbe, fleurs et ombres douces, masquées au loin où elles ne se voient plus. */
  private flora: { obj: THREE.Object3D; z: number }[] = [];
  private scale = 1;
  private hero = person({ pack: true });
  private npcs: NpcView[] = [];
  private blob: THREE.Mesh;
  private levelRoot = new THREE.Group();
  private movers: { obj: THREE.Object3D; solid: Level['solids'][number] }[] = [];
  private pickups = new Map<string, THREE.Mesh>();
  private gates: GateView[] = [];
  private sparks: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
  private night = 0;
  private squash = 0;
  private walk = 0;
  private moon: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.scene.environment = this.skyLight();
    this.scene.fog = new THREE.Fog(0xf8ecd0, 45, 210);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(this.low ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 3.5;
    this.sun.shadow.intensity = 0.72;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, halo: { value: new THREE.Color() } },
      vertexShader: 'varying float h; varying vec3 d; void main(){ d = position; h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; uniform vec3 halo; varying float h; varying vec3 d; void main(){ float g = pow(max(0., dot(normalize(d), normalize(vec3(-.3,.16,-1.)))), 7.); gl_FragColor = vec4(mix(bottom, top, smoothstep(-.06,.3,h)) + halo*g*.13,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    this.sky.renderOrder = -10; // toujours derrière, même pour les décors plus loin que le dôme
    const pts: number[] = [];
    for (let i = 0; i < 500; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(380);
      if (v.y > -40) pts.push(v.x, v.y, v.z);
    }
    this.nightStars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)),
      new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.38, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1a1a2a, transparent: true, opacity: 0.35, depthWrite: false }));
    this.scene.add(this.hemi, this.sun, this.sun.target, this.sky, this.nightStars, this.hero.root, this.blob, this.levelRoot, this.sea.mesh, this.motes.points, ...this.lamps);
    this.sea.mesh.position.y = -30;
    this.hero.root.traverse((o) => { o.castShadow = true; });
    this.applySky(0, 1);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Lumière d'ambiance douce : ciel clair au-dessus, reflet chaud du sol en dessous. */
  private skyLight(): THREE.Texture {
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'varying vec3 d; void main(){ vec3 n = normalize(d); vec3 c = mix(vec3(1.,.93,.82), vec3(.72,.88,1.), smoothstep(0.,.7,n.y)); c = mix(vec3(.62,.6,.5), c, smoothstep(-.35,.1,n.y)); c += vec3(2.2,2.,1.6) * smoothstep(.86,1.,dot(n, normalize(vec3(.4,.8,.35)))); gl_FragColor = vec4(c,1.); }',
    })));
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const { texture } = pmrem.fromScene(room, 0.03);
    pmrem.dispose();
    return texture;
  }

  resize(): void {
    const w = innerWidth || 1, h = innerHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.low ? 1.5 : 2) * this.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 68 : 55;
    this.camera.updateProjectionMatrix();
    this.motes.uniforms.px.value = h / 900 * this.renderer.getPixelRatio();
  }

  load(level: Level): void {
    this.flora = [];
    this.defs = level.islands.map((i) => i.def);
    this.levelRoot.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); });
    this.levelRoot.clear();
    this.movers = [];
    this.pickups.clear();
    this.gates = [];
    this.npcs = [];
    this.sparks = [];
    this.swayers = [];
    this.lampSpots = [];
    const walkers: Walker[] = [];
    const add = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); this.levelRoot.add(o); return o; };
    for (const isl of level.islands) {
      const { def, z, y, endY } = isl;
      add(bake(islet(GROUND_W, GROUND_D, def.ground, 2)), 0, y, z - 6);
      add(bake(islet(GROUND_W, GROUND_D, def.ground, 2)), 0, endY, z - 40);
      const flora = decorate(isl, this.low ? 0.4 : 1);
      this.levelRoot.add(flora);
      flora.traverse((o) => { if (o instanceof THREE.InstancedMesh) this.flora.push({ obj: o, z: z - 23 }); });
      for (const s of isl.platforms) {
        const obj = add(bake(platform(s.max.x - s.min.x, s.max.z - s.min.z, def.platform, def.accent, !!s.motion)), (s.min.x + s.max.x) / 2, s.max.y, (s.min.z + s.max.z) / 2);
        if (s.motion) this.movers.push({ obj, solid: s });
      }
      for (const p of isl.props) {
        const o = add(bake(prop(p.type, def.accent), true), p.pos.x, p.pos.y, p.pos.z);
        o.rotation.y = p.rot ?? 0;
        if (p.type === 'tree' || p.type === 'palm') this.swayers.push({ obj: o, phase: p.pos.x + p.pos.z });
        if (p.type === 'lantern') this.lampSpots.push(new THREE.Vector3(p.pos.x, p.pos.y + 1.85, p.pos.z));
      }
      const q = def.quest;
      const who = person(q);
      add(who.root, isl.npc.x, isl.npc.y, isl.npc.z);
      const mark = add(marker(), isl.npc.x, isl.npc.y + 2.1, isl.npc.z) as THREE.Mesh;
      const items = new Map(level.items.filter((i) => i.island === isl.index).map((i) => {
        const o = item(q.item);
        const m = marker(0.11);
        m.position.y = 1.05;
        o.add(m);
        return [i.id, add(o, i.pos.x, i.pos.y - 0.9, i.pos.z)] as const;
      }));
      const reward = add(item(q.item), isl.npc.x + 0.75, isl.npc.y, isl.npc.z + 0.3);
      this.npcs.push({ who, mark, items, reward });
      const back = backdrop(def.scene, def.accent, isl.index);
      add(back.root, 0, y, z);
      walkers.push(...back.walkers);
      const g = gate(def.accent);
      add(g.root, 0, endY, z + GATE_Z);
      const b = bake(bridge(def.accent));
      add(b, 0, endY - 6, z + BRIDGE_Z);
      b.visible = false;
      this.gates.push({ root: g.root, doors: g.doors, bridge: b, open: 0, target: 0, y: endY });
    }
    this.moon = this.levelRoot.getObjectByName('moon') as typeof this.moon;
    const last = level.islands[level.islands.length - 1];
    add(finale(level.world), 0, last.y, last.z);
    this.garlands();
    this.life = new Life(this.levelRoot, level, walkers, this.low);
    add(bake(islet(10, 10, 0xf7f3ea, 2)), 0, last.endY, last.z + VIEW_Z);
    const starGeo = starGeometry(0.38, 0.14);
    const coinGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.09, 16).rotateX(Math.PI / 2);
    for (const s of level.stars) this.pickups.set(s.id, add(new THREE.Mesh(starGeo, mat(0xffc93c, 0.55)), s.pos.x, s.pos.y, s.pos.z) as THREE.Mesh);
    for (const c of level.coins) this.pickups.set(c.id, add(new THREE.Mesh(coinGeo, mat(0xe8913a, 0.4)), c.pos.x, c.pos.y, c.pos.z) as THREE.Mesh);
    for (const m of this.pickups.values()) m.castShadow = true;
    const cloud = mat(0xf4f7ff, 0.06);
    for (let i = 0; i < 26; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const puff = new THREE.Mesh(blob(3 + ((i * 7 + k * 5) % 4), 0.05), cloud);
        puff.position.set(k * 2.9 - 5.8, (k % 2) * 1.5, ((i + k * 2) % 3) * 1.6);
        puff.scale.multiplyScalar(k % 4 ? 1 : 0.7);
        puff.scale.y *= 0.62;
        c.add(puff);
      }
      add(bake(c), (i % 2 ? 1 : -1) * (18 + ((i * 13) % 45)), -14 - ((i * 5) % 9), 20 - i * 13);
    }
  }

  /** Guirlandes tendues entre les lanternes, et halos lumineux. */
  private garlands(): void {
    const spots = this.lampSpots.map((v) => v.clone());
    const g = new THREE.Group();
    const colors = [0xffc65c, 0xff8f6b, 0x7fe0c4, 0xb79cff];
    for (const a of this.lampSpots) for (const b of this.lampSpots) {
      if (a.x >= b.x || a.z !== b.z) continue;
      const mid = a.clone().add(b).multiplyScalar(0.5).setY(a.y + 0.95);
      const up = (v: THREE.Vector3) => v.clone().setY(v.y + 1.15);
      const curve = new THREE.QuadraticBezierCurve3(up(a), mid, up(b));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 4), mat(0x3a3350)));
      for (let i = 1; i < 8; i++) {
        const p = curve.getPoint(i / 8).add(new THREE.Vector3(0, -0.2, 0));
        const l = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), mat(colors[i % 4], 1.2));
        l.position.copy(p);
        l.scale.y = 1.4;
        g.add(l);
        spots.push(p);
      }
    }
    if (g.children.length) this.levelRoot.add(bake(g));
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,214,130,.9)');
    grad.addColorStop(0.3, 'rgba(255,180,80,.32)');
    grad.addColorStop(1, 'rgba(255,160,60,0)');
    x.fillStyle = grad;
    x.fillRect(0, 0, 64, 64);
    this.glows?.material.map?.dispose();
    this.glows?.material.dispose();
    this.glows = new THREE.Points(new THREE.BufferGeometry().setFromPoints(spots), new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(c), size: 1.7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    this.levelRoot.add(this.glows);
  }

  /** Petit nuage de poussière aux pieds du héros. */
  private dust(at: Vec3, n: number): void {
    const geo = blob(0.09);
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(geo, mat(0xf3e8d2));
      s.position.set(at.x + (Math.random() - 0.5) * 0.3, at.y + 0.08, at.z + (Math.random() - 0.5) * 0.3);
      this.levelRoot.add(s);
      this.sparks.push({ mesh: s, vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 2.4), life: 0.4 });
    }
  }

  openGate(i: number, instant = false): void {
    const g = this.gates[i];
    g.target = 1;
    if (instant) g.open = 1;
  }

  collect(id: string, burst = true): void {
    const m = this.pickups.get(id);
    if (!m) return;
    m.removeFromParent();
    this.pickups.delete(id);
    if (burst) this.burst(m.position, 8);
  }

  /** Recopie l'état des quêtes : repères, objets visibles, gestes des villageois. */
  private updateNpcs(time: number, quests: Quest[], player: Player): void {
    this.npcs.forEach((n, i) => {
      const q = quests[i];
      n.mark.visible = q.state === 'idle' || q.ready;
      n.mark.position.y = q.island.npc.y + 2.1 + Math.sin(time * 3) * 0.1;
      n.mark.rotation.y = time * 1.5;
      for (const [id, o] of n.items) {
        o.visible = q.state === 'active' && !q.found.has(id);
        o.children[o.children.length - 1].rotation.y = time * 2;
      }
      n.reward.visible = q.state === 'done';
      const dx = player.pos.x - q.island.npc.x, dz = player.pos.z - q.island.npc.z;
      const near = Math.hypot(dx, dz) < 7;
      n.who.root.visible = Math.hypot(dx, dz) < 60;
      n.who.root.rotation.y = near ? Math.atan2(dx, dz) : 0;
      n.who.arms[1].rotation.z = near && q.state !== 'active' ? 2.5 + Math.sin(time * 7) * 0.3 : 0.08;
      n.who.body.scale.y = 1 + Math.sin(time * 2 + i) * 0.012;
    });
  }

  burst(at: Vec3, n: number): void {
    const geo = new THREE.TetrahedronGeometry(0.11);
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(geo, mat(0xffc93c, 0.9));
      s.position.set(at.x, at.y, at.z);
      this.levelRoot.add(s);
      this.sparks.push({ mesh: s, vel: new THREE.Vector3((Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5), life: 0.7 });
    }
  }

  private applySky(i: number, k: number): void {
    const s = this.defs[i].sky;
    const c = new THREE.Color();
    const u = this.sky.material.uniforms;
    u.top.value.lerp(c.setHex(s.top), k);
    u.bottom.value.lerp(c.setHex(s.bottom), k);
    this.scene.fog!.color.copy(u.bottom.value);
    u.halo.value.lerp(c.setHex(s.sun).multiplyScalar(s.night ? 0.25 : 1), k);
    this.sea.uniforms.far.value.copy(u.bottom.value);
    this.sea.uniforms.near.value.copy(u.top.value).lerp(c.setHex(s.night ? 0x10244a : 0x1f8fa6), 0.8);
    const m = MOTES[this.defs[i].biome], mu = this.motes.uniforms;
    mu.color.value.lerp(c.setHex(m.color), k);
    mu.size.value += (m.size - mu.size.value) * k;
    mu.alpha.value += (m.alpha - mu.alpha.value) * k;
    mu.night.value = this.night;
    this.sun.color.lerp(c.setHex(s.sun), k);
    this.sun.intensity += (s.sunPower - this.sun.intensity) * k;
    this.scene.environmentIntensity += ((s.night ? 0.3 : 0.42) - this.scene.environmentIntensity) * k;
    rim.value.lerp(c.setHex(s.night ? 0x8fa8ff : 0xfff2d8), k);
    this.hemi.intensity += (s.ambient - this.hemi.intensity) * k;
    this.night += (s.night - this.night) * k;
    this.nightStars.material.opacity = this.night;
    this.nightStars.visible = this.night > 0.02;
    if (this.moon) { this.moon.material.opacity = this.night; this.moon.visible = this.night > 0.02; }
  }

  update(dt: number, time: number, player: Player, level: Level, island: number, quests: Quest[]): void {
    clock.value = time;
    windPlayer.value.set(player.pos.x, player.pos.y, player.pos.z);
    this.updateNpcs(time, quests, player);
    this.life?.update(dt, time, player.pos);
    for (const f of this.flora) f.obj.visible = Math.abs(f.z - player.pos.z) < 85;
    for (const s of this.swayers) { s.obj.rotation.x = Math.sin(time * 1.1 + s.phase) * 0.018; s.obj.rotation.z = Math.sin(time * 1.4 + s.phase) * 0.025; }
    // Deux vraies lumières suffisent : elles vont aux lanternes les plus proches du joueur.
    const lit = [...this.lampSpots].sort((a, b) => a.distanceToSquared(windPlayer.value) - b.distanceToSquared(windPlayer.value));
    this.lamps.forEach((l, i) => { if (lit[i]) l.position.copy(lit[i]); l.intensity = this.night * (14 + Math.sin(time * 9 + i * 2) * 1.5); });
    if (this.glows) this.glows.material.opacity = 0.12 + this.night * 0.5;
    for (const m of this.movers) m.obj.position.x = (m.solid.min.x + m.solid.max.x) / 2;
    for (const m of this.pickups.values()) m.rotation.y = time * 2 + m.position.z;
    for (const g of this.gates) {
      g.open = Math.min(g.target, g.open + dt * 0.9);
      // Une fois la porte franchie, son mur ne doit pas boucher la caméra.
      const wall = g.root.position.z;
      g.root.visible = this.overview > 0 || !(player.pos.z < wall && this.camera.position.z > wall - 0.6);
      const e = 1 - (1 - g.open) ** 3;
      g.doors[0].rotation.y = e * 1.75;
      g.doors[1].rotation.y = -e * 1.75;
      g.bridge.visible = g.open > 0;
      g.bridge.position.y = g.y - (1 - e) * 6;
    }
    this.sparks = this.sparks.filter((s) => {
      s.life -= dt;
      s.vel.y -= 12 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(Math.max(0.01, s.life / 0.7));
      if (s.life <= 0) s.mesh.removeFromParent();
      return s.life > 0;
    });

    const { root, body, legs, arms, scarf } = this.hero;
    const p = player.pos;
    root.position.set(p.x, p.y, p.z);
    let turn = player.facing - root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    root.rotation.y += turn * (1 - Math.exp(-14 * dt));
    const speed = Math.hypot(player.vel.x, player.vel.z);
    if (player.ground) {
      this.walk += speed * dt * 2.1;
      const swing = Math.sin(this.walk) * Math.min(1, speed / 4) * 0.8;
      legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing; arms[1].rotation.x = swing;
      arms[0].rotation.z = -0.12;
      arms[1].rotation.z = 0.12;
      this.dustAt += speed * dt;
      if (this.dustAt > 1.5 && speed > 4) { this.dustAt = 0; this.dust(p, 2); }
    } else {
      legs[0].rotation.x = 0.5; legs[1].rotation.x = -0.4;
      arms[0].rotation.z = -1.1; arms[1].rotation.z = 1.1;
    }
    // Le corps se penche dans la course et respire à l'arrêt ; l'écharpe suit le vent.
    const run = Math.min(1, speed / 6);
    body.rotation.x += (run * 0.16 - body.rotation.x) * (1 - Math.exp(-10 * dt));
    body.position.y = player.ground ? Math.abs(Math.sin(this.walk)) * 0.05 * run + Math.sin(time * 2.2) * 0.008 : 0;
    scarf.forEach((s, i) => {
      s.rotation.x = (i ? 0.12 : -0.9 + run * 0.95) + Math.sin(time * (4 + run * 7) - i * 0.9) * (0.1 + run * 0.16) + (player.ground ? 0 : Math.max(-0.5, Math.min(0.5, player.vel.y * 0.05)) * -1);
      s.rotation.y = Math.sin(time * 3 - i) * 0.12;
    });
    if (player.landed) this.dust(p, 7);
    if (player.landed) this.squash = 0.22;
    if (player.jumped) this.squash = -0.18;
    this.squash *= Math.exp(-10 * dt);
    body.scale.set(1 + this.squash * 0.5, 1 - this.squash, 1 + this.squash * 0.5);

    const floor = groundBelow(p, level.solids);
    this.blob.visible = floor !== null;
    if (floor !== null) {
      this.blob.position.set(p.x, floor + 0.02, p.z);
      this.blob.scale.setScalar(Math.max(0.5, 1 - (p.y - floor) * 0.15));
    }

    // Vue d'ensemble : ciel de plein jour pour toutes les îles, brume repoussée au loin.
    // La carte se lit en plein jour, quelle que soit l'île en cours.
    const skyOf = this.overview > 0.3 ? this.defs.findIndex((d) => !d.sky.night) : island;
    this.applySky(skyOf, 1 - Math.exp(-(this.overview > 0 ? 5 : 1.2) * dt));
    const fog = this.scene.fog as THREE.Fog;
    this.sea.uniforms.overview.value = this.overview;
    fog.near = 45 + this.overview * 420;
    fog.far = 210 + this.overview * 900;
    this.sky.position.copy(this.camera.position);
    this.sea.mesh.position.set(this.camera.position.x, -30, this.camera.position.z);
    this.nightStars.position.copy(this.camera.position);
    this.sun.target.position.set(p.x, p.y, p.z - 6);
    this.sun.position.set(p.x + 14, p.y + 32, p.z + 8);
  }

  /** Position à l'écran d'un point du monde, en pixels. */
  toScreen(p: Vec3): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }

  /** Baisse la résolution par paliers si l'appareil ne suit pas (moins de 45 images/s en moyenne). */
  adapt(ms: number): void {
    if (ms > 250) return; // onglet en pause, pas une lenteur
    this.slow += (ms - this.slow) * 0.02;
    if (this.slow < 22 || this.scale <= 0.5) return;
    this.scale -= 0.15;
    this.slow = 12; // laisse le temps de mesurer l'effet
    this.resize();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}

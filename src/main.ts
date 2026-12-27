import { Sound } from './audio/audio';
import { FollowCamera, MapCamera } from './game/camera';
import { Input } from './game/input';
import { updateSolids } from './game/physics';
import { Player } from './game/player';
import { Quest } from './game/quests';
import { loadSave, writeSave, type Progress } from './game/state';
import { detectLang, fill } from './i18n';
import { PER_GATE, Quiz } from './quiz/quiz';
import { UI } from './ui/ui';
import type { WorldId } from './world/islands';
import { COINS_NEEDED, GATE_Z, buildLevel, openGate, type Level } from './world/level';
import { World } from './world/scene';
import { WORLDS, WORLD_IDS } from './world/worlds';

const el = (id: string) => document.getElementById(id)!;
const save = loadSave();
const ui = new UI();
const sound = new Sound();
const world = new World(el('game') as HTMLCanvasElement);
const cam = new FollowCamera();
const mapCam = new MapCamera();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const input = new Input(el('game'), el('stick'), el('jump'), (dx, dy) => cam.rotate(dx, dy));

let mode: 'menu' | 'play' | 'quiz' | 'talk' | 'map' | 'end' = 'menu';
let level: Level;
let player: Player;
let run: Progress;
let quests: Quest[] = [];
let coins = new Set<string>();
let shared = false;
let island = 0;
/** Temps du jeu, figé en pause pour que les plateformes n'avancent pas sans le joueur. */
let time = 0;
/** Temps du décor, qui continue toujours. */
let ambient = 0;
let mapFrom: 'menu' | 'play' = 'play';
let stepDistance = 0;
let hintAt = 0;

function setup(progress: Progress): void {
  run = progress;
  level = buildLevel(run.difficulty, save.world);
  world.load(level);
  for (let i = 0; i < run.gates; i++) { openGate(level.islands[i]); world.openGate(i, true); }
  for (const id of run.stars) world.collect(id, false);
  quests = level.islands.map((i) => new Quest(i, level.items.filter((x) => x.island === i.index), run.deeds.includes(i.index)));
  coins = new Set();
  shared = false;
  island = Math.min(run.gates, level.islands.length - 1);
  // Une fois la dernière porte ouverte, on reprend devant elle.
  const at = level.islands[island];
  player = new Player(run.gates > island ? at.endSpawn : at.spawn);
  cam.snap(player.pos);
}

const fresh = (): Progress => ({ difficulty: save.difficulty, gates: 0, stars: [], firstTry: 0, deeds: [] });

const saved = (): Progress | undefined => save.runs[save.world];

function persist(): void { writeSave(save); }

function setMode(m: typeof mode): void {
  mode = m;
  input.enabled = m === 'play';
  input.clear();
  ui.playing(m === 'play');
  if (m !== 'play') ui.hideToast();
}

function showMenu(): void {
  setMode('menu');
  ui.menu({
    difficulty: save.difficulty, muted: save.muted, canResume: !!saved(), world: save.world,
    worlds: WORLD_IDS.map((id) => ({ id, gates: save.runs[id]?.gates ?? 0, total: WORLDS[id].length, done: save.done.includes(id) })),
    onWorld: chooseWorld,
    onPlay: () => play(fresh()),
    onResume: () => play(saved()!),
    onMap: () => openMap('menu'),
    onDifficulty: (d) => { save.difficulty = d; persist(); if (!saved()) setup(fresh()); showMenu(); },
    onLang: (l) => { save.lang = l; ui.setLang(l); persist(); showMenu(); },
    onMute: () => { save.muted = !save.muted; sound.setMuted(save.muted); persist(); showMenu(); },
  });
}

function chooseWorld(id: WorldId): void {
  if (id !== save.world) {
    save.world = id;
    persist();
    setup(saved() ?? fresh());
  }
  showMenu();
}

function play(progress: Progress): void {
  sound.start();
  setup(progress);
  save.runs[save.world] = run;
  persist();
  ui.clear();
  setMode('play');
  intro();
}

function openMap(from: typeof mapFrom): void {
  mapFrom = from;
  mapCam.open = true;
  setMode('map');
  ui.map(ui.t.worlds[save.world].name, level.islands.map((isl, i) => {
    const stars = level.stars.filter((s) => s.island === i);
    return {
      name: ui.t.islands[isl.def.id].name, stars: stars.filter((s) => run.stars.includes(s.id)).length, totalStars: stars.length,
      deed: run.deeds.includes(i), open: i <= run.gates, current: i === island,
    };
  }), { go: travel, close: closeMap });
}

function closeMap(): void {
  mapCam.open = false;
  ui.clear();
  if (mapFrom === 'menu') showMenu(); else setMode('play');
}

/** Rejoint le départ d'une île déjà ouverte. */
function travel(i: number): void {
  if (i > run.gates) return;
  if (mapFrom === 'menu') { mapFrom = 'play'; play(saved() ?? fresh()); }
  closeMap();
  island = i;
  player.checkpoint = level.islands[i].spawn;
  player.respawn();
  cam.snap(player.pos);
  intro();
}

function intro(): void {
  const p = ui.t.islands[level.islands[island].def.id];
  ui.toast(p.intro, p.name, 6000);
}

function startQuiz(): void {
  const isl = level.islands[island];
  const quiz = new Quiz(isl.def.id, run.difficulty, Math.random, save.seen);
  setMode('quiz');
  ui.quiz(quiz, ui.t.islands[isl.def.id].name, {
    answer: (ok) => (ok ? sound.good() : sound.bad()),
    done: () => {
      run.gates = island + 1;
      run.firstTry += quiz.firstTry;
      const asked = quiz.rounds.map((r) => r.question.id);
      save.seen = [...save.seen.filter((id) => !asked.includes(id)), ...asked];
      persist();
      openGate(isl);
      world.openGate(island);
      world.burst({ x: 0, y: isl.endY + 3, z: isl.z + GATE_Z + 1 }, 24);
      sound.gate();
      setMode('play');
      ui.toast(ui.t.gateOpen);
    },
  });
}

function finish(): void {
  setMode('end');
  delete save.runs[save.world];
  if (!save.done.includes(save.world)) save.done.push(save.world);
  persist();
  world.burst({ x: player.pos.x, y: player.pos.y + 2, z: player.pos.z }, 40);
  sound.good();
  // Laisse admirer la vue avant d'afficher le bilan.
  const { endTitle } = ui.t;
  ui.toast(ui.t.islands[level.islands[level.islands.length - 1].def.id].name, endTitle, 3600, true);
  const ended = run;
  setTimeout(() => { if (mode === 'end' && run === ended) showEnd(); }, 3800);
}

function showEnd(): void {
  ui.end({
    text: ui.t.worlds[save.world].end,
    stars: run.stars.length, totalStars: level.stars.length, firstTry: run.firstTry, questions: level.islands.length * PER_GATE,
    deeds: run.deeds.length, totalDeeds: quests.length,
    onReplay: () => play(fresh()), onMenu: () => { setup(fresh()); showMenu(); },
  });
}

function hint(text: string): void {
  if (time < hintAt) return;
  hintAt = time + 4;
  ui.toast(text);
}

const near = (a: { x: number; y: number; z: number }, r: number) =>
  Math.hypot(a.x - player.pos.x, a.y - player.pos.y - 0.75, a.z - player.pos.z) < r;

function talk(q: Quest, what: 'ask' | 'remind' | 'thanks'): void {
  const { t } = ui;
  const text = t.quests[q.island.def.id];
  const back = () => setMode('play');
  if (what === 'thanks') {
    run.deeds.push(q.island.index);
    persist();
    const n = q.island.npc;
    world.burst({ x: n.x, y: n.y + 1.8, z: n.z }, 24);
    sound.good();
  }
  setMode('talk');
  ui.talk(text.name, text[what], what === 'ask'
    ? [{ label: t.help, run: () => { q.accept(); back(); } }, { label: t.later, run: back }]
    : [{ label: what === 'thanks' ? t.bye : t.next, run: back }]);
}

/** Renvoie vrai si un dialogue vient de s'ouvrir. */
function questRules(): boolean {
  for (const q of quests) {
    if (q.state === 'active') for (const i of q.items) {
      if (q.found.has(i.id) || !near(i.pos, 1.2)) continue;
      q.collect(i.id);
      world.burst(i.pos, 8);
      sound.coin();
      ui.toast(q.ready ? fill(ui.t.allFound, { name: ui.t.quests[q.island.def.id].name }) : fill(ui.t.found, { n: q.found.size, total: q.items.length }));
    }
    const what = q.visit(player.pos, player.ground !== null);
    if (what) { talk(q, what); return true; }
  }
  return false;
}

function rules(): void {
  const { pos, ground } = player;
  for (const s of level.stars) {
    if (run.stars.includes(s.id) || !near(s.pos, 1.1)) continue;
    run.stars.push(s.id);
    world.collect(s.id);
    sound.star();
    persist();
  }
  for (const c of level.coins) {
    if (coins.has(c.id) || !near(c.pos, 1.1)) continue;
    coins.add(c.id);
    world.collect(c.id);
    sound.coin();
  }

  if (questRules()) return;

  // Points de passage : le terrain de départ et celui d'arrivée de chaque île.
  if (ground) for (const isl of level.islands) {
    if (ground === isl.start) {
      player.checkpoint = isl.spawn;
      if (island !== isl.index) { island = isl.index; intro(); }
    } else if (ground === isl.end) {
      player.checkpoint = isl.endSpawn;
      island = isl.index;
    }
  }
  if (ground === level.view) { finish(); return; }

  const isl = level.islands[island];
  if (pos.y < Math.min(isl.y, isl.endY) - 9) {
    player.respawn();
    ui.toast(ui.t.fell, '', 2200);
    return;
  }

  const needsSharing = level.coins.some((c) => c.island === island) && !shared && isl.gate.enabled;
  const chest = isl.props.find((p) => p.type === 'box');
  if (needsSharing && chest && Math.hypot(chest.pos.x - pos.x, chest.pos.z - pos.z) < 1.9 && ground) {
    if (coins.size >= COINS_NEEDED) {
      shared = true;
      world.burst({ x: chest.pos.x, y: chest.pos.y + 1.2, z: chest.pos.z }, 16);
      sound.coin();
      ui.toast(ui.t.shared);
    } else hint(fill(ui.t.needCoins, { n: COINS_NEEDED }));
  } else if (isl.gate.enabled && ground === isl.end && pos.z < isl.z + GATE_Z + 2) {
    if (needsSharing) hint(ui.t.goShare); else startQuiz();
  }
}

function simulate(dt: number): void {
  // Pas fins pour des collisions fiables, même si l'affichage ralentit.
  const steps = Math.max(1, Math.ceil(dt * 120));
  const move = input.read(cam.yaw);
  let jumped = false, landed = false;
  for (let i = 0; i < steps; i++) {
    const h = dt / steps;
    time += h;
    updateSolids(level.solids, time);
    player.step(i === 0 ? move : { ...move, jump: false }, level.solids, h);
    jumped ||= player.jumped;
    landed ||= player.landed;
  }
  player.jumped = jumped;
  player.landed = landed;
  if (jumped) sound.jump();
  if (landed) sound.land();
  if (player.ground) {
    stepDistance += Math.hypot(player.vel.x, player.vel.z) * dt;
    if (stepDistance > 1.5) { stepDistance = 0; sound.step(); }
  }
}

/** Points qui doivent tous rester visibles sur la carte. */
const mapMarks = () => {
  const last = level.islands[level.islands.length - 1];
  return [level.islands[0].spawn, ...level.islands.map((i) => i.endSpawn), { x: 0, y: 10, z: last.z - 148 }];
};

function frame(dt: number): void {
  if (mode === 'play' || mode === 'end') simulate(dt);
  ambient += dt;
  if (mode === 'play') {
    rules();
    ui.hud({
      place: ui.t.islands[level.islands[island].def.id].name, stars: run.stars.length, totalStars: level.stars.length,
      coins: level.coins.some((c) => c.island === island) && !shared ? coins.size : null,
      deeds: run.deeds.length, totalDeeds: quests.length,
    });
  }
  const f = level.islands.flatMap((i) => i.props).find((p) => p.type === 'fountain')!;
  sound.setWater(Math.max(0, 1 - Math.hypot(f.pos.x - player.pos.x, f.pos.z - player.pos.z) / 16));
  if (mode !== 'menu') {
    const { sky, birds } = level.islands[island].def;
    sound.ambience(sky.night === 1, birds);
    if (world.life?.startled) sound.wings();
  }
  if (mode === 'end') cam.admire(dt);
  if (mode === 'menu') cam.yaw = Math.sin(ambient * 0.12) * 0.5;
  world.overview = mapCam.blend;
  world.update(dt, ambient, player, level, island, quests);
  cam.update(world.camera, player.pos, dt);
  mapCam.update(world.camera, mapMarks(), ui.lang === 'ar', dt, calm.matches);
  if (mode === 'map') {
    ui.placeMap(level.islands.map((i) => world.toScreen({ x: 0, y: (i.y + i.endY) / 2, z: i.z - 23 })), world.toScreen({ ...player.pos, y: player.pos.y + 3 }), mapCam.blend === 1);
  }
  world.render();
}

ui.onMenu = showMenu;
ui.onMap = () => openMap('play');
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) {
    if (mode === 'play') openMap('play'); else if (mode === 'map') closeMap();
  }
  if (e.code !== 'Escape') return;
  if (mode === 'play') showMenu(); else if (mode === 'map') closeMap();
});
sound.muted = save.muted;
ui.setLang(save.lang ?? detectLang());
setup(saved() ?? fresh());
showMenu();

let last = performance.now();
world.renderer.setAnimationLoop((now: number) => {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  if (mode === 'play') world.adapt(now - last);
  last = now;
  frame(dt);
});

if (import.meta.env.DEV) {
  // Accès de test, absent de la version publiée.
  Object.assign(window, { __game: { frame, cam, mapCam, world, get mode() { return mode; }, get player() { return player; }, get level() { return level; }, get quests() { return quests; }, get island() { return island; } } });
}

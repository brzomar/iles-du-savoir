import '@fontsource-variable/baloo-bhaijaan-2';
import './style.css';
import { MAP_WIDE } from '../game/camera';
import { LANGS, LANG_NAMES, STRINGS, fill, type Lang, type Strings } from '../i18n';
import { openShare } from './share';
import type { Quiz } from '../quiz/quiz';
import type { Source } from '../quiz/model';
import type { WorldId } from '../world/islands';
import type { Difficulty } from '../world/level';

const $ = (id: string) => document.getElementById(id)!;
const STAR = '<svg class="ico" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M10 0 7.1 2.9V7.1H2.9L0 10-2.9 7.1H-7.1V2.9L-10 0-7.1-2.9V-7.1H-2.9L0-10 2.9-7.1H7.1V-2.9Z"/></svg>';
const HEART = '<svg class="ico heart" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0 9.500C-13 0-9.500-9-5-9-2-9 0-6 0-6S2-9 5-9C9.500-9 13 0 0 9.500Z"/></svg>';
const LOCK = '<svg class="ico lock" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-7-1H7V9H-7Z"/><path d="M-4-1V-4A4 4 0 0 1 4-4V-1" fill="none" stroke-width="2.4"/></svg>';
const MAP = '<svg class="ico map" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-10-7-3.500-9.500 3.500-7 10-9.500V7L3.500 9.500-3.500 7-10 9.500Z"/><path d="M-3.500-9.500V7M3.500-7V9.500" fill="none" stroke-width="1.500"/></svg>';
const SHARE = '<svg class="ico share" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="m8.3 10.7 6.900-3.900M8.3 13.3l6.900 3.900"/></svg>';
const COIN = '<svg class="ico" viewBox="-12 -12 24 24" aria-hidden="true"><circle r="9"/><circle r="5.5" fill="none"/></svg>';

export interface MenuOptions {
  difficulty: Difficulty; muted: boolean; canResume: boolean;
  world: WorldId; worlds: { id: WorldId; gates: number; total: number; done: boolean }[]; onWorld(id: WorldId): void;
  onPlay(): void; onResume(): void; onDifficulty(d: Difficulty): void; onLang(l: Lang): void; onMute(): void; onMap(): void;
}
export interface HudData { place: string; stars: number; totalStars: number; coins: number | null; deeds: number; totalDeeds: number }

export interface MapIsland { name: string; stars: number; totalStars: number; deed: boolean; open: boolean; current: boolean }
interface Spot { x: number; y: number }

/** Tous les textes passent par ici, en HTML, pour un arabe correctement lié et orienté. */
export class UI {
  lang: Lang = 'fr';
  readonly touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  onMenu = () => {};
  onMap = () => {};
  private timer = 0;
  private hudKey = '';
  get t(): Strings { return STRINGS[this.lang]; }

  setLang(lang: Lang): void {
    this.lang = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = this.t.title;
    this.hudKey = '';
  }

  playing(on: boolean): void {
    $('hud').hidden = !on;
    $('touch').hidden = !on || !this.touch;
  }

  /** Démonstration animée sur le joystick : comment avancer. */
  guide(on: boolean): void {
    $('tip').textContent = this.t.pushUp;
    $('stick').classList.toggle('guide', on);
  }

  /** Retire aussi la classe : le calque de la carte resterait sinon, invisible, par-dessus le joystick. */
  clear(): void { $('screen').innerHTML = ''; $('screen').className = ''; }

  hud(d: HudData): void {
    const key = JSON.stringify(d) + this.lang;
    if (key === this.hudKey) return;
    this.hudKey = key;
    $('hud').innerHTML = `<div class="chip place">${d.place}</div>
      ${d.coins === null ? '' : `<div class="chip" aria-label="${this.t.coins}">${COIN}<span dir="ltr">${d.coins}</span></div>`}
      <div class="chip" aria-label="${this.t.stars}">${STAR}<span dir="ltr">${d.stars}/${d.totalStars}</span></div>
      <div class="chip" aria-label="${this.t.deeds}">${HEART}<span dir="ltr">${d.deeds}/${d.totalDeeds}</span></div>
      <button class="chip" type="button" data-a="map" aria-label="${this.t.map}">${MAP}<span class="wide">${this.t.map}</span></button>
      <button class="chip" type="button" data-a="menu">${this.t.menu}</button>`;
    $('hud').onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      b?.blur(); // sinon Espace rouvrirait la carte en pleine partie
      if (b?.dataset.a === 'map') this.onMap();
      if (b?.dataset.a === 'menu') this.onMenu();
    };
  }

  toast(text: string, title = '', ms = 3500, low = false): void {
    const el = $('toast');
    el.innerHTML = `${title ? `<b>${title}</b>` : ''}${text}`;
    el.classList.toggle('low', low);
    el.classList.add('on');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => el.classList.remove('on'), ms);
  }

  hideToast(): void { clearTimeout(this.timer); $('toast').classList.remove('on'); }

  menu(o: MenuOptions): void {
    const { t } = this;
    const pressed = (b: boolean) => `aria-pressed="${b}"`;
    const s = $('screen');
    s.className = 'menu';
    s.innerHTML = `<main class="menu-panel">
      <h1>${t.title}</h1><p>${t.subtitle}</p>
      <fieldset class="worlds"><legend>${t.journey}</legend>
        ${o.worlds.map((w) => `<button data-w="${w.id}" ${pressed(w.id === o.world)}><b>${t.worlds[w.id].name}</b><span>${t.worlds[w.id].desc}</span>
          <i>${w.done ? `${STAR}${t.finished}` : w.gates ? fill(t.gatesDone, { n: w.gates, total: w.total }) : t.fresh}</i></button>`).join('')}
      </fieldset>
      <div class="row">
        ${o.canResume ? `<button class="btn main" data-a="resume">${t.resume}</button>` : ''}
        <button class="btn ${o.canResume ? '' : 'main'}" data-a="play">${t.play}</button>
        <button class="btn" data-a="map">${t.map}</button>
        <button class="btn" data-a="share" aria-haspopup="dialog">${SHARE}${t.share}</button>
      </div>
      <fieldset><legend>${t.difficulty}</legend><div class="seg">
        ${(['easy', 'normal'] as const).map((d) => `<button data-d="${d}" ${pressed(d === o.difficulty)}>${t[d]}</button>`).join('')}
      </div></fieldset>
      <fieldset><legend>${t.language}</legend><div class="seg">
        ${LANGS.map((l) => `<button data-l="${l}" lang="${l}" ${pressed(l === this.lang)}>${LANG_NAMES[l]}</button>`).join('')}
      </div></fieldset>
      <fieldset><div class="seg"><button data-a="mute" ${pressed(!o.muted)}>${o.muted ? t.soundOff : t.soundOn}</button></div></fieldset>
      <p class="small">${this.touch ? t.controlsTouch : t.controlsDesktop}</p>
      <p class="small">${t.review}</p>
    </main>`;
    s.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const { a, d, l, w } = b.dataset;
      if (w) { o.onWorld(w as WorldId); s.querySelector<HTMLElement>(`[data-w="${w}"]`)?.focus({ preventScroll: true }); }
      if (a === 'play') o.onPlay();
      if (a === 'resume') o.onResume();
      if (a === 'mute') o.onMute();
      if (a === 'map') o.onMap();
      if (a === 'share') openShare(t);
      if (d) o.onDifficulty(d as Difficulty);
      if (l) o.onLang(l as Lang);
    };
  }

  /** Habillage de la carte ; `placeMap` le recale ensuite à chaque image. */
  map(name: string, islands: MapIsland[], on: { go(i: number): void; close(): void }): void {
    const { t } = this;
    const s = $('screen');
    s.className = 'map';
    const sum = (f: (i: MapIsland) => number) => islands.reduce((n, i) => n + f(i), 0);
    s.innerHTML = `<header><div><h2 tabindex="-1">${name}</h2><p>${t.mapHint}</p></div>
      <div class="chip" aria-label="${t.stars}">${STAR}<span dir="ltr">${sum((i) => i.stars)}/${sum((i) => i.totalStars)}</span></div>
      <div class="chip" aria-label="${t.deeds}">${HEART}<span dir="ltr">${sum((i) => Number(i.deed))}/${islands.length}</span></div>
      <button class="btn main" data-a="close">${t.close}</button></header>
      ${islands.map((i, k) => `<button class="isle ${i.current ? 'current' : ''}" data-i="${k}" ${i.open ? '' : 'disabled'}>
        <span class="num">${k + 1}</span><span class="info"><b>${i.name}</b>
        ${i.open ? `<span class="got">${STAR}<span dir="ltr">${i.stars}/${i.totalStars}</span><span class="deed ${i.deed ? '' : 'todo'}" role="img" aria-label="${i.deed ? t.deedDone : t.deedTodo}">${HEART}</span></span>` : `<span class="got">${LOCK}${t.locked}</span>`}</span></button>`).join('')}
      <div class="here">${t.here}</div>`;
    s.querySelector('h2')!.focus();
    s.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.a === 'close') on.close();
      if (b?.dataset.i !== undefined) on.go(Number(b.dataset.i));
    };
  }

  /** Cale les étiquettes sur les îles ; masquées tant que la caméra n'est pas arrivée. */
  placeMap(spots: Spot[], hero: Spot, ready: boolean): void {
    const s = $('screen');
    s.classList.toggle('ready', ready);
    const wide = innerWidth >= innerHeight * MAP_WIDE;
    const put = (el: HTMLElement, x: number, y: number) => {
      const half = el.offsetWidth / 2 + 8;
      el.style.transform = `translate(${Math.min(innerWidth - half, Math.max(half, x))}px, ${y}px) translate(-50%, -50%)`;
    };
    s.querySelectorAll<HTMLElement>('.isle').forEach((el, i) => {
      const side = i % 2 ? 1 : -1;
      // Écran haut : étiquettes en alternance à gauche et à droite du parcours.
      if (wide) put(el, spots[i].x, spots[i].y + innerHeight * 0.13 + (innerWidth < 1200 && i % 2 ? 66 : 0));
      else put(el, spots[i].x + side * Math.min(innerWidth * 0.28, 170), spots[i].y);
    });
    put(s.querySelector<HTMLElement>('.here')!, hero.x, hero.y - 34);
  }

  /** Bulle de dialogue ; chaque bouton la referme puis lance son action. */
  talk(name: string, text: string, buttons: { label: string; run(): void }[]): void {
    const s = $('screen');
    s.className = 'talk';
    s.innerHTML = `<section class="card" role="dialog" aria-modal="true" aria-labelledby="tn">
      <p class="step" id="tn" tabindex="-1">${name}</p><p class="say">${text}</p>
      <div class="row">${buttons.map((b, i) => `<button class="btn ${i ? '' : 'main'}" data-i="${i}">${b.label}</button>`).join('')}</div></section>`;
    // Le focus évite les boutons : une touche Espace encore enfoncée ne doit rien valider.
    s.querySelector<HTMLElement>('#tn')!.focus();
    s.onclick = (e) => {
      const i = (e.target as HTMLElement).closest('button')?.dataset.i;
      if (i === undefined) return;
      this.clear();
      buttons[Number(i)].run();
    };
  }

  quiz(quiz: Quiz, place: string, on: { answer(ok: boolean): void; done(): void }): void {
    const { t, lang } = this;
    const s = $('screen');
    s.className = 'modal';
    const src = (x: Source) => `${t[x.book]} <bdi>${x.ref}</bdi>`;
    const show = () => {
      const { question: q, order } = quiz.current;
      const tried = new Set<number>();
      const draw = (picked: number | null) => {
        const ok = picked === 0;
        const answered = picked !== null;
        s.innerHTML = `<section class="card" role="dialog" aria-modal="true" aria-labelledby="qt">
          <p class="step">${place} · ${fill(t.question, { n: quiz.index + 1, total: quiz.rounds.length })}</p>
          <h2 id="qt" tabindex="-1">${q.text[lang]}</h2>
          <div class="answers">${order.map((i) => `<button data-i="${i}" class="${ok && i === 0 ? 'ok' : tried.has(i) ? 'no' : ''}" ${answered || tried.has(i) ? 'disabled' : ''}>${q.answers[i][lang]}</button>`).join('')}</div>
          ${answered ? `<div class="feedback ${ok ? 'ok' : 'no'}" role="status"><b>${ok ? t.correct : t.wrong}</b>
            <p>${q.explain[lang]}</p><p class="src">${t.source}${lang === 'fr' ? ' ' : ''}: ${q.sources.map(src).join(' · ')}</p>
            <button class="btn main" data-next>${ok ? t.next : t.retry}</button></div>` : ''}
        </section>`;
        (s.querySelector<HTMLElement>(answered ? '[data-next]' : 'h2'))!.focus();
        s.onclick = (e) => {
          const b = (e.target as HTMLElement).closest('button');
          if (!b) return;
          if (b.dataset.i !== undefined) {
            const i = Number(b.dataset.i);
            const good = quiz.submit(i);
            if (!good) tried.add(i);
            on.answer(good);
            draw(i);
          } else if (ok) {
            quiz.next();
            if (quiz.done) { this.clear(); on.done(); } else show();
          } else draw(null);
        };
      };
      draw(null);
    };
    show();
  }

  end(d: { text: string; stars: number; totalStars: number; firstTry: number; questions: number; deeds: number; totalDeeds: number; onReplay(): void; onMenu(): void }): void {
    const { t } = this;
    const s = $('screen');
    s.className = 'modal';
    s.innerHTML = `<section class="card"><h2 tabindex="-1">${t.endTitle}</h2><p>${d.text}</p>
      <dl class="score"><dt>${t.stars}</dt><dd dir="ltr">${d.stars}/${d.totalStars}</dd>
      <dt>${t.endFirstTry}</dt><dd dir="ltr">${d.firstTry}/${d.questions}</dd>
      <dt>${t.deeds}</dt><dd dir="ltr">${d.deeds}/${d.totalDeeds}</dd></dl>
      <div class="row"><button class="btn main" data-a="replay">${t.replay}</button><button class="btn" data-a="menu">${t.menu}</button></div></section>`;
    s.querySelector('h2')!.focus();
    s.onclick = (e) => {
      const a = (e.target as HTMLElement).closest('button')?.dataset.a;
      if (a === 'replay') d.onReplay();
      if (a === 'menu') d.onMenu();
    };
  }
}

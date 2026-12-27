import type { Strings } from '../i18n';
import qr from './qr.svg';

/** Même adresse que celle du QR code. */
const URL_GAME = 'https://brzomar.github.io/iles-du-savoir/';

interface InstallEvent extends Event { prompt(): Promise<unknown> }
let installPrompt: InstallEvent | null = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e as InstallEvent;
});
addEventListener('appinstalled', () => {
  installPrompt = null;
  document.querySelector('#share [data-s="install"]')?.remove();
});

const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Fenêtre de partage : QR code, envoi, copie du lien, installation. */
export function openShare(t: Strings): void {
  const box = document.createElement('dialog');
  box.id = 'share';
  box.setAttribute('aria-labelledby', 'share-title');
  box.innerHTML = `<img src="${qr}" width="240" height="240" alt="${t.shareQr}">
    <h2 id="share-title">${t.shareTitle}</h2><p>${t.shareScan}</p>
    <button class="btn main" data-s="send">${t.shareSend}</button>
    <button class="btn" data-s="copy" aria-live="polite">${t.shareCopy}</button>
    <button class="btn" data-s="install">${t.install}</button>
    <p class="help" role="status"></p>
    <button class="plain" data-s="close">${t.close}</button>`;
  const at = (s: string) => box.querySelector<HTMLButtonElement>(`[data-s="${s}"]`)!;
  const install = at('install');
  at('send').hidden = !navigator.share;
  install.hidden = installed();

  let timer = 0;
  at('send').onclick = () => { navigator.share({ title: t.title, url: URL_GAME }).catch(() => { /* envoi annulé */ }); };
  at('copy').onclick = async () => {
    // Copie refusée par le navigateur : on montre l'adresse.
    const ok = await navigator.clipboard.writeText(URL_GAME).then(() => true, () => false);
    at('copy').textContent = ok ? t.shareCopied : URL_GAME.slice(8, -1);
    clearTimeout(timer);
    timer = window.setTimeout(() => { at('copy').textContent = t.shareCopy; }, 4000);
  };
  install.onclick = async () => {
    // Sans installation directe (iPhone, Firefox, invitation déjà utilisée) : on explique le geste.
    if (!installPrompt) {
      box.querySelector('.help')!.textContent = apple ? t.installHelp : t.installMenu;
      at('close').scrollIntoView({ block: 'end' });
      return;
    }
    const asked = installPrompt;
    installPrompt = null; // une seule demande par invitation
    await asked.prompt();
  };
  at('close').onclick = () => box.close();
  box.onclick = (e) => { if (e.target === box) box.close(); }; // appui à côté de la fenêtre
  box.onclose = () => box.remove();
  document.body.append(box);
  box.showModal();
}

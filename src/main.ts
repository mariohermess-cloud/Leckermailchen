import './seite.css';
import { kosten } from './kosten/speicher';
import type { KuchenKonfig } from './modell/typen';
import { belegungLaden } from './ki/anfragen';
import { startseite } from './start/start';

/**
 * Drei Ansichten unter einer Adresse:
 *   (ohne) Startseite · #gestalten bzw. #torte=… Konfigurator · #admin Verwaltung
 * Der Konfigurator wird erst beim Öffnen nachgeladen.
 */
const seite = document.getElementById('seite')!;
const app = document.getElementById('app')!;
const adminHost = document.getElementById('admin')!;

type Konfigurator = ReturnType<(typeof import('./konfigurator'))['konfiguratorStarten']>;
let laden: Promise<Konfigurator> | null = null;
let frisch = false;
function konfigurator(start: KuchenKonfig | null): Promise<Konfigurator> {
  frisch = !laden;
  laden ??= import('./konfigurator').then((m) => m.konfiguratorStarten(start));
  return laden;
}

let uebergabe: KuchenKonfig | null = null;
const start = startseite((k) => {
  uebergabe = k;
  if (location.hash === '#gestalten') void route();
  else location.hash = 'gestalten';
});

let gemerkt = 0;
let vorherige = '';
async function route(): Promise<void> {
  const hash = location.hash;
  const ansicht = hash.startsWith('#admin') ? 'admin' : hash.startsWith('#gestalten') || hash.startsWith('#torte=') ? 'app' : 'seite';
  if (vorherige === 'seite' && ansicht !== 'seite') gemerkt = window.scrollY;
  seite.hidden = ansicht !== 'seite';
  app.hidden = ansicht !== 'app';
  adminHost.hidden = ansicht !== 'admin';
  start.sichtbar(ansicht === 'seite');
  document.title = { seite: 'Leckermailchen: Wunschtorte online gestalten, mit Preis', app: 'Torte gestalten – Leckermailchen', admin: 'Zutaten & Preise – Leckermailchen' }[ansicht];
  const wechsel = vorherige !== ansicht;
  vorherige = ansicht;
  if (ansicht === 'seite') {
    if (wechsel) {
      const ziel = hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
      if (ziel) ziel.scrollIntoView({ behavior: 'instant' });
      else window.scrollTo({ top: gemerkt, behavior: 'instant' });
    }
    return;
  }
  if (wechsel) window.scrollTo({ top: 0, behavior: 'instant' });
  if (hash.startsWith('#torte=')) {
    await kosten.bereit;
    const { ausLink } = await import('./modell/link');
    uebergabe = await ausLink(hash);
    history.replaceState(null, '', `${location.pathname}${location.search}#gestalten`);
  }
  const k = uebergabe;
  uebergabe = null;
  if (!laden) app.classList.add('laedt');
  const gui = await konfigurator(k);
  app.classList.remove('laedt');
  if (k && !frisch) gui.store.ersetzen(k);
  frisch = false;
  if (ansicht === 'admin') gui.admin.render();
}
window.addEventListener('hashchange', () => void route());
kosten.bereit = kosten.laden();
void belegungLaden(); // erst danach: braucht die Server-Adresse aus der kosten.json
void route();

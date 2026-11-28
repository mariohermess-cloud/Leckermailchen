import qrcode from 'qrcode-generator';
import type { Stage } from '../render/stage';
import { linkOhneFoto, teilenLink } from '../modell/link';
import type { KuchenKonfig } from '../modell/typen';
import { h, knopf } from './elemente';

/** Einfacher Dialog über der Seite. */
function dialog(titel: string, ...inhalt: Node[]): HTMLElement {
  const schliessen = knopf('Schließen', () => huelle.remove());
  const huelle = h('div', { class: 'dialog-huelle', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel }, h('div', { class: 'dialog' }, h('h2', {}, titel), ...inhalt, h('div', { class: 'knopfreihe' }, schliessen)));
  huelle.addEventListener('click', (e) => e.target === huelle && huelle.remove());
  document.body.append(huelle);
  schliessen.focus();
  return huelle;
}

async function linkFeld(k: KuchenKonfig): Promise<HTMLElement> {
  const link = await teilenLink(k);
  const feld = h('input', { type: 'text', value: link, readonly: true, class: 'link-feld', 'aria-label': 'Link zur Torte' });
  feld.addEventListener('focus', () => feld.select());
  const kopieren = knopf('Link kopieren', () => {
    void navigator.clipboard?.writeText(link).then(
      () => (kopieren.textContent = 'Kopiert ✓'),
      () => feld.select(),
    );
  }, 'haupt');
  const qr = h('div', { class: 'qr', role: 'img', 'aria-label': 'QR-Code zum Link' });
  try {
    const code = qrcode(0, 'L');
    code.addData(link);
    code.make();
    qr.innerHTML = code.createSvgTag({ cellSize: 3, margin: 3, scalable: true });
  } catch {
    qr.remove();
  }
  const teile: Node[] = [qr, h('p', { class: 'hinweis' }, 'QR-Code mit der Handykamera scannen – oder den Link kopieren:'), feld, h('div', { class: 'knopfreihe' }, kopieren, typeof navigator.share === 'function' ? knopf('Teilen …', () => void navigator.share({ title: 'Meine Wunschtorte', url: link }).catch(() => undefined)) : null)];
  if (linkOhneFoto(k)) teile.push(h('p', { class: 'hinweis' }, 'Dein eigenes Foto ist im Link nicht enthalten – bitte bei der Bestellung mitschicken.'));
  return h('div', { class: 'link-block' }, ...teile);
}

export async function teilenDialog(k: KuchenKonfig): Promise<void> {
  dialog('Torte teilen', h('p', {}, 'Mit diesem Link sieht jeder genau diese Torte – zum Beispiel zum Abstimmen mit der Familie.'), await linkFeld(k));
}

export async function arStarten(stage: Stage, k: KuchenKonfig): Promise<void> {
  const torte = stage.torte;
  const { arPruefen, quickLook, webXr } = await import('../render/ar');
  const { art, grund } = await arPruefen();
  const kamera = async (hinweis: string) => {
    const { kameraAnsicht } = await import('../render/kameraAnsicht');
    await kameraAnsicht(torte!, hinweis);
  };
  const vereinfacht = '1 Finger: verschieben · 2 Finger: größer/kleiner und drehen.';
  try {
    if (torte && art === 'quicklook') return await quickLook(torte);
    if (torte && art === 'webxr') {
      try {
        return await webXr(torte);
      } catch {
        return await kamera(`Echte AR ließ sich nicht starten – vereinfachte Kamera-Ansicht. ${vereinfacht}`);
      }
    }
    if (torte && art === 'kamera') return await kamera(`${grund ? `${grund} ` : ''}Hier die vereinfachte Kamera-Ansicht: ${vereinfacht}`);
  } catch (fehler) {
    const e = fehler as Error;
    const verweigert = e.name === 'NotAllowedError' || e.name === 'SecurityError';
    dialog(
      'Kamera konnte nicht geöffnet werden',
      h('p', {}, verweigert ? 'Der Zugriff auf die Kamera wurde nicht erlaubt. Erlaube die Kamera in den Browser-Einstellungen für diese Seite und versuche es erneut.' : `Fehler: ${e.message}`),
      ...(grund ? [h('p', { class: 'hinweis' }, grund)] : []),
    );
    return;
  }
  dialog(
    'Torte in deinem Raum ansehen',
    h('p', {}, 'Die AR-Ansicht stellt die Torte in Originalgröße auf deinen Tisch – mit der Handykamera.'),
    h('p', {}, 'Sie funktioniert auf dem iPhone/iPad (Safari) und auf Android-Handys (Chrome). Öffne diesen Link auf deinem Handy und tippe dort auf „In meinem Raum ansehen“:'),
    await linkFeld(k),
  );
}

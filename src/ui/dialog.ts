import '../styles.css'; // Dialoge gibt es auch auf der Startseite
import { h, knopf } from './elemente';

/** Einfacher Dialog über der Seite; Escape, Klick daneben und „Schließen“ beenden ihn. */
export function dialog(titel: string, ...inhalt: Node[]): HTMLElement {
  const vorher = document.activeElement as HTMLElement | null;
  const zu = () => huelle.remove();
  const schliessen = knopf('Schließen', zu);
  const huelle = h('div', { class: 'dialog-huelle', role: 'dialog', 'aria-modal': 'true', 'aria-label': titel }, h('div', { class: 'dialog' }, h('h2', {}, titel), ...inhalt, h('div', { class: 'knopfreihe' }, schliessen)));
  huelle.addEventListener('click', (e) => e.target === huelle && zu());
  huelle.addEventListener('keydown', (e) => e.key === 'Escape' && zu());
  // auch wenn der Inhalt den Dialog selbst schließt, kehrt der Fokus zurück
  new MutationObserver((_, o) => {
    if (huelle.isConnected) return;
    o.disconnect();
    vorher?.focus({ preventScroll: true });
  }).observe(document.body, { childList: true });
  document.body.append(huelle);
  schliessen.focus({ preventScroll: true }); // lange Dialoge oben anfangen lassen
  return huelle;
}

import { ausIso, isoTag, STATUS_TEXT, type TagStatus } from '../modell/kalender';
import { h } from './elemente';

const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/**
 * Monatskalender. `status` bestimmt die Darstellung, `waehlbar` welche Tage man antippen kann
 * (Kunden: nur freie; Verwaltung: alle künftigen, um sie zu sperren oder zu öffnen).
 */
export function kalender(o: {
  gewaehlt: string;
  status: (tag: string) => TagStatus;
  waehlbar: (s: TagStatus) => boolean;
  waehle: (tag: string) => void;
  /** angezeigter Monat (JJJJ-MM), damit ein Neuaufbau nicht zurückspringt */
  monat?: string;
  monatGeaendert?: (monat: string) => void;
  zusatz?: (tag: string) => string;
}): HTMLElement {
  const heute = new Date();
  const start = ausIso(o.monat ? `${o.monat}-01` : o.gewaehlt) ?? heute;
  let jahr = start.getFullYear();
  let monat = start.getMonth();
  const titel = h('strong', { 'aria-live': 'polite' });
  const raster = h('div', { class: 'kalender-raster' });
  const pfeil = (zeichen: string, name: string, d: number) => {
    const b = h('button', { type: 'button', class: 'werkzeug', 'aria-label': name }, zeichen);
    b.addEventListener('click', () => {
      const m = new Date(jahr, monat + d, 1);
      jahr = m.getFullYear();
      monat = m.getMonth();
      o.monatGeaendert?.(isoTag(m).slice(0, 7));
      zeichne();
    });
    return b;
  };
  const zurueck = pfeil('‹', 'Voriger Monat', -1);
  const weiter = pfeil('›', 'Nächster Monat', 1);
  const zeichne = () => {
    titel.textContent = new Date(jahr, monat, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
    const abstand = (jahr - heute.getFullYear()) * 12 + monat - heute.getMonth();
    zurueck.disabled = abstand <= 0;
    weiter.disabled = abstand >= 18;
    const leer = (new Date(jahr, monat, 1).getDay() + 6) % 7;
    const anzahl = new Date(jahr, monat + 1, 0).getDate();
    raster.replaceChildren(
      ...TAGE.map((t) => h('span', { class: 'kalender-kopf', 'aria-hidden': 'true' }, t)),
      ...Array.from({ length: leer }, () => h('span')),
      ...Array.from({ length: anzahl }, (_, i) => {
        const datum = new Date(jahr, monat, i + 1);
        const tag = isoTag(datum);
        const s = o.status(tag);
        const zusatz = o.zusatz?.(tag) ?? '';
        const b = h(
          'button',
          {
            type: 'button',
            class: `kalender-tag ${s}`,
            'data-tag': tag,
            'aria-pressed': String(tag === o.gewaehlt),
            'aria-label': `${datum.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${STATUS_TEXT[s]}${zusatz ? `, ${zusatz}` : ''}`,
          },
          String(i + 1),
          zusatz ? h('small', {}, zusatz) : null,
        );
        b.disabled = !o.waehlbar(s);
        b.addEventListener('click', () => o.waehle(tag));
        return b;
      }),
    );
  };
  zeichne();
  return h('div', { class: 'kalender' }, h('div', { class: 'kalender-leiste' }, zurueck, titel, weiter), raster);
}

export const kalenderLegende = (): HTMLElement =>
  h('p', { class: 'kalender-legende' }, h('span', { class: 'frei' }, 'frei'), h('span', { class: 'zu' }, 'nicht möglich'), h('span', { class: 'voll' }, 'ausgebucht'));

import { BACKSTUBE_ORT, sucheOrte, type Ort } from '../modell/entfernung';
import { h } from './elemente';

/** Suchfeld für den Lieferort mit Vorschlägen (Tippen, Pfeiltasten und Enter). */
export function ortsuche(waehle: (o: Ort) => void): HTMLElement {
  const input = h('input', {
    type: 'text',
    placeholder: 'z. B. Echternach',
    autocomplete: 'off',
    maxlength: 60,
    role: 'combobox',
    'aria-expanded': 'false',
    'aria-controls': 'ort-treffer',
    'aria-autocomplete': 'list',
  });
  const treffer = h('div', { class: 'ort-treffer', id: 'ort-treffer', role: 'listbox', 'aria-label': 'Passende Orte' });
  const meldung = h('p', { class: 'hinweis', role: 'status' });
  let gefunden: Ort[] = [];
  let aktiv = 0;

  const markiere = (i: number) => {
    aktiv = i;
    [...treffer.children].forEach((e, j) => e.setAttribute('aria-selected', String(j === i)));
    if (gefunden.length) input.setAttribute('aria-activedescendant', `ort-${i}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const zeige = () => {
    gefunden = sucheOrte(input.value);
    treffer.replaceChildren(
      ...gefunden.map((o, i) => {
        const z = h('div', { class: 'ort-zeile', id: `ort-${i}`, role: 'option' }, h('span', {}, o.anzeige), h('span', { class: 'ort-km' }, `${o.km} km`));
        z.addEventListener('click', () => waehle(o));
        return z;
      }),
    );
    input.setAttribute('aria-expanded', String(gefunden.length > 0));
    meldung.textContent = input.value.trim().length >= 2 && !gefunden.length ? 'Diesen Ort kennen wir nicht. Stell die Entfernung bitte unten ein.' : '';
    markiere(0);
    // auf dem Handy lägen die Vorschläge sonst unter der Preisleiste
    if (gefunden.length) input.parentElement?.scrollIntoView({ block: 'start' });
  };
  input.addEventListener('input', zeige);
  input.addEventListener('keydown', (e) => {
    if (!gefunden.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      markiere((aktiv + (e.key === 'ArrowDown' ? 1 : -1) + gefunden.length) % gefunden.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      waehle(gefunden[aktiv]);
    }
  });
  return h(
    'div',
    { class: 'ortsuche' },
    h('label', { class: 'feld' }, h('span', { class: 'feld-name' }, 'Wohin liefern wir?'), input),
    treffer,
    meldung,
    h('p', { class: 'hinweis' }, `Der Ort genügt. Wir rechnen die Fahrstrecke ab ${BACKSTUBE_ORT}. Kartendaten: `, h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '© OpenStreetMap')),
  );
}

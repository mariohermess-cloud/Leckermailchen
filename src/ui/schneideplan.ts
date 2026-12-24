import { kosten } from '../kosten/speicher';
import { schneideHinweise, schneideplan, type EtagenPlan } from '../modell/schneideplan';
import type { KuchenKonfig } from '../modell/typen';
import { dialog } from './dialog';
import { h, knopf, svg } from './elemente';

const linie = ([[x1, y1], [x2, y2]]: EtagenPlan['linien'][number]) => `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;
const kreis = (r: number) => `M${-r} 0A${r} ${r} 0 1 0 ${r} 0A${r} ${r} 0 1 0 ${-r} 0`;

function zeichnung(p: EtagenPlan, groesste: number): SVGSVGElement {
  const g = groesste / 2 + 0.6;
  const el = svg(`${-g} ${-g} ${2 * g} ${2 * g}`, [
    { d: `${p.umriss.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')}Z`, fill: '#f6ddd6' },
    { d: [...p.kreise.map(kreis), ...p.linien.map(linie)].join(''), fill: 'none' },
  ]);
  el.setAttribute('class', 'schnittbild');
  return el;
}

/** Zeigt, wie sich genau diese Torte in gleich große Stücke schneiden lässt. */
export function schneideplanDialog(k: KuchenKonfig): void {
  const plaene = schneideplan(k, kosten.daten.einstellungen.portionFlaeche);
  const hinweise = schneideHinweise(k);
  const groesste = Math.max(...plaene.map((p) => p.durchmesser));
  const pdf = knopf('Als PDF speichern', () => {
    pdf.disabled = true;
    void import('../druck/schneideplanPdf')
      .then(({ schneideplanPdf }) => schneideplanPdf(plaene, hinweise).save('schneideplan.pdf'))
      .finally(() => (pdf.disabled = false));
  }, 'haupt');
  dialog(
    'So schneidest du deine Torte an',
    h('p', {}, `${plaene.reduce((s, p) => s + p.stuecke, 0)} gleich große Stücke${k.bestellung.portion === 'klein' ? ' in Buffetgröße' : ''}.`),
    ...plaene.map((p) => h('div', { class: 'schnitt-etage' }, zeichnung(p, groesste), h('div', {}, h('strong', {}, plaene.length > 1 ? `Etage ${p.etage}: ${p.stuecke} Stücke` : `${p.stuecke} Stücke`), h('p', {}, p.anleitung)))),
    h('ul', { class: 'schnitt-hinweise' }, ...hinweise.map((t) => h('li', {}, t))),
    h('div', { class: 'knopfreihe' }, pdf),
  );
}

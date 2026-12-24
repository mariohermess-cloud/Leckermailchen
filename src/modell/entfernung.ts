import { ortZeilen } from '../archiv/entfernungen';

/**
 * Fahrstrecke von der Backstube zum Kunden. Die Strecken sind vorab berechnet und
 * stecken in der App: Beim Suchen wird nichts an einen Kartendienst geschickt.
 */

export const BACKSTUBE_ORT = 'Berdorf';

export interface Ort {
  name: string;
  /** Name mit Gemeinde bzw. Land, falls nötig */
  anzeige: string;
  /** einfache Fahrstrecke in km */
  km: number;
  /** Suchschlüssel: Hauptname zuerst, dann weitere Namen */
  schluessel: string[];
}

const LAENDER: Record<string, string> = { DE: 'Deutschland', BE: 'Belgien', FR: 'Frankreich' };

/** Klein, ohne Akzente und Satzzeichen, damit „Kaell“, „Käl“ und „kal“ zusammenfinden. */
export function suchform(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(sankt|saint)\b/g, 'st')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Umlaute als ae/oe/ue getippt: zweite Schreibweise des Namens */
const umschrift = (text: string) => suchform(text.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'));

let liste: Ort[] | null = null;

export function orte(): Ort[] {
  return (liste ??= ortZeilen.map(([name, land, km, gemeinde, auch]) => {
    const zusatz = [gemeinde, LAENDER[land]].filter(Boolean).join(', ');
    const namen = [name, ...(auch ? auch.split('|') : [])];
    return { name, anzeige: zusatz ? `${name} (${zusatz})` : name, km, schluessel: [...new Set(namen.flatMap((n) => [suchform(n), umschrift(n)]))] };
  }));
}

/** Passende Orte: genaue Treffer zuerst, dann Wortanfang, dann mitten im Namen; bei Gleichstand der nähere. */
export function sucheOrte(eingabe: string, anzahl = 6): Ort[] {
  const s = suchform(eingabe);
  if (s.length < 2) return [];
  const rang = (o: Ort): number =>
    Math.min(...o.schluessel.map((n) => (n === s ? 0 : n.startsWith(s) ? 1 : n.includes(` ${s}`) ? 2 : n.includes(s) ? 3 : 9)));
  return orte()
    .map((o) => ({ o, r: rang(o) }))
    .filter((x) => x.r < 9)
    .sort((a, b) => a.r - b.r || a.o.km - b.o.km)
    .slice(0, anzahl)
    .map((x) => x.o);
}

/** Text für Anfrage, Backzettel und Verwaltung, z. B. „Lieferung nach Echternach, ca. 6 km ab Berdorf“. */
export function lieferText(b: { ort: string; km: number }): string {
  return `Lieferung${b.ort ? ` nach ${b.ort}` : ''}, ca. ${b.km} km ab ${BACKSTUBE_ORT}`;
}

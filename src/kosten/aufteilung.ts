import type { KuchenKonfig } from '../modell/typen';
import { berechne } from './rechner';
import type { KostenDaten, Kalkulation, Posten } from './typen';

/** Verständliche Gruppen, in die der Endpreis für Kunden aufgeteilt wird. */
export const PREIS_GRUPPEN = [
  { id: 'grund', name: 'Planung & Verpackung' },
  { id: 'teig', name: 'Teig & Backen' },
  { id: 'fuellung', name: 'Füllung' },
  { id: 'ueberzug', name: 'Überzug & Farbe' },
  { id: 'rand', name: 'Bordüren & Drip' },
  { id: 'schrift', name: 'Schrift, Namen & Zahlen' },
  { id: 'druck', name: 'Essbarer Druck' },
  { id: 'deko', name: 'Motive, Deko & Streusel' },
  { id: 'wunsch', name: 'Allergien & Ernährung' },
  { id: 'eil', name: 'Eilzuschlag' },
  { id: 'lieferung', name: 'Lieferung & Aufbau' },
] as const;

export type PreisGruppe = (typeof PREIS_GRUPPEN)[number]['id'];

export interface PreisTeil {
  id: PreisGruppe;
  name: string;
  /** Anteil am Endpreis in € inkl. MwSt. */
  betrag: number;
}

function gruppeVon(p: Posten): PreisGruppe {
  switch (p.gruppe) {
    case 'Allgemein':
    case 'Zubehör':
      return 'grund';
    case 'Schrift':
      return 'schrift';
    case 'Druck':
      return 'druck';
    case 'Sonderwünsche':
      return 'wunsch';
    case 'Farben':
      return 'ueberzug';
    case 'Deko':
    case 'Motive':
      return 'deko';
  }
  if (p.text.startsWith('Teig') || p.text.startsWith('Stützsystem')) return 'teig';
  if (p.text.startsWith('Füllung')) return 'fuellung';
  if (p.text.startsWith('Bordüre') || p.text.startsWith('Drip')) return 'rand';
  if (/^(Überzug|Metallic)/.test(p.text)) return 'ueberzug';
  return 'deko';
}

/**
 * Teilt den Endpreis auf Gruppen auf. Die Summe entspricht genau dem angezeigten Preis:
 * Rundung und Mindestpreis stecken in „Planung & Verpackung“. Einkaufspreise, Stundensatz und
 * Aufschlag bleiben verborgen, sichtbar ist nur der jeweilige Anteil am Kundenpreis.
 */
export function preisAufteilung(kalk: Kalkulation, daten: KostenDaten): PreisTeil[] {
  const e = daten.einstellungen;
  const mitSteuer = 1 + e.mwst / 100;
  const faktor = (1 + e.aufschlag / 100) * mitSteuer;
  const summe = new Map<PreisGruppe, number>();
  const plus = (id: PreisGruppe, b: number) => summe.set(id, (summe.get(id) ?? 0) + b);
  for (const p of kalk.posten) plus(gruppeVon(p), (p.kosten + (p.minuten / 60) * e.stundensatz) * faktor);
  plus('eil', kalk.eilzuschlag * mitSteuer);
  plus('lieferung', (kalk.lieferung + kalk.aufbau) * mitSteuer);
  plus('grund', kalk.preis - [...summe.values()].reduce((a, b) => a + b, 0));
  return PREIS_GRUPPEN.map((g) => ({ ...g, betrag: summe.get(g.id) ?? 0 })).filter((t) => t.betrag > 0.005);
}

/** Preis einer Konfiguration ohne Umweg über die ganze Kalkulation. */
export const preisVon = (k: KuchenKonfig, daten: KostenDaten): number => berechne(k, daten).preis;

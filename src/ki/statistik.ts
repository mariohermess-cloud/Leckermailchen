import { kosten } from '../kosten/speicher';
import type { KuchenKonfig } from '../modell/typen';

/**
 * Trend-Statistik.
 *  - Mit Server: anonyme Zähler aller Besucher (welche Vorlagen, Motive … gewählt werden).
 *  - Ohne Server: die Verwaltung zählt die Bestellungen, die sie per Link geladen hat.
 * Es werden keine personenbezogenen Daten erfasst.
 */

export type EreignisArt = 'vorlage' | 'galerie' | 'katalog' | 'symbol' | 'topper' | 'form' | 'ueberzug' | 'anfrage' | 'teilen' | 'ar' | 'wunsch';

const gesendet = new Set<string>();

/** Ereignis an den Server melden (einmal je Sitzung und Wert, ohne auf Antwort zu warten). */
export function zaehle(art: EreignisArt, id: string): void {
  const url = kosten.daten.einstellungen.serverUrl.trim().replace(/\/+$/, '');
  if (!url || !/^[\w-]{1,80}$/.test(id)) return;
  const schluessel = `${art}:${id}`;
  if (gesendet.has(schluessel)) return;
  gesendet.add(schluessel);
  try {
    // text/plain = „einfache“ Anfrage ohne CORS-Vorabprüfung
    navigator.sendBeacon?.(`${url}/ereignis`, new Blob([JSON.stringify({ art, id })], { type: 'text/plain' }));
  } catch {
    /* Statistik ist unwichtig – Fehler ignorieren */
  }
}

/** Bei einer Anfrage: die wichtigsten Merkmale der Torte zählen. */
export function anfrageZaehlen(k: KuchenKonfig): void {
  zaehle('anfrage', k.thema ?? 'eigene');
  zaehle('form', k.form);
  k.etagen.forEach((e) => zaehle('ueberzug', e.ueberzug));
  if (k.aufleger.aktiv && k.aufleger.galerie) zaehle('galerie', k.aufleger.galerie);
  if (k.aufleger.aktiv && k.aufleger.katalog) zaehle('katalog', k.aufleger.katalog);
  k.symbole.forEach((s) => zaehle('symbol', s.symbol));
  k.topper.forEach((t) => zaehle('topper', t.typ));
}

/* ---------- Bestellungen in der Verwaltung (ohne Server) ---------- */

const SCHLUESSEL = 'leckermailchen.bestellungen.v1';

export interface BestellEintrag {
  /** Monat der Bestellung (JJJJ-MM) */
  monat: string;
  thema: string;
  form: string;
  etagen: number;
  merkmale: string[];
}

export function bestellungenLesen(): BestellEintrag[] {
  try {
    return JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]') as BestellEintrag[];
  } catch {
    return [];
  }
}

/** Eine per Link geladene Bestellung merken (doppelte Links zählen einmal). */
export function bestellungMerken(k: KuchenKonfig, link: string): void {
  try {
    const liste = bestellungenLesen();
    const kennung = link.slice(-40);
    if (liste.some((b) => b.merkmale.includes(`#${kennung}`))) return;
    const merkmale = [
      `#${kennung}`,
      ...k.etagen.map((e) => `ueberzug:${e.ueberzug}`),
      ...(k.aufleger.aktiv && k.aufleger.galerie ? [`galerie:${k.aufleger.galerie}`] : []),
      ...(k.aufleger.aktiv && k.aufleger.katalog ? [`katalog:${k.aufleger.katalog}`] : []),
      ...k.symbole.map((s) => `symbol:${s.symbol}`),
      ...k.topper.map((t) => `topper:${t.typ}`),
      ...k.allergien.map((a) => `allergie:${a}`),
    ];
    liste.push({ monat: (k.bestellung.termin || new Date().toISOString()).slice(0, 7), thema: k.thema ?? 'eigene', form: k.form, etagen: k.etagen.length, merkmale });
    localStorage.setItem(SCHLUESSEL, JSON.stringify(liste.slice(-2000)));
  } catch {
    /* ohne Speicher keine Statistik */
  }
}

export async function serverStatistik(adminSchluessel: string): Promise<Array<{ monat: string; art: string; id: string; anzahl: number }>> {
  const url = kosten.daten.einstellungen.serverUrl.trim().replace(/\/+$/, '');
  const antwort = await fetch(`${url}/statistik`, { headers: { authorization: `Bearer ${adminSchluessel}` } });
  if (antwort.status === 401) throw new Error('Admin-Schlüssel stimmt nicht.');
  if (!antwort.ok) throw new Error(`Server antwortet nicht (${antwort.status}).`);
  return ((await antwort.json()) as { zaehler: Array<{ monat: string; art: string; id: string; anzahl: number }> }).zaehler;
}

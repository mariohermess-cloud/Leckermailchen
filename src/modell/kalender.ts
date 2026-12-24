import { tageBis } from '../kosten/rechner';
import type { KalenderEinstellungen } from '../kosten/typen';

/** Termine: welche Tage Kunden anfragen können. Alle Daten als ISO-Tag (JJJJ-MM-TT) in Ortszeit. */

export type TagStatus = 'frei' | 'vergangen' | 'vorlauf' | 'zu' | 'voll';

/** Stand auf dem Server: zugesagte Bestellungen je Tag und von der Backstube gesperrte Tage. */
export interface Belegung {
  tage: Record<string, number>;
  zu: string[];
}

export const leereBelegung = (): Belegung => ({ tage: {}, zu: [] });

export function isoTag(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function ausIso(tag: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tag);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

export function datumText(tag: string, lang = false): string {
  return ausIso(tag)?.toLocaleDateString('de-DE', lang ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : undefined) ?? 'noch offen';
}

/** Mindestvorlauf in Tagen; Etagentorten brauchen länger. */
export function vorlaufTage(etagen: number, minVorlauf: number, e: KalenderEinstellungen): number {
  return etagen > 1 ? Math.max(minVorlauf, e.vorlaufEtagen) : minVorlauf;
}

export function tagStatus(tag: string, vorlauf: number, e: KalenderEinstellungen, belegung: Belegung, heute = new Date()): TagStatus {
  const d = ausIso(tag);
  const rest = tageBis(tag, heute);
  if (!d || rest === null || rest < 0) return 'vergangen';
  if (e.wochentageZu.includes(d.getDay()) || e.sperrtage.includes(tag) || belegung.zu.includes(tag)) return 'zu';
  if (rest < vorlauf) return 'vorlauf';
  if (e.maxProTag > 0 && (belegung.tage[tag] ?? 0) >= e.maxProTag) return 'voll';
  return 'frei';
}

export const STATUS_TEXT: Record<TagStatus, string> = {
  frei: 'frei',
  vergangen: 'vorbei',
  vorlauf: 'zu kurzfristig',
  zu: 'geschlossen',
  voll: 'ausgebucht',
};

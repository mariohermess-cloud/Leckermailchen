import { kosten } from '../kosten/speicher';
import { leereBelegung, type Belegung } from '../modell/kalender';
import { serverAdresse } from './wunsch';

/** Anfragen über den eigenen Server (server/src/anfragen.ts): abschicken, verwalten, freie Tage. */

export type AnfrageStatus = 'offen' | 'bestaetigt' | 'abgelehnt';

export interface NeueAnfrage {
  art: 'torte' | 'probierbox';
  name: string;
  email: string;
  telefon: string;
  /** JJJJ-MM-TT */
  termin: string;
  beschreibung: string;
  wunsch: string;
  /** Teilen-Link der Torte ('' bei der Probierbox) */
  link: string;
  richtpreis: number;
  /** eigenes Foto des Kunden als Data-URL ('' = keins) */
  foto: string;
}

export interface Anfrage extends Omit<NeueAnfrage, 'foto'> {
  id: string;
  eingang: string;
  status: AnfrageStatus;
  hatFoto: boolean;
}

let belegung = leereBelegung();
let kann = false;
let laden: Promise<void> | null = null;
const horcher: Array<() => void> = [];

export const belegungStand = (): Belegung => belegung;
export const serverKannAnfragen = (): boolean => kann;
export const beiBelegung = (f: () => void): void => void horcher.push(f);

/** Datenschutztext vollständig? Platzhalter in eckigen Klammern gelten als unfertig. */
export const rechtstextFertig = (text: string): boolean => text.trim().length > 0 && !/\[[^\]]+\]/.test(text);

/** Direkt abschicken geht erst mit aktuellem Server UND fertigem Datenschutztext, weil dann Kundendaten gespeichert werden. */
export const direktMoeglich = (): boolean => kann && rechtstextFertig(kosten.daten.einstellungen.datenschutz);

/** Fragt freie Tage ab; ein Server ohne diese Funktion (oder keiner) ist kein Fehler. */
export function belegungLaden(neu = false): Promise<void> {
  if (laden && !neu) return laden;
  laden = (async () => {
    await kosten.bereit;
    const url = serverAdresse();
    if (!url) return;
    try {
      const antwort = await fetch(`${url}/belegung`, { cache: 'no-cache' });
      if (!antwort.ok) return;
      const b = (await antwort.json()) as Partial<Belegung>;
      belegung = { tage: b.tage ?? {}, zu: Array.isArray(b.zu) ? b.zu : [] };
      kann = true;
      horcher.forEach((f) => f());
    } catch {
      /* offline: Kalender arbeitet mit den veröffentlichten Einstellungen */
    }
  })();
  return laden;
}

async function ruf<T>(pfad: string, koerper: unknown, schluessel = ''): Promise<T> {
  const antwort = await fetch(`${serverAdresse()}${pfad}`, {
    method: koerper === undefined ? 'GET' : 'POST',
    headers: { ...(koerper === undefined ? {} : { 'content-type': 'application/json' }), ...(schluessel ? { authorization: `Bearer ${schluessel}` } : {}) },
    body: koerper === undefined ? undefined : JSON.stringify(koerper),
  }).catch(() => {
    throw new Error('Der Server ist gerade nicht erreichbar.');
  });
  const daten = (await antwort.json().catch(() => ({}))) as T & { fehler?: string };
  if (antwort.status === 401) throw new Error('Admin-Schlüssel stimmt nicht.');
  if (antwort.status === 404 && !daten.fehler?.startsWith('Anfrage')) throw new Error('Der Server kennt diese Funktion noch nicht. Bitte die neue Fassung einspielen (server/README.md).');
  if (!antwort.ok) throw new Error(daten.fehler ?? `Server antwortet nicht (${antwort.status}).`);
  return daten;
}

export const anfrageAbschicken = (a: NeueAnfrage) => ruf<{ nummer: string }>('/anfrage', a).then((d) => d.nummer);
export const anfragenLaden = (s: string) => ruf<{ anfragen: Anfrage[] }>('/anfragen', undefined, s).then((d) => d.anfragen);
export const anfrageFoto = (id: string, s: string) => ruf<{ foto: string }>(`/anfragen/${id}/foto`, undefined, s).then((d) => d.foto);
export const anfrageStatus = (id: string, status: AnfrageStatus, s: string) => ruf<{ ok: true }>(`/anfragen/${id}/status`, { status }, s);
export const anfrageLoeschen = (id: string, s: string) => ruf<{ ok: true }>(`/anfragen/${id}/loeschen`, {}, s);
export const tageSperren = (zu: string[], s: string) => ruf<{ ok: true }>('/kalender', { zu }, s);

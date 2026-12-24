import type { Env } from './index';

/**
 * Kundenanfragen und freie Tage, gespeichert im KV-Speicher:
 *   anfrage:<id>  Anfrage als JSON        foto:<id>  eigenes Foto des Kunden (Data-URL)
 *   belegung      { tage: { "JJJJ-MM-TT": [ids] }, zu: ["JJJJ-MM-TT"] }
 * Anfragen und Fotos löschen sich 180 Tage nach dem Eingang von selbst.
 */

const AUFBEWAHRUNG_TAGE = 180;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^L-[A-Z0-9]{6}$/;
const STATUS = ['offen', 'bestaetigt', 'abgelehnt'] as const;

export interface Anfrage {
  id: string;
  art: 'torte' | 'probierbox';
  name: string;
  email: string;
  telefon: string;
  termin: string;
  beschreibung: string;
  wunsch: string;
  link: string;
  richtpreis: number;
  eingang: string;
  status: (typeof STATUS)[number];
  hatFoto: boolean;
}

interface Belegung {
  tage: Record<string, string[]>;
  zu: string[];
}

type Antwort = [daten: unknown, status: number];

const heute = () => new Date().toISOString().slice(0, 10);
const ablauf = (eingang: string) => Math.floor(Date.parse(eingang) / 1000) + AUFBEWAHRUNG_TAGE * 86400;

function istTag(wert: unknown): wert is string {
  return typeof wert === 'string' && TAG.test(wert) && !Number.isNaN(Date.parse(wert)) && new Date(wert).toISOString().startsWith(wert);
}

/** Prüft und kürzt die Eingabe eines Kunden; Text = Fehlermeldung. */
export function anfrageLesen(roh: unknown, tag = heute()): (Omit<Anfrage, 'id' | 'eingang' | 'status' | 'hatFoto'> & { foto: string }) | string {
  const r = (roh ?? {}) as Record<string, unknown>;
  const text = (feld: string, max: number) => (typeof r[feld] === 'string' ? (r[feld] as string).trim().slice(0, max) : '');
  const einzeilig = (feld: string, max: number) => text(feld, max).replace(/\s+/g, ' ');
  const a = {
    art: r.art === 'probierbox' ? ('probierbox' as const) : ('torte' as const),
    name: einzeilig('name', 100),
    email: einzeilig('email', 160),
    telefon: einzeilig('telefon', 40),
    termin: text('termin', 10),
    beschreibung: text('beschreibung', 6000),
    wunsch: text('wunsch', 2000),
    link: text('link', 12000),
    richtpreis: typeof r.richtpreis === 'number' && Number.isFinite(r.richtpreis) ? Math.min(100_000, Math.max(0, r.richtpreis)) : 0,
    foto: typeof r.foto === 'string' ? r.foto : '',
  };
  if (!a.name) return 'Bitte gib deinen Namen an.';
  if (!/^[^\s@<>?&,;]+@[^\s@<>?&,;]+\.[^\s@<>?&,;]+$/.test(a.email)) return 'Bitte prüfe deine E-Mail-Adresse.';
  if (!istTag(a.termin) || a.termin < tag) return 'Bitte wähle einen Termin.';
  if (a.link && !/^https?:\/\/[^\s#]+#torte=[\w-]+$/.test(a.link)) return 'Der Link zur Torte ist ungültig.';
  if (a.foto && (a.foto.length > 2_500_000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a.foto))) return 'Das Foto ist zu groß oder kein Bild.';
  return a;
}

async function belegungLesen(env: Env): Promise<Belegung> {
  const b = await env.STATISTIK.get<Belegung>('belegung', 'json');
  return { tage: b?.tage ?? {}, zu: b?.zu ?? [] };
}

async function belegungSchreiben(env: Env, b: Belegung): Promise<void> {
  const ab = heute();
  const tage = Object.fromEntries(Object.entries(b.tage).filter(([tag, ids]) => tag >= ab && ids.length));
  await env.STATISTIK.put('belegung', JSON.stringify({ tage, zu: [...new Set(b.zu)].filter((t) => t >= ab).sort() }));
}

/** Anfrage aus allen Tagen austragen und, wenn zugesagt, an ihrem Termin eintragen. */
async function eintragen(env: Env, id: string, termin: string | null): Promise<void> {
  const b = await belegungLesen(env);
  for (const tag of Object.keys(b.tage)) b.tage[tag] = b.tage[tag].filter((x) => x !== id);
  if (termin) (b.tage[termin] ??= []).push(id);
  await belegungSchreiben(env, b);
}

/** Nur Anzahl je Tag, nie wer bestellt hat. */
export async function belegung(env: Env): Promise<Antwort> {
  const b = await belegungLesen(env);
  return [{ tage: Object.fromEntries(Object.entries(b.tage).map(([tag, ids]) => [tag, ids.length])), zu: b.zu }, 200];
}

export async function anfrageAnnehmen(roh: unknown, env: Env): Promise<{ antwort: Antwort; neu?: Anfrage }> {
  const gelesen = anfrageLesen(roh);
  if (typeof gelesen === 'string') return { antwort: [{ fehler: gelesen }, 400] };
  const { foto, ...rest } = gelesen;
  const zeichen = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const id = `L-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => zeichen[b % zeichen.length]).join('')}`;
  const neu: Anfrage = { id, ...rest, eingang: new Date().toISOString(), status: 'offen', hatFoto: !!foto };
  const expiration = ablauf(neu.eingang);
  if (foto) await env.STATISTIK.put(`foto:${id}`, foto, { expiration });
  await env.STATISTIK.put(`anfrage:${id}`, JSON.stringify(neu), { expiration });
  return { antwort: [{ nummer: id }, 201], neu };
}

/** Alles hinter dem Admin-Schlüssel; null = Pfad gehört nicht hierher. */
export async function verwaltung(methode: string, pfad: string, koerper: () => Promise<unknown>, env: Env): Promise<Antwort | null> {
  if (methode === 'GET' && pfad === '/anfragen') {
    const anfragen: Anfrage[] = [];
    let cursor: string | undefined;
    do {
      const seite = await env.STATISTIK.list({ prefix: 'anfrage:', cursor });
      const teil = await Promise.all(seite.keys.map((k) => env.STATISTIK.get<Anfrage>(k.name, 'json')));
      anfragen.push(...teil.filter((a): a is Anfrage => a !== null));
      cursor = seite.list_complete ? undefined : seite.cursor;
    } while (cursor);
    return [{ anfragen: anfragen.sort((a, b) => b.eingang.localeCompare(a.eingang)) }, 200];
  }
  if (methode === 'POST' && pfad === '/kalender') {
    const zu = ((await koerper()) as { zu?: unknown } | null)?.zu;
    if (!Array.isArray(zu) || zu.length > 600 || !zu.every(istTag)) return [{ fehler: 'Ungültige Tage.' }, 400];
    await belegungSchreiben(env, { ...(await belegungLesen(env)), zu });
    return [{ ok: true }, 200];
  }
  const [, bereich, id, aktion] = pfad.split('/');
  if (bereich !== 'anfragen' || !ID.test(id ?? '')) return null;
  const a = await env.STATISTIK.get<Anfrage>(`anfrage:${id}`, 'json');
  if (!a) return [{ fehler: 'Anfrage nicht gefunden.' }, 404];
  if (methode === 'GET' && aktion === 'foto') {
    const foto = await env.STATISTIK.get(`foto:${id}`);
    return foto ? [{ foto }, 200] : [{ fehler: 'Anfrage ohne Foto.' }, 404];
  }
  if (methode === 'POST' && aktion === 'status') {
    const status = ((await koerper()) as { status?: unknown } | null)?.status;
    const neu = STATUS.find((s) => s === status);
    if (!neu) return [{ fehler: 'Unbekannter Status.' }, 400];
    await env.STATISTIK.put(`anfrage:${id}`, JSON.stringify({ ...a, status: neu }), { expiration: ablauf(a.eingang) });
    await eintragen(env, id, neu === 'bestaetigt' ? a.termin : null);
    return [{ ok: true }, 200];
  }
  if (methode === 'POST' && aktion === 'loeschen') {
    await env.STATISTIK.delete(`foto:${id}`);
    await env.STATISTIK.delete(`anfrage:${id}`);
    await eintragen(env, id, null);
    return [{ ok: true }, 200];
  }
  return null;
}

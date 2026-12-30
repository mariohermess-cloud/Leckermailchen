import Anthropic from '@anthropic-ai/sdk';
import { anfrageAnnehmen, belegung, verwaltung, type Anfrage } from './anfragen';
import { MODELL, bytes, echteKosten, hoechstkosten, reservieren, type Reservierung } from './budget';

/**
 * Leckermailchen-Server (Cloudflare Worker)
 *
 *   POST /wunsch     Kundenwunsch (Text, optional Foto) → Tortenvorschlag als JSON (Claude)
 *   POST /ereignis   anonymes Ereignis zählen (Vorlage, Motiv, Anfrage …) für die Trend-Statistik
 *   GET  /statistik  Zählerstände (nur mit Admin-Schlüssel)
 *   GET  /belegung   zugesagte Bestellungen je Tag (nur Anzahl) und gesperrte Tage
 *   POST /anfrage    Kundenanfrage speichern (siehe anfragen.ts)
 *   /anfragen…, /kalender  Verwaltung der Anfragen und Tage (nur mit Admin-Schlüssel)
 *
 * Wunschtexte und Inspirationsfotos für den KI-Assistenten werden nur an Claude weitergereicht und nicht
 * abgelegt; die Statistik besteht nur aus Zählern je Monat. Anfragen enthalten Kundendaten und löschen
 * sich nach 180 Tagen.
 */

export interface Env {
  ANTHROPIC_API_KEY: string;
  ADMIN_SCHLUESSEL: string;
  /** erlaubte Herkunft(en), kommagetrennt, z. B. https://mariohermess-cloud.github.io */
  ERLAUBTE_ORIGIN: string;
  /** optional: KI-Wünsche je Tag und Besucher (Standard 5) */
  WUNSCH_PRO_TAG?: unknown;
  /** optional: KI-Budget je Monat für alle Besucher zusammen, in US-Dollar (Standard 4.5) */
  KI_BUDGET_USD?: unknown;
  /** Zähler für das KI-Budget; ohne diese Datenbank bleibt die KI aus */
  BUDGET?: D1Database;
  /** optional: Adresse, die bei jeder neuen Anfrage eine kurze Nachricht ohne Kundendaten bekommt (z. B. ntfy.sh oder Home-Assistant-Webhook) */
  MELDE_URL?: string;
  STATISTIK: KVNamespace;
}

const MAX_AUSGABE = 8000;
/** Auswahllisten der Website samt Schema: derzeit rund 27 kB. Mehr wäre ein aufgeblähter, teurer Wunsch. */
const MAX_TEXT_BYTES = 40_000;
const KI_PAUSE = 'Unsere KI-Tortendesignerin macht bis zum Monatsende Pause.';
const EREIGNISSE = new Set(['vorlage', 'galerie', 'katalog', 'symbol', 'topper', 'form', 'ueberzug', 'anfrage', 'teilen', 'ar', 'wunsch']);

interface Optionen {
  vorlagen: Array<{ id: string; name: string; beschreibung: string }>;
  formen: string[];
  ueberzuege: string[];
  teige: string[];
  fuellungen: string[];
  bordueren: string[];
  streusel: string[];
  topper: string[];
  symbole: Array<{ id: string; name: string }>;
  galerie: Array<{ id: string; name: string; thema: string }>;
  allergien: string[];
  farben: Array<{ name: string; hex: string }>;
}

function json(daten: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(daten), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors } });
}

function corsKoepfe(request: Request, env: Env): Record<string, string> {
  const herkunft = request.headers.get('origin') ?? '';
  const erlaubt = env.ERLAUBTE_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
  if (!erlaubt.includes(herkunft)) return {};
  return {
    'access-control-allow-origin': herkunft,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

const ids = (liste: unknown, max = 200): string[] =>
  Array.isArray(liste) ? liste.filter((x): x is string => typeof x === 'string' && /^[\w-]{1,80}$/.test(x)).slice(0, max) : [];

function optionenLesen(roh: unknown): Optionen {
  const o = (roh ?? {}) as Record<string, unknown>;
  const objekte = <T>(liste: unknown, felder: string[], max = 200): T[] =>
    Array.isArray(liste)
      ? (liste
          .filter((x) => x && typeof x === 'object')
          .slice(0, max)
          .map((x) => Object.fromEntries(felder.map((f) => [f, String((x as Record<string, unknown>)[f] ?? '').slice(0, 160)]))) as T[])
      : [];
  return {
    vorlagen: objekte(o.vorlagen, ['id', 'name', 'beschreibung'], 80),
    formen: ids(o.formen),
    ueberzuege: ids(o.ueberzuege),
    teige: ids(o.teige),
    fuellungen: ids(o.fuellungen),
    bordueren: ids(o.bordueren),
    streusel: ids(o.streusel),
    topper: ids(o.topper),
    symbole: objekte(o.symbole, ['id', 'name']),
    galerie: objekte(o.galerie, ['id', 'name', 'thema'], 300),
    allergien: ids(o.allergien),
    farben: objekte(o.farben, ['name', 'hex'], 80),
  };
}

const auswahl = (werte: string[]) => (werte.length ? { type: 'string', enum: werte } : { type: 'string' });
const oderNull = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] });
const objekt = (eigenschaften: Record<string, unknown>) => ({
  type: 'object',
  properties: eigenschaften,
  required: Object.keys(eigenschaften),
  additionalProperties: false,
});

/** JSON-Schema des Tortenvorschlags – die erlaubten Werte kommen aus dem Archiv der Website. */
function schema(o: Optionen): Record<string, unknown> {
  return objekt({
    vorlage: oderNull(auswahl(o.vorlagen.map((v) => v.id))),
    form: auswahl(o.formen),
    etagen: {
      type: 'array',
      description: 'von unten nach oben, 1 bis 4 Etagen; Durchmesser 10–40 cm, jede Etage mind. 3 cm schmaler; Höhe 5–18 cm',
      items: objekt({ durchmesser: { type: 'number' }, hoehe: { type: 'number' }, ueberzug: auswahl(o.ueberzuege), farbe: { type: 'string', description: 'Hex #rrggbb' } }),
    },
    teig: oderNull(auswahl(o.teige)),
    fuellung: oderNull(auswahl(o.fuellungen)),
    drip: oderNull(objekt({ farbe: { type: 'string', description: 'Hex #rrggbb' } })),
    borduere: objekt({ typ: auswahl(['keine', ...o.bordueren]), farbe: { type: 'string', description: 'Hex #rrggbb' } }),
    streusel: auswahl(['keine', ...o.streusel]),
    topper: { type: 'array', items: objekt({ typ: auswahl(o.topper), anzahl: { type: 'integer' } }) },
    symbole: {
      type: 'array',
      items: objekt({ symbol: auswahl(o.symbole.map((s) => s.id)), farbe: { type: 'string' }, ort: auswahl(['oben', 'seite', 'stehend']), anzahl: { type: 'integer' } }),
    },
    schrift: {
      type: 'array',
      items: objekt({ text: { type: 'string' }, ort: auswahl(['oben', 'seite', 'stecker', 'stehend']), farbe: { type: 'string' }, schild: { type: 'boolean' } }),
    },
    druckmotiv: oderNull(auswahl(o.galerie.map((g) => g.id))),
    druckForm: auswahl(['rund', 'rechteck', 'ganz', 'ohne']),
    seitenband: { type: 'boolean' },
    gaeste: oderNull({ type: 'integer' }),
    allergien: { type: 'array', items: auswahl(o.allergien) },
    erklaerung: { type: 'string', description: '1–2 freundliche Sätze an den Kunden (Du-Form) über den Vorschlag' },
  });
}

function systemPrompt(o: Optionen): string {
  const liste = (titel: string, zeilen: string[]) => `${titel}:\n${zeilen.join('\n')}`;
  return [
    'Du bist die Torten-Designerin der Konditorei Leckermailchen in Luxemburg. Aus dem Wunsch eines Kunden (Text, manchmal ein Foto) stellst du eine Torte zusammen, die die Backstube wirklich backen kann.',
    'Regeln:',
    '- Verwende nur die erlaubten Werte des Schemas. Farben als Hex aus der Palette unten, außer der Kunde will ausdrücklich eine andere Farbe.',
    '- Wähle eine passende Vorlage, wenn eine gut passt; die Felder darunter beschreiben trotzdem die vollständige Torte.',
    '- Größe nach Gästezahl: ca. 33 cm² Oberseite je Stück (Ø 20 cm ≈ 9, Ø 26 cm ≈ 16, Ø 30 cm ≈ 21 Stück). Ohne Angabe: eine Etage Ø 22–26 cm.',
    '- Alter oder Zahl als stehende Zahl (ort "stehend"), Namen auf ein Schild oben (ort "oben", schild true), „Happy Birthday“ gern als Stecker.',
    '- Ein Druckmotiv aus der Galerie nur, wenn es klar zum Thema passt.',
    '- Geschützte Figuren, Marken und Logos (z. B. Disney, Marvel, Paw Patrol, Pokémon, Minecraft) dürfen wir nicht nachbauen oder drucken. Setze das Thema dann mit freien Motiven, Farben und passender Deko um und sag das kurz und freundlich in der Erklärung.',
    '- Erwähnte Unverträglichkeiten (glutenfrei, vegan …) in allergien übernehmen.',
    '- Bleib geschmackvoll: höchstens 3–4 Farben, nicht zu viele Elemente.',
    '',
    liste('Vorlagen (id: Name – Beschreibung)', o.vorlagen.map((v) => `${v.id}: ${v.name} – ${v.beschreibung}`)),
    liste('Symbole (id: Name)', o.symbole.map((s) => `${s.id}: ${s.name}`)),
    liste('Galerie-Druckmotive (id: Name [Thema])', o.galerie.map((g) => `${g.id}: ${g.name} [${g.thema}]`)),
    liste('Farbpalette (Name Hex)', o.farben.map((f) => `${f.name} ${f.hex}`)),
  ].join('\n');
}

/** nur ein gekürzter Hash, keine IP-Adresse speichern */
async function kurzHash(ip: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip))))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Ein Anschluss hat bei IPv6 Milliarden Adressen mit gleicher erster Hälfte: Sie gelten zusammen als ein Besucher. */
function anschluss(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [vorn, hinten] = ip.split('::');
  const v = vorn ? vorn.split(':') : [];
  const h = hinten ? hinten.split(':') : [];
  const alle = hinten === undefined ? v : [...v, ...Array<string>(Math.max(0, 8 - v.length - h.length)).fill('0'), ...h];
  return alle.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
}

async function anfragenBegrenzen(request: Request, env: Env, art: string, limit: number): Promise<boolean> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unbekannt';
  const hash = await kurzHash(ip);
  const stunde = new Date().toISOString().slice(0, 13);
  const schluessel = `limit:${art}${stunde}:${hash}`;
  const anzahl = Number((await env.STATISTIK.get(schluessel)) ?? '0');
  if (anzahl >= limit) return false;
  await env.STATISTIK.put(schluessel, String(anzahl + 1), { expirationTtl: 7200 });
  return true;
}

async function wunsch(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  const eingabe = (await request.json().catch(() => null)) as { text?: unknown; bild?: unknown; optionen?: unknown } | null;
  const text = typeof eingabe?.text === 'string' ? eingabe.text.trim().slice(0, 1500) : '';
  const bild = typeof eingabe?.bild === 'string' ? eingabe.bild : '';
  if (!text && !bild) return json({ fehler: 'Bitte beschreibe deinen Wunsch.' }, 400, cors);
  const treffer = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(bild);
  if (bild && (!treffer || treffer[2].length > 2_000_000)) return json({ fehler: 'Das Foto ist zu groß oder kein Bild.' }, 400, cors);
  const optionen = optionenLesen(eingabe?.optionen);

  const auftrag = `Wunsch des Kunden:\n${text || '(nur Foto – bitte eine Torte im Stil des Fotos vorschlagen)'}`;
  const system = systemPrompt(optionen);
  const format = schema(optionen);
  const textBytes = bytes(system) + bytes(JSON.stringify(format)) + bytes(auftrag);
  if (textBytes > MAX_TEXT_BYTES) return json({ fehler: 'Der Wunsch ist zu groß.' }, 413, cors);

  let reservierung: Reservierung | 'budget' | 'besucher';
  try {
    if (!env.BUDGET) throw new Error('D1-Datenbank BUDGET ist nicht verbunden');
    const besucher = await kurzHash(anschluss(request.headers.get('cf-connecting-ip') ?? 'unbekannt'));
    reservierung = await reservieren(env.BUDGET, hoechstkosten(textBytes, !!treffer, MAX_AUSGABE), besucher, { budgetUsd: env.KI_BUDGET_USD, proTag: env.WUNSCH_PRO_TAG });
  } catch (fehler) {
    // Ohne Zähler lieber keine KI als unbegrenzte Kosten.
    console.error('KI-Budget nicht prüfbar', fehler);
    return json({ fehler: 'Unsere KI-Tortendesignerin ist gerade nicht erreichbar.' }, 503, cors);
  }
  if (reservierung === 'budget') return json({ fehler: KI_PAUSE }, 503, cors);
  if (reservierung === 'besucher') return json({ fehler: 'Deine KI-Vorschläge für heute sind aufgebraucht, morgen gibt es neue.' }, 429, cors);

  const inhalt: Anthropic.ContentBlockParam[] = [];
  if (treffer) inhalt.push({ type: 'image', source: { type: 'base64', media_type: treffer[1] as 'image/jpeg' | 'image/png' | 'image/webp', data: treffer[2] } });
  inhalt.push({ type: 'text', text: auftrag });

  // Keine Wiederholungen und kein Ausweichmodell: Jeder weitere Versuch könnte zusätzlich kosten, reserviert ist genau einer.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 90_000 });
  try {
    const antwort = await client.messages.create({
      model: MODELL,
      max_tokens: MAX_AUSGABE,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: format } },
      messages: [{ role: 'user', content: inhalt }],
    });
    await buchen(reservierung.abrechnen(echteKosten(antwort.usage)));
    if (antwort.stop_reason === 'refusal') return json({ fehler: 'Diesen Wunsch können wir leider nicht umsetzen. Schreib uns gern direkt.' }, 422, cors);
    if (antwort.stop_reason === 'max_tokens') return json({ fehler: 'Der Vorschlag war zu lang – bitte den Wunsch kürzer beschreiben.' }, 422, cors);
    const textBlock = antwort.content.find((b): b is Anthropic.TextBlock => b.type === 'text');
    if (antwort.stop_reason !== 'end_turn' || !textBlock) return json({ fehler: 'Kein Vorschlag erhalten.' }, 502, cors);
    await zaehlen(env, 'wunsch', 'ki').catch((e: Error) => console.error('Zählen fehlgeschlagen', e.message));
    return json({ vorschlag: JSON.parse(textBlock.text) }, 200, cors);
  } catch (fehler) {
    // Abgewiesene Aufrufe kosten nichts. Bei Abbruch, Zeitüberschreitung oder Serverfehler ist das unklar, dann bleibt die Reservierung stehen.
    const status = fehler instanceof Anthropic.APIError ? (fehler.status ?? 0) : 0;
    if ((status >= 400 && status < 500 && status !== 408) || status === 529) await buchen(reservierung.zuruecknehmen());
    if (fehler instanceof Anthropic.APIError && /reached your (specified )?(workspace )?API usage limits/i.test(fehler.message)) return json({ fehler: KI_PAUSE }, 503, cors);
    if (fehler instanceof Anthropic.RateLimitError) return json({ fehler: 'Gerade sind viele Anfragen unterwegs – bitte gleich noch einmal versuchen.' }, 503, cors);
    if (fehler instanceof Anthropic.APIError) {
      console.error('Anthropic-Fehler', fehler.status, fehler.message);
      return json({ fehler: `KI-Dienst nicht erreichbar (${fehler.status ?? 'Netzwerk'}).`, detail: String(fehler.message).slice(0, 500) }, 502, cors);
    }
    return json({ fehler: 'Unerwarteter Fehler.' }, 500, cors);
  }
}

/** Scheitert das Buchen, bleibt der höhere reservierte Betrag stehen – der Kunde bekommt seine Antwort trotzdem. */
async function buchen(buchung: Promise<void>): Promise<void> {
  await buchung.catch((e: Error) => console.error('Buchen fehlgeschlagen', e.message));
}

async function zaehlen(env: Env, art: string, id: string): Promise<void> {
  const monat = new Date().toISOString().slice(0, 7);
  const schluessel = `stat:${monat}:${art}:${id}`;
  const anzahl = Number((await env.STATISTIK.get(schluessel)) ?? '0');
  await env.STATISTIK.put(schluessel, String(anzahl + 1));
}

async function ereignis(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  const e = (await request.json().catch(() => null)) as { art?: unknown; id?: unknown } | null;
  const art = typeof e?.art === 'string' ? e.art : '';
  const id = typeof e?.id === 'string' ? e.id : '';
  if (!EREIGNISSE.has(art) || !/^[\w-]{1,80}$/.test(id)) return json({ fehler: 'ungültig' }, 400, cors);
  await zaehlen(env, art, id);
  return new Response(null, { status: 204, headers: cors });
}

function istAdmin(request: Request, env: Env): boolean {
  const schluessel = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  return !!env.ADMIN_SCHLUESSEL && schluessel === env.ADMIN_SCHLUESSEL;
}

async function melden(a: Anfrage, env: Env): Promise<void> {
  if (!env.MELDE_URL) return;
  const text = `Neue ${a.art === 'probierbox' ? 'Probierbox-Anfrage' : 'Tortenanfrage'} ${a.id} für ${a.termin.split('-').reverse().join('.')}`;
  const antwort = await fetch(env.MELDE_URL, { method: 'POST', body: text }).catch((e: Error) => e);
  if (antwort instanceof Error || !antwort.ok) console.error('Meldung fehlgeschlagen', antwort instanceof Error ? antwort.message : antwort.status);
}

async function statistik(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  if (!istAdmin(request, env)) return json({ fehler: 'Nicht berechtigt' }, 401, cors);
  const zaehler: Array<{ monat: string; art: string; id: string; anzahl: number }> = [];
  let cursor: string | undefined;
  do {
    const seite = await env.STATISTIK.list({ prefix: 'stat:', cursor });
    for (const k of seite.keys) {
      const [, monat, art, id] = k.name.split(':');
      zaehler.push({ monat, art, id, anzahl: Number((await env.STATISTIK.get(k.name)) ?? '0') });
    }
    cursor = seite.list_complete ? undefined : seite.cursor;
  } while (cursor);
  return json({ zaehler }, 200, cors);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const cors = corsKoepfe(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const pfad = new URL(request.url).pathname;
    if (request.method === 'POST' && pfad === '/wunsch') {
      // nur von der eigenen Website: jeder Aufruf kostet Geld
      if (!cors['access-control-allow-origin']) return json({ fehler: 'Nicht erlaubt' }, 403, cors);
      const antwort = wunsch(request, env, cors);
      ctx.waitUntil(antwort); // möglichst auch dann abrechnen, wenn der Kunde die Seite vorher schließt; sonst bleibt die Reservierung stehen
      return antwort;
    }
    if (request.method === 'POST' && pfad === '/ereignis') return ereignis(request, env, cors);
    if (request.method === 'GET' && pfad === '/statistik') return statistik(request, env, cors);
    if (request.method === 'GET' && pfad === '/belegung') return json(...(await belegung(env)), cors);
    if (request.method === 'POST' && pfad === '/anfrage') {
      if (!(await anfragenBegrenzen(request, env, 'anfrage:', 8))) return json({ fehler: 'Zu viele Anfragen – bitte in einer Stunde erneut versuchen.' }, 429, cors);
      const { antwort, neu } = await anfrageAnnehmen(await request.json().catch(() => null), env);
      if (neu) ctx.waitUntil(melden(neu, env));
      return json(...antwort, cors);
    }
    if (pfad.startsWith('/anfragen') || pfad === '/kalender') {
      if (!istAdmin(request, env)) return json({ fehler: 'Nicht berechtigt' }, 401, cors);
      const antwort = await verwaltung(request.method, pfad, () => request.json().catch(() => null), env);
      if (antwort) return json(...antwort, cors);
    }
    if (request.method === 'GET' && pfad === '/') return json({ dienst: 'Leckermailchen', ok: true }, 200, cors);
    return json({ fehler: 'Nicht gefunden' }, 404, cors);
  },
};

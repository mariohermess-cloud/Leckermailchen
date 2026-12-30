/**
 * Monatsbudget für die KI, gemeinsam für alle Besucher.
 *
 * Vor jedem KI-Aufruf werden die höchstmöglichen Kosten reserviert, danach die echten abgerechnet.
 * Das Reservieren ist eine einzige SQL-Anweisung: Auch viele gleichzeitige Wünsche kommen so nicht
 * über das Budget (der KV-Speicher könnte das nicht zusichern).
 *
 * Alle Beträge in Millionstel US-Dollar, denn Anthropic rechnet in Dollar ab.
 */

export const MODELL = 'claude-sonnet-5-6';
/** Preise von claude-sonnet-5-6 je Token (platform.claude.com/docs/en/about-claude/pricing, Stand 30.12.2026) – beim Modellwechsel anpassen */
const PREIS = { eingabe: 2, cacheSchreiben: 2.5, cacheLesen: 0.1, ausgabe: 10 };
/** 4,50 $ statt 5 €: Reserve für Wechselkurs und mögliche Mehrwertsteuer */
const BUDGET_USD = 4.5;
const WUENSCHE_PRO_TAG = 5;
/** Obergrenze für ein Bild (4.784) plus Rahmen, den die API selbst ergänzt */
const TOKEN_BILD = 4_800;
const TOKEN_RAHMEN = 2_000;

export interface Verbrauch {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

export const bytes = (text: string): number => new TextEncoder().encode(text).length;

/** Mehr kann ein Aufruf nicht kosten: Ein Token ist mindestens ein Byte lang. */
export function hoechstkosten(textBytes: number, mitBild: boolean, maxAusgabe: number): number {
  return Math.ceil((textBytes + TOKEN_RAHMEN + (mitBild ? TOKEN_BILD : 0)) * PREIS.cacheSchreiben + maxAusgabe * PREIS.ausgabe);
}

export function echteKosten(v: Verbrauch): number {
  return Math.ceil(
    v.input_tokens * PREIS.eingabe +
      (v.cache_creation_input_tokens ?? 0) * PREIS.cacheSchreiben +
      (v.cache_read_input_tokens ?? 0) * PREIS.cacheLesen +
      v.output_tokens * PREIS.ausgabe,
  );
}

/** Zahl aus einer Cloudflare-Variable (Text oder JSON); fehlt sie oder ist sie unbrauchbar, gilt der Standard. */
function einstellung(wert: unknown, standard: number): number {
  const text = String(wert ?? '').trim().replace(',', '.');
  const zahl = Number(text || standard);
  return Number.isFinite(zahl) && zahl >= 0 ? zahl : standard;
}

export interface Reservierung {
  /** Ersetzt die reservierten durch die echten Kosten. */
  abrechnen(kosten: number): Promise<void>;
  /** Der Aufruf kam nicht zustande: kostet nichts und zählt nicht als Wunsch. */
  zuruecknehmen(): Promise<void>;
}

/**
 * Reserviert den Betrag im laufenden Monat (UTC, wie das Limit bei Anthropic) und zählt den Wunsch des Besuchers für heute.
 * Beides geschieht in einer Transaktion. Sonst kommt zurück, was erschöpft ist: das Monatsbudget oder die Wünsche des Besuchers.
 */
export async function reservieren(
  db: D1Database,
  betrag: number,
  besucher: string,
  grenzen: { budgetUsd?: unknown; proTag?: unknown },
): Promise<Reservierung | 'budget' | 'besucher'> {
  const heute = new Date().toISOString().slice(0, 10);
  const monat = heute.slice(0, 7);
  const budget = Math.floor(einstellung(grenzen.budgetUsd, BUDGET_USD) * 1_000_000);
  const proTag = einstellung(grenzen.proTag, WUENSCHE_PRO_TAG);
  const [, , , reserviert, , stand] = await db.batch<{ mikrodollar: number }>([
    db.prepare('CREATE TABLE IF NOT EXISTS ki_budget (monat TEXT PRIMARY KEY, mikrodollar INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS ki_besucher (tag TEXT, besucher TEXT, anzahl INTEGER NOT NULL, PRIMARY KEY (tag, besucher))'),
    db.prepare('DELETE FROM ki_besucher WHERE tag < ?1').bind(heute),
    db
      .prepare(
        `INSERT INTO ki_budget (monat, mikrodollar)
         SELECT ?1, ?2 WHERE ?2 <= ?3 AND COALESCE((SELECT anzahl FROM ki_besucher WHERE tag = ?4 AND besucher = ?5), 0) < ?6
         ON CONFLICT (monat) DO UPDATE SET mikrodollar = mikrodollar + ?2 WHERE mikrodollar + ?2 <= ?3
         RETURNING mikrodollar`,
      )
      .bind(monat, betrag, budget, heute, besucher, proTag),
    // changes() = 1 nur, wenn gerade reserviert wurde: Ein abgelehnter Wunsch zählt nicht
    db
      .prepare('INSERT INTO ki_besucher (tag, besucher, anzahl) SELECT ?1, ?2, 1 WHERE changes() > 0 ON CONFLICT (tag, besucher) DO UPDATE SET anzahl = anzahl + 1')
      .bind(heute, besucher),
    db.prepare('SELECT mikrodollar FROM ki_budget WHERE monat = ?1').bind(monat),
  ]);
  if (!reserviert.results.length) return (stand.results[0]?.mikrodollar ?? 0) + betrag > budget ? 'budget' : 'besucher';
  const korrigieren = (differenz: number) => db.prepare('UPDATE ki_budget SET mikrodollar = mikrodollar + ?2 WHERE monat = ?1').bind(monat, differenz);
  return {
    async abrechnen(kosten) {
      await korrigieren(kosten - betrag).run();
    },
    async zuruecknehmen() {
      await db.batch([korrigieren(-betrag), db.prepare('UPDATE ki_besucher SET anzahl = anzahl - 1 WHERE tag = ?1 AND besucher = ?2').bind(heute, besucher)]);
    },
  };
}

/**
 * Prüft den gebündelten Server (dist/index.js) in Miniflare mit echter D1-Datenbank und echtem KV.
 * Nur Anthropic ist nachgestellt: Es entstehen keine KI-Kosten.  Aufruf: npm test
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare';

const MONAT = new Date().toISOString().slice(0, 7);
const VORSCHLAG = { vorlage: null, erklaerung: 'Bitte sehr' };
const VERBRAUCH = { input_tokens: 500, cache_creation_input_tokens: 10_000, cache_read_input_tokens: 0, output_tokens: 1_500 };
const ECHT = 500 * 2 + 10_000 * 2.5 + 1_500 * 10; // 41.000 Mikrodollar = 4,1 Cent
const OPTIONEN = { vorlagen: [{ id: 'dino', name: 'Dino', beschreibung: 'grün' }], formen: ['rund'], symbole: [{ id: 'stern', name: 'Stern' }] };

const ki = (mehr = {}) =>
  Response.json({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-6', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(VORSCHLAG) }], usage: VERBRAUCH, ...mehr });
const kiFehler = (status, message, type = 'invalid_request_error') => Response.json({ type: 'error', error: { type, message } }, { status });

let mf;
afterEach(() => mf?.dispose());

async function server({ antwort = () => ki(), bindings = {}, d1 = true } = {}) {
  const aufrufe = [];
  mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    scriptPath: 'dist/index.js',
    compatibilityDate: '2026-11-01',
    kvNamespaces: ['STATISTIK'],
    ...(d1 && { d1Databases: ['BUDGET'] }),
    bindings: { ANTHROPIC_API_KEY: 'test', ADMIN_SCHLUESSEL: 'geheim', ERLAUBTE_ORIGIN: 'https://example.org', ...bindings },
    outboundService: async (anfrage) => {
      assert.equal(new URL(anfrage.url).host, 'api.anthropic.com');
      aufrufe.push(await anfrage.json());
      return antwort(aufrufe.length);
    },
  }));
  const wunsch = async (besucher = 'a', koerper = { text: 'Dino-Torte', optionen: OPTIONEN }, origin = 'https://example.org') => {
    const r = await mf.dispatchFetch('http://server/wunsch', { method: 'POST', headers: { 'cf-connecting-ip': besucher, origin }, body: JSON.stringify(koerper) });
    return { status: r.status, ...(await r.json()) };
  };
  const db = d1 ? await mf.getD1Database('BUDGET') : null;
  const stand = async (monat = MONAT) => (await db.prepare('SELECT mikrodollar FROM ki_budget WHERE monat = ?').bind(monat).first('mikrodollar')) ?? 0;
  const setzen = async (monat, wert) => {
    await db.prepare('CREATE TABLE IF NOT EXISTS ki_budget (monat TEXT PRIMARY KEY, mikrodollar INTEGER NOT NULL)').run();
    await db.prepare('INSERT INTO ki_budget VALUES (?, ?)').bind(monat, wert).run();
  };
  const leeren = () => db.prepare('DELETE FROM ki_budget').run();
  return { wunsch, aufrufe, stand, setzen, leeren };
}

test('Wunsch mit Foto: Vorschlag kommt, echte Kosten werden gebucht', async () => {
  const s = await server();
  const r = await s.wunsch('a', { text: 'Dino', bild: 'data:image/jpeg;base64,AAAA', optionen: OPTIONEN });
  assert.equal(r.status, 200);
  assert.deepEqual(r.vorschlag, VORSCHLAG);
  assert.equal(await s.stand(), ECHT);
  assert.equal(s.aufrufe[0].model, 'claude-sonnet-5-6');
  assert.equal(s.aufrufe[0].messages[0].content[0].type, 'image');
});

test('300 gleichzeitige Wünsche: Budget hält, danach freundlicher Hinweis ohne KI-Aufruf', async () => {
  // teuerster Fall: Jeder Aufruf schöpft die Ausgabe voll aus
  const teuer = { ...VERBRAUCH, cache_creation_input_tokens: 1_000, output_tokens: 8_000 };
  const kosten = 1_000 + 2_500 + 80_000;
  const s = await server({ antwort: async () => (await new Promise((f) => setTimeout(f, 50)), ki({ usage: teuer })) });
  const alle = await Promise.all(Array.from({ length: 300 }, (_, i) => s.wunsch(`besucher-${i}`)));
  const ok = alle.filter((r) => r.status === 200).length;
  const pause = alle.filter((r) => r.status === 503);
  assert.equal(ok + pause.length, 300);
  assert.equal(s.aufrufe.length, ok);
  assert.ok(ok > 10 && pause.length > 0, `${ok} Vorschläge`);
  assert.ok(pause.every((r) => r.fehler === 'Unsere KI-Tortendesignerin macht bis zum Monatsende Pause.'));
  assert.equal(await s.stand(), ok * kosten);
  assert.ok(ok * kosten <= 4_500_000);
});

test('nacheinander bis zum Ende: Summe bleibt unter 4,50 $', async () => {
  const s = await server();
  await s.setzen(MONAT, 4_300_000);
  let r;
  let n = 0;
  do r = await s.wunsch(`b-${n++}`);
  while (r.status === 200);
  assert.equal(r.status, 503);
  assert.equal(s.aufrufe.length, n - 1);
  assert.ok(n > 1);
  assert.ok((await s.stand()) <= 4_500_000);
});

test('neuer Monat: voller Vormonat sperrt nicht', async () => {
  const s = await server();
  await s.setzen('2026-01', 4_500_000);
  assert.equal((await s.wunsch()).status, 200);
  assert.equal(await s.stand('2026-01'), 4_500_000);
});

test('5 Wünsche je Besucher und Tag, andere Besucher sind nicht betroffen', async () => {
  const s = await server();
  for (let i = 0; i < 5; i++) assert.equal((await s.wunsch('a')).status, 200);
  assert.equal((await s.wunsch('a')).status, 429);
  assert.equal((await s.wunsch('b')).status, 200);
  assert.equal(s.aufrufe.length, 6);
});

test('gleichzeitige Wünsche eines Besuchers: trotzdem nur 5', async () => {
  const s = await server();
  const alle = await Promise.all(Array.from({ length: 40 }, () => s.wunsch('a')));
  assert.equal(alle.filter((r) => r.status === 200).length, 5);
  assert.equal(alle.filter((r) => r.status === 429).length, 35);
  assert.equal(s.aufrufe.length, 5);
  assert.equal(await s.stand(), 5 * ECHT);
});

test('IPv6: ein Anschluss zählt als ein Besucher, ein anderer nicht', async () => {
  const s = await server();
  for (let i = 1; i <= 5; i++) assert.equal((await s.wunsch(`2001:db8:0:1::${i}`)).status, 200);
  assert.equal((await s.wunsch('2001:0db8:0:1:aaaa:bbbb:cccc:dddd')).status, 429);
  assert.equal((await s.wunsch('2001:db8:0:2::1')).status, 200);
});

test('leeres Budget zählt nicht als Wunsch des Besuchers', async () => {
  const s = await server();
  await s.setzen(MONAT, 4_500_000);
  for (let i = 0; i < 7; i++) assert.match((await s.wunsch('a')).fehler, /Monatsende/);
  await s.leeren();
  assert.equal((await s.wunsch('a')).status, 200);
});

test('fremde Website darf die KI nicht benutzen', async () => {
  const s = await server();
  assert.equal((await s.wunsch('a', undefined, 'https://fremd.example')).status, 403);
  assert.equal(s.aufrufe.length, 0);
});

test('aufgeblähter Wunsch wird vor der KI abgewiesen', async () => {
  const s = await server();
  const galerie = Array.from({ length: 300 }, (_, i) => ({ id: `m${i}`, name: 'x'.repeat(160), thema: 'y'.repeat(160) }));
  assert.equal((await s.wunsch('a', { text: 'x', optionen: { ...OPTIONEN, galerie } })).status, 413);
  assert.equal(s.aufrufe.length, 0);
});

test('ohne Datenbank bleibt die KI aus', async () => {
  const s = await server({ d1: false });
  assert.equal((await s.wunsch()).status, 503);
  assert.equal(s.aufrufe.length, 0);
});

test('KI_BUDGET_USD: 0 schaltet ab, Unsinn fällt auf 4,50 $ zurück', async () => {
  let s = await server({ bindings: { KI_BUDGET_USD: '0' } });
  assert.equal((await s.wunsch()).status, 503);
  assert.equal(s.aufrufe.length, 0);
  await mf.dispose();
  s = await server({ bindings: { KI_BUDGET_USD: 'viel', WUNSCH_PRO_TAG: 5 } });
  await s.setzen(MONAT, 4_499_000);
  assert.equal((await s.wunsch()).status, 503);
});

test('Fehler der KI: keine Wiederholung, nichts gebucht, zählt nicht als Wunsch', async () => {
  const s = await server({ antwort: (n) => (n <= 6 ? kiFehler(529, 'Overloaded', 'overloaded_error') : ki()) });
  for (let i = 1; i <= 6; i++) {
    assert.equal((await s.wunsch()).status, 502);
    assert.equal(s.aufrufe.length, i);
  }
  assert.equal(await s.stand(), 0);
  assert.equal((await s.wunsch()).status, 200);
});

test('unklarer Ausgang (504, Verbindungsabbruch): Reservierung bleibt stehen', async () => {
  const s = await server({
    antwort: (n) => {
      if (n === 1) return kiFehler(504, 'Timeout', 'timeout_error');
      throw new Error('Verbindung weg');
    },
  });
  assert.equal((await s.wunsch()).status, 502);
  const einmal = await s.stand();
  assert.ok(einmal > 80_000);
  assert.equal((await s.wunsch()).status, 502);
  assert.ok((await s.stand()) > einmal);
});

test('Ausgabenlimit bei Anthropic erreicht: gleicher freundlicher Hinweis', async () => {
  const s = await server({ antwort: () => kiFehler(400, 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.') });
  const r = await s.wunsch();
  assert.equal(r.status, 503);
  assert.match(r.fehler, /Pause/);
});

test('abgelehnte oder kaputte Antwort wird trotzdem gebucht', async () => {
  const s = await server({ antwort: (n) => (n === 1 ? ki({ stop_reason: 'refusal', content: [] }) : ki({ stop_reason: 'schema_enforcement_failed' })) });
  assert.equal((await s.wunsch()).status, 422);
  assert.equal((await s.wunsch()).status, 502);
  assert.equal(await s.stand(), 2 * ECHT);
});

test('Anfragen, Kalender und Statistik laufen weiter', async () => {
  await server();
  const hole = (pfad, init) => mf.dispatchFetch(`http://server${pfad}`, init);
  const admin = { headers: { authorization: 'Bearer geheim' } };
  assert.deepEqual(await (await hole('/belegung')).json(), { tage: {}, zu: [] });
  assert.equal((await hole('/ereignis', { method: 'POST', body: JSON.stringify({ art: 'vorlage', id: 'dino' }) })).status, 204);
  assert.deepEqual((await (await hole('/statistik', admin)).json()).zaehler, [{ monat: MONAT, art: 'vorlage', id: 'dino', anzahl: 1 }]);
  assert.equal((await hole('/anfragen')).status, 401);
  assert.equal((await hole('/anfragen', admin)).status, 200);
  assert.notEqual((await hole('/anfrage', { method: 'POST', body: '{}' })).status, 500);
});

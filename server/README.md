# Leckermailchen-Server (KI-Wunschtorte & Trend-Statistik)

Ein kleiner Cloudflare Worker, damit die Website drei Dinge kann, die ohne Server nicht gehen:

1. **KI-Wunschtorte**: Der Kunde beschreibt seine Torte in eigenen Worten, auf Wunsch mit Inspirationsfoto. Claude (Anthropic) schlägt eine passende Konfiguration vor.
   Der API-Schlüssel liegt nur auf dem Server, nie in der Website.
2. **Trend-Statistik**: Anonyme Zähler aller Besucher, z. B. welche Vorlagen, Motive und Deko gewählt und was angefragt wird. Die Verwaltung zeigt sie unter „Trend-Statistik“.
3. **Anfragen & freie Tage**: Kunden schicken ihre Torte direkt ab. Du beantwortest sie in der Verwaltung unter „Anfragen“, zugesagte Tage erscheinen im Kalender.

Datenschutz: Texte und Fotos für den Wunsch-Assistenten werden nur an Claude weitergegeben und nicht gespeichert.
Anfragen enthalten Kundendaten (Name, E-Mail, Telefon, Wünsche, eigenes Foto). Sie sind nur mit dem Admin-Schlüssel lesbar und löschen sich 180 Tage nach dem Eingang. Die Statistik besteht nur aus Zählern je Monat.
Für die Begrenzung wird ein gekürzter Hash der IP-Adresse gespeichert, bei Anfragen 2 Stunden lang, beim Wunsch-Assistenten bis zum ersten Wunsch an einem späteren Tag. Die IP-Adresse selbst wird nicht gespeichert.

## Was du brauchst

- ein kostenloses Konto bei [Cloudflare](https://dash.cloudflare.com/sign-up). Der Gratis-Tarif reicht: 100.000 Aufrufe pro Tag.
- einen API-Schlüssel von [Anthropic](https://console.anthropic.com/). Eine Wunschtorte kostet geschätzt 3–5 Cent. Lege als zweite Sicherung in der Anthropic-Konsole ein [monatliches Ausgabenlimit](https://platform.claude.com/spending/spend-limits) fest (siehe „KI-Budget“).
- Node.js auf deinem Computer

## Einrichten ganz im Browser (ohne Node.js)

1. Den Code bündeln (oder die fertige Datei verwenden): `npx wrangler deploy --dry-run --minify --outdir dist`. Das ergibt `dist/index.js`.
2. Bei Cloudflare den KV-Speicher `leckermailchen-statistik` anlegen.
3. Einen Worker „Hello World“ namens `leckermailchen` anlegen, mit **Edit code** den Inhalt von `dist/index.js` einfügen und auf **Deploy** klicken.
   Dazu die D1-Datenbank `leckermailchen-budget` anlegen. Ihre Tabellen legt der Server selbst an.
4. **Settings → Bindings**: Den KV-Speicher als `STATISTIK` und die D1-Datenbank als `BUDGET` verbinden.
5. **Settings → Variables and Secrets**:
   - Als Text: `ERLAUBTE_ORIGIN`, auf Wunsch `KI_BUDGET_USD` und `WUNSCH_PRO_TAG`
   - Als Secret: `ANTHROPIC_API_KEY` und `ADMIN_SCHLUESSEL`
6. Die Worker-Adresse aufrufen. Dort sollte `{"dienst":"Leckermailchen","ok":true}` stehen.

## Einrichten mit der Kommandozeile (einmalig, ca. 10 Minuten)

Im Ordner `server/`:

```bash
npm install
```

```bash
npx wrangler login
```

```bash
npx wrangler kv namespace create STATISTIK
```

Die ausgegebene `id` in `wrangler.toml` bei `HIER_KV_ID_EINTRAGEN` eintragen.

```bash
npx wrangler d1 create leckermailchen-budget
```

Die ausgegebene `database_id` in `wrangler.toml` bei `HIER_D1_ID_EINTRAGEN` eintragen.

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

```bash
npx wrangler secret put ADMIN_SCHLUESSEL
```

Für `ADMIN_SCHLUESSEL` ein langes, selbst ausgedachtes Passwort wählen. Es schützt die Statistik und die Kundenanfragen.

```bash
npx wrangler deploy
```

Am Ende zeigt Wrangler die Adresse des Servers an, z. B. `https://leckermailchen.<dein-name>.workers.dev`.

Danach in der Website unter `#admin` → **Kalkulation** → „Server-Adresse“ diese Adresse eintragen. Anschließend unter „Daten & Veröffentlichen“ die `kosten.json` herunterladen und in `public/` hochladen, damit alle Besucher den Server nutzen.
In der **Trend-Statistik** den Admin-Schlüssel eingeben und „Statistik laden“ klicken.

Läuft die Website unter einer anderen Adresse, diese in `wrangler.toml` bei `ERLAUBTE_ORIGIN` eintragen. Mehrere Adressen trennst du mit Komma.

## Neue Fassung einspielen

Kommandozeile: im Ordner `server/` erneut `npx wrangler deploy` ausführen. Browser: `dist/index.js` neu bündeln und bei Cloudflare mit **Edit code** ersetzen. Schlüssel und Speicher bleiben erhalten.
Ob es geklappt hat, zeigt `https://<adresse>/belegung`: Dort steht `{"tage":{},"zu":[]}`.

Benachrichtigung bei neuen Anfragen (freiwillig): `MELDE_URL` als Secret anlegen, zum Beispiel ein Home-Assistant-Webhook oder ein ntfy-Thema. Verschickt werden nur Nummer und Termin, keine Kundendaten.

## KI-Budget

Alle Besucher zusammen verursachen höchstens **4,50 $ KI-Kosten im Monat** (rund 4 €, die Reserve bis 5 € ist für Wechselkurs und mögliche Mehrwertsteuer). Gezählt wird ab dem Einspielen dieser Fassung. Ist das Budget aufgebraucht, sehen Besucher einen freundlichen Hinweis und den einfachen Vorschlag ohne KI. Am Monatsersten (UTC) geht es von selbst weiter.

- **Zweite Sicherung, unbedingt einrichten:** Trag in der Anthropic-Konsole unter [Spend limits](https://platform.claude.com/spending/spend-limits) dasselbe Monatslimit ein. Es greift auch, falls der Server falsch zählt.
- Ändern: `KI_BUDGET_USD` (Dollar je Monat) und `WUNSCH_PRO_TAG` (Wünsche je Besucher und Tag, Standard 5). Ohne diese Angaben gelten die Standardwerte. Das frühere `WUNSCH_LIMIT` wird nicht mehr benutzt.
- Stand ansehen: bei Cloudflare in der D1-Datenbank die Tabelle `ki_budget`. 1.000.000 entspricht 1 $. Bricht ein KI-Aufruf ab, bleibt vorsichtshalber der Höchstbetrag (rund 15 Cent) gebucht, der Stand kann also über den echten Kosten liegen.
- Ohne verbundene Datenbank `BUDGET` bleibt die KI aus, damit keine ungezählten Kosten entstehen.
- Beim Wechsel des KI-Modells die Preise in `src/budget.ts` anpassen.

Testen (ohne echte KI, ohne Kosten): im Ordner `server/` `npm test`.

## Schnittstellen

| Pfad | Zweck |
|---|---|
| `POST /wunsch` | `{ text, bild?, optionen }` → `{ vorschlag }`. Modell `claude-sonnet-5-6` mit festem JSON-Schema (structured outputs). Die erlaubten Werte schickt die Website aus ihrem Archiv mit. Höchstens `WUNSCH_PRO_TAG` Wünsche je Tag und Besucher, für alle zusammen begrenzt durch `KI_BUDGET_USD`. |
| `POST /ereignis` | `{ art, id }` zählt ein anonymes Ereignis. |
| `GET /belegung` | `{ tage, zu }`: Anzahl zugesagter Bestellungen je Tag und gesperrte Tage. |
| `POST /anfrage` | Kundenanfrage speichern → `{ nummer }`. Höchstens 8 je Stunde und Besucher. |
| `GET /anfragen`, `GET /anfragen/<id>/foto`, `POST /anfragen/<id>/status`, `POST /anfragen/<id>/loeschen`, `POST /kalender` | Verwaltung, nur mit `Authorization: Bearer <ADMIN_SCHLUESSEL>`. |
| `GET /statistik` | Zählerstände, nur mit `Authorization: Bearer <ADMIN_SCHLUESSEL>`. |

Ohne Server funktioniert die Website weiter. Der Wunsch-Assistent arbeitet dann als einfacher Stichwort-Assistent direkt im Browser. Die Statistik zählt nur die Bestellungen, die in der Verwaltung per Link geladen wurden.

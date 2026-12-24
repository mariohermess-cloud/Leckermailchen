# Leckermailchen-Server (KI-Wunschtorte & Trend-Statistik)

Ein kleiner Cloudflare Worker, damit die Website drei Dinge kann, die ohne Server nicht gehen:

1. **KI-Wunschtorte**: Der Kunde beschreibt seine Torte in eigenen Worten, auf Wunsch mit Inspirationsfoto. Claude (Anthropic) schlägt eine passende Konfiguration vor.
   Der API-Schlüssel liegt nur auf dem Server, nie in der Website.
2. **Trend-Statistik**: Anonyme Zähler aller Besucher, z. B. welche Vorlagen, Motive und Deko gewählt und was angefragt wird. Die Verwaltung zeigt sie unter „Trend-Statistik“.
3. **Anfragen & freie Tage**: Kunden schicken ihre Torte direkt ab. Du beantwortest sie in der Verwaltung unter „Anfragen“, zugesagte Tage erscheinen im Kalender.

Datenschutz: Texte und Fotos für den Wunsch-Assistenten werden nur an Claude weitergegeben und nicht gespeichert.
Anfragen enthalten Kundendaten (Name, E-Mail, Telefon, Wünsche, eigenes Foto). Sie sind nur mit dem Admin-Schlüssel lesbar und löschen sich 180 Tage nach dem Eingang. Die Statistik besteht nur aus Zählern je Monat.
Für die Begrenzung der Anfragen wird ein gekürzter Hash der IP-Adresse 2 Stunden lang gespeichert, die IP-Adresse selbst nicht.

## Was du brauchst

- ein kostenloses Konto bei [Cloudflare](https://dash.cloudflare.com/sign-up). Der Gratis-Tarif reicht: 100.000 Aufrufe pro Tag.
- einen API-Schlüssel von [Anthropic](https://console.anthropic.com/). Eine Wunschtorte kostet etwa 2–5 Cent. Lege in der Anthropic-Konsole am besten ein monatliches Ausgabenlimit fest.
- Node.js auf deinem Computer

## Einrichten ganz im Browser (ohne Node.js)

1. Den Code bündeln (oder die fertige Datei verwenden): `npx wrangler deploy --dry-run --minify --outdir dist`. Das ergibt `dist/index.js`.
2. Bei Cloudflare den KV-Speicher `leckermailchen-statistik` anlegen.
3. Einen Worker „Hello World“ namens `leckermailchen` anlegen, mit **Edit code** den Inhalt von `dist/index.js` einfügen und auf **Deploy** klicken.
4. **Settings → Bindings**: Den KV-Speicher als `STATISTIK` verbinden.
5. **Settings → Variables and Secrets**:
   - Als Text: `ERLAUBTE_ORIGIN` und `WUNSCH_LIMIT`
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

## Schnittstellen

| Pfad | Zweck |
|---|---|
| `POST /wunsch` | `{ text, bild?, optionen }` → `{ vorschlag }`. Modell `claude-opus-5-5` mit festem JSON-Schema (structured outputs). Die erlaubten Werte schickt die Website aus ihrem Archiv mit. Höchstens `WUNSCH_LIMIT` Anfragen je Stunde und Besucher. |
| `POST /ereignis` | `{ art, id }` zählt ein anonymes Ereignis. |
| `GET /belegung` | `{ tage, zu }`: Anzahl zugesagter Bestellungen je Tag und gesperrte Tage. |
| `POST /anfrage` | Kundenanfrage speichern → `{ nummer }`. Höchstens 8 je Stunde und Besucher. |
| `GET /anfragen`, `GET /anfragen/<id>/foto`, `POST /anfragen/<id>/status`, `POST /anfragen/<id>/loeschen`, `POST /kalender` | Verwaltung, nur mit `Authorization: Bearer <ADMIN_SCHLUESSEL>`. |
| `GET /statistik` | Zählerstände, nur mit `Authorization: Bearer <ADMIN_SCHLUESSEL>`. |

Ohne Server funktioniert die Website weiter. Der Wunsch-Assistent arbeitet dann als einfacher Stichwort-Assistent direkt im Browser. Die Statistik zählt nur die Bestellungen, die in der Verwaltung per Link geladen wurden.

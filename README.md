# Leckermailchen – Kuchen-Konfigurator

Web-App, mit der Kunden ihre Wunschtorte in einer 3D-Vorschau zusammenstellen:
Form, Etagen, Überzug, Farben, Bordüren, Drip, Schrift/Namensschilder/Zahlen, Fotoaufleger,
Motive, Deko und Streusel. Die Vorlagen und Bausteine sind aus den Referenzfotos abgeleitet.

## Starten

```bash
npm install
```

```bash
npm run dev
```

`npm run build` erzeugt die fertige Website in `dist/`. Bei jedem Push auf `main` veröffentlicht
`.github/workflows/website.yml` sie auf GitHub Pages
(einmalig: Settings → Pages → Source „GitHub Actions“).

## Ansichten

| Adresse | Inhalt |
| --- | --- |
| `…/` | **Startseite**: alle Vorlagen als 3D-Torte mit ruhigem Wechsel (10 s, anhaltbar), Gästeregler und Live-Preis, Animation vom Rühren bis zum Anschnitt, Übersicht aller Vorlagen, Preisbaukasten, Fragen |
| `…/#gestalten` | **Konfigurator** in sechs Schritten (Vorlage, Größe, Geschmack, Aussehen, Schrift, Anfrage) |
| `…/#torte=…` | geteilte Torte im Konfigurator |
| `…/#admin` | Verwaltung |

Alle Preise auf der Startseite rechnet derselbe Rechner wie im Konfigurator (`src/kosten/rechner.ts`). Wer in der Verwaltung Preise ändert und die `kosten.json` veröffentlicht, ändert damit auch die Startseite.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/archiv/` | **Das Archiv**: Farben, Formen, Überzüge, Bordüren, Schilder, Motive, Schriften, Deko, Vorlagen. Reine Datenpflege – neue Einträge erscheinen automatisch im Konfigurator. |
| `src/modell/` | Datenmodell einer Torten-Konfiguration und ihre Grenzen |
| `src/start/` | Startseite: `start.ts` (Bedienung, Preise, Scrollen), `backstube.ts` und `teig.ts` (3D-Animation) |
| `src/render/` | 3D-Darstellung (Three.js), komplett prozedural, ohne Bilddateien |
| `src/ui/` | Bedienfeld |
| `analyse/kuchen.json` | Detailanalyse aller 497 Motive aus den Referenzfotos (ID, Bilddatei, Form, Überzug, Farben, Bordüren, Schilder, Zahlen, Themen …) |

Vorlagen in `src/archiv/themen.ts` und `src/archiv/themenNachFotos.ts` verweisen über `quelle` auf die Motiv-IDs der Analyse.

## Kosten & Preise (Admin)

Unter `…/#admin` (z. B. `https://mariohermess-cloud.github.io/Leckermailchen/#admin`) pflegt die Backstube:

- **Zutaten** mit Packungsgröße und Einkaufspreis (Grundpreis € / kg, l oder Stück wird berechnet)
- **Rezepte** aus diesen Zutaten, bezogen auf eine runde Referenztorte (Standard Ø 26 × 8 cm). Der Rechner skaliert nach Volumen (Teig, Füllung), Oberfläche (Überzug, Streusel), Umfang (Bordüre, Drip) oder je Stück (Topper, Motive, Zubehör)
- **Zuordnung**: welches Rezept für welchen Überzug, welche Bordüre, welchen Topper … verwendet wird
- **Kalkulation**: Stundensatz, Arbeitszeit je Element, Aufschlag, MwSt., Rundung, Mindestpreis
- **Testrechnung** der gerade konfigurierten Torte inkl. Einkaufsliste

Teig und Füllung wählt der Kunde je Etage im Konfigurator; unten im Bedienfeld steht der Richtpreis.

Änderungen werden im Browser gespeichert. Für alle Besucher gelten sie,
sobald die exportierte `kosten.json` nach `public/kosten.json` ins Repository gelegt wird.
Code: `src/kosten/` (Modell, Beispieldaten, Rechner, Speicher), `src/ui/admin.ts`.

## Termine, Anfragen und Angebot

- **Kalender**: Kunden wählen nur freie Tage. Vorlauf, geschlossene Wochentage, gesperrte Tage und die Obergrenze je Tag stehen in der Verwaltung unter „Termine & Angebot“ (`src/modell/kalender.ts`).
- **Direkt anfragen**: Mit aktuellem Server (`server/`) schicken Kunden ihre Torte ohne E-Mail-Programm ab. Voraussetzung ist eine fertige Datenschutzerklärung in der Verwaltung, denn dabei werden Kundendaten gespeichert. Ohne Server oder Text bleibt es bei E-Mail oder Kopieren.
- **Anfragen beantworten**: Tab „Anfragen“ in der Verwaltung. Zusagen und Absagen öffnen eine fertige E-Mail, die Zusage nennt Preis, Anzahlung und Zahlungslink (`src/ui/antwort.ts`).
- **Probierbox**: erscheint auf der Startseite, sobald Kunden direkt anfragen können oder eine Anfrage-E-Mail eingetragen ist.
- **Schneideplan** je Torte mit gleich großen Stücken, auch als PDF (`src/modell/schneideplan.ts`).
- **Kinderzeichnung**: Malvorlage als PDF, Foto zuschneiden, Papier wird weiß (`src/ui/zuschneiden.ts`).
- **Echte Fotos** passender Torten im Schritt „Vorlage“. Regeln und Ablage: `src/archiv/echteFotos.ts`.

## Motivkatalog & Trends

- In der Verwaltung (`#admin`) gibt es den Tab **Motivkatalog**. Dort ladet ihr eigene Druckmotive hoch, mit Thema, Druckkosten und den Schaltern **Trend** und **Sichtbar**.
  Kunden wählen sie im Konfigurator beim Fotoaufleger aus. Trend-Motive stehen ganz vorn, die Druckkosten fließen in den Preis ein.
- Selbst gezeichnete Beispielmotive ohne Lizenzfiguren: Comic „POW!“, Superheld-Wappen, Pixel-Spiel, Weltraum.
  Dazu die Vorlagen **Superheld**, **Comic-Party**, **Gaming** und **Weltraum**.
- Bevor ein Kunde ein eigenes Foto hochladen kann, muss er bestätigen, dass er die Rechte am Bild hat.
- **Wunschanfrage**: Ist unter Kalkulation eine E-Mail-Adresse eingetragen, erscheint im Konfigurator der Abschnitt „Anfrage senden“.
  Er öffnet das E-Mail-Programm mit der fertigen Tortenbeschreibung, dem Wunschtext und dem Termin.
- KI-Prompts für eigene Figuren und Themenbilder: [`docs/ki-prompts.md`](docs/ki-prompts.md).

## Motivgalerie & Seitenband

- 87 fertige Druckmotive aus dem Ordner `Motive/`, mit Themenfilter im Abschnitt „Motive & Fotodruck“.
  Die Bilder liegen verkleinert in `public/motive/` (1024 px) und als Vorschau in `src/assets/motive-klein/`, die Liste in `src/archiv/motivgalerie.ts`.
  Drei Bilder mit erkennbaren geschützten Figuren wurden nicht übernommen.
- Das Motiv lässt sich oben platzieren (rund, rechteckig, ganze Oberseite oder oben frei) und zusätzlich als **Seitenband** rund um alle Etagen (Höhe einstellbar).
  Die Kosten des Seitenbands rechnet die App nach der Anzahl der Esspapier-Bögen.

## Klick auf die Torte

Ein Klick auf einen Teil der 3D-Vorschau öffnet die passende Einstellung im Bedienfeld und hebt sie kurz hervor.
Das gilt für Etage, Bordüre, Drip, Schrift, Motiv, Deko, Streusel, Druck, Seitenband und Platte. Bei mehreren Etagen wird die richtige Etage gewählt.
Mit der Maus zeigt ein Hinweis beim Darüberfahren, was sich dort einstellen lässt.

## Termin, Lieferung & Eilzuschlag

Der Kunde wählt im Abschnitt „Termin & Lieferung“ den Wunschtermin, Abholung oder Lieferung und auf Wunsch Aufbau vor Ort.
Die Preise dafür stellst du in der Verwaltung unter „Kalkulation“ ein: Lieferpauschale, km-Preis, maximale Entfernung, Minuten für den Aufbau, Eilzuschlag-Stufen und Mindestvorlauf.
Bei Lieferung sucht der Kunde seinen Ort, die Fahrstrecke ab Berdorf ist für alle Orte in Luxemburg und die Orte im nahen Ausland hinterlegt (`src/archiv/entfernungen.ts`). Es wird nichts an einen Kartendienst geschickt. Fehlt ein Ort, stellt er die km von Hand ein.
Die Liste erzeugt `scripts/entfernungen.py` aus Overture Maps / OpenStreetMap. Dort steht auch der Startpunkt, falls die Backstube umzieht.
Der Eilzuschlag ist ein Prozentsatz auf den Tortenpreis, Lieferung und Aufbau kommen danach dazu. Der Mindestpreis gilt nur für die Torte.

## Allergien & Ernährung

Im Abschnitt „Allergien & Ernährung“ wählt der Kunde Sonderwünsche: glutenfrei, laktosefrei, vegan, ohne Ei oder ohne Nüsse.
Jede Option verteuert die Lebensmittelkosten um einen Prozentsatz (Ersatzzutaten) und bringt zusätzliche Minuten für getrennte Zubereitung und Reinigung.
Optionen, Prozente und Minuten pflegst du in der Verwaltung unter „Kalkulation“. Dort kannst du Optionen auch anlegen, ausblenden oder löschen.
Der Konfigurator zeigt einen Hinweis zu Spuren von Allergenen.

## Teilen-Link, Druckdatei, Backzettel & AR

- **Teilen-Link** (`#torte=…`): Die Konfiguration steckt komprimiert in der Adresse. Er steht automatisch in jeder Anfrage-E-Mail und lässt sich im Konfigurator mit „Link teilen“ erzeugen.
  Eigene Kundenfotos passen nicht in den Link. Galerie- und Katalogmotive werden über ihre id wiederhergestellt.
- **Verwaltung → Testrechnung → „Bestellung bearbeiten“**: Link einfügen, Torte laden, dann:
  - **Druckdatei (PDF)**: Aufleger und Seitenband in Originalgröße auf A4 quer, mit grauer Schnittlinie und Beschriftung. Lange Bänder werden in Teile mit 5 mm Überlappung zerlegt, Übergrößen bekommen eine A3- bzw. Sonderseite.
    Immer in Originalgröße (100 %) drucken. Code: `src/druck/druckdatei.ts`.
  - **Backzettel (PDF)**: Termin, Übergabe, Allergien (rot), Ansicht der Torte, Beschreibung, Rezepte mit hochgerechneten Mengen, Einkaufsliste, Arbeitsschritte mit Minuten und Kalkulation. Code: `src/druck/backzettel.ts`.
- **AR „In meinem Raum ansehen“**: zeigt die Torte in Originalgröße durch die Handykamera.
  - iPhone/iPad: AR Quick Look, die USDZ-Datei wird im Browser erzeugt.
  - Android: WebXR mit Bodenerkennung in Chrome mit ARCore.
  - Am Computer erscheint ein Dialog mit dem Link zum Öffnen auf dem Handy.

  Code: `src/render/ar.ts`. Für die AR-Ansicht werden die Materialien vereinfacht: Farbe, Glanz und Bildtexturen bleiben, Relief-Texturen entfallen.

## Gästerechner, QR-Code & Kamera-Ansicht

- **Gästerechner** (oben in „Form & Größe“): Der Kunde gibt die Zahl der Gäste ein und wählt normale oder kleine Stücke (Buffet, 30 % kleiner). „Größe vorschlagen“ setzt dann Etagenzahl und Durchmesser.
  Ein Hinweis zeigt immer, für wie viele Stücke die aktuelle Torte reicht. Code: `src/modell/gaeste.ts`.
- **QR-Code** im Teilen- und AR-Dialog (Bibliothek `qrcode-generator`): Torte am Computer gestalten, Code mit dem Handy scannen.
- **Kamera-Ansicht** als Ersatz, wenn das Handy keine echte AR kann, z. B. Chrome auf dem iPhone, App-Browser oder Android ohne ARCore:
  - Kamerabild mit der Torte darüber, ohne Raumerkennung.
  - 1 Finger verschiebt, 2 Finger vergrößern und drehen.
  - „Foto speichern“ sichert ein Bild.
  - Die App erklärt, warum die echte AR fehlt und wie man sie bekommt. Code: `src/render/kameraAnsicht.ts`.

## Wunsch-Assistent (KI) & Trend-Statistik

- **Wunsch-Assistent** (oben in „Vorlagen“): Der Kunde beschreibt seine Torte in eigenen Worten.
  - **Mit Server** schlägt Claude die komplette Torte vor, auch anhand eines Inspirationsfotos. Code: `server/`, `src/ki/wunsch.ts`.
  - **Ohne Server** erkennt ein Stichwort-Assistent Thema, Farbe, Alter, Name, Gästezahl, Motive und Allergien.
  - Fragt ein Kunde nach geschützten Figuren, weist der Assistent darauf hin und schlägt ein eigenes Design vor.
- **Trend-Statistik** (Verwaltung → „Trend-Statistik“): anonyme Zähler aller Besucher über den Server, z. B. Vorlagen, Motive, Deko, Formen, Anfragen, Teilen und AR. Dazu eine Statistik der Bestellungen, die in der Verwaltung per Link geladen wurden. Code: `src/ki/statistik.ts`.
- **Server einrichten**: siehe [`server/README.md`](server/README.md). Nötig sind ein kostenloses Cloudflare-Konto und ein Anthropic-API-Schlüssel.

## Preisprüfung

Die Verwaltung hat den Tab **Preisprüfung**. Dort wird jede Einstellung des Konfigurators einzeln an einer Grundtorte ausprobiert, insgesamt über 90 Fälle.
Zu jedem Fall siehst du, wie viel Material und Arbeitszeit er kostet und wie sich der Preis ändert.
Eine Warnung erscheint, sobald eine Option nichts kostet und damit verschenkt würde.
Der Bereich „Kleine Schritte“ prüft, dass Mengen und Zeiten proportional mitwachsen, zum Beispiel bei 9 statt 8 Erdbeeren oder einem Motiv mit 6 statt 5 cm. Code: `src/kosten/pruefung.ts`.

## Startseite pflegen

- **Alle Torten:** Die Übersicht zeigt jede Vorlage aus `src/archiv/themen.ts` und `src/archiv/themenNachFotos.ts`. Regel: Auf der Startseite steht nur, was sich im Konfigurator genau so öffnen lässt. Auch die Torte der Animation ist die Vorlage `schoko-beeren`.
- **Licht:** `src/render/belichtung.ts` sammelt im Stillstand viele Aufnahmen mit leicht versetztem Fensterlicht. So entstehen weiche Schatten und dunkle Fugen. Beim Drehen gilt das schnelle Bild.
- **Deko in 3D:** Rund 95 Stücke in `src/render/deko/` (Blumen, Obst, Süßes, Schmuck, Figuren). Eintrag mit Gruppe, Startmenge und Arbeitszeit in `src/archiv/dekor.ts`, Rezept in `src/kosten/standard.ts`, Vorschaubild 160 × 160 in `src/assets/deko/<id>.webp`. Die Preise der neuen Deko sind Beispielwerte. Marken und Lizenzfiguren von den Fotos werden nicht nachgebaut.
- **Deko platzieren:** Kranz, Halbmond, Mitte, Haufen, Fläche, verstreut, Kaskade, Rand, Seite, rundherum, am Fuß und frei. Dazu Größe, Drehung und Lage. Code: `src/render/toppers.ts`.
- **Vorlagenbilder:** `src/assets/vorlagen/<id>.webp` (420 × 420, durchsichtiger Hintergrund). Eine neue Vorlage ohne Bild erscheint nur mit Namen und Preis.
- **Animation:** Zeitachse in `src/start/backstube.ts`, je Schritt eine Einheit (0 Rühren … 6 Anschneiden). Geräte ohne WebGL zeigen die Standbilder aus `src/assets/schritte/`.
- **Preisaufteilung für Kunden:** `src/kosten/aufteilung.ts`. Sie zeigt nur Anteile am Endpreis, keine Einkaufspreise oder Aufschläge.
- **Tests:** `npm test` prüft, dass die Aufteilung genau den Endpreis ergibt und die Größe für die Gästezahl reicht.

## Noch offen

- Modellierte 3D-Figuren (Traktor, Dinos, Einhorn …) gibt es bisher nur als flache Motive.
- Lizenzfiguren werden nicht nachgebaut; dafür dient der Fotoaufleger mit eigenem Bild.
- Impressum und Datenschutzerklärung fehlen auf der Startseite.

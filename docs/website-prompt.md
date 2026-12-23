# Prompt: Leckermailchen-Website weiter verbessern

Zum Einfügen in Claude Code, im Repo `mariohermess-cloud/Leckermailchen`.

---

Du verbesserst die Website der Konditorei Leckermailchen (Luxemburg). Kunden sollen ihre Wunschtorte gestalten, den Preis sofort verstehen und gerne anfragen.

**Zuerst prüfen**
Öffne die Seite online auf Handy und Computer, lies `README.md` und nenne mir die fünf größten Schwächen für Kunden. Vergleiche mit den besten Konditorei-Seiten und Tortenkonfiguratoren weltweit und sag, was wir davon übernehmen und was wir besser machen. Zeig mir den Plan und warte auf mein OK.

**Wirkung**
Hochwertig, ruhig und appetitlich, nicht verspielt. Farben kommen aus unseren Tortenfotos: Flieder, Puder, Petrol, dunkles Beere. Echte Fotos unserer Torten zeigen das Ergebnis, 3D zeigt die Machart und die Wunschtorte.

**Animationen**
Alles aus Code (Three.js), realistisch und erklärend: Rühren, Einfüllen, Backen, Füllen, Einstreichen, Verzieren, Anschneiden. Bewegung folgt dem Scrollen oder einer Handlung des Kunden. Auf dem Handy flüssig, bei „Bewegung reduzieren“ ruhig, ohne WebGL mit Standbildern.

**Preis**
- Preis nach Gästezahl steht schon auf dem ersten Bildschirm.
- Jede Auswahl zeigt sofort, was sie mehr oder weniger kostet.
- Die Aufteilung ergibt genau den Endpreis. Einkaufspreise, Stundensatz und Aufschlag bleiben unsichtbar.
- Alle Zahlen kommen aus `src/kosten/rechner.ts` und `public/kosten.json`, nie fest eingetippt.

**Bedienung**
Wenige klare Schritte, große Schaltflächen (mindestens 44 px), immer sichtbar, was als Nächstes kommt. Rückgängig geht jederzeit, angefangene Torten bleiben gespeichert. Die Anfrage klappt in höchstens zwei Klicks.

**Regeln**
- Nichts erfinden: keine Bewertungen, Öffnungszeiten, Auszeichnungen oder Adressen, die ich nicht genannt habe.
- Keine geschützten Figuren oder Logos, keine vollen Namen von Kunden.
- Deutsch, per Du, kurze Sätze.
- Vor dem Abgeben: `npm test`, `npm run build`, Handy (390 px) und Computer im Browser ansehen, Startseite, Konfigurator, Teilen-Link, Verwaltung und PDFs durchspielen.
- Änderungen als Pull Request, veröffentlicht wird erst nach meinem „merge“.

import { flaecheJePortion, formFlaeche } from '../kosten/rechner';
import type { KostenDaten } from '../kosten/typen';
import { groesseFuerGaeste } from './gaeste';
import { bereinige, GRENZEN, kopie } from './konfig';
import type { KuchenKonfig } from './typen';

/** Kopie der Konfiguration in passender Größe für die Gästezahl. */
export function fuerGaeste(vorlage: KuchenKonfig, gaeste: number, daten: KostenDaten): KuchenKonfig {
  const k = kopie(vorlage);
  const flaeche = flaecheJePortion(daten.einstellungen.portionFlaeche, k.bestellung.portion);
  const einheit = formFlaeche(k.form);
  k.bestellung.gaeste = gaeste;
  const muster = k.etagen;
  // Etagentorten behalten ihre Etagenzahl, solange die Größe reicht
  let durchmesser = groesseFuerGaeste(gaeste, flaeche, einheit);
  if (muster.length > durchmesser.length) {
    const n = muster.length;
    const stufen = muster.map((e) => muster[0].durchmesser - e.durchmesser);
    for (let d = 10 + stufen[n - 1]; d <= GRENZEN.durchmesser.max; d++) {
      const reihe = stufen.map((s) => d - s);
      if (reihe.reduce((s, x) => s + einheit * (x / 2) ** 2, 0) / flaeche >= gaeste) {
        durchmesser = reihe;
        break;
      }
    }
  }
  k.etagen = durchmesser.map((d, i) => ({ ...kopie(muster[Math.min(i, muster.length - 1)]), durchmesser: d }));
  return bereinige(k);
}

/** So viele Gäste schafft die größte mögliche Etagentorte in dieser Form. */
export function hoechstGaeste(k: KuchenKonfig, daten: KostenDaten): number {
  const flaeche = flaecheJePortion(daten.einstellungen.portionFlaeche, k.bestellung.portion);
  const einheit = formFlaeche(k.form);
  return Math.floor(groesseFuerGaeste(10_000, flaeche, einheit).reduce((s, d) => s + einheit * (d / 2) ** 2, 0) / flaeche);
}

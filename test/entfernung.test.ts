import { describe, expect, it } from 'vitest';
import { themen } from '../src/archiv/themen';
import { berechne } from '../src/kosten/rechner';
import { standardDaten } from '../src/kosten/standard';
import { lieferText, orte, sucheOrte } from '../src/modell/entfernung';
import { bereinige, kopie } from '../src/modell/konfig';

describe('Entfernung ab Berdorf', () => {
  it.each([
    ['Echternach', 'Echternach', 5, 8],
    ['iechternach', 'Echternach', 5, 8],
    ['Luxemburg', 'Luxembourg', 30, 38],
    ['ettelbrueck', 'Ettelbruck', 26, 32],
    ['Esch-sur-Alz', 'Esch-sur-Alzette', 48, 60],
    ['Trier', 'Trier (Deutschland)', 27, 36],
    ['Berdorf', 'Berdorf', 1, 1],
  ])('%s findet %s', (eingabe, soll, von, bis) => {
    const [o] = sucheOrte(eingabe);
    expect(o.anzeige).toBe(soll);
    expect(o.km).toBeGreaterThanOrEqual(von);
    expect(o.km).toBeLessThanOrEqual(bis);
  });
  it('unbekannte und zu kurze Eingaben finden nichts', () => {
    expect(sucheOrte('Xyzstadt')).toEqual([]);
    expect(sucheOrte('e')).toEqual([]);
    expect(sucheOrte(' - ')).toEqual([]);
  });
  it('jede Anzeige ist eindeutig und jede Strecke sinnvoll', () => {
    const alle = orte();
    expect(new Set(alle.map((o) => o.anzeige)).size).toBe(alle.length);
    expect(alle.every((o) => Number.isInteger(o.km) && o.km >= 1 && o.km <= 200)).toBe(true);
  });
  it('die Strecke geht in den Lieferpreis ein, alte Torten ohne Ort bleiben gültig', () => {
    const daten = standardDaten();
    const k = kopie(themen[0].konfig);
    const [o] = sucheOrte('Echternach');
    Object.assign(k.bestellung, { lieferung: true, ort: o.anzeige, km: o.km });
    const e = daten.einstellungen;
    expect(berechne(k, daten).lieferung).toBeCloseTo(e.lieferGrund + e.lieferProKm * o.km);
    expect(lieferText(k.bestellung)).toBe(`Lieferung nach Echternach, ca. ${o.km} km ab Berdorf`);
    delete (k.bestellung as Partial<typeof k.bestellung>).ort;
    expect(bereinige(k).bestellung.ort).toBe('');
    expect(lieferText(k.bestellung)).toBe(`Lieferung, ca. ${o.km} km ab Berdorf`);
  });
});

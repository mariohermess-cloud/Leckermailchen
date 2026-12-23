import { describe, expect, it } from 'vitest';
import { themen } from '../src/archiv/themen';
import { preisAufteilung } from '../src/kosten/aufteilung';
import { berechne } from '../src/kosten/rechner';
import { standardDaten } from '../src/kosten/standard';
import { fuerGaeste, hoechstGaeste } from '../src/modell/groesse';
import { kopie } from '../src/modell/konfig';

const daten = standardDaten();

describe('Preis', () => {
  it.each(themen.map((t) => [t.id, t.konfig] as const))('Aufteilung von %s ergibt genau den Endpreis', (_id, k) => {
    const voll = kopie(k);
    voll.allergien = ['glutenfrei'];
    Object.assign(voll.bestellung, { lieferung: true, km: 20, termin: '2026-05-03' });
    for (const x of [k, voll]) {
      const kalk = berechne(x, daten, new Date(2026, 4, 1));
      const teile = preisAufteilung(kalk, daten);
      expect(teile.reduce((s, t) => s + t.betrag, 0)).toBeCloseTo(kalk.preis, 6);
      expect(teile.every((t) => t.betrag > 0)).toBe(true);
      expect(teile[0].id).toBe('grund');
    }
  });

  it.each(themen.map((t) => [t.id, t.konfig] as const))('%s reicht für die gewählte Gästezahl', (_id, k) => {
    for (const g of [6, 12, 20, 35, 60, hoechstGaeste(k, daten)]) {
      const groesse = fuerGaeste(k, g, daten);
      expect(berechne(groesse, daten).portionen, `${g} Gäste`).toBeGreaterThanOrEqual(Math.min(g, hoechstGaeste(k, daten)));
      expect(groesse.etagen.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('mehr Gäste machen dieselbe Torte nie billiger', () => {
    for (const t of themen) {
      let vorher = 0;
      for (let g = 6; g <= hoechstGaeste(t.konfig, daten); g++) {
        const p = berechne(fuerGaeste(t.konfig, g, daten), daten).preis;
        expect(p, `${t.id} bei ${g}`).toBeGreaterThanOrEqual(vorher - 0.001);
        vorher = p;
      }
    }
  });
});

import { describe, expect, it } from 'vitest';
import { schichtBei, schichtHoehen } from '../src/render/anschnitt';

describe('Anschnitt: angetippte Schicht', () => {
  it.each([[8, 3], [10, 3], [13, 4]])('%d cm hoch mit %d Böden: Boden führt zum Teig, Creme zur Füllung', (hoehe, boeden) => {
    const { deckel, boden, creme } = schichtHoehen(hoehe, true, boeden);
    expect(deckel + boeden * boden + (boeden - 1) * creme).toBeCloseTo(hoehe, 6);
    for (let i = 0; i < boeden; i++) expect(schichtBei(deckel + i * (boden + creme) + boden / 2, hoehe, true, boeden)).toBe('teig');
    for (let i = 1; i < boeden; i++) expect(schichtBei(deckel + i * boden + (i - 1) * creme + creme / 2, hoehe, true, boeden)).toBe('fuellung');
  });

  it('ohne Füllung gibt es nur Teig', () => {
    for (let t = 0; t <= 9; t += 0.25) expect(schichtBei(t, 9, false, 3)).toBe('teig');
  });
});

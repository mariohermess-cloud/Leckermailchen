import { GRENZEN } from './konfig';

/**
 * Gästerechner: schlägt Etagenzahl und Durchmesser vor, sodass die Oberseiten aller Etagen
 * zusammen für die gewünschte Zahl an Portionen reichen.
 *
 * @param gaeste            gewünschte Portionen
 * @param flaecheJePortion  cm² Oberseite je Portion
 * @param einheitFlaeche    Fläche der Form bei „Radius“ 1 (rund: π)
 * @returns Durchmesser von unten nach oben (cm)
 */
export function groesseFuerGaeste(gaeste: number, flaecheJePortion: number, einheitFlaeche: number): number[] {
  const bedarf = Math.max(1, gaeste) * flaecheJePortion;
  const flaeche = (d: number) => einheitFlaeche * (d / 2) ** 2;
  const { min, max } = GRENZEN.durchmesser;
  // bis 34 cm eine Etage, darüber Etagentorte mit jeweils 7 cm schmaleren Etagen
  const stufe = 7;
  for (let etagen = 1; etagen <= GRENZEN.etagenMax; etagen++) {
    const grenze = etagen === 1 ? 34 : max;
    for (let d = min + (etagen - 1) * stufe; d <= grenze; d++) {
      const durchmesser = Array.from({ length: etagen }, (_, i) => d - i * stufe);
      if (durchmesser.reduce((s, x) => s + flaeche(x), 0) >= bedarf) return durchmesser;
    }
  }
  // mehr geht nicht: größte Etagentorte
  return Array.from({ length: GRENZEN.etagenMax }, (_, i) => max - i * stufe);
}

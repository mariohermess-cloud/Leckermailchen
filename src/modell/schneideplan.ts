import { archiv, finde } from '../archiv';
import { flaecheJePortion } from '../kosten/rechner';
import type { KuchenKonfig } from './typen';

/**
 * Schneideplan: teilt die Oberseite jeder Etage in gleich große Stücke.
 * Runde Torten bekommen Ringe (große) oder Tortenstücke (kleine), alle anderen Formen
 * Streifen, die quer geteilt werden. Maße in cm, Mitte der Etage = Nullpunkt, +y zeigt nach vorn.
 */

type Punkt = [number, number];

export interface EtagenPlan {
  /** 1 = unterste Etage */
  etage: number;
  durchmesser: number;
  stuecke: number;
  umriss: Punkt[];
  /** Schnitte als Linien von Punkt zu Punkt */
  linien: Array<[Punkt, Punkt]>;
  /** Kreisschnitte (Radius) */
  kreise: number[];
  anleitung: string;
}

/** Verteilt `summe` ganzzahlig nach Gewicht (größte Reste zuerst), jeder bekommt mindestens 1. */
export function verteile(summe: number, gewichte: number[]): number[] {
  const gesamt = gewichte.reduce((a, b) => a + b, 0);
  const genau = gewichte.map((g) => (g / gesamt) * summe);
  const n = genau.map((x) => Math.max(1, Math.floor(x)));
  let rest = summe - n.reduce((a, b) => a + b, 0);
  // Mindeststück je Etage hat zu viel verteilt: bei der größten wieder abziehen
  while (rest < 0 && Math.max(...n) > 1) {
    n[n.indexOf(Math.max(...n))]--;
    rest++;
  }
  const folge = genau.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (let i = 0; rest > 0; i = (i + 1) % folge.length, rest--) n[folge[i][1]]++;
  return n;
}

const strahlen = (n: number, innen: number, aussen: number): Array<[Punkt, Punkt]> =>
  n < 2
    ? []
    : Array.from({ length: n }, (_, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        return [[Math.cos(a) * innen, Math.sin(a) * innen], [Math.cos(a) * aussen, Math.sin(a) * aussen]] as [Punkt, Punkt];
      });

function rund(r: number, n: number): Pick<EtagenPlan, 'linien' | 'kreise' | 'anleitung'> {
  if (n <= 12) return { linien: strahlen(n, 0, r), kreise: [], anleitung: n === 1 ? 'Diese Etage ist ein einziges Stück.' : `Wie gewohnt in ${n} gleiche Tortenstücke schneiden.` };
  // Ringe von rund 5 cm Breite; der Radius ergibt sich so, dass jedes Stück gleich viel Fläche hat
  const ringe = Math.max(2, Math.round(r / 5.5));
  const grenzen = Array.from({ length: ringe }, (_, i) => Math.round(n * ((i + 1) / ringe) ** 2));
  const kreise = grenzen.slice(0, -1).map((k) => r * Math.sqrt(k / n));
  const jeRing = grenzen.map((k, i) => k - (i ? grenzen[i - 1] : 0));
  const linien = jeRing.flatMap((k, i) => strahlen(k, i ? kreise[i - 1] : 0, i < kreise.length ? kreise[i] : r));
  const cm = (w: number) => w.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  const vonAussen = jeRing.map((k, i) => ({ k, innen: i ? kreise[i - 1] : 0 })).reverse();
  const saetze = vonAussen.map((x, i) => (x.innen > 0 ? `${i ? 'Dann den nächsten' : 'Einen'} Kreis mit ${cm(x.innen * 2)} cm Durchmesser schneiden und den Ring in ${x.k} Stücke teilen.` : `Die Mitte in ${x.k} ${x.k === 1 ? 'Stück' : 'Stücke'} schneiden.`));
  return { linien, kreise, anleitung: saetze.join(' ') };
}

/** Schnittpunkte des Umrisses mit einer waagerechten Linie, von links nach rechts. */
function schnitte(p: Punkt[], y: number): number[] {
  const x: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    if (y1 <= y !== y2 <= y) x.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
  }
  return x.sort((a, b) => a - b);
}

function streifen(p: Punkt[], n: number): Pick<EtagenPlan, 'linien' | 'kreise' | 'anleitung'> {
  if (n === 1) return { linien: [], kreise: [], anleitung: 'Diese Etage ist ein einziges Stück.' };
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const FEIN = 400;
  const dy = (maxY - minY) / FEIN;
  const zeilen = Array.from({ length: FEIN }, (_, i) => schnitte(p, minY + (i + 0.5) * dy));
  const breite = (z: number[]) => z.reduce((s, x, i) => s + (i % 2 ? x : -x), 0);
  const flaeche = zeilen.reduce((s, z) => s + breite(z) * dy, 0);
  const reihen = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * (maxY - minY)) / (maxX - minX)))));
  // Stücke je Reihe nach der Fläche, die ein gleich hoher Streifen dort hätte
  const jeStreifen = Array.from({ length: reihen }, (_, r) => zeilen.slice(Math.floor((r * FEIN) / reihen), Math.floor(((r + 1) * FEIN) / reihen)).reduce((s, z) => s + breite(z) * dy, 0));
  const jeReihe = verteile(n, jeStreifen);
  const linien: Array<[Punkt, Punkt]> = [];
  let zeile = 0;
  let summe = 0;
  let ziel = 0;
  for (let r = 0; r < reihen; r++) {
    const von = zeile;
    ziel += (jeReihe[r] / n) * flaeche;
    while (zeile < FEIN && (summe < ziel - 1e-9 || r === reihen - 1)) summe += breite(zeilen[zeile++]) * dy;
    const oben = minY + von * dy;
    const unten = minY + zeile * dy;
    if (r < reihen - 1) {
      const s = schnitte(p, unten);
      for (let i = 0; i + 1 < s.length; i += 2) linien.push([[s[i], unten], [s[i + 1], unten]]);
    }
    // senkrechte Schnitte: gleiche Fläche je Stück innerhalb des Streifens
    const teil = zeilen.slice(von, zeile);
    const bis = (x: number) => teil.reduce((a, z) => a + z.reduce((b, w, i) => b + (i % 2 ? Math.min(w, x) : -Math.min(w, x)), 0) * dy, 0);
    const ganz = bis(maxX);
    for (let k = 1; k < jeReihe[r]; k++) {
      let a = minX;
      let b = maxX;
      for (let i = 0; i < 40; i++) {
        const m = (a + b) / 2;
        if (bis(m) < (k / jeReihe[r]) * ganz) a = m;
        else b = m;
      }
      // nur dort zeichnen, wo die Linie innerhalb der Torte liegt
      const drin = teil.map((z, i) => ({ y: oben + (i + 0.5) * dy, an: z.some((w, j) => j % 2 === 0 && w <= a && a <= z[j + 1]) })).filter((q) => q.an);
      if (drin.length) linien.push([[a, drin[0].y - dy / 2], [a, drin[drin.length - 1].y + dy / 2]]);
    }
  }
  const gleich = jeReihe.every((k) => k === jeReihe[0]);
  const wie = reihen === 1 ? `Quer in ${n} Stücke schneiden.` : `Erst in ${reihen} Streifen schneiden, dann ${gleich ? `jeden Streifen in ${jeReihe[0]} Stücke` : `die Streifen von hinten nach vorn in ${jeReihe.join(', ')} Stücke`} teilen.`;
  return { linien, kreise: [], anleitung: wie };
}

/** Pläne von der obersten zur untersten Etage, in der Reihenfolge des Anschneidens. */
export function schneideplan(k: KuchenKonfig, portionFlaeche: number): EtagenPlan[] {
  const form = finde(archiv.formen, k.form).umriss();
  const flaeche = Math.abs(form.reduce((s, [x, y], i) => s + x * form[(i + 1) % form.length][1] - form[(i + 1) % form.length][0] * y, 0)) / 2;
  const flaechen = k.etagen.map((e) => flaeche * (e.durchmesser / 2) ** 2);
  const gesamt = flaechen.reduce((a, b) => a + b, 0);
  const stuecke = verteile(Math.max(k.etagen.length, Math.floor(gesamt / flaecheJePortion(portionFlaeche, k.bestellung.portion))), flaechen);
  return k.etagen
    .map((e, i) => {
      const r = e.durchmesser / 2;
      const umriss = form.map(([x, y]) => [x * r, y * r] as Punkt);
      return { etage: i + 1, durchmesser: e.durchmesser, stuecke: stuecke[i], umriss, ...(k.form === 'rund' ? rund(r, stuecke[i]) : streifen(umriss, stuecke[i])) };
    })
    .reverse();
}

/** Allgemeine Hinweise, passend zur Torte. */
export function schneideHinweise(k: KuchenKonfig): string[] {
  const empfindlich = k.etagen.some((e) => e.ueberzug === 'sahne' || e.ueberzug === 'naked' || /Sahne|Mascarpone|Himbeer/.test(e.fuellung)) || k.topper.some((t) => /beer/i.test(t.typ));
  return [
    'Transport: waagerecht im Kofferraum oder Fußraum, nicht auf dem Sitz, und das Auto vorher kühlen.',
    empfindlich ? 'Bis kurz vor dem Anschneiden im Kühlschrank lassen und nicht in die Sonne stellen.' : 'Kühl und trocken lagern und nicht in die Sonne stellen. Etwa 30 Minuten vor dem Anschneiden bei Raumtemperatur stehen lassen.',
    k.etagen.length > 1 ? 'Etagen von oben nach unten abnehmen, dabei Stützstäbe und Zwischenplatten entfernen.' : '',
    k.topper.some((t) => t.typ === 'kerzen') || k.schrift.some((s) => s.ort === 'stecker' || s.ort === 'stehend') || k.symbole.some((s) => s.ort === 'stehend') ? 'Vorher Stecker, Stäbchen und Kerzen herausziehen.' : '',
    'Ein langes Messer in heißes Wasser tauchen und nach jedem Schnitt abwischen.',
  ].filter(Boolean);
}

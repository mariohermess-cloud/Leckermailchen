import { archiv } from '../archiv';
import { motivGalerie } from '../archiv/motivgalerie';
import { leereKonfig, neueEtage, neueSchrift, neuesSymbol, neuerTopper, kopie } from '../modell/konfig';
import type { KuchenKonfig } from '../modell/typen';
import { berechne } from './rechner';
import type { KostenDaten } from './typen';

/**
 * Preisprüfung: Jede Einstellung des Konfigurators wird einzeln an einer schlichten Grundtorte
 * ausprobiert. So sieht man sofort, ob eine Option Material oder Arbeitszeit kostet – oder ob
 * sie (noch) nichts kostet und damit verschenkt würde.
 */

export interface PruefPunkt {
  bereich: string;
  name: string;
  /** Mehrkosten Material in € gegenüber der Grundtorte bzw. dem Vergleich */
  material: number;
  /** zusätzliche Arbeitszeit in Minuten */
  minuten: number;
  /** Änderung des Verkaufspreises (ungerundet, brutto) */
  preis: number;
  /** Begründung, warum die Option bewusst nichts kostet (z. B. Schriftart, Position) */
  kostenlos?: string;
}

const WEISS = '#f6f3ee';
const FARBE = '#e85b9a';
const GOLD = archiv.farben.find((f) => f.metallic)?.hex ?? '#c9a23a';

/** schlichte Grundtorte: rund, Ø 22 cm, 9 cm hoch, weiße Buttercreme, ohne Deko */
function grund(): KuchenKonfig {
  const k = leereKonfig();
  k.etagen = [neueEtage({ durchmesser: 22, hoehe: 9, ueberzug: 'buttercreme', farbe: WEISS })];
  k.platte = { typ: 'gold' };
  return k;
}

type Aenderung = (k: KuchenKonfig) => void;
interface Fall {
  bereich: string;
  name: string;
  /** Vergleichsbasis (Standard: Grundtorte) */
  basis?: Aenderung;
  aendern: Aenderung;
  kostenlos?: string;
}

function faelle(): Fall[] {
  const f: Fall[] = [];
  const add = (bereich: string, name: string, aendern: Aenderung, basis?: Aenderung, kostenlos?: string) => f.push({ bereich, name, aendern, basis, kostenlos });

  // Größe & Form
  add('Größe & Form', 'Durchmesser +4 cm', (k) => (k.etagen[0].durchmesser += 4));
  add('Größe & Form', 'Höhe +3 cm', (k) => (k.etagen[0].hoehe += 3));
  add('Größe & Form', 'Zweite Etage', (k) => k.etagen.push(neueEtage({ durchmesser: 15, hoehe: 9, farbe: WEISS })));
  for (const form of archiv.formen) if (form.id !== 'rund') add('Größe & Form', `Form ${form.name} statt rund`, (k) => (k.form = form.id));

  // Teig, Füllung, Überzug
  // Teig, Füllung und Überzug jeweils gegen „ohne“ (leeres Rezept), damit jedes Rezept seinen vollen Preis zeigt
  for (const r of aktuelleDaten.rezepte.filter((x) => x.art === 'teig' && x.id !== LEER)) add('Teig & Füllung', `Teig ${r.name}`, (k) => (k.etagen[0].teig = r.id), (k) => (k.etagen[0].teig = LEER));
  for (const r of aktuelleDaten.rezepte.filter((x) => x.art === 'fuellung')) add('Teig & Füllung', `Füllung ${r.name}`, (k) => (k.etagen[0].fuellung = r.id), (k) => (k.etagen[0].fuellung = 'keine'));
  for (const u of archiv.ueberzuege) add('Überzug & Farbe', `Überzug ${u.name}`, (k) => (k.etagen[0].ueberzug = u.id), (k) => (k.etagen[0].ueberzug = LEER));
  add('Überzug & Farbe', 'Farbiger Überzug (Rosa)', (k) => (k.etagen[0].farbe = FARBE));
  add('Überzug & Farbe', 'Metallic-Überzug (Gold)', (k) => (k.etagen[0].farbe = GOLD));

  // Bordüren & Drip
  for (const b of archiv.bordueren) if (b.id !== 'keine') add('Bordüren & Drip', `Bordüre ${b.name}`, (k) => (k.etagen[0].borduereUnten = { typ: b.id, farbe: WEISS }));
  add('Bordüren & Drip', 'Bordüre farbig statt weiß', (k) => (k.etagen[0].borduereUnten.farbe = FARBE), (k) => (k.etagen[0].borduereUnten = { typ: 'tupfen', farbe: WEISS }));
  add('Bordüren & Drip', 'Bordüre gold statt weiß', (k) => (k.etagen[0].borduereUnten.farbe = GOLD), (k) => (k.etagen[0].borduereUnten = { typ: 'perlen', farbe: WEISS }));
  add('Bordüren & Drip', 'Drip', (k) => (k.etagen[0].drip = { aktiv: true, farbe: '#643d22', laenge: 0.5, dichte: 0.5 }));
  const drip = (k: KuchenKonfig) => (k.etagen[0].drip = { aktiv: true, farbe: '#643d22', laenge: 0.5, dichte: 0.5 });
  add('Bordüren & Drip', 'Drip längere Tropfen', (k) => (k.etagen[0].drip.laenge = 1), drip);
  add('Bordüren & Drip', 'Drip mehr Tropfen', (k) => (k.etagen[0].drip.dichte = 1), drip);
  add('Bordüren & Drip', 'Drip gold statt schoko', (k) => (k.etagen[0].drip.farbe = GOLD), drip);

  // Schrift
  add('Schrift', 'Schrift oben (10 Zeichen)', (k) => k.schrift.push(neueSchrift({ text: 'Alles Gute', ort: 'oben' })));
  const oben = (k: KuchenKonfig) => k.schrift.push(neueSchrift({ text: 'Alles Gute', ort: 'oben' }));
  add('Schrift', 'Schrift größer', (k) => (k.schrift[0].groesse = 4), oben);
  add('Schrift', 'Schrift farbig', (k) => (k.schrift[0].farbe = FARBE), (k) => (oben(k), (k.schrift[0].farbe = WEISS)));
  add('Schrift', 'Schrift gold', (k) => (k.schrift[0].farbe = GOLD), (k) => (oben(k), (k.schrift[0].farbe = WEISS)));
  add('Schrift', 'Andere Schriftart', (k) => (k.schrift[0].schrift = 'fredoka'), oben, 'gleicher Aufwand');
  add('Schrift', 'Namensschild', (k) => ((k.schrift[0].schild = 'oval'), (k.schrift[0].schildFarbe = WEISS)), oben);
  add('Schrift', 'Namensschild farbig', (k) => (k.schrift[0].schildFarbe = FARBE), (k) => (oben(k), (k.schrift[0].schild = 'oval'), (k.schrift[0].schildFarbe = WEISS), (k.schrift[0].farbe = WEISS)));
  add('Schrift', 'Schrift seitlich', (k) => k.schrift.push(neueSchrift({ text: 'Alles Gute', ort: 'seite', farbe: WEISS })));
  add('Schrift', 'Stehende Zahl „18“', (k) => k.schrift.push(neueSchrift({ text: '18', ort: 'stehend', groesse: 5, farbe: WEISS })));
  add('Schrift', 'Stecker „Happy Birthday“', (k) => k.schrift.push(neueSchrift({ text: 'Happy Birthday', ort: 'stecker', farbe: GOLD })));

  // Essbarer Druck
  const druck = (k: KuchenKonfig) => (k.aufleger = { ...k.aufleger, aktiv: true, form: 'rund', groesse: 0.6, rand: false, band: 0, galerie: motivGalerie[0]?.id ?? null });
  add('Essbarer Druck', 'Aufleger rund', druck);
  add('Essbarer Druck', 'Aufleger größer (passt noch auf einen Bogen)', (k) => (k.aufleger.groesse = 1), druck, 'gleicher Druckbogen');
  const gross = (k: KuchenKonfig) => (druck(k), (k.etagen[0].durchmesser = 32));
  add('Essbarer Druck', 'Ganze Oberseite statt rund (Ø 32 cm, 2 Bögen)', (k) => (k.aufleger.form = 'ganz'), gross);
  add('Essbarer Druck', 'Rechteckig statt rund', (k) => (k.aufleger.form = 'rechteck'), druck, 'gleicher Druckbogen');
  add('Essbarer Druck', 'Gespritzter Rand um den Aufleger', (k) => ((k.aufleger.rand = true), (k.aufleger.randFarbe = WEISS)), druck);
  add('Essbarer Druck', 'Rand farbig', (k) => (k.aufleger.randFarbe = FARBE), (k) => (druck(k), (k.aufleger.rand = true), (k.aufleger.randFarbe = WEISS)));
  add('Essbarer Druck', 'Seitenband 50 %', (k) => (k.aufleger.band = 0.5), druck);
  add('Essbarer Druck', 'Seitenband 100 %', (k) => (k.aufleger.band = 1), (k) => (druck(k), (k.aufleger.band = 0.5)));
  add('Essbarer Druck', 'Position verschieben', (k) => (k.aufleger.x = 0.4), druck, 'nur Platzierung');
  const katalog = aktuelleDaten.katalog.find((m) => m.aktiv);
  if (katalog) add('Essbarer Druck', `Katalogmotiv „${katalog.name}“`, (k) => ((k.aufleger.katalog = katalog.id), (k.aufleger.galerie = null)), druck);

  // Motive
  const motiv = (teil = {}) => (k: KuchenKonfig) => k.symbole.push(neuesSymbol({ symbol: 'herz', farbe: WEISS, ort: 'oben', groesse: 5, ...teil }));
  add('Motive', 'Motiv oben (5 cm)', motiv());
  add('Motive', 'Motiv größer (10 cm)', (k) => (k.symbole[0].groesse = 10), motiv());
  add('Motive', 'Motiv seitlich 8× wiederholt', motiv({ ort: 'seite', anzahl: 8 }));
  add('Motive', 'Motiv stehend', (k) => (k.symbole[0].ort = 'stehend'), motiv());
  add('Motive', 'Motiv farbig', (k) => (k.symbole[0].farbe = FARBE), motiv());
  add('Motive', 'Motiv gold', (k) => (k.symbole[0].farbe = GOLD), motiv());
  const zweifarbig = archiv.symbole.find((s) => s.zweifarbig);
  if (zweifarbig) add('Motive', `Zweifarbiges Motiv (${zweifarbig.name})`, (k) => (k.symbole[0].symbol = zweifarbig.id), motiv({ farbe2: WEISS }));
  add('Motive', 'Motiv drehen / verschieben', (k) => ((k.symbole[0].drehung = 30), (k.symbole[0].x = 0.3)), motiv(), 'nur Platzierung');

  // Deko & Streusel
  for (const t of archiv.topper) add('Deko & Streusel', `8 × ${t.name}`, (k) => k.topper.push(neuerTopper({ typ: t.id, anzahl: 8, farbe: t.faerbbar ? WEISS : t.standardFarbe })));
  add('Deko & Streusel', 'Deko farbig (Macarons rosa)', (k) => (k.topper[0].farbe = FARBE), (k) => k.topper.push(neuerTopper({ typ: 'macarons', anzahl: 8, farbe: WEISS })));
  add('Deko & Streusel', 'Mehr Deko (16 statt 8)', (k) => (k.topper[0].anzahl = 16), (k) => k.topper.push(neuerTopper({ typ: 'erdbeeren', anzahl: 8 })));
  for (const s of archiv.streusel) if (s.id !== 'keine') add('Deko & Streusel', `Streusel ${s.name}`, (k) => (k.streusel = { typ: s.id, palette: 'bunt', menge: 0.5, bereich: 'oben' }));
  const streu = (k: KuchenKonfig) => (k.streusel = { typ: 'staebchen', palette: 'bunt', menge: 0.5, bereich: 'oben' });
  add('Deko & Streusel', 'Streusel mehr Menge', (k) => (k.streusel.menge = 1), streu);
  add('Deko & Streusel', 'Streusel ganze Seite', (k) => (k.streusel.bereich = 'ueberall'), streu);
  add('Deko & Streusel', 'Streusel gold', (k) => (k.streusel.palette = 'gold'), streu);

  // Platte
  for (const p of archiv.platten) if (p.id !== 'keine') add('Tortenplatte', p.name, (k) => (k.platte.typ = p.id), (k) => (k.platte.typ = 'keine'));

  return f;
}

let aktuelleDaten: KostenDaten;
/** leeres Rezept als Vergleich „ohne“ */
const LEER = '__leer';

export function preisPruefung(original: KostenDaten): PruefPunkt[] {
  const daten: KostenDaten = {
    ...original,
    rezepte: [...original.rezepte, { id: LEER, name: 'ohne', art: 'teig', bezug: 'stueck', referenz: { durchmesser: 26, hoehe: 8 }, positionen: [] }],
    zuordnung: { ...original.zuordnung, ueberzug: { ...original.zuordnung.ueberzug, [LEER]: '' } },
  };
  aktuelleDaten = daten;
  return faelle().map((fall) => {
    const basis = grund();
    fall.basis?.(basis);
    const neu = kopie(basis);
    fall.aendern(neu);
    const a = berechne(basis, daten);
    const b = berechne(neu, daten);
    return {
      bereich: fall.bereich,
      name: fall.name,
      material: b.zutatenSumme - a.zutatenSumme,
      minuten: b.minuten - a.minuten,
      preis: b.brutto - a.brutto,
      kostenlos: fall.kostenlos,
    };
  });
}

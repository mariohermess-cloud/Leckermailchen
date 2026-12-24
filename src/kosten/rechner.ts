import { archiv, finde } from '../archiv';
import { istMetallic } from '../archiv/farben';
import type { KuchenKonfig } from '../modell/typen';
import { makeOutline } from '../render/outline';
import { STANDARD_FUELLUNG, STANDARD_TEIG } from './standard';
import type { Bezug, Kalkulation, KostenDaten, Posten, Rezept, ZutatVerbrauch } from './typen';

/** Maße, mit denen ein Rezept hochgerechnet wird. */
type Mass = Record<Bezug, number>;

const einheitsMasse = new Map<string, { flaeche: number; umfang: number }>();

/** Fläche und Umfang einer Form mit „Radius“ 1. */
function einheitsMass(formId: string): { flaeche: number; umfang: number } {
  let m = einheitsMasse.get(formId);
  if (!m) {
    const o = makeOutline(finde(archiv.formen, formId).umriss(), 360);
    let a = 0;
    for (let i = 0; i < o.n; i++) {
      const j = (i + 1) % o.n;
      a += o.px[i] * o.pz[j] - o.px[j] * o.pz[i];
    }
    m = { flaeche: Math.abs(a) / 2, umfang: o.length };
    einheitsMasse.set(formId, m);
  }
  return m;
}

/** Maße einer runden Referenztorte. */
function referenzMass(rezept: Rezept): Mass {
  const r = rezept.referenz.durchmesser / 2;
  const h = rezept.referenz.hoehe;
  return { volumen: Math.PI * r * r * h, flaeche: Math.PI * r * r + 2 * Math.PI * r * h, umfang: 2 * Math.PI * r, stueck: 1 };
}

/** Fläche einer Form mit „Radius“ 1 (cm² je cm²), z. B. π für rund. */
export function formFlaeche(formId: string): number {
  return einheitsMass(formId).flaeche;
}

/** cm² Oberseite je Portion; kleine Portionen (Buffet/Dessert) sind 30 % kleiner. */
export function flaecheJePortion(normal: number, portion: 'normal' | 'klein'): number {
  return Math.max(1, normal * (portion === 'klein' ? 0.7 : 1));
}

/** Mengenfaktor eines Rezepts für das gegebene Maß. */
export function faktor(rezept: Rezept, mass: Partial<Mass>): number {
  if (rezept.bezug === 'stueck') return mass.stueck ?? 1;
  const ref = referenzMass(rezept)[rezept.bezug];
  return ref > 0 ? (mass[rezept.bezug] ?? 0) / ref : 0;
}

/** Kosten einer Rezeptmenge (Faktor 1 = Referenz). */
export function rezeptKosten(daten: KostenDaten, rezept: Rezept, f = 1): number {
  let summe = 0;
  for (const p of rezept.positionen) {
    const zutat = daten.zutaten.find((z) => z.id === p.zutat);
    if (zutat && zutat.packung > 0) summe += (p.menge * f * zutat.preis) / zutat.packung;
  }
  return summe;
}

/** Referenztorte für Arbeitszeiten: rund, Ø 26 cm, 8 cm hoch */
const REF_FLAECHE = Math.PI * 13 * 13 + 2 * Math.PI * 13 * 8;
const REF_UMFANG = 2 * Math.PI * 13;
const zahl = (w: number, stellen = 0) => w.toLocaleString('de-DE', { maximumFractionDigits: stellen });

/** ganze Tage von heute bis zum Termin (null = kein gültiger Termin) */
export function tageBis(termin: string, heute = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(termin);
  if (!m) return null;
  const ziel = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const start = Date.UTC(heute.getFullYear(), heute.getMonth(), heute.getDate());
  return Math.round((ziel - start) / 86400000);
}

function hell(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return Math.min((n >> 16) & 255, (n >> 8) & 255, n & 255);
}

function zeichen(text: string): number {
  return [...text.replace(/\s/g, '')].length;
}

export function berechne(k: KuchenKonfig, daten: KostenDaten, heute = new Date()): Kalkulation {
  const posten: Posten[] = [];
  const verbrauch = new Map<string, ZutatVerbrauch>();
  const hinweise: string[] = [];
  const ei = daten.einstellungen;
  const m = ei.minuten;
  let minuten = 0;

  /** Rezept anteilig verwenden und als Posten (Material + Arbeitszeit) verbuchen. */
  const verwende = (rezeptId: string | undefined, mass: Partial<Mass>, gruppe: string, text: string, arbeit = 0) => {
    let kosten = 0;
    let name = '';
    const positionen: NonNullable<Posten['positionen']> = [];
    const rezept = rezeptId ? daten.rezepte.find((x) => x.id === rezeptId) : undefined;
    if (rezeptId && !rezept) hinweise.push(`Rezept „${rezeptId}“ fehlt (${text})`);
    if (rezept) {
      name = rezept.name;
      const f = faktor(rezept, mass);
      for (const p of rezept.positionen) {
        const zutat = daten.zutaten.find((x) => x.id === p.zutat);
        if (!zutat) {
          hinweise.push(`Zutat „${p.zutat}“ aus „${rezept.name}“ fehlt`);
          continue;
        }
        const menge = p.menge * Math.max(0, f);
        positionen.push({ name: zutat.name, menge, einheit: zutat.einheit });
        const preis = zutat.packung > 0 ? (menge * zutat.preis) / zutat.packung : 0;
        kosten += preis;
        const v = verbrauch.get(zutat.id) ?? { zutat, menge: 0, kosten: 0 };
        v.menge += menge;
        v.kosten += preis;
        verbrauch.set(zutat.id, v);
      }
    }
    if (kosten === 0 && arbeit === 0) return;
    minuten += arbeit;
    posten.push({ gruppe, text: name && name !== text ? `${text}: ${name}` : text, kosten, minuten: arbeit, rezept: name || undefined, positionen });
  };
  /** reine Arbeitszeit ohne Material */
  const arbeitszeit = (gruppe: string, text: string, arbeit: number) => {
    if (arbeit > 0) verwende(undefined, {}, gruppe, text, arbeit);
  };

  const einheit = einheitsMass(k.form);
  const zo = daten.zuordnung;
  const oberste = k.etagen.length - 1;
  let portionsFlaeche = 0;
  let seitenFlaeche = 0;

  arbeitszeit('Allgemein', 'Grundaufwand (Planung, Backen vorbereiten, Abstimmung)', m.grund);
  arbeitszeit('Allgemein', `Form „${finde(archiv.formen, k.form).name}“ (Zuschnitt, Kanten)`, (ei.formMinuten[k.form] ?? 0) * k.etagen.length);

  // Farben, die angemischt werden müssen (je Farbton einmal), und Metallic-Elemente
  const farben = new Set<string>();
  let metallicTeile = 0;
  const dekoFarbe = (hex: string) => {
    if (istMetallic(hex)) metallicTeile += 1;
    else if (hell(hex) < 225) farben.add(hex.toLowerCase());
  };

  k.etagen.forEach((e, i) => {
    const r = e.durchmesser / 2;
    const flaecheOben = einheit.flaeche * r * r;
    const umfang = einheit.umfang * r;
    const seite = umfang * e.hoehe;
    const gruppe = k.etagen.length > 1 ? `Etage ${i + 1}` : 'Torte';
    const volumen = flaecheOben * e.hoehe;
    const flaeche = flaecheOben + seite;
    portionsFlaeche += flaecheOben;
    seitenFlaeche += seite;

    // Arbeitszeit wächst mit der Oberfläche (Bezug: Ø 26 × 8 cm); halbe Zeit ist Grundaufwand
    const groessenFaktor = 0.5 + 0.5 * (flaeche / REF_FLAECHE);
    verwende(e.teig || STANDARD_TEIG, { volumen }, gruppe, 'Teig, Backen & Einstreichen', m.etage * groessenFaktor);
    if (e.fuellung !== 'keine') verwende(e.fuellung || STANDARD_FUELLUNG, { volumen }, gruppe, 'Füllung');
    verwende(zo.ueberzug[e.ueberzug], { flaeche }, gruppe, `Überzug ${finde(archiv.ueberzuege, e.ueberzug).name}`, (ei.ueberzugMinuten[e.ueberzug] ?? 0) * (flaeche / REF_FLAECHE));

    if (istMetallic(e.farbe)) verwende(zo.metallic, { flaeche }, gruppe, 'Metallic-Überzug', m.metallic * 3);
    else if (hell(e.farbe) < 225 && e.ueberzug !== 'ganache' && e.ueberzug !== 'naked') verwende(zo.einfaerben, { flaeche }, gruppe, 'Überzug einfärben', m.farbe);

    if (finde(archiv.ueberzuege, e.ueberzug).farbspiel) verwende(zo.farbeMischen, { stueck: 1 }, gruppe, 'Zweite Farbe', m.farbe);

    for (const [b, name] of [
      [e.borduereUnten, 'Bordüre unten'],
      [e.borduereOben, 'Bordüre oben'],
    ] as const) {
      if (b.typ === 'keine') continue;
      verwende(zo.borduere[b.typ], { umfang }, gruppe, `${name} (${finde(archiv.bordueren, b.typ).name})`, m.borduere * (umfang / REF_UMFANG));
      dekoFarbe(b.farbe);
    }
    if (e.drip.aktiv) {
      const menge = (0.6 + e.drip.laenge * 0.8) * (0.6 + e.drip.dichte * 0.8);
      const helle = hell(e.drip.farbe) > 150 || istMetallic(e.drip.farbe);
      verwende(helle ? zo.dripHell : zo.dripDunkel, { umfang: umfang * menge }, gruppe, 'Drip', m.drip * (umfang / REF_UMFANG) * menge);
      if (istMetallic(e.drip.farbe)) metallicTeile += 2;
    }
    if (i > 0) verwende(zo.stuetze, { stueck: 1 }, gruppe, 'Stützsystem & Stapeln', m.etage * 0.25);
  });

  // Streusel
  if (k.streusel.typ !== 'keine') {
    const r = k.etagen[oberste].durchmesser / 2;
    const oben = einheit.flaeche * r * r;
    const bereich = { oben, obenRand: oben * 0.3, seiteUnten: seitenFlaeche * 0.3, seiteGanz: seitenFlaeche, ueberall: oben + seitenFlaeche }[k.streusel.bereich];
    const seitlich = k.streusel.bereich === 'seiteGanz' || k.streusel.bereich === 'seiteUnten' || k.streusel.bereich === 'ueberall';
    verwende(zo.streusel[k.streusel.typ], { flaeche: bereich * (k.streusel.menge / 0.5) }, 'Deko', `Streusel ${finde(archiv.streusel, k.streusel.typ).name}`, m.streusel * (seitlich ? 2 : 1) * Math.max(0.5, k.streusel.menge / 0.5));
    if (finde(archiv.streuselPaletten, k.streusel.palette).metallic) metallicTeile += 1;
  }

  for (const t of k.topper) {
    const eintrag = finde(archiv.topper, t.typ);
    // größere Stücke brauchen mehr Material, die Arbeit wächst nur wenig
    verwende(zo.topper[t.typ], { stueck: t.anzahl * t.groesse ** 2 }, 'Deko', `${t.anzahl} × ${eintrag.name}`, m.topper * t.anzahl * (eintrag.arbeit ?? 1) * (0.7 + 0.3 * t.groesse));
    if (eintrag.faerbbar) dekoFarbe(t.farbe);
  }

  for (const s of k.symbole) {
    const eintrag = finde(archiv.symbole, s.symbol);
    const anzahl = s.ort === 'seite' ? s.anzahl : 1;
    const groesse = s.groesse / 5;
    let arbeit = m.motiv * anzahl * groesse;
    if (eintrag.zweifarbig) arbeit += m.zweifarbig * anzahl;
    verwende(zo.motiv, { stueck: anzahl * groesse ** 2 }, 'Motive', `${anzahl} × ${eintrag.name} (${s.groesse} cm)`, arbeit);
    if (s.ort === 'stehend') verwende(zo.stab, { stueck: 1 }, 'Motive', `${eintrag.name} aufstellen`, m.aufstellen);
    dekoFarbe(s.farbe);
    if (eintrag.zweifarbig) dekoFarbe(s.farbe2);
  }

  for (const s of k.schrift) {
    const n = zeichen(s.text);
    if (n === 0) continue;
    const kurz = `„${s.text.length > 18 ? `${s.text.slice(0, 18)}…` : s.text}“`;
    if (s.ort === 'stecker') {
      // Stecker: Preis gilt für einen Schriftzug in 2,3 cm Höhe und ca. 14 Zeichen, größer/länger = teurer
      verwende(zo.stecker, { stueck: (s.groesse / 2.3) * Math.max(0.5, n / 14) }, 'Schrift', `Stecker ${kurz}`, m.stecker);
    } else if (s.ort === 'stehend') {
      verwende(zo.schriftStehend, { stueck: n * (s.groesse / 5) ** 2 }, 'Schrift', `Stehend ${kurz}`, m.zeichen * n * 2 * (s.groesse / 5));
      verwende(zo.stab, { stueck: n }, 'Schrift', `${kurz} aufstellen`, m.aufstellen);
      dekoFarbe(s.farbe);
    } else {
      const id = s.ort === 'oben' ? zo.schriftOben : zo.schriftSeite;
      verwende(id, { stueck: n * (s.groesse / 2) ** 2 }, 'Schrift', `${s.ort === 'oben' ? 'Oben' : 'Seitlich'} ${kurz}`, m.zeichen * n * (s.groesse / 2));
      dekoFarbe(s.farbe);
    }
    if (s.ort === 'oben' && s.schild !== 'kein') {
      // Schild wächst mit Schriftgröße und Textlänge (Bezug: 1,7 cm Schrift, 5 Zeichen)
      const schild = (s.groesse / 1.7) ** 2 * Math.max(0.6, n / 5);
      verwende(zo.schild, { stueck: schild }, 'Schrift', `Schild ${finde(archiv.schilder, s.schild).name}`, m.schild * Math.sqrt(schild));
      dekoFarbe(s.schildFarbe);
    }
  }

  // Essbarer Druck: Bögen nach Fläche (ca. 28 × 19 cm nutzbar je Bogen)
  const BOGEN = 28 * 19;
  const a = k.aufleger;
  if (a.aktiv) {
    const rTop = k.etagen[oberste].durchmesser / 2;
    const obenFlaeche = einheit.flaeche * rTop * rTop;
    const obenUmfang = einheit.umfang * rTop;
    if (a.form !== 'ohne') {
      const druck = a.form === 'ganz' ? obenFlaeche : obenFlaeche * a.groesse * a.groesse * (a.form === 'rechteck' ? 0.7 : 0.55);
      // anteilig nach bedruckter Fläche (Esspapier, Tinte, Verschnitt)
      const boegen = Math.max(ei.minBogen, druck / BOGEN);
      verwende(zo.aufleger, { stueck: boegen }, 'Druck', `Aufleger oben (${zahl(druck)} cm² → ${zahl(boegen, 2)} Bogen)`, m.aufleger * Math.max(0.5, boegen));
      if (a.rand) {
        const randUmfang = a.form === 'ganz' ? obenUmfang : obenUmfang * a.groesse * 0.75;
        verwende(zo.auflegerRand, { umfang: randUmfang }, 'Druck', 'Gespritzter Rand um den Aufleger', m.auflegerRand * (randUmfang / 50));
        dekoFarbe(a.randFarbe);
      }
    }
    if (a.band > 0) {
      let bandFlaeche = 0;
      for (const e of k.etagen) bandFlaeche += einheit.umfang * (e.durchmesser / 2) * e.hoehe * a.band;
      const boegen = Math.max(ei.minBogen, bandFlaeche / BOGEN);
      verwende(zo.aufleger, { stueck: boegen }, 'Druck', `Seitenband (${zahl(bandFlaeche)} cm² → ${zahl(boegen, 2)} Bogen)`, m.aufleger * Math.max(0.5, boegen));
    }
    if (a.katalog) {
      const motiv = daten.katalog.find((x) => x.id === a.katalog);
      if (motiv) posten.push({ gruppe: 'Druck', text: `Katalogmotiv: ${motiv.name}`, kosten: motiv.kosten, minuten: 0 });
      else hinweise.push(`Katalogmotiv „${a.katalog}“ fehlt`);
    }
  }

  // Farben anmischen und Metallic-Effekte
  if (farben.size > 0) verwende(zo.farbeMischen, { stueck: farben.size }, 'Farben', `${farben.size} ${farben.size === 1 ? 'Farbe' : 'Farben'} anmischen`, m.farbe * farben.size);
  if (metallicTeile > 0) verwende(zo.metallicDeko, { stueck: metallicTeile }, 'Farben', `Metallic-Effekt (${metallicTeile} ${metallicTeile === 1 ? 'Element' : 'Elemente'})`, m.metallic * metallicTeile);

  // Allergie- und Ernährungswünsche: Aufschlag auf alle Lebensmittel (ohne Zubehör) und Mehraufwand
  const lebensmittel = posten.reduce((summe, p) => summe + p.kosten, 0);
  for (const id of k.allergien) {
    const o = ei.allergieOptionen.find((x) => x.id === id);
    if (!o) {
      hinweise.push(`Sonderwunsch „${id}“ ist nicht mehr angelegt`);
      continue;
    }
    const kosten = lebensmittel * (o.prozent / 100);
    minuten += o.minuten;
    posten.push({ gruppe: 'Sonderwünsche', text: `${o.name}${o.prozent ? ` (+${o.prozent} % auf Zutaten)` : ''}`, kosten, minuten: o.minuten });
  }

  verwende(zo.platte[k.platte.typ], { stueck: 1 }, 'Zubehör', `Platte ${finde(archiv.platten, k.platte.typ).name}`);
  verwende(zo.verpackung, { stueck: 1 }, 'Zubehör', 'Verpackung');

  const e = daten.einstellungen;
  const zutatenSumme = posten.reduce((summe, p) => summe + p.kosten, 0);
  const arbeit = (minuten / 60) * e.stundensatz;
  const selbstkosten = zutatenSumme + arbeit;
  const aufschlag = selbstkosten * (e.aufschlag / 100);
  const kuchenNetto = selbstkosten + aufschlag;

  // Zuschläge: Eilauftrag (Prozent auf den Tortenpreis), Lieferung und Aufbau
  const b = k.bestellung;
  const tageBisTermin = tageBis(b.termin, heute);
  let eilProzent = 0;
  if (tageBisTermin !== null) {
    if (tageBisTermin < 0) hinweise.push('Der Wunschtermin liegt in der Vergangenheit');
    else if (tageBisTermin < e.minVorlauf) hinweise.push(`Weniger als ${e.minVorlauf} Tag(e) Vorlauf – nur nach Rücksprache`);
    const stufe = [...e.eilStufen].sort((x, y) => x.tage - y.tage).find((s) => tageBisTermin <= s.tage);
    if (stufe && tageBisTermin >= 0) eilProzent = stufe.prozent;
  }
  const eilzuschlag = kuchenNetto * (eilProzent / 100);
  const lieferung = b.lieferung ? e.lieferGrund + e.lieferProKm * b.km : 0;
  const aufbau = b.lieferung && b.aufbau ? (e.aufbauMinuten / 60) * e.stundensatz : 0;
  if (b.lieferung && b.km > e.lieferMaxKm) hinweise.push(`Lieferung über ${e.lieferMaxKm} km nur auf Anfrage`);
  const zuschlaege = eilzuschlag + lieferung + aufbau;

  const netto = kuchenNetto + zuschlaege;
  const mwst = netto * (e.mwst / 100);
  const brutto = netto + mwst;
  // Mindestpreis gilt für die Torte, Zuschläge kommen obendrauf
  const kuchenBrutto = kuchenNetto * (1 + e.mwst / 100);
  const vorRundung = Math.max(e.mindestpreis, kuchenBrutto) + zuschlaege * (1 + e.mwst / 100);
  const gerundet = e.rundung > 0 ? Math.ceil(vorRundung / e.rundung - 1e-9) * e.rundung : vorRundung;

  return {
    posten,
    zutaten: [...verbrauch.values()].sort((a, b) => b.kosten - a.kosten),
    zutatenSumme,
    minuten,
    arbeit,
    selbstkosten,
    aufschlag,
    netto,
    mwst,
    brutto,
    eilzuschlag,
    eilProzent,
    lieferung,
    aufbau,
    tageBisTermin,
    preis: gerundet,
    portionen: Math.max(1, Math.floor(portionsFlaeche / flaecheJePortion(e.portionFlaeche, k.bestellung.portion))),
    hinweise: [...new Set(hinweise)],
  };
}

export function euro(wert: number): string {
  return wert.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

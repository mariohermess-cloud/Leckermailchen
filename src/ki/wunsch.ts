import { archiv, finde } from '../archiv';
import { galerieBild, motivGalerie } from '../archiv/galerieBilder';
import { flaecheJePortion, formFlaeche } from '../kosten/rechner';
import { kosten } from '../kosten/speicher';
import { groesseFuerGaeste } from '../modell/gaeste';
import { bereinige, keinAufleger, kopie, leereKonfig, neueEtage, neueSchrift, neuesSymbol, neuerTopper } from '../modell/konfig';
import type { KuchenKonfig, SchriftOrt } from '../modell/typen';

/**
 * Wunsch-Assistent: aus einem frei formulierten Kundenwunsch eine Torte vorschlagen.
 * Mit eingerichtetem Server über Claude (Text + Foto), sonst mit einem einfachen
 * Stichwort-Assistenten direkt im Browser.
 */

/** Vorschlag – gleiche Struktur wie das JSON-Schema des Servers (server/src/index.ts). */
export interface Vorschlag {
  vorlage: string | null;
  form: string;
  etagen: Array<{ durchmesser: number; hoehe: number; ueberzug: string; farbe: string }>;
  teig: string | null;
  fuellung: string | null;
  drip: { farbe: string } | null;
  borduere: { typ: string; farbe: string };
  streusel: string;
  topper: Array<{ typ: string; anzahl: number }>;
  symbole: Array<{ symbol: string; farbe: string; ort: 'oben' | 'seite' | 'stehend'; anzahl: number }>;
  schrift: Array<{ text: string; ort: SchriftOrt; farbe: string; schild: boolean }>;
  druckmotiv: string | null;
  druckForm: 'rund' | 'rechteck' | 'ganz' | 'ohne';
  seitenband: boolean;
  gaeste: number | null;
  allergien: string[];
  erklaerung: string;
}

const hex = (wert: string, ersatz: string) => (/^#[0-9a-f]{6}$/i.test(wert) ? wert : ersatz);

/** Was der Server zur Auswahl anbieten darf (aus dem Archiv der Website). */
function optionen() {
  const rezepte = kosten.daten.rezepte;
  return {
    vorlagen: archiv.themen.map((t) => ({ id: t.id, name: t.name, beschreibung: t.beschreibung })),
    formen: archiv.formen.map((f) => f.id),
    ueberzuege: archiv.ueberzuege.map((u) => u.id),
    teige: rezepte.filter((r) => r.art === 'teig').map((r) => r.id),
    fuellungen: rezepte.filter((r) => r.art === 'fuellung').map((r) => r.id),
    bordueren: archiv.bordueren.filter((b) => b.id !== 'keine').map((b) => b.id),
    streusel: archiv.streusel.filter((s) => s.id !== 'keine').map((s) => s.id),
    topper: archiv.topper.map((t) => t.id),
    symbole: archiv.symbole.map((s) => ({ id: s.id, name: s.name })),
    galerie: motivGalerie.map((m) => ({ id: m.id, name: m.name, thema: m.thema })),
    allergien: kosten.daten.einstellungen.allergieOptionen.filter((o) => o.aktiv).map((o) => o.id),
    farben: archiv.farben.map((f) => ({ name: f.name, hex: f.hex })),
  };
}

export function serverAdresse(): string {
  return kosten.daten.einstellungen.serverUrl.trim().replace(/\/+$/, '');
}

export async function kiVorschlag(text: string, bild: string | null): Promise<Vorschlag> {
  const antwort = await fetch(`${serverAdresse()}/wunsch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, bild, optionen: optionen() }),
  });
  const daten = (await antwort.json().catch(() => ({}))) as { vorschlag?: Vorschlag; fehler?: string };
  if (!antwort.ok || !daten.vorschlag) throw new Error(daten.fehler ?? `Server antwortet nicht (${antwort.status})`);
  return daten.vorschlag;
}

/* ---------- Schnell-Assistent ohne KI ---------- */

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

const THEMEN: Array<[RegExp, string]> = [
  [/superheld|held|comic|marvel|spider|batman|avenger/, 'superheld'],
  [/gam(e|ing)|zock|konsole|pixel|minecraft|fortnite|level/, 'gaming'],
  [/weltraum|rakete|astronaut|planet|all\b|space|stern(e|en)?himmel/, 'weltraum'],
  [/fussball|soccer|\btor\b/, 'fussball'],
  [/hochzeit|braut|wedding/, 'hochzeit'],
  [/regenbogen|einhorn|unicorn/, 'regenbogen'],
  [/bauernhof|traktor|kuh|tiere/, 'bauernhof'],
  [/taufe|baby|\bgeburt\b/, 'baby-boho'],
  [/foto|bild von/, 'fototorte'],
  [/schoko|schokolade/, 'schoko'],
  [/herz|liebe|valentin/, 'herz'],
  [/erdbeer|sahne/, 'sahne-erdbeer'],
  [/gold|elegant|schwarz/, 'schwarz-gold'],
  [/klee|gluck|glueck|marienkafer/, 'gluecksklee'],
  [/blume|blute|bluete/, 'blueten-gold'],
];

const FUELLWOERTER = new Set(
  'kinder kind junge junger jungen madchen frohlich frohliche frohlicher frohliches bunte bunter buntes torte tortchen geburtstag party jahre jahrig gaste personen leute mit fur und oder bitte gerne eine einen einem etwas schon schone schones cheerful magical friends joyful'.split(' '),
);

export function lokalerVorschlag(text: string): Vorschlag {
  const t = norm(text);
  const thema = THEMEN.find(([muster]) => muster.test(t))?.[1] ?? null;
  const basis = thema ? kopie(finde(archiv.themen, thema).konfig) : leereKonfig();
  const farbe = archiv.farben.find((f) => new RegExp(`\\b${norm(f.name)}\\b`).test(t))?.hex;
  const alter = /(\d{1,3})\s*(\.|jahre|jahrig|geburtstag|ter|ten)/.exec(t)?.[1] ?? /\bzum\s+(\d{1,3})\b/.exec(t)?.[1];
  const nameTreffer = /\bfur\s+([a-zäöü][\wäöüß-]{1,15})/i.exec(text.normalize('NFC').replace(/für/gi, 'fur'));
  const name = nameTreffer && !/^(\d|meine?n?|unsere?n?|die|den|das|ca|etwa|mich|uns)$/i.test(nameTreffer[1]) ? nameTreffer[1][0].toUpperCase() + nameTreffer[1].slice(1) : null;
  const gaeste = Number(/(\d{1,3})\s*(gaste|personen|leute|kinder|stuck)/.exec(t)?.[1] ?? 0) || null;
  // Galerie: Wörter des Wunsches mit den Motivnamen vergleichen (Füllwörter zählen nicht)
  const farbWoerter = new Set(archiv.farben.map((f) => norm(f.name)));
  const woerter = t.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !FUELLWOERTER.has(w) && !farbWoerter.has(w));
  const galerie = motivGalerie
    .map((m) => {
      const namen = norm(`${m.name} ${m.thema}`).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !FUELLWOERTER.has(w));
      return { m, treffer: woerter.filter((w) => namen.some((n) => n.startsWith(w) || w.startsWith(n))).length };
    })
    .filter((x) => x.treffer > 0)
    .sort((a, b) => b.treffer - a.treffer)[0]?.m;
  // Druckmotiv nur ohne passende Vorlage oder wenn die Vorlage ohnehin einen Druck hat
  const druck = galerie && (!thema || finde(archiv.themen, thema).konfig.aufleger.aktiv) ? galerie : undefined;
  const symbol = archiv.symbole.find((s) => t.includes(norm(s.name)));
  const topper = archiv.topper.find((x) => t.includes(norm(x.name).replace(/n$/, '')));
  const allergien = kosten.daten.einstellungen.allergieOptionen
    .filter((o) => {
      if (!o.aktiv) return false;
      const n = norm(o.name);
      if (!n.startsWith('ohne ')) return new RegExp(`\\b${n}`).test(t);
      const stamm = n.slice(5).replace(/(e|en|n)$/, '');
      return new RegExp(`\\bohne ${stamm}|\\b${stamm}\\w*frei\\b`).test(t);
    })
    .map((o) => o.id);
  const geschuetzt = /spider|marvel|batman|avenger|paw ?patrol|pokemon|pikachu|minecraft|fortnite|elsa|frozen|eiskonigin|disney|mickey|minnie|stitch|peppa|sonic|mario|harry potter/.test(t);
  const form = /herz/.test(t) ? 'herz' : /rechteck|blech|eckig/.test(t) ? 'rechteck' : /quadrat/.test(t) ? 'quadrat' : basis.form;
  const ueberzug = /fondant/.test(t) ? 'fondant' : /sahne/.test(t) ? 'sahne' : /naked|nackt/.test(t) ? 'naked' : /schoko|ganache/.test(t) ? 'ganache' : null;

  const etagen = basis.etagen.map((e) => ({ durchmesser: e.durchmesser, hoehe: e.hoehe, ueberzug: ueberzug ?? e.ueberzug, farbe: farbe ?? e.farbe }));
  const schrift: Vorschlag['schrift'] = basis.schrift
    .filter((s) => !(alter && (s.ort === 'stehend' || /\d/.test(s.text))) && !(name && s.schild !== 'kein'))
    .map((s) => ({ text: s.text, ort: s.ort, farbe: s.farbe, schild: s.schild !== 'kein' }));
  if (alter) schrift.push({ text: alter, ort: 'stehend', farbe: farbe ?? '#f2d247', schild: false });
  if (name) schrift.push({ text: name, ort: 'oben', farbe: '#643d22', schild: true });
  if (/happy birthday|geburtstag/.test(t) && !schrift.some((s) => s.ort === 'stecker')) schrift.push({ text: 'Happy Birthday', ort: 'stecker', farbe: '#c9a23a', schild: false });

  const erkannt = [thema && `Vorlage „${finde(archiv.themen, thema).name}“`, farbe && 'Farbe', alter && `Zahl ${alter}`, name && `Name ${name}`, gaeste && `${gaeste} Gäste`, druck && `Motiv „${druck.name}“`].filter(Boolean);
  return {
    vorlage: thema,
    form,
    etagen,
    teig: null,
    fuellung: null,
    drip: basis.etagen[0].drip.aktiv ? { farbe: basis.etagen[0].drip.farbe } : null,
    borduere: { typ: basis.etagen[0].borduereUnten.typ, farbe: basis.etagen[0].borduereUnten.farbe },
    streusel: basis.streusel.typ,
    topper: [...basis.topper.map((x) => ({ typ: x.typ, anzahl: x.anzahl })), ...(topper && !basis.topper.some((x) => x.typ === topper.id) ? [{ typ: topper.id, anzahl: 8 }] : [])],
    symbole: [
      ...basis.symbole.map((s) => ({ symbol: s.symbol, farbe: s.farbe, ort: s.ort, anzahl: s.anzahl })),
      ...(symbol && !basis.symbole.some((s) => s.symbol === symbol.id) ? [{ symbol: symbol.id, farbe: farbe ?? '#e85b9a', ort: 'seite' as const, anzahl: 6 }] : []),
    ],
    schrift,
    druckmotiv: druck?.id ?? null,
    druckForm: druck ? 'rund' : basis.aufleger.form,
    seitenband: false,
    gaeste,
    allergien,
    erklaerung: (geschuetzt ? 'Geschützte Figuren und Logos dürfen wir leider nicht nachbauen oder drucken – deshalb ein eigenes Design zum Thema. ' : '') + (erkannt.length
      ? `Erkannt: ${erkannt.join(', ')}. Passe alles Weitere einfach an.`
      : 'Ich habe nicht viel erkannt – hier ein Vorschlag zum Anpassen. Tipp: Nenne Thema, Farbe, Alter, Name und Gästezahl.'),
  };
}

/* ---------- Vorschlag → Konfiguration ---------- */

export function vorschlagAnwenden(v: Vorschlag): KuchenKonfig {
  const vorlage = v.vorlage ? archiv.themen.find((t) => t.id === v.vorlage) : undefined;
  const k = vorlage ? kopie(vorlage.konfig) : leereKonfig();
  k.thema = vorlage?.id ?? null;
  if (archiv.formen.some((f) => f.id === v.form)) k.form = v.form;
  const etagen = v.etagen.length ? v.etagen.slice(0, 4) : [{ durchmesser: 24, hoehe: 10, ueberzug: 'buttercreme', farbe: '#f6f3ee' }];
  k.etagen = etagen.map((e, i) => {
    const alt = k.etagen[i] ?? k.etagen[k.etagen.length - 1] ?? neueEtage();
    return {
      ...kopie(alt),
      durchmesser: e.durchmesser,
      hoehe: e.hoehe,
      ueberzug: archiv.ueberzuege.some((u) => u.id === e.ueberzug) ? e.ueberzug : alt.ueberzug,
      farbe: hex(e.farbe, alt.farbe),
      teig: v.teig ?? alt.teig,
      fuellung: v.fuellung ?? alt.fuellung,
      drip: v.drip ? { aktiv: true, farbe: hex(v.drip.farbe, '#643d22'), laenge: 0.5, dichte: 0.55 } : { ...alt.drip, aktiv: false },
      borduereUnten: { typ: v.borduere.typ, farbe: hex(v.borduere.farbe, '#f6f3ee') },
    };
  });
  // Gäste: Größe passend vorschlagen
  if (v.gaeste && v.gaeste > 0) {
    k.bestellung.gaeste = v.gaeste;
    const d = groesseFuerGaeste(v.gaeste, flaecheJePortion(kosten.daten.einstellungen.portionFlaeche, 'normal'), formFlaeche(k.form));
    const vorlageEtage = k.etagen[k.etagen.length - 1];
    k.etagen = d.map((durchmesser, i) => ({ ...kopie(k.etagen[i] ?? vorlageEtage), durchmesser }));
  }
  k.streusel = { ...k.streusel, typ: archiv.streusel.some((s) => s.id === v.streusel) ? v.streusel : 'keine' };
  k.topper = v.topper.filter((t) => archiv.topper.some((x) => x.id === t.typ)).slice(0, 6).map((t, i) => {
    const e = finde(archiv.topper, t.typ);
    return neuerTopper({ typ: t.typ, anzahl: t.anzahl, farbe: e.standardFarbe, anordnung: e.start?.anordnung ?? 'verstreut', ...(e.start?.anordnung === 'frei' ? { x: [0, -0.5, 0.5, -0.3, 0.3, 0][i], y: -0.2 } : {}) });
  });
  k.symbole = v.symbole.filter((s) => archiv.symbole.some((x) => x.id === s.symbol)).slice(0, 8).map((s, i) =>
    neuesSymbol({ symbol: s.symbol, farbe: hex(s.farbe, '#e85b9a'), ort: s.ort, anzahl: s.ort === 'seite' ? s.anzahl : 1, groesse: s.ort === 'seite' ? 3 : 4.5, hoehe: 0.5, winkel: i * 20, x: s.ort === 'seite' ? 0 : -0.4 + i * 0.3, y: 0.2 }),
  );
  let stehend = 0;
  k.schrift = v.schrift.filter((s) => s.text.trim()).slice(0, 5).map((s) => {
    const basis = { text: s.text.slice(0, 40), ort: s.ort, farbe: hex(s.farbe, '#643d22') };
    if (s.ort === 'stehend') return neueSchrift({ ...basis, schrift: 'fredoka', groesse: 5, x: 0.45 - stehend++ * 0.5, versatz: -0.1 });
    if (s.ort === 'stecker') return neueSchrift({ ...basis, schrift: 'greatVibes', groesse: 2.2, versatz: -0.55 });
    if (s.ort === 'seite') return neueSchrift({ ...basis, schrift: 'pacifico', groesse: 2 });
    return neueSchrift({ ...basis, schrift: 'dancingScript', groesse: 1.7, versatz: 0.5, schild: s.schild ? 'geschweift' : 'kein', schildFarbe: '#f2a8c0' });
  });
  if (v.druckmotiv && motivGalerie.some((m) => m.id === v.druckmotiv)) {
    const mitText = k.schrift.some((x) => x.ort === 'oben' || x.ort === 'stehend');
    k.aufleger = { ...keinAufleger(), aktiv: true, galerie: v.druckmotiv, bild: galerieBild(v.druckmotiv), form: v.druckForm, groesse: mitText ? 0.55 : 0.75, x: mitText ? -0.2 : 0, y: mitText ? -0.25 : 0, rand: v.druckForm !== 'ohne', band: v.seitenband ? 0.6 : 0 };
    // Schild und Zahlen neben den Druck rücken
    for (const x of k.schrift) {
      if (x.ort === 'oben') x.versatz = 0.75;
      if (x.ort === 'stehend') x.x = 0.62;
    }
  } else if (!vorlage?.konfig.aufleger.aktiv) {
    k.aufleger = keinAufleger();
  }
  k.allergien = v.allergien.filter((a) => kosten.daten.einstellungen.allergieOptionen.some((o) => o.id === a && o.aktiv));
  k.seed = Math.floor(Math.random() * 9000) + 1;
  return bereinige(k);
}

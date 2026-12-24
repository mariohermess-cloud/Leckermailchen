import { archiv, finde } from '../archiv';
import { lieferText } from '../modell/entfernung';
import { linkOhneFoto, teilenLink } from '../modell/link';
import { galerieMotiv } from '../archiv/galerieBilder';
import { berechne, euro } from '../kosten/rechner';
import { kosten } from '../kosten/speicher';
import type { KuchenKonfig } from '../modell/typen';

const name = (liste: ReadonlyArray<{ id: string; name: string }>, id: string) => liste.find((e) => e.id === id)?.name ?? id;
const farbe = (hex: string) => archiv.farben.find((f) => f.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex;

/** Lesbare Zusammenfassung der Torte für eine Anfrage-E-Mail. */
export function zusammenfassung(k: KuchenKonfig): string {
  const z: string[] = [];
  const rezepte = kosten.daten.rezepte;
  z.push(`Form: ${finde(archiv.formen, k.form).name}${k.thema ? ` (Vorlage: ${name(archiv.themen, k.thema)})` : ''}`);
  k.etagen.forEach((e, i) => {
    const teile = [
      `Ø ${e.durchmesser} cm, ${e.hoehe} cm hoch`,
      `${name(archiv.ueberzuege, e.ueberzug)} ${farbe(e.farbe)}`,
      `Teig: ${name(rezepte, e.teig)}`,
      `Füllung: ${e.fuellung === 'keine' ? 'ohne' : name(rezepte, e.fuellung)}`,
    ];
    if (e.drip.aktiv) teile.push(`Drip ${farbe(e.drip.farbe)}`);
    if (e.borduereUnten.typ !== 'keine') teile.push(`Bordüre unten: ${name(archiv.bordueren, e.borduereUnten.typ)} ${farbe(e.borduereUnten.farbe)}`);
    if (e.borduereOben.typ !== 'keine') teile.push(`Bordüre oben: ${name(archiv.bordueren, e.borduereOben.typ)} ${farbe(e.borduereOben.farbe)}`);
    z.push(`${k.etagen.length > 1 ? `Etage ${i + 1}` : 'Torte'}: ${teile.join(' · ')}`);
  });
  for (const s of k.schrift) if (s.text.trim()) z.push(`Schrift: „${s.text}“ (${name(archiv.schriften, s.schrift)}, ${farbe(s.farbe)}, ${s.ort})`);
  if (k.aufleger.aktiv) {
    const m = k.aufleger.katalog ? kosten.daten.katalog.find((x) => x.id === k.aufleger.katalog) : null;
    const g = galerieMotiv(k.aufleger.galerie);
    const motiv = g ? `Galeriemotiv „${g.name}“ (${g.id})` : m ? `Katalogmotiv „${m.name}“` : k.aufleger.bild ? 'eigenes Foto (bitte an diese E-Mail anhängen)' : `Motiv „${name(archiv.auflegerMotive, k.aufleger.motiv)}“`;
    const formen = { rund: 'rund', rechteck: 'rechteckig', ganz: 'ganze Oberseite', ohne: 'oben frei' };
    z.push(`Essbarer Druck: ${motiv} · oben: ${formen[k.aufleger.form]}${k.aufleger.band > 0 ? ` · Seitenband ${Math.round(k.aufleger.band * 100)} % der Höhe` : ''}`);
  }
  for (const s of k.symbole) z.push(`Motiv: ${name(archiv.symbole, s.symbol)} ${farbe(s.farbe)}${s.ort === 'seite' && s.anzahl > 1 ? ` × ${s.anzahl}` : ''}`);
  for (const t of k.topper) z.push(`Deko: ${t.anzahl} × ${name(archiv.topper, t.typ)}`);
  if (k.streusel.typ !== 'keine') z.push(`Streusel: ${name(archiv.streusel, k.streusel.typ)}`);
  z.push(`Platte: ${name(archiv.platten, k.platte.typ)}`);
  if (k.allergien.length) {
    const namen = k.allergien.map((id) => kosten.daten.einstellungen.allergieOptionen.find((o) => o.id === id)?.name ?? id);
    z.push(`Allergien & Ernährung: ${namen.join(', ')}`);
  }
  const b = k.bestellung;
  if (b.gaeste) z.push(`Gäste: ${b.gaeste}${b.portion === 'klein' ? ' (kleine Stücke)' : ''}`);
  z.push(b.lieferung ? `Übergabe: ${lieferText(b)}${b.aufbau ? ', mit Aufbau vor Ort' : ''}` : 'Übergabe: Abholung');
  const kalk = berechne(k, kosten.daten);
  const extras = [kalk.eilProzent ? `${kalk.eilProzent} % Eilzuschlag` : '', kalk.lieferung ? 'Lieferung' : '', kalk.aufbau ? 'Aufbau' : ''].filter(Boolean);
  z.push(`Richtpreis: ca. ${euro(kalk.preis)} für ca. ${kalk.portionen} Stück${extras.length ? ` (inkl. ${extras.join(', ')})` : ''}`);
  return z.join('\n');
}

/** Fertiger Text der Anfrage mit Beschreibung, Termin, Wunsch und Link. */
async function anfrageText(k: KuchenKonfig, wunsch: string): Promise<string> {
  const datum = k.bestellung.termin;
  return [
    'Hallo Leckermailchen-Team,',
    '',
    'ich möchte gerne folgende Torte anfragen:',
    '',
    zusammenfassung(k),
    '',
    datum ? `Gewünschter Termin: ${new Date(datum).toLocaleDateString('de-DE')}` : '',
    wunsch.trim() ? `Mein Wunsch / weitere Details:\n${wunsch.trim()}` : '',
    '',
    `Link zu meiner Torte: ${await teilenLink(k)}`,
    linkOhneFoto(k) ? '(Mein eigenes Foto schicke ich mit.)' : '',
    '',
    'Viele Grüße',
  ]
    .filter((x, i, arr) => x !== '' || arr[i - 1] !== '')
    .join('\n');
}

/** Legt die Anfrage in die Zwischenablage; false, wenn der Browser das nicht erlaubt. */
export async function anfrageKopieren(k: KuchenKonfig, wunsch: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(await anfrageText(k, wunsch));
    return true;
  } catch {
    return false;
  }
}

/** Öffnet das E-Mail-Programm mit einer vorausgefüllten Anfrage. */
export async function anfrageSenden(k: KuchenKonfig, wunsch: string): Promise<void> {
  const an = kosten.daten.einstellungen.anfrageEmail.trim();
  if (!an) return;
  const text = await anfrageText(k, wunsch);
  location.href = `mailto:${an}?subject=${encodeURIComponent('Tortenanfrage')}&body=${encodeURIComponent(text)}`;
}

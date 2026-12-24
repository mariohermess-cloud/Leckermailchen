import { jsPDF } from 'jspdf';
import { berechne, euro } from '../kosten/rechner';
import { kosten } from '../kosten/speicher';
import type { Einheit } from '../kosten/typen';
import { lieferText } from '../modell/entfernung';
import type { KuchenKonfig } from '../modell/typen';
import { zusammenfassung } from '../ui/anfrage';
import { pdfText } from './pdfText';

/**
 * Backzettel (A4 hoch) für die Backstube: Termin, Übergabe, Allergien, Ansicht der Torte,
 * Beschreibung, Rezepte mit hochgerechneten Mengen, Einkaufsliste, Arbeitsschritte mit Zeiten, Kalkulation.
 */

const RAND = 14;
const BREITE = 210 - 2 * RAND;

function menge(wert: number, einheit: Einheit): string {
  const stellen = einheit === 'stk' ? (wert < 10 ? 1 : 0) : wert < 10 ? 1 : 0;
  const zahl = wert.toLocaleString('de-DE', { maximumFractionDigits: stellen });
  return `${zahl} ${einheit === 'stk' ? 'Stk' : einheit}`;
}

function datum(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return 'noch offen';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function backzettel(k: KuchenKonfig, ansicht: string | null, titel: string): jsPDF {
  const daten = kosten.daten;
  const kalk = berechne(k, daten);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let y = RAND;

  const platz = (hoehe: number) => {
    if (y + hoehe > 297 - RAND) {
      pdf.addPage();
      y = RAND;
    }
  };
  const text = (inhalt: string, groesse = 10, stil: 'normal' | 'bold' = 'normal', breite = BREITE, x = RAND) => {
    pdf.setFont('helvetica', stil);
    pdf.setFontSize(groesse);
    const zeilen = pdf.splitTextToSize(pdfText(inhalt), breite) as string[];
    const zeilenHoehe = groesse * 0.42;
    for (const z of zeilen) {
      platz(zeilenHoehe);
      pdf.text(z, x, y + zeilenHoehe * 0.8);
      y += zeilenHoehe;
    }
  };
  const ueberschrift = (inhalt: string) => {
    y += 3;
    platz(12);
    pdf.setDrawColor(200);
    pdf.line(RAND, y, RAND + BREITE, y);
    y += 2;
    pdf.setTextColor(150, 50, 85);
    text(inhalt, 12, 'bold');
    pdf.setTextColor(30);
    y += 1;
  };
  /** zweispaltige Zeile: links Text, rechts Wert */
  const paar = (links: string, rechts: string, stil: 'normal' | 'bold' = 'normal', einzug = 0) => {
    pdf.setFont('helvetica', stil);
    pdf.setFontSize(9.5);
    const zeilen = pdf.splitTextToSize(pdfText(links), BREITE - 40 - einzug) as string[];
    platz(zeilen.length * 4.1);
    zeilen.forEach((z, i) => pdf.text(z, RAND + einzug, y + 3.2 + i * 4.1));
    pdf.text(pdfText(rechts), RAND + BREITE, y + 3.2, { align: 'right' });
    y += zeilen.length * 4.1;
  };

  // Kopf
  pdf.setTextColor(30);
  text('Backzettel', 20, 'bold');
  pdf.setTextColor(110);
  text(`${titel} · erstellt am ${new Date().toLocaleDateString('de-DE')}`, 9);
  pdf.setTextColor(30);
  y += 3;

  const kopfY = y;
  const bildB = 68;
  if (ansicht) {
    try {
      const props = pdf.getImageProperties(ansicht);
      const bildH = (bildB * props.height) / props.width;
      pdf.addImage(ansicht, 'PNG', RAND + BREITE - bildB, kopfY, bildB, bildH, undefined, 'FAST');
      pdf.setDrawColor(220);
      pdf.rect(RAND + BREITE - bildB, kopfY, bildB, bildH);
    } catch {
      /* ohne Ansicht weiter */
    }
  }
  const textBreite = ansicht ? BREITE - bildB - 6 : BREITE;
  const b = k.bestellung;
  text(`Termin: ${datum(b.termin)}`, 11, 'bold', textBreite);
  text(b.lieferung ? `Übergabe: ${lieferText(b)}${b.aufbau ? ', mit Aufbau vor Ort' : ''}` : 'Übergabe: Abholung', 10, 'normal', textBreite);
  text(`Portionen: ca. ${kalk.portionen} ${b.portion === 'klein' ? 'kleine ' : ''}Stück${b.gaeste ? ` (bestellt für ${b.gaeste} Gäste)` : ''}`, 10, 'normal', textBreite);
  if (k.allergien.length) {
    const namen = k.allergien.map((id) => daten.einstellungen.allergieOptionen.find((o) => o.id === id)?.name ?? id);
    y += 1;
    pdf.setTextColor(180, 30, 30);
    text(`ALLERGIEN/ERNÄHRUNG: ${namen.join(', ')} – getrennt arbeiten, Ersatzzutaten verwenden!`, 10.5, 'bold', textBreite);
    pdf.setTextColor(30);
  }
  y += 2;
  text('Beschreibung', 10, 'bold', textBreite);
  for (const zeile of zusammenfassung(k).split('\n').filter((z) => !z.startsWith('Richtpreis'))) text(`• ${zeile}`, 9, 'normal', textBreite);
  if (ansicht) y = Math.max(y, kopfY + 75);

  // Rezepte mit Mengen
  ueberschrift('Rezepte & Mengen');
  for (const p of kalk.posten) {
    if (!p.positionen?.length) continue;
    platz(10);
    paar(`${p.gruppe} · ${p.text}`, '', 'bold');
    for (const pos of p.positionen) paar(pos.name, menge(pos.menge, pos.einheit), 'normal', 5);
    y += 1.5;
  }

  // Einkaufsliste
  ueberschrift('Einkaufsliste (gesamt)');
  for (const v of [...kalk.zutaten].sort((x, z) => x.zutat.kategorie.localeCompare(z.zutat.kategorie, 'de') || x.zutat.name.localeCompare(z.zutat.name, 'de'))) {
    paar(`[ ] ${v.zutat.name} (${v.zutat.kategorie})`, menge(v.menge, v.zutat.einheit));
  }

  // Arbeitsschritte
  ueberschrift('Arbeitsschritte & Zeit');
  for (const p of kalk.posten) if (p.minuten > 0) paar(`[ ] ${p.gruppe} · ${p.text}`, `${Math.round(p.minuten)} min`);
  paar('Gesamt', `${(kalk.minuten / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 })} h`, 'bold');

  // Kalkulation
  ueberschrift('Kalkulation');
  paar('Zutaten & Zubehör', euro(kalk.zutatenSumme));
  paar('Arbeitszeit', euro(kalk.arbeit));
  paar(`Aufschlag ${daten.einstellungen.aufschlag} %`, euro(kalk.aufschlag));
  if (kalk.eilzuschlag) paar(`Eilzuschlag ${kalk.eilProzent} %`, euro(kalk.eilzuschlag));
  if (kalk.lieferung) paar('Lieferung', euro(kalk.lieferung));
  if (kalk.aufbau) paar('Aufbau vor Ort', euro(kalk.aufbau));
  paar(`MwSt. ${daten.einstellungen.mwst} %`, euro(kalk.mwst));
  paar('Verkaufspreis', euro(kalk.preis), 'bold');

  if (kalk.hinweise.length) {
    ueberschrift('Hinweise');
    for (const h of kalk.hinweise) text(`! ${h}`, 9.5);
  }
  if (k.aufleger.aktiv && k.aufleger.bild && !k.aufleger.galerie && !k.aufleger.katalog) {
    y += 2;
    text('Eigenes Kundenfoto: bitte aus der Kunden-E-Mail verwenden.', 9.5, 'bold');
  }

  // Seitenzahlen
  const seiten = pdf.getNumberOfPages();
  for (let i = 1; i <= seiten; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(140);
    pdf.text(`Seite ${i}/${seiten}`, 210 - RAND, 297 - 7, { align: 'right' });
  }
  return pdf;
}

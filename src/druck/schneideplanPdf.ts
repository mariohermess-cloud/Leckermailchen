import { jsPDF } from 'jspdf';
import type { EtagenPlan } from '../modell/schneideplan';
import { pdfText } from './pdfText';

/** Schneideplan auf A4 zum Mitgeben. */
export function schneideplanPdf(plaene: EtagenPlan[], hinweise: string[]): jsPDF {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const RAND = 16;
  const BREITE = 210 - 2 * RAND;
  let y = RAND;
  const text = (inhalt: string, groesse: number, x = RAND, breite = BREITE, stil: 'normal' | 'bold' = 'normal') => {
    pdf.setFont('helvetica', stil).setFontSize(groesse);
    const zeilen = pdf.splitTextToSize(pdfText(inhalt), breite) as string[];
    pdf.text(zeilen, x, y + groesse * 0.35);
    y += zeilen.length * groesse * 0.42;
  };
  text('So schneidest du deine Torte an', 20, RAND, BREITE, 'bold');
  text(`${plaene.reduce((s, p) => s + p.stuecke, 0)} gleich große Stücke`, 12);
  y += 6;
  const feld = 72;
  const groesste = Math.max(...plaene.map((p) => p.durchmesser));
  for (const p of plaene) {
    if (y + feld > 297 - RAND) {
      pdf.addPage();
      y = RAND;
    }
    const s = feld / Math.max(groesste, 1);
    const mx = RAND + feld / 2;
    const my = y + feld / 2;
    pdf.setDrawColor(53, 25, 58).setLineWidth(0.6);
    p.umriss.forEach(([x1, y1], i) => {
      const [x2, y2] = p.umriss[(i + 1) % p.umriss.length];
      pdf.line(mx + x1 * s, my + y1 * s, mx + x2 * s, my + y2 * s);
    });
    pdf.setDrawColor(11, 111, 96).setLineWidth(0.4);
    for (const r of p.kreise) pdf.circle(mx, my, r * s);
    for (const [[x1, y1], [x2, y2]] of p.linien) pdf.line(mx + x1 * s, my + y1 * s, mx + x2 * s, my + y2 * s);
    const oben = y;
    y += 8;
    text(plaene.length > 1 ? `Etage ${p.etage}: ${p.stuecke} Stücke` : `${p.stuecke} Stücke`, 14, RAND + feld + 10, BREITE - feld - 10, 'bold');
    text(`Größe ${p.durchmesser} cm`, 10, RAND + feld + 10, BREITE - feld - 10);
    y += 2;
    text(p.anleitung, 11, RAND + feld + 10, BREITE - feld - 10);
    y = oben + feld + 8;
  }
  if (y + 50 > 297 - RAND) {
    pdf.addPage();
    y = RAND;
  }
  text('Gut zu wissen', 14, RAND, BREITE, 'bold');
  y += 2;
  for (const hinweis of hinweise) {
    text(`- ${hinweis}`, 11);
    y += 1.5;
  }
  return pdf;
}

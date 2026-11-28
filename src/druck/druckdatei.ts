import { jsPDF } from 'jspdf';
import { archiv, finde } from '../archiv';
import type { KuchenKonfig } from '../modell/typen';
import { tierSurfaces } from '../render/cakeBuilder';
import { bandMasse, druckForm } from '../render/photoTopper';
import { pdfText } from './pdfText';

/**
 * Druckdatei für Esspapier: Aufleger und Seitenbänder in Originalgröße (mm-genau),
 * platzsparend auf A4 quer verteilt. Teile, die nicht auf A4 passen, bekommen eine eigene größere Seite.
 */

const PX_JE_MM = 10; // ≈ 254 dpi
const RAND = 8; // Seitenrand mm
const KOPF = 9; // Kopfzeile mm
const ABSTAND = 6; // Abstand zwischen Teilen mm
const BESCHRIFTUNG = 5; // Platz für die Beschriftung unter einem Teil mm
const UEBERLAPPUNG = 5; // Überlappung der Seitenband-Teile mm
const A4 = { b: 297, h: 210 };
const A3 = { b: 420, h: 297 };

interface Teil {
  /** Breite × Höhe in mm */
  b: number;
  h: number;
  name: string;
  zeichne: (ctx: CanvasRenderingContext2D, pxB: number, pxH: number) => void;
}

function bildLaden(quelle: string): Promise<HTMLImageElement> {
  return new Promise((ok, fehler) => {
    const bild = new Image();
    bild.crossOrigin = 'anonymous';
    bild.onload = () => ok(bild);
    bild.onerror = () => fehler(new Error('Bild konnte nicht geladen werden'));
    bild.src = quelle;
  });
}

/** Bild des Drucks: eigenes Foto, Galerie-/Katalogmotiv oder gezeichnetes Beispielmotiv. */
async function druckBild(k: KuchenKonfig): Promise<CanvasImageSource & { width: number; height: number }> {
  if (k.aufleger.bild) return bildLaden(k.aufleger.bild);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  finde(archiv.auflegerMotive, k.aufleger.motiv).zeichne(canvas.getContext('2d')!, 2048);
  return canvas;
}

/** Bild wie `object-fit: cover` in ein Rechteck zeichnen (gleiches Verhalten wie in der 3D-Vorschau). */
function cover(ctx: CanvasRenderingContext2D, bild: CanvasImageSource & { width: number; height: number }, x: number, y: number, b: number, h: number): void {
  const k = Math.max(b / bild.width, h / bild.height);
  const sb = b / k;
  const sh = h / k;
  ctx.drawImage(bild, (bild.width - sb) / 2, (bild.height - sh) / 2, sb, sh, x, y, b, h);
}

const cm = (mm: number) => (mm / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 });

export async function druckdatei(k: KuchenKonfig, titel: string): Promise<{ pdf: jsPDF; hinweise: string[] } | null> {
  const a = k.aufleger;
  if (!a.aktiv || (a.form === 'ohne' && a.band <= 0)) return null;
  const bild = await druckBild(k);
  const aspect = bild.width / Math.max(1, bild.height);
  const flaechen = tierSurfaces(k);
  const oben = flaechen[flaechen.length - 1];
  const teile: Teil[] = [];
  const hinweise: string[] = [];

  if (a.form !== 'ohne') {
    const { outline, centre, w, d } = druckForm(a, oben.outline, oben.fillet, aspect);
    teile.push({
      b: 2 * w * 10,
      h: 2 * d * 10,
      name: `Aufleger oben · ${cm(2 * w * 10)} × ${cm(2 * d * 10)} cm`,
      zeichne: (ctx, pxB, pxH) => {
        const s = pxB / (2 * w);
        ctx.beginPath();
        for (let i = 0; i < outline.n; i++) ctx.lineTo((outline.px[i] - centre.x + w) * s, (outline.pz[i] - centre.z + d) * s);
        ctx.closePath();
        ctx.save();
        ctx.clip();
        cover(ctx, bild, 0, 0, pxB, pxH);
        ctx.restore();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#b8b8b8';
        ctx.stroke();
      },
    });
  }

  if (a.band > 0) {
    const nutzbar = A4.b - 2 * RAND;
    flaechen.forEach((flaeche, i) => {
      const { hoehe, laenge, wiederholungen } = bandMasse(a, flaeche, aspect);
      const L = laenge * 10;
      const H = hoehe * 10;
      const kachel = L / wiederholungen;
      const anzahl = Math.max(1, Math.ceil(L / (nutzbar - UEBERLAPPUNG)));
      const stueck = L / anzahl;
      for (let t = 0; t < anzahl; t++) {
        const start = t * stueck;
        const laengeTeil = stueck + (anzahl > 1 ? UEBERLAPPUNG : 0);
        teile.push({
          b: laengeTeil,
          h: H,
          name: `Seitenband${flaechen.length > 1 ? ` Etage ${i + 1}` : ''}${anzahl > 1 ? `, Teil ${t + 1}/${anzahl}` : ''} · ${cm(laengeTeil)} × ${cm(H)} cm`,
          zeichne: (ctx, pxB, pxH) => {
            const s = pxB / laengeTeil;
            for (let n = Math.floor(start / kachel); n * kachel < start + laengeTeil; n++) {
              cover(ctx, bild, (n * kachel - start) * s, 0, kachel * s, pxH);
            }
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#b8b8b8';
            ctx.strokeRect(1, 1, pxB - 2, pxH - 2);
          },
        });
      }
      if (anzahl > 1) hinweise.push(`Seitenband${flaechen.length > 1 ? ` Etage ${i + 1}` : ''}: ${anzahl} Teile mit je ${UEBERLAPPUNG} mm Überlappung, Gesamtlänge ${cm(L)} cm.`);
    });
  }

  // Seiten belegen: Reihen von links nach rechts, größte Teile zuerst
  teile.sort((x, y) => y.h - x.h);
  let pdf: jsPDF | null = null;
  let seite = A4;
  let x = RAND;
  let y = RAND + KOPF;
  let reihe = 0;
  const kopf = (pdf: jsPDF, format: { b: number; h: number }) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(90);
    pdf.text(pdfText(`Leckermailchen – Druckdatei · ${titel} · In Originalgröße (100 %) drucken, nicht „an Seite anpassen“.`), RAND, RAND + 3);
    if (format !== A4) pdf.text(pdfText(format === A3 ? 'Diese Seite: A3' : `Diese Seite: ${cm(format.b * 10)} × ${cm(format.h * 10)} cm`), RAND, RAND + 7);
  };
  const neueSeite = (format: { b: number; h: number }): jsPDF => {
    const lage = format.b >= format.h ? 'landscape' : 'portrait';
    if (!pdf) pdf = new jsPDF({ orientation: lage, unit: 'mm', format: [format.b, format.h], compress: true });
    else pdf.addPage([format.b, format.h], lage);
    seite = format;
    x = RAND;
    y = RAND + KOPF;
    reihe = 0;
    kopf(pdf, format);
    return pdf;
  };

  let offen = false;
  for (const teil of teile) {
    const passtA4 = teil.b <= A4.b - 2 * RAND && teil.h + BESCHRIFTUNG <= A4.h - 2 * RAND - KOPF;
    if (!passtA4) {
      const passtA3 = teil.b <= A3.b - 2 * RAND && teil.h + BESCHRIFTUNG <= A3.h - 2 * RAND - KOPF;
      const format = passtA3 ? A3 : { b: teil.b + 2 * RAND, h: teil.h + BESCHRIFTUNG + 2 * RAND + KOPF };
      hinweise.push(`„${teil.name}“ ist größer als ein A4-Bogen und steht auf einer eigenen Seite (${passtA3 ? 'A3' : 'Sondergröße'}).`);
      neueSeite(format);
      offen = false;
    } else {
      if (!offen || seite !== A4) {
        neueSeite(A4);
        offen = true;
      }
      if (x + teil.b > seite.b - RAND) {
        x = RAND;
        y += reihe + BESCHRIFTUNG + ABSTAND;
        reihe = 0;
      }
      if (y + teil.h + BESCHRIFTUNG > seite.h - RAND) neueSeite(A4);
    }
    const doc: jsPDF = pdf ?? neueSeite(A4);
    const pxB = Math.max(1, Math.round(teil.b * PX_JE_MM));
    const pxH = Math.max(1, Math.round(teil.h * PX_JE_MM));
    const canvas = document.createElement('canvas');
    canvas.width = pxB;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pxB, pxH);
    teil.zeichne(ctx, pxB, pxH);
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', x, y, teil.b, teil.h, undefined, 'FAST');
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text(pdfText(teil.name), x, y + teil.h + 3.5);
    x += teil.b + ABSTAND;
    reihe = Math.max(reihe, teil.h);
    if (!passtA4) offen = false;
  }
  return pdf ? { pdf, hinweise } : null;
}

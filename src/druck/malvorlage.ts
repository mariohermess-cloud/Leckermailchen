import { jsPDF } from 'jspdf';
import { pdfText } from './pdfText';

/** Malvorlage (A4) für eine Kinderzeichnung; der Rahmen hat dieselbe Form wie der Druck auf der Torte. */
export function malvorlage(rund: boolean): jsPDF {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const mitte = (text: string, y: number, groesse: number, stil: 'normal' | 'bold' = 'normal') => pdf.setFont('helvetica', stil).setFontSize(groesse).text(pdfText(text), 105, y, { align: 'center' });
  pdf.setTextColor(53, 25, 58);
  mitte('Male dein Bild für die Torte', 24, 22, 'bold');
  mitte('Nimm kräftige Filzstifte. Alles innerhalb der Linie kommt auf die Torte.', 33, 11);
  pdf.setDrawColor(11, 111, 96).setLineWidth(1.2);
  if (rund) pdf.circle(105, 138, 90);
  else pdf.roundedRect(15, 68, 180, 135, 6, 6);
  mitte('Für die Großen', 246, 13, 'bold');
  mitte('1. Bild bei Tageslicht gerade von oben fotografieren, ohne Schatten.', 254, 11);
  mitte('2. Im Konfigurator unter „Bild als essbarer Druck“ auf „Zeichnung fotografieren“ tippen.', 261, 11);
  mitte('3. Das Foto so schieben, dass die Linie außerhalb liegt. Fertig.', 268, 11);
  return pdf;
}

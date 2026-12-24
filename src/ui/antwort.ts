import type { Anfrage } from '../ki/anfragen';
import { euro } from '../kosten/rechner';
import type { Einstellungen } from '../kosten/typen';
import { datumText } from '../modell/kalender';

/** Antwortmails der Backstube auf eine Anfrage. */

export function anzahlung(preis: number, prozent: number): number {
  return Math.round(preis * Math.min(100, Math.max(0, prozent))) / 100;
}

/** Zahlungslink mit eingesetztem Betrag (Punkt als Dezimalzeichen, z. B. 45.50). */
export function zahlLink(vorlage: string, betrag: number): string {
  const link = vorlage.trim().replaceAll('{betrag}', betrag.toFixed(2));
  return /^https:\/\//.test(link) ? link : '';
}

const was = (a: Anfrage) => (a.art === 'probierbox' ? 'deine Probierbox' : 'deine Torte');

export function zusageText(a: Anfrage, preis: number, e: Einstellungen): string {
  const an = a.art === 'torte' ? anzahlung(preis, e.anzahlungProzent) : 0;
  const link = an > 0 ? zahlLink(e.zahlLink, an) : '';
  return [
    `Hallo ${a.name},`,
    `gute Nachrichten: Wir machen ${was(a)} für ${datumText(a.termin, true)}. Deine Nummer ist ${a.id}.`,
    `Preis: ${euro(preis)} inkl. MwSt.`,
    an > 0 ? `Bitte zahl ${euro(an)} (${e.anzahlungProzent} %) an, damit der Termin fest für dich reserviert ist. Den Rest von ${euro(preis - an)} zahlst du bei der Übergabe.${link ? `\n${link}` : ''}` : '',
    a.link ? `Deine Torte ansehen, dort findest du unter „Anfrage“ auch den Schneideplan:\n${a.link}` : a.beschreibung,
    'Liebe Grüße\nLeckermailchen',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function absageText(a: Anfrage): string {
  return `Hallo ${a.name},\n\ndanke für deine Anfrage ${a.id}. Leider schaffen wir ${was(a)} für ${datumText(a.termin, true)} nicht.\n\nPasst dir auch ein anderer Tag? Dann schreib uns gern.\n\nLiebe Grüße\nLeckermailchen`;
}

export const mailLink = (an: string, betreff: string, text: string): string => `mailto:${encodeURIComponent(an).replace('%40', '@')}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`;

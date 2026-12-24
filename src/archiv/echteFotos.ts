import type { ArchivEintrag } from '../modell/typen';

const bilder = import.meta.glob<string>('../assets/echt/*.webp', { eager: true, query: '?url', import: 'default' });

/**
 * Fotos wirklich gebackener Torten, die einer Vorlage ähneln.
 * Regeln: keine Namen von Kunden, keine Gesichter, keine Lizenzfiguren. Neues Foto: Datei
 * `src/assets/echt/<Vorlagen-id>.webp` ablegen und hier mit der Motiv-ID aus analyse/kuchen.json eintragen.
 */
const EINTRAEGE: Record<string, Pick<ArchivEintrag, 'quelle'> & { text: string }> = {
  'fruechte-blech': { quelle: ['K038'], text: 'Rechteckige Früchtetorte mit Mandelrand' },
  'schwarz-gold': { quelle: ['K285'], text: 'Schwarze Torte mit goldenem Drip und Macarons' },
  hochzeit: { quelle: ['K288'], text: 'Dreistöckige Hochzeitstorte mit weißen Rosen' },
  'blueten-gold': { quelle: ['K345'], text: 'Weiße Torte mit Rosen, Eukalyptus und goldener 50' },
  'baby-boho': { quelle: ['K159'], text: 'Rosé-beige Torte mit Regenbogen, Wolken und Bär' },
  gluecksklee: { quelle: ['K435'], text: 'Mintgrüne Torte mit Kleeblättern und Marienkäfern' },
  'vintage-herz': { quelle: ['K088'], text: 'Apricotfarbene Herztorte im Vintage-Stil' },
};

export function echtesFoto(thema: string | null): { bild: string; text: string } | null {
  const e = thema ? EINTRAEGE[thema] : undefined;
  const bild = bilder[`../assets/echt/${thema}.webp`];
  return e && bild ? { bild, text: e.text } : null;
}

/** Freigestellte Fotos echter Torten für die Startseite; `vorlage` = ähnlichste Vorlage im Konfigurator. */
export interface EchteTorte {
  /** Motiv-ID aus analyse/kuchen.json */
  id: string;
  /** Bildmaße in Pixeln */
  b: number;
  h: number;
  name: string;
  alt: string;
  vorlage: string | null;
  gross?: boolean;
}

const bilder = import.meta.glob<string>('../assets/torten/*.webp', { eager: true, query: '?url', import: 'default' });
export const tortenBild = (id: string): string => bilder[`../assets/torten/${id}.webp`];

const vorlagen = import.meta.glob<string>('../assets/vorlagen/*.webp', { eager: true, query: '?url', import: 'default' });
/** Vorschaubild einer Vorlage aus der 3D-Ansicht (leer, wenn noch keines erzeugt wurde). */
export const vorlagenBild = (id: string): string => vorlagen[`../assets/vorlagen/${id}.webp`] ?? '';

export const echteTorten: EchteTorte[] = [
  { id: 'K288', b: 551, h: 586, name: 'Drei Etagen mit weißen Rosen', alt: 'Dreistöckige cremeweiße Hochzeitstorte mit weißen Rosen, grünen Blättern und Blattgold', vorlage: 'hochzeit', gross: true },
  { id: 'K081', b: 573, h: 573, name: 'Mousse au Chocolat mit Beeren', alt: 'Sahnetorte mit Schokoraspeln am Rand und Erdbeeren, Brombeeren und Himbeeren obenauf', vorlage: 'schoko-beeren', gross: true },
  { id: 'K285', b: 638, h: 566, name: 'Black & Gold zum 18.', alt: 'Schwarze Torte mit goldenem Drip, goldenen Macarons und einer goldenen 18', vorlage: 'schwarz-gold' },
  { id: 'K345', b: 453, h: 569, name: 'Weiß mit Rosen zum 50.', alt: 'Weiße Torte mit cremeweißen Rosen, Eukalyptus und goldener 50', vorlage: 'blueten-gold' },
  { id: 'K435', b: 682, h: 570, name: 'Glücksklee mit Marienkäfern', alt: 'Hellgrüne Torte mit Kleeblättern und Marienkäfern aus Fondant', vorlage: 'gluecksklee' },
  { id: 'K388', b: 616, h: 527, name: 'Beerentorte mit Mandelrand', alt: 'Runde Torte, dicht belegt mit roten Beeren, Rand aus Mandelblättchen', vorlage: 'fruechte-blech' },
  { id: 'K250', b: 563, h: 575, name: 'Buttercremeblüten in Flieder', alt: 'Fliederfarbene Torte mit gespritzten Buttercremeblüten und Schmetterlingen', vorlage: null, gross: true },
  { id: 'K045', b: 464, h: 575, name: 'Unterwasserwelt zum 5.', alt: 'Türkise Torte mit modellierten Flossen, Muscheln und einer roten 5', vorlage: null, gross: true },
];

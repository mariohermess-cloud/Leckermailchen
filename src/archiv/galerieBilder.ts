import { motivGalerie, type GalerieMotiv } from './motivgalerie';

const klein = import.meta.glob('../assets/motive-klein/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Kleines Vorschaubild (wird mit der App ausgeliefert). */
export function galerieVorschau(id: string): string {
  return klein[`../assets/motive-klein/${id}.jpg`] ?? '';
}

/**
 * Bild in Druckqualität (1024 px) für die 3D-Vorschau. Die Einzeldatei-Version
 * (Artifact) enthält nur die Vorschaubilder und verwendet diese.
 */
export function galerieBild(id: string): string {
  return import.meta.env.MODE === 'einzeldatei' ? galerieVorschau(id) : `${import.meta.env.BASE_URL}motive/${id}.jpg`;
}

export function galerieMotiv(id: string | null): GalerieMotiv | undefined {
  return id ? motivGalerie.find((m) => m.id === id) : undefined;
}

export { motivGalerie };

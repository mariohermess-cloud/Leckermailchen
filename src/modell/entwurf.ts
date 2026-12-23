import { bereinige } from './konfig';
import type { KuchenKonfig } from './typen';

/** Merkt sich die angefangene Torte in diesem Browser (ohne eigenes Foto, das bleibt nur im Speicher). */
const SCHLUESSEL = 'leckermailchen.entwurf.v1';
let warte = 0;

export function entwurfSichern(k: KuchenKonfig): void {
  window.clearTimeout(warte);
  warte = window.setTimeout(() => {
    try {
      const eigenes = k.aufleger.bild !== null && !k.aufleger.galerie && !k.aufleger.katalog;
      localStorage.setItem(SCHLUESSEL, JSON.stringify(eigenes ? { ...k, aufleger: { ...k.aufleger, bild: null } } : k));
    } catch {
      /* privater Modus oder Speicher voll: dann eben ohne Entwurf */
    }
  }, 500);
}

export function entwurfLesen(): KuchenKonfig | null {
  try {
    const t = localStorage.getItem(SCHLUESSEL);
    return t ? bereinige(JSON.parse(t) as KuchenKonfig) : null;
  } catch {
    return null;
  }
}

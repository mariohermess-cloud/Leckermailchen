import { galerieBild } from '../archiv/galerieBilder';
import { kosten } from '../kosten/speicher';
import { bereinige, kopie } from './konfig';
import type { KuchenKonfig } from './typen';

/**
 * Teilen-Link: die Konfiguration steckt komprimiert im Adress-Anker (#torte=…).
 * Eigene Fotos passen nicht in einen Link und werden weggelassen; Galerie- und
 * Katalogmotive werden über ihre id wiederhergestellt.
 */

const PRAEFIX = '#torte=';

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function ausBase64url(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function strom(bytes: Uint8Array, s: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const antwort = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(s));
  return new Uint8Array(await antwort.arrayBuffer());
}

/** true, wenn das eigene Foto des Kunden nicht im Link enthalten ist */
export function linkOhneFoto(k: KuchenKonfig): boolean {
  return k.aufleger.aktiv && k.aufleger.bild !== null && !k.aufleger.galerie && !k.aufleger.katalog;
}

export async function teilenLink(k: KuchenKonfig): Promise<string> {
  const c = kopie(k);
  c.aufleger.bild = null; // Galerie-/Katalogbilder werden beim Öffnen über die id wiederhergestellt
  const json = new TextEncoder().encode(JSON.stringify(c));
  const daten = typeof CompressionStream !== 'undefined' ? `z${base64url(await strom(json, new CompressionStream('deflate-raw')))}` : `j${base64url(json)}`;
  return `${location.origin}${location.pathname}${PRAEFIX}${daten}`;
}

/** Liest eine Konfiguration aus dem Adress-Anker; null, wenn keine (gültige) enthalten ist. */
export async function ausLink(hash = location.hash): Promise<KuchenKonfig | null> {
  if (!hash.startsWith(PRAEFIX)) return null;
  try {
    const text = hash.slice(PRAEFIX.length);
    const bytes = ausBase64url(text.slice(1));
    const json = text[0] === 'z' ? await strom(bytes, new DecompressionStream('deflate-raw')) : bytes;
    const k = JSON.parse(new TextDecoder().decode(json)) as KuchenKonfig;
    if (k.aufleger?.galerie) k.aufleger.bild = galerieBild(k.aufleger.galerie);
    else if (k.aufleger?.katalog) k.aufleger.bild = kosten.daten.katalog.find((m) => m.id === k.aufleger.katalog)?.bild ?? null;
    return bereinige(k);
  } catch {
    return null;
  }
}

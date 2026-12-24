import type { BorduereKonfig, KuchenKonfig, TopperAnordnung, TopperKonfig } from '../modell/typen';
import { leereKonfig, neueSchrift, neuerTopper } from '../modell/konfig';
import { farbeNachId } from './farben';

/** Farbname aus der Palette oder direkt ein Hexwert */
const f = (farbe: string) => (farbe.startsWith('#') ? farbe : farbeNachId(farbe));

/** Kurzschreibweisen für die Vorlagen. */
export function konfig(teil: Partial<KuchenKonfig>): KuchenKonfig {
  return { ...leereKonfig(), ...teil };
}
export const bord = (typ: string, farbe: string): BorduereKonfig => ({ typ, farbe: f(farbe) });
export const stecker = (farbe: string, teil = {}) =>
  neueSchrift({ text: 'Happy Birthday', schrift: 'greatVibes', ort: 'stecker', farbe: f(farbe), groesse: 2.3, versatz: -0.55, ...teil });
export const schild = (text: string, form: string, schildFarbe: string, teil = {}) =>
  neueSchrift({ text, schrift: 'dancingScript', farbe: f('schoko'), groesse: 1.7, schild: form, schildFarbe: f(schildFarbe), versatz: 0.5, ...teil });
export const zahl = (text: string, farbe: string, teil = {}) =>
  neueSchrift({ text, schrift: 'fredoka', ort: 'stehend', farbe: f(farbe), groesse: 5.5, x: 0.4, versatz: -0.15, ...teil });
/** Deko-Gruppe: Art, Anordnung, Anzahl, Farbe (Name aus der Palette oder Hexwert) */
export const deko = (typ: string, anordnung: TopperAnordnung, anzahl: number, farbe = 'weiss', teil: Partial<TopperKonfig> = {}) =>
  neuerTopper({ typ, anordnung, anzahl, farbe: f(farbe), ...teil });

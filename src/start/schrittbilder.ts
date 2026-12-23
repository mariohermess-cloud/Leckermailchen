/** Standbilder der Animation für Geräte ohne WebGL. */
const b = import.meta.glob<string>('../assets/schritte/*.webp', { eager: true, query: '?url', import: 'default' });
export const schrittBilder = Object.keys(b).sort().map((k) => b[k]);

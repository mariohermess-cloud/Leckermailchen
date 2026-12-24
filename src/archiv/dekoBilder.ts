const bilder = import.meta.glob<string>('../assets/deko/*.webp', { eager: true, query: '?url', import: 'default' });

/** Vorschaubild eines Deko-Stücks, aufgenommen aus der 3D-Ansicht (leer, wenn noch keines erzeugt wurde). */
export const dekoBild = (id: string): string => bilder[`../assets/deko/${id}.webp`] ?? '';

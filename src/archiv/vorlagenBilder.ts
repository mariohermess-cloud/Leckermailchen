const vorlagen = import.meta.glob<string>('../assets/vorlagen/*.webp', { eager: true, query: '?url', import: 'default' });

/** Vorschaubild einer Vorlage, aufgenommen aus der 3D-Ansicht (leer, wenn noch keines erzeugt wurde). */
export const vorlagenBild = (id: string): string => vorlagen[`../assets/vorlagen/${id}.webp`] ?? '';

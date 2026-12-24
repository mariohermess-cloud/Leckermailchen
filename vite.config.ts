import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build`            -> normale Website in dist/
// `npm run build:einzeldatei` -> alles in einer einzigen HTML-Datei (zum Verschicken / als Vorschau)
export default defineConfig(({ mode }) => {
  const einzeldatei = mode === 'einzeldatei';
  return {
    base: './',
    plugins: einzeldatei ? [viteSingleFile()] : [],
    build: {
      outDir: einzeldatei ? 'dist-einzeldatei' : 'dist',
      chunkSizeWarningLimit: 2500,
      // Bilder bleiben eigene Dateien, damit die Galerie und die Deko-Auswahl sie erst bei Bedarf laden
      assetsInlineLimit: einzeldatei ? 100_000_000 : (pfad: string) => (pfad.endsWith('.webp') ? false : undefined),
    },
  };
});

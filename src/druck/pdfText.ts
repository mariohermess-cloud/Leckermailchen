/**
 * Die Standardschriften von PDF kennen nur westeuropäische Zeichen (WinAnsi).
 * Typografische Zeichen, die dort fehlen oder unsicher sind, werden ersetzt.
 */
export function pdfText(text: string): string {
  return text
    .replace(/[„“”]/g, '"')
    .replace(/[‚‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/…/g, '...')
    .replace(/•/g, '-')
    .replace(/✓/g, 'OK')
    .replace(/⚠/g, '!')
    .replace(/[^\x00-\xff€]/g, '');
}

import { dialog } from './dialog';
import { h, knopf, regler } from './elemente';

/**
 * Hellt das Papier einer abfotografierten Zeichnung auf Weiß auf und kräftigt die Farben.
 * Weißpunkt = helle Bereiche des Fotos (90. Perzentil je Farbkanal), damit gelbliches Licht verschwindet.
 */
export function papierWeiss(px: Uint8ClampedArray): void {
  const grenze = [0, 1, 2].map((c) => {
    const zahl = new Uint32Array(256);
    for (let i = c; i < px.length; i += 4) zahl[px[i]]++;
    let rest = (px.length / 4) * 0.1;
    let w = 255;
    while (w > 0 && (rest -= zahl[w]) > 0) w--;
    return Math.max(80, w * 0.96);
  });
  for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) px[i + c] = 255 * Math.min(1, px[i + c] / grenze[c]) ** 1.25;
}

/** Ausschnitt einer Zeichnung wählen: schieben, vergrößern, drehen. Ergebnis ist eine Data-URL (JPEG). */
export async function zeichnungZuschneiden(datei: File, rund: boolean, fertig: (url: string) => void): Promise<void> {
  const bild = await createImageBitmap(datei, { imageOrientation: 'from-image' });
  const B = 1024;
  const H = rund ? B : 768;
  const canvas = h('canvas', { class: 'zuschnitt', width: B, height: H, tabindex: 0, 'aria-label': 'Ausschnitt der Zeichnung, mit dem Finger verschieben' });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  let zoom = 1;
  let winkel = 0;
  let x = 0;
  let y = 0;
  const male = (rahmen: boolean) => {
    const quer = winkel % 180 !== 0;
    const s = Math.max(B / (quer ? bild.height : bild.width), H / (quer ? bild.width : bild.height)) * zoom;
    const b = (quer ? bild.height : bild.width) * s;
    const t = (quer ? bild.width : bild.height) * s;
    x = Math.min((b - B) / 2, Math.max((B - b) / 2, x));
    y = Math.min((t - H) / 2, Math.max((H - t) / 2, y));
    ctx.save();
    ctx.translate(B / 2 + x, H / 2 + y);
    ctx.rotate((winkel * Math.PI) / 180);
    ctx.drawImage(bild, (-bild.width * s) / 2, (-bild.height * s) / 2, bild.width * s, bild.height * s);
    ctx.restore();
    if (!rahmen || !rund) return;
    ctx.fillStyle = 'rgb(53 25 58 / 0.55)';
    ctx.beginPath();
    ctx.rect(0, 0, B, H);
    ctx.arc(B / 2, H / 2, B / 2 - 4, 0, Math.PI * 2, true);
    ctx.fill();
  };
  let letzte: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    letzte = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!letzte) return;
    const f = B / canvas.getBoundingClientRect().width;
    x += (e.clientX - letzte.x) * f;
    y += (e.clientY - letzte.y) * f;
    letzte = { x: e.clientX, y: e.clientY };
    male(true);
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => (letzte = null));
  canvas.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
    if (!d) return;
    e.preventDefault();
    x += d[0];
    y += d[1];
    male(true);
  });
  const huelle = dialog(
    'Zeichnung zuschneiden',
    h('p', {}, 'Schieb das Bild so, dass nur die Zeichnung zu sehen ist. Das Papier wird automatisch weiß.'),
    canvas,
    regler('Vergrößern', 1, { min: 1, max: 4, schritt: 0.05, format: (w) => `${Math.round(w * 100)} %` }, (w) => ((zoom = w), male(true))),
    h(
      'div',
      { class: 'knopfreihe' },
      knopf('Drehen', () => ((winkel = (winkel + 90) % 360), male(true))),
      knopf('Übernehmen', () => {
        male(false);
        const daten = ctx.getImageData(0, 0, B, H);
        papierWeiss(daten.data);
        ctx.putImageData(daten, 0, 0);
        huelle.remove();
        fertig(canvas.toDataURL('image/jpeg', 0.88));
      }, 'haupt'),
    ),
  );
  male(true);
}

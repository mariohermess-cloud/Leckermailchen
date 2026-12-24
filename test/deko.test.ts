import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { archiv } from '../src/archiv';
import { standardDaten } from '../src/kosten/standard';
import { builders } from '../src/render/toppers';
import { bereinige, GRENZEN, kopie } from '../src/modell/konfig';

describe('Deko', () => {
  it.each(archiv.topper.map((t) => [t.id, t] as const))('%s hat Bauanleitung, Gruppe, Rezept und Bild', (id, t) => {
    expect(builders[t.bau]).toBeTypeOf('function');
    expect(archiv.topperGruppen.some((g) => g.id === t.gruppe)).toBe(true);
    expect(standardDaten().zuordnung.topper[id]).toBeTruthy();
    expect(existsSync(`src/assets/deko/${id}.webp`)).toBe(true);
    expect(t.start?.anzahl ?? 1).toBeLessThanOrEqual(GRENZEN.topperAnzahl.max);
  });
});

describe('Vorlagen', () => {
  it('haben eindeutige Namen und Kennungen', () => {
    expect(new Set(archiv.themen.map((t) => t.id)).size).toBe(archiv.themen.length);
    expect(new Set(archiv.themen.map((t) => t.name)).size).toBe(archiv.themen.length);
  });

  it.each(archiv.themen.map((t) => [t.id, t.konfig] as const))('%s nutzt nur Einträge aus dem Archiv und hat ein Bild', (id, k) => {
    const kennt = (liste: { id: string }[], x: string) => expect(liste.some((e) => e.id === x), x).toBe(true);
    for (const t of k.topper) kennt(archiv.topper, t.typ);
    for (const s of k.symbole) kennt(archiv.symbole, s.symbol);
    for (const s of k.schrift) if (s.schild) kennt([...archiv.schilder, { id: 'kein' }], s.schild);
    for (const e of k.etagen) {
      kennt(archiv.ueberzuege, e.ueberzug);
      kennt(archiv.bordueren, e.borduereUnten.typ);
      kennt(archiv.bordueren, e.borduereOben.typ);
    }
    kennt([...archiv.streusel, { id: 'keine' }], k.streusel.typ);
    expect(existsSync(`src/assets/vorlagen/${id}.webp`)).toBe(true);
    // Beim Öffnen über einen Link wird bereinigt: Dabei darf sich an der Vorlage nichts ändern
    expect(bereinige(kopie(k))).toEqual(k);
  });
});

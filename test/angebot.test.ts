import { describe, expect, it } from 'vitest';
import { anfrageAnnehmen, anfrageLesen, belegung, verwaltung } from '../server/src/anfragen';
import type { Env } from '../server/src/index';
import { themen } from '../src/archiv/themen';
import type { Anfrage } from '../src/ki/anfragen';
import { berechne } from '../src/kosten/rechner';
import { standardDaten } from '../src/kosten/standard';
import { leereBelegung, tagStatus, vorlaufTage } from '../src/modell/kalender';
import { kopie } from '../src/modell/konfig';
import { schneideplan, verteile } from '../src/modell/schneideplan';
import { anzahlung, mailLink, zahlLink, zusageText } from '../src/ui/antwort';
import { archiv } from '../src/archiv';

const daten = standardDaten();
const e = daten.einstellungen;

describe('Kalender', () => {
  const heute = new Date(2026, 4, 1); // Freitag
  const regeln = { wochentageZu: [0], sperrtage: ['2026-05-08'], maxProTag: 2, vorlaufEtagen: 5 };
  it.each([
    ['2026-04-30', 'vergangen'],
    ['2026-05-02', 'vorlauf'],
    ['2026-05-03', 'zu'],
    ['2026-05-04', 'frei'],
    ['2026-05-08', 'zu'],
    ['2026-05-09', 'zu'],
    ['2026-05-11', 'voll'],
    ['2026-05-12', 'frei'],
    ['quatsch', 'vergangen'],
  ])('%s ist %s', (tag, soll) => {
    expect(tagStatus(tag, 3, regeln, { tage: { '2026-05-11': 2, '2026-05-12': 1 }, zu: ['2026-05-09'] }, heute)).toBe(soll);
  });
  it('Etagentorten brauchen den längeren Vorlauf', () => {
    expect(vorlaufTage(1, 2, regeln)).toBe(2);
    expect(vorlaufTage(2, 2, regeln)).toBe(5);
    expect(vorlaufTage(3, 9, regeln)).toBe(9);
  });
  it('ohne Obergrenze ist nichts ausgebucht', () => {
    expect(tagStatus('2026-05-11', 1, { ...regeln, maxProTag: 0 }, { ...leereBelegung(), tage: { '2026-05-11': 9 } }, heute)).toBe('frei');
  });
});

describe('Schneideplan', () => {
  it('verteilt ohne Rest', () => {
    expect(verteile(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(verteile(3, [100, 1, 1])).toEqual([1, 1, 1]);
  });
  it.each(themen.map((t) => [t.id, t.konfig] as const))('%s: Stückzahl wie im Preisrechner', (_id, k) => {
    for (const portion of ['normal', 'klein'] as const) {
      const x = kopie(k);
      x.bestellung.portion = portion;
      const plan = schneideplan(x, e.portionFlaeche);
      expect(plan.map((p) => p.etage)).toEqual(k.etagen.map((_, i) => k.etagen.length - i));
      expect(plan.reduce((s, p) => s + p.stuecke, 0)).toBe(Math.max(k.etagen.length, berechne(x, daten).portionen));
    }
  });
  it('Ringe einer runden Torte ergeben gleich große Stücke', () => {
    const k = kopie(themen[0].konfig);
    k.form = 'rund';
    k.etagen = [{ ...k.etagen[0], durchmesser: 30 }];
    const [p] = schneideplan(k, e.portionFlaeche);
    expect(p.kreise.length).toBeGreaterThan(0);
    const grenzen = [0, ...p.kreise, 15];
    const jeRing = p.anleitung.match(/in (\d+) Stück/g)!.map((t) => Number(t.match(/\d+/)![0])).reverse();
    expect(jeRing.reduce((a, b) => a + b)).toBe(p.stuecke);
    jeRing.forEach((n, i) => expect((Math.PI * (grenzen[i + 1] ** 2 - grenzen[i] ** 2)) / n).toBeCloseTo((Math.PI * 225) / p.stuecke, 3));
  });
  it.each(archiv.formen.filter((f) => f.id !== 'rund').map((f) => [f.id]))('%s: Schnitte bleiben auf der Torte', (form) => {
    const k = kopie(themen[0].konfig);
    k.form = form;
    k.etagen = [{ ...k.etagen[0], durchmesser: 26 }];
    const [p] = schneideplan(k, e.portionFlaeche);
    const xs = p.umriss.map((q) => q[0]);
    const ys = p.umriss.map((q) => q[1]);
    expect(p.linien.length).toBeGreaterThanOrEqual(p.stuecke - 1);
    for (const [x, y] of p.linien.flat()) {
      expect(Number.isFinite(x + y)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(Math.min(...xs) - 0.1);
      expect(x).toBeLessThanOrEqual(Math.max(...xs) + 0.1);
      expect(y).toBeGreaterThanOrEqual(Math.min(...ys) - 0.1);
      expect(y).toBeLessThanOrEqual(Math.max(...ys) + 0.1);
    }
  });
});

const anfrage: Anfrage = { id: 'L-ABC234', art: 'torte', name: 'Kim', email: 'kim@example.org', telefon: '', termin: '2026-05-09', beschreibung: 'Torte', wunsch: '', link: 'https://example.org/#torte=abc', richtpreis: 150, eingang: '2026-05-01T10:00:00Z', status: 'offen', hatFoto: false };

describe('Zusage', () => {
  it('rechnet die Anzahlung auf den Cent', () => {
    expect(anzahlung(151.5, 30)).toBe(45.45);
    expect(anzahlung(100, 0)).toBe(0);
    expect(anzahlung(100, 250)).toBe(100);
  });
  it('setzt den Betrag nur in https-Links ein', () => {
    expect(zahlLink('https://paypal.me/x/{betrag}EUR', 45.5)).toBe('https://paypal.me/x/45.50EUR');
    expect(zahlLink('javascript:alert(1)', 5)).toBe('');
    expect(zahlLink('', 5)).toBe('');
  });
  it('nennt Preis, Anzahlung und Rest', () => {
    const text = zusageText(anfrage, 150, { ...e, anzahlungProzent: 30, zahlLink: 'https://pay.example/{betrag}' });
    for (const teil of ['150,00', '45,00', '105,00', 'https://pay.example/45.00', anfrage.id, anfrage.link]) expect(text).toContain(teil);
    expect(zusageText(anfrage, 150, { ...e, anzahlungProzent: 0 })).not.toContain('zahl ');
    expect(zusageText({ ...anfrage, art: 'probierbox', link: '' }, 29, e)).not.toContain('30 %');
  });
  it('Mail-Adresse kann keine weiteren Felder einschleusen', () => {
    expect(mailLink('a@b.de?bcc=x@y.de', 'B', 'T')).toBe('mailto:a@b.de%3Fbcc%3Dx%40y.de?subject=B&body=T');
  });
});

/** Einfacher Ersatz für den KV-Speicher von Cloudflare. */
function speicher(): { env: Env; daten: Map<string, string> } {
  const m = new Map<string, string>();
  const kv = {
    get: (k: string, art?: string) => Promise.resolve(m.has(k) ? (art === 'json' ? JSON.parse(m.get(k)!) : m.get(k)) : null),
    put: (k: string, w: string) => Promise.resolve(void m.set(k, w)),
    delete: (k: string) => Promise.resolve(void m.delete(k)),
    list: ({ prefix }: { prefix: string }) => Promise.resolve({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
  return { env: { STATISTIK: kv } as unknown as Env, daten: m };
}
const FOTO = 'data:image/jpeg;base64,AAAA';
const eingabe = (mehr: object = {}) => ({ ...anfrage, termin: '2099-05-09', foto: '', ...mehr });

describe('Server: Anfragen', () => {
  it.each([
    [{ name: ' ' }, 'Namen'],
    [{ email: 'kim@example' }, 'E-Mail'],
    [{ email: 'kim@example.org?bcc=x' }, 'E-Mail'],
    [{ termin: '2099-02-31' }, 'Termin'],
    [{ termin: '2020-01-01' }, 'Termin'],
    [{ link: 'javascript:alert(1)#torte=x' }, 'Link'],
    [{ foto: 'data:image/svg+xml;base64,AAAA' }, 'Foto'],
  ])('lehnt %j ab', (mehr, grund) => {
    expect(anfrageLesen(eingabe(mehr))).toContain(grund);
  });
  it('übersteht Unsinn', () => {
    for (const x of [null, 5, 'x', [], {}]) expect(typeof anfrageLesen(x)).toBe('string');
  });
  it('annehmen, zusagen, ablehnen, löschen', async () => {
    const { env, daten: m } = speicher();
    const { antwort, neu } = await anfrageAnnehmen(eingabe({ foto: FOTO, status: 'bestaetigt', id: 'L-BOESE1' }), env);
    expect(antwort[1]).toBe(201);
    const id = neu!.id;
    expect(id).toMatch(/^L-[A-Z0-9]{6}$/);
    expect(neu!.status).toBe('offen');
    const ruf = (methode: string, pfad: string, koerper: unknown = null) => verwaltung(methode, pfad, () => Promise.resolve(koerper), env);
    const liste = (await ruf('GET', '/anfragen'))![0] as { anfragen: Anfrage[] };
    expect(liste.anfragen).toHaveLength(1);
    expect(JSON.stringify(liste)).not.toContain(FOTO);
    expect(await ruf('GET', `/anfragen/${id}/foto`)).toEqual([{ foto: FOTO }, 200]);
    await ruf('POST', `/anfragen/${id}/status`, { status: 'bestaetigt' });
    await ruf('POST', `/anfragen/${id}/status`, { status: 'bestaetigt' });
    await ruf('POST', '/kalender', { zu: ['2099-05-10'] });
    const [stand] = await belegung(env);
    expect(stand).toEqual({ tage: { '2099-05-09': 1 }, zu: ['2099-05-10'] });
    await ruf('POST', `/anfragen/${id}/status`, { status: 'abgelehnt' });
    expect((await belegung(env))[0]).toEqual({ tage: {}, zu: ['2099-05-10'] });
    expect((await ruf('POST', `/anfragen/${id}/status`, { status: 'x' }))![1]).toBe(400);
    expect((await ruf('POST', '/kalender', { zu: ['x'] }))![1]).toBe(400);
    await ruf('POST', `/anfragen/${id}/loeschen`);
    expect([...m.keys()]).toEqual(['belegung']);
    expect((await ruf('GET', `/anfragen/${id}/foto`))![1]).toBe(404);
  });
});

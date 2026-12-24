import { anfrageFoto, anfrageLoeschen, anfragenLaden, anfrageStatus, belegungLaden, belegungStand, rechtstextFertig, serverKannAnfragen, tageSperren, type Anfrage, type AnfrageStatus } from '../ki/anfragen';
import { euro } from '../kosten/rechner';
import { kosten } from '../kosten/speicher';
import { datumText, tagStatus } from '../modell/kalender';
import { ausLink } from '../modell/link';
import type { KuchenKonfig } from '../modell/typen';
import { absageText, mailLink, zahlLink, zusageText } from './antwort';
import { dialog } from './dialog';
import { feld, h, knopf, schalter } from './elemente';
import { kalender, kalenderLegende } from './kalender';
import { ENTWURF } from './recht';

/** Verwaltung: eingegangene Anfragen beantworten sowie Termine, Anzahlung, Probierbox und Rechtstexte pflegen. */

const SPEICHER = 'leckermailchen.adminSchluessel';

export function schluesselLesen(): string {
  try {
    return localStorage.getItem(SPEICHER) ?? '';
  } catch {
    return '';
  }
}

export function schluesselMerken(schluessel: string): void {
  try {
    localStorage.setItem(SPEICHER, schluessel);
  } catch {
    /* privater Modus: Schlüssel gilt nur bis zum Neuladen */
  }
}

const STATUS: Record<AnfrageStatus, string> = { offen: 'offen', bestaetigt: 'zugesagt', abgelehnt: 'abgelehnt' };
const warnung = (text: string) => h('div', { class: 'admin-warnung', role: 'alert' }, text);

/* ---------- Anfragen ---------- */

export function anfragenTab(torteOeffnen: (k: KuchenKonfig) => void): Node[] {
  const schluessel = h('input', { type: 'password', placeholder: 'Admin-Schlüssel', 'aria-label': 'Admin-Schlüssel', value: schluesselLesen(), class: 'admin-suche', autocomplete: 'off' });
  const liste = h('div', { class: 'anfragen-liste' });
  const laden = async () => {
    schluesselMerken(schluessel.value);
    liste.replaceChildren(h('p', { class: 'admin-hilfe' }, 'Lädt …'));
    try {
      const alle = await anfragenLaden(schluessel.value);
      const offene = alle.filter((a) => a.status === 'offen');
      const andere = alle.filter((a) => a.status !== 'offen');
      liste.replaceChildren(
        h('h2', {}, `Offen (${offene.length})`),
        ...(offene.length ? offene.map(karte) : [h('p', { class: 'admin-hilfe' }, 'Keine offenen Anfragen.')]),
        ...(andere.length ? [h('h2', {}, `Beantwortet (${andere.length})`), ...andere.map(karte)] : []),
      );
    } catch (e) {
      liste.replaceChildren(warnung((e as Error).message));
    }
  };
  const mitFehler = (arbeit: () => Promise<void>) => void arbeit().catch((e: Error) => dialog('Das hat nicht geklappt', h('p', {}, e.message)));

  const antworten = (a: Anfrage, status: 'bestaetigt' | 'abgelehnt') => {
    const zusage = status === 'bestaetigt';
    const einst = kosten.daten.einstellungen;
    let betrag = a.richtpreis;
    const text = h('textarea', { rows: 12, 'aria-label': 'E-Mail-Text' });
    const neu = () => (text.value = zusage ? zusageText(a, betrag, einst) : absageText(a));
    neu();
    const preis = h('input', { type: 'text', inputmode: 'decimal', value: a.richtpreis.toFixed(2).replace('.', ',') });
    const los = knopf(zusage ? 'Zusagen und E-Mail öffnen' : 'Ablehnen und E-Mail öffnen', () => {
      los.disabled = true;
      mitFehler(async () => {
        try {
          await anfrageStatus(a.id, status, schluessel.value);
        } finally {
          los.disabled = false;
        }
        huelle.remove();
        location.href = mailLink(a.email, `Deine Anfrage ${a.id} bei Leckermailchen`, text.value);
        await Promise.all([laden(), belegungLaden(true)]);
      });
    }, 'haupt');
    preis.addEventListener('input', () => {
      const w = Number(preis.value.replace(/\s/g, '').replace(',', '.'));
      const ok = preis.value.trim() !== '' && Number.isFinite(w) && w > 0;
      preis.classList.toggle('fehler', !ok);
      los.disabled = !ok;
      if (!ok) return;
      betrag = Math.round(w * 100) / 100;
      neu();
    });
    const kopieren = knopf('Text kopieren', () => void navigator.clipboard.writeText(text.value).then(() => (kopieren.textContent = 'Kopiert'), () => text.select()));
    const huelle = dialog(zusage ? `${a.id} zusagen` : `${a.id} ablehnen`, ...(zusage ? [feld('Endpreis in € (inkl. MwSt.)', preis)] : []), feld('E-Mail an den Kunden', text), h('div', { class: 'knopfreihe' }, los, kopieren));
  };

  const karte = (a: Anfrage): HTMLElement => {
    const foto = h('div', {});
    const oeffnen = knopf('Torte öffnen', () =>
      mitFehler(async () => {
        const k = await ausLink(new URL(a.link).hash);
        if (!k) throw new Error('Der Link dieser Anfrage lässt sich nicht lesen.');
        if (a.hatFoto) k.aufleger.bild = await anfrageFoto(a.id, schluessel.value);
        torteOeffnen(k);
      }),
    );
    const zeigeFoto = knopf('Foto ansehen', () => mitFehler(async () => foto.replaceChildren(h('img', { src: await anfrageFoto(a.id, schluessel.value), alt: `Foto zu ${a.id}` }))));
    return h(
      'article',
      { class: 'admin-karte anfrage-karte' },
      h('div', { class: 'karte-kopf' }, h('strong', {}, `${a.art === 'probierbox' ? 'Probierbox' : 'Torte'} für ${datumText(a.termin, true)}`), h('span', { class: `status ${a.status}` }, STATUS[a.status])),
      h('p', {}, `${a.name} · `, h('a', { href: mailLink(a.email, `Deine Anfrage ${a.id}`, '') }, a.email), a.telefon ? ' · ' : '', a.telefon ? h('a', { href: `tel:${a.telefon.replace(/[^\d+]/g, '')}` }, a.telefon) : null),
      h('p', { class: 'admin-hilfe' }, `${a.id}, eingegangen am ${new Date(a.eingang).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}, Richtpreis ${euro(a.richtpreis)}`),
      a.wunsch ? h('p', { class: 'mehrzeilig' }, `Wunsch: ${a.wunsch}`) : null,
      h('details', {}, h('summary', {}, 'Beschreibung'), h('p', { class: 'mehrzeilig' }, a.beschreibung)),
      foto,
      h(
        'div',
        { class: 'knopfreihe' },
        a.status !== 'bestaetigt' ? knopf('Zusagen', () => antworten(a, 'bestaetigt'), 'haupt') : null,
        a.status !== 'abgelehnt' ? knopf('Ablehnen', () => antworten(a, 'abgelehnt')) : null,
        a.link ? oeffnen : null,
        a.hatFoto ? zeigeFoto : null,
        knopf('Löschen', () => {
          if (!confirm(`Anfrage ${a.id} von ${a.name} endgültig löschen?`)) return;
          mitFehler(async () => {
            await anfrageLoeschen(a.id, schluessel.value);
            await Promise.all([laden(), belegungLaden(true)]);
          });
        }),
      ),
    );
  };

  if (!kosten.daten.einstellungen.serverUrl.trim()) return [warnung('Für Anfragen auf der Website braucht es den Server. Trag seine Adresse unter „Kalkulation“ ein (Anleitung: server/README.md).')];
  if (schluessel.value) void laden();
  return [
    h('p', { class: 'admin-hilfe' }, 'Hier landen Anfragen, die Kunden direkt auf der Website abschicken. Sie werden 180 Tage nach dem Eingang automatisch gelöscht.'),
    ...(rechtstextFertig(kosten.daten.einstellungen.datenschutz) ? [] : [warnung('Kunden können noch nicht direkt abschicken: Unter „Termine & Angebot“ fehlt die fertige Datenschutzerklärung.')]),
    h('div', { class: 'admin-leiste' }, schluessel, knopf('Anfragen laden', () => void laden(), 'haupt')),
    liste,
  ];
}

/* ---------- Termine, Anzahlung, Probierbox, Rechtstexte ---------- */

let monat: string | undefined;

export function termineTab(speichern: () => void, zahlFeld: (wert: number, setze: (w: number) => void) => HTMLElement): Node[] {
  const e = kosten.daten.einstellungen;
  const zeile = (name: string, eingabe: Node, einheit = '') => h('label', { class: 'zuordnung-zeile' }, h('span', {}, name), h('span', { class: 'nowrap' }, eingabe, einheit ? ` ${einheit}` : null));
  const ganz = (setze: (w: number) => void) => (w: number) => (setze(Math.round(w)), speichern(), zeichne());
  const meldung = h('p', { class: 'admin-hilfe', role: 'status' });
  const tage = h('div', {});
  const zeichne = () => {
    const stand = belegungStand();
    tage.replaceChildren(
      kalender({
        gewaehlt: '',
        monat,
        monatGeaendert: (m) => (monat = m),
        // Vorlauf 0 und ohne Obergrenze: hier zählt nur, ob ein Tag geöffnet ist
        status: (t) => tagStatus(t, 0, { ...e.kalender, maxProTag: 0 }, stand),
        waehlbar: (s) => s !== 'vergangen',
        waehle: (t) => void umschalten(t),
        zusatz: (t) => (stand.tage[t] ? `${stand.tage[t]}×` : ''),
      }),
      kalenderLegende(),
    );
  };
  const umschalten = async (tag: string) => {
    const stand = belegungStand();
    const lokal = e.kalender.sperrtage.includes(tag);
    const server = stand.zu.includes(tag);
    if (!lokal && !server && tagStatus(tag, 0, { ...e.kalender, maxProTag: 0 }, stand) === 'zu') {
      meldung.textContent = 'Dieser Wochentag ist unten als geschlossen eingetragen.';
      return;
    }
    if (lokal || !serverKannAnfragen()) {
      e.kalender.sperrtage = lokal ? e.kalender.sperrtage.filter((t) => t !== tag) : [...e.kalender.sperrtage, tag].sort();
      speichern();
      meldung.textContent = 'Geändert. Gilt für Kunden, sobald du die Daten veröffentlichst.';
    }
    if (serverKannAnfragen() && (server || !lokal)) {
      try {
        await tageSperren(server ? stand.zu.filter((t) => t !== tag) : [...stand.zu, tag], schluesselLesen());
        // nicht neu laden: der Speicher des Servers zeigt Änderungen erst nach bis zu einer Minute überall
        stand.zu = server ? stand.zu.filter((t) => t !== tag) : [...stand.zu, tag];
        meldung.textContent = `${datumText(tag)} ist jetzt ${server ? 'wieder offen' : 'gesperrt'}.`;
      } catch (f) {
        meldung.textContent = `${(f as Error).message} Den Schlüssel gibst du unter „Anfragen“ ein.`;
      }
    }
    zeichne();
  };
  zeichne();
  void belegungLaden(true).then(zeichne);

  const wochentage = h(
    'div',
    { class: 'wochentage', role: 'group', 'aria-label': 'Regelmäßig geschlossen' },
    ...['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((name, i) => {
      const nr = (i + 1) % 7;
      return schalter(name, e.kalender.wochentageZu.includes(nr), (an) => {
        e.kalender.wochentageZu = an ? [...e.kalender.wochentageZu, nr] : e.kalender.wochentageZu.filter((x) => x !== nr);
        speichern();
        zeichne();
      });
    }),
  );
  const link = h('input', { type: 'url', value: e.zahlLink, placeholder: 'https://…/{betrag}' });
  const linkFehler = () => link.classList.toggle('fehler', link.value.trim() !== '' && !zahlLink(link.value, 1));
  link.addEventListener('input', () => {
    e.zahlLink = link.value.trim();
    linkFehler();
    speichern();
  });
  linkFehler();
  const recht = (seite: 'impressum' | 'datenschutz', titel: string) => {
    const text = h('textarea', { rows: 12, 'aria-label': titel });
    text.value = e[seite];
    const stand = h('p', { class: 'admin-hilfe' });
    const pruefe = () => {
      stand.textContent = !text.value.trim() ? 'Noch leer, erscheint nicht auf der Website.' : rechtstextFertig(text.value) ? 'Fertig, erscheint in der Fußzeile der Website.' : 'Bitte alle Stellen in [eckigen Klammern] ausfüllen. Bis dahin erscheint der Text nicht.';
    };
    text.addEventListener('input', () => {
      e[seite] = text.value;
      speichern();
      pruefe();
    });
    pruefe();
    return h(
      'fieldset',
      { class: 'zuordnung' },
      h('legend', {}, titel),
      stand,
      text,
      knopf('Entwurf einfügen', () => {
        if (text.value.trim() && !confirm('Den vorhandenen Text durch den Entwurf ersetzen?')) return;
        text.value = ENTWURF[seite];
        text.dispatchEvent(new Event('input'));
      }, 'klein'),
    );
  };
  const p = e.probierbox;
  return [
    h(
      'div',
      { class: 'zuordnung-raster' },
      h('fieldset', { class: 'zuordnung' }, h('legend', {}, 'Freie Tage'), h('p', { class: 'admin-hilfe' }, 'Tippe auf einen Tag, um ihn zu sperren oder wieder zu öffnen. 2× heißt: zwei zugesagte Bestellungen.'), tage, meldung),
      h(
        'fieldset',
        { class: 'zuordnung' },
        h('legend', {}, 'Regeln für Termine'),
        h('span', {}, 'Regelmäßig geschlossen'),
        wochentage,
        zeile('Mindestvorlauf', zahlFeld(e.minVorlauf, ganz((w) => (e.minVorlauf = w))), 'Tage'),
        zeile('Mindestvorlauf für Etagentorten', zahlFeld(e.kalender.vorlaufEtagen, ganz((w) => (e.kalender.vorlaufEtagen = w))), 'Tage'),
        zeile('Ausgebucht ab (0 = nie)', zahlFeld(e.kalender.maxProTag, ganz((w) => (e.kalender.maxProTag = w))), 'Zusagen am Tag'),
      ),
      h(
        'fieldset',
        { class: 'zuordnung' },
        h('legend', {}, 'Anzahlung'),
        zeile('Anteil vom Preis (0 = keine)', zahlFeld(e.anzahlungProzent, (w) => ((e.anzahlungProzent = Math.min(100, w)), speichern())), '%'),
        h('label', { class: 'feld' }, h('span', {}, 'Zahlungslink (leer = ohne)'), link),
        h('p', { class: 'admin-hilfe' }, 'Steht in der Zusage per E-Mail. {betrag} wird durch die Summe ersetzt, zum Beispiel https://paypal.me/deinname/{betrag}EUR.'),
      ),
      h(
        'fieldset',
        { class: 'zuordnung' },
        h('legend', {}, 'Probierbox'),
        schalter('Auf der Startseite anbieten', p.aktiv, (an) => ((p.aktiv = an), speichern())),
        zeile('Preis inkl. MwSt.', zahlFeld(p.preis, (w) => ((p.preis = w), speichern())), '€'),
        zeile('Füllungen zur Wahl', zahlFeld(p.sorten, (w) => ((p.sorten = Math.max(1, Math.round(w))), speichern())), 'Stück'),
        zeile('Anrechnen ab Tortenpreis (0 = nie)', zahlFeld(p.anrechnungAb, (w) => ((p.anrechnungAb = w), speichern())), '€'),
        h('p', { class: 'admin-hilfe' }, 'Erscheint erst, wenn Kunden direkt abschicken können oder eine E-Mail-Adresse für Anfragen eingetragen ist.'),
      ),
      recht('impressum', 'Impressum'),
      recht('datenschutz', 'Datenschutzerklärung'),
    ),
    h('p', { class: 'admin-hilfe' }, 'Die Entwürfe sind eine Hilfe und keine Rechtsberatung. Lass sie im Zweifel prüfen.'),
  ];
}

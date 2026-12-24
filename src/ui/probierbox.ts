import { anfrageAbschicken, belegungLaden, belegungStand, direktMoeglich } from '../ki/anfragen';
import { euro } from '../kosten/rechner';
import { kosten } from '../kosten/speicher';
import { datumText, tagStatus } from '../modell/kalender';
import { mailLink } from './antwort';
import { dialog } from './dialog';
import { h, schalter } from './elemente';
import { kalender, kalenderLegende } from './kalender';
import { kontaktFehler, kontaktFelder, type Kontakt } from './kontaktfelder';

/** Probierbox: kleine Kostproben der Füllungen, bevor man sich für eine Torte entscheidet. */

/** Bestellen geht über den Server oder, ohne ihn, über die hinterlegte E-Mail-Adresse. */
export const probierboxMoeglich = (): boolean => kosten.daten.einstellungen.probierbox.aktiv && (direktMoeglich() || !!kosten.daten.einstellungen.anfrageEmail.trim());

export function probierboxText(): string {
  const { probierbox: p } = kosten.daten.einstellungen;
  return `${p.sorten} Füllungen deiner Wahl als kleine Kostproben für ${euro(p.preis)}.${p.anrechnungAb > 0 ? ` Bestellst du danach eine Torte ab ${euro(p.anrechnungAb)}, ziehen wir den Betrag ab.` : ''}`;
}

export async function probierboxDialog(): Promise<void> {
  await belegungLaden();
  const e = kosten.daten.einstellungen;
  const direkt = direktMoeglich();
  const sorten = kosten.daten.rezepte.filter((r) => r.art === 'fuellung');
  const anzahl = Math.min(e.probierbox.sorten, sorten.length);
  const gewaehlt = new Set<string>();
  const kontakt: Kontakt = { name: '', email: '', telefon: '' };
  let termin = '';
  const wahl = h('fieldset', { class: 'sortenwahl' }, h('legend', {}, `Wähle ${anzahl} Füllungen`));
  for (const s of sorten) {
    const zeile = schalter(s.name, false, (an) => {
      if (an) gewaehlt.add(s.name);
      else gewaehlt.delete(s.name);
      wahl.querySelectorAll('input').forEach((i) => (i.disabled = !i.checked && gewaehlt.size >= anzahl));
    });
    wahl.append(zeile);
  }
  const tage = h('div', {});
  const tageNeu = () =>
    tage.replaceChildren(
      kalender({
        gewaehlt: termin,
        status: (t) => tagStatus(t, Math.max(1, e.minVorlauf), e.kalender, belegungStand()),
        waehlbar: (s) => s === 'frei',
        waehle: (t) => ((termin = t), tageNeu()),
      }),
      kalenderLegende(),
    );
  tageNeu();
  const meldung = h('p', { class: 'anfrage-meldung', role: 'status', hidden: true });
  const melde = (text: string) => {
    meldung.textContent = text;
    meldung.hidden = false;
  };
  const inhalt = h('form', { class: 'probierbox-form', novalidate: true });
  const los = h('button', { type: 'submit', class: 'knopf haupt' }, 'Probierbox anfragen');
  inhalt.append(wahl, h('strong', {}, 'Abholtag'), tage, ...(direkt ? [kontaktFelder(kontakt)] : []), meldung, los);
  inhalt.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (gewaehlt.size !== anzahl) return melde(`Bitte wähle ${anzahl} Füllungen.`);
    if (!termin) return melde('Bitte wähle einen Abholtag.');
    const beschreibung = `Probierbox mit: ${[...gewaehlt].join(', ')}`;
    if (!direkt) {
      location.href = mailLink(e.anfrageEmail.trim(), 'Probierbox', `Hallo Leckermailchen-Team,\n\nich möchte gerne eine Probierbox abholen.\n\n${beschreibung}\nAbholtag: ${datumText(termin)}\nPreis: ${euro(e.probierbox.preis)}\n\nViele Grüße`);
      return;
    }
    const fehler = kontaktFehler(kontakt);
    if (fehler) return melde(fehler);
    los.disabled = true;
    void anfrageAbschicken({ art: 'probierbox', ...kontakt, termin, beschreibung, wunsch: '', link: '', richtpreis: e.probierbox.preis, foto: '' })
      .then((nummer) => inhalt.replaceChildren(h('p', { class: 'anfrage-meldung', role: 'status' }, `Deine Anfrage ${nummer} ist angekommen. Wir melden uns per E-Mail.`)))
      .catch((f: Error) => {
        los.disabled = false;
        melde(f.message);
      });
  });
  dialog('Erst probieren', h('p', {}, probierboxText()), inhalt);
}

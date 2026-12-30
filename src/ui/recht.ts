import { rechtstextFertig } from '../ki/anfragen';
import { kosten } from '../kosten/speicher';
import { dialog } from './dialog';
import { h, knopf } from './elemente';

type Seite = 'impressum' | 'datenschutz';
const TITEL: Record<Seite, string> = { impressum: 'Impressum', datenschutz: 'Datenschutzerklärung' };

function zeige(seite: Seite): void {
  const absaetze = kosten.daten.einstellungen[seite].split(/\n{2,}/).map((t) => h('p', { class: 'rechtstext' }, t));
  dialog(TITEL[seite], h('div', { class: 'rechtsseite' }, ...absaetze));
}

export const rechtslink = (seite: Seite, text = TITEL[seite]): HTMLButtonElement => knopf(text, () => zeige(seite), 'textlink');

/** Links für die Fußzeile; unfertige Texte (leer oder mit Platzhaltern) erscheinen nicht. */
export const rechtslinks = (): HTMLElement[] => (['impressum', 'datenschutz'] as const).filter((s) => rechtstextFertig(kosten.daten.einstellungen[s])).map((s) => rechtslink(s));

/** Entwürfe zum Ausfüllen in der Verwaltung; beschreiben, was die Website tatsächlich speichert. */
export const ENTWURF: Record<Seite, string> = {
  impressum: `[Name oder Firma]
[Straße und Hausnummer]
[Postleitzahl und Ort], Luxemburg

E-Mail: [E-Mail-Adresse]
Telefon: [Telefonnummer]

Handelsregister: [Nummer]
Umsatzsteuer-Nummer: [Nummer]
Niederlassungsgenehmigung: [Nummer und Behörde]`,
  datenschutz: `Verantwortlich ist [Name, Adresse, E-Mail-Adresse].

Besuch der Website: Die Website liegt bei GitHub Pages (GitHub Inc., USA). GitHub verarbeitet dabei technische Daten wie die IP-Adresse, damit die Seite ausgeliefert werden kann.

Angefangene Torte: Deine Gestaltung wird nur in deinem Browser gespeichert. Es gibt keine Werbe- oder Analyse-Cookies.

Anfrage: Wenn du eine Anfrage abschickst, speichern wir Name, E-Mail-Adresse, Telefonnummer (falls angegeben), Termin, Lieferort (nur der Ortsname), Tortenbeschreibung, Wünsche (auch zu Allergien) und ein hochgeladenes Foto. Wir brauchen die Angaben, um dir ein Angebot zu machen und die Torte zu backen. Sie liegen bei Cloudflare (Cloudflare Inc., USA) und werden dort 180 Tage nach dem Eingang automatisch gelöscht. Danach bewahren wir nur auf, was das Gesetz verlangt, zum Beispiel Rechnungen.

Wunsch-Assistent: Text und Foto, die du dort eingibst, werden zur Erstellung des Vorschlags an Anthropic (USA) geschickt. Wir speichern sie nicht.

Schutz vor Missbrauch: Bei Anfragen speichern wir zwei Stunden lang, beim Wunsch-Assistenten bis zu seiner nächsten Nutzung an einem anderen Tag, einen gekürzten Prüfwert deiner IP-Adresse, nicht die Adresse selbst.

Statistik: Wir zählen anonym, welche Vorlagen und Motive gewählt werden. Rückschlüsse auf dich sind nicht möglich.

Deine Rechte: Du kannst Auskunft, Berichtigung, Löschung, Einschränkung und Übertragung deiner Daten verlangen und der Verarbeitung widersprechen. Schreib dazu an [E-Mail-Adresse]. Beschweren kannst du dich bei der luxemburgischen Datenschutzbehörde CNPD (cnpd.public.lu).`,
};

/**
 * Kostenmodell: Zutaten mit Einkaufspreisen, Rezepte aus Zutaten und eine Zuordnung,
 * welches Rezept für welches Konfigurator-Element verwendet wird.
 *
 * Rezepte beziehen sich auf eine runde Referenztorte (z. B. Ø 26 cm, 8 cm hoch) und
 * werden je nach `bezug` auf die tatsächliche Torte hochgerechnet.
 */

export type Einheit = 'g' | 'ml' | 'stk';

export interface Zutat {
  id: string;
  name: string;
  kategorie: string;
  einheit: Einheit;
  /** Packungsgröße in `einheit` */
  packung: number;
  /** Preis pro Packung in € (brutto Einkauf) */
  preis: number;
}

/**
 * volumen = skaliert mit dem Volumen (Teig, Füllung)
 * flaeche = skaliert mit der Oberfläche (Überzug, Streusel, Einfärben)
 * umfang  = skaliert mit dem Umfang (Bordüren, Drip)
 * stueck  = Menge je Stück (Topper, Motive, Zubehör)
 */
export type Bezug = 'volumen' | 'flaeche' | 'umfang' | 'stueck';

export type RezeptArt = 'teig' | 'fuellung' | 'ueberzug' | 'deko' | 'zubehoer';

export interface RezeptPosition {
  zutat: string;
  menge: number;
}

export interface Rezept {
  id: string;
  name: string;
  art: RezeptArt;
  bezug: Bezug;
  /** Referenztorte (rund), auf die sich die Mengen beziehen – nur für volumen/flaeche/umfang */
  referenz: { durchmesser: number; hoehe: number };
  positionen: RezeptPosition[];
}

/** Welches Rezept für welches Element des Konfigurators verwendet wird (Werte = Rezept-ids, '' = keine Kosten). */
export interface Zuordnung {
  ueberzug: Record<string, string>;
  borduere: Record<string, string>;
  streusel: Record<string, string>;
  topper: Record<string, string>;
  platte: Record<string, string>;
  dripDunkel: string;
  dripHell: string;
  einfaerben: string;
  metallic: string;
  motiv: string;
  schriftOben: string;
  schriftSeite: string;
  schriftStehend: string;
  stecker: string;
  schild: string;
  aufleger: string;
  /** gespritzter Rand um den Aufleger (Bezug Umfang) */
  auflegerRand: string;
  /** je angemischtem Farbton */
  farbeMischen: string;
  /** je Deko-Element in Gold/Silber/Roségold */
  metallicDeko: string;
  /** Stäbchen für stehende Motive und Zahlen (je Stück) */
  stab: string;
  stuetze: string;
  verpackung: string;
}

export interface Arbeitszeit {
  grund: number;
  etage: number;
  borduere: number;
  drip: number;
  motiv: number;
  zeichen: number;
  schild: number;
  aufleger: number;
  topper: number;
  streusel: number;
  /** je angemischtem Farbton */
  farbe: number;
  /** je Metallic-Element */
  metallic: number;
  /** Stecker-Topper anbringen */
  stecker: number;
  /** stehendes Motiv bzw. stehende Zahl stabilisieren und aufstellen */
  aufstellen: number;
  /** zusätzlich je zweifarbigem Motiv */
  zweifarbig: number;
  /** gespritzter Rand um den Aufleger */
  auflegerRand: number;
}

/** Sonderwunsch wie „glutenfrei“: teurere Ersatzzutaten (Prozent auf Lebensmittel) und Mehraufwand. */
export interface AllergieOption {
  id: string;
  name: string;
  /** Aufschlag in % auf die Lebensmittelkosten (Ersatzzutaten) */
  prozent: number;
  /** zusätzliche Minuten je Torte (getrennte Zubereitung, Reinigung) */
  minuten: number;
  /** für Kunden wählbar */
  aktiv: boolean;
}

/** Welche Tage Kunden im Kalender wählen können. */
export interface KalenderEinstellungen {
  /** regelmäßig geschlossen: 0 = Sonntag … 6 = Samstag */
  wochentageZu: number[];
  /** einzelne geschlossene Tage (JJJJ-MM-TT), wenn kein Server eingerichtet ist */
  sperrtage: string[];
  /** ab so vielen zugesagten Bestellungen ist ein Tag ausgebucht (0 = unbegrenzt) */
  maxProTag: number;
  /** Mindestvorlauf für Etagentorten in Tagen */
  vorlaufEtagen: number;
}

export interface ProbierboxEinstellungen {
  aktiv: boolean;
  /** Preis je Box in € inkl. MwSt. */
  preis: number;
  /** so viele Füllungen wählt der Kunde */
  sorten: number;
  /** ab diesem Tortenpreis (€) wird die Box angerechnet, 0 = nie */
  anrechnungAb: number;
}

export interface Einstellungen {
  /** € pro Arbeitsstunde */
  stundensatz: number;
  /** Arbeitszeit in Minuten je Element */
  minuten: Arbeitszeit;
  /** zusätzliche Minuten je Etage nach Form (z. B. Herz, Sechseck) */
  formMinuten: Record<string, number>;
  /** zusätzliche Minuten je Etage nach Überzug (z. B. Fondant eindecken) */
  ueberzugMinuten: Record<string, number>;
  /** Aufschlag für Gemeinkosten und Gewinn in % */
  aufschlag: number;
  /** Mehrwertsteuer in % */
  mwst: number;
  /** auf ganze Vielfache davon aufrunden (€), 0 = nicht runden */
  rundung: number;
  /** Mindestpreis (€) */
  mindestpreis: number;
  /** Lieferung: Pauschale je Fahrt (€) */
  lieferGrund: number;
  /** Lieferung: € je km einfache Strecke (Hin- und Rückfahrt einkalkuliert) */
  lieferProKm: number;
  /** größte Lieferentfernung in km (darüber Hinweis „auf Anfrage“) */
  lieferMaxKm: number;
  /** Aufbau vor Ort in Minuten (wird mit dem Stundensatz berechnet) */
  aufbauMinuten: number;
  /** Eilzuschlag: Bestellung höchstens `tage` vor dem Termin → `prozent` Aufschlag (die kleinste passende Stufe gilt) */
  eilStufen: Array<{ tage: number; prozent: number }>;
  /** Allergie- und Ernährungswünsche, die der Kunde wählen kann */
  allergieOptionen: AllergieOption[];
  kalender: KalenderEinstellungen;
  probierbox: ProbierboxEinstellungen;
  /** Anzahlung nach der Zusage in % des Preises (0 = keine) */
  anzahlungProzent: number;
  /** Zahlungslink, {betrag} wird ersetzt, z. B. https://paypal.me/name/{betrag}EUR ('' = ohne Link) */
  zahlLink: string;
  /** Texte der Rechtsseiten; Platzhalter in [eckigen Klammern] gelten als unfertig */
  impressum: string;
  datenschutz: string;
  /** Mindestvorlauf in Tagen (kürzere Termine sind im Kalender gesperrt) */
  minVorlauf: number;
  /** Mindestanteil eines Druckbogens je Druck (Aufleger bzw. Seitenband), z. B. 0.5 */
  minBogen: number;
  /** cm² Oberseite je Portion */
  portionFlaeche: number;
  /** Richtpreis im Konfigurator für Kunden anzeigen */
  preisAnzeigen: boolean;
  /** E-Mail-Adresse für Wunschanfragen ('' = Anfrage-Knopf ausblenden) */
  anfrageEmail: string;
  /** Adresse des eigenen Servers (KI-Wunschtorte, Trend-Statistik), '' = ohne Server */
  serverUrl: string;
}

/** Druckmotiv aus dem eigenen Katalog der Backstube (z. B. selbst gestaltete Trend-Motive). */
export interface KatalogMotiv {
  id: string;
  name: string;
  /** Themengruppe, z. B. „Superhelden“, „Gaming“ */
  thema: string;
  /** Bild als Data-URL (JPEG) */
  bild: string;
  /** Material-/Druckkosten in € (fließen in die Selbstkosten ein) */
  kosten: number;
  trend: boolean;
  aktiv: boolean;
}

export interface KostenDaten {
  version: 1;
  katalog: KatalogMotiv[];
  zutaten: Zutat[];
  rezepte: Rezept[];
  zuordnung: Zuordnung;
  einstellungen: Einstellungen;
}

export interface ZutatVerbrauch {
  zutat: Zutat;
  menge: number;
  kosten: number;
}

export interface Posten {
  gruppe: string;
  text: string;
  /** Material in € */
  kosten: number;
  /** Arbeitszeit in Minuten */
  minuten: number;
  /** verwendetes Rezept mit hochgerechneten Mengen (für den Backzettel) */
  rezept?: string;
  positionen?: Array<{ name: string; menge: number; einheit: Einheit }>;
}

export interface Kalkulation {
  posten: Posten[];
  zutaten: ZutatVerbrauch[];
  zutatenSumme: number;
  minuten: number;
  arbeit: number;
  selbstkosten: number;
  aufschlag: number;
  netto: number;
  mwst: number;
  brutto: number;
  /** Eilzuschlag (netto) und angewandter Prozentsatz */
  eilzuschlag: number;
  eilProzent: number;
  /** Lieferung und Aufbau (netto) */
  lieferung: number;
  aufbau: number;
  /** Tage bis zum Wunschtermin (null = kein Termin) */
  tageBisTermin: number | null;
  /** gerundeter Endpreis */
  preis: number;
  portionen: number;
  /** Hinweise auf fehlende Rezepte/Zutaten */
  hinweise: string[];
}

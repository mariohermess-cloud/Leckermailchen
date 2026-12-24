/**
 * Datenmodell des Kuchen-Konfigurators.
 *
 * Fachbegriffe (Etage, Überzug, Bordüre …) sind bewusst deutsch, weil das Archiv
 * von Menschen aus der Backstube gepflegt wird. Technische Interna im Renderer sind englisch.
 *
 * Alle Maße in Zentimetern, alle Farben als Hex-String ("#rrggbb").
 */

/** Tropfglasur, die vom oberen Rand einer Etage herunterläuft. */
export interface DripKonfig {
  /** false = nur Tropfen an der Kante, die Oberseite bleibt frei */
  deckel?: boolean;
  aktiv: boolean;
  farbe: string;
  /** 0 = kurze Tropfen, 1 = fast bis zum Boden */
  laenge: number;
  /** 0 = wenige Tropfen, 1 = dicht an dicht */
  dichte: number;
}

/** Gespritzte Bordüre am unteren oder oberen Rand einer Etage. `typ` verweist ins Archiv. */
export interface BorduereKonfig {
  typ: string;
  farbe: string;
}

export interface EtageKonfig {
  /** Durchmesser bzw. Breite/Kantenlänge in cm */
  durchmesser: number;
  hoehe: number;
  /** id eines Überzugs aus dem Archiv */
  ueberzug: string;
  farbe: string;
  /** zweite Farbe für Farbverlauf, Aquarell und Marmor */
  farbe2: string;
  /** id eines Teig-Rezepts aus den Kostendaten */
  teig: string;
  /** id eines Füllungs-Rezepts aus den Kostendaten, 'keine' = ohne Füllung */
  fuellung: string;
  drip: DripKonfig;
  borduereUnten: BorduereKonfig;
  borduereOben: BorduereKonfig;
}

export type StreuselBereich = 'oben' | 'obenRand' | 'seiteUnten' | 'seiteGanz' | 'ueberall';

export interface StreuselKonfig {
  /** id aus dem Archiv, 'keine' = aus */
  typ: string;
  /** id einer Streusel-Palette */
  palette: string;
  /** 0…1 */
  menge: number;
  bereich: StreuselBereich;
}

/**
 * kranz, halbmond, mitte, verstreut, tupfen = oben auf der Torte
 * haufen  = aufgetürmt in der Mitte · flaeche = dicht an dicht über die ganze Oberseite
 * kaskade = läuft von oben über alle Etagen seitlich hinab
 * rand    = an der Oberkante, hängt nach außen · seite = verstreut an den Wänden
 * mantel  = steht dicht an dicht rund um die Wand
 * fuss    = steht auf der Platte vor der Torte · frei = einzeln an gewählter Stelle
 */
export type TopperAnordnung = 'kranz' | 'halbmond' | 'mitte' | 'verstreut' | 'tupfen' | 'haufen' | 'flaeche' | 'kaskade' | 'rand' | 'seite' | 'mantel' | 'fuss' | 'frei';

/** Dreidimensionale Deko (Beeren, Blumen, Kerzen, Figuren …). */
export interface TopperKonfig {
  uid: string;
  typ: string;
  anordnung: TopperAnordnung;
  anzahl: number;
  farbe: string;
  /** Größe im Verhältnis zur normalen Größe */
  groesse: number;
  /** Grad um den Kuchen (0 = vorn): Mitte von Halbmond, Kaskade und Fuß; bei frei die Drehung des Stücks */
  winkel: number;
  /** nur frei: Stelle auf der Oberseite, -1…1 (x = links/rechts, y = hinten/vorn) */
  x: number;
  y: number;
}

/** oben = liegt flach auf der Oberseite · seite = an der Seitenwand · stehend = steht aufrecht auf der Oberseite */
export type Ort = 'oben' | 'seite' | 'stehend';

/** Ein flaches (Fondant-)Motiv: liegend, an der Seitenwand oder als Aufsteller. */
export interface SymbolKonfig {
  uid: string;
  symbol: string;
  farbe: string;
  farbe2: string;
  ort: Ort;
  /** Index der Etage (0 = unterste) */
  etage: number;
  /** Kantenlänge des Symbols in cm */
  groesse: number;
  /** ort=oben/stehend: Position relativ zum Radius, -1…1 (x = links/rechts, y = hinten/vorn) */
  x: number;
  y: number;
  /** Drehung in Grad */
  drehung: number;
  /** nur ort=seite: Winkel um den Kuchen in Grad, 0 = vorn */
  winkel: number;
  /** nur ort=seite: Höhe an der Seitenwand, 0 = unten, 1 = oben */
  hoehe: number;
  /** nur ort=seite: Anzahl gleichmäßig um den Kuchen verteilter Wiederholungen */
  anzahl: number;
}

/**
 * oben    = liegt auf der Oberseite (gespritzt bzw. Fondant-Buchstaben)
 * seite   = an der Seitenwand
 * stecker = dünner Schriftzug auf Stäbchen ("Happy Birthday"-Topper)
 * stehend = dicke, aufrecht stehende Fondant-Zeichen (typisch: die Alterszahl)
 */
export type SchriftOrt = 'oben' | 'seite' | 'stecker' | 'stehend';

export interface SchriftKonfig {
  uid: string;
  text: string;
  /** id einer Schrift aus dem Archiv */
  schrift: string;
  farbe: string;
  /** Schrifthöhe in cm */
  groesse: number;
  ort: SchriftOrt;
  /** Index der Etage (0 = unterste); für ort=oben/stecker wird immer die oberste verwendet */
  etage: number;
  /** -1…1: Krümmung der Zeile (0 = gerade, >0 = Bogen nach oben, <0 = nach unten) */
  bogen: number;
  /** -1…1: Verschiebung (oben/stecker/stehend: hinten/vorn, seite: unten/oben) */
  versatz: number;
  /** -1…1: Verschiebung links/rechts (seite: Drehung um den Kuchen) */
  x: number;
  /** Drehung in Grad (nur oben/stecker/stehend) */
  drehung: number;
  /** id einer Schildform aus dem Archiv ('kein' = ohne). Nur für ort=oben: Namensschild unter dem Text */
  schild: string;
  schildFarbe: string;
}

/** Essbarer Fotoaufleger (Tortenaufleger) auf der obersten Etage. */
export interface AuflegerKonfig {
  aktiv: boolean;
  /** ohne = nur Seitenband, oben kein Aufleger */
  form: 'rund' | 'rechteck' | 'ganz' | 'ohne';
  /** 0.3…1: Größe relativ zur Oberseite */
  groesse: number;
  /** eigenes Bild als Data-URL; null = Platzhalter-Motiv */
  bild: string | null;
  /** id eines Beispielmotivs aus dem Archiv (wenn kein eigenes Bild) */
  motiv: string;
  /** -1…1 Position */
  x: number;
  y: number;
  /** gespritzter Rand um den Aufleger */
  rand: boolean;
  randFarbe: string;
  /** id eines Motivs aus dem Motivkatalog der Backstube (null = eigenes Foto bzw. Beispielmotiv) */
  katalog: string | null;
  /** Kunde hat bestätigt, die Rechte am hochgeladenen Bild zu besitzen */
  rechte: boolean;
  /** id eines Motivs aus der Motivgalerie (null = keins) */
  galerie: string | null;
  /** Seitenband rund um alle Etagen: 0 = aus, sonst Anteil der Etagenhöhe (0.2…1) */
  band: number;
}

export interface PlatteKonfig {
  /** id aus dem Archiv */
  typ: string;
}

/** Termin und Übergabe: bestimmen Eil- und Lieferzuschlag. */
export interface BestellKonfig {
  /** Wunschtermin als ISO-Datum (JJJJ-MM-TT), '' = noch offen */
  termin: string;
  /** true = Lieferung, false = Abholung */
  lieferung: boolean;
  /** Lieferort (nur der Ortsname), '' = Entfernung von Hand eingestellt */
  ort: string;
  /** einfache Fahrstrecke ab Berdorf in km */
  km: number;
  /** Aufbau vor Ort (z. B. Etagentorte) */
  aufbau: boolean;
  /** Anzahl Gäste laut Gästerechner (0 = nicht angegeben) */
  gaeste: number;
  /** Portionsgröße: normal = Kuchenstück, klein = Buffet/Dessert (ca. 30 % kleiner) */
  portion: 'normal' | 'klein';
}

export interface KuchenKonfig {
  version: 1;
  /** id des Themas, aus dem diese Konfiguration entstanden ist (nur zur Anzeige) */
  thema: string | null;
  /** id einer Form aus dem Archiv – gilt für alle Etagen */
  form: string;
  /** von unten nach oben */
  etagen: EtageKonfig[];
  streusel: StreuselKonfig;
  topper: TopperKonfig[];
  symbole: SymbolKonfig[];
  schrift: SchriftKonfig[];
  aufleger: AuflegerKonfig;
  platte: PlatteKonfig;
  bestellung: BestellKonfig;
  /** ids gewählter Allergie-/Ernährungswünsche (aus den Kostendaten, z. B. 'glutenfrei') */
  allergien: string[];
  /** Startwert für alle Zufallsverteilungen (Tropfen, Streusel …) – gleicher Wert = gleiches Bild */
  seed: number;
}

/* ---------- Archiv-Einträge ---------- */

/** Gemeinsame Felder aller Archiv-Einträge. */
export interface ArchivEintrag {
  id: string;
  name: string;
  /** Dateinamen der Referenzfotos, aus denen der Eintrag abgeleitet wurde */
  quelle?: string[];
  /** Platzhalter aus dem Starter-Set (noch nicht aus Fotos abgeleitet) */
  starter?: boolean;
}

export interface FarbEintrag extends ArchivEintrag {
  hex: string;
  /** Metallic-Effekt (Gold, Silber …) */
  metallic?: boolean;
}

export interface FormEintrag extends ArchivEintrag {
  /** Umriss in der Draufsicht, normiert auf Breite 2 (x von -1 bis 1); z zeigt zum Betrachter */
  umriss: () => Array<[number, number]>;
}

export type UeberzugTextur = 'glatt' | 'buttercreme' | 'naked' | 'gekaemmt' | 'rustikal';

export interface UeberzugEintrag extends ArchivEintrag {
  beschreibung: string;
  /** Radius der oberen Kante in cm (Fondant rund, Buttercreme scharf) */
  kante: number;
  rauheit: number;
  /** 0…1 Klarlack-Glanz (Ganache, Spiegelglasur) */
  glanz: number;
  /** 0…1 samtiger Schimmer */
  samt: number;
  textur: UeberzugTextur;
  /** zweifarbige Oberfläche, die zweite Farbe steht in der Etage */
  farbspiel?: 'verlauf' | 'aquarell' | 'marmor';
}

export interface BorduereEintrag extends ArchivEintrag {
  art: 'keine' | 'perlen' | 'tupfen' | 'muscheln' | 'band' | 'gras' | 'rosetten' | 'girlande' | 'welle';
  /** Größe eines Elements in cm */
  groesse: number;
}

export interface StreuselEintrag extends ArchivEintrag {
  art: 'keine' | 'staebchen' | 'perlen' | 'konfetti' | 'sterne' | 'mandeln' | 'raspel' | 'krokant' | 'blattgold';
  /** feste Farben (Mandelblättchen, Schokoraspel) statt einer wählbaren Palette */
  farben?: string[];
}

export interface StreuselPalette extends ArchivEintrag {
  farben: string[];
  metallic?: boolean;
}

export type TopperGruppe = 'fruechte' | 'blumen' | 'suesses' | 'schmuck' | 'figuren';

export interface TopperEintrag extends ArchivEintrag {
  /** Schlüssel der 3D-Bauanleitung im Renderer */
  bau: string;
  /** Platzbedarf (Radius) in cm */
  radius: number;
  /** ob die gewählte Farbe verwendet wird (Beeren haben feste Farben) */
  faerbbar: boolean;
  standardFarbe: string;
  gruppe: TopperGruppe;
  /** passender Anfang, wenn die Deko neu gewählt wird */
  start?: { anordnung: TopperAnordnung; anzahl: number };
  /** Handarbeit je Stück im Verhältnis zu einem einfachen Teil wie einer Erdbeere (Standard 1) */
  arbeit?: number;
  /** Einzelstück mit Vorderseite: schaut nach vorn statt zufällig gedreht */
  figur?: boolean;
}

export interface SymbolEbene {
  /** SVG-Pfad im Koordinatensystem 0…100 */
  d: string;
  /** 'farbe' / 'farbe2' = vom Kunden wählbar, sonst fester Hex-Wert */
  farbe: 'farbe' | 'farbe2' | string;
  /** Stapelhöhe: 0 = Grundform, 1 = liegt darauf … */
  ebene: number;
}

export interface SymbolEintrag extends ArchivEintrag {
  kategorie: string;
  ebenen: SymbolEbene[];
  /** ob eine zweite Farbe wählbar ist */
  zweifarbig?: boolean;
}

export interface SchriftEintrag extends ArchivEintrag {
  /** CSS-Schriftfamilie */
  familie: string;
  stil: 'schreibschrift' | 'druckschrift' | 'verspielt';
  /** URL der Schriftdatei (woff) */
  datei: string;
}

export interface SchildEintrag extends ArchivEintrag {
  art: 'kein' | 'oval' | 'rechteck' | 'geschweift' | 'wolke' | 'banner';
}

export interface AuflegerMotiv extends ArchivEintrag {
  /** zeichnet das Beispielmotiv auf eine quadratische Zeichenfläche */
  zeichne: (ctx: CanvasRenderingContext2D, groesse: number) => void;
}

export interface PlatteEintrag extends ArchivEintrag {
  art: 'keine' | 'karton' | 'holz' | 'staender';
  farbe: string;
  metallic?: boolean;
}

export type ThemaGruppe = 'schlicht' | 'geburtstag' | 'kinder' | 'feste';

export interface ThemaEintrag extends ArchivEintrag {
  anlass: string;
  /** Gruppe für den Filter auf der Startseite */
  gruppe: ThemaGruppe;
  beschreibung: string;
  konfig: KuchenKonfig;
}

/** Abschnitt im Bedienfeld, zu dem ein Klick auf die 3D-Vorschau springt. */
export interface BedienZiel {
  abschnitt: 'form' | 'geschmack' | 'ueberzug' | 'rand' | 'schrift' | 'aufleger' | 'motive' | 'deko' | 'platte';
  /** Etage, die im Bedienfeld ausgewählt wird */
  etage?: number;
  /** data-anker des Bedienelements (uid einer Karte oder z. B. 'drip') */
  anker?: string;
  /** Beschriftung beim Darüberfahren */
  text: string;
}

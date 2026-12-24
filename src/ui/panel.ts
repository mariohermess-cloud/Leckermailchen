import { archiv, finde } from '../archiv';
import {
  etageEntfernen,
  etageHinzufuegen,
  GRENZEN,
  kopie,
  neueSchrift,
  neuerTopper,
  neuesSymbol,
} from '../modell/konfig';
import type {
  BedienZiel,
  AuflegerKonfig,
  AuflegerMotiv,
  BorduereKonfig,
  EtageKonfig,
  KuchenKonfig,
  Ort,
  SchriftKonfig,
  SchriftOrt,
  StreuselBereich,
  SymbolEintrag,
  SymbolKonfig,
  TopperAnordnung,
  ThemaGruppe,
  TopperGruppe,
  TopperKonfig,
} from '../modell/typen';
import { kosten } from '../kosten/speicher';
import { preisAufteilung } from '../kosten/aufteilung';
import { berechne, euro, flaecheJePortion, formFlaeche } from '../kosten/rechner';
import { vorlagenBild } from '../archiv/vorlagenBilder';
import { dekoBild } from '../archiv/dekoBilder';
import { FUELLUNG_FARBEN, TEIG_FARBEN } from '../render/anschnitt';
import { groesseFuerGaeste } from '../modell/gaeste';
import { fuerGaeste } from '../modell/groesse';
import { auswahl, farbwahl, feld, h, kacheln, knopf, prozent, regler, schalter, svg, textfeld } from './elemente';
import { galerieBild, galerieVorschau, motivGalerie } from '../archiv/galerieBilder';
import { echtesFoto } from '../archiv/echteFotos';
import { anfrageAbschicken, beiBelegung, belegungLaden, belegungStand, direktMoeglich } from '../ki/anfragen';
import { BACKSTUBE_ORT } from '../modell/entfernung';
import { datumText, STATUS_TEXT, tagStatus, vorlaufTage } from '../modell/kalender';
import { linkOhneFoto, teilenLink } from '../modell/link';
import { anfrageKopieren, anfrageSenden, zusammenfassung } from './anfrage';
import { kalender, kalenderLegende } from './kalender';
import { kontaktFehler, kontaktFelder, type Kontakt } from './kontaktfelder';
import { ortsuche } from './ortsuche';
import { schneideplanDialog } from './schneideplan';
import { zeichnungZuschneiden } from './zuschneiden';
import { anfrageZaehlen, zaehle } from '../ki/statistik';
import { kiVorschlag, lokalerVorschlag, serverAdresse, vorschlagAnwenden } from '../ki/wunsch';
import { bildEinlesen } from './bild';
import { dialog } from './dialog';
import type { Store } from './store';

export interface PanelAktionen {
  ansichtZuruecksetzen: () => void;
  /** Maßpfeile für einen Schriftzug in der Vorschau ein-/ausblenden (null = aus) */
  zeigeMasse: (uid: string | null) => void;
  bildSpeichern: () => void;
  /** ein Stück herausnehmen, um Teig und Füllung zu zeigen */
  anschneiden: (an: boolean) => void;
  /** false, wenn der Browser keine 3D-Ansicht kann */
  hat3d: boolean;
  ar: () => void;
  teilen: () => void;
}

/** Plätze für einzelne Figuren, der Reihe nach vergeben */
const FREIE_PLAETZE: Array<[number, number]> = [[0, 0], [-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5], [-0.45, -0.45], [0.45, -0.45]];

/** Der Weg durch den Konfigurator; jeder Abschnitt gehört zu genau einem Schritt. */
const SCHRITTE = [
  { id: 'vorlage', name: 'Vorlage', abschnitte: ['themen', 'wunsch'] },
  { id: 'groesse', name: 'Größe', abschnitte: ['form', 'platte'] },
  { id: 'geschmack', name: 'Geschmack', abschnitte: ['geschmack', 'allergien'] },
  { id: 'aussehen', name: 'Aussehen', abschnitte: ['ueberzug', 'rand', 'deko'] },
  { id: 'text', name: 'Schrift', abschnitte: ['schrift', 'aufleger', 'motive'] },
  { id: 'anfrage', name: 'Anfrage', abschnitte: ['preis', 'lieferung', 'anfrage'] },
] as const;

/** Baut das Bedienfeld vollständig aus dem Archiv auf – neue Archiv-Einträge erscheinen automatisch. */
export class Panel {
  /** welche Abschnitte aufgeklappt sind (bleibt über Neuaufbau erhalten) */
  private offen = new Set<string>(['themen', 'form', 'geschmack', 'allergien', 'ueberzug', 'rand', 'schrift', 'aufleger', 'preis', 'lieferung', 'anfrage']);
  private schritt = 0;
  private preisEl: HTMLElement | null = null;
  private preisListe: HTMLElement | null = null;
  private letzterPreis = 0;
  private schnittVonHand: boolean | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly store: Store,
    private readonly aktionen: PanelAktionen,
  ) {
    store.abonnieren((_k, struktur) => {
      if (struktur) this.render();
      else this.preisAktualisieren();
    });
    kosten.abonnieren(() => this.render());
    beiBelegung(() => this.render());
    void belegungLaden();
    this.render();
  }

  private get k(): KuchenKonfig {
    return this.store.konfig;
  }

  private get etage(): EtageKonfig {
    return this.k.etagen[this.store.aktiveEtage];
  }

  /** Wert ändern, Vorschau aktualisieren (Bedienfeld bleibt stehen). */
  private setze = (fn: (k: KuchenKonfig) => void) => this.store.aendern(fn, false);
  /** Wert ändern und Bedienfeld neu aufbauen (wenn andere Bedienelemente erscheinen). */
  private umbau = (fn: (k: KuchenKonfig) => void) => this.store.aendern(fn, true);

  /** Wechselt den Schritt; beim Geschmack wird die Torte von selbst angeschnitten. */
  geheZu(i: number): void {
    this.schritt = Math.max(0, Math.min(SCHRITTE.length - 1, i));
    this.schnittVonHand = null;
    this.render();
    this.host.querySelector('.schritt-inhalt')?.scrollTo({ top: 0 });
  }

  private get angeschnitten(): boolean {
    return this.schnittVonHand ?? SCHRITTE[this.schritt].id === 'geschmack';
  }

  render(): void {
    const alt = this.host.querySelector('.schritt-inhalt');
    const scroll = alt?.scrollTop ?? 0;
    const fokus = this.host.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.fokus : undefined;
    const bau: Record<string, () => HTMLElement | null> = {
      themen: () => this.abschnitt('themen', 'Womit möchtest du anfangen?', this.themen()),
      wunsch: () => this.abschnitt('wunsch', 'Nichts dabei? Beschreib deine Torte', [this.wunschAssistent()]),
      form: () => this.abschnitt('form', 'Form & Größe', this.form()),
      platte: () => this.abschnitt('platte', 'Tortenplatte', this.platte()),
      geschmack: () => this.abschnitt('geschmack', 'Teig & Füllung', this.geschmack()),
      allergien: () => (kosten.daten.einstellungen.allergieOptionen.some((o) => o.aktiv) ? this.abschnitt('allergien', 'Allergien & Ernährung', this.allergien(), this.k.allergien.length) : null),
      ueberzug: () => this.abschnitt('ueberzug', 'Überzug & Farbe', this.ueberzug()),
      rand: () => this.abschnitt('rand', 'Bordüren & Drip', this.rand()),
      deko: () => this.abschnitt('deko', 'Deko, Figuren & Streusel', this.deko(), this.k.topper.length + (this.k.streusel.typ !== 'keine' ? 1 : 0)),
      schrift: () => this.abschnitt('schrift', 'Schrift, Namen & Zahlen', this.schrift(), this.k.schrift.length),
      aufleger: () => this.abschnitt('aufleger', 'Bild als essbarer Druck', this.aufleger(), this.k.aufleger.aktiv ? 1 : 0),
      motive: () => this.abschnitt('motive', 'Motive aus Fondant', this.motive(), this.k.symbole.length),
      preis: () => (kosten.daten.einstellungen.preisAnzeigen ? this.abschnitt('preis', 'So setzt sich der Preis zusammen', [this.preisDetails()]) : null),
      lieferung: () => this.abschnitt('lieferung', 'Termin & Lieferung', this.lieferung(), this.k.bestellung.lieferung || this.k.bestellung.termin ? 1 : 0),
      anfrage: () => this.abschnitt('anfrage', 'Anfrage senden', this.anfrage()),
    };
    this.preisListe = null;
    const s = SCHRITTE[this.schritt];
    this.host.replaceChildren(
      this.kopf(),
      h('div', { class: 'schritt-inhalt' }, ...s.abschnitte.map((id) => bau[id]()), s.id === 'anfrage' ? this.fuss() : null),
      this.leiste(),
    );
    const neu = this.host.querySelector('.schritt-inhalt')!;
    neu.scrollTop = scroll;
    if (fokus) this.host.querySelector<HTMLElement>(`[data-fokus="${fokus}"]`)?.focus({ preventScroll: true });
    const reiter = this.host.querySelector<HTMLElement>('.schritte [aria-current]');
    if (reiter?.parentElement) reiter.parentElement.scrollLeft = reiter.offsetLeft - (reiter.parentElement.clientWidth - reiter.offsetWidth) / 2;
    this.aktionen.anschneiden(this.angeschnitten);
  }

  /** Marke, Werkzeuge und die Schritte. */
  private kopf(): HTMLElement {
    const werkzeug = (name: string, pfad: string, klick: () => void, aktiv: boolean, gedrueckt?: boolean) => {
      const b = h('button', { type: 'button', class: 'werkzeug', 'aria-label': name, title: name, 'data-fokus': name, 'aria-pressed': gedrueckt === undefined ? undefined : String(gedrueckt) }, linie(pfad));
      b.disabled = !aktiv;
      b.addEventListener('click', klick);
      return b;
    };
    const schritte = h('nav', { class: 'schritte', 'aria-label': 'Schritte' });
    SCHRITTE.forEach((x, i) => {
      const b = h('button', { type: 'button', 'data-fokus': `schritt-${x.id}`, 'aria-current': i === this.schritt ? 'step' : undefined, class: i < this.schritt ? 'fertig' : '' }, x.name);
      b.addEventListener('click', () => this.geheZu(i));
      schritte.append(b);
    });
    return h(
      'header',
      { class: 'panel-kopf' },
      h(
        'div',
        { class: 'panel-zeile' },
        h('a', { href: '#start', class: 'marke', 'aria-label': 'Leckermailchen, zur Startseite' }, 'Leckermailchen'),
        this.aktionen.hat3d ? this.schnittTaste() : null,
        werkzeug('Rückgängig', 'M9 7 4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-2', () => this.store.rueckgaengig(), this.store.kannZurueck),
        werkzeug('Wiederholen', 'M15 7l4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h2', () => this.store.wiederholen(), this.store.kannVor),
      ),
      schritte,
    );
  }

  private schnittTaste(): HTMLElement {
    const b = h('button', { type: 'button', class: 'werkzeug breit', 'aria-pressed': String(this.angeschnitten), 'data-fokus': 'anschneiden' }, linie('M3 11.5 14.500 5C18.500 6 21 8.500 21 11.500V19H3zM3 11.500h18M3 15.200h18'), 'Anschneiden');
    b.addEventListener('click', () => {
      this.schnittVonHand = !this.angeschnitten;
      this.render();
    });
    return b;
  }

  /** Bleibt unten sichtbar: Preis und der nächste Schritt. */
  private leiste(): HTMLElement {
    const letzter = this.schritt === SCHRITTE.length - 1;
    const senden = this.gesendet ? 'Anfrage gesendet' : this.sendet ? 'Wird gesendet …' : direktMoeglich() ? 'Anfrage abschicken' : kosten.daten.einstellungen.anfrageEmail.trim() ? 'Anfrage senden' : 'Anfrage kopieren';
    const weiter = letzter
      ? knopf(senden, () => this.absenden(), 'haupt gross')
      : knopf(`Weiter: ${SCHRITTE[this.schritt + 1].name}`, () => this.geheZu(this.schritt + 1), 'haupt gross');
    weiter.disabled = letzter && (this.sendet || !!this.gesendet);
    weiter.dataset.fokus = 'weiter';
    this.preisEl = kosten.daten.einstellungen.preisAnzeigen ? h('div', { class: 'preis', 'aria-live': 'polite' }) : null;
    this.preisAktualisieren();
    return h('div', { class: 'leiste' }, this.preisEl, weiter);
  }

  /** Öffnet den Abschnitt zu einem angeklickten Teil der Torte und hebt das Bedienelement hervor. */
  springeZu(z: BedienZiel): void {
    if (z.etage !== undefined) this.store.aktiveEtage = Math.min(z.etage, this.k.etagen.length - 1);
    this.offen.add(z.abschnitt);
    const i = SCHRITTE.findIndex((x) => (x.abschnitte as readonly string[]).includes(z.abschnitt));
    if (i >= 0 && i !== this.schritt) {
      this.schritt = i;
      this.schnittVonHand = null;
    }
    this.render();
    const sektion = this.host.querySelector<HTMLElement>(`[data-abschnitt="${z.abschnitt}"]`);
    if (!sektion) return;
    const ziel = (z.anker ? sektion.querySelector<HTMLElement>(`[data-anker="${CSS.escape(z.anker)}"]`) : null) ?? sektion;
    ziel.scrollIntoView({ block: z.anker ? 'center' : 'start', behavior: 'smooth' });
    ziel.classList.remove('angesprungen');
    void ziel.offsetWidth;
    ziel.classList.add('angesprungen');
  }

  private abschnitt(id: string, titel: string, inhalt: Node[], anzahl = 0): HTMLElement {
    const details = h(
      'details',
      { class: 'abschnitt', open: this.offen.has(id), 'data-abschnitt': id },
      h('summary', {}, h('span', {}, titel), anzahl > 0 ? h('span', { class: 'zahl' }, String(anzahl)) : null),
      h('div', { class: 'abschnitt-inhalt' }, ...inhalt),
    );
    details.addEventListener('toggle', () => {
      if (details.open) this.offen.add(id);
      else this.offen.delete(id);
    });
    return details;
  }

  /* ---------- Vorlagen ---------- */

  private themaGruppe: ThemaGruppe | 'alle' = 'alle';

  private themen(): Node[] {
    const filter = h('div', { class: 'motiv-filter', role: 'group', 'aria-label': 'Vorlagen filtern' });
    for (const [id, name] of archiv.themaGruppen) {
      const b = h('button', { type: 'button', class: id === this.themaGruppe ? 'aktiv' : '', 'aria-pressed': String(id === this.themaGruppe), 'data-fokus': `themagruppe-${id}` }, name);
      b.addEventListener('click', () => {
        this.themaGruppe = id;
        this.render();
      });
      filter.append(b);
    }
    const raster = h('div', { class: 'themen' });
    for (const thema of archiv.themen.filter((t) => this.themaGruppe === 'alle' || t.gruppe === this.themaGruppe)) {
      const bild = vorlagenBild(thema.id);
      const karte = h(
        'button',
        { type: 'button', class: `thema${this.k.thema === thema.id ? ' aktiv' : ''}`, title: thema.beschreibung, 'aria-pressed': String(this.k.thema === thema.id), 'data-fokus': `thema-${thema.id}` },
        bild ? h('img', { src: bild, alt: '', width: 420, height: 420, loading: 'lazy' }) : null,
        h('strong', {}, thema.name),
        kosten.daten.einstellungen.preisAnzeigen ? h('small', {}, `ca. ${Math.round(berechne(thema.konfig, kosten.daten).preis)} €`) : h('small', {}, thema.anlass),
      );
      karte.addEventListener('click', () => {
        this.store.ersetzen(thema.konfig);
        this.aktionen.ansichtZuruecksetzen();
        zaehle('vorlage', thema.id);
      });
      raster.append(karte);
      const echt = this.k.thema === thema.id ? echtesFoto(thema.id) : null;
      if (echt) raster.append(h('figure', { class: 'echtes-foto' }, h('img', { src: echt.bild, alt: echt.text, loading: 'lazy' }), h('figcaption', {}, h('strong', {}, 'Ähnlich schon gebacken'), echt.text)));
    }
    return [filter, raster];
  }

  private wunschText = '';
  private wunschBild: string | null = null;
  private wunschAntwort = '';

  /** Kundenwunsch in eigenen Worten → Tortenvorschlag (KI über den Server, sonst Stichwort-Assistent). */
  private wunschAssistent(): HTMLElement {
    const mitKi = !!serverAdresse();
    const text = h('textarea', { rows: 3, maxlength: 1500, placeholder: 'z. B. „Dino-Torte in Grün für Paul, 6 Jahre, ca. 15 Kinder, mit Vulkan“' });
    text.value = this.wunschText;
    text.addEventListener('input', () => (this.wunschText = text.value));
    const antwort = h('p', { class: 'wunsch-antwort', 'aria-live': 'polite' }, this.wunschAntwort);
    antwort.hidden = !this.wunschAntwort;
    const los = knopf(mitKi ? 'Torte vorschlagen ✨' : 'Torte vorschlagen', () => {
      const eingabe = this.wunschText.trim();
      if (!eingabe && !this.wunschBild) return text.focus();
      los.disabled = true;
      los.textContent = 'Einen Moment …';
      const vorschlag = mitKi ? kiVorschlag(eingabe, this.wunschBild) : Promise.resolve(lokalerVorschlag(eingabe));
      void vorschlag
        .then((v) => {
          this.wunschAntwort = v.erklaerung;
          this.store.ersetzen(vorschlagAnwenden(v));
          this.aktionen.ansichtZuruecksetzen();
          zaehle('wunsch', mitKi ? 'ki' : 'lokal');
        })
        .catch((e: Error) => {
          // ohne erreichbaren Server: Stichwort-Assistent als Ersatz
          const v = lokalerVorschlag(eingabe);
          this.wunschAntwort = `${e.message} Hier ein einfacher Vorschlag: ${v.erklaerung}`;
          this.store.ersetzen(vorschlagAnwenden(v));
        })
        .finally(() => this.render());
    }, 'haupt');
    const teile: Node[] = [
      h('strong', {}, 'Beschreib deine Wunschtorte'),
      h('span', { class: 'wunsch-modus' }, mitKi ? 'KI-Assistent – versteht freie Beschreibungen und Fotos' : 'Schnell-Assistent – erkennt Thema, Farbe, Alter, Name und Gästezahl'),
      text,
    ];
    if (mitKi) {
      const datei = h('input', { type: 'file', accept: 'image/*', class: 'versteckt' });
      datei.addEventListener('change', () => {
        const f = datei.files?.[0];
        if (f) void bildEinlesen(f, 1024, 0.82).then((url) => ((this.wunschBild = url), this.render()));
      });
      teile.push(
        h(
          'div',
          { class: 'knopfreihe' },
          knopf(this.wunschBild ? 'Anderes Inspirationsfoto' : '+ Inspirationsfoto', () => datei.click()),
          this.wunschBild ? knopf('Foto entfernen', () => ((this.wunschBild = null), this.render()), 'klein') : null,
          datei,
        ),
      );
    }
    teile.push(los, antwort);
    return h('div', { class: 'karte wunsch', 'data-anker': 'wunsch' }, ...teile);
  }

  /* ---------- Form & Größe ---------- */

  private etagenLeiste(): HTMLElement | null {
    if (this.k.etagen.length < 2) return null;
    const leiste = h('div', { class: 'etagen-leiste', role: 'tablist', 'aria-label': 'Etage wählen' });
    this.k.etagen.forEach((_e, i) => {
      const tab = h('button', { type: 'button', role: 'tab', class: i === this.store.aktiveEtage ? 'aktiv' : '', 'aria-selected': i === this.store.aktiveEtage }, `Etage ${i + 1}${i === 0 ? ' (unten)' : ''}`);
      tab.addEventListener('click', () => {
        this.store.aktiveEtage = i;
        this.render();
      });
      leiste.append(tab);
    });
    return leiste;
  }

  private gaesteHinweis: HTMLElement | null = null;

  /** „Wie viele Gäste?“ → passende Größe und Etagenzahl vorschlagen */
  private gaesteRechner(): HTMLElement {
    const b = this.k.bestellung;
    const eingabe = h('input', { type: 'number', min: 1, max: 400, step: 1, inputmode: 'numeric', value: b.gaeste || '', placeholder: 'z. B. 25', class: 'gaeste-zahl', 'aria-label': 'Anzahl Gäste' });
    const portion = h('select', { 'aria-label': 'Portionsgröße' });
    for (const [id, name] of [
      ['normal', 'normale Stücke'],
      ['klein', 'kleine Stücke (Buffet)'],
    ] as const) {
      const o = h('option', { value: id }, name);
      o.selected = b.portion === id;
      portion.append(o);
    }
    portion.addEventListener('change', () => this.setze((k) => (k.bestellung.portion = portion.value as 'normal' | 'klein')));
    const vorschlagen = () => {
      const gaeste = Math.round(Number(eingabe.value));
      if (!gaeste || gaeste < 1) {
        eingabe.focus();
        return;
      }
      this.store.aktiveEtage = 0;
      this.umbau((k) => {
        k.bestellung.portion = portion.value as 'normal' | 'klein';
        k.etagen = fuerGaeste(k, gaeste, kosten.daten).etagen;
        k.bestellung.gaeste = gaeste;
      });
    };
    eingabe.addEventListener('keydown', (e) => e.key === 'Enter' && vorschlagen());
    this.gaesteHinweis = h('p', { class: 'hinweis' });
    this.gaesteHinweisAktualisieren();
    return h(
      'div',
      { class: 'karte gaeste', 'data-anker': 'gaeste' },
      h('strong', {}, 'Wie viele Gäste?'),
      h('div', { class: 'gaeste-reihe' }, eingabe, portion, knopf('Größe vorschlagen', vorschlagen, 'haupt')),
      this.gaesteHinweis,
    );
  }

  private gaesteHinweisAktualisieren(): void {
    if (!this.gaesteHinweis) return;
    const { portionen } = berechne(this.k, kosten.daten);
    const gaeste = this.k.bestellung.gaeste;
    const masse = this.k.etagen.map((e) => `Ø ${e.durchmesser}`).join(' / ');
    let text = `Aktuell: ${this.k.etagen.length} ${this.k.etagen.length === 1 ? 'Etage' : 'Etagen'} (${masse} cm) – reicht für ca. ${portionen} Stück.`;
    if (gaeste && portionen >= gaeste) text += ` ✓ Passt für ${gaeste} Gäste.`;
    else if (gaeste) {
      const flaeche = flaecheJePortion(kosten.daten.einstellungen.portionFlaeche, this.k.bestellung.portion);
      const einheit = formFlaeche(this.k.form);
      const groesste = groesseFuerGaeste(gaeste, flaeche, einheit).reduce((summe, d) => summe + einheit * (d / 2) ** 2, 0) / flaeche;
      text +=
        groesste >= gaeste
          ? ` ⚠ Für ${gaeste} Gäste zu klein – „Größe vorschlagen“ tippen.`
          : ` ⚠ Selbst die größte Torte reicht nur für ca. ${Math.floor(groesste)} Stück. Wähle „kleine Stücke“ oder frag uns nach einer zusätzlichen Blechtorte.`;
    }
    this.gaesteHinweis.textContent = text;
  }

  private form(): Node[] {
    const formen = archiv.formen.map((f) => {
      const punkte = f.umriss();
      const d = 'M' + punkte.map(([x, z]) => `${x.toFixed(3)} ${z.toFixed(3)}`).join('L') + 'Z';
      return { id: f.id, name: f.name, bild: svg('-1.15 -1.15 2.3 2.3', [{ d, fill: 'currentColor' }]) };
    });
    const anzahl = this.k.etagen.length;
    const zaehler = h(
      'div',
      { class: 'zaehler' },
      knopf('−', () => this.umbau(etageEntfernen), 'rund'),
      h('span', {}, `${anzahl} ${anzahl === 1 ? 'Etage' : 'Etagen'}`),
      knopf('+', () => this.umbau(etageHinzufuegen), 'rund'),
    );
    (zaehler.firstChild as HTMLButtonElement).disabled = anzahl <= 1;
    (zaehler.lastChild as HTMLButtonElement).disabled = anzahl >= GRENZEN.etagenMax;

    const i = this.store.aktiveEtage;
    const d = GRENZEN.durchmesser;
    const min = d.min + (anzahl - 1 - i) * GRENZEN.etagenStufe;
    const max = i === 0 ? d.max : this.k.etagen[i - 1].durchmesser - GRENZEN.etagenStufe;
    return [
      this.gaesteRechner(),
      kacheln('Form', this.k.form, formen, (id) => this.setze((k) => (k.form = id)), 'formen'),
      feld('Etagen', zaehler),
      this.etagenLeiste(),
      regler(this.k.form === 'rund' ? 'Durchmesser' : 'Breite', this.etage.durchmesser, { min, max: Math.max(min, max), schritt: d.schritt, einheit: ' cm' }, (w) =>
        this.setze((k) => (k.etagen[i].durchmesser = w)),
      ),
      regler('Höhe', this.etage.hoehe, { ...GRENZEN.hoehe, einheit: ' cm' }, (w) => this.setze((k) => (k.etagen[i].hoehe = w))),
    ].filter((n): n is HTMLElement => n !== null);
  }

  /* ---------- Überzug & Farbe ---------- */

  private ueberzug(): Node[] {
    const i = this.store.aktiveEtage;
    return [
      this.etagenLeiste(),
      kacheln(
        'Überzug',
        this.etage.ueberzug,
        archiv.ueberzuege.map((u) => ({ id: u.id, name: u.name, titel: u.beschreibung })),
        (id) => this.umbau((k) => (k.etagen[i].ueberzug = id)),
        'text',
      ),
      farbwahl('Farbe des Kuchens', this.etage.farbe, (hex) => this.setze((k) => (k.etagen[i].farbe = hex))),
      finde(archiv.ueberzuege, this.etage.ueberzug).farbspiel ? farbwahl('Zweite Farbe', this.etage.farbe2, (hex) => this.setze((k) => (k.etagen[i].farbe2 = hex))) : null,
    ].filter((n): n is HTMLElement => n !== null);
  }

  private galerieThema = 'Alle';

  /** Motivkatalog der Backstube (Trend zuerst) und frei gezeichnete Beispielmotive als Bildkacheln. */
  private motivWahl(): HTMLElement {
    const a = this.k.aufleger;
    const raster = h('div', { class: 'motivwahl', role: 'radiogroup', 'aria-label': 'Motiv' });
    const kachel = (name: string, bild: string, aktiv: boolean, trend: boolean, waehle: () => void) => {
      const b = h(
        'button',
        { type: 'button', class: `motiv-kachel${aktiv ? ' aktiv' : ''}`, 'aria-pressed': aktiv, title: name },
        h('img', { src: bild, alt: '', loading: 'lazy' }),
        h('span', {}, name),
        trend ? h('em', { class: 'trend' }, 'Trend') : null,
      );
      b.addEventListener('click', waehle);
      raster.append(b);
    };
    const katalog = kosten.daten.katalog.filter((m) => m.aktiv).sort((x, y) => Number(y.trend) - Number(x.trend) || x.thema.localeCompare(y.thema, 'de'));
    for (const m of katalog) {
      kachel(m.name, m.bild, a.katalog === m.id, m.trend, () => {
        zaehle('katalog', m.id);
        this.umbau((k) => {
          k.aufleger.bild = m.bild;
          k.aufleger.katalog = m.id;
          k.aufleger.galerie = null;
        });
      });
    }
    const themen = [...new Set(motivGalerie.map((m) => m.thema))];
    const filter = h('div', { class: 'motiv-filter' });
    for (const t of ['Alle', ...themen]) {
      const b = h('button', { type: 'button', class: t === this.galerieThema ? 'aktiv' : '' }, t);
      b.addEventListener('click', () => {
        this.galerieThema = t;
        this.render();
      });
      filter.append(b);
    }
    for (const m of motivGalerie) {
      if (this.galerieThema !== 'Alle' && m.thema !== this.galerieThema) continue;
      kachel(m.name, galerieVorschau(m.id), a.galerie === m.id, false, () => {
        zaehle('galerie', m.id);
        this.umbau((k) => {
          k.aufleger.bild = galerieBild(m.id);
          k.aufleger.galerie = m.id;
          k.aufleger.katalog = null;
        });
      });
    }
    for (const m of archiv.auflegerMotive) {
      if (this.galerieThema !== 'Alle') continue;
      kachel(m.name, motivVorschau(m), a.bild === null && a.motiv === m.id, false, () =>
        this.umbau((k) => {
          k.aufleger.bild = null;
          k.aufleger.katalog = null;
          k.aufleger.galerie = null;
          k.aufleger.motiv = m.id;
        }),
      );
    }
    return h('div', { class: 'feld' }, h('span', { class: 'feld-name' }, `Motiv wählen (${motivGalerie.length + katalog.length} Motive)`), filter, raster);
  }

  /* ---------- Teig & Füllung ---------- */

  private geschmack(): Node[] {
    const i = this.store.aktiveEtage;
    const rezepte = kosten.daten.rezepte;
    const e = this.etage;
    const grund = berechne(this.k, kosten.daten).preis;
    // Aufpreis jeder Sorte gegenüber der aktuellen Wahl
    const kachelListe = (titel: string, wert: string, farben: Record<string, string>, ersatz: string, sorten: Array<{ id: string; name: string }>, setze: (e: EtageKonfig, id: string) => void) => {
      const raster = h('div', { class: 'sorten', role: 'radiogroup', 'aria-label': titel });
      for (const r of sorten) {
        const probe = kopie(this.k);
        setze(probe.etagen[i], r.id);
        const d = Math.round(berechne(probe, kosten.daten).preis - grund);
        const b = h(
          'button',
          { type: 'button', class: `sorte${r.id === wert ? ' aktiv' : ''}`, role: 'radio', 'aria-checked': String(r.id === wert), 'data-fokus': `sorte-${r.id}` },
          h('i', { style: `--ton:${r.id === 'keine' ? 'transparent' : (farben[r.id] ?? ersatz)}` }),
          h('span', {}, r.name),
          kosten.daten.einstellungen.preisAnzeigen && r.id !== wert ? h('small', {}, d === 0 ? 'gleicher Preis' : `${d > 0 ? '+' : '−'} ${Math.abs(d)} €`) : null,
        );
        b.addEventListener('click', () => this.umbau((k) => setze(k.etagen[i], r.id)));
        raster.append(b);
      }
      return h('div', { class: 'feld', 'data-anker': titel === 'Teig' ? 'teig' : 'fuellung' }, h('span', { class: 'feld-name' }, titel), raster);
    };
    const teige = rezepte.filter((r) => r.art === 'teig');
    const fuellungen = [...rezepte.filter((r) => r.art === 'fuellung'), { id: 'keine', name: 'Ohne Füllung' }];
    return [
      this.etagenLeiste(),
      teige.length ? kachelListe('Teig', e.teig, TEIG_FARBEN, '#efcd86', teige, (x, id) => (x.teig = id)) : null,
      kachelListe('Füllung', e.fuellung, FUELLUNG_FARBEN, '#fbf1d8', fuellungen, (x, id) => (x.fuellung = id)),
      this.aktionen.hat3d ? h('p', { class: 'hinweis' }, 'Die Torte ist angeschnitten, damit du Teig und Füllung siehst. Mit „Anschneiden“ oben zeigst du sie wieder ganz.') : null,
    ].filter((n): n is HTMLElement => n !== null);
  }

  /* ---------- Bordüren & Drip ---------- */

  private borduere(titel: string, lies: (e: EtageKonfig) => BorduereKonfig): Node[] {
    const i = this.store.aktiveEtage;
    const b = lies(this.etage);
    const teile: Node[] = [
      auswahl(titel, b.typ, archiv.bordueren, (id) => this.umbau((k) => (lies(k.etagen[i]).typ = id))),
    ];
    (teile[0] as HTMLElement).dataset.anker = titel === 'Bordüre unten' ? 'borduereUnten' : 'borduereOben';
    if (b.typ !== 'keine') teile.push(farbwahl(`Farbe (${titel})`, b.farbe, (hex) => this.setze((k) => (lies(k.etagen[i]).farbe = hex))));
    return teile;
  }

  private rand(): Node[] {
    const i = this.store.aktiveEtage;
    const drip = this.etage.drip;
    const teile: Array<Node | null> = [
      this.etagenLeiste(),
      ...this.borduere('Bordüre unten', (e) => e.borduereUnten),
      ...this.borduere('Bordüre oben', (e) => e.borduereOben),
      h('hr', {}),
      anker(schalter('Drip (Tropfglasur)', drip.aktiv, (an) => this.umbau((k) => (k.etagen[i].drip.aktiv = an))), 'drip'),
    ];
    if (drip.aktiv) {
      teile.push(
        farbwahl('Farbe des Drips', drip.farbe, (hex) => this.setze((k) => (k.etagen[i].drip.farbe = hex))),
        schalter('Oberseite mit Glasur bedecken', drip.deckel !== false, (an) => this.setze((k) => (k.etagen[i].drip.deckel = an))),
        regler('Länge der Tropfen', drip.laenge, { min: 0, max: 1, schritt: 0.05, format: prozent }, (w) => this.setze((k) => (k.etagen[i].drip.laenge = w))),
        regler('Anzahl der Tropfen', drip.dichte, { min: 0, max: 1, schritt: 0.05, format: prozent }, (w) => this.setze((k) => (k.etagen[i].drip.dichte = w))),
      );
    }
    return teile.filter((n): n is Node => n !== null);
  }

  /* ---------- Schrift, Namen & Zahlen ---------- */

  private karte(titel: string, inhalt: Node[], entfernen: () => void, anker?: string): HTMLElement {
    return h(
      'div',
      { class: 'karte', 'data-anker': anker },
      h('div', { class: 'karte-kopf' }, h('strong', {}, titel), knopf('Entfernen', entfernen, 'klein')),
      ...inhalt,
    );
  }

  private schriftKarte(s: SchriftKonfig, index: number): HTMLElement {
    const lies = (k: KuchenKonfig) => k.schrift[index];
    const orte: Array<{ id: SchriftOrt; name: string }> = [
      { id: 'oben', name: 'Liegt auf der Torte' },
      { id: 'stehend', name: 'Steht auf der Torte (z. B. Zahl)' },
      { id: 'stecker', name: 'Stecker auf Stäbchen' },
      { id: 'seite', name: 'An der Seitenwand' },
    ];
    const schriften = h('div', { class: 'schriften', role: 'radiogroup', 'aria-label': 'Schriftart' });
    for (const schrift of archiv.schriften) {
      const b = h('button', { type: 'button', class: `schrift${schrift.id === s.schrift ? ' aktiv' : ''}`, style: `font-family:'${schrift.familie}', cursive`, title: schrift.name }, s.text.trim().slice(0, 14) || schrift.name);
      b.addEventListener('click', () => {
        schriften.querySelectorAll('.schrift').forEach((x) => x.classList.remove('aktiv'));
        b.classList.add('aktiv');
        this.setze((k) => (lies(k).schrift = schrift.id));
      });
      schriften.append(b);
    }
    const teile: Node[] = [
      textfeld('Text', s.text, (t) => this.setze((k) => (lies(k).text = t)), 'z. B. Happy Birthday'),
      auswahl('Platzierung', s.ort, orte, (ort) => this.umbau((k) => (lies(k).ort = ort))),
      h('div', { class: 'feld' }, h('span', { class: 'feld-name' }, 'Schriftart'), schriften),
      farbwahl('Farbe der Schrift', s.farbe, (hex) => this.setze((k) => (lies(k).farbe = hex))),
      regler(
        'Größe',
        s.groesse,
        { ...GRENZEN.schriftGroesse, max: s.ort === 'stehend' ? 12 : GRENZEN.schriftGroesse.max, einheit: ' cm', aktiv: (an) => this.aktionen.zeigeMasse(an ? s.uid : null) },
        (w) => this.setze((k) => (lies(k).groesse = w)),
      ),
      h('p', { class: 'hinweis' }, 'Beim Verschieben zeigen Pfeile in der Vorschau, welche Maße gemeint sind.'),
    ];
    if (s.ort === 'oben') {
      teile.push(auswahl('Namensschild', s.schild, archiv.schilder, (id) => this.umbau((k) => (lies(k).schild = id))));
      if (s.schild !== 'kein') teile.push(farbwahl('Farbe des Schilds', s.schildFarbe, (hex) => this.setze((k) => (lies(k).schildFarbe = hex))));
    }
    if (s.ort === 'seite') {
      teile.push(
        this.k.etagen.length > 1
          ? auswahl('Etage', String(s.etage), this.k.etagen.map((_e, i) => ({ id: String(i), name: `Etage ${i + 1}` })), (id) => this.setze((k) => (lies(k).etage = Number(id))))
          : h('span', {}),
        regler('Position rundherum', s.x, { min: -1, max: 1, schritt: 0.02, format: (w) => `${Math.round(w * 180)}°` }, (w) => this.setze((k) => (lies(k).x = w))),
        regler('Höhe an der Wand', s.versatz, { min: -1, max: 1, schritt: 0.05, format: (w) => prozent((w + 1) / 2) }, (w) => this.setze((k) => (lies(k).versatz = w))),
      );
    } else {
      teile.push(
        regler('Links ↔ rechts', s.x, { min: -1, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).x = w))),
        regler('Hinten ↔ vorn', s.versatz, { min: -1, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).versatz = w))),
        regler('Drehung', s.drehung, { min: -180, max: 180, schritt: 5, einheit: '°' }, (w) => this.setze((k) => (lies(k).drehung = w))),
      );
    }
    if (s.ort !== 'stehend' && !(s.ort === 'oben' && s.schild !== 'kein')) {
      teile.push(regler('Bogen', s.bogen, { min: -1, max: 1, schritt: 0.05, format: prozent }, (w) => this.setze((k) => (lies(k).bogen = w))));
    }
    return this.karte(s.text.trim() || 'Schriftzug', teile, () => this.umbau((k) => k.schrift.splice(index, 1)), s.uid);
  }

  private schrift(): Node[] {
    const neu = (teil: Partial<SchriftKonfig>) => () => this.umbau((k) => k.schrift.push(neueSchrift(teil)));
    return [
      ...this.k.schrift.map((s, i) => this.schriftKarte(s, i)),
      h(
        'div',
        { class: 'knopfreihe' },
        knopf('+ Schriftzug', neu({ text: 'Alles Gute', schrift: 'pacifico' })),
        knopf('+ Namensschild', neu({ text: 'Name', schrift: 'dancingScript', schild: 'geschweift', farbe: '#643d22', schildFarbe: '#f2a8c0', versatz: 0.45, groesse: 1.8 })),
        knopf('+ Zahl', neu({ text: '5', schrift: 'fredoka', ort: 'stehend', groesse: 6, farbe: '#e85b9a', x: 0.35, versatz: -0.2 })),
        knopf('+ Happy-Birthday-Stecker', neu({ text: 'Happy Birthday', schrift: 'greatVibes', ort: 'stecker', farbe: '#c9a23a', groesse: 2.4, versatz: -0.5 })),
      ),
    ];
  }

  /* ---------- Fotoaufleger ---------- */

  private aufleger(): Node[] {
    const a = this.k.aufleger;
    const lies = (k: KuchenKonfig): AuflegerKonfig => k.aufleger;
    const teile: Node[] = [schalter('Essbaren Druck verwenden', a.aktiv, (an) => this.umbau((k) => (lies(k).aktiv = an)))];
    if (!a.aktiv) {
      teile.push(h('p', { class: 'hinweis' }, 'Essbarer Druck mit Motiv oder eigenem Foto – als Aufleger oben, über die ganze Oberseite und/oder als Band rund um die Torte.'));
      return teile;
    }
    teile.push(this.motivWahl());
    const datei = h('input', { type: 'file', accept: 'image/*', class: 'versteckt' });
    datei.addEventListener('change', () => {
      const file = datei.files?.[0];
      if (!file) return;
      void bildEinlesen(file).then((url) =>
        this.umbau((k) => {
          lies(k).bild = url;
          lies(k).katalog = null;
          lies(k).galerie = null;
        }),
      );
    });
    const eigenes = a.bild !== null && a.katalog === null && a.galerie === null;
    const hochladen = knopf(eigenes ? 'Anderes Foto wählen' : 'Eigenes Foto hochladen', () => datei.click(), 'haupt');
    hochladen.disabled = !a.rechte;
    const rund = a.form === 'rund' || (a.form === 'ganz' && this.k.form !== 'rechteck');
    const zeichnung = h('input', { type: 'file', accept: 'image/*', class: 'versteckt' });
    zeichnung.addEventListener('change', () => {
      const file = zeichnung.files?.[0];
      zeichnung.value = '';
      if (!file) return;
      void zeichnungZuschneiden(file, rund, (url) => this.umbau((k) => Object.assign(lies(k), { bild: url, katalog: null, galerie: null }))).catch(() => dialog('Bild nicht lesbar', h('p', {}, 'Bitte nimm ein Foto im Format JPG oder PNG.')));
    });
    const malen = knopf('Zeichnung fotografieren', () => zeichnung.click(), 'haupt');
    malen.disabled = !a.rechte;
    const vorlage = knopf('Malvorlage (PDF)', () => void import('../druck/malvorlage').then((m) => m.malvorlage(rund).save('malvorlage-torte.pdf')));
    teile.push(
      h(
        'div',
        { class: 'karte' },
        schalter('Ich besitze die Rechte an meinem Bild (eigenes Foto oder selbst gestaltet – keine geschützten Figuren oder Logos).', a.rechte, (an) =>
          this.umbau((k) => (lies(k).rechte = an)),
        ),
        h('div', { class: 'knopfreihe' }, hochladen, eigenes ? knopf('Foto entfernen', () => this.umbau((k) => (lies(k).bild = null))) : null, datei),
        h('strong', {}, 'Zeichnung deines Kindes'),
        h('p', { class: 'hinweis' }, 'Malvorlage drucken, bemalen lassen, fotografieren. Das Papier wird automatisch weiß.'),
        h('div', { class: 'knopfreihe' }, vorlage, malen, zeichnung),
        h('p', { class: 'hinweis' }, `${direktMoeglich() ? 'Das Foto bleibt auf deinem Gerät, bis du die Anfrage abschickst.' : 'Das Foto bleibt auf deinem Gerät und dient nur der Vorschau.'} Motive mit geschützten Figuren können wir leider nicht drucken.`),
      ),
    );
    teile.push(
      auswahl(
        'Form',
        a.form,
        [
          { id: 'rund', name: 'Rund' },
          { id: 'rechteck', name: 'Rechteckig' },
          { id: 'ganz', name: 'Ganze Oberseite' },
          { id: 'ohne', name: 'Oben frei (nur Seitenband)' },
        ] as const,
        (form) => this.umbau((k) => (lies(k).form = form)),
      ),
    );
    teile.push(
      anker(regler('Seitenband rund um die Torte', a.band, { min: 0, max: 1, schritt: 0.05, format: (w) => (w === 0 ? 'aus' : `${Math.round(w * 100)} % der Höhe`) }, (w) =>
        this.setze((k) => (lies(k).band = w)),
      ), 'band'),
    );
    if (a.form !== 'ganz' && a.form !== 'ohne') {
      teile.push(
        regler('Größe', a.groesse, { min: 0.3, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).groesse = w))),
        regler('Links ↔ rechts', a.x, { min: -1, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).x = w))),
        regler('Hinten ↔ vorn', a.y, { min: -1, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).y = w))),
      );
    }
    if (a.form !== 'ohne') teile.push(schalter('Gespritzter Rand um den Aufleger', a.rand, (an) => this.umbau((k) => (lies(k).rand = an))));
    if (a.rand && a.form !== 'ohne') teile.push(farbwahl('Farbe des Rands', a.randFarbe, (hex) => this.setze((k) => (lies(k).randFarbe = hex))));
    return teile;
  }

  /* ---------- Motive ---------- */

  private symbolBild(eintrag: SymbolEintrag, farbe = '#d6929f', farbe2 = '#f2d247'): SVGSVGElement {
    return svg(
      '0 0 100 100',
      [...eintrag.ebenen]
        .sort((a, b) => a.ebene - b.ebene)
        .map((e) => ({ d: e.d, fill: e.farbe === 'farbe' ? farbe : e.farbe === 'farbe2' ? farbe2 : e.farbe })),
    );
  }

  private motivKarte(s: SymbolKonfig, index: number): HTMLElement {
    const lies = (k: KuchenKonfig) => k.symbole[index];
    const eintrag = finde(archiv.symbole, s.symbol);
    const orte: Array<{ id: Ort; name: string }> = [
      { id: 'seite', name: 'An der Seitenwand' },
      { id: 'oben', name: 'Liegt auf der Torte' },
      { id: 'stehend', name: 'Steht auf der Torte' },
    ];
    const teile: Node[] = [
      kacheln(
        'Motiv',
        s.symbol,
        archiv.symbole.map((e) => ({ id: e.id, name: e.name, bild: this.symbolBild(e, s.farbe, s.farbe2) })),
        (id) => this.umbau((k) => (lies(k).symbol = id)),
        'motive',
      ),
      auswahl('Platzierung', s.ort, orte, (ort) => this.umbau((k) => (lies(k).ort = ort))),
    ];
    if (eintrag.ebenen.some((e) => e.farbe === 'farbe')) teile.push(farbwahl('Farbe', s.farbe, (hex) => this.setze((k) => (lies(k).farbe = hex))));
    if (eintrag.zweifarbig) teile.push(farbwahl('Zweite Farbe', s.farbe2, (hex) => this.setze((k) => (lies(k).farbe2 = hex))));
    teile.push(regler('Größe', s.groesse, { ...GRENZEN.symbolGroesse, einheit: ' cm' }, (w) => this.setze((k) => (lies(k).groesse = w))));
    if (s.ort === 'seite') {
      if (this.k.etagen.length > 1) {
        teile.push(auswahl('Etage', String(s.etage), this.k.etagen.map((_e, i) => ({ id: String(i), name: `Etage ${i + 1}` })), (id) => this.setze((k) => (lies(k).etage = Number(id)))));
      }
      teile.push(
        regler('Anzahl rundherum', s.anzahl, { min: 1, max: 24, schritt: 1 }, (w) => this.setze((k) => (lies(k).anzahl = w))),
        regler('Position rundherum', s.winkel, { min: -180, max: 180, schritt: 5, einheit: '°' }, (w) => this.setze((k) => (lies(k).winkel = w))),
        regler('Höhe an der Wand', s.hoehe, { min: 0, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).hoehe = w))),
      );
    } else {
      teile.push(
        regler('Links ↔ rechts', s.x, { min: -1, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).x = w))),
        regler('Hinten ↔ vorn', s.y, { min: -1, max: 1, schritt: 0.02, format: prozent }, (w) => this.setze((k) => (lies(k).y = w))),
      );
    }
    teile.push(regler('Drehung', s.drehung, { min: -180, max: 180, schritt: 5, einheit: '°' }, (w) => this.setze((k) => (lies(k).drehung = w))));
    return this.karte(eintrag.name, teile, () => this.umbau((k) => k.symbole.splice(index, 1)), s.uid);
  }

  private motive(): Node[] {
    return [
      ...this.k.symbole.map((s, i) => this.motivKarte(s, i)),
      h('div', { class: 'knopfreihe' }, knopf('+ Motiv hinzufügen', () => this.umbau((k) => k.symbole.push(neuesSymbol({ etage: this.store.aktiveEtage }))))),
    ];
  }

  /* ---------- Deko & Streusel ---------- */

  private dekoGruppe: TopperGruppe = 'fruechte';
  private dekoOffen = false;

  /** Auswahl aller Deko-Stücke mit Bild, nach Gruppen. */
  private dekoWahl(): HTMLElement {
    const filter = h('div', { class: 'motiv-filter' });
    for (const g of archiv.topperGruppen) {
      const b = h('button', { type: 'button', class: g.id === this.dekoGruppe ? 'aktiv' : '', 'aria-pressed': g.id === this.dekoGruppe }, g.name);
      b.addEventListener('click', () => {
        this.dekoGruppe = g.id;
        this.render();
      });
      filter.append(b);
    }
    const raster = h('div', { class: 'motivwahl dekowahl', role: 'group', 'aria-label': 'Deko' });
    for (const t of archiv.topper.filter((x) => x.gruppe === this.dekoGruppe)) {
      const b = h('button', { type: 'button', class: 'motiv-kachel', title: t.name }, h('img', { src: dekoBild(t.id), alt: '', width: 160, height: 160, loading: 'lazy' }), h('span', {}, t.name));
      b.addEventListener('click', () => {
        this.dekoOffen = false;
        this.umbau((k) => {
          const neu = neuerTopper({ typ: t.id, farbe: t.standardFarbe, ...t.start });
          // Einzelstücke nebeneinander stellen, nicht ineinander
          if (neu.anordnung === 'frei') {
            const frei = k.topper.filter((x) => x.anordnung === 'frei');
            const ort = FREIE_PLAETZE.find(([x, y]) => frei.every((f) => Math.hypot(f.x - x, f.y - y) > 0.42)) ?? FREIE_PLAETZE[0];
            [neu.x, neu.y] = ort;
          }
          k.topper.push(neu);
        });
      });
      raster.append(b);
    }
    return h('div', { class: 'deko-auswahl' }, filter, raster);
  }

  private topperKarte(t: TopperKonfig, index: number): HTMLElement {
    const lies = (k: KuchenKonfig) => k.topper[index];
    const eintrag = finde(archiv.topper, t.typ);
    const anordnungen: Array<{ id: TopperAnordnung; name: string }> = [
      { id: 'frei', name: 'An einer Stelle meiner Wahl' },
      { id: 'mitte', name: 'In der Mitte' },
      { id: 'haufen', name: 'In der Mitte aufgetürmt' },
      { id: 'halbmond', name: 'Halbmond' },
      { id: 'kranz', name: 'Kranz am Rand' },
      { id: 'verstreut', name: 'Verstreut' },
      { id: 'flaeche', name: 'Ganze Oberseite belegt' },
      { id: 'kaskade', name: 'Läuft seitlich hinab' },
      { id: 'seite', name: 'An den Seitenwänden' },
      { id: 'rand', name: 'Hängt an der Oberkante' },
      { id: 'mantel', name: 'Rundherum an der Wand' },
      { id: 'fuss', name: 'Auf der Platte vor der Torte' },
    ];
    const randOben = finde(archiv.bordueren, this.k.etagen[this.k.etagen.length - 1].borduereOben.typ);
    if (randOben.art === 'tupfen' || t.anordnung === 'tupfen') anordnungen.unshift({ id: 'tupfen', name: 'Auf den Tupfen am Rand' });
    const grad = (w: number) => `${w}°`;
    const teile: Node[] = [
      auswahl('Art', t.typ, archiv.topper.filter((x) => x.gruppe === eintrag.gruppe), (id) =>
        this.umbau((k) => {
          lies(k).typ = id;
          lies(k).farbe = finde(archiv.topper, id).standardFarbe;
        }),
      ),
      auswahl('Anordnung', t.anordnung, anordnungen, (a) => this.umbau((k) => (lies(k).anordnung = a))),
      regler('Anzahl', t.anzahl, { ...GRENZEN.topperAnzahl, schritt: 1 }, (w) => this.setze((k) => (lies(k).anzahl = w))),
      regler('Größe', t.groesse, { ...GRENZEN.topperGroesse, format: prozent }, (w) => this.setze((k) => (lies(k).groesse = w))),
    ];
    if (t.anordnung === 'frei') {
      teile.push(
        regler('Links / rechts', t.x, { min: -1, max: 1, schritt: 0.05, format: prozent }, (w) => this.setze((k) => (lies(k).x = w))),
        regler('Hinten / vorn', t.y, { min: -1, max: 1, schritt: 0.05, format: prozent }, (w) => this.setze((k) => (lies(k).y = w))),
        regler('Drehung', t.winkel, { min: -180, max: 180, schritt: 5, format: grad }, (w) => this.setze((k) => (lies(k).winkel = w))),
      );
    } else if (['halbmond', 'kaskade', 'fuss', 'rand', 'kranz'].includes(t.anordnung)) {
      teile.push(regler('Um die Torte drehen', t.winkel, { min: -180, max: 180, schritt: 5, format: grad }, (w) => this.setze((k) => (lies(k).winkel = w))));
    }
    if (eintrag.faerbbar) teile.push(farbwahl('Farbe', t.farbe, (hex) => this.setze((k) => (lies(k).farbe = hex))));
    return this.karte(eintrag.name, teile, () => this.umbau((k) => k.topper.splice(index, 1)), t.uid);
  }

  private deko(): Node[] {
    const s = this.k.streusel;
    const bereiche: Array<{ id: StreuselBereich; name: string }> = [
      { id: 'oben', name: 'Auf der Oberseite' },
      { id: 'obenRand', name: 'Kranz am oberen Rand' },
      { id: 'seiteUnten', name: 'Am unteren Rand der Seite' },
      { id: 'seiteGanz', name: 'Ganze Seitenwand' },
      { id: 'ueberall', name: 'Oberseite und unterer Rand' },
    ];
    const teile: Node[] = [
      ...this.k.topper.map((t, i) => this.topperKarte(t, i)),
      h('div', { class: 'knopfreihe' }, knopf(this.dekoOffen ? 'Auswahl schließen' : '+ Deko hinzufügen', () => {
        this.dekoOffen = !this.dekoOffen;
        this.render();
      }), knopf('Neu verteilen', () => this.setze((k) => (k.seed = (k.seed % 9973) + 1)))),
      ...(this.dekoOffen || !this.k.topper.length ? [this.dekoWahl()] : []),
      h('hr', {}),
      anker(auswahl('Streusel & Rand', s.typ, archiv.streusel, (id) => this.umbau((k) => (k.streusel.typ = id))), 'streusel'),
    ];
    if (s.typ !== 'keine') {
      teile.push(
        auswahl('Farben', s.palette, archiv.streuselPaletten, (id) => this.setze((k) => (k.streusel.palette = id))),
        auswahl('Bereich', s.bereich, bereiche, (b) => this.setze((k) => (k.streusel.bereich = b))),
        regler('Menge', s.menge, { min: 0.05, max: 1, schritt: 0.05, format: prozent }, (w) => this.setze((k) => (k.streusel.menge = w))),
      );
    }
    return teile;
  }

  /* ---------- Platte, Preis & Fuß ---------- */

  private platte(): Node[] {
    return [auswahl('Tortenplatte', this.k.platte.typ, archiv.platten, (id) => this.setze((k) => (k.platte.typ = id)))];
  }

  private preisAktualisieren(): void {
    this.gaesteHinweisAktualisieren();
    this.host.querySelectorAll<HTMLButtonElement>('.werkzeug[data-fokus="Rückgängig"]').forEach((b) => (b.disabled = !this.store.kannZurueck));
    this.host.querySelectorAll<HTMLButtonElement>('.werkzeug[data-fokus="Wiederholen"]').forEach((b) => (b.disabled = !this.store.kannVor));
    if (!this.preisEl) return;
    const kalk = berechne(this.k, kosten.daten);
    const vorher = this.letzterPreis;
    const d = kalk.preis - vorher;
    this.letzterPreis = kalk.preis;
    const zusatz = vorher && Math.abs(d) >= 0.05 ? h('span', { class: `preis-sprung${d < 0 ? ' weniger' : ''}`, 'aria-hidden': 'true' }, `${d > 0 ? '+' : '−'} ${euro(Math.abs(d))}`) : null;
    this.preisEl.replaceChildren(
      h('strong', { class: 'preis-wert' }, `ca. ${euro(kalk.preis)}`, zusatz),
      h('span', { class: 'preis-info' }, `für ${kalk.portionen} Stück, je ${euro(kalk.preis / kalk.portionen)}`),
    );
    this.preisListeFuellen();
  }

  /** Aufteilung des Endpreises auf verständliche Gruppen (Summe = angezeigter Preis). */
  private preisDetails(): HTMLElement {
    this.preisListe = h('dl', { class: 'preis-details' });
    this.preisListeFuellen();
    return this.preisListe;
  }

  private preisListeFuellen(): void {
    if (!this.preisListe) return;
    const e = kosten.daten.einstellungen;
    const kalk = berechne(this.k, kosten.daten);
    const teile = preisAufteilung(kalk, kosten.daten);
    const groesster = Math.max(...teile.map((t) => t.betrag));
    this.preisListe.replaceChildren(
      ...teile.map((t) => h('div', { style: `--anteil:${(t.betrag / groesster) * 100}%` }, h('dt', {}, t.id === 'eil' ? `${t.name} (${kalk.eilProzent} %)` : t.name), h('dd', {}, euro(t.betrag)))),
      h('div', { class: 'summe' }, h('dt', {}, `Richtpreis inkl. ${e.mwst.toString().replace('.', ',')} % MwSt.`), h('dd', {}, euro(kalk.preis))),
    );
  }

  private wunsch = '';

  private allergien(): Node[] {
    const optionen = kosten.daten.einstellungen.allergieOptionen.filter((o) => o.aktiv);
    return [
      h('p', { class: 'hinweis' }, 'Wir backen deine Torte auf Wunsch mit passenden Ersatzzutaten. Das kostet etwas mehr, weil Zutaten teurer sind und wir getrennt arbeiten.'),
      h(
        'div',
        { class: 'allergie-wahl' },
        ...optionen.map((o) =>
          schalter(o.name, this.k.allergien.includes(o.id), (an) =>
            this.umbau((k) => {
              k.allergien = an ? [...k.allergien, o.id] : k.allergien.filter((x) => x !== o.id);
            }),
          ),
        ),
      ),
      h(
        'p',
        { class: 'hinweis' },
        'Wichtig: In unserer Backstube werden auch Gluten, Milch, Eier, Nüsse und weitere Allergene verarbeitet. Spuren können wir nicht vollständig ausschließen. Bei schweren Allergien sprich bitte vor der Bestellung mit uns.',
      ),
    ];
  }

  private lieferung(): Node[] {
    const b = this.k.bestellung;
    const e = kosten.daten.einstellungen;
    const vorlauf = vorlaufTage(this.k.etagen.length, e.minVorlauf, e.kalender);
    const kalk = berechne(this.k, kosten.daten);
    const fehler = this.terminFehler(false);
    const hinweise = [
      b.termin ? `Gewählt: ${datumText(b.termin, true)}.` : 'Tippe auf einen freien Tag.',
      kalk.eilProzent > 0 && !fehler ? `Eilzuschlag ${kalk.eilProzent} %, weil der Termin in ${kalk.tageBisTermin} Tag(en) ist.` : '',
      vorlauf > 1 ? `Wir brauchen mindestens ${vorlauf} Tage Vorlauf.` : '',
    ];
    const stufe = Math.max(0, ...e.eilStufen.map((x) => x.tage));
    if (stufe && kalk.eilProzent === 0 && !b.termin) hinweise.push(`Ab ${stufe + 1} Tagen vorher gibt es keinen Eilzuschlag.`);
    const teile: Node[] = [
      kalender({
        gewaehlt: b.termin,
        monat: this.kalenderMonat,
        monatGeaendert: (m) => (this.kalenderMonat = m),
        status: (t) => tagStatus(t, vorlauf, e.kalender, belegungStand()),
        waehlbar: (x) => x === 'frei',
        waehle: (t) => {
          this.kalenderMonat = t.slice(0, 7);
          this.umbau((k) => (k.bestellung.termin = t));
        },
      }),
      kalenderLegende(),
      h('p', { class: 'hinweis' }, hinweise.filter(Boolean).join(' ')),
      ...(fehler ? [h('p', { class: 'fehlermeldung', role: 'alert' }, fehler)] : []),
      ...(b.termin ? [h('div', { class: 'knopfreihe' }, knopf('Termin offen lassen', () => this.umbau((k) => (k.bestellung.termin = ''))))] : []),
      kacheln(
        'Übergabe',
        b.lieferung ? 'liefern' : 'abholen',
        [
          { id: 'abholen', name: 'Abholung' },
          { id: 'liefern', name: 'Lieferung' },
        ] as const,
        (w) => this.umbau((k) => (k.bestellung.lieferung = w === 'liefern')),
        'text',
      ),
    ];
    if (b.lieferung) {
      teile.push(
        ...(b.ort
          ? [
              h('p', { class: 'ort-gewaehlt', role: 'status' }, h('strong', {}, `${BACKSTUBE_ORT} → ${b.ort}`), h('span', { class: 'ort-km' }, `ca. ${b.km} km`)),
              ...(b.km > e.lieferMaxKm ? [h('p', { class: 'fehlermeldung', role: 'alert' }, `Das sind mehr als ${e.lieferMaxKm} km. So weit liefern wir nur auf Anfrage.`)] : []),
              h('div', { class: 'knopfreihe' }, knopf('Anderen Ort wählen', () => this.umbau((k) => (k.bestellung.ort = '')))),
            ]
          : [
              ortsuche((o) => this.umbau((k) => Object.assign(k.bestellung, { ort: o.anzeige, km: o.km }))),
              regler(`Oder Entfernung ab ${BACKSTUBE_ORT} einstellen (einfache Strecke)`, b.km, { min: 0, max: Math.max(60, e.lieferMaxKm + 10), schritt: 1, einheit: ' km' }, (w) => this.setze((k) => (k.bestellung.km = w))),
            ]),
        h('p', { class: 'hinweis' }, `Lieferung: ${euro(e.lieferGrund)} + ${euro(e.lieferProKm)} je km (zzgl. MwSt.). Über ${e.lieferMaxKm} km nur auf Anfrage.`),
        schalter('Aufbau vor Ort (z. B. bei Etagentorten)', b.aufbau, (an) => this.setze((k) => (k.bestellung.aufbau = an))),
      );
    }
    return teile;
  }

  private kalenderMonat: string | undefined;

  /** Warum der gewählte Termin nicht geht ('' = in Ordnung), z. B. nach einer zusätzlichen Etage oder aus einem alten Link. */
  private terminFehler(pflicht: boolean): string {
    const t = this.k.bestellung.termin;
    if (!t) return pflicht ? 'Bitte wähle oben einen Termin.' : '';
    const e = kosten.daten.einstellungen;
    const s = tagStatus(t, vorlaufTage(this.k.etagen.length, e.minVorlauf, e.kalender), e.kalender, belegungStand());
    return s === 'frei' ? '' : `Der ${datumText(t)} geht leider nicht (${STATUS_TEXT[s]}). Bitte wähle einen anderen Tag.`;
  }

  private anfrageMeldung = '';
  private kontakt: Kontakt = { name: '', email: '', telefon: '' };
  private sendet = false;
  /** Nummer der abgeschickten Anfrage; verhindert versehentliches Doppelsenden */
  private gesendet = '';

  private melde(text: string): void {
    this.anfrageMeldung = text;
    this.offen.add('anfrage');
    this.render();
    this.host.querySelector('.anfrage-meldung')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  private absenden(): void {
    const direkt = direktMoeglich();
    const fehler = this.terminFehler(direkt) || (direkt ? kontaktFehler(this.kontakt) : '');
    if (fehler) return this.melde(fehler);
    if (direkt) return void this.abschicken();
    anfrageZaehlen(this.k);
    if (kosten.daten.einstellungen.anfrageEmail.trim()) {
      void anfrageSenden(this.k, this.wunsch);
      return;
    }
    void this.kopieren();
  }

  private async abschicken(): Promise<void> {
    if (this.sendet || this.gesendet) return;
    this.sendet = true;
    this.anfrageMeldung = '';
    this.render();
    const k = kopie(this.k);
    let text: string;
    try {
      this.gesendet = await anfrageAbschicken({
        art: 'torte',
        ...this.kontakt,
        termin: k.bestellung.termin,
        beschreibung: zusammenfassung(k),
        wunsch: this.wunsch,
        link: await teilenLink(k),
        richtpreis: berechne(k, kosten.daten).preis,
        foto: linkOhneFoto(k) ? (k.aufleger.bild ?? '') : '',
      });
      anfrageZaehlen(k);
      text = `Deine Anfrage ${this.gesendet} ist angekommen. Wir melden uns per E-Mail mit dem genauen Preis.`;
    } catch (e) {
      text = `${(e as Error).message} Deine Torte ist noch da, versuch es gleich noch einmal oder kopiere die Anfrage.`;
    }
    this.sendet = false;
    this.melde(text);
  }

  private async kopieren(): Promise<void> {
    const ok = await anfrageKopieren(this.k, this.wunsch);
    this.melde(ok ? 'Kopiert. Füge die Anfrage in eine Nachricht an uns ein.' : 'Kopieren hat nicht geklappt. Nutze „Link teilen“ und schick uns den Link.');
  }

  private anfrage(): Node[] {
    const mail = kosten.daten.einstellungen.anfrageEmail.trim();
    const direkt = direktMoeglich();
    const meldung = h('p', { class: 'anfrage-meldung', role: 'status', hidden: !this.anfrageMeldung }, this.anfrageMeldung);
    const schneiden = h('div', { class: 'knopfreihe' }, knopf('Schneideplan ansehen', () => schneideplanDialog(this.k)));
    if (this.gesendet) {
      return [
        meldung,
        schneiden,
        h('div', { class: 'knopfreihe' }, knopf('Noch eine Anfrage stellen', () => {
          this.gesendet = '';
          this.anfrageMeldung = '';
          this.render();
        })),
      ];
    }
    const text = h('textarea', { rows: 4, maxlength: 2000, 'data-fokus': 'wunschtext', placeholder: 'z. B. Lieblingsfarben, Thema, Allergien, Uhrzeit der Feier' });
    text.value = this.wunsch;
    text.addEventListener('input', () => (this.wunsch = text.value));
    const erklaerung = direkt
      ? 'Wir bekommen deine Torte mit allen Angaben und melden uns per E-Mail. Die Anfrage ist unverbindlich.'
      : mail
        ? 'Deine Torte wird mit allen Angaben und einem Link mitgeschickt. Es öffnet sich dein E-Mail-Programm, eigene Fotos hängst du dort an.'
        : 'Kopiere die Anfrage und schick sie uns als Nachricht. Sie enthält alle Angaben und einen Link zu deiner Torte.';
    return [
      feld('Was sollen wir noch wissen?', text),
      ...(direkt ? [kontaktFelder(this.kontakt)] : []),
      h('p', { class: 'hinweis' }, erklaerung),
      ...(mail || direkt ? [h('div', { class: 'knopfreihe' }, knopf('Stattdessen kopieren', () => void this.kopieren()))] : []),
      meldung,
      schneiden,
    ];
  }

  private fuss(): HTMLElement {
    return h(
      'footer',
      { class: 'fuss' },
      h(
        'div',
        { class: 'knopfreihe' },
        this.aktionen.hat3d ? knopf('In meinem Raum ansehen (AR)', this.aktionen.ar) : null,
        knopf('Link teilen', this.aktionen.teilen),
        this.aktionen.hat3d ? knopf('Bild speichern', this.aktionen.bildSpeichern) : null,
      ),
      h('p', { class: 'hinweis' }, 'Vorschau zur Orientierung – Farben und Details der fertigen Torte können leicht abweichen. Der Richtpreis ist unverbindlich.'),
    );
  }
}

/** Kleines Liniensymbol für die Werkzeugleiste. */
function linie(pfad: string): SVGSVGElement {
  const s = svg('0 0 24 24', [{ d: pfad, fill: 'none' }]);
  s.querySelector('path')!.setAttribute('stroke', 'currentColor');
  s.querySelector('path')!.setAttribute('stroke-width', '1.8');
  s.querySelector('path')!.setAttribute('stroke-linecap', 'round');
  s.querySelector('path')!.setAttribute('stroke-linejoin', 'round');
  return s;
}

const vorschauen = new Map<string, string>();
/** Kleines Vorschaubild eines gezeichneten Beispielmotivs. */
function motivVorschau(m: AuflegerMotiv): string {
  let url = vorschauen.get(m.id);
  if (!url) {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    m.zeichne(c.getContext('2d')!, 160);
    url = c.toDataURL('image/png');
    vorschauen.set(m.id, url);
  }
  return url;
}

function anker<T extends HTMLElement>(el: T, name: string): T {
  el.dataset.anker = name;
  return el;
}

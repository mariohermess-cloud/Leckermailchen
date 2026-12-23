import { bereinige, kopie } from '../modell/konfig';
import type { KuchenKonfig } from '../modell/typen';

type Listener = (konfig: KuchenKonfig, struktur: boolean, ersetzt: boolean) => void;

/**
 * Hält die aktuelle Konfiguration. Jede Änderung läuft über `aendern`, damit die Konfiguration
 * immer gültig bleibt und Vorschau und Bedienfeld benachrichtigt werden.
 */
export class Store {
  private listeners: Listener[] = [];
  /** im Bedienfeld gerade bearbeitete Etage */
  aktiveEtage = 0;
  private zurueck: KuchenKonfig[] = [];
  private vor: KuchenKonfig[] = [];
  private letzte = 0;

  constructor(public konfig: KuchenKonfig) {
    bereinige(this.konfig);
  }

  abonnieren(listener: Listener): void {
    this.listeners.push(listener);
  }

  /** Stand vor einer Änderung merken; schnelle Folgen (Regler ziehen) zählen als ein Schritt. */
  private merke(): void {
    const jetzt = Date.now();
    if (jetzt - this.letzte > 700) {
      this.zurueck.push(kopie(this.konfig));
      if (this.zurueck.length > 40) this.zurueck.shift();
    }
    this.letzte = jetzt;
    this.vor = [];
  }

  /**
   * @param struktur true, wenn sich dadurch ändert, WELCHE Bedienelemente sichtbar sind
   *                 (das Bedienfeld wird dann neu aufgebaut)
   */
  aendern(fn: (k: KuchenKonfig) => void, struktur = false): void {
    this.merke();
    fn(this.konfig);
    bereinige(this.konfig);
    this.aktiveEtage = Math.min(this.aktiveEtage, this.konfig.etagen.length - 1);
    this.melde(struktur, false);
  }

  ersetzen(konfig: KuchenKonfig): void {
    this.letzte = 0;
    this.merke();
    this.letzte = 0;
    this.konfig = bereinige(kopie(konfig));
    this.aktiveEtage = 0;
    this.melde(true, true);
  }

  get kannZurueck(): boolean {
    return this.zurueck.length > 0;
  }
  get kannVor(): boolean {
    return this.vor.length > 0;
  }

  rueckgaengig(): void {
    this.springe(this.zurueck, this.vor);
  }
  wiederholen(): void {
    this.springe(this.vor, this.zurueck);
  }

  private springe(von: KuchenKonfig[], nach: KuchenKonfig[]): void {
    const k = von.pop();
    if (!k) return;
    nach.push(this.konfig);
    this.konfig = k;
    this.letzte = 0;
    this.aktiveEtage = Math.min(this.aktiveEtage, k.etagen.length - 1);
    this.melde(true, false);
  }

  private melde(struktur: boolean, ersetzt: boolean): void {
    this.listeners.forEach((l) => l(this.konfig, struktur, ersetzt));
  }
}

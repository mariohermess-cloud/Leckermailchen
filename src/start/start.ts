import { archiv, finde } from '../archiv';
import { vorlagenBild } from '../archiv/vorlagenBilder';
import { preisAufteilung, preisVon, type PreisGruppe } from '../kosten/aufteilung';
import { berechne } from '../kosten/rechner';
import { kosten } from '../kosten/speicher';
import { fuerGaeste, hoechstGaeste } from '../modell/groesse';
import { kopie, neueSchrift, neuerTopper } from '../modell/konfig';
import type { KuchenKonfig, ThemaGruppe } from '../modell/typen';
import { beiBelegung } from '../ki/anfragen';
import { h } from '../ui/elemente';
import { probierboxDialog, probierboxMoeglich, probierboxText } from '../ui/probierbox';
import { rechtslinks } from '../ui/recht';
import type { Backstube } from './backstube';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const rund = (w: number) => `${Math.round(w).toLocaleString('de-DE')}\u00a0€`;
const vorlage = (id: string) => finde(archiv.themen, id).konfig;

/** Alle Vorlagen für den Kopfbereich; die ersten fünf zeigen gleich zu Beginn die ganze Bandbreite. */
const VORN = ['schoko-beeren', 'hochzeit', 'schwarz-gold', 'regenbogen', 'fussball'];
const STILE = [...VORN.map((id) => finde(archiv.themen, id)), ...archiv.themen.filter((t) => !VORN.includes(t.id))];
/** So lange bleibt eine Torte stehen, bevor von selbst die nächste kommt. */
const WECHSEL_MS = 10_000;

/** Farbtöne der Preisgruppen im Balken, von der Basis (dunkel) zur Verzierung (hell). */
const TON: Record<PreisGruppe, string> = {
  grund: '#35193a', teig: '#7a4a2b', fuellung: '#d98a9c', ueberzug: '#b79cc4', rand: '#0b6f60', schrift: '#5fae9c',
  druck: '#d9a441', deko: '#b3264a', wunsch: '#6f8f3a', eil: '#e0703a', lieferung: '#4d6fa8',
};

/** Zählt einen Betrag in knapp einer halben Sekunde weich hoch oder herunter. */
function zaehler(ziel: HTMLElement, text: (w: number) => string): (w: number) => void {
  let ist = 0;
  let von = 0;
  let soll = 0;
  let start = 0;
  let laeuft = false;
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const schritt = (jetzt: number) => {
    const f = Math.min(1, Math.max(0, (jetzt - start) / 450));
    ist = von + (soll - von) * (1 - (1 - f) ** 3);
    ziel.textContent = text(ist);
    laeuft = f < 1;
    if (laeuft) requestAnimationFrame(schritt);
  };
  return (w) => {
    if (ruhig || ist === 0) {
      ist = soll = w;
      ziel.textContent = text(w);
      return;
    }
    von = ist;
    soll = w;
    start = performance.now();
    if (!laeuft) {
      laeuft = true;
      requestAnimationFrame(schritt);
    }
  };
}

function fuellung(input: HTMLInputElement): void {
  const p = (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min));
  input.style.setProperty('--fuell', `${p * 100}%`);
}

const masse = (k: KuchenKonfig) => (k.etagen.length > 1 ? `${k.etagen.length} Etagen, unten ${k.etagen[0].durchmesser} cm` : `${k.etagen[0].durchmesser} cm ${k.form === 'rund' ? 'Durchmesser' : 'breit'}`);

export function startseite(oeffne: (k: KuchenKonfig | null) => void): { sichtbar: (an: boolean) => void } {
  const wurzel = el('seite');
  let stil = STILE[0].id;
  let szene: Backstube | null = null;
  const canvas = el<HTMLCanvasElement>('backstube');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let T = -1;
  let ziel = -1;
  let laeuft = false;
  let imBild = true;
  let an = true;
  let zeit = 0;
  let vorher = 0;
  let dreh = 0;
  let schwung = 0;
  let zieht = false;
  let nachlauf = 0;

  /* ---------- Kopfbereich: Stil, Gäste, Preis ---------- */
  const gaeste = el<HTMLInputElement>('gaeste');
  const stile = el('stile');
  const betrag = zaehler(el('held-betrag'), (w) => `ca. ${rund(w)}`);
  let held = kopie(vorlage(stil));

  const heldNeu = (puls = true, blende = false) => {
    gaeste.max = String(Math.min(100, hoechstGaeste(vorlage(stil), kosten.daten)));
    held = fuerGaeste(vorlage(stil), Number(gaeste.value), kosten.daten);
    const kalk = berechne(held, kosten.daten);
    el('gaeste-zahl').textContent = gaeste.value;
    fuellung(gaeste);
    betrag(kalk.preis);
    el('held-info').textContent = `${masse(held)}, etwa ${rund(kalk.preis / kalk.portionen)} pro Stück`;
    if (blende) ueberblenden();
    szene?.zeigeTorte(held, puls, blende);
    wecke();
  };
  /** Wählt eine Torte; `selbst` = automatischer Wechsel, dann ohne Ansage für Vorleseprogramme. */
  const waehle = (id: string, selbst = false) => {
    stil = id;
    const i = STILE.findIndex((t) => t.id === id);
    el('stil-name').textContent = STILE[i].name;
    el('stil-zahl').textContent = `${i + 1} von ${STILE.length}`;
    el('held-betrag').setAttribute('aria-live', selbst ? 'off' : 'polite');
    stile.querySelectorAll<HTMLElement>('.stil').forEach((x) => {
      const aktiv = x.dataset.id === id;
      x.setAttribute('aria-checked', String(aktiv));
      x.tabIndex = aktiv ? 0 : -1;
      // nur die Leiste selbst bewegen, nie die Seite
      if (aktiv) stile.scrollTo({ left: x.offsetLeft - (stile.clientWidth - x.offsetWidth) / 2, behavior: ruhig ? 'auto' : 'smooth' });
    });
    el<HTMLImageElement>('ersatzbild').src = vorlagenBild(id);
    heldNeu(false, true);
  };
  const schrittWeit = (d: number, selbst = false) => {
    const i = STILE.findIndex((t) => t.id === stil);
    waehle(STILE[(i + d + STILE.length) % STILE.length].id, selbst);
  };
  for (const t of STILE) {
    const b = h('button', { type: 'button', class: 'stil', role: 'radio', 'aria-checked': 'false', 'aria-label': t.name, title: t.name, 'data-id': t.id }, h('img', { src: vorlagenBild(t.id), alt: '', width: 78, height: 78, decoding: 'async' }));
    b.addEventListener('click', () => {
      halte();
      waehle(t.id);
    });
    stile.append(b);
  }
  stile.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    halte();
    schrittWeit(d);
    stile.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  });

  // Ruhiger Wechsel: läuft nur, solange oben niemand selbst etwas tut
  let wechselt = !ruhig;
  let uhr = 0;
  const lauf = el('stil-lauf');
  const plane = () => {
    clearTimeout(uhr);
    lauf.classList.toggle('steht', !wechselt);
    lauf.setAttribute('aria-label', wechselt ? 'Wechsel anhalten' : 'Torten automatisch wechseln');
    if (!wechselt) return;
    uhr = window.setTimeout(() => {
      if (an && imBild && !document.hidden && !zieht && ziel < -0.85) schrittWeit(1, true);
      plane();
    }, WECHSEL_MS);
  };
  function halte(): void {
    if (!wechselt) return;
    wechselt = false;
    plane();
  }
  lauf.addEventListener('click', () => {
    wechselt = !wechselt;
    if (wechselt) schrittWeit(1);
    plane();
  });
  for (const [id, d] of [['stil-zurueck', -1], ['stil-weiter', 1]] as const) el(id).addEventListener('click', () => (halte(), schrittWeit(d)));
  gaeste.addEventListener('pointerdown', halte);
  gaeste.addEventListener('input', halte);
  stile.addEventListener('pointerdown', () => wechselt && plane());
  gaeste.addEventListener('input', () => heldNeu(false));
  el('held-los').addEventListener('click', () => oeffne(held));

  /* ---------- So entsteht sie: Preis wächst mit ---------- */
  const muster = vorlage('schoko-beeren');
  const schritte = [...el('schritte').children] as HTMLElement[];
  const wegBetrag = zaehler(el('weg-betrag'), rund);
  const jeSchritt: PreisGruppe[][] = [['grund'], [], ['teig'], ['fuellung'], ['ueberzug'], ['rand', 'deko', 'schrift', 'druck'], []];
  let wegSchritt = -1;
  const zeigeSchritt = (i: number) => {
    if (i === wegSchritt) return;
    wegSchritt = i;
    schritte.forEach((li, j) => {
      li.classList.toggle('aktiv', j === i);
      li.classList.toggle('vorbei', j < i);
    });
    const kalk = berechne(muster, kosten.daten);
    const teile = preisAufteilung(kalk, kosten.daten);
    let summe = 0;
    let neu = 0;
    jeSchritt.forEach((gruppen, j) => {
      const s = teile.filter((t) => gruppen.includes(t.id)).reduce((a, t) => a + t.betrag, 0);
      if (j <= i) summe += s;
      if (j === i) neu = s;
    });
    wegBetrag(i >= 5 ? kalk.preis : summe);
    const texte = ['für Planung, Vorbereitung und Verpackung', `${muster.etagen[0].durchmesser} cm reichen für ${kalk.portionen} Stück`, 'für Teig und Backen', 'für die Creme', 'für Buttercreme und Einstreichen', 'für Glasur, Tupfen und Erdbeeren', `etwa ${rund(kalk.preis / kalk.portionen)} pro Stück`];
    el('weg-teil').textContent = neu > 0.5 ? `+ ${rund(neu)} ${texte[i]}` : (texte[i] ?? '');
    el('weg').classList.toggle('fertig', i === 6);
  };
  el('weg-los').addEventListener('click', () => oeffne(kopie(muster)));

  /* ---------- Alle Vorlagen: Bild = genau die Torte, die sich öffnet ---------- */
  const galerie = el('galerie');
  const GRUPPEN: Array<[ThemaGruppe | 'alle', string]> = [['alle', 'Alle'], ['schlicht', 'Schlicht'], ['geburtstag', 'Geburtstag'], ['kinder', 'Kinder'], ['feste', 'Hochzeit, Taufe, Liebe']];
  let gruppe: ThemaGruppe | 'alle' = 'alle';
  const filter = el('galerie-filter');
  for (const [id, name] of GRUPPEN) {
    const anzahl = id === 'alle' ? archiv.themen.length : archiv.themen.filter((t) => t.gruppe === id).length;
    const b = h('button', { type: 'button', 'aria-pressed': String(id === gruppe) }, `${name} (${anzahl})`);
    b.addEventListener('click', () => {
      gruppe = id;
      filter.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      galerieNeu();
    });
    filter.append(b);
  }
  const galerieNeu = () =>
    galerie.replaceChildren(
      ...archiv.themen
        .filter((t) => gruppe === 'alle' || t.gruppe === gruppe)
        .map((t) => {
          const kalk = berechne(t.konfig, kosten.daten);
          const b = h(
            'button',
            { type: 'button', class: 'torte' },
            h('img', { src: vorlagenBild(t.id), alt: '', width: 420, height: 420, loading: 'lazy', decoding: 'async' }),
            h('strong', {}, t.name),
            h('span', { class: 'torte-text' }, t.beschreibung),
            h('span', { class: 'torte-preis' }, `ca. ${rund(kalk.preis)} für ${kalk.portionen} Stück`),
          );
          b.addEventListener('click', () => oeffne(kopie(t.konfig)));
          return h('li', {}, b);
        }),
    );

  /* ---------- Preisbaukasten ---------- */
  const allergie = () => kosten.daten.einstellungen.allergieOptionen.find((o) => o.id === 'glutenfrei' && o.aktiv);
  const zusaetze: Array<{ id: string; name: string; an: boolean; tu: (k: KuchenKonfig) => void; da?: () => boolean }> = [
    { id: 'fuellung', name: 'Himbeerfüllung statt Vanille-Buttercreme', an: false, tu: (k) => k.etagen.forEach((e) => (e.fuellung = 'fuellungHimbeer')) },
    { id: 'fondant', name: 'Fondant statt Buttercreme', an: false, tu: (k) => k.etagen.forEach((e) => (e.ueberzug = 'fondant')) },
    { id: 'drip', name: 'Schokoladendrip', an: true, tu: (k) => k.etagen.forEach((e) => (e.drip = { aktiv: true, farbe: '#3b1d12', laenge: 0.55, dichte: 0.5 })) },
    { id: 'beeren', name: 'Zwölf Erdbeeren auf den Tupfen', an: true, tu: (k) => k.topper.push(neuerTopper({ typ: 'erdbeeren', anordnung: 'tupfen', anzahl: 12 })) },
    { id: 'name', name: 'Name auf einem Schild und große Zahl', an: false, tu: (k) => k.schrift.push(neueSchrift({ text: 'Name', schrift: 'dancingScript', groesse: 1.7, schild: 'geschweift', schildFarbe: '#f2a8c0', versatz: 0.5 }), neueSchrift({ text: '30', schrift: 'fredoka', ort: 'stehend', groesse: 5.5, farbe: '#c9a23a', x: 0.3, versatz: -0.15 })) },
    { id: 'foto', name: 'Eigenes Foto als essbarer Druck', an: false, tu: (k) => Object.assign(k.aufleger, { aktiv: true, form: 'rund', groesse: 0.6 }) },
    { id: 'gluten', name: 'Glutenfrei gebacken', an: false, da: () => !!allergie(), tu: (k) => k.allergien.push('glutenfrei') },
    { id: 'lieferung', name: 'Lieferung, 15 km entfernt', an: false, tu: (k) => Object.assign(k.bestellung, { lieferung: true, km: 15 }) },
  ];
  const bauGaeste = el<HTMLInputElement>('bau-gaeste');
  const bauBetrag = zaehler(el('bau-betrag'), (w) => `ca. ${rund(w)}`);
  const grund = (): KuchenKonfig => {
    const k = kopie(vorlage('schoko-beeren'));
    k.thema = null;
    k.topper = [];
    k.etagen.forEach((e) => Object.assign(e, { teig: 'ruehrteig', fuellung: 'fuellungButtercreme', drip: { ...e.drip, aktiv: false } }));
    return fuerGaeste(k, Number(bauGaeste.value), kosten.daten);
  };
  const baue = (wahl: (id: string, an: boolean) => boolean): KuchenKonfig => {
    const k = grund();
    for (const z of zusaetze) if ((z.da?.() ?? true) && wahl(z.id, z.an)) z.tu(k);
    return k;
  };
  let bauKonfig = grund();
  const bauNeu = () => {
    bauGaeste.max = String(Math.min(100, hoechstGaeste(vorlage('schoko-beeren'), kosten.daten)));
    bauKonfig = baue((_id, an) => an);
    const kalk = berechne(bauKonfig, kosten.daten);
    el('bau-zahl').textContent = bauGaeste.value;
    fuellung(bauGaeste);
    bauBetrag(kalk.preis);
    el('bau-info').textContent = `${masse(bauKonfig)}, reicht für ${kalk.portionen} Stück`;
    for (const z of zusaetze) {
      const zelle = document.querySelector(`#zusaetze [data-id="${z.id}"]`) as HTMLElement | null;
      if (!zelle) continue;
      const mit = preisVon(baue((id, an) => (id === z.id ? true : an)), kosten.daten);
      const ohne = preisVon(baue((id, an) => (id === z.id ? false : an)), kosten.daten);
      const d = Math.round(mit - ohne);
      zelle.textContent = d === 0 ? 'kein Aufpreis' : `${d > 0 ? '+' : '−'} ${rund(Math.abs(d))}`;
    }
    const teile = preisAufteilung(kalk, kosten.daten);
    const balken = el('bau-balken');
    balken.replaceChildren(...teile.map((t) => h('i', { style: `--ton:${TON[t.id]};width:calc(${(t.betrag / kalk.preis) * 100}% - 2px)` })));
    el('bau-teile').replaceChildren(...teile.map((t) => h('div', { style: `--ton:${TON[t.id]}` }, h('dt', {}, t.name), h('dd', {}, rund(t.betrag)))));
  };
  const zusatzListe = () =>
    el('zusaetze').replaceChildren(
      ...zusaetze
        .filter((z) => z.da?.() ?? true)
        .map((z) => {
          const i = h('input', { type: 'checkbox', role: 'switch' });
          i.checked = z.an;
          i.addEventListener('change', () => {
            z.an = i.checked;
            bauNeu();
          });
          return h('li', {}, h('label', {}, i, h('span', {}, z.name), h('b', { 'data-id': z.id })));
        }),
    );
  bauGaeste.addEventListener('input', bauNeu);
  el('bau-los').addEventListener('click', () => oeffne(bauKonfig));

  /* ---------- Fragen: Zahlen kommen aus der Verwaltung ---------- */
  const fragen = () => {
    const e = kosten.daten.einstellungen;
    const geld = (w: number) => w.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
    const stufen = [...e.eilStufen].sort((a, b) => a.tage - b.tage);
    const spaeteste = stufen.at(-1);
    const eintrag = (frage: string, antwort: string, offen = false) => h('details', { open: offen }, h('summary', {}, frage), h('p', {}, antwort));
    const etagen = e.kalender.vorlaufEtagen > e.minVorlauf ? ` Etagentorten brauchen mindestens ${e.kalender.vorlaufEtagen} Tage.` : '';
    const optionen = e.allergieOptionen.filter((o) => o.aktiv).map((o) => o.name.toLowerCase());
    el('fragen').replaceChildren(
      eintrag('Wie früh muss ich bestellen?', spaeteste ? `Am besten mehr als ${spaeteste.tage} Tage vorher, dann fällt kein Eilzuschlag an. Kurzfristiger geht es oft auch: ${stufen.map((s) => `bis ${s.tage} Tage vorher ${s.prozent}\u00a0%`).join(', ')} Zuschlag auf den Tortenpreis.${etagen}` : `Im Kalender siehst du, welche Tage frei sind.${etagen}`, true),
      eintrag('Wird die Torte geliefert?', `Du kannst sie abholen oder liefern lassen. Die Lieferung kostet ${geld(e.lieferGrund)} plus ${geld(e.lieferProKm)} je Kilometer, jeweils zuzüglich MwSt. Über ${e.lieferMaxKm} km nur auf Anfrage. Etagentorten bauen wir auf Wunsch vor Ort auf.`),
      eintrag('Geht das auch bei Allergien?', `${optionen.length ? `Wählbar sind ${optionen.join(', ')}. ` : ''}In unserer Backstube werden auch Gluten, Milch, Eier und Nüsse verarbeitet, Spuren lassen sich nicht ausschließen. Bei schweren Allergien sprich bitte vor der Bestellung mit uns.`),
      eintrag('Kann ich mein eigenes Bild verwenden?', 'Ja, als essbaren Druck auf der Torte oder als Band rundherum. Das Bild muss dir gehören. Geschützte Figuren und Logos können wir nicht drucken. Für Kinderzeichnungen gibt es eine Malvorlage zum Ausdrucken.'),
      ...(e.anzahlungProzent > 0 ? [eintrag('Wie bezahle ich?', `Nach unserer Zusage zahlst du ${e.anzahlungProzent}\u00a0% an, damit ist dein Termin fest reserviert. Den Rest zahlst du bei der Übergabe.`)] : []),
      eintrag('Wie schneide ich die Torte an?', 'Zu jeder Torte gibt es im letzten Schritt einen Schneideplan mit gleich großen Stücken, auch als PDF zum Ausdrucken.'),
      eintrag('Ist der Preis verbindlich?', 'Nein, es ist ein Richtpreis. Er wird aus Größe, Zutaten und Arbeitszeit deiner Torte berechnet. Verbindlich ist erst das Angebot, das du nach deiner Anfrage bekommst.'),
    );
    const mail = e.anfrageEmail.trim();
    el('kontakt').replaceChildren(...(mail ? [h('a', { href: `mailto:${mail}` }, mail)] : []));
    el('recht').replaceChildren(...rechtslinks());
    el('probierbox').hidden = !probierboxMoeglich();
    el('probierbox-text').textContent = probierboxText();
  };

  /* ---------- Szene am Scrollen führen ---------- */
  const rahmen = wurzel.querySelector<HTMLElement>('.szene')!;
  const bild = wurzel.querySelector<HTMLElement>('.szene-bild')!;
  const heldEl = wurzel.querySelector<HTMLElement>('.held')!;
  const weg = el('weg');
  const kopf = wurzel.querySelector<HTMLElement>('.kopfzeile')!;

  const lies = () => {
    const hoehe = bild.clientHeight || 1;
    const strecke = rahmen.clientHeight - hoehe;
    const y = Math.min(Math.max(window.scrollY - rahmen.offsetTop, 0), strecke);
    ziel = y < hoehe ? y / hoehe - 1 : Math.min(7, ((y - hoehe) / (strecke - hoehe * 1.35)) * 7);
    if (ruhig && ziel >= 0) ziel = Math.min(6.98, Math.floor(ziel) + 0.72);
    kopf.classList.toggle('fest', window.scrollY > strecke + 12);
    wecke();
  };
  const titel = el('held-titel');
  const stilKopf = wurzel.querySelector<HTMLElement>('.stil-kopf')!;
  let luecke = { von: 0.2, bis: 0.6 };
  const passe = () => {
    if (!szene) return;
    const b = bild.clientWidth;
    const hh = bild.clientHeight;
    szene.groesse(b, hh);
    // hochkant steht die Torte genau zwischen Überschrift und Auswahl
    const null0 = heldEl.getBoundingClientRect().top;
    luecke = { von: (titel.getBoundingClientRect().bottom - null0) / hh, bis: (stilKopf.getBoundingClientRect().top - null0) / hh };
  };
  /** Platz für das Motiv: neben dem Text (breit) oder zwischen Text und Bedienung (hochkant). */
  const lage = () => {
    if (!szene) return;
    const hochkant = bild.clientWidth < 960 && bild.clientHeight > bild.clientWidth;
    const t = Math.min(1, Math.max(0, (T + 0.6) / 0.6));
    if (hochkant) {
      const mitte = (luecke.von + luecke.bis) / 2 - 0.5;
      const platz = Math.max(0.24, (luecke.bis - luecke.von) * 1.32);
      szene.versatz = { x: 0, y: mitte + (-0.15 - mitte) * t };
      szene.frei = { b: 0.94, h: platz + (0.58 - platz) * t };
    } else {
      szene.versatz = { x: 0.2, y: 0.02 };
      szene.frei = { b: 0.52, h: 0.86 };
    }
  };
  const WARM = [246, 219, 196];
  const FLIEDER = [233, 226, 236];
  const bildSchritt = (jetzt: number) => {
    if (!szene || !an || !imBild) {
      laeuft = false;
      return;
    }
    const dt = Math.min(0.05, (jetzt - vorher) / 1000 || 0.016);
    vorher = jetzt;
    if (!ruhig) zeit += dt;
    // weich nachführen, aber bei großen Sprüngen (Menü, Taste Ende) nicht hinterherfilmen
    const weit = Math.abs(ziel - T);
    T = ruhig || weit < 0.0004 ? ziel : T + (ziel - T) * (1 - Math.exp(-dt * (weit > 1.5 ? 14 : 7)));
    if (!zieht) {
      schwung *= Math.exp(-dt * 3);
      dreh += schwung * dt + (ruhig ? 0 : 0.12 * dt * (T < -0.5 ? 1 : 0));
    }
    szene.dreh = dreh;
    lage();
    szene.zeichne(T, zeit, dt);
    const ofen = Math.max(0, Math.min(1, (T - 2) / 0.25)) * Math.max(0, Math.min(1, (3.06 - T) / 0.2));
    bild.style.setProperty('--szene', `rgb(${FLIEDER.map((c, i) => Math.round(c + (WARM[i] - c) * ofen)).join(' ')})`);
    const raus = Math.min(1, Math.max(0, (T + 1) / 0.42));
    heldEl.style.opacity = String(1 - raus);
    heldEl.style.transform = `translateY(${-60 * raus}px)`;
    heldEl.style.visibility = raus >= 1 ? 'hidden' : '';
    const rein = Math.min(1, Math.max(0, (T + 0.3) / 0.25));
    weg.classList.toggle('da', rein > 0);
    weg.style.opacity = String(rein);
    zeigeSchritt(Math.max(0, Math.min(6, Math.floor(T + 0.001))));
    // laufende Bewegung nur dort, wo wirklich etwas fließt, rührt, dampft oder dreht
    const lebt = !ruhig && (T < -0.4 || (T > -0.5 && T < 3.3));
    if (lebt || weit > 0.0004 || Math.abs(schwung) > 0.01 || zieht || nachlauf-- > 0) requestAnimationFrame(bildSchritt);
    else laeuft = false;
  };
  function wecke(): void {
    nachlauf = 70;
    if (laeuft || !szene || !an || !imBild) return;
    laeuft = true;
    vorher = performance.now();
    requestAnimationFrame(bildSchritt);
  }

  /** Hält das letzte Bild fest und lässt es über der neuen Torte weich verschwinden. */
  const standbild = h('canvas', { class: 'standbild', 'aria-hidden': 'true' });
  canvas.after(standbild);
  function ueberblenden(): void {
    if (!szene || ruhig || !an || !imBild || T > -0.5) return;
    szene.zeichne(T, zeit, 0);
    standbild.width = canvas.width;
    standbild.height = canvas.height;
    standbild.getContext('2d')!.drawImage(canvas, 0, 0);
    standbild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-in-out' });
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650, easing: 'ease-out' });
  }

  // Torte im Kopfbereich mit dem Finger oder der Maus drehen
  let px = 0;
  bild.addEventListener('pointerdown', (e) => {
    if (T > -0.6 || (e.target as HTMLElement).closest('button,input,a,label')) return;
    zieht = true;
    halte();
    px = e.clientX;
    schwung = 0;
  });
  window.addEventListener('pointermove', (e) => {
    if (!zieht) return;
    const d = (e.clientX - px) * 0.009;
    px = e.clientX;
    dreh += d;
    schwung = d * 45;
    wecke();
  });
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, () => (zieht = false));

  const ohne3d = async () => {
    wurzel.classList.add('ohne3d');
    const { schrittBilder } = await import('./schrittbilder');
    schritte.forEach((li, i) => li.prepend(h('img', { src: schrittBilder[i], alt: '', width: 800, height: 688, loading: 'lazy' })));
    // Ohne 3D ist die Seite kürzer: ein bereits angesprungener Abschnitt wird neu angesteuert
    const anker = location.hash.length > 1 && !location.hash.includes('=') ? document.getElementById(location.hash.slice(1)) : null;
    if (anker) requestAnimationFrame(() => anker.scrollIntoView({ behavior: 'auto' }));
  };
  const starte3d = async () => {
    try {
      const { Backstube } = await import('./backstube');
      await new Promise((r) => requestAnimationFrame(r));
      szene = new Backstube(canvas, Math.min(innerWidth, innerHeight) < 700);
      Object.assign(window, { __backstube: szene });
      szene.zeigeTorte(held, false);
      passe();
      lies();
      T = ziel;
      lage();
      szene.zeichne(T, 0, 0);
      wurzel.classList.add('bereit');
      new ResizeObserver(() => (passe(), lies())).observe(bild);
      canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
      new IntersectionObserver(([e]) => {
        imBild = e.isIntersecting;
        wecke();
      }).observe(bild);
      wecke();
    } catch (fehler) {
      console.warn('3D-Ansicht nicht verfügbar:', fehler);
      szene = null;
      void ohne3d();
    }
  };

  window.addEventListener('scroll', lies, { passive: true });
  const alles = () => {
    heldNeu(false);
    galerieNeu();
    zusatzListe();
    bauNeu();
    fragen();
    wegSchritt = -1;
  };
  el('anzahl').textContent = String(STILE.length);
  el('probierbox-los').addEventListener('click', () => void probierboxDialog());
  beiBelegung(fragen);
  kosten.abonnieren(alles);
  alles();
  waehle(stil, true);
  plane();
  // erst Text und Preis zeigen, dann die 3D-Szene laden
  void starte3d();

  return {
    sichtbar: (ist) => {
      an = ist;
      if (ist) requestAnimationFrame(() => (passe(), lies()));
    },
  };
}

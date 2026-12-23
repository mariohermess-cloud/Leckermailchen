import { archiv, finde } from '../archiv';
import { vorlagenBild } from '../archiv/vorlagenBilder';
import { preisAufteilung, preisVon, type PreisGruppe } from '../kosten/aufteilung';
import { berechne } from '../kosten/rechner';
import { kosten } from '../kosten/speicher';
import { fuerGaeste, hoechstGaeste } from '../modell/groesse';
import { kopie, neueSchrift, neuerTopper } from '../modell/konfig';
import type { KuchenKonfig, ThemaGruppe } from '../modell/typen';
import { h } from '../ui/elemente';
import type { Backstube } from './backstube';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const rund = (w: number) => `${Math.round(w).toLocaleString('de-DE')}\u00a0€`;
const vorlage = (id: string) => finde(archiv.themen, id).konfig;

const STILE: Array<[string, string]> = [
  ['schoko-beeren', 'Schoko-Erdbeer'],
  ['hochzeit', 'Hochzeit'],
  ['schwarz-gold', 'Black & Gold'],
  ['regenbogen', 'Regenbogen'],
  ['fussball', 'Fußball'],
];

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
  let stil = STILE[0][0];
  let szene: Backstube | null = null;

  /* ---------- Kopfbereich: Stil, Gäste, Preis ---------- */
  const gaeste = el<HTMLInputElement>('gaeste');
  const stile = el('stile');
  const betrag = zaehler(el('held-betrag'), (w) => `ca. ${rund(w)}`);
  let held = kopie(vorlage(stil));

  const heldNeu = (puls = true) => {
    gaeste.max = String(Math.min(100, hoechstGaeste(vorlage(stil), kosten.daten)));
    held = fuerGaeste(vorlage(stil), Number(gaeste.value), kosten.daten);
    const kalk = berechne(held, kosten.daten);
    el('gaeste-zahl').textContent = gaeste.value;
    fuellung(gaeste);
    betrag(kalk.preis);
    el('held-info').textContent = `${masse(held)}, etwa ${rund(kalk.preis / kalk.portionen)} pro Stück`;
    szene?.zeigeTorte(held, puls);
    wecke();
  };
  for (const [id, name] of STILE) {
    const b = h('button', { type: 'button', class: 'stil', role: 'radio', 'aria-checked': id === stil ? 'true' : 'false', 'data-id': id }, h('img', { src: vorlagenBild(id), alt: '', width: 78, height: 78 }), name);
    b.addEventListener('click', () => {
      stil = id;
      stile.querySelectorAll('.stil').forEach((x) => x.setAttribute('aria-checked', String((x as HTMLElement).dataset.id === id)));
      heldNeu();
    });
    stile.append(b);
  }
  gaeste.addEventListener('input', () => heldNeu(false));
  el('held-los').addEventListener('click', () => oeffne(held));
  el<HTMLImageElement>('ersatzbild').src = vorlagenBild(stil);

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
    const optionen = e.allergieOptionen.filter((o) => o.aktiv).map((o) => o.name.toLowerCase());
    el('fragen').replaceChildren(
      eintrag('Wie früh muss ich bestellen?', spaeteste ? `Am besten mehr als ${spaeteste.tage} Tage vorher, dann fällt kein Eilzuschlag an. Kurzfristiger geht es oft auch: ${stufen.map((s) => `bis ${s.tage} Tage vorher ${s.prozent}\u00a0%`).join(', ')} Zuschlag auf den Tortenpreis.` : 'Frag deinen Termin einfach an, wir sagen dir, ob er noch frei ist.', true),
      eintrag('Wird die Torte geliefert?', `Du kannst sie abholen oder liefern lassen. Die Lieferung kostet ${geld(e.lieferGrund)} plus ${geld(e.lieferProKm)} je Kilometer, jeweils zuzüglich MwSt. Über ${e.lieferMaxKm} km nur auf Anfrage. Etagentorten bauen wir auf Wunsch vor Ort auf.`),
      eintrag('Geht das auch bei Allergien?', `${optionen.length ? `Wählbar sind ${optionen.join(', ')}. ` : ''}In unserer Backstube werden auch Gluten, Milch, Eier und Nüsse verarbeitet, Spuren lassen sich nicht ausschließen. Bei schweren Allergien sprich bitte vor der Bestellung mit uns.`),
      eintrag('Kann ich mein eigenes Bild verwenden?', 'Ja, als essbaren Druck auf der Torte oder als Band rundherum. Das Bild muss dir gehören. Geschützte Figuren und Logos können wir nicht drucken.'),
      eintrag('Ist der Preis verbindlich?', 'Nein, es ist ein Richtpreis. Er wird aus Größe, Zutaten und Arbeitszeit deiner Torte berechnet. Verbindlich ist erst das Angebot, das du nach deiner Anfrage bekommst.'),
    );
    const mail = e.anfrageEmail.trim();
    el('kontakt').replaceChildren(...(mail ? [h('a', { href: `mailto:${mail}` }, mail)] : []));
  };

  /* ---------- Szene am Scrollen führen ---------- */
  const rahmen = wurzel.querySelector<HTMLElement>('.szene')!;
  const bild = wurzel.querySelector<HTMLElement>('.szene-bild')!;
  const heldEl = wurzel.querySelector<HTMLElement>('.held')!;
  const weg = el('weg');
  const kopf = wurzel.querySelector<HTMLElement>('.kopfzeile')!;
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

  const lies = () => {
    const hoehe = bild.clientHeight || 1;
    const strecke = rahmen.clientHeight - hoehe;
    const y = Math.min(Math.max(window.scrollY - rahmen.offsetTop, 0), strecke);
    ziel = y < hoehe ? y / hoehe - 1 : Math.min(7, ((y - hoehe) / (strecke - hoehe * 1.35)) * 7);
    if (ruhig && ziel >= 0) ziel = Math.min(6.98, Math.floor(ziel) + 0.72);
    kopf.classList.toggle('fest', window.scrollY > strecke + 12);
    wecke();
  };
  const passe = () => {
    if (!szene) return;
    const b = bild.clientWidth;
    const hh = bild.clientHeight;
    szene.groesse(b, hh);
  };
  /** Platz für das Motiv: neben dem Text (breit) oder zwischen Text und Bedienung (hochkant). */
  const lage = () => {
    if (!szene) return;
    const hochkant = bild.clientWidth < 960 && bild.clientHeight > bild.clientWidth;
    const t = Math.min(1, Math.max(0, (T + 0.6) / 0.6));
    if (hochkant) {
      szene.versatz = { x: 0, y: -0.075 - 0.075 * t };
      szene.frei = { b: 0.94, h: 0.52 + 0.06 * t };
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
  let nachlauf = 0;
  function wecke(): void {
    nachlauf = 70;
    if (laeuft || !szene || !an || !imBild) return;
    laeuft = true;
    vorher = performance.now();
    requestAnimationFrame(bildSchritt);
  }

  // Torte im Kopfbereich mit dem Finger oder der Maus drehen
  let px = 0;
  bild.addEventListener('pointerdown', (e) => {
    if (T > -0.6 || (e.target as HTMLElement).closest('button,input,a,label')) return;
    zieht = true;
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
    schritte.forEach((li, i) => li.prepend(h('img', { src: schrittBilder[i], alt: '', loading: 'lazy' })));
    stile.addEventListener('click', () => (el<HTMLImageElement>('ersatzbild').src = vorlagenBild(stil)));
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
  kosten.abonnieren(alles);
  alles();
  // erst Text und Preis zeigen, dann die 3D-Szene laden
  void starte3d();

  return {
    sichtbar: (ist) => {
      an = ist;
      if (ist) requestAnimationFrame(() => (passe(), lies()));
    },
  };
}

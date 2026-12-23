import './styles.css';
import { archiv } from './archiv';
import { vorlagenBild } from './archiv/vorlagenBilder';
import { kopie } from './modell/konfig';
import type { KuchenKonfig } from './modell/typen';
import { loadAllFonts } from './render/lettering';
import { Stage } from './render/stage';
import { kosten } from './kosten/speicher';
import { AdminSeite } from './ui/admin';
import { Panel } from './ui/panel';
import { arStarten, teilenDialog } from './ui/teilen';
import { zaehle } from './ki/statistik';
import { teilenLink } from './modell/link';
import { entwurfLesen, entwurfSichern } from './modell/entwurf';
import { Store } from './ui/store';

/** Baut den Konfigurator auf; wird erst geladen, wenn ihn jemand öffnet. */
export function konfiguratorStarten(start: KuchenKonfig | null) {
  const store = new Store(start ?? entwurfLesen() ?? kopie(archiv.themen[0].konfig));
  const buehne = document.getElementById('buehne')!;
  let stage: Stage | null = null;
  try {
    stage = new Stage(buehne);
  } catch (fehler) {
    // ohne WebGL bleibt alles bedienbar, statt der 3D-Ansicht erscheint das Bild der Vorlage
    console.warn('3D-Vorschau nicht verfügbar:', fehler);
    const bild = document.createElement('img');
    const text = document.createElement('p');
    text.textContent = 'Dein Browser zeigt gerade keine 3D-Ansicht. Auswahl, Preis und Anfrage funktionieren trotzdem.';
    buehne.classList.add('ohne-3d');
    buehne.append(bild, text);
    const zeige = (k: KuchenKonfig) => {
      bild.src = vorlagenBild(k.thema ?? archiv.themen[0].id);
      bild.alt = 'Bild der gewählten Vorlage';
    };
    store.abonnieren(zeige);
    zeige(store.konfig);
  }
  store.abonnieren((konfig, _struktur, ersetzt) => {
    stage?.show(konfig, ersetzt);
    entwurfSichern(konfig);
  });
  stage?.show(store.konfig, true);

  const panel = new Panel(document.getElementById('panel')!, store, {
    ansichtZuruecksetzen: () => stage?.resetView(),
    zeigeMasse: (uid) => stage?.zeigeMasse(uid),
    anschneiden: (an) => stage?.anschneiden(an),
    hat3d: stage !== null,
    ar: () => {
      if (!stage) return;
      zaehle('ar', store.konfig.thema ?? 'eigene');
      void arStarten(stage, store.konfig);
    },
    teilen: () => (zaehle('teilen', store.konfig.thema ?? 'eigene'), void teilenDialog(store.konfig)),
    bildSpeichern: () => {
      if (!stage) return;
      const link = document.createElement('a');
      link.href = stage.snapshot();
      link.download = 'meine-torte.png';
      link.click();
    },
  });
  if (stage) stage.onPick = (ziel) => panel.springeZu(ziel);

  const admin = new AdminSeite(document.getElementById('admin')!, () => store.konfig, (k) => store.ersetzen(k), () => stage?.ansichtBild() ?? '');

  // Schriften laden: danach zeigt das Bedienfeld die Schriftvorschau in der echten Schrift
  void loadAllFonts().then(() => panel.render());

  // Zugang für automatisierte Tests (Playwright)
  Object.assign(window, {
    __kuchen: {
      archiv,
      store,
      stage,
      zeige: (k: KuchenKonfig) => store.ersetzen(k),
      thema(id: string) {
        const t = archiv.themen.find((x) => x.id === id);
        if (t) store.ersetzen(t.konfig);
      },
      ansicht: () => stage?.resetView(),
      schriftenBereit: () => loadAllFonts(),
      kosten,
      // Hilfen für automatisierte Tests
      test: {
        teilenLink: () => teilenLink(store.konfig),
        druckdatei: async () => (await (await import('./druck/druckdatei')).druckdatei(store.konfig, 'Test'))?.pdf.output('datauristring') ?? null,
        backzettel: async () => (await import('./druck/backzettel')).backzettel(store.konfig, (stage?.ansichtBild() ?? ''), 'Test').output('datauristring'),
        exportStatistik: async () => {
          const { exportKopie } = await import('./render/ar');
          const g = exportKopie(stage!.torte!);
          const liste: Array<[number, string]> = [];
          g.traverse((o) => {
            const m = o as import('three').Mesh;
            if (m.isMesh) liste.push([m.geometry.attributes.position.count, (m.material as import('three').MeshStandardMaterial).color.getHexString()]);
          });
          return { meshes: liste.length, vertices: liste.reduce((s, [n]) => s + n, 0), groesste: liste.sort((a, b) => b[0] - a[0]).slice(0, 8) };
        },
        usdzGroesse: async () => {
          const { usdzDaten } = await import('./render/ar');
          return (await usdzDaten(stage!.torte!)).byteLength;
        },
      },
    },
  });

  return { store, stage, panel, admin };
}

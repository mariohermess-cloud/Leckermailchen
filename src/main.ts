import './styles.css';
import { archiv } from './archiv';
import { kopie } from './modell/konfig';
import type { KuchenKonfig } from './modell/typen';
import { loadAllFonts } from './render/lettering';
import { Stage } from './render/stage';
import { kosten } from './kosten/speicher';
import { AdminSeite } from './ui/admin';
import { Panel } from './ui/panel';
import { arStarten, teilenDialog } from './ui/teilen';
import { zaehle } from './ki/statistik';
import { ausLink, teilenLink } from './modell/link';
import { Store } from './ui/store';

const stage = new Stage(document.getElementById('buehne')!);
const store = new Store(kopie(archiv.themen[0].konfig));
store.abonnieren((konfig) => stage.show(konfig));
stage.show(store.konfig);

const panel = new Panel(document.getElementById('panel')!, store, {
  ansichtZuruecksetzen: () => stage.resetView(),
  zeigeMasse: (uid) => stage.zeigeMasse(uid),
  ar: () => (zaehle('ar', store.konfig.thema ?? 'eigene'), void arStarten(stage, store.konfig)),
  teilen: () => (zaehle('teilen', store.konfig.thema ?? 'eigene'), void teilenDialog(store.konfig)),
  bildSpeichern: () => {
    const link = document.createElement('a');
    link.href = stage.snapshot();
    link.download = 'meine-torte.png';
    link.click();
  },
});

stage.onPick = (ziel) => panel.springeZu(ziel);

// Admin-Seite unter #admin (Zutaten, Rezepte, Preise)
const app = document.getElementById('app')!;
const adminHost = document.getElementById('admin')!;
const admin = new AdminSeite(adminHost, () => store.konfig, (k) => store.ersetzen(k), () => stage.ansichtBild());
function route(): void {
  if (location.hash.startsWith('#torte=')) {
    void ausLink().then((k) => {
      if (k) store.ersetzen(k);
      history.replaceState(null, '', location.pathname + location.search);
      route();
    });
    return;
  }
  const istAdmin = location.hash.startsWith('#admin');
  app.hidden = istAdmin;
  adminHost.hidden = !istAdmin;
  document.title = istAdmin ? 'Leckermailchen – Zutaten & Preise' : 'Leckermailchen – Kuchen-Konfigurator';
  if (istAdmin) admin.render();
}
window.addEventListener('hashchange', route);
route();
void kosten.laden();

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
    ansicht: () => stage.resetView(),
    schriftenBereit: () => loadAllFonts(),
    kosten,
    // Hilfen für automatisierte Tests
    test: {
      teilenLink: () => teilenLink(store.konfig),
      druckdatei: async () => (await (await import('./druck/druckdatei')).druckdatei(store.konfig, 'Test'))?.pdf.output('datauristring') ?? null,
      backzettel: async () => (await import('./druck/backzettel')).backzettel(store.konfig, stage.ansichtBild(), 'Test').output('datauristring'),
      exportStatistik: async () => {
        const { exportKopie } = await import('./render/ar');
        const g = exportKopie(stage.torte!);
        const liste: Array<[number, string]> = [];
        g.traverse((o) => {
          const m = o as import('three').Mesh;
          if (m.isMesh) liste.push([m.geometry.attributes.position.count, (m.material as import('three').MeshStandardMaterial).color.getHexString()]);
        });
        return { meshes: liste.length, vertices: liste.reduce((s, [n]) => s + n, 0), groesste: liste.sort((a, b) => b[0] - a[0]).slice(0, 8) };
      },
      usdzGroesse: async () => {
        const { usdzDaten } = await import('./render/ar');
        return (await usdzDaten(stage.torte!)).byteLength;
      },
    },
  },
});

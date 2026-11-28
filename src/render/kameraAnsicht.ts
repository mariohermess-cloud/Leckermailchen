import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { exportKopie } from './ar';

/**
 * Kamera-Ansicht für Handys ohne echte AR: Kamerabild im Hintergrund, die Torte darüber.
 * Ohne Raumerkennung – die Torte wird mit dem Finger verschoben (1 Finger),
 * vergrößert/verkleinert und gedreht (2 Finger). „Foto“ speichert Kamerabild + Torte als Bild.
 */
export async function kameraAnsicht(torte: THREE.Object3D, hinweisText: string): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });

  const huelle = document.createElement('div');
  huelle.className = 'kamera-ansicht';
  const video = document.createElement('video');
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  const hinweis = document.createElement('p');
  hinweis.className = 'kamera-hinweis';
  hinweis.textContent = hinweisText;
  const leiste = document.createElement('div');
  leiste.className = 'kamera-leiste';
  const foto = document.createElement('button');
  foto.type = 'button';
  foto.textContent = 'Foto speichern';
  const schliessen = document.createElement('button');
  schliessen.type = 'button';
  schliessen.textContent = 'Schließen';
  leiste.append(foto, schliessen);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);
  huelle.append(video, renderer.domElement, hinweis, leiste);
  document.body.append(huelle);
  await video.play().catch(() => undefined);

  const szene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  szene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  szene.environmentIntensity = 0.7;
  szene.add(new THREE.HemisphereLight('#ffffff', '#bbaa99', 1.1));
  const licht = new THREE.DirectionalLight('#fff4e6', 1.8);
  licht.position.set(0.6, 2, 1.2);
  szene.add(licht);

  // Torte in Metern; leichter Schatten darunter
  const modell = new THREE.Group();
  modell.add(exportKopie(torte));
  const box = new THREE.Box3().setFromObject(modell);
  const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
  const schatten = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.15, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25, depthWrite: false }),
  );
  schatten.position.y = 0.001;
  modell.add(schatten);
  szene.add(modell);

  // Kamera wie ein Handy, das schräg von oben auf einen Tisch blickt
  const kamera = new THREE.PerspectiveCamera(55, 1, 0.01, 20);
  let abstand = Math.max(0.6, radius * 6);
  let drehung = 0;
  const pos = new THREE.Vector2(0, 0);
  const groesse = () => {
    const b = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(b, h);
    kamera.aspect = b / h;
    kamera.updateProjectionMatrix();
  };
  groesse();
  window.addEventListener('resize', groesse);

  const zeichne = () => {
    kamera.position.set(0, abstand * 0.62, abstand * 0.78);
    kamera.lookAt(0, (box.max.y - box.min.y) * 0.3, 0);
    modell.position.set(pos.x, 0, pos.y);
    modell.rotation.y = drehung;
    renderer.render(szene, kamera);
  };
  renderer.setAnimationLoop(zeichne);

  // Gesten: 1 Finger verschieben, 2 Finger zoomen und drehen
  const zeiger = new Map<number, { x: number; y: number }>();
  let start: { abstand: number; winkel: number; laenge: number; drehung: number } | null = null;
  const leinwand = renderer.domElement;
  leinwand.style.touchAction = 'none';
  const zweiFinger = () => {
    const [a, b] = [...zeiger.values()];
    return { laenge: Math.hypot(b.x - a.x, b.y - a.y), winkel: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  leinwand.addEventListener('pointerdown', (e) => {
    leinwand.setPointerCapture(e.pointerId);
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zeiger.size === 2) start = { abstand, drehung, ...zweiFinger() };
  });
  leinwand.addEventListener('pointermove', (e) => {
    const alt = zeiger.get(e.pointerId);
    if (!alt) return;
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zeiger.size === 1) {
      const k = abstand / window.innerHeight;
      pos.x += (e.clientX - alt.x) * k;
      pos.y += (e.clientY - alt.y) * k * 1.4;
    } else if (zeiger.size === 2 && start) {
      const jetzt = zweiFinger();
      abstand = THREE.MathUtils.clamp(start.abstand * (start.laenge / Math.max(1, jetzt.laenge)), radius * 1.5, radius * 15);
      drehung = start.drehung + (jetzt.winkel - start.winkel);
    }
  });
  const loslassen = (e: PointerEvent) => {
    zeiger.delete(e.pointerId);
    if (zeiger.size < 2) start = null;
  };
  leinwand.addEventListener('pointerup', loslassen);
  leinwand.addEventListener('pointercancel', loslassen);
  leinwand.addEventListener('wheel', (e) => {
    e.preventDefault();
    abstand = THREE.MathUtils.clamp(abstand * (1 + e.deltaY * 0.001), radius * 1.5, radius * 15);
  });

  foto.addEventListener('click', () => {
    const c = document.createElement('canvas');
    c.width = leinwand.width;
    c.height = leinwand.height;
    const ctx = c.getContext('2d')!;
    // Kamerabild wie „object-fit: cover“
    const vb = video.videoWidth || c.width;
    const vh = video.videoHeight || c.height;
    const s = Math.max(c.width / vb, c.height / vh);
    ctx.drawImage(video, (c.width - vb * s) / 2, (c.height - vh * s) / 2, vb * s, vh * s);
    zeichne();
    ctx.drawImage(leinwand, 0, 0);
    const link = document.createElement('a');
    link.href = c.toDataURL('image/jpeg', 0.9);
    link.download = 'meine-torte-im-raum.jpg';
    link.click();
  });

  schliessen.addEventListener('click', () => {
    renderer.setAnimationLoop(null);
    stream.getTracks().forEach((t) => t.stop());
    window.removeEventListener('resize', groesse);
    renderer.dispose();
    pmrem.dispose();
    huelle.remove();
  });
}

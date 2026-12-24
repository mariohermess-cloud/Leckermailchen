import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * AR-Vorschau: die Torte in Originalgröße im eigenen Raum.
 * iPhone/iPad: AR Quick Look (USDZ-Datei wird im Browser erzeugt).
 * Android: WebXR mit Bodenerkennung (Chrome mit ARCore).
 */

export type ArArt = 'quicklook' | 'webxr' | 'kamera' | null;

export interface ArPruefung {
  art: ArArt;
  /** warum echte AR (mit Raumerkennung) nicht verfügbar ist – für den Hinweis an den Kunden */
  grund: string;
}

/** Welche Art von AR dieses Gerät kann – und falls keine echte, warum nicht. */
export async function arPruefen(): Promise<ArPruefung> {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|TikTok|wv\)/.test(ua);
  const a = document.createElement('a');
  if (a.relList?.supports?.('ar')) return { art: 'quicklook', grund: '' };
  try {
    if (navigator.xr && (await navigator.xr.isSessionSupported('immersive-ar'))) return { art: 'webxr', grund: '' };
  } catch {
    /* nicht unterstützt */
  }
  let grund = '';
  if (inApp) grund = 'Dieser App-Browser unterstützt keine AR. Öffne den Link im normalen Browser (Safari bzw. Chrome).';
  else if (ios) grund = 'Echte AR gibt es auf dem iPhone nur in Safari. Tippe auf „Teilen“ → „In Safari öffnen“.';
  else if (android) grund = 'Für echte AR brauchst du Chrome und die App „Google Play-Dienste für AR“ (ARCore).';
  const handy = ios || android || navigator.maxTouchPoints > 1;
  const kamera = handy && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
  return { art: kamera ? 'kamera' : null, grund };
}

/** Textur in eine exportierbare Form bringen (Canvas/Bild); Datentexturen werden in ein Canvas kopiert. */
function exportTextur(t: THREE.Texture | null): THREE.Texture | null {
  if (!t) return null;
  const bild = t.image as { width?: number; height?: number; data?: ArrayLike<number> } | undefined;
  if (!bild || !bild.width || !bild.height) return null;
  if (typeof HTMLImageElement !== 'undefined' && (bild instanceof HTMLImageElement || bild instanceof HTMLCanvasElement || bild instanceof ImageBitmap)) return t;
  if (!bild.data) return null;
  const canvas = document.createElement('canvas');
  canvas.width = bild.width;
  canvas.height = bild.height;
  const ctx = canvas.getContext('2d')!;
  const pixel = ctx.createImageData(bild.width, bild.height);
  const kanaele = bild.data.length / (bild.width * bild.height);
  for (let i = 0; i < bild.width * bild.height; i++) {
    for (let c = 0; c < 4; c++) pixel.data[i * 4 + c] = c < kanaele ? bild.data[i * kanaele + c] : 255;
  }
  ctx.putImageData(pixel, 0, 0);
  const kopie = new THREE.CanvasTexture(canvas);
  kopie.colorSpace = t.colorSpace;
  kopie.wrapS = t.wrapS;
  kopie.wrapT = t.wrapT;
  kopie.repeat.copy(t.repeat);
  kopie.offset.copy(t.offset);
  return kopie;
}

const exportMaterialien = new Map<THREE.Material, THREE.MeshStandardMaterial>();
/** vereinfachtes Material für AR: Farbe, Glanz, Metall und Farbtextur (Relief-Texturen entfallen) */
function exportMaterial(m: THREE.Material): THREE.MeshStandardMaterial {
  let e = exportMaterialien.get(m);
  if (!e) {
    const s = m as THREE.MeshStandardMaterial;
    e = new THREE.MeshStandardMaterial({
      color: s.color ? s.color.clone() : new THREE.Color('#ffffff'),
      roughness: s.roughness ?? 0.6,
      metalness: s.metalness ?? 0,
      map: exportTextur(s.map ?? null),
      transparent: s.transparent,
      opacity: s.opacity,
      side: s.side,
    });
    exportMaterialien.set(m, e);
  }
  return e;
}

/**
 * Kopie der Torte für den Export: Instanzen werden zu normalen Meshes zusammengeführt
 * (je Instanzfarbe ein Mesh), Maße von cm auf Meter umgerechnet.
 */
export function exportKopie(torte: THREE.Object3D): THREE.Group {
  const wurzel = new THREE.Group();
  exportMaterialien.clear();
  torte.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(torte.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const farbe = new THREE.Color();
  // Deko mit Eckpunktfarben: Dreiecke gleicher Farbe werden über die ganze Torte zu einem Netz gesammelt
  const nachFarbe = new Map<string, { material: THREE.MeshStandardMaterial; position: number[]; normal: number[] }>();
  const sammle = (g: THREE.BufferGeometry, material: THREE.Material) => {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = g.getAttribute('color');
    const basis = exportMaterial(material);
    const stufen = 9;
    for (let i = 0; i < p.count; i += 3) {
      farbe.setRGB((c.getX(i) + c.getX(i + 1) + c.getX(i + 2)) / 3, (c.getY(i) + c.getY(i + 1) + c.getY(i + 2)) / 3, (c.getZ(i) + c.getZ(i + 1) + c.getZ(i + 2)) / 3);
      farbe.multiply(basis.color).convertLinearToSRGB();
      const grob = [farbe.r, farbe.g, farbe.b].map((x) => Math.round(Math.min(1, x) * stufen) / stufen);
      const schluessel = `${grob.join()}:${basis.metalness}:${basis.roughness}:${basis.side}`;
      let teil = nachFarbe.get(schluessel);
      if (!teil) {
        const eigen = basis.clone();
        eigen.color.setRGB(grob[0], grob[1], grob[2], THREE.SRGBColorSpace);
        nachFarbe.set(schluessel, (teil = { material: eigen, position: [], normal: [] }));
      }
      for (let k = i; k < i + 3; k++) {
        teil.position.push(p.getX(k), p.getY(k), p.getZ(k));
        teil.normal.push(n.getX(k), n.getY(k), n.getZ(k));
      }
    }
  };
  torte.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const lokal = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const inst = mesh as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      const gruppen = new Map<string, THREE.BufferGeometry[]>();
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m);
        const schluessel = inst.instanceColor ? (inst.getColorAt(i, farbe), farbe.getHexString()) : '';
        const g = inst.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(lokal, m));
        const liste = gruppen.get(schluessel) ?? [];
        liste.push(g);
        gruppen.set(schluessel, liste);
      }
      for (const [schluessel, liste] of gruppen) {
        const zusammen = mergeGeometries(liste, false);
        if (!zusammen) continue;
        const geo = mergeVertices(zusammen, 1e-4);
        let mat = exportMaterial(material);
        if (schluessel) {
          mat = mat.clone();
          mat.color.multiply(new THREE.Color(`#${schluessel}`));
        }
        wurzel.add(new THREE.Mesh(geo, mat));
      }
    } else {
      const roh = mesh.geometry.clone().applyMatrix4(lokal);
      if (mesh.geometry.userData.eckpunktfarben) {
        sammle(roh, material);
        return;
      }
      // Früchte tragen ihre Farben an den Eckpunkten; hier zählt die Grundfarbe, Nüsschen werden ein eigenes Teil
      if (material.vertexColors) roh.deleteAttribute('color');
      const akzent = mesh.geometry.userData.akzent as { ab: number; farbe: string } | undefined;
      if (!akzent) {
        wurzel.add(new THREE.Mesh(mergeVertices(roh, 1e-4), exportMaterial(material)));
        return;
      }
      const teil = (von: number, bis: number) => {
        const g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal']) g.setAttribute(name, new THREE.BufferAttribute((roh.getAttribute(name).array as Float32Array).slice(von * 3, bis * 3), 3));
        return mergeVertices(g, 1e-4);
      };
      const kerne = exportMaterial(material).clone();
      kerne.color.set(akzent.farbe);
      wurzel.add(new THREE.Mesh(teil(0, akzent.ab), exportMaterial(material)), new THREE.Mesh(teil(akzent.ab, roh.getAttribute('position').count), kerne));
    }
  });
  for (const teil of nachFarbe.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(teil.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(teil.normal, 3));
    wurzel.add(new THREE.Mesh(mergeVertices(g, 1e-4), teil.material));
  }
  wurzel.scale.setScalar(0.01); // cm → m
  // Der USDZ-Export liest die lokale Matrix, die three.js erst beim Rendern aktualisiert –
  // ohne das hier ginge der Maßstab verloren und die Torte wäre 100× zu groß (man steht „im Kuchen“).
  wurzel.updateMatrix();
  wurzel.updateMatrixWorld(true);
  return wurzel;
}

/** iPhone/iPad: USDZ erzeugen und mit AR Quick Look öffnen. */
export async function usdzDaten(torte: THREE.Object3D): Promise<Uint8Array> {
  const szene = new THREE.Scene();
  szene.add(exportKopie(torte));
  return new USDZExporter().parseAsync(szene, { quickLookCompatible: true });
}

export async function quickLook(torte: THREE.Object3D): Promise<void> {
  const daten = await usdzDaten(torte);
  const url = URL.createObjectURL(new Blob([daten as BlobPart], { type: 'model/vnd.usdz+zip' }));
  const link = document.createElement('a');
  link.rel = 'ar';
  link.href = `${url}#allowsContentScaling=0`;
  link.append(document.createElement('img')); // Quick Look verlangt ein Kind-Element
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Android: WebXR-Sitzung mit Bodenerkennung; Tippen stellt die Torte ab. */
export async function webXr(torte: THREE.Object3D): Promise<void> {
  const overlay = document.createElement('div');
  overlay.className = 'ar-overlay';
  const hinweis = document.createElement('p');
  hinweis.textContent = 'Handy langsam über den Tisch bewegen. Sobald der Ring erscheint: tippen, um die Torte abzustellen.';
  const schliessen = document.createElement('button');
  schliessen.type = 'button';
  schliessen.textContent = 'Schließen';
  overlay.append(hinweis, schliessen);
  document.body.append(overlay);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.xr.enabled = true;

  const szene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  szene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  szene.environmentIntensity = 0.7;
  szene.add(new THREE.HemisphereLight('#ffffff', '#bbaa99', 1.2));
  const licht = new THREE.DirectionalLight('#fff4e6', 1.6);
  licht.position.set(1, 3, 2);
  szene.add(licht);
  const kamera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 30);

  const modell = exportKopie(torte);
  modell.visible = false;
  modell.matrixAutoUpdate = true;
  szene.add(modell);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.12, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  ring.matrixAutoUpdate = false;
  ring.visible = false;
  szene.add(ring);

  const xr = navigator.xr!;
  const session = await xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay'],
    domOverlay: { root: overlay },
  });
  renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(session);
  const viewer = await session.requestReferenceSpace('viewer');
  const quelle = await session.requestHitTestSource!({ space: viewer });

  const aufraeumen = () => {
    quelle?.cancel();
    renderer.setAnimationLoop(null);
    renderer.dispose();
    pmrem.dispose();
    overlay.remove();
  };
  session.addEventListener('end', aufraeumen);
  schliessen.addEventListener('click', () => void session.end());

  const controller = renderer.xr.getController(0);
  controller.addEventListener('select', () => {
    if (!ring.visible) return;
    ring.matrix.decompose(modell.position, new THREE.Quaternion(), new THREE.Vector3());
    modell.visible = true;
    hinweis.textContent = 'Erneut tippen, um die Torte zu versetzen.';
  });
  szene.add(controller);

  renderer.setAnimationLoop((_zeit, frame) => {
    if (frame && quelle) {
      const raum = renderer.xr.getReferenceSpace();
      const treffer = frame.getHitTestResults(quelle);
      const pose = treffer.length && raum ? treffer[0].getPose(raum) : undefined;
      ring.visible = !!pose;
      if (pose) ring.matrix.fromArray(pose.transform.matrix);
    }
    renderer.render(szene, kamera);
  });
}

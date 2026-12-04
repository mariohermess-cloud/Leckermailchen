import * as THREE from 'three';

/**
 * Maßpfeile für die Vorschau: zeigen beim Verstellen eines Größenreglers, worauf sich die Zentimeter
 * beziehen (Breite und Höhe des Schriftzugs bzw. des Namensschilds). Die Pfeile gehören nicht zur
 * Torte – sie werden nur von der Bühne eingeblendet und landen weder in AR noch im Druck.
 */

export interface MassDaten {
  /** Ebene des Objekts im Raum: x = rechts, y = oben (in der Ebene des Schriftzugs), z = Blickrichtung */
  rahmen: THREE.Matrix4;
  /** Abstand der Pfeile von der Ebene in Blickrichtung (cm), damit sie über dem Objekt liegen */
  z: number;
  text: { breite: number; hoehe: number };
  schild?: { breite: number; hoehe: number };
}

const TEXT_FARBE = '#2b2523';
const SCHILD_FARBE = '#b5446e';

function zahl(wert: number): string {
  return `${wert.toFixed(1).replace('.', ',')} cm`;
}

function beschriftung(text: string, farbe: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const schrift = '600 34px system-ui, sans-serif';
  ctx.font = schrift;
  const breite = Math.ceil(ctx.measureText(text).width) + 28;
  canvas.width = breite;
  canvas.height = 52;
  ctx.font = schrift;
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(2, 2, breite - 4, 48, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = farbe;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, breite / 2, 27);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true }));
  const hoehe = 0.026; // Anteil der Bildhöhe: bleibt beim Zoomen gleich lesbar
  sprite.scale.set((hoehe * breite) / 52, hoehe, 1);
  sprite.renderOrder = 1001;
  return sprite;
}

/** Doppelpfeil von a nach b mit Zentimeter-Beschriftung in der Mitte. */
function doppelpfeil(a: THREE.Vector3, b: THREE.Vector3, farbe: string, wert: number, versatz: THREE.Vector3): THREE.Group {
  const gruppe = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: farbe, depthTest: false, depthWrite: false, transparent: true });
  const richtung = new THREE.Vector3().subVectors(b, a);
  const laenge = richtung.length();
  if (laenge < 1e-4) return gruppe;
  richtung.normalize();
  const kopf = Math.min(0.55, laenge * 0.25);
  const y = new THREE.Vector3(0, 1, 0);

  const schaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, laenge, 6), material);
  schaft.position.copy(a).add(b).multiplyScalar(0.5);
  schaft.quaternion.setFromUnitVectors(y, richtung);
  schaft.renderOrder = 1000;
  gruppe.add(schaft);

  for (const [spitze, nach] of [[a, richtung.clone().negate()], [b, richtung]] as const) {
    const kegel = new THREE.Mesh(new THREE.ConeGeometry(kopf * 0.4, kopf, 10), material);
    kegel.position.copy(spitze).addScaledVector(nach, -kopf / 2);
    kegel.quaternion.setFromUnitVectors(y, nach);
    kegel.renderOrder = 1000;
    gruppe.add(kegel);
  }

  const label = beschriftung(zahl(wert), farbe);
  label.position.copy(a).add(b).multiplyScalar(0.5).add(versatz);
  gruppe.add(label);
  return gruppe;
}

/** Baut die Maßpfeile in der Ebene des Objekts. */
export function baueMasse(daten: MassDaten): THREE.Group {
  const wurzel = new THREE.Group();
  wurzel.matrixAutoUpdate = false;
  wurzel.matrix.copy(daten.rahmen);
  wurzel.matrixWorldNeedsUpdate = true;

  const { z } = daten;
  const aussen = daten.schild ?? daten.text;
  const abstand = 0.55;

  // Breite unter dem Objekt
  const unten = -aussen.hoehe / 2 - abstand;
  wurzel.add(doppelpfeil(new THREE.Vector3(-aussen.breite / 2, unten, z), new THREE.Vector3(aussen.breite / 2, unten, z), daten.schild ? SCHILD_FARBE : TEXT_FARBE, aussen.breite, new THREE.Vector3(0, -0.9, 0)));
  // Höhe rechts vom Objekt
  const rechts = aussen.breite / 2 + abstand;
  wurzel.add(doppelpfeil(new THREE.Vector3(rechts, -aussen.hoehe / 2, z), new THREE.Vector3(rechts, aussen.hoehe / 2, z), daten.schild ? SCHILD_FARBE : TEXT_FARBE, aussen.hoehe, new THREE.Vector3(1.9, 0, 0)));

  // mit Namensschild zusätzlich die Höhe der Schrift selbst (links, innerhalb des Schilds)
  if (daten.schild) {
    const links = -daten.text.breite / 2 - 0.3;
    wurzel.add(doppelpfeil(new THREE.Vector3(links, -daten.text.hoehe / 2, z), new THREE.Vector3(links, daten.text.hoehe / 2, z), TEXT_FARBE, daten.text.hoehe, new THREE.Vector3(-1.9, 0, 0)));
  }
  return wurzel;
}

export function entsorgeMasse(gruppe: THREE.Object3D): void {
  gruppe.traverse((o) => {
    const objekt = o as THREE.Mesh | THREE.Sprite;
    const geometrie = (objekt as THREE.Mesh).geometry;
    if (geometrie) geometrie.dispose();
    const material = objekt.material as THREE.Material | THREE.SpriteMaterial | undefined;
    if (!material) return;
    (material as THREE.SpriteMaterial).map?.dispose();
    material.dispose();
  });
}

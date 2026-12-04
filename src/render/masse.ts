import * as THREE from 'three';

/**
 * Maßlinien für die Vorschau: zeigen beim Verstellen eines Größenreglers, worauf sich die Zentimeter
 * beziehen (Breite und Höhe des Schriftzugs bzw. des Namensschilds). Gezeichnet wie in einer
 * technischen Zeichnung: Hilfslinien vom Objekt, Maßpfeil parallel zur Kante, Zahl parallel zum Pfeil.
 * Die Linien gehören nicht zur Torte – sie werden nur von der Bühne eingeblendet und landen weder
 * in AR noch im Druck.
 */

export interface MassDaten {
  /** Ebene des Objekts im Raum: x = rechts, y = oben (in der Ebene des Schriftzugs), z = Blickrichtung */
  rahmen: THREE.Matrix4;
  /** Abstand der Maßlinien von der Ebene in Blickrichtung (cm), damit sie über dem Objekt liegen */
  z: number;
  text: { breite: number; hoehe: number };
  schild?: { breite: number; hoehe: number };
}

const TEXT_FARBE = '#2b2523';
const SCHILD_FARBE = '#b5446e';
const LINIE = 0.04;

function zahl(wert: number): string {
  return `${wert.toFixed(1).replace('.', ',')} cm`;
}

const ueberlagert = { depthTest: false, depthWrite: false, transparent: true } as const;

/** Maßzahl als flaches Schild in der Ebene des Objekts (liest sich parallel zur Maßlinie). */
function beschriftung(text: string, farbe: string, hoehe: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const px = 64;
  const schrift = `600 ${px}px system-ui, sans-serif`;
  ctx.font = schrift;
  const breite = Math.ceil(ctx.measureText(text).width) + 24;
  canvas.width = breite;
  canvas.height = px + 20;
  ctx.font = schrift;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; // heller Rand: lesbar auf jedem Untergrund
  ctx.strokeText(text, breite / 2, canvas.height / 2 + 2);
  ctx.fillStyle = farbe;
  ctx.fillText(text, breite / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const flaeche = hoehe * (canvas.height / px);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry((flaeche * canvas.width) / canvas.height, flaeche), new THREE.MeshBasicMaterial({ map: texture, ...ueberlagert }));
  mesh.renderOrder = 1002;
  return mesh;
}

function strecke(a: THREE.Vector3, b: THREE.Vector3, material: THREE.Material, dicke = LINIE): THREE.Mesh {
  const richtung = new THREE.Vector3().subVectors(b, a);
  const laenge = richtung.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(dicke, dicke, Math.max(laenge, 1e-4), 6), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  if (laenge > 1e-4) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), richtung.normalize());
  mesh.renderOrder = 1000;
  return mesh;
}

interface Linie {
  /** Start und Ende des Maßpfeils */
  a: THREE.Vector3;
  b: THREE.Vector3;
  /** Punkte am Objekt, von denen Hilfslinien zu a bzw. b führen */
  hilfA: THREE.Vector3;
  hilfB: THREE.Vector3;
  wert: number;
  farbe: string;
  /** Seite der Maßzahl, senkrecht zur Linie (Einheitsvektor) */
  aussen: THREE.Vector3;
}

function masslinie(l: Linie, textHoehe: number): THREE.Group {
  const gruppe = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: l.farbe, ...ueberlagert });
  const hilfMaterial = new THREE.MeshBasicMaterial({ color: l.farbe, ...ueberlagert, opacity: 0.55 });
  const richtung = new THREE.Vector3().subVectors(l.b, l.a);
  const laenge = richtung.length();
  if (laenge < 1e-4) return gruppe;
  richtung.normalize();
  const kopf = Math.min(0.5, laenge * 0.22);

  // Hilfslinien: vom Objektrand bis ein Stück über die Maßlinie hinaus
  for (const [von, bis] of [[l.hilfA, l.a], [l.hilfB, l.b]] as const) {
    const ueber = new THREE.Vector3().subVectors(bis, von).normalize().multiplyScalar(0.22);
    gruppe.add(strecke(von, bis.clone().add(ueber), hilfMaterial, LINIE * 0.6));
  }

  // Maßpfeil: Schaft endet am Pfeilansatz, Spitzen zeigen auf die Hilfslinien
  gruppe.add(strecke(l.a.clone().addScaledVector(richtung, kopf * 0.8), l.b.clone().addScaledVector(richtung, -kopf * 0.8), material));
  const y = new THREE.Vector3(0, 1, 0);
  for (const [spitze, nach] of [[l.a, richtung.clone().negate()], [l.b, richtung.clone()]] as const) {
    const kegel = new THREE.Mesh(new THREE.ConeGeometry(kopf * 0.36, kopf, 12), material);
    kegel.position.copy(spitze).addScaledVector(nach, -kopf / 2);
    kegel.quaternion.setFromUnitVectors(y, nach);
    kegel.renderOrder = 1000;
    gruppe.add(kegel);
  }

  // Maßzahl: parallel zur Linie, neben ihr (senkrechte Maße lesen sich von unten nach oben)
  const text = beschriftung(zahl(l.wert), l.farbe, textHoehe);
  const winkel = Math.atan2(richtung.y, richtung.x);
  text.rotation.z = Math.abs(winkel) > Math.PI / 2 ? winkel + Math.PI : winkel;
  text.position.copy(l.a).add(l.b).multiplyScalar(0.5).addScaledVector(l.aussen, textHoehe * 0.85 + 0.12);
  gruppe.add(text);
  return gruppe;
}

/** Baut die Maßlinien in der Ebene des Objekts. */
export function baueMasse(daten: MassDaten): THREE.Group {
  const wurzel = new THREE.Group();
  wurzel.matrixAutoUpdate = false;
  wurzel.matrix.copy(daten.rahmen);
  wurzel.matrixWorldNeedsUpdate = true;

  const { z } = daten;
  const o = daten.schild ?? daten.text;
  const farbe = daten.schild ? SCHILD_FARBE : TEXT_FARBE;
  const abstand = 0.7;
  const v = (x: number, y: number) => new THREE.Vector3(x, y, z);
  const textHoehe = Math.min(1.1, Math.max(0.65, Math.min(o.breite, o.hoehe) * 0.24));

  // Breite: unter dem Objekt, Zahl darunter
  const unten = -o.hoehe / 2 - abstand;
  wurzel.add(
    masslinie({ a: v(-o.breite / 2, unten), b: v(o.breite / 2, unten), hilfA: v(-o.breite / 2, -o.hoehe / 2), hilfB: v(o.breite / 2, -o.hoehe / 2), wert: o.breite, farbe, aussen: new THREE.Vector3(0, -1, 0) }, textHoehe),
  );
  // Höhe: rechts vom Objekt, Zahl rechts daneben
  const rechts = o.breite / 2 + abstand;
  wurzel.add(
    masslinie({ a: v(rechts, -o.hoehe / 2), b: v(rechts, o.hoehe / 2), hilfA: v(o.breite / 2, -o.hoehe / 2), hilfB: v(o.breite / 2, o.hoehe / 2), wert: o.hoehe, farbe, aussen: new THREE.Vector3(1, 0, 0) }, textHoehe),
  );
  // mit Namensschild zusätzlich die Höhe der Schrift selbst, links außen mit Hilfslinien zu den Buchstaben
  if (daten.schild) {
    const links = -o.breite / 2 - abstand;
    const t = daten.text;
    wurzel.add(
      masslinie({ a: v(links, -t.hoehe / 2), b: v(links, t.hoehe / 2), hilfA: v(-t.breite / 2, -t.hoehe / 2), hilfB: v(-t.breite / 2, t.hoehe / 2), wert: t.hoehe, farbe: TEXT_FARBE, aussen: new THREE.Vector3(-1, 0, 0) }, textHoehe),
    );
  }
  return wurzel;
}

export function entsorgeMasse(gruppe: THREE.Object3D): void {
  gruppe.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const material = mesh.material as THREE.MeshBasicMaterial;
    material.map?.dispose();
    material.dispose();
  });
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, type Rng } from './random';

/**
 * Früchte als echte Geometrie: Erdbeeren mit eingesenkten Nüsschen, Himbeeren aus einzelnen
 * Steinfrüchtchen mit Härchen, Heidelbeeren mit Krönchen und Reif.
 * Farben liegen an den Eckpunkten, jede Frucht braucht deshalb nur einen Zeichenaufruf.
 * Je Sorte gibt es drei Formen, die sich alle Torten teilen.
 */

const FORMEN = 3;
const misch = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, THREE.MathUtils.clamp(t, 0, 1));
const F = (hex: string) => new THREE.Color(hex);

function streu(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
/** weiches 3D-Rauschen 0…1 */
function rauschen(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const w = (t: number) => t * t * (3 - 2 * t);
  const u = w(x - X), v = w(y - Y), q = w(z - Z);
  const l = THREE.MathUtils.lerp;
  const e = (k: number) => l(l(streu(X, Y, k), streu(X + 1, Y, k), u), l(streu(X, Y + 1, k), streu(X + 1, Y + 1, k), u), v);
  return l(e(Z), e(Z + 1), q);
}

function faerbe(g: THREE.BufferGeometry, f: (i: number) => THREE.Color): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) f(i).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
const geteilt = (g: THREE.BufferGeometry) => {
  g.userData.shared = true;
  return g;
};
/**
 * Grundfarbe ins Material, Eckpunktfarben als Verhältnis dazu: Das Ergebnis ist gleich,
 * aber Formate ohne Eckpunktfarben (AR auf dem iPhone) zeigen die Frucht trotzdem farbig.
 */
function bezogenAuf(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const b = F(hex);
  const c = g.getAttribute('color');
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) / b.r, c.getY(i) / b.g, c.getZ(i) / b.b);
  return g;
}
const EB_FARBE = '#cf1a1c';
const HB_FARBE = '#b81f46';
const BB_FARBE = '#3f4a80';
const speicher = new Map<string, THREE.BufferGeometry>();
function einmal(name: string, baue: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = speicher.get(name);
  if (!g) speicher.set(name, (g = geteilt(baue())));
  return g;
}

/* ---------- Erdbeere ---------- */

const EB_HOEHE = 2.75;
const EB_PROFIL = new THREE.SplineCurve(
  [[0, 0], [0.5, 0.0], [0.92, 0.1], [1.16, 0.42], [1.22, 0.82], [1.12, 1.28], [0.88, 1.78], [0.58, 2.24], [0.3, 2.58], [0.12, 2.72], [0, EB_HOEHE]].map(([x, y]) => new THREE.Vector2(x, y)),
);

function erdbeerForm(seed: number, halb: boolean): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const ph = rng() * 6.28;
  const schief = 0.1 + rng() * 0.12;
  const punkt = (v: number, a: number): THREE.Vector3 => {
    const p = EB_PROFIL.getPoint(v);
    const y = p.y;
    const beule = 1 + 0.055 * Math.cos(a + ph) + 0.035 * Math.cos(3 * a + ph * 2 + y) + 0.05 * (rauschen(Math.cos(a) * 1.4 + 5, y * 1.1, Math.sin(a) * 1.4 + seed) - 0.5);
    const r = Math.max(0, p.x) * beule;
    const k = (y / EB_HOEHE) ** 2 * schief;
    return new THREE.Vector3(Math.sin(a) * r + Math.cos(ph) * k, y, Math.cos(a) * r + (halb ? 0 : Math.sin(ph) * k));
  };
  const normale = (v: number, a: number) => {
    const d = 0.004;
    const x = punkt(Math.min(1, v + d), a).sub(punkt(Math.max(0, v - d), a));
    const y = punkt(v, a + 0.02).sub(punkt(v, a - 0.02));
    return y.cross(x).normalize();
  };
  // Nüsschen in Spiralen, zur Spitze hin enger
  const kerne: Array<{ p: THREE.Vector3; n: THREE.Vector3; t: THREE.Vector3; s: number }> = [];
  const anzahl = 128;
  for (let i = 0; i < anzahl; i++) {
    const v = 0.2 + 0.745 * ((i + 0.5) / anzahl) ** 0.86;
    let a = i * 2.39996 + (rng() - 0.5) * 0.1;
    if (halb) {
      a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > Math.PI / 2 - 0.12) continue;
    }
    const p = punkt(v, a);
    kerne.push({ p, n: normale(v, a), t: punkt(Math.min(1, v + 0.02), a).sub(p).normalize(), s: 0.85 + rng() * 0.3 });
  }
  const U = halb ? 42 : 80;
  const V = 52;
  const pos: number[] = [];
  const farben: number[] = [];
  const index: number[] = [];
  const umriss: [THREE.Vector2[], THREE.Vector2[]] = [[], []];
  const tief = F('#a3040d'), rot = F('#d3101a'), hell = F('#ea3a2c'), blass = F('#f3b79a');
  for (let j = 0; j <= V; j++) {
    const v = j / V;
    for (let i = 0; i <= U; i++) {
      const a = halb ? -Math.PI / 2 + (i / U) * Math.PI : (i / U) * Math.PI * 2;
      const p = punkt(v, a);
      let d2 = 9;
      for (const k of kerne) d2 = Math.min(d2, k.p.distanceToSquared(p));
      const n = normale(v, a);
      const mulde = Math.exp(-d2 / 0.0125);
      if (v > 0.12 && v < 0.99) p.addScaledVector(n, 0.02 - 0.06 * mulde - 0.015 * Math.exp(-d2 / 0.05));
      pos.push(p.x, p.y, p.z);
      if (i === 0) umriss[0].push(new THREE.Vector2(p.x, p.y));
      if (i === U) umriss[1].push(new THREE.Vector2(p.x, p.y));
      const fleck = rauschen(p.x * 1.3 + 9, p.y * 1.1, p.z * 1.3 + seed);
      let c = misch(tief, rot, 0.25 + fleck * 1.0);
      c = misch(c, hell, Math.exp(-d2 / 0.03) * 0.5 + Math.max(0, fleck - 0.6) * 0.8);
      c = misch(c, blass, 1 - THREE.MathUtils.smoothstep(v + 0.05 * (rauschen(p.x * 4, 0, p.z * 4) - 0.5), 0.08, 0.27));
      farben.push(c.r, c.g, c.b);
      if (i < U && j < V) {
        const q = j * (U + 1) + i;
        index.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1);
      }
    }
  }
  const haut = new THREE.BufferGeometry();
  haut.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  haut.setAttribute('color', new THREE.Float32BufferAttribute(farben, 3));
  haut.setIndex(index);
  haut.computeVertexNormals();
  if (!halb) {
    // Naht schließen: erste und letzte Spalte bekommen dieselbe Normale
    const n = haut.getAttribute('normal');
    for (let j = 0; j <= V; j++) {
      const a = j * (U + 1), b = a + U;
      const m = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, m.x, m.y, m.z);
      n.setXYZ(b, m.x, m.y, m.z);
    }
  }
  const teile: THREE.BufferGeometry[] = [haut.toNonIndexed()];
  const matrix = new THREE.Matrix4();
  const gelb = F('#e9b945'), braun = F('#bf7a25');
  for (const k of kerne) {
    const s = new THREE.SphereGeometry(1, 6, 4).toNonIndexed();
    const eng = 1 - 0.4 * THREE.MathUtils.smoothstep(k.p.y, 1.7, 2.7);
    s.scale(0.034 * k.s * eng, 0.062 * k.s * eng, 0.026);
    const quer = new THREE.Vector3().crossVectors(k.t, k.n).normalize();
    matrix.makeBasis(quer, k.t, k.n).setPosition(k.p.clone().addScaledVector(k.n, -0.026));
    s.applyMatrix4(matrix);
    const c = misch(gelb, braun, streu(k.p.x, k.p.y, k.p.z));
    teile.push(faerbe(s, () => c));
  }
  const g = mergeGeometries(teile)!;
  // Für Formate ohne Eckpunktfarben: ab diesem Eckpunkt beginnen die Nüsschen
  g.userData.umriss = umriss;
  g.userData.akzent = { ab: teile[0].getAttribute('position').count, farbe: '#e0a838' };
  return g;
}

const erdbeerMaterial = () =>
  new THREE.MeshPhysicalMaterial({ color: EB_FARBE, vertexColors: true, roughness: 0.34, clearcoat: 0.75, clearcoatRoughness: 0.16, sheen: 0.25, sheenRoughness: 0.4, sheenColor: F('#ff6a4a'), emissive: F('#5a0206'), emissiveIntensity: 0.16, specularIntensity: 0.8 });

export function erdbeere(rng: Rng): THREE.Object3D {
  const k = Math.floor(rng() * FORMEN);
  const m = new THREE.Mesh(einmal(`erdbeere${k}`, () => bezogenAuf(erdbeerForm(11 + k * 7, false), EB_FARBE)), erdbeerMaterial());
  const s = 0.93 + rng() * 0.14;
  m.scale.set(s, s * (0.94 + rng() * 0.12), s);
  m.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
  return m;
}

/** liegende Erdbeere mit grünem Kelch und Stielansatz */
export function erdbeereGruen(rng: Rng): THREE.Object3D {
  const frucht = erdbeere(rng);
  frucht.rotation.set(0, rng() * 6.28, 0);
  const g = new THREE.Group();
  const kelch = einmal('kelch', () => {
    const teile: THREE.BufferGeometry[] = [];
    const r = mulberry32(17);
    for (let i = 0; i < 9; i++) {
      const lang = 0.95 + r() * 0.35;
      const blatt = new THREE.PlaneGeometry(1, 1, 4, 7);
      const p = blatt.getAttribute('position');
      const hoch = 0.1 + r() * 0.25;
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k) * 2;
        const v = p.getY(k) + 0.5;
        const breit = 0.21 * Math.sin(Math.PI * Math.min(0.99, 0.2 + v * 0.8));
        p.setXYZ(k, u * breit, -0.06 + hoch * v * v - 0.35 * v * v * v + 0.12 * u * u * breit, 0.1 + v * lang);
      }
      blatt.computeVertexNormals();
      blatt.rotateY((i / 9) * 6.283 + r() * 0.25);
      teile.push(faerbe(blatt.toNonIndexed(), (k) => misch(F('#3f7d2c'), F('#8cb84a'), 0.2 + 0.5 * streu(k, i, 2))));
    }
    const stiel = new THREE.CylinderGeometry(0.06, 0.08, 0.5, 6).translate(0, -0.26, 0).toNonIndexed();
    teile.push(faerbe(stiel, () => F('#7da048')));
    return bezogenAuf(mergeGeometries(teile)!, '#5a9438');
  });
  g.add(frucht, new THREE.Mesh(kelch, new THREE.MeshPhysicalMaterial({ color: '#5a9438', vertexColors: true, roughness: 0.55, side: THREE.DoubleSide })));
  g.position.y = -1.2;
  const lage = new THREE.Group();
  lage.add(g);
  lage.rotation.set(1.15 + (rng() - 0.5) * 0.7, rng() * 6.28, 0, 'YXZ');
  lage.position.y = 1.1;
  const halter = new THREE.Group();
  halter.add(lage);
  return halter;
}

/** Schnittfläche einer Erdbeere: heller Kern, feine Fasern, roter Rand. */
function schnittBild(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(128, 150, 6, 128, 138, 128);
  g.addColorStop(0, '#fff3ea');
  g.addColorStop(0.2, '#fbd9cb');
  g.addColorStop(0.45, '#f39a8a');
  g.addColorStop(0.72, '#e4473f');
  g.addColorStop(1, '#c4101a');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const rng = mulberry32(4);
  for (let i = 0; i < 150; i++) {
    const a = rng() * 6.28;
    const r0 = 26 + rng() * 26;
    const r1 = r0 + 30 + rng() * 62;
    x.strokeStyle = rng() < 0.6 ? `rgba(255,236,226,${0.12 + rng() * 0.3})` : `rgba(190,20,30,${0.1 + rng() * 0.2})`;
    x.lineWidth = 0.8 + rng() * 1.8;
    x.beginPath();
    x.moveTo(128 + Math.cos(a) * r0 * 0.75, 148 + Math.sin(a) * r0);
    x.lineTo(128 + Math.cos(a) * r1, 142 + Math.sin(a) * r1);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  return t;
}
let schnittTextur: THREE.CanvasTexture | null = null;

export function erdbeerHaelfte(rng: Rng): THREE.Object3D {
  const k = Math.floor(rng() * FORMEN);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(einmal(`haelfte${k}`, () => bezogenAuf(erdbeerForm(41 + k * 5, true), EB_FARBE)), erdbeerMaterial()));
  const flaeche = einmal(`flaeche${k}`, () => {
    // Umriss kommt aus der Haut, damit die Schnittfläche genau abschließt
    const [links, rechts] = einmal(`haelfte${k}`, () => bezogenAuf(erdbeerForm(41 + k * 5, true), EB_FARBE)).userData.umriss as [THREE.Vector2[], THREE.Vector2[]];
    const s = new THREE.Shape([...rechts, ...[...links].reverse()].filter((p, n, alle) => n === 0 || p.distanceTo(alle[n - 1]) > 0.004));
    const f = new THREE.ShapeGeometry(s, 4);
    const uv = f.getAttribute('uv');
    const q = f.getAttribute('position');
    for (let i = 0; i < q.count; i++) uv.setXY(i, 0.5 + q.getX(i) / 2.6, q.getY(i) / EB_HOEHE);
    return f;
  });
  schnittTextur ??= schnittBild();
  const f = new THREE.Mesh(flaeche, new THREE.MeshPhysicalMaterial({ map: schnittTextur, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide }));
  f.position.z = 0.005;
  g.add(f);
  // Schnittseite zeigt schräg nach oben außen
  const halter = new THREE.Group();
  g.rotation.set(0.85, 0, 0);
  g.position.set(0, 0.36, -0.95);
  halter.add(g);
  halter.rotation.y = rng() * Math.PI * 2;
  halter.scale.setScalar(0.95 + rng() * 0.1);
  return halter;
}

/* ---------- Himbeere ---------- */

function himbeerForm(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const teile: THREE.BufferGeometry[] = [];
  const profil = new THREE.SplineCurve([[0.6, 0.12], [0.68, 0.34], [0.66, 0.62], [0.56, 0.9], [0.4, 1.12], [0.2, 1.26], [0.0, 1.31]].map(([x, y]) => new THREE.Vector2(x, y)));
  const tief = F('#7d0a2a'), rot = F('#c21d48'), hell = F('#e4506f');
  const mitte = new THREE.Vector3(0, 0.55, 0);
  const reihen = 8;
  for (let j = 0; j < reihen; j++) {
    const v = j / (reihen - 1);
    const p = profil.getPoint(v);
    const n = Math.max(1, Math.round((p.x * 6.283) / 0.29));
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) * 0.5) / n) * 6.283 + (rng() - 0.5) * 0.14;
      const c = new THREE.Vector3(Math.cos(a) * p.x, p.y + (rng() - 0.5) * 0.04, Math.sin(a) * p.x);
      const aussen = c.clone().sub(mitte).normalize();
      const r = 0.172 + rng() * 0.028;
      const kugel = new THREE.SphereGeometry(r, 9, 6);
      const nn = kugel.getAttribute('normal');
      const eigen = misch(rot, rng() < 0.5 ? hell : tief, rng() * 0.45);
      const richtung = new THREE.Vector3();
      faerbe(kugel, (k) => {
        richtung.fromBufferAttribute(nn, k);
        return misch(tief.clone().multiplyScalar(0.35), eigen, THREE.MathUtils.smoothstep(richtung.dot(aussen), -0.15, 0.7));
      });
      kugel.translate(c.x, c.y, c.z);
      teile.push(kugel);
      if (rng() < 0.62) {
        // feines Härchen (Griffel) auf dem Steinfrüchtchen
        const l = 0.13 + rng() * 0.1;
        const haar = new THREE.ConeGeometry(0.009, l, 3, 1, true);
        haar.translate(0, l / 2, 0);
        const dreh = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), aussen.clone().add(new THREE.Vector3((rng() - 0.5) * 1.1, 0.35, (rng() - 0.5) * 1.1)).normalize());
        haar.applyQuaternion(dreh).translate(c.x + aussen.x * r * 0.95, c.y + aussen.y * r * 0.95, c.z + aussen.z * r * 0.95);
        teile.push(faerbe(haar, () => F('#d79a62')));
      }
    }
  }
  const kern = new THREE.SphereGeometry(0.6, 14, 10);
  kern.scale(0.95, 1.05, 0.95).translate(0, 0.6, 0);
  teile.push(faerbe(kern, () => F('#4a0418')));
  return mergeGeometries(teile)!;
}

export function himbeere(rng: Rng): THREE.Object3D {
  const k = Math.floor(rng() * FORMEN);
  const m = new THREE.Mesh(
    einmal(`himbeere${k}`, () => bezogenAuf(himbeerForm(5 + k * 9), HB_FARBE)),
    new THREE.MeshPhysicalMaterial({ color: HB_FARBE, vertexColors: true, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3, sheen: 0.7, sheenRoughness: 0.35, sheenColor: F('#ffb0bf'), emissive: F('#50021a'), emissiveIntensity: 0.14 }),
  );
  m.scale.setScalar(0.96 + rng() * 0.14);
  m.rotation.set((rng() - 0.5) * 0.6, rng() * Math.PI * 2, (rng() - 0.5) * 0.6);
  return m;
}

/* ---------- Heidelbeere ---------- */

function heidelbeerForm(seed: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.58, 40, 30);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  const dunkel = F('#1b2146'), blau = F('#39457f'), reif = F('#8d9bc9'), krone = F('#221a33');
  const tief: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const th = Math.acos(THREE.MathUtils.clamp(v.y, -1, 1));
    const a = Math.atan2(v.x, v.z);
    // Krönchen: fünfzackiger Kranz mit Mulde in der Mitte
    const zacke = 0.5 + 0.5 * Math.cos(5 * a + seed);
    const kranz = Math.exp(-(((th - 0.36 - 0.07 * zacke) / 0.085) ** 2)) * (0.045 + 0.075 * zacke);
    const mulde = -0.13 * (1 - THREE.MathUtils.smoothstep(th, 0.12, 0.34));
    const r = 0.58 * (1 + 0.02 * Math.cos(2 * a + seed)) + kranz + mulde;
    p.setXYZ(i, v.x * r, v.y * r * 0.9 + 0.52, v.z * r);
    tief.push(THREE.MathUtils.clamp(1 - THREE.MathUtils.smoothstep(th, 0.2, 0.44), 0, 1));
  }
  g.computeVertexNormals();
  return faerbe(g, (i) => {
    const n = rauschen(p.getX(i) * 3.2 + seed, p.getY(i) * 3.2, p.getZ(i) * 3.2) * 0.65 + rauschen(p.getX(i) * 9, p.getY(i) * 9 + seed, p.getZ(i) * 9) * 0.35;
    return misch(misch(misch(dunkel, blau, n * 1.3), reif, Math.max(0, n - 0.42) * 1.5), krone, tief[i] * 0.85);
  });
}

export function heidelbeere(rng: Rng): THREE.Object3D {
  const k = Math.floor(rng() * FORMEN);
  const m = new THREE.Mesh(
    einmal(`heidelbeere${k}`, () => bezogenAuf(heidelbeerForm(3 + k * 11), BB_FARBE)),
    new THREE.MeshPhysicalMaterial({ color: BB_FARBE, vertexColors: true, roughness: 0.52, sheen: 1, sheenRoughness: 0.45, sheenColor: F('#a9b8ea'), clearcoat: 0.12, clearcoatRoughness: 0.5 }),
  );
  const g = new THREE.Group();
  m.position.y = -0.52;
  const dreh = new THREE.Group();
  dreh.add(m);
  dreh.position.y = 0.52;
  dreh.rotation.set((rng() - 0.5) * 1.7, rng() * 6.28, (rng() - 0.5) * 1.7);
  g.add(dreh);
  g.scale.setScalar(0.92 + rng() * 0.2);
  return g;
}

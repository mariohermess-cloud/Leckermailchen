import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { istMetallic } from '../../archiv/farben';
import { mulberry32, type Rng } from '../random';

/**
 * Werkzeug für die Deko-Stücke: Ein Stück wird aus vielen Teilen zusammengesetzt und danach je
 * Oberfläche zu einem einzigen Netz verschmolzen. Farben und die Verdunklung in Fugen liegen an den
 * Eckpunkten. Fertige Netze werden je Sorte und Farbe wiederverwendet.
 */

/** Oberflächen: matt = Fondant, creme = Buttercreme, glanz = Guss oder Zucker, metall = Gold, blatt = dünn und beidseitig */
export type Flaeche = 'matt' | 'creme' | 'glanz' | 'metall' | 'blatt' | 'satin';

/** ein Stück Deko, steht auf y = 0; Vorderseite zeigt nach +z */
export type Builder = (farbe: string, rng: Rng) => THREE.Object3D;

export const F = (hex: string) => new THREE.Color(hex);
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const klemme = THREE.MathUtils.clamp;
export const stufe = THREE.MathUtils.smoothstep;
export const mische = (a: string, b: string, t: number) => `#${F(a).lerp(F(b), t).getHexString()}`;

function streu(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
/** weiches 3D-Rauschen 0…1 */
export function rauschen(x: number, y: number, z: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const w = (t: number) => t * t * (3 - 2 * t);
  const u = w(x - X), v = w(y - Y), q = w(z - Z);
  const l = THREE.MathUtils.lerp;
  const e = (k: number) => l(l(streu(X, Y, k), streu(X + 1, Y, k), u), l(streu(X, Y + 1, k), streu(X + 1, Y + 1, k), u), v);
  return l(e(Z), e(Z + 1), q);
}

/** Helligkeit (Zahl) oder Farbe je Eckpunkt, abhängig von Ort und Normale vor dem Einbau */
export type Toenung = (p: THREE.Vector3, n: THREE.Vector3) => number | THREE.Color;

export interface Lage {
  /** Ort */
  o?: [number, number, number];
  /** Drehung um x, y, z (Bogenmaß) */
  d?: [number, number, number];
  /** Skalierung */
  s?: number | [number, number, number];
}

export function matrix({ o = [0, 0, 0], d = [0, 0, 0], s = 1 }: Lage): THREE.Matrix4 {
  const k = typeof s === 'number' ? [s, s, s] : s;
  return new THREE.Matrix4().compose(V(...o), new THREE.Quaternion().setFromEuler(new THREE.Euler(d[0], d[1], d[2], 'YXZ')), V(k[0], k[1], k[2]));
}

/** legt +y eines Teils in Richtung `nach` und setzt es an `o` */
export function richte(o: THREE.Vector3, nach: THREE.Vector3, s: number | [number, number, number] = 1, dreh = 0): THREE.Matrix4 {
  const k = typeof s === 'number' ? [s, s, s] : s;
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), nach.clone().normalize());
  q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), dreh));
  return new THREE.Matrix4().compose(o, q, V(k[0], k[1], k[2]));
}

export class Bauplan {
  private readonly teile = new Map<Flaeche, Array<{ g: THREE.BufferGeometry }>>();
  constructor(readonly rng: Rng) {}

  /** Teil hinzufügen. Metallische Farben landen von selbst auf der Metalloberfläche. */
  teil(g: THREE.BufferGeometry, farbe: string, flaeche: Flaeche = 'matt', lage: Lage | THREE.Matrix4 = {}, toenung?: Toenung): this {
    const art = istMetallic(farbe) ? 'metall' : flaeche;
    let q = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(q.attributes)) if (name !== 'position' && name !== 'normal') q.deleteAttribute(name);
    const n = q.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    const grund = F(farbe);
    const p = q.getAttribute('position');
    const nn = q.getAttribute('normal');
    const vp = new THREE.Vector3();
    const vn = new THREE.Vector3();
    const f = new THREE.Color();
    for (let i = 0; i < n; i++) {
      f.copy(grund);
      if (toenung) {
        const t = toenung(vp.fromBufferAttribute(p, i), vn.fromBufferAttribute(nn, i));
        if (typeof t === 'number') f.setRGB(f.r * Math.pow(t, 0.85), f.g * t, f.b * Math.pow(t, 1.1));
        else f.copy(t);
      }
      f.toArray(c, i * 3);
    }
    q.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = lage instanceof THREE.Matrix4 ? lage : matrix(lage);
    q = q.applyMatrix4(m);
    if (m.determinant() < 0) {
      // gespiegelte Teile: Umlaufsinn der Dreiecke wieder richtigstellen
      for (const a of Object.values(q.attributes) as THREE.BufferAttribute[]) {
        const arr = a.array as Float32Array;
        for (let i = 0; i < arr.length; i += 9) for (let k = 0; k < 3; k++) [arr[i + 3 + k], arr[i + 6 + k]] = [arr[i + 6 + k], arr[i + 3 + k]];
      }
    }
    const liste = this.teile.get(art) ?? [];
    liste.push({ g: q });
    this.teile.set(art, liste);
    return this;
  }

  /** alle Teile eines anderen Plans übernehmen, an neuer Stelle */
  plan(b: Bauplan, lage: Lage | THREE.Matrix4 = {}): this {
    const m = lage instanceof THREE.Matrix4 ? lage : matrix(lage);
    for (const [art, liste] of b.teile) {
      const ziel = this.teile.get(art) ?? [];
      for (const t of liste) ziel.push({ g: t.g.clone().applyMatrix4(m) });
      this.teile.set(art, ziel);
    }
    return this;
  }

  fertig(): Array<[Flaeche, THREE.BufferGeometry]> {
    return [...this.teile].map(([art, liste]) => {
      const g = mergeGeometries(liste.map((t) => t.g))!;
      g.userData.shared = true;
      liste.forEach((t) => t.g.dispose());
      // Formate ohne Eckpunktfarben (AR auf dem iPhone) teilen das Netz nach Farben auf
      g.userData.eckpunktfarben = true;
      return [art, g];
    });
  }
}

function material(art: Flaeche): THREE.MeshPhysicalMaterial {
  const basis = { color: '#ffffff', vertexColors: true };
  switch (art) {
    case 'metall':
      return new THREE.MeshPhysicalMaterial({ ...basis, metalness: 1, roughness: 0.27, clearcoat: 0.3, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
    case 'glanz':
      return new THREE.MeshPhysicalMaterial({ ...basis, roughness: 0.3, clearcoat: 0.75, clearcoatRoughness: 0.14 });
    case 'creme':
      return new THREE.MeshPhysicalMaterial({ ...basis, roughness: 0.5, sheen: 0.2, sheenRoughness: 0.5 });
    case 'blatt':
      return new THREE.MeshPhysicalMaterial({ ...basis, roughness: 0.52, clearcoat: 0.12, clearcoatRoughness: 0.4, sheen: 0.3, sheenRoughness: 0.5, side: THREE.DoubleSide });
    case 'satin':
      return new THREE.MeshPhysicalMaterial({ ...basis, roughness: 0.38, sheen: 0.8, sheenRoughness: 0.3, clearcoat: 0.15, clearcoatRoughness: 0.4, side: THREE.DoubleSide });
    default:
      return new THREE.MeshPhysicalMaterial({ ...basis, roughness: 0.62, sheen: 0.3, sheenRoughness: 0.5 });
  }
}

const speicher = new Map<string, Array<[Flaeche, THREE.BufferGeometry]>>();

/** Baut ein Stück einmal je Schlüssel und gibt danach nur noch neue Netze mit derselben Form zurück. */
export function stueck(schluessel: string, seed: number, baue: (b: Bauplan) => void): THREE.Group {
  let form = speicher.get(schluessel);
  if (!form) {
    if (speicher.size > 260) {
      const alt = speicher.keys().next().value!;
      speicher.get(alt)!.forEach(([, g]) => g.dispose());
      speicher.delete(alt);
    }
    const b = new Bauplan(mulberry32(seed * 977 + 31));
    baue(b);
    speicher.set(schluessel, (form = b.fertig()));
  }
  const g = new THREE.Group();
  for (const [art, geo] of form) g.add(new THREE.Mesh(geo, material(art)));
  return g;
}

/** Baut ein Stück in mehreren Formen, damit keine zwei Nachbarn gleich aussehen. */
export function sorte(name: string, formen: number, baue: (b: Bauplan, farbe: string, nr: number) => void, groesse = 0.08): Builder {
  return (farbe, rng) => {
    const nr = Math.floor(rng() * formen);
    const g = stueck(`${name}:${nr}:${farbe}`, nr * 13 + name.length, (b) => baue(b, farbe, nr));
    g.scale.setScalar(1 - groesse + rng() * groesse * 2);
    return g;
  };
}

/* ---------- Grundformen ---------- */

export const kugel = (r: number, fein = 20) => new THREE.SphereGeometry(r, fein, Math.round(fein * 0.7));
export const kasten = (b: number, h: number, t: number, rund = 0.12) => new RoundedBoxGeometry(b, h, t, 3, Math.min(rund, b / 2.01, h / 2.01, t / 2.01));
export const walze = (r: number, h: number, fein = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, fein);
export const drehform = (punkte: Array<[number, number]>, fein = 28) => new THREE.LatheGeometry(punkte.map(([r, y]) => new THREE.Vector2(r, y)), fein);
export const ring = (r: number, d: number, fein = 32, bogen = Math.PI * 2) => new THREE.TorusGeometry(r, d, 12, fein, bogen);

/** runde Scheibe mit weicher Kante, liegt auf y = 0 */
export function scheibe(r: number, h: number, fein = 32, kante = 0.35): THREE.BufferGeometry {
  const k = Math.min(h, r) * kante;
  return drehform([[0, 0], [r - k, 0], [r - k * 0.3, k * 0.3], [r, k], [r, h - k], [r - k * 0.3, h - k * 0.3], [r - k, h], [0, h]], fein);
}

/** Schlauch durch Punkte; `dicke` darf sich über die Länge ändern */
export function schlauch(punkte: THREE.Vector3[], dicke: number | ((t: number) => number), fein = 24, rund = 8): THREE.BufferGeometry {
  const kurve = new THREE.CatmullRomCurve3(punkte);
  const d = typeof dicke === 'number' ? () => dicke : dicke;
  const g = new THREE.TubeGeometry(kurve, fein, 1, rund, false);
  const p = g.getAttribute('position');
  const mitte = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let j = 0; j <= fein; j++) {
    kurve.getPointAt(j / fein, mitte);
    const r = d(j / fein);
    for (let i = 0; i <= rund; i++) {
      const k = j * (rund + 1) + i;
      v.fromBufferAttribute(p, k).sub(mitte).multiplyScalar(r).add(mitte);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** ausgeschnittener Umriss mit weicher Kante (liegt in der x/y-Ebene, Dicke nach +z) */
export function ausstecher(umriss: THREE.Shape, dicke: number, fase = 0.06): THREE.BufferGeometry {
  const f = Math.min(fase, dicke * 0.45);
  return new THREE.ExtrudeGeometry(umriss, { depth: Math.max(0.01, dicke - 2 * f), bevelEnabled: true, bevelThickness: f, bevelSize: f, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, f);
}

export function umriss(punkte: Array<[number, number]>, weich = true): THREE.Shape {
  const p = punkte.map(([x, y]) => new THREE.Vector2(x, y));
  if (!weich) return new THREE.Shape(p);
  return new THREE.Shape(new THREE.CatmullRomCurve3(p.map((q) => V(q.x, q.y, 0)), true, 'centripetal').getPoints(p.length * 8).slice(0, -1).map((q) => new THREE.Vector2(q.x, q.y)));
}

/**
 * Gewölbte Fläche: `f(u, v)` liefert den Punkt für u = -1…1 (quer) und v = 0…1 (längs).
 * Grundlage für Blütenblätter, Laub, Flügel und Bänder.
 */
export function flaeche(f: (u: number, v: number) => THREE.Vector3, nu = 8, nv = 8): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const p = f((i / nu) * 2 - 1, j / nv);
      pos.push(p.x, p.y, p.z);
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Blatt: liegt längs +y, Oberseite nach +z, `breit(v)` = halbe Breite */
export function blattform(lang: number, breit: (v: number) => number, falte = 0.3, bogen = 0.25, nu = 6, nv = 10): THREE.BufferGeometry {
  return flaeche((u, v) => {
    const b = breit(v);
    const x = u * b;
    return V(x, v * lang, Math.abs(x) * falte - bogen * v * v * lang + 0.03 * lang * Math.sin(v * 16) * Math.abs(u) ** 3);
  }, nu, nv);
}

/** kleine Dellen und Beulen wie bei handgeformtem Fondant */
export function knete(g: THREE.BufferGeometry, staerke: number, mass = 1.4, seed = 0): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = (k: number) => (rauschen(x * mass + seed + k, y * mass + k * 2, z * mass + k * 3) - 0.5) * 2 * staerke;
    p.setXYZ(i, x + n(1), y + n(9), z + n(17));
  }
  return g;
}

/** Verdunklung nach unten hin (Kontakt mit der Torte) */
export const unten = (hoehe: number, dunkel = 0.72): Toenung => (p) => dunkel + (1 - dunkel) * stufe(p.y, 0, hoehe);

/** kleine Zuckerstreusel auf einer Fläche */
export function streuselAuf(b: Bauplan, anzahl: number, farben: string[], ort: (rng: Rng) => { p: THREE.Vector3; n: THREE.Vector3 }, laenge = 0.26): void {
  const stab = new THREE.CapsuleGeometry(0.04, laenge, 2, 6);
  for (let i = 0; i < anzahl; i++) {
    const { p, n } = ort(b.rng);
    const quer = V(b.rng() - 0.5, b.rng() - 0.5, b.rng() - 0.5).cross(n).normalize();
    b.teil(stab, farben[i % farben.length], 'glanz', richte(p.addScaledVector(n, 0.03), quer));
  }
}

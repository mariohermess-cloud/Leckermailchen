import * as THREE from 'three';
import { ausstecher, blattform, drehform, F, flaeche, kasten, knete, kugel, mische, rauschen, richte, ring, schlauch, scheibe, sorte, stufe, umriss, unten, V, walze, type Bauplan } from './werkzeug';

/** Fondantfiguren: Tiere, Fahrzeuge, Einhorn, Regenbogen, Fußball, Pflanzen … */

type Ort = [number, number, number];
const augen = (b: Bauplan, x: number, y: number, z: number, r = 0.13) => {
  for (const s of [-1, 1]) {
    b.teil(kugel(r, 12), '#1d1714', 'glanz', { o: [s * x, y, z] });
    b.teil(kugel(r * 0.34, 8), '#ffffff', 'glanz', { o: [s * x + r * 0.3, y + r * 0.4, z + r * 0.82] });
  }
};
const lid = (b: Bauplan, pts: Ort[], d: number, farbe = '#3a2620') => b.teil(schlauch(pts.map((p) => V(...p)), d, 12, 6), farbe);

interface Tier {
  bauch: string;
  schnauze: string;
  ohren: (b: Bauplan, farbe: string) => void;
  zusatz?: (b: Bauplan, farbe: string) => void;
}
/** sitzendes Tier: Bauch, Kopf, Arme und Beine wie aus Fondant gerollt */
function sitztier(b: Bauplan, farbe: string, t: Tier): void {
  const k = (r: number, f = 26) => knete(kugel(r, f), 0.035, 1.6);
  b.teil(k(1.5), farbe, 'matt', { o: [0, 1.45, 0], s: [1, 1.02, 0.92] }, unten(1.2, 0.7));
  b.teil(k(1.12), t.bauch, 'matt', { o: [0, 1.4, 0.5], s: [0.92, 0.98, 0.85] });
  b.teil(k(1.42, 32), farbe, 'matt', { o: [0, 3.55, 0.1], s: [1.08, 0.96, 0.95] });
  b.teil(k(0.62), t.schnauze, 'matt', { o: [0, 3.2, 1.18], s: [1.15, 0.82, 0.75] });
  b.teil(kugel(0.2, 14), '#3a2620', 'glanz', { o: [0, 3.48, 1.66], s: [1.25, 0.85, 0.8] });
  lid(b, [[0, 3.32, 1.67], [0, 3.14, 1.68], [-0.2, 3.02, 1.6]], 0.035);
  lid(b, [[0, 3.14, 1.68], [0.2, 3.02, 1.6]], 0.035);
  augen(b, 0.55, 3.78, 1.26);
  for (const s of [-1, 1]) {
    b.teil(knete(new THREE.CapsuleGeometry(0.44, 1.05, 6, 16), 0.03), farbe, 'matt', { o: [s * 1.38, 1.85, 0.45], d: [-0.55, 0, s * 0.5] });
    b.teil(k(0.72, 20), farbe, 'matt', { o: [s * 1.05, 0.62, 1.2], s: [0.86, 0.86, 1.25] }, unten(0.4, 0.75));
    b.teil(kugel(0.4, 16), t.schnauze, 'matt', { o: [s * 1.05, 0.68, 1.95], s: [1, 1, 0.45] });
    for (const q of [-1, 0, 1]) b.teil(kugel(0.12, 10), t.schnauze, 'matt', { o: [s * 1.05 + q * 0.25, 1.12 - Math.abs(q) * 0.08, 1.93], s: [1, 1, 0.6] });
  }
  t.ohren(b, farbe);
  t.zusatz?.(b, farbe);
}
const rundohren = (innen: string) => (b: Bauplan, farbe: string) => {
  for (const s of [-1, 1]) {
    b.teil(kugel(0.56, 20), farbe, 'matt', { o: [s * 1.12, 4.62, 0], s: [1, 1, 0.55] });
    b.teil(kugel(0.37, 16), innen, 'matt', { o: [s * 1.12, 4.6, 0.2], s: [1, 1, 0.45] });
  }
};

export const teddy = sorte('teddy', 1, (b, farbe) => sitztier(b, farbe, { bauch: mische(farbe, '#fff3df', 0.55), schnauze: mische(farbe, '#fff3df', 0.7), ohren: rundohren(mische(farbe, '#f6d9c0', 0.6)), zusatz: (p) => {
  for (const s of [-1, 1]) p.teil(kugel(0.42, 16), '#d9705f', 'matt', { o: [s * 0.45, 2.45, 1.2], s: [1.1, 0.75, 0.5] });
  p.teil(kugel(0.18, 12), '#c4503f', 'matt', { o: [0, 2.45, 1.32] });
} }), 0.03);

export const loewe = sorte('loewe', 1, (b, farbe) => sitztier(b, farbe, { bauch: mische(farbe, '#fff3df', 0.5), schnauze: '#f8ead2', ohren: rundohren('#f3c9a0'), zusatz: (p, f) => {
  const m = mische(f, '#8a4a1c', 0.72);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 17; i++) {
    const a = (i / 17 + r * 0.03) * 6.2832;
    p.teil(new THREE.ConeGeometry(0.36, 1.05, 10).translate(0, 0.35, 0), m, 'matt', richte(V(Math.cos(a) * 1.36, 3.55 + Math.sin(a) * 1.28, -0.12 - r * 0.42), V(Math.cos(a), Math.sin(a), 0.15 - r * 0.3)));
  }
  p.teil(schlauch([V(0.5, 0.5, -1.2), V(1.6, 0.35, -1.5), V(2.2, 0.9, -1)], 0.14, 14, 8), f);
  p.teil(kugel(0.32, 12), m, 'matt', { o: [2.25, 1.05, -0.95], s: [1, 1.4, 1] });
} }), 0.03);

export const hase = sorte('hase', 1, (b, farbe) => sitztier(b, farbe, { bauch: mische(farbe, '#ffffff', 0.6), schnauze: mische(farbe, '#ffffff', 0.75), ohren: (p, f) => {
  for (const s of [-1, 1]) {
    const g = flaeche((u, v) => V(u * 0.46 * Math.sin(Math.PI * Math.min(0.97, 0.12 + v * 0.83)), v * 3, 0.3 * u * u - 0.35 * v * v), 8, 12);
    const m = new THREE.Matrix4().makeTranslation(s * 0.55, 4.6, 0).multiply(new THREE.Matrix4().makeRotationZ(-s * 0.2));
    p.teil(knete(new THREE.CapsuleGeometry(0.4, 1.8, 6, 16).translate(0, 1.2, 0), 0.03), f, 'matt', m.clone().multiply(new THREE.Matrix4().makeScale(1.15, 1, 0.42)));
    p.teil(g, '#f3b9c4', 'blatt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.15, 0.17)).multiply(new THREE.Matrix4().makeScale(0.62, 0.78, 0.12)));
  }
}, zusatz: (p) => {
  p.teil(kugel(0.5, 16), '#ffffff', 'matt', { o: [0, 0.7, -1.45] });
  for (const s of [-1, 1]) p.teil(kasten(0.2, 0.34, 0.08, 0.04), '#ffffff', 'glanz', { o: [s * 0.11, 2.86, 1.58] });
} }), 0.03);

export const elefant = sorte('elefant', 1, (b, farbe) => sitztier(b, farbe, { bauch: mische(farbe, '#ffffff', 0.35), schnauze: farbe, ohren: (p, f) => {
  for (const s of [-1, 1]) {
    p.teil(knete(kugel(1.12, 22), 0.05), f, 'matt', { o: [s * 1.85, 3.75, -0.1], s: [0.95, 1.12, 0.2], d: [0, s * -0.4, 0] });
    p.teil(kugel(0.82, 18), '#f3c1c8', 'matt', { o: [s * 1.86, 3.72, 0.1], s: [0.92, 1.1, 0.14], d: [0, s * -0.4, 0] });
  }
}, zusatz: (p, f) => {
  p.teil(schlauch([V(0, 3.3, 1.2), V(0, 2.75, 2), V(0, 2.2, 2.35), V(0, 2, 2.9), V(0, 2.35, 3.25)], (t) => 0.5 - 0.24 * t, 26, 14), f, 'matt', {}, (q) => 0.88 + 0.12 * Math.sin(q.y * 14 + q.z * 9));
} }), 0.03);

/** Fahrzeugrad mit Profil und Felge */
function rad(b: Bauplan, r: number, breit: number, o: Ort, felge: string): void {
  const m = new THREE.Matrix4().makeTranslation(...o).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -breit / 2, 0));
  b.teil(scheibe(r, breit, 36, 0.3), '#2b2a2e', 'matt', m);
  const n = Math.round(r * 13);
  for (let i = 0; i < n; i++) for (const s of [0, 1]) {
    const a = ((i + s * 0.5) / n) * 6.2832;
    b.teil(kasten(0.17, breit * 0.52, 0.22, 0.05), '#232226', 'matt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, breit * (s ? 0.27 : 0.73), 0)).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeTranslation(r, 0, 0)).multiply(new THREE.Matrix4().makeRotationX(s ? 0.35 : -0.35)));
  }
  for (const y of [-0.02, breit - 0.06]) b.teil(scheibe(r * 0.55, 0.12, 24), felge, 'glanz', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, 0)));
  for (const y of [-0.08, breit]) b.teil(kugel(r * 0.17, 12), mische(felge, '#5a4a1a', 0.4), 'glanz', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, 0)).multiply(new THREE.Matrix4().makeScale(1, 0.5, 1)));
}

/** Traktor, fährt nach vorn rechts */
export const traktor = sorte('traktor', 1, (b, farbe) => {
  const dunkel = '#34343a', glas = '#b9d6e2', gelb = '#f2c22e';
  b.teil(knete(kasten(1.75, 1.35, 3.1, 0.38), 0.025), farbe, 'matt', { o: [0, 2, 1.5] });
  b.teil(kasten(1.3, 0.75, 0.16, 0.06), dunkel, 'matt', { o: [0, 1.95, 3.06] });
  for (let i = 0; i < 3; i++) b.teil(kasten(1.1, 0.07, 0.1, 0.03), '#8c8c92', 'matt', { o: [0, 1.75 + i * 0.2, 3.15] });
  for (const s of [-1, 1]) {
    b.teil(kugel(0.26, 14), gelb, 'glanz', { o: [s * 0.68, 2.35, 3.05], s: [1, 1, 0.6] });
    for (let i = 0; i < 3; i++) b.teil(kasten(0.06, 0.1, 1, 0.03), dunkel, 'matt', { o: [s * 0.89, 1.9 + i * 0.22, 1.7] });
  }
  b.teil(kasten(1.5, 0.7, 4.3, 0.15), dunkel, 'matt', { o: [0, 1.15, 0.7] });
  b.teil(kasten(2.05, 1.1, 1.9, 0.3), farbe, 'matt', { o: [0, 2, -0.9] });
  // Kabine
  b.teil(kasten(1.75, 1.7, 1.65, 0.16), glas, 'glanz', { o: [0, 3.35, -0.85] });
  for (const x of [-0.84, 0.84]) for (const z of [-1.62, -0.08]) b.teil(kasten(0.2, 1.8, 0.2, 0.05), dunkel, 'matt', { o: [x, 3.35, z] });
  b.teil(knete(kasten(2.25, 0.32, 2.2, 0.14), 0.02), farbe, 'matt', { o: [0, 4.35, -0.85] });
  // Auspuff
  b.teil(walze(0.13, 1.3, 12), '#8c8c92', 'metall', { o: [0.5, 3.2, 1.7] });
  b.teil(kugel(0.18, 10), dunkel, 'matt', { o: [0.5, 3.85, 1.7] });
  for (const s of [-1, 1]) {
    rad(b, 1.4, 0.95, [s * 1.45, 1.4, -0.95], gelb);
    rad(b, 0.82, 0.62, [s * 1.18, 0.82, 2.2], gelb);
    b.teil(new THREE.TorusGeometry(1.52, 0.17, 8, 24, Math.PI).rotateY(Math.PI / 2), farbe, 'matt', { o: [s * 1.45, 1.45, -0.95], s: [2.6, 1, 1] });
  }
}, 0.03);

/** Bagger mit Kette, Ausleger und Schaufel */
export const bagger = sorte('bagger', 1, (b, farbe) => {
  const dunkel = '#34343a';
  for (const s of [-1, 1]) {
    const kette = umriss([[-2, 0.1], [2, 0.1], [2.45, 0.6], [2, 1.15], [-2, 1.15], [-2.45, 0.6]]);
    b.teil(ausstecher(kette, 0.85, 0.12), dunkel, 'matt', { o: [s * 1.15 - 0.42, 0, 0], d: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 4; i++) b.teil(walze(0.34, 0.92, 18).rotateZ(Math.PI / 2), '#77777d', 'matt', { o: [s * 1.15, 0.62, -1.5 + i] });
  }
  b.teil(walze(1, 0.4, 26), dunkel, 'matt', { o: [0, 1.35, 0] });
  b.teil(knete(kasten(2.7, 1.35, 3, 0.26), 0.02), farbe, 'matt', { o: [0, 2.2, -0.45] });
  b.teil(kasten(2.5, 0.9, 0.9, 0.2), dunkel, 'matt', { o: [0, 2.15, -1.95] });
  b.teil(kasten(1.2, 1.7, 1.5, 0.14), '#b9d6e2', 'glanz', { o: [-0.72, 3.4, 0.25] });
  b.teil(kasten(1.4, 0.24, 1.7, 0.1), farbe, 'matt', { o: [-0.72, 4.35, 0.25] });
  for (const x of [-1.28, -0.16]) for (const z of [-0.45, 0.95]) b.teil(kasten(0.15, 1.8, 0.15, 0.04), farbe, 'matt', { o: [x, 3.4, z] });
  const arm = (p: THREE.Vector3, q: THREE.Vector3, d: number) => b.teil(kasten(d, p.distanceTo(q) + 0.35, d * 1.25, 0.12), farbe, 'matt', richte(p.clone().add(q).multiplyScalar(0.5), q.clone().sub(p)));
  const A = V(0.6, 2.6, 1), B = V(0.6, 4.9, 2.7), C = V(0.6, 2.4, 4.4);
  arm(A, B, 0.55);
  arm(B, C, 0.45);
  b.teil(walze(0.12, 1.9, 12), '#c9ccd2', 'metall', richte(V(0.6, 3.1, 1.9), V(0, 1.5, 0.95)));
  for (const p of [B, C]) b.teil(walze(0.24, 0.75, 16).rotateZ(Math.PI / 2), dunkel, 'matt', { o: [p.x, p.y, p.z] });
  const schaufel = flaeche((u, v) => V(u * 0.75, Math.sin(v * 3.4 + 0.3) * 0.8, Math.cos(v * 3.4 + 0.3) * 0.8), 3, 14);
  b.teil(schaufel, '#6a6a70', 'blatt', { o: [0.6, 1.45, 4.35], d: [Math.PI / 2 - 0.4, 0, 0] });
  for (let i = 0; i < 4; i++) b.teil(new THREE.ConeGeometry(0.11, 0.4, 5), '#8c8c92', 'matt', { o: [0.05 + i * 0.37, 0.85, 3.75], d: [-2.4, 0, 0] });
}, 0.03);

/** Feuerwehrauto mit Leiter */
export const feuerwehr = sorte('feuerwehr', 1, (b, farbe) => {
  const weiss = '#f6f3ee', glas = '#a9cbdc';
  b.teil(knete(kasten(2.4, 1.9, 3.9, 0.2), 0.02), farbe, 'matt', { o: [0, 2, -0.75] });
  b.teil(knete(kasten(2.4, 2.4, 1.7, 0.3), 0.02), farbe, 'matt', { o: [0, 2.2, 2.05] });
  b.teil(kasten(2.44, 0.28, 5.8, 0.06), weiss, 'matt', { o: [0, 1.55, 0.15] });
  b.teil(kasten(2, 1, 0.12, 0.05), glas, 'glanz', { o: [0, 2.75, 2.88] });
  for (const s of [-1, 1]) {
    b.teil(kasten(0.1, 0.95, 0.95, 0.05), glas, 'glanz', { o: [s * 1.2, 2.75, 2.1] });
    for (const z of [-1.8, -0.5]) b.teil(kasten(0.1, 0.95, 1.05, 0.05), '#d5d8dc', 'metall', { o: [s * 1.2, 2.25, z] });
    b.teil(kugel(0.24, 12), '#f5e6a8', 'glanz', { o: [s * 0.8, 1.7, 2.92], s: [1, 1, 0.5] });
    b.teil(kugel(0.26, 14), '#2f7bc8', 'glanz', { o: [s * 0.7, 3.5, 2.1], s: [1, 0.85, 1] });
    for (const z of [-1.75, 1.8]) rad(b, 0.75, 0.6, [s * 1.05, 0.75, z], '#d5d8dc');
  }
  for (const x of [-0.4, 0.4]) b.teil(kasten(0.14, 0.14, 4.9, 0.05), '#d5d8dc', 'metall', { o: [x, 3.45, -0.6], d: [0.12, 0, 0] });
  for (let i = 0; i < 9; i++) b.teil(walze(0.05, 0.8, 8).rotateZ(Math.PI / 2), '#d5d8dc', 'metall', { o: [0, 3.45 + (i - 4) * -0.063, -0.6 + (i - 4) * 0.53] });
}, 0.03);

export const auto = sorte('auto', 1, (b, farbe) => {
  const profil = umriss([[-2.6, 0.45], [2.6, 0.45], [2.7, 1.2], [2.3, 1.55], [1.3, 1.7], [0.6, 2.55], [-1.2, 2.6], [-2, 1.8], [-2.65, 1.6]]);
  b.teil(ausstecher(profil, 2.2, 0.3), farbe, 'glanz', { o: [1.1, 0.15, 0], d: [0, -Math.PI / 2, 0] });
  const fenster = umriss([[0.95, 1.85], [0.45, 2.5], [-1.05, 2.55], [-1.5, 1.9]]);
  for (const x of [1.12, -1.12]) b.teil(ausstecher(fenster, 0.16, 0.04), '#a9cbdc', 'glanz', { o: [x + 0.12, 0.15, 0], d: [0, -Math.PI / 2, 0] });
  for (const s of [-1, 1]) {
    b.teil(kugel(0.26, 12), '#f5e6a8', 'glanz', { o: [s * 0.72, 1.3, 2.62], s: [1, 1, 0.5] });
    for (const z of [-1.6, 1.6]) rad(b, 0.78, 0.5, [s * 1.2, 0.78, z], '#d5d8dc');
  }
  // Front- und Heckscheibe
  b.teil(kasten(1.65, 1.2, 0.1, 0.05), '#a9cbdc', 'glanz', { o: [0, 2.33, 1.27], d: [-0.69, 0, 0] });
  b.teil(kasten(1.65, 1, 0.1, 0.05), '#a9cbdc', 'glanz', { o: [0, 2.42, -1.88], d: [0.78, 0, 0] });
  b.teil(kasten(1.5, 0.22, 0.14, 0.05), '#34343a', 'matt', { o: [0, 0.95, 2.72] });
}, 0.03);

/** Fußball: Ecken des Ikosaeders sind die schwarzen Fünfecke */
export const fussball = sorte('fussball3d', 1, (b) => {
  const R = 2.3;
  const ecken: THREE.Vector3[] = [];
  const ph = (1 + Math.sqrt(5)) / 2;
  for (const s of [-1, 1]) for (const t of [-1, 1]) ecken.push(V(0, s, t * ph), V(s, t * ph, 0), V(t * ph, 0, s));
  ecken.forEach((e) => e.normalize());
  const g = new THREE.IcosahedronGeometry(R, 40);
  const p = g.getAttribute('position');
  // Nähte liegen zwischen den Feldern: Abstand zu den zwei nächsten Mittelpunkten vergleichen
  const felder: Array<{ v: THREE.Vector3; schwarz: boolean }> = ecken.map((v) => ({ v, schwarz: true }));
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++)
    if (ecken[i].dot(ecken[j]) > 0.4 && ecken[j].dot(ecken[k]) > 0.4 && ecken[i].dot(ecken[k]) > 0.4) felder.push({ v: ecken[i].clone().add(ecken[j]).add(ecken[k]).normalize(), schwarz: false });
  const v = new THREE.Vector3();
  const farbe: Array<[boolean, number]> = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let a = -9, c = -9, schwarz = false;
    for (const f of felder) {
      const d = f.v.dot(v) + (f.schwarz ? 0 : 0.0265);
      if (d > a) { c = a; a = d; schwarz = f.schwarz; } else if (d > c) c = d;
    }
    const naht = stufe(a - c, 0, 0.03);
    farbe.push([schwarz, naht]);
    v.multiplyScalar(R * (0.965 + 0.035 * naht));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  let i = 0;
  b.teil(g, '#f6f3ee', 'matt', { o: [0, R * 0.96, 0], d: [0.35, 0.3, 0] }, () => {
    const [s, n] = farbe[i++];
    return F(s ? '#26252a' : '#f8f6f1').multiplyScalar(0.55 + 0.45 * n);
  });
}, 0);

/** Einhornhorn mit goldener Spirale, Ohren und kleinen Rosen aus Creme */
export const einhorn = sorte('einhorn', 1, (b, farbe) => {
  const n = 5;
  const horn = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const w = ((a / 6.2832 + v * n) % 1 + 1) % 1;
    const r = 0.95 * (1 - v) + 0.04 + 0.17 * (1 - v) * Math.pow(Math.sin(w * Math.PI), 0.7);
    return V(Math.cos(a) * r, v * 6.2, -Math.sin(a) * r);
  }, 44, 110);
  b.teil(horn, farbe, 'metall', { o: [0, 0.2, 0], d: [-0.12, 0, 0] });
  for (const s of [-1, 1]) {
    const ohr = (k: number) => flaeche((u, v) => V(u * 0.95 * k * Math.sin(Math.PI * Math.min(0.99, 0.2 + v * 0.79)), v * 2.7 * k, 0.5 * u * u * k), 10, 12);
    const m = new THREE.Matrix4().makeTranslation(s * 2.5, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(-s * 0.28));
    b.teil(ohr(1), '#f8f5f0', 'blatt', m);
    b.teil(ohr(0.72), farbe, 'metall', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.15, 0.09)));
    b.teil(ohr(0.72), farbe, 'metall', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.15, 0.09)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.4)));
  }
}, 0.02);

/** Hasenohren zum Stecken */
export const hasenohren = sorte('hasenohren', 1, (b, farbe) => {
  for (const s of [-1, 1]) {
    const f = (k: number, z: number) => flaeche((u, v) => V(u * 1.05 * k * Math.sin(Math.PI * Math.min(0.96, 0.17 + v * 0.77)), v * 6.2 * k + (1 - k) * 0.8, z + 0.35 * u * u * k), 10, 16);
    const m = new THREE.Matrix4().makeTranslation(s * 1.5, -0.1, 0).multiply(new THREE.Matrix4().makeRotationZ(-s * 0.16));
    b.teil(f(1, 0), farbe, 'blatt', m);
    b.teil(f(1, -0.16), farbe, 'blatt', m);
    b.teil(f(0.7, 0.1), '#f3b9c4', 'blatt', m);
  }
}, 0.02);

/** stehender Regenbogen mit Wolken */
export const regenbogen = sorte('regenbogen3d', 1, (b, farbe) => {
  const bunt = ['#e8584f', '#f2953c', '#f4d03f', '#74bf6a', '#5aa5dc', '#a07fd0'];
  const wolke = farbe;
  bunt.forEach((f, i) => b.teil(knete(new THREE.TorusGeometry(4.1 - i * 0.5, 0.27, 14, 48, Math.PI), 0.03, 1.2, i), f, 'matt', { o: [0, 0.25, 0], s: [1, 1, 1.25] }));
  for (const s of [-1, 1]) for (const [x, y, r] of [[0, 0.75, 0.95], [-0.95, 0.55, 0.68], [0.95, 0.55, 0.7], [0.3, 0.45, 0.62], [-0.35, 1.05, 0.6]] as Ort[])
    b.teil(knete(kugel(r, 18), 0.05), wolke, 'matt', { o: [s * 2.85 + x, y, 0.32], s: [1, 0.95, 0.85] }, unten(0.1, 0.9));
}, 0.02);

export const kaktus = sorte('kaktus', 3, (b, farbe, nr) => {
  const saeule = (r: number, h: number, m: THREE.Matrix4) => {
    const g = flaeche((u, v) => {
      const a = (u + 1) * Math.PI;
      const kappe = v > 0.82 ? Math.sqrt(Math.max(0, 1 - ((v - 0.82) / 0.18) ** 2)) : 0.88 + 0.12 * stufe(v, 0, 0.3);
      const k = r * kappe * (1 + 0.1 * Math.cos(a * 9));
      return V(Math.cos(a) * k, v * h, -Math.sin(a) * k);
    }, 72, 18);
    b.teil(g, farbe, 'matt', m, (p) => 0.72 + 0.28 * stufe(Math.cos(Math.atan2(-p.z, p.x) * 9), -1, 0.7));
    for (let i = 0; i < 9; i++) for (let j = 0; j < Math.floor(h / 0.55); j++) {
      const a = (i / 9) * 6.2832;
      const y = 0.35 + j * 0.55;
      if (y > h * 0.8) continue;
      b.teil(new THREE.ConeGeometry(0.025, 0.2, 4), '#f6efd8', 'matt', m.clone().multiply(richte(V(Math.cos(a) * r * 1.13, y, -Math.sin(a) * r * 1.13), V(Math.cos(a), 0.4, -Math.sin(a)))));
    }
  };
  const I = new THREE.Matrix4();
  const bluete = (o: Ort) => { for (let i = 0; i < 7; i++) b.teil(blattform(0.5, (v) => 0.15 * Math.sin(Math.PI * Math.min(0.98, 0.1 + v * 0.85)), 0.2, 0.3, 3, 5), '#e8577e', 'blatt', new THREE.Matrix4().makeTranslation(...o).multiply(new THREE.Matrix4().makeRotationY((i / 7) * 6.28)).multiply(new THREE.Matrix4().makeRotationX(0.7))); b.teil(kugel(0.1, 8), '#f4d03f', 'matt', { o: [o[0], o[1] + 0.08, o[2]] }); };
  if (nr === 0) {
    saeule(0.62, 4.8, I);
    for (const [s, y] of [[-1, 1.5], [1, 2.1]]) {
      b.teil(schlauch([V(s * 0.4, y, 0), V(s * 1.15, y + 0.05, 0), V(s * 1.35, y + 0.4, 0)], 0.33, 12, 12), farbe, 'matt', {}, () => 0.9);
      saeule(0.36, 1.7, new THREE.Matrix4().makeTranslation(s * 1.35, y + 0.3, 0));
    }
    bluete([0, 4.8, 0]);
  } else if (nr === 1) {
    saeule(1.15, 1.9, I);
    bluete([0, 1.9, 0]);
  } else {
    // Feigenkaktus aus flachen Scheiben
    for (const [x, y, r, d] of [[0, 1.05, 1.05, 0], [-0.75, 2.5, 0.75, 0.4], [0.8, 2.4, 0.68, -0.45], [-0.2, 3.7, 0.52, 0.1]]) {
      b.teil(knete(kugel(r, 20), 0.03), farbe, 'matt', { o: [x, y, 0], s: [0.85, 1.05, 0.34], d: [0, 0, d] });
      for (let i = 0; i < 10; i++) b.teil(new THREE.ConeGeometry(0.03, 0.16, 4).rotateX(Math.PI / 2), '#f6efd8', 'matt', { o: [x + Math.cos(i * 2.4) * r * 0.6 * Math.sqrt(i / 10), y + Math.sin(i * 2.4) * r * 0.75 * Math.sqrt(i / 10), r * 0.33] });
    }
    bluete([-0.2, 4.25, 0]);
  }
});

/** Agave/Sukkulente als Rosette */
export const sukkulente = sorte('sukkulente', 3, (b, farbe) => {
  const spitze = F(mische(farbe, '#d98a9a', 0.55));
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const l = 0.55 + 1.15 * t;
    const g = flaeche((u, v) => V(u * 0.42 * l * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.16 + v * 0.81)), 0.7), v * l, 0.16 * l * (1 - u * u) * Math.sin(v * 3) + 0.24 * v * v * l), 6, 7);
    const m = new THREE.Matrix4().makeRotationY(i * 2.39996).multiply(new THREE.Matrix4().makeTranslation(0, 0.55 - 0.42 * t, 0.06 + 0.12 * t)).multiply(new THREE.Matrix4().makeRotationX(0.15 + 1.15 * t));
    b.teil(g, farbe, 'blatt', m, (p) => F(farbe).multiplyScalar(0.8 + 0.35 * stufe(p.y / l, 0, 0.6)).lerp(spitze, 0.8 * stufe(p.y / l, 0.72, 1)));
  }
});

/** Palme mit gebogenem Stamm */
export const palme = sorte('palme', 2, (b, farbe) => {
  const pkt = (t: number) => V(1.3 * t * t, 6.4 * t, 0);
  for (let i = 0; i < 13; i++) {
    const p = pkt(i / 13), q = pkt((i + 1.1) / 13);
    b.teil(walze(0.44 - 0.014 * i, p.distanceTo(q), 14, 0.5 - 0.014 * i), i % 2 ? '#a87b4f' : '#946a42', 'matt', richte(p.clone().add(q).multiplyScalar(0.5), q.clone().sub(p)));
  }
  const oben = pkt(1);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.2832 + b.rng() * 0.3;
    const l = 3.1 + b.rng() * 0.6;
    const g = flaeche((u, v) => {
      const breit = 0.62 * Math.sin(Math.PI * Math.min(0.96, 0.12 + v * 0.84)) * (0.82 + 0.18 * Math.sign(Math.sin(v * 44 + Math.abs(u) * 3)));
      return V(u * breit, 0.9 * Math.sin(v * 2.4) - 1.9 * v * v - 0.5 * Math.abs(u) * breit, v * l);
    }, 8, 34);
    b.teil(g, mische(farbe, '#9acb5a', b.rng() * 0.35), 'blatt', new THREE.Matrix4().makeTranslation(oben.x, oben.y, oben.z).multiply(new THREE.Matrix4().makeRotationY(a)), (p) => 0.72 + 0.28 * stufe(Math.abs(p.x), 0, 0.3));
  }
  for (let i = 0; i < 3; i++) b.teil(kugel(0.36, 14), '#6a4528', 'matt', { o: [oben.x + Math.cos(i * 2.1) * 0.42, oben.y - 0.35, Math.sin(i * 2.1) * 0.42] });
});

export const baum = sorte('baum', 3, (b, farbe, nr) => {
  b.teil(knete(walze(0.4, 2, 14, 0.3), 0.04, 2), '#7a5233', 'matt', { o: [0, 0.9, 0] });
  if (nr === 2) {
    for (let i = 0; i < 4; i++) b.teil(knete(drehform([[1.75 - i * 0.36, 0], [1.6 - i * 0.36, 0.12], [0.5 - i * 0.1, 1.35], [0, 1.6]], 22), 0.07, 2, i), farbe, 'matt', { o: [0, 1 + i * 1.02, 0] }, (p) => 0.75 + 0.3 * stufe(p.y, 0, 1));
    return;
  }
  for (let i = 0; i < 12; i++) {
    const y = 1 - (i / 12) * 1.5;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    b.teil(knete(kugel(0.92, 16), 0.12, 2, i), mische(farbe, '#a8cf6a', (i % 4) * 0.1), 'matt', { o: [Math.cos(i * 2.4) * r * 0.95, 3.3 + y * 1.05, Math.sin(i * 2.4) * r * 0.95] }, (p) => 0.75 + 0.3 * stufe(p.y, -0.8, 0.6));
  }
});

export const biene = sorte('biene', 2, (b, farbe) => {
  const h = 1.15;
  b.teil(kugel(0.85, 26), farbe, 'matt', { o: [0, h, 0], s: [0.95, 0.92, 1.3] }, (p) => (Math.sin(p.z * 7.4 + 0.6) > 0.15 && p.z < 0.45 ? F('#2b2320') : F(farbe)));
  b.teil(kugel(0.56, 20), farbe, 'matt', { o: [0, h + 0.16, 1.32] });
  augen(b, 0.24, h + 0.28, 1.8, 0.1);
  lid(b, [[-0.16, h + 0.02, 1.83], [0, h - 0.06, 1.87], [0.16, h + 0.02, 1.83]], 0.03);
  for (const s of [-1, 1]) {
    lid(b, [[s * 0.18, h + 0.65, 1.42], [s * 0.26, h + 1, 1.6], [s * 0.4, h + 1.15, 1.75]], 0.03);
    b.teil(kugel(0.08, 8), '#2b2320', 'matt', { o: [s * 0.4, h + 1.15, 1.75] });
    b.teil(kugel(0.85, 20), '#fbf8f2', 'blatt', { o: [s * 0.72, h + 1.05, -0.05], s: [0.55, 1, 0.1], d: [-0.9, s * 0.5, -s * 0.75] });
  }
  b.teil(new THREE.ConeGeometry(0.1, 0.32, 8).rotateX(-Math.PI / 2), '#2b2320', 'matt', { o: [0, h, -1.2] });
});

export const marienkaefer = sorte('marien', 2, (b, farbe) => {
  b.teil(new THREE.SphereGeometry(1, 28, 14, 0, 6.2832, 0, Math.PI / 2), farbe, 'glanz', { o: [0, 0.12, 0], s: [1, 0.85, 1.15] }, (p) => (Math.abs(p.x) < 0.035 ? F('#26201e') : F(farbe)));
  b.teil(scheibe(1, 0.16, 28), '#26201e', 'matt', { s: [1, 1, 1.15] });
  b.teil(kugel(0.5, 18), '#26201e', 'glanz', { o: [0, 0.42, 1.12], s: [1.1, 0.85, 0.8] });
  augen(b, 0.24, 0.6, 1.48, 0.1);
  for (const s of [-1, 1]) for (const [x, z] of [[0.42, 0.55], [0.62, -0.15], [0.36, -0.7]]) {
    const y = Math.sqrt(Math.max(0, 1 - x * x - z * z));
    b.teil(kugel(0.18, 12), '#26201e', 'glanz', richte(V(s * x, 0.12 + y * 0.85, z * 1.15), V(s * x, y, z), [1, 0.25, 1]));
  }
});

/** Jakobsmuschel aus Zucker */
export const muschel = sorte('muschel', 3, (b, farbe) => {
  const g = flaeche((u, v) => {
    const a = u * 1.12;
    const r = 1.75 * v * (1 + 0.035 * Math.abs(Math.cos(u * 13.5)));
    const rippe = 0.09 * v * Math.abs(Math.cos(u * 13.5));
    return V(Math.sin(a) * r, Math.cos(a) * r, 0.75 * Math.sin(Math.min(1, v) * 2.6) * (1 - 0.3 * u * u) + rippe);
  }, 66, 14);
  const m = new THREE.Matrix4().makeTranslation(0, 0.25, 0.2).multiply(new THREE.Matrix4().makeRotationX(-0.8 - b.rng() * 0.3));
  const hell = F(mische(farbe, '#ffffff', 0.6));
  b.teil(g, farbe, 'glanz', m, (p) => hell.clone().lerp(F(farbe), stufe(Math.sin(Math.hypot(p.x, p.y) * 6), -0.6, 0.9)));
  b.teil(kasten(1, 0.42, 0.3, 0.12), farbe, 'glanz', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.1, 0.1)));
});
/** gedrehtes Schneckenhaus */
export const schnecke = sorte('schneckenhaus', 2, (b, farbe) => {
  const pts = Array.from({ length: 40 }, (_, i) => {
    const t = i / 39;
    const a = t * 6.2832 * 3.3;
    const r = 0.8 * (1 - t);
    return V(Math.cos(a) * r, 0.62 + t * 1.7, Math.sin(a) * r);
  });
  b.teil(schlauch(pts, (t) => 0.62 * (1 - t) + 0.05, 130, 12), farbe, 'glanz', { d: [0.9, b.rng() * 6, 0.4] }, (p) => 0.75 + 0.3 * stufe(Math.sin(p.y * 6), -1, 1));
});

/** Meerjungfrauenflosse mit Schuppen */
export const flosse = sorte('flosse', 1, (b, farbe) => {
  const pkt = (t: number) => V(0.75 * Math.sin(t * 2.6), 4.4 * t, -0.2 * t);
  const rad2 = (t: number) => 1.15 - 0.78 * Math.pow(t, 0.75);
  b.teil(schlauch(Array.from({ length: 8 }, (_, i) => pkt(i / 7)), rad2, 26, 22), farbe, 'glanz');
  const schuppe = new THREE.SphereGeometry(0.3, 10, 6, 0, 6.2832, 0, Math.PI / 2);
  const hell = mische(farbe, '#ffffff', 0.4);
  for (let j = 0; j < 15; j++) {
    const t = j / 16;
    const c = pkt(t);
    const r = rad2(t);
    const n = Math.max(6, Math.round((r * 6.283) / 0.42));
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) * 0.5) / n) * 6.2832;
      const d = V(Math.cos(a), 0.32, Math.sin(a));
      b.teil(schuppe, (i + j) % 3 ? farbe : hell, 'glanz', richte(V(c.x + Math.cos(a) * r * 0.97, c.y, c.z + Math.sin(a) * r * 0.97), d, [0.95, 0.32, 0.95]));
    }
  }
  for (const s of [-1, 1]) {
    const g = flaeche((u, v) => V(s * v * 2.5 + u * 0.1, 1.6 * Math.sin(v * 1.9) * (1 - 0.1 * u) + u * (0.2 + 0.95 * Math.sin(Math.min(1, v * 0.85) * Math.PI)), 0.16 * Math.sin(u * 9) * v), 24, 14);
    b.teil(g, farbe, 'blatt', { o: [pkt(1).x, 4.35, -0.2] }, (p) => 0.75 + 0.35 * stufe(Math.sin(p.y * 8 + p.x * 2), -0.8, 0.8));
  }
}, 0.02);

/** gestrickt wirkende Babyschuhe */
export const babyschuhe = sorte('babyschuhe', 1, (b, farbe) => {
  for (const s of [-1, 1]) {
    const o: Ort = [s * 1.15, 0, 0];
    const m = new THREE.Matrix4().makeTranslation(...o).multiply(new THREE.Matrix4().makeRotationY(s * 0.16));
    b.teil(knete(kugel(0.95, 24), 0.02), farbe, 'matt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.68, 0.75)).multiply(new THREE.Matrix4().makeScale(0.95, 0.72, 1.35)));
    b.teil(scheibe(0.95, 0.22, 28), mische(farbe, '#ffffff', 0.6), 'matt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.6)).multiply(new THREE.Matrix4().makeScale(1, 1, 1.55)));
    b.teil(drehform([[0.78, 0], [0.82, 1], [0.95, 1.5], [0.72, 1.5], [0.6, 1.1]], 26), farbe, 'blatt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.55, -0.05)));
    b.teil(knete(ring(0.88, 0.17, 36), 0.05, 6), mische(farbe, '#ffffff', 0.6), 'matt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.05, -0.05)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    for (const q of [-1, 1]) b.teil(ring(0.27, 0.075, 18), '#ffffff', 'satin', m.clone().multiply(new THREE.Matrix4().makeTranslation(q * 0.27, 1.32, 0.98)).multiply(new THREE.Matrix4().makeRotationX(-0.7)).multiply(new THREE.Matrix4().makeScale(1.1, 0.7, 1)));
    b.teil(kugel(0.14, 10), '#ffffff', 'satin', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.32, 1.02)));
  }
}, 0.02);

/** Leitkegel */
export const pylone = sorte('pylone', 1, (b, farbe) => {
  b.teil(kasten(1.9, 0.24, 1.9, 0.1), farbe, 'matt', { o: [0, 0.12, 0] });
  b.teil(drehform([...Array.from({ length: 25 }, (_, i): [number, number] => [0.75 - 0.57 * (i / 24), 2.4 * (i / 24)]), [0.1, 2.48], [0, 2.5]], 24), farbe, 'matt', { o: [0, 0.2, 0] }, (p) => ((p.y > 0.6 && p.y < 1.05) || (p.y > 1.45 && p.y < 1.85) ? F('#ffffff') : F(farbe)));
});

export const fisch = sorte('fisch', 2, (b, farbe) => {
  const k = kugel(1, 26);
  b.teil(k, farbe, 'glanz', { o: [0, 1, 0], s: [1.35, 0.85, 0.5] }, (p) => 0.8 + 0.25 * stufe(Math.sin(p.x * 11) * Math.sin(p.y * 11), -0.3, 0.6));
  b.teil(ausstecher(umriss([[0, 0], [-0.95, 0.75], [-0.75, 0], [-0.95, -0.75]]), 0.16), farbe, 'glanz', { o: [-1.15, 1, -0.08] });
  b.teil(ausstecher(umriss([[-0.6, 0], [0.5, 0], [0, 0.6], [-0.5, 0.55]]), 0.14), farbe, 'glanz', { o: [0, 1.7, -0.07] });
  for (const s of [-1, 1]) { b.teil(kugel(0.2, 12), '#ffffff', 'glanz', { o: [0.8, 1.2, s * 0.36], s: [1, 1, 0.5] }); b.teil(kugel(0.1, 10), '#1d1714', 'glanz', { o: [0.85, 1.2, s * 0.45] }); }
});

/** Rakete steht startbereit */
export const rakete = sorte('rakete3d', 1, (b, farbe) => {
  b.teil(drehform([[0.8, 0], [1.15, 1], [1.2, 2.2], [0.95, 3.6], [0.72, 4.3]], 34), '#f6f3ee', 'glanz', { o: [0, 0.9, 0] });
  b.teil(drehform([[0.74, 0], [0.4, 0.85], [0, 1.35]], 30), farbe, 'glanz', { o: [0, 5.15, 0] });
  b.teil(drehform([[0.55, 0], [0.8, 0.45], [0.82, 0.6]], 26), '#8c8c92', 'metall', { o: [0, 0.4, 0] });
  b.teil(ring(0.48, 0.12, 26), farbe, 'glanz', { o: [0, 3.5, 1.06], d: [-0.12, 0, 0] });
  b.teil(kugel(0.44, 18), '#7fb2e0', 'glanz', { o: [0, 3.5, 0.98], s: [1, 1, 0.35] });
  for (let i = 0; i < 3; i++) b.teil(ausstecher(umriss([[0.9, 1.9], [1.9, 0.9], [2.05, -0.3], [1.5, 0.35], [0.85, 0.6]]), 0.22), farbe, 'glanz', new THREE.Matrix4().makeRotationY((i / 3) * 6.2832 + Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(0, 0.4, -0.11)));
}, 0.02);

/** Dinosaurier mit langem Hals */
export const dino = sorte('dino', 1, (b, farbe) => {
  const hell = mische(farbe, '#fff6cf', 0.6);
  b.teil(schlauch([V(0, 1, -3.9), V(0, 1.1, -2.8), V(0, 1.75, -1.6), V(0, 2.15, -0.2), V(0, 2.3, 0.9), V(0, 3.4, 1.7), V(0, 4.7, 1.95), V(0, 5.1, 2.3)], (t) => (t < 0.45 ? 0.12 + 1.35 * Math.sin((t / 0.45) * 1.57) ** 1.2 : 1.47 - 0.92 * stufe(t, 0.45, 0.72)), 60, 22), farbe, 'matt', {}, (p) => (rauschen(p.x * 1.7 + 4, p.y * 1.7, p.z * 1.7) > 0.68 ? 0.82 : 1));
  b.teil(knete(kugel(0.85, 24), 0.03), farbe, 'matt', { o: [0, 5.25, 2.5], s: [0.9, 0.85, 1.1] });
  b.teil(kugel(0.55, 18), hell, 'matt', { o: [0, 5, 3.05], s: [1.05, 0.72, 0.85] });
  augen(b, 0.5, 5.5, 3, 0.15);
  lid(b, [[-0.3, 4.9, 3.42], [0, 4.8, 3.5], [0.3, 4.9, 3.42]], 0.035);
  for (const s of [-1, 1]) for (const z of [-0.9, 1]) b.teil(knete(new THREE.CapsuleGeometry(0.5, 0.9, 6, 14), 0.02), farbe, 'matt', { o: [s * 0.95, 0.9, z] }, (p) => (p.y < -0.75 ? 0.8 : 1));
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const p = [V(0, 1.65, -3), V(0, 2.75, -1.7), V(0, 3.55, -0.3), V(0, 3.4, 0.75), V(0, 4.3, 1.15), V(0, 5.6, 1.6)];
    const k = new THREE.CatmullRomCurve3(p).getPoint(t);
    b.teil(new THREE.ConeGeometry(0.28, 0.6, 5).scale(0.4, 1, 1), mische(farbe, '#f28c3a', 0.85), 'matt', richte(k, V(0, 1, t > 0.6 ? -1 : -0.25)));
  }
}, 0.02);

import * as THREE from 'three';
import { makeDollop } from '../piping';
import { drehform, F, flaeche, kasten, knete, kugel, mische, rauschen, ring, schlauch, scheibe, sorte, streuselAuf, stufe, V, walze, type Bauplan } from './werkzeug';

/** Süßes auf der Torte: Donuts, Macarons, Eiswaffeln, Pralinen, Schokolade … */

const BUNT = ['#ffffff', '#f2a8c0', '#7fb2e0', '#f4d03f', '#8fce9a', '#b99be0'];
const SCHOKO = '#4a2818';

/** Creme-Tupfen mit dunkleren Rillen */
function tupfen(b: Bauplan, farbe: string, r: number, h: number, o: [number, number, number], drall = 1.4): void {
  const g = makeDollop(r, h, 8, drall, 18);
  b.teil(g, farbe, 'creme', { o }, (q) => 0.76 + 0.24 * stufe(Math.hypot(q.x, q.z) / Math.max(0.05, r * (1 - q.y / h)), 0.55, 1.05));
}

export const macaron = sorte('macaron', 3, (b, farbe) => {
  const schale = (oben: boolean) => {
    const g = drehform([[1.5, 0], [1.56, 0.1], [1.55, 0.26], [1.44, 0.46], [1.2, 0.62], [0.8, 0.73], [0.35, 0.78], [0, 0.79]], 40);
    b.teil(g, farbe, 'matt', oben ? { o: [0, 1.0, 0] } : { o: [0, 0.6, 0], d: [Math.PI, 0, 0] }, (p) => 0.93 + 0.09 * rauschen(p.x * 14, p.y * 14, p.z * 14));
    // „Füßchen“: krauser Rand
    const f = knete(ring(1.45, 0.13, 72), 0.075, 7, oben ? 1 : 5);
    b.teil(f, mische(farbe, '#ffffff', 0.12), 'matt', { o: [0, oben ? 0.98 : 0.62, 0], d: [Math.PI / 2, 0, 0] }, (p) => 0.72 + 0.5 * rauschen(p.x * 9, p.y * 9, p.z * 9));
  };
  schale(true);
  schale(false);
  b.teil(walze(1.36, 0.36, 32), mische(farbe, '#ffffff', 0.6), 'creme', { o: [0, 0.8, 0] }, () => 0.9);
});

export const donut = sorte('donut', 3, (b, farbe) => {
  b.teil(knete(ring(1.55, 0.88, 44), 0.05, 1.5), '#d99a4e', 'matt', { o: [0, 0.88, 0], d: [Math.PI / 2, 0, 0], s: [1, 1, 0.95] }, (p) => 0.78 + 0.34 * Math.exp(-((p.z / 0.22) ** 2)) + 0.1 * rauschen(p.x * 5, p.y * 5, p.z * 5));
  // Guss mit welligem Rand
  const ph = b.rng() * 6;
  const guss = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const aussen = -0.32 + 0.16 * Math.sin(a * 5 + ph) + 0.09 * Math.sin(a * 11 + ph);
    const innen = Math.PI + 0.35 - 0.1 * Math.sin(a * 6 + ph);
    const w = aussen + (innen - aussen) * v;
    const rand = Math.min(v, 1 - v);
    const r = 0.88 + 0.075 * Math.min(1, Math.sqrt(rand * 14));
    const ab = 1.55 + Math.cos(w) * r;
    return V(Math.cos(a) * ab, 0.88 + Math.sin(w) * r * 0.96, -Math.sin(a) * ab);
  }, 72, 14);
  b.teil(guss, farbe, 'glanz');
  streuselAuf(b, 46, BUNT, (rng) => {
    const a = rng() * 6.28;
    const w = 0.25 + rng() * 2.3;
    const n = V(Math.cos(a) * Math.cos(w), Math.sin(w), Math.sin(a) * Math.cos(w));
    return { p: V(Math.cos(a) * (1.55 + Math.cos(w) * 0.96), 0.88 + Math.sin(w) * 0.93, Math.sin(a) * (1.55 + Math.cos(w) * 0.96)), n };
  });
});

/** aufrecht angelehnter Donut */
export const donutStehend = sorte('donut-steh', 3, (b, farbe, nr) => {
  const d = donut(farbe, () => nr / 3 + 0.01);
  const m = new THREE.Matrix4().makeTranslation(0, 2.35, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.3)).multiply(new THREE.Matrix4().makeTranslation(0, -0.88, 0));
  uebernimm(b, d, m);
});

/** fertiges Stück samt Eckpunktfarben in einen Plan übernehmen */
function uebernimm(b: Bauplan, d: THREE.Object3D, m: THREE.Matrix4): void {
  d.traverse((o) => {
    const n = o as THREE.Mesh;
    if (!n.isMesh) return;
    const c = n.geometry.getAttribute('color');
    let i = 0;
    const mat = n.material as THREE.MeshPhysicalMaterial;
    const f = mat.clearcoat > 0.6 ? 'glanz' : mat.metalness > 0.5 ? 'metall' : 'matt';
    b.teil(n.geometry, '#e0a0b0', f, m, () => new THREE.Color().fromBufferAttribute(c as THREE.BufferAttribute, i++));
  });
}

/** Waffelmuster auf einem Kegel */
function waffel(b: Bauplan, r: number, h: number, lage: THREE.Matrix4): void {
  const g = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const s1 = Math.abs(Math.sin((a * 7 + v * 13) / 1)) ** 8;
    const s2 = Math.abs(Math.sin((a * 7 - v * 13) / 1)) ** 8;
    const k = r * v + 0.07 * Math.max(s1, s2) * (0.3 + v);
    return V(Math.cos(a) * k, v * h, -Math.sin(a) * k);
  }, 110, 46);
  b.teil(g, '#d9a050', 'matt', lage, (p) => {
    const v = p.y / h;
    const a = Math.atan2(-p.z, p.x);
    const m = Math.max(Math.abs(Math.sin(a * 7 + v * 13)) ** 8, Math.abs(Math.sin(a * 7 - v * 13)) ** 8);
    return 0.72 + 0.34 * m;
  });
  b.teil(ring(r, 0.13, 44), '#c98d3e', 'matt', lage.clone().multiply(new THREE.Matrix4().makeTranslation(0, h, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
}

/** umgefallenes Eis: Kugel auf der Torte, Waffel nach oben */
export const eiswaffel = sorte('eis', 2, (b, farbe) => {
  const eis = knete(kugel(1.75, 34), 0.16, 1.9);
  eis.computeVertexNormals();
  b.teil(eis, farbe, 'creme', { o: [0, 1.25, 0], s: [1.08, 0.92, 1.08] }, (p) => 0.86 + 0.18 * rauschen(p.x * 5, p.y * 5, p.z * 5));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + b.rng() * 0.4;
    b.teil(knete(kugel(0.5 + b.rng() * 0.45, 14), 0.08, 3, i), farbe, 'creme', { o: [Math.cos(a) * 1.75, 0.18, Math.sin(a) * 1.75], s: [1.3, 0.55, 1.3] });
  }
  waffel(b, 1.45, 5.4, new THREE.Matrix4().makeTranslation(0.5, 7.1, -0.35).multiply(new THREE.Matrix4().makeRotationZ(Math.PI - 0.12)).multiply(new THREE.Matrix4().makeRotationX(0.08)));
  streuselAuf(b, 26, BUNT, (rng) => {
    const n = V(rng() - 0.5, 0.1 + rng() * 0.6, rng() - 0.5).normalize();
    return { p: n.clone().multiply(V(1.92, 1.66, 1.92)).add(V(0, 1.25, 0)), n };
  });
});

export const cupcake = sorte('cupcake', 2, (b, farbe) => {
  const n = 28;
  const form = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const falte = 1 + 0.05 * (((u + 1) * n) % 1 > 0.5 ? 1 : -1);
    const r = (1.25 + 0.42 * v) * falte;
    return V(Math.cos(a) * r, v * 1.7, -Math.sin(a) * r);
  }, n * 4, 2);
  b.teil(form, '#f3e3ea', 'matt', {}, (p) => (Math.hypot(p.x, p.z) > 1.25 + 0.42 * (p.y / 1.7) ? 1 : 0.72));
  b.teil(kugel(1.66, 24), '#c98a4a', 'matt', { o: [0, 1.5, 0], s: [1, 0.45, 1] });
  // Cremehaube als Spirale
  for (let i = 0; i < 3; i++) tupfen(b, farbe, 1.75 - i * 0.52, 1.35 - i * 0.05, [0, 1.75 + i * 0.68, 0], 2.4);
  streuselAuf(b, 26, BUNT, (rng) => {
    const a = rng() * 6.28;
    const h = rng();
    const r = 1.5 * (1 - h) + 0.12;
    return { p: V(Math.cos(a) * r, 2.35 + h * 1.6, Math.sin(a) * r), n: V(Math.cos(a), 0.9, Math.sin(a)).normalize() };
  }, 0.2);
});

/** Praline in Goldfolie auf Papierförmchen */
export const praline = sorte('praline', 3, (b, farbe, nr) => {
  const g = new THREE.IcosahedronGeometry(1.12, 9);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Knitterfalten der Folie: gefaltetes Rauschen
    const f = Math.abs(rauschen(x * 3.4 + nr * 7, y * 3.4, z * 3.4) - 0.5) + 0.6 * Math.abs(rauschen(x * 7, y * 7 + nr, z * 7) - 0.5);
    const k = 1 - 0.2 * f;
    p.setXYZ(i, x * k, y * k + 1.1, z * k);
  }
  g.computeVertexNormals();
  b.teil(g, farbe, 'metall');
  const papier = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const r = 0.8 + 0.45 * v + 0.05 * Math.sin(a * 26) * (0.3 + v);
    return V(Math.cos(a) * r, 0.02 + v * 0.62, -Math.sin(a) * r);
  }, 156, 3);
  b.teil(papier, '#5a3220', 'blatt');
});

/** Schokoröllchen */
export const roellchen = sorte('roellchen', 4, (b, farbe) => {
  const lang = 2.2 + b.rng() * 1.6;
  const wind = 2.3 + b.rng();
  const g = flaeche((u, v) => {
    const t = v * wind * Math.PI * 2;
    const r = 0.1 + 0.34 * (v ** 0.8);
    const x = (u * lang) / 2 + 0.2 * Math.sin(t * 0.7) + 0.05 * Math.sin(v * 40 + u * 8);
    return V(x, 0.45 + Math.sin(t) * r, Math.cos(t) * r);
  }, 6, 60);
  b.teil(g, farbe, 'blatt', { d: [0, b.rng() * 6.28, (b.rng() - 0.5) * 0.5] }, (p) => 0.85 + 0.22 * rauschen(p.x * 1.2, p.y * 9, p.z * 9));
});

/** Stück Tafelschokolade mit vier Rippen */
export const schokostueck = sorte('schokostueck', 3, (b, farbe) => {
  const m = new THREE.Matrix4().makeTranslation(0, 1.5, 0).multiply(new THREE.Matrix4().makeRotationZ((b.rng() - 0.5) * 0.7)).multiply(new THREE.Matrix4().makeRotationX(-0.35));
  b.teil(kasten(2.3, 3.4, 0.4, 0.08), farbe, 'glanz', m);
  for (const x of [-0.56, 0.56]) for (const y of [-1.1, 0, 1.1]) b.teil(kasten(1, 0.98, 0.3, 0.12), farbe, 'glanz', m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0.24)), (p) => (p.z > 0.1 ? 1.08 : 0.8));
});

/** Schokoriegel mit Waffelkern (ohne Marke) */
export const riegel = sorte('riegel', 3, (b, farbe) => {
  const m = new THREE.Matrix4().makeTranslation(0, 1.75, 0).multiply(new THREE.Matrix4().makeRotationZ((b.rng() - 0.5) * 0.5)).multiply(new THREE.Matrix4().makeRotationX(-0.25));
  const g = kasten(0.95, 4, 0.75, 0.22);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + 0.04 * Math.sin(p.getY(i) * 7)));
  b.teil(g, farbe, 'glanz', m, (q) => 0.86 + 0.2 * stufe(q.z, 0, 0.36));
  for (let i = 0; i < 9; i++) b.teil(schlauch([V(-0.44, -1.8 + i * 0.44, 0.36), V(0, -1.62 + i * 0.44, 0.41), V(0.44, -1.8 + i * 0.44, 0.36)], 0.045, 6, 5), farbe, 'glanz', m, () => 0.85);
});

export const marshmallow = sorte('marsh', 3, (b, farbe) => {
  const g = scheibe(0.85, 1.35, 28, 0.5);
  b.teil(knete(g, 0.06, 1.6), farbe, 'matt', { o: [0, 0.05, 0], d: [(b.rng() - 0.5) * 1.1, b.rng() * 6, (b.rng() - 0.5) * 0.9] }, (p) => 0.9 + 0.1 * stufe(p.y, 0, 0.7));
});

/** dunkler Doppelkeks mit weißer Creme */
export const doppelkeks = sorte('keks', 2, (b, farbe) => {
  const m = new THREE.Matrix4().makeTranslation(0, 1.68, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.25)).multiply(new THREE.Matrix4().makeTranslation(0, -0.45, 0));
  for (const y of [0, 0.6]) {
    b.teil(scheibe(1.7, 0.32, 44), farbe, 'matt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, y, 0)));
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * 6.283;
      b.teil(kasten(0.3, 0.1, 0.09, 0.03), farbe, 'matt', m.clone().multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeTranslation(1.5, y ? 0.93 : 0.01, 0)), () => 1.25);
    }
    b.teil(ring(1.05, 0.05, 40), farbe, 'matt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, y ? 0.93 : -0.01, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), () => 1.3);
  }
  b.teil(scheibe(1.55, 0.34, 36), '#f6efe2', 'creme', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.3, 0)));
});

/** Spirallutscher am Stiel */
export const lutscher = sorte('lutscher', 2, (b, farbe) => {
  b.teil(walze(0.1, 4.2, 10), '#f6f3ee', 'matt', { o: [0, 1.6, 0] });
  const hell = F('#ffffff'), f = F(farbe);
  const m = new THREE.Matrix4().makeTranslation(0, 5.2, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -0.28, 0));
  const g = flaeche((u, v) => V(Math.cos((u + 1) * Math.PI) * 1.75 * Math.sin(v * Math.PI), 0.28 - 0.3 * Math.cos(v * Math.PI), -Math.sin((u + 1) * Math.PI) * 1.75 * Math.sin(v * Math.PI)), 90, 44);
  b.teil(g, farbe, 'glanz', m, (p) => {
    const s = Math.sin(Math.atan2(p.z, p.x) * 3 + Math.hypot(p.x, p.z) * 5.5);
    return hell.clone().lerp(f, stufe(s, -0.12, 0.12));
  });
});

/** gestreifte Zuckerstange */
export const zuckerstange = sorte('stange', 2, (b, farbe) => {
  const pts = [V(0, -0.2, 0), V(0, 1.5, 0), V(0, 3.2, 0), V(0.3, 4, 0), V(1, 4.3, 0), V(1.7, 3.95, 0), V(1.85, 3.3, 0)];
  const g = schlauch(pts, 0.27, 60, 14);
  const q = g.toNonIndexed().getAttribute('uv');
  let i = 0;
  const f = F(farbe), w = F('#ffffff');
  b.teil(g, farbe, 'glanz', {}, () => {
    const s = Math.sin(q.getX(i) * 62 + q.getY(i) * 6.2832);
    i++;
    return s > 0 ? f.clone() : w.clone();
  });
});

/** Löffelbiskuit bzw. Waffelröllchen, steht aufrecht am Rand */
export const waffelrolle = sorte('waffelrolle', 3, (b, farbe) => {
  const g = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const r = 0.48 + 0.03 * Math.sin(a + v * 40);
    return V(Math.cos(a) * r, v * 7.4, -Math.sin(a) * r);
  }, 20, 90);
  b.teil(g, farbe, 'blatt', { d: [0, b.rng() * 6, 0] }, (p) => 0.78 + 0.32 * stufe(Math.sin(Math.atan2(-p.z, p.x) + p.y * 5.4), -0.4, 0.5));
  b.teil(walze(0.36, 7.3, 14), SCHOKO, 'matt', { o: [0, 3.65, 0] });
});

export const popcorn = sorte('popcorn', 5, (b, farbe) => {
  for (let i = 0; i < 7; i++) {
    const a = b.rng() * 6.28;
    const h = b.rng();
    const g = knete(kugel(0.36 + b.rng() * 0.2, 12), 0.13, 3.5, i * 3 + b.rng() * 9);
    g.computeVertexNormals();
    b.teil(g, i % 3 ? farbe : mische(farbe, '#f2d27a', 0.45), 'matt', { o: [Math.cos(a) * 0.42, 0.42 + h * 0.5, Math.sin(a) * 0.42] }, (p) => 0.8 + 0.3 * rauschen(p.x * 4, p.y * 4, p.z * 4));
  }
  b.teil(kugel(0.18, 8), '#b8762a', 'matt', { o: [0, 0.5, 0.42] });
});

/** Spitz-Tupfen aus Creme als loses Stück */
export const cremetupfen = sorte('cremetupfen', 2, (b, farbe, nr) => tupfen(b, farbe, 1.15, 1.7, [0, 0, 0], 1.1 + nr * 0.5));

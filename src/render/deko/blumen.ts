import * as THREE from 'three';
import { blattform, F, flaeche, kugel, mische, richte, schlauch, sorte, stufe, V, type Bauplan, type Builder } from './werkzeug';

/** Blumen und Grün: Rosen, Gänseblümchen, Hortensien, Eukalyptus, Pampasgras … */

const LAUB = '#3f7f42';

/** Rosenlaub: spitzoval mit Mittelrippe, an der Rippe heller */
function rosenlaub(b: Bauplan, lage: THREE.Matrix4, lang = 2.3, farbe = LAUB): void {
  const g = blattform(lang, (v) => lang * 0.31 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.03)), 0.75) * (1 - 0.35 * v), 0.32, 0.16, 8, 12);
  const hell = F(mische(farbe, '#a8c98a', 0.5));
  const tief = F(mische(farbe, '#0e2a14', 0.35));
  b.teil(g, farbe, 'blatt', lage, (p) => {
    const rippe = Math.exp(-((p.x / (lang * 0.02)) ** 2)) + 0.35 * Math.max(0, Math.cos((p.y - Math.abs(p.x) * 0.9) * (26 / lang))) ** 6;
    return tief.clone().lerp(F(farbe), 0.35 + 0.65 * stufe(Math.abs(p.x), 0, lang * 0.2)).lerp(hell, Math.min(0.7, rippe * 0.6));
  });
}

/** Blätterkranz unter einer Blüte */
function laubkranz(b: Bauplan, anzahl: number, radius: number, lang: number, farbe = LAUB): void {
  const start = b.rng() * 6.28;
  for (let i = 0; i < anzahl; i++) {
    const a = start + (i / anzahl) * 6.28 + (b.rng() - 0.5) * 0.7;
    const m = new THREE.Matrix4().makeRotationY(a);
    m.multiply(new THREE.Matrix4().makeTranslation(0, 0.2, radius)).multiply(new THREE.Matrix4().makeRotationX(1.5 - b.rng() * 0.22)).multiply(new THREE.Matrix4().makeRotationY((b.rng() - 0.5) * 0.5));
    rosenlaub(b, m, lang * (0.85 + b.rng() * 0.3), farbe);
  }
}

/** Rosenblüte aus spiralig versetzten, gewölbten Blütenblättern, außen offen und am Rand zurückgerollt */
function rosenbluete(b: Bauplan, farbe: string, offen = 1): void {
  const n = 25;
  const kern = mische(farbe, '#f0c890', 0.22);
  const tief = F(mische(kern, '#a8703a', 0.16));
  // Blütenblätter lassen Licht durch, deshalb etwas heller als die Fondantfarbe
  const aussen = F(mische(farbe, '#ffffff', 0.08)).multiplyScalar(1.15);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a0 = i * 2.39996 + (b.rng() - 0.5) * 0.16;
    const w = 0.95 + 0.12 * b.rng() - 0.34 * t;
    const auf = Math.pow(t, 1.35) * offen;
    const hoch = 1.5 - 0.52 * t * t + b.rng() * 0.06;
    const weit = 0.1 + 0.62 * Math.pow(t, 0.8);
    const rolle = 0.02 + 0.3 * t;
    const welle = b.rng() * 6.28;
    const g = flaeche((u, v) => {
      const rand = 1 - 0.2 * u * u * u * u - 0.05 * Math.abs(u);
      const h = v * rand;
      // Schale: erst bauchig nach außen, dann aufrecht, oben umgeschlagen
      let r = 0.08 + weit * Math.pow(Math.sin(Math.min(1, h * 0.62 + 0.02) * Math.PI), 0.7) * (0.75 + 0.5 * auf) + auf * h * h * 0.78;
      const um = Math.max(0, h - 0.72) / 0.28;
      r += rolle * um * um * 0.7;
      const y = hoch * Math.sin(h * Math.PI * 0.5 * (1.0 - 0.12 * auf)) * (1 - 0.18 * auf) - rolle * um * um * 0.42 + 0.03 * Math.sin(u * 4 + welle) * h;
      r += 0.07 * Math.abs(u) ** 3 * (0.4 + t);
      const a = a0 + (u * w * (0.35 + 0.65 * Math.sin(Math.min(1, h + 0.14) * Math.PI * 0.5))) * (1.15 - 0.15 * t);
      return V(Math.sin(a) * r, y + 0.1, Math.cos(a) * r);
    }, 9, 8);
    const spitze = 0.5 + 0.5 * t;
    b.teil(g, farbe, 'blatt', {}, (p) => {
      const licht = stufe(p.y / hoch, 0.15, 0.95) * spitze + 0.32 * stufe(Math.hypot(p.x, p.z), 0.5, 1.3);
      return tief.clone().lerp(aussen, Math.min(1, 0.3 + licht * 0.9));
    });
  }
  b.teil(kugel(0.2, 10), kern, 'matt', { o: [0, 0.9, 0], s: [1, 2.4, 1] }, () => 0.7);
}

export const rose = sorte('rose', 3, (b, farbe, nr) => {
  laubkranz(b, 4 + nr, 0.75, 2.3);
  rosenbluete(b, farbe, 0.8 + nr * 0.14);
});
export const rosenknospe = sorte('knospe', 2, (b, farbe) => {
  laubkranz(b, 3, 0.4, 1.5);
  rosenbluete(b, farbe, 0.25);
});

/** Pfingstrose: dichte Kugel aus vielen Blättern, außen Schalen */
export const pfingstrose = sorte('pfingst', 2, (b, farbe) => {
  laubkranz(b, 4, 0.9, 2.2, '#4c7a4a');
  const hell = F(mische(farbe, '#ffffff', 0.12)).multiplyScalar(1.15);
  const tief = F(mische(farbe, '#c04a6a', 0.3));
  const n = 46;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const a0 = i * 2.39996;
    const w = 0.34 + 0.32 * t;
    const auf = t * t;
    const ph = b.rng() * 6;
    const g = flaeche((u, v) => {
      const zack = 1 - 0.16 * Math.abs(Math.sin(u * 5 + ph)) * v - 0.18 * u * u * v;
      const h = v * zack;
      const th = (0.12 + 1.1 * t) * h + 0.05;
      const r = 1.42 * Math.sin(th + auf * 0.22) * (0.55 + 0.5 * t) + 0.04;
      const y = 0.35 + 1.25 * Math.sin(Math.min(1.57, h * 1.5)) * (1 - 0.2 * auf) * (0.86 + 0.14 * Math.cos(th));
      const a = a0 + u * w * (0.4 + 0.6 * Math.sin(Math.min(1, h + 0.2) * 1.57));
      return V(Math.sin(a) * r, y, Math.cos(a) * r);
    }, 7, 6);
    b.teil(g, farbe, 'blatt', {}, (p) => tief.clone().lerp(hell, Math.min(1, 0.12 + 0.95 * stufe(Math.hypot(p.x, p.z) + p.y * 0.62, 0.65, 1.9))));
  }
});

function strahlenbluete(b: Bauplan, farbe: string, o: { n: number; lang: number; breit: number; lagen: number; mitte: string; mr: number; hebung?: number }): void {
  for (let l = 0; l < o.lagen; l++) {
    const n = o.n;
    for (let i = 0; i < n; i++) {
      const lang = o.lang * (1 - l * 0.16) * (0.93 + b.rng() * 0.14);
      const g = blattform(lang, (v) => o.breit * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.16 + v * 0.8)), 0.6), -0.45, (b.rng() - 0.5) * 0.18 - 0.05, 4, 7);
      const m = new THREE.Matrix4().makeRotationY(((i + l * 0.5) / n) * 6.2832 + (b.rng() - 0.5) * 0.07);
      m.multiply(new THREE.Matrix4().makeTranslation(0, 0.22 + l * 0.08, o.mr * 0.55)).multiply(new THREE.Matrix4().makeRotationX(1.42 - (o.hebung ?? 0.15) - l * 0.17));
      b.teil(g, farbe, 'blatt', m, (p) => 0.74 + 0.26 * stufe(p.y, 0, lang * 0.6) - 0.09 * Math.max(0, Math.cos(p.x * (9 / o.breit))) ** 4);
    }
  }
  // Mitte aus vielen kleinen Körnern
  b.teil(kugel(o.mr, 16), mische(o.mitte, '#8a5a10', 0.3), 'matt', { o: [0, 0.24, 0], s: [1, 0.55, 1] });
  const korn = kugel(o.mr * 0.13, 6);
  for (let i = 0; i < 60; i++) {
    const r = o.mr * 0.98 * Math.sqrt(i / 60);
    const a = i * 2.39996;
    b.teil(korn, i % 4 ? o.mitte : mische(o.mitte, '#ffffff', 0.35), 'matt', { o: [Math.cos(a) * r, 0.26 + 0.52 * o.mr * Math.sqrt(Math.max(0, 1 - (r / o.mr) ** 2)), Math.sin(a) * r] });
  }
}

export const gaensebluemchen = sorte('gaense', 3, (b, farbe) => strahlenbluete(b, farbe, { n: 15, lang: 1.05, breit: 0.17, lagen: 2, mitte: '#f0c02e', mr: 0.4 }));
export const gerbera = sorte('gerbera', 2, (b, farbe) => strahlenbluete(b, farbe, { n: 20, lang: 1.55, breit: 0.2, lagen: 3, mitte: '#5a2f1a', mr: 0.5 }));
export const sonnenblume = sorte('sonne', 2, (b, farbe) => {
  laubkranz(b, 3, 0.8, 2, '#4c8a3a');
  strahlenbluete(b, farbe, { n: 18, lang: 1.6, breit: 0.27, lagen: 2, mitte: '#4a2a14', mr: 0.85 });
});

/** einfache Zuckerblüte mit fünf ausgestochenen, hochgebogenen Blättern */
function fuenfblatt(b: Bauplan, farbe: string, m: THREE.Matrix4, r = 1, mitte = '#c9a23a', auf = 0.42): void {
  for (let i = 0; i < 5; i++) {
    const g = flaeche((u, v) => {
      const breit = 0.52 * r * Math.pow(Math.sin(Math.PI * Math.min(0.93, 0.08 + v * 0.8)), 0.7);
      const kerbe = 1 - 0.1 * Math.exp(-((u / 0.22) ** 2));
      return V(u * breit, v * r * kerbe, auf * v * v * r + 0.22 * u * u * breit + 0.05 * Math.sin(u * 7 + i) * v * r * 0.5);
    }, 6, 6);
    const k = m.clone().multiply(new THREE.Matrix4().makeRotationY((i / 5) * 6.2832)).multiply(new THREE.Matrix4().makeTranslation(0, 0.12 * r, 0.06 * r)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(1, 1, -1));
    b.teil(g, farbe, 'blatt', k, (p) => 0.68 + 0.32 * stufe(p.y, 0.05 * r, r * 0.6));
  }
  b.teil(kugel(0.17 * r, 10), mitte, 'metall', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.2 * r, 0)));
}

export const zuckerbluete = sorte('bluete', 3, (b, farbe) => {
  fuenfblatt(b, farbe, new THREE.Matrix4().makeTranslation(0, 0.1, 0), 1.35);
  fuenfblatt(b, farbe, new THREE.Matrix4().makeRotationY(0.63).setPosition(0, 0.24, 0), 0.95, '#c9a23a', 0.7);
});

/** Hortensie: Kugel aus vielen kleinen Blüten */
export const hortensie = sorte('hortensie', 2, (b, farbe) => {
  laubkranz(b, 4, 0.8, 2.4, '#4f7f45');
  const n = 34;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / n) * 1.12;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    const d = V(Math.cos(a) * r, y, Math.sin(a) * r);
    const m = richte(d.clone().multiplyScalar(1.22).add(V(0, 0.85, 0)), d, 1, b.rng() * 6);
    const ton = mische(farbe, b.rng() < 0.5 ? '#ffffff' : '#8fa8d8', b.rng() * 0.35);
    for (let k = 0; k < 4; k++) {
      const g = flaeche((u, v) => V(u * 0.27 * Math.sin(Math.PI * Math.min(0.86, 0.1 + v * 0.75)), 0.05 + 0.1 * v * v + 0.06 * u * u, 0.03 + v * 0.46), 4, 4);
      b.teil(g, ton, 'blatt', m.clone().multiply(new THREE.Matrix4().makeRotationY((k / 4) * 6.2832)), (p) => 0.7 + 0.3 * stufe(p.z, 0.03, 0.3));
    }
    b.teil(kugel(0.05, 6), '#e9d9a0', 'matt', m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.07, 0)));
  }
  b.teil(kugel(1.12, 14), mische(farbe, '#4a5a3a', 0.6), 'matt', { o: [0, 0.85, 0] });
});

/** Frangipani: fünf überlappende Blätter, Mitte gelb */
export const frangipani = sorte('frangi', 2, (b, farbe) => {
  const gelb = F('#f2b52a');
  const weiss = F(farbe);
  for (let i = 0; i < 5; i++) {
    const g = flaeche((u, v) => {
      const breit = 0.62 * Math.sin(Math.PI * Math.min(0.9, 0.07 + v * 0.72));
      return V(u * breit + 0.24 * v * v, v * 1.7, 0.3 * v * v + 0.17 * u * v + 0.1 * u * u);
    }, 6, 8);
    const k = new THREE.Matrix4().makeRotationY((i / 5) * 6.2832).multiply(new THREE.Matrix4().makeTranslation(0, 0.16, 0.03)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(1, 1, -1));
    b.teil(g, farbe, 'blatt', k, (p) => gelb.clone().lerp(weiss, stufe(p.y, 0.25, 0.85)));
  }
});

/** Eukalyptuszweig: matte, graugrüne Blattpaare an einem gebogenen Stiel */
export const eukalyptus = sorte('eukalyptus', 3, (b, farbe) => {
  const lang = 6.2 + b.rng() * 1.6;
  const b1 = (b.rng() - 0.5) * 1.6;
  const punkt = (t: number) => V(b1 * t * t + 0.3 * Math.sin(t * 4), 0.3 + lang * t * (1 - 0.12 * t), -0.5 * t * t);
  const stiel = Array.from({ length: 7 }, (_, i) => punkt(i / 6));
  stiel.unshift(V(0, -0.4, 0));
  b.teil(schlauch(stiel, (t) => 0.075 - 0.045 * t, 22, 6), '#8a7a5a');
  for (let i = 0; i < 9; i++) {
    const t = 0.12 + (i / 9) * 0.88;
    const p = punkt(t);
    const l = 1.75 * (1 - 0.45 * t) * (0.9 + b.rng() * 0.2);
    for (const s of [-1, 1]) {
      const g = blattform(l, (v) => l * 0.24 * Math.pow(Math.sin(Math.PI * Math.min(0.99, v * 0.96 + 0.02)), 0.85) * (1.15 - 0.3 * v), 0.18, 0.12, 5, 8);
      const d = i * 1.35 + (s > 0 ? 0 : Math.PI);
      const m = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationY(d)).multiply(new THREE.Matrix4().makeRotationX(0.75 + b.rng() * 0.35));
      const ton = mische(farbe, b.rng() < 0.5 ? '#c4d6c4' : '#5d7d62', b.rng() * 0.3);
      b.teil(g, ton, 'blatt', m, (q) => 0.78 + 0.22 * stufe(Math.abs(q.x), 0, l * 0.1));
    }
  }
  b.teil(blattform(1, (v) => 0.2 * Math.sin(Math.PI * Math.min(0.99, v + 0.02))), farbe, 'blatt', { o: punkt(1).toArray() as [number, number, number], d: [0.2, 0, 0] });
});

/** Pampasgras: fedriger Wedel auf langem Halm */
export const pampas = sorte('pampas', 3, (b, farbe) => {
  const neig = (b.rng() - 0.5) * 2.4;
  const punkt = (t: number) => V(neig * t * t, -0.4 + 11.5 * t, -0.8 * t * t);
  b.teil(schlauch(Array.from({ length: 6 }, (_, i) => punkt(i / 5)), 0.06, 16, 5), mische(farbe, '#8a6a3a', 0.45));
  const faser = new THREE.ConeGeometry(0.05, 1, 3, 1).translate(0, 0.5, 0);
  for (let i = 0; i < 260; i++) {
    const t = 0.48 + 0.52 * (i / 260);
    const p = punkt(t);
    const a = i * 2.39996;
    const voll = Math.sin(Math.PI * Math.min(1, (t - 0.44) / 0.6));
    const d = V(Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75);
    const l = (1.2 + b.rng() * 1.1) * (0.35 + voll);
    b.teil(faser, mische(farbe, b.rng() < 0.5 ? '#ffffff' : '#b08d5a', b.rng() * 0.35), 'matt', richte(p, d, [1, l, 1]));
  }
});

/** Schleierkraut: feine Verzweigungen mit weißen Punkten */
export const schleierkraut = sorte('schleier', 3, (b, farbe) => {
  for (let i = 0; i < 9; i++) {
    const a = b.rng() * 6.28;
    const w = 0.25 + b.rng() * 0.6;
    const h = 2 + b.rng() * 1.9;
    const ende = V(Math.cos(a) * w * h * 0.6, h, Math.sin(a) * w * h * 0.6);
    b.teil(schlauch([V(0, -0.2, 0), ende.clone().multiplyScalar(0.5).add(V(0, 0.25, 0)), ende], 0.025, 6, 4), '#7d9a68');
    for (let k = 0; k < 7; k++) {
      const q = ende.clone().add(V(b.rng() - 0.5, (b.rng() - 0.6) * 1.1, b.rng() - 0.5).multiplyScalar(1.1));
      b.teil(schlauch([ende.clone().multiplyScalar(0.72), q], 0.014, 2, 3), '#8aa874');
      b.teil(kugel(0.1 + b.rng() * 0.07, 7), farbe, 'matt', { o: [q.x, q.y, q.z] }, (p) => 0.8 + 0.2 * stufe(p.y, -0.1, 0.05));
    }
  }
});

/** kleiner Zweig mit Rosenlaub */
export const laub = sorte('laub', 3, (b, farbe) => {
  const n = 5;
  b.teil(schlauch([V(0, 0.1, 0), V(0.1, 0.35, 1.2), V(0, 0.45, 2.6)], 0.05, 8, 5), '#4b5a2a');
  for (let i = 0; i < n; i++) {
    const seite = i === n - 1 ? 0 : i % 2 ? 1 : -1;
    const z = 0.4 + Math.floor(i / 2) * 1.1;
    const m = new THREE.Matrix4().makeTranslation(0, 0.3, i === n - 1 ? 2.4 : z).multiply(new THREE.Matrix4().makeRotationY(seite * 0.95)).multiply(new THREE.Matrix4().makeRotationX(1.25));
    rosenlaub(b, m, 2 + b.rng() * 0.4, farbe);
  }
});

/** Farn- und Palmwedel für Dschungel- und Tropentorten */
const palmblatt: Builder = sorte('palmblatt', 2, (b, farbe) => {
  const punkt = (t: number) => V(0, 0.2 + 3.6 * t - 0.9 * t * t, 3.2 * t * t);
  b.teil(schlauch(Array.from({ length: 6 }, (_, i) => punkt(i / 5)), (t) => 0.08 - 0.05 * t, 12, 5), mische(farbe, '#b8c86a', 0.4));
  for (let i = 0; i < 13; i++) {
    const t = 0.16 + (i / 13) * 0.84;
    const p = punkt(t);
    const l = 2.1 * Math.sin(Math.PI * Math.min(0.94, 0.25 + t * 0.62));
    for (const s of [-1, 1]) {
      const g = blattform(l, (v) => 0.17 * Math.sin(Math.PI * Math.min(0.98, 0.15 + v * 0.83)), 0.5, 0.22, 2, 6);
      const m = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationY(s * (1.25 - t * 0.55))).multiply(new THREE.Matrix4().makeRotationX(1.1));
      b.teil(g, mische(farbe, '#8fbf5a', b.rng() * 0.3), 'blatt', m, (q) => 0.75 + 0.25 * stufe(q.y, 0, l * 0.4));
    }
  }
});
export { palmblatt };

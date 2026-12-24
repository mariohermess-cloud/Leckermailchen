import * as THREE from 'three';
import { mulberry32 } from '../random';
import { blattform, F, flaeche, knete, kugel, mische, rauschen, richte, schlauch, sorte, stufe, V, type Bauplan } from './werkzeug';

/** weitere Früchte neben Erdbeere, Himbeere und Heidelbeere */

const BB = '#2a1838';
export const brombeere = sorte('brombeere', 3, (b) => {
  const profil: Array<[number, number]> = [[0.55, 0.16], [0.72, 0.42], [0.76, 0.76], [0.7, 1.1], [0.55, 1.4], [0.33, 1.62], [0, 1.72]];
  const glanz = F('#5b3a72');
  const tief = F('#0d0714');
  profil.forEach(([r, y], j) => {
    const n = Math.max(1, Math.round((r * 6.283) / 0.37));
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) * 0.5) / n) * 6.283 + (b.rng() - 0.5) * 0.12;
      const c = V(Math.cos(a) * r, y, Math.sin(a) * r);
      const k = 0.225 + b.rng() * 0.03;
      b.teil(kugel(k, 10), BB, 'glanz', { o: [c.x, c.y, c.z] }, (p) => {
        const aussen = p.clone().normalize().dot(c.clone().sub(V(0, 0.75, 0)).normalize());
        return tief.clone().lerp(aussen > 0.7 ? glanz : F(BB), stufe(aussen, -0.1, 0.9));
      });
    }
  });
  b.teil(kugel(0.72, 12), '#0d0714', 'matt', { o: [0, 0.85, 0], s: [1, 1.1, 1] });
});

/** Rispe roter Johannisbeeren */
export const johannisbeere = sorte('johannis', 3, (b, farbe) => {
  const rot = farbe;
  const punkt = (t: number) => V(0.7 * Math.sin(t * 2.2), 0.45 + 0.5 * Math.sin(t * 3), -1.7 + 3.4 * t);
  b.teil(schlauch(Array.from({ length: 6 }, (_, i) => punkt(i / 5)), 0.035, 14, 5), '#7f9a3a');
  for (let i = 0; i < 13; i++) {
    const t = (i + 0.5) / 13;
    const p = punkt(t);
    const a = i * 2.4;
    const r = 0.36 - 0.09 * t;
    const o = V(p.x + Math.cos(a) * 0.42, Math.max(r, p.y + Math.sin(a) * 0.42), p.z + (b.rng() - 0.5) * 0.2);
    b.teil(schlauch([p, o], 0.02, 2, 4), '#8aa54a');
    b.teil(kugel(r, 14), rot, 'glanz', { o: [o.x, o.y, o.z] }, (q) => 0.62 + 0.5 * stufe(q.y + 0.4 * q.z, -r, r) + 0.12 * Math.max(0, Math.cos(Math.atan2(q.x, q.z) * 8)) ** 8);
    b.teil(new THREE.ConeGeometry(0.07, 0.13, 5), '#3a2412', 'matt', richte(o.clone().add(V(Math.cos(a) * r, Math.sin(a) * r * 0.4, 0)), V(Math.cos(a), Math.sin(a) * 0.4, 0)));
  }
});

export const kirsche = sorte('kirsche', 2, (b, farbe, nr) => {
  const eine = (x: number, z: number, oben: THREE.Vector3) => {
    const g = kugel(0.92, 28);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i));
      const y = p.getY(i);
      p.setY(i, y * 0.94 - (y > 0 ? 0.24 * Math.exp(-((r / 0.24) ** 2)) : 0));
    }
    g.computeVertexNormals();
    b.teil(g, farbe, 'glanz', { o: [x, 0.86, z] }, (q) => 0.6 + 0.45 * rauschen(q.x * 2, q.y * 2, q.z * 2) + 0.12 * stufe(q.y, -0.5, 0.8));
    b.teil(schlauch([V(x, 1.5, z), V(x * 0.8, 2.4, z * 0.7), oben], (t) => 0.045 + 0.03 * t * t, 12, 6), '#6f8a34');
  };
  const oben = V(0.3, 3.7, -0.2);
  eine(-0.75, 0.15, oben);
  if (nr === 0) eine(0.9, -0.1, oben);
});

/** Physalis mit aufgeschlagener, papierartiger Hülle */
export const physalis = sorte('physalis', 3, (b) => {
  b.teil(kugel(0.82, 24), '#f09a1c', 'glanz', { o: [0, 1.15, 0] }, (p) => 0.78 + 0.3 * stufe(p.y, -0.8, 0.7));
  for (let i = 0; i < 5; i++) {
    const g = blattform(2.1, (v) => 0.78 * Math.pow(Math.sin(Math.PI * Math.min(0.99, v * 0.86 + 0.13)), 0.8), 0.25, 0.1 + b.rng() * 0.14, 6, 9);
    const m = new THREE.Matrix4().makeRotationY((i / 5) * 6.2832 + b.rng() * 0.2).multiply(new THREE.Matrix4().makeTranslation(0, 0.28, 0.12)).multiply(new THREE.Matrix4().makeRotationX(1.12 - b.rng() * 0.35));
    b.teil(g, '#d9b878', 'blatt', m, (p) => 0.72 + 0.28 * Math.abs(Math.sin(p.x * 9 + p.y * 2.2)) - 0.12 * Math.exp(-((p.x / 0.04) ** 2)));
  }
});

/** Schnittfläche: Scheibe mit Farbe nach Abstand und Winkel */
function schnitt(b: Bauplan, r: (a: number) => number, farbe: (t: number, a: number) => THREE.Color, lage: THREE.Matrix4, dicke = 0): void {
  const nr = 16;
  const na = 72;
  const g = flaeche((u, v) => {
    const a = (1 - u) * Math.PI;
    return V(Math.cos(a) * r(a) * v, Math.sin(a) * r(a) * v, dicke * (1 - v * v));
  }, na, nr);
  b.teil(g, '#ffffff', 'glanz', lage, (p) => {
    const a = Math.atan2(p.y, p.x);
    return farbe(Math.min(1, Math.hypot(p.x, p.y) / r(a < 0 ? a + 6.2832 : a)), a);
  });
}

/** halbierte Feige mit rotem Fruchtfleisch */
export const feige = sorte('feige', 2, (b, _f, nr) => {
  const form = (a: number) => 1.18 * (1 + 0.42 * Math.max(0, Math.sin(a)) ** 6 * 1.1);
  const kipp = new THREE.Matrix4().makeTranslation(0, 0.78, 0).multiply(new THREE.Matrix4().makeRotationY(nr * 0.7)).multiply(new THREE.Matrix4().makeRotationX(-0.85));
  const g = new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i));
    const k = form(a < 0 ? a + 6.2832 : a);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, Math.min(0, p.getZ(i)) * 1.05);
  }
  g.computeVertexNormals();
  b.teil(g, '#4a2744', 'matt', kipp, (q) => 0.75 + 0.6 * rauschen(q.x * 5, q.y * 1.2, q.z * 5));
  const kern = F('#8f1530'), hell = F('#d05a6a'), weiss = F('#f4e6cf'), haut = F('#5a2a4a');
  schnitt(b, form, (t, a) => {
    const n = rauschen(Math.cos(a) * t * 9 + 5, Math.sin(a) * t * 9, nr);
    if (t > 0.95) return haut.clone();
    if (t > 0.78) return weiss.clone();
    return kern.clone().lerp(hell, n * 0.8 * (0.35 + t)).lerp(F('#7a1428'), t < 0.18 ? 0.5 : 0);
  }, kipp.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.01)));
  const rng = mulberry32(nr + 4);
  for (let i = 0; i < 46; i++) {
    const a = rng() * 6.28;
    const t = 0.22 + rng() * 0.5;
    const r = form(a) * t;
    b.teil(kugel(0.045, 6), '#f0cf8a', 'glanz', kipp.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * r, Math.sin(a) * r, 0.03)));
  }
});

/** Zitrusscheibe (Farbe = Schale) */
export const zitrus = sorte('zitrus', 2, (b, farbe) => {
  const R = 1.5;
  const h = 0.32;
  const m = new THREE.Matrix4().makeTranslation(0, 0.85, 0).multiply(new THREE.Matrix4().makeRotationX(-0.62));
  b.teil(new THREE.CylinderGeometry(R, R, h, 48, 1, true).rotateX(Math.PI / 2), farbe, 'glanz', m, (q) => 0.86 + 0.25 * rauschen(q.x * 12, q.y * 12, q.z * 12));
  const fleisch = F(mische(farbe, '#fff0c0', 0.18)), hell = F(mische(farbe, '#ffffff', 0.55)), weiss = F('#fbf3dc');
  for (const s of [1, -1])
    schnitt(b, () => R, (t, a) => {
      if (t > 0.95) return F(farbe);
      if (t > 0.87 || t < 0.07) return weiss.clone();
      const spalt = Math.abs(((((a / 6.2832) * 10) % 1) + 1) % 1 - 0.5) * 2;
      if (spalt > 0.93 - 0.05 / t) return weiss.clone();
      return fleisch.clone().lerp(hell, 0.75 * rauschen(a * 26, t * 5, 1));
    }, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, (s * h) / 2)).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI)));
});

export const kiwi = sorte('kiwi', 2, (b) => {
  const m = new THREE.Matrix4().makeTranslation(0, 0.62, 0).multiply(new THREE.Matrix4().makeRotationX(-0.95));
  const R = 1.35;
  b.teil(new THREE.CylinderGeometry(R, R, 0.4, 40, 1, true).rotateX(Math.PI / 2), '#8a6a3a', 'matt', m);
  const gruen = F('#7fb52e'), tief = F('#5a9420'), mitte = F('#eef0c8'), kern = F('#1d1a14');
  schnitt(b, () => R, (t, a) => {
    if (t < 0.24) return mitte.clone();
    const strahl = Math.abs(Math.sin(a * 17));
    const korn = Math.exp(-(((t - 0.4) / 0.07) ** 2)) * (strahl > 0.75 ? 1 : 0);
    return tief.clone().lerp(gruen, 0.5 + 0.5 * strahl).lerp(mitte, 0.55 * (1 - stufe(t, 0.24, 0.55)) * strahl).lerp(kern, korn);
  }, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.2)));
});

/** halbe Passionsfrucht: violette Schale, gelbe Kerne */
export const passionsfrucht = sorte('passion', 2, (b, _f, nr) => {
  const m = new THREE.Matrix4().makeTranslation(0, 0.95, 0).multiply(new THREE.Matrix4().makeRotationX(0.35)).multiply(new THREE.Matrix4().makeRotationZ(nr * 0.2 - 0.1));
  b.teil(knete(new THREE.SphereGeometry(1.22, 28, 14, 0, 6.2832, Math.PI / 2, Math.PI / 2), 0.03, 4), '#4b1d3a', 'glanz', m, (p) => 0.8 + 0.5 * rauschen(p.x * 6, p.y * 6, p.z * 6));
  b.teil(new THREE.RingGeometry(0.98, 1.22, 40).rotateX(-Math.PI / 2), '#f2e2cf', 'blatt', m);
  b.teil(new THREE.SphereGeometry(0.99, 24, 10, 0, 6.2832, Math.PI / 2, Math.PI / 2), '#e8c9a0', 'blatt', m);
  for (let i = 0; i < 34; i++) {
    const r = 0.86 * Math.sqrt(i / 34);
    const a = i * 2.4;
    const o = V(Math.cos(a) * r, -0.12 + 0.1 * b.rng(), Math.sin(a) * r).applyMatrix4(m);
    b.teil(kugel(0.2, 10), i % 3 ? '#f0a818' : '#f7c23a', 'glanz', { o: [o.x, o.y, o.z] });
    b.teil(kugel(0.1, 7), '#2a1a12', 'glanz', { o: [o.x + (b.rng() - 0.5) * 0.1, o.y + 0.13, o.z], s: [0.8, 0.6, 1.2] });
  }
});

/** Sternfruchtscheibe */
export const sternfrucht = sorte('sternfrucht', 2, (b) => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * 6.2832 + Math.PI / 2;
    const r = 0.72 + 0.82 * Math.pow(0.5 + 0.5 * Math.cos(5 * (a - Math.PI / 2)), 1.6);
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  const m = new THREE.Matrix4().makeTranslation(0, 1.2, 0).multiply(new THREE.Matrix4().makeRotationX(-0.45));
  b.teil(g, '#e8c93a', 'glanz', m, (p) => 0.86 + 0.2 * stufe(Math.hypot(p.x, p.y), 0.3, 1.3));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.2832 + Math.PI / 2;
    b.teil(kugel(0.11, 8), '#6a4a1a', 'glanz', m.clone().multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.3)).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeScale(1.7, 0.8, 0.4)));
  }
});

/** Karotte aus Marzipan mit Grün */
export const karotte = sorte('karotte', 2, (b) => {
  const m = new THREE.Matrix4().makeTranslation(0, 0.42, 0.9).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 - 0.08));
  const g = new THREE.LatheGeometry([[0, 0], [0.1, 0.06], [0.2, 0.4], [0.34, 1.1], [0.42, 1.7], [0.36, 1.95], [0, 2]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  b.teil(knete(g, 0.03, 3), '#ee7d1e', 'matt', m, (p) => 1 - 0.3 * Math.max(0, Math.sin(p.y * 11 + 2 * Math.sin(p.x * 6))) ** 10);
  for (let i = 0; i < 7; i++) {
    const d = V((b.rng() - 0.5) * 0.9, 0.5 + b.rng() * 0.4, -1);
    b.teil(new THREE.ConeGeometry(0.1, 1, 5).translate(0, 0.5, 0), i % 2 ? '#5f9a35' : '#477f2c', 'matt', richte(V(0, 0.5, -1), d, [1, 0.9 + b.rng() * 0.4, 0.6]));
  }
});

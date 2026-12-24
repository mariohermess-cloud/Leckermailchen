import * as THREE from 'three';
import { istMetallic } from '../../archiv/farben';
import { ausstecher, F, flaeche, kugel, mische, ring, schlauch, sorte, stufe, umriss, V, walze, type Builder } from './werkzeug';

/** Schmuck: Kugeln, Schmetterlinge, Schleifen, Blattgold, Ringe, Krone, Herzen … */

/** Zuckerkugeln in gemischten Größen, matt schimmernd oder metallisch */
export const kugeln: Builder = (farbe, rng) => {
  const nr = Math.floor(rng() * 5);
  const r = [0.42, 0.6, 0.78, 1.02, 1.3][nr];
  const g = perle(farbe, rng);
  g.scale.setScalar(r);
  return g;
};
const perle = sorte('perle', 1, (b, farbe) => {
  b.teil(kugel(1, 36), farbe, 'glanz', { o: [0, 0.94, 0] }, (p) => 0.88 + 0.14 * stufe(p.y, -0.9, 0.4));
}, 0);

export const kleineperlen: Builder = (farbe, rng) => {
  const g = perle(farbe, rng);
  g.scale.setScalar(0.2 + rng() * 0.2);
  return g;
};

/** Schmetterling mit hochgestellten Flügeln */
export const schmetterling = sorte('falter', 3, (b, farbe) => {
  const auf = 0.45 + b.rng() * 0.5;
  const rand = F(mische(farbe, '#3a2a4a', 0.45));
  const hell = F(mische(farbe, '#ffffff', 0.45));
  const fluegel = (lang: number, breit: number, winkel: number, kerbe: number) => {
    for (const s of [-1, 1]) {
      const g = flaeche((u, v) => {
        const b2 = breit * Math.pow(Math.sin(Math.PI * Math.min(0.95, 0.07 + v * 0.8)), 0.8);
        const saum = 1 - kerbe * Math.sin((u + 1) * 7) * 0.5 * v;
        return V((v * lang) * saum, 0.16 * v * v * lang + 0.05 * Math.sin(u * 5), u * b2);
      }, 12, 10);
      const m = new THREE.Matrix4().makeTranslation(0, 0.25, 0).multiply(new THREE.Matrix4().makeRotationZ(s > 0 ? auf : Math.PI - auf)).multiply(new THREE.Matrix4().makeRotationY(s * winkel)).multiply(new THREE.Matrix4().makeScale(1, s, 1));
      b.teil(g, farbe, 'blatt', m, (p) => {
        const t = p.x / lang;
        const a = Math.abs(p.z) / (breit + 0.01);
        const ader = Math.max(0, Math.cos(Math.atan2(p.z, p.x) * 11)) ** 14;
        return hell.clone().lerp(F(farbe), stufe(t, 0.1, 0.6)).lerp(rand, Math.max(ader * 0.35, 0.8 * stufe(Math.max(t, a), 0.84, 0.98)));
      });
    }
  };
  fluegel(1.75, 0.85, 0.62, 0.05);
  fluegel(1.25, 0.66, -0.62, 0.12);
  b.teil(new THREE.CapsuleGeometry(0.09, 1.1, 4, 8).rotateX(Math.PI / 2), mische(farbe, '#3a2a30', 0.7), 'matt', { o: [0, 0.28, 0] });
  for (const s of [-1, 1]) b.teil(schlauch([V(0, 0.3, 0.6), V(s * 0.16, 0.6, 1), V(s * 0.38, 0.75, 1.25)], 0.018, 6, 4), mische(farbe, '#3a2a30', 0.7));
});

/** große Fondantschleife mit Falten und Knoten */
export const schleife = sorte('schleife', 1, (b, farbe) => {
  const schlaufe = (s: number) => {
    const g = flaeche((u, v) => {
      const t = v * Math.PI * 2;
      const lang = 3.1 * Math.sin(t / 2);
      const breit = 0.42 + 0.88 * Math.pow(Math.sin(t / 2), 0.8);
      const falte = 0.13 * Math.sin(u * 7.5) * (1 - 0.55 * Math.sin(t / 2));
      return V(s * (0.28 + lang), 1.35 + 0.78 * Math.sin(t) * (0.5 + 0.5 * Math.sin(t / 2)) + falte, u * breit);
    }, 26, 40);
    b.teil(g, farbe, 'satin', {}, (p) => 0.62 + 0.38 * stufe(Math.abs(p.x), 0.2, 1.5) + 0.06 * Math.sin((p.z / (0.42 + 0.3 * Math.abs(p.x))) * 7.5));
  };
  schlaufe(1);
  schlaufe(-1);
  for (const s of [-1, 1]) {
    const g = flaeche((u, v) => V(s * (0.2 + 2.5 * v) + u * (0.4 + 0.5 * v) * 0.45, 1.25 - 1.12 * Math.sin(Math.min(1, v * 1.5) * 1.57) + 0.07 * Math.sin(u * 5 + v * 3) + 0.04, 0.35 + 2.1 * v + (s * u * -0.8 - (1 - Math.abs(u)) * 0.45 * stufe(v, 0.8, 1)) * (0.4 + 0.5 * v)), 12, 16);
    b.teil(g, farbe, 'satin', {}, (p) => 0.68 + 0.32 * stufe(p.z, 0.4, 1.6));
  }
  const knoten = flaeche((u, v) => {
    const a = v * Math.PI * 2;
    const r = 0.62 - 0.1 * u * u + 0.05 * Math.sin(u * 8);
    return V(u * 0.52, 1.35 + Math.sin(a) * r, Math.cos(a) * r);
  }, 14, 24);
  b.teil(knoten, farbe, 'satin', {}, (p) => 0.86 + 0.14 * Math.sin((p.x / 0.52) * 8));
});

/** dünnes Satinband zur Schleife gebunden, Enden hängen nach vorn herab (für die Tortenkante) */
export const satinschleife = sorte('satin', 3, (b, farbe) => {
  const band = (pts: THREE.Vector3[], breit: number) => {
    const k = new THREE.CatmullRomCurve3(pts);
    const g = flaeche((u, v) => {
      const p = k.getPointAt(v);
      const t = k.getTangentAt(v);
      const q = t.clone().cross(V(0, 0.35, 1)).normalize();
      return p.addScaledVector(q, u * breit);
    }, 3, 36);
    b.teil(g, farbe, 'satin', {}, (p) => 0.82 + 0.18 * stufe(p.z, 0, 0.5));
  };
  for (const s of [-1, 1]) {
    const w = 0.9 + b.rng() * 0.25;
    band([V(0, 0.3, 0.3), V(s * 0.8 * w, 0.95, 0.35), V(s * 1.75 * w, 0.95, 0.5), V(s * 1.6 * w, 0.3, 0.65), V(s * 0.7, 0.12, 0.5), V(0, 0.3, 0.38)], 0.13);
    const l = 3.4 + b.rng() * 1.8;
    band([V(0, 0.3, 0.38), V(s * 0.45, -0.15, 0.75), V(s * 0.8, -l * 0.45, 0.62), V(s * (0.7 + b.rng() * 0.8), -l, 0.72)], 0.12);
  }
  b.teil(kugel(0.24, 12), farbe, 'satin', { o: [0, 0.32, 0.42], s: [0.9, 1, 0.8] });
});

/** zerknitterte Blattgold-Flocken */
export const goldflocke = sorte('flocke', 6, (b, farbe) => {
  const n = 2 + Math.floor(b.rng() * 3);
  for (let i = 0; i < n; i++) {
    const ph = b.rng() * 20;
    const r = 0.26 + b.rng() * 0.44;
    const g = flaeche((u, v) => {
      const a = (u + 1) * Math.PI;
      const k = r * v * (0.6 + 0.4 * Math.sin(a * 3 + ph) * Math.cos(a * 5 + ph));
      return V(Math.cos(a) * k * 1.3, 0.1 + 0.09 * Math.sin(k * 14 + ph) * v, -Math.sin(a) * k);
    }, 14, 3);
    b.teil(g, farbe, 'blatt', { o: [(b.rng() - 0.5) * 0.9, i * 0.03, (b.rng() - 0.5) * 0.9], d: [(b.rng() - 0.5) * 0.7, 0, (b.rng() - 0.5) * 0.7] });
  }
});

export const eheringe = sorte('ringe', 1, (b, farbe) => {
  const reif = () => new THREE.LatheGeometry(Array.from({ length: 17 }, (_, i) => {
    const a = (i / 16) * 6.2832;
    return new THREE.Vector2(1.45 + 0.2 * Math.cos(a), 0.36 * Math.sin(a));
  }), 60);
  b.teil(reif(), farbe, 'metall', { o: [-0.95, 0.42, 0], d: [0, 0, 0.08] });
  b.teil(reif(), farbe, 'metall', { o: [0.98, 0.62, 0.25], d: [0.1, 0.4, -0.2] });
}, 0);

const herzform = (r: number) =>
  umriss(Array.from({ length: 28 }, (_, i): [number, number] => {
    const a = (i / 28) * 6.2832;
    return [(r / 16) * 16 * Math.sin(a) ** 3, (r / 16) * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))];
  }));

/** pralles Zuckerherz, liegt schräg */
export const herz = sorte('herz3d', 2, (b, farbe) => {
  const g = new THREE.ExtrudeGeometry(herzform(1.05), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.38, bevelSize: 0.32, bevelSegments: 8, curveSegments: 10 }).translate(0, 0, -0.15);
  b.teil(g, farbe, 'glanz', { o: [0, 1.1, 0], d: [-0.6 + (b.rng() - 0.5) * 0.3, 0, (b.rng() - 0.5) * 0.4] });
});

/** Herz oder Stern am Stäbchen */
export const herzstecker = sorte('herzstecker', 2, (b, farbe) => {
  b.teil(walze(0.07, 5, 8), '#e9e2d6', 'matt', { o: [0, 2, 0] });
  b.teil(ausstecher(herzform(1.6), 0.4, 0.14), farbe, 'glanz', { o: [0, 5.3, -0.2] });
});
const sternform = (r: number, innen = 0.48) => umriss(Array.from({ length: 10 }, (_, i): [number, number] => {
  const a = (i / 10) * 6.2832 + Math.PI / 2;
  const k = i % 2 ? r * innen : r;
  return [Math.cos(a) * k, Math.sin(a) * k];
}), false);
export const stern = sorte('stern3d', 2, (b, farbe) => {
  b.teil(ausstecher(sternform(1.35), 0.42, 0.13), farbe, 'matt', { o: [0, 1.1, 0], d: [-0.5, 0, (b.rng() - 0.5) * 0.5] });
});
export const sternstecker = sorte('sternstecker', 2, (b, farbe) => {
  b.teil(walze(0.07, 5, 8), '#e9e2d6', 'matt', { o: [0, 2, 0] });
  b.teil(ausstecher(sternform(1.8), 0.36, 0.1), farbe, 'matt', { o: [0, 5.4, -0.18], d: [0, 0, (b.rng() - 0.5) * 0.3] });
});

export const krone = sorte('krone', 1, (b, farbe) => {
  const n = 8;
  const g = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const zacke = 1.3 + 1.7 * Math.pow(Math.abs(Math.cos((a * n) / 2)), 1.6);
    const r = 2.5 + 0.35 * v * (zacke / 3) + 0.05;
    return V(Math.cos(a) * r, v * zacke, -Math.sin(a) * r);
  }, 128, 8);
  b.teil(g, farbe, istMetallic(farbe) ? 'metall' : 'satin');
  b.teil(ring(2.52, 0.17, 64), farbe, 'glanz', { o: [0, 0.15, 0], d: [Math.PI / 2, 0, 0] });
  b.teil(ring(2.62, 0.1, 64), farbe, 'glanz', { o: [0, 0.95, 0], d: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832;
    b.teil(kugel(0.27, 14), farbe, 'glanz', { o: [Math.cos(a) * 2.9, 3.08, -Math.sin(a) * 2.9] });
    b.teil(kugel(0.21, 12), i % 2 ? '#c4304e' : '#f6f3ee', 'glanz', { o: [Math.cos(a) * 2.62, 0.56, Math.sin(a) * 2.62], s: [0.75, 1.1, 0.75] });
  }
}, 0);

/** Ballon am Stäbchen */
export const ballon = sorte('ballon', 3, (b, farbe) => {
  const h = 5.5 + b.rng() * 2;
  const x = (b.rng() - 0.5) * 1.4;
  const g = new THREE.SphereGeometry(1.5, 28, 22);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * (1 - 0.13 * (p.getY(i) / 1.5) ** 2), p.getY(i) * 1.32, p.getZ(i) * (1 - 0.13 * (p.getY(i) / 1.5) ** 2));
  g.computeVertexNormals();
  b.teil(g, farbe, 'glanz', { o: [x, h + 1.9, 0] });
  b.teil(new THREE.ConeGeometry(0.2, 0.28, 12), farbe, 'glanz', { o: [x, h - 0.15, 0] });
  b.teil(schlauch([V(0, -0.2, 0), V(x * 0.2, h * 0.5, 0.1), V(x, h - 0.2, 0)], 0.05, 12, 5), '#e9e2d6');
});

/** Kerze mit Spiralrillen, Docht und Flamme */
const kerzenkoerper = sorte('kerze', 2, (b, farbe) => {
  const h = 6.2;
  const g = flaeche((u, v) => {
    const a = (u + 1) * Math.PI;
    const r = 0.27 + 0.035 * Math.sin(a * 3 + v * 26);
    return V(Math.cos(a) * r, v * h, -Math.sin(a) * r);
  }, 30, 60);
  b.teil(g, farbe, 'glanz', {}, (p) => 0.8 + 0.2 * stufe(Math.sin(Math.atan2(-p.z, p.x) * 3 + (p.y / h) * 26), -0.7, 0.4));
  b.teil(kugel(0.27, 14), farbe, 'glanz', { o: [0, h, 0], s: [1, 0.35, 1] });
  b.teil(schlauch([V(0, h, 0), V(0.01, h + 0.25, 0), V(0.06, h + 0.45, 0)], 0.03, 5, 5), '#2a2320');
}, 0.04);
let flammenform: THREE.BufferGeometry | null = null;
export const kerze: Builder = (farbe, rng) => {
  const g = new THREE.Group();
  const k = kerzenkoerper(farbe, rng);
  g.add(k);
  if (!flammenform) {
    flammenform = new THREE.LatheGeometry([[0.001, 0], [0.13, 0.1], [0.19, 0.32], [0.12, 0.68], [0.001, 1.05]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
    flammenform.userData.shared = true;
  }
  const oben = 6.5 * k.scale.y;
  const aussen = new THREE.Mesh(flammenform, new THREE.MeshBasicMaterial({ color: '#ffb23a', transparent: true, opacity: 0.85 }));
  const innen = new THREE.Mesh(flammenform, new THREE.MeshBasicMaterial({ color: '#fff3c4' }));
  aussen.position.y = oben;
  innen.position.y = oben + 0.06;
  innen.scale.set(0.5, 0.6, 0.5);
  aussen.userData.noShadow = innen.userData.noShadow = true;
  g.add(aussen, innen);
  g.rotation.set((rng() - 0.5) * 0.06, 0, (rng() - 0.5) * 0.06);
  return g;
};

/** Doktorhut mit Quaste, davor die Zeugnisrolle */
export const doktorhut = sorte('doktorhut', 1, (b, farbe) => {
  const gold = '#c9a23a';
  b.teil(walze(1.9, 1.3, 36, 2.05), farbe, 'matt', { o: [0, 0.65, 0] });
  const platte = new THREE.BoxGeometry(5.6, 0.22, 5.6);
  b.teil(platte, farbe, 'matt', { o: [0, 1.42, 0], d: [0, 0.6, 0.02] });
  b.teil(kugel(0.24, 14), gold, 'metall', { o: [0, 1.62, 0] });
  b.teil(schlauch([V(0, 1.62, 0), V(1.3, 1.66, 1.3), V(2.55, 1.6, 1.5), V(2.95, 1.05, 1.6), V(2.95, 0.4, 1.6)], 0.07, 30, 6), gold, 'metall');
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.28;
    b.teil(schlauch([V(2.95 + Math.cos(a) * 0.06, 0.45, 1.6 + Math.sin(a) * 0.06), V(2.95 + Math.cos(a) * 0.2, -0.3, 1.6 + Math.sin(a) * 0.2)], 0.035, 3, 4), gold, 'metall');
  }
  // Zeugnisrolle daneben
  b.teil(walze(0.55, 4.2, 22).rotateZ(Math.PI / 2), '#f6efdc', 'matt', { o: [-0.6, 0.55, 3.3], d: [0, -0.25, 0] });
  b.teil(ring(0.58, 0.1, 24).rotateY(Math.PI / 2), '#c4304e', 'satin', { o: [-0.6, 0.55, 3.3], d: [0, -0.25, 0] });
}, 0);

export const kreuz = sorte('kreuz', 1, (b, farbe) => {
  const k = umriss([[-0.45, 0], [0.45, 0], [0.45, 3.3], [1.75, 3.3], [1.75, 4.2], [0.45, 4.2], [0.45, 5.5], [-0.45, 5.5], [-0.45, 4.2], [-1.75, 4.2], [-1.75, 3.3], [-0.45, 3.3]], false);
  b.teil(ausstecher(k, 0.6, 0.12), farbe, 'matt', { o: [0, 0, -0.3] });
}, 0);

export const note = sorte('note', 3, (b, farbe, nr) => {
  // Achtel, Doppelachtel und Violinschlüssel aus Fondant
  const kopf = (x: number, y: number) => b.teil(kugel(0.62, 18), farbe, 'glanz', { o: [x, y, 0], s: [1.15, 0.85, 0.5], d: [0, 0, 0.35] });
  const hals = (x: number, y: number, h: number) => b.teil(new THREE.CapsuleGeometry(0.11, h, 3, 8), farbe, 'glanz', { o: [x + 0.62, y + h / 2 + 0.1, 0] });
  if (nr === 0) {
    kopf(0, 0.6);
    hals(0, 0.6, 3);
    b.teil(schlauch([V(0.62, 3.7, 0), V(1.1, 3, 0), V(1.55, 2.5, 0), V(1.35, 1.8, 0)], (t) => 0.22 - 0.14 * t, 14, 7), farbe, 'glanz');
  } else if (nr === 1) {
    kopf(-0.9, 0.6);
    kopf(1.1, 0.9);
    hals(-0.9, 0.6, 2.9);
    hals(1.1, 0.9, 2.9);
    b.teil(schlauch([V(-0.28, 3.55, 0), V(1.72, 3.9, 0)], 0.24, 4, 8), farbe, 'glanz');
  } else {
    b.teil(schlauch([V(0.1, 1.9, 0), V(0.65, 1.7, 0), V(0.72, 1.1, 0), V(0.1, 0.75, 0), V(-0.75, 1.1, 0), V(-0.95, 2, 0), V(-0.3, 3, 0), V(0.5, 3.9, 0), V(0.6, 4.8, 0), V(0.2, 5.1, 0), V(-0.12, 4.5, 0), V(0.1, 2.6, 0), V(0.38, 0.6, 0), V(0.1, 0.12, 0), V(-0.4, 0.3, 0)], (t) => 0.13 + 0.05 * Math.sin(t * 9), 90, 8), farbe, 'glanz');
    b.teil(kugel(0.24, 12), farbe, 'glanz', { o: [-0.42, 0.32, 0] });
  }
});

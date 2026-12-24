import * as THREE from 'three';
import { istMetallic } from '../archiv/farben';
import type { TopperEintrag, TopperKonfig } from '../modell/typen';
import * as blumen from './deko/blumen';
import * as figuren from './deko/figuren';
import * as obst from './deko/obst';
import * as schmuck from './deko/schmuck';
import * as suesses from './deko/suesses';
import { mische, type Builder } from './deko/werkzeug';
import { arcAtAngle, emptySample, insetOutline, pointInOutline, sampleOutline, type Outline } from './outline';
import type { Rng } from './random';
import { emptySurfacePoint, type TierSurface } from './tierSurface';
import { erdbeere, erdbeereGruen, erdbeerHaelfte, heidelbeere, himbeere } from './fruechte';

const berryMix: Builder = (_farbe, rng) => {
  const r = rng();
  if (r < 0.28) return erdbeere(rng);
  if (r < 0.62) return himbeere(rng);
  return heidelbeere(rng);
};
/** Mischungen, wie sie auf den Fotos zusammen liegen: Stücke werden nach Gewicht ausgelost */
const mischung = (teile: Array<[number, Builder, (string | null)?, number?]>): Builder => {
  const summe = teile.reduce((t, [g]) => t + g, 0);
  return (farbe, rng) => {
    let r = rng() * summe;
    for (const [g, bau, eigen, groesse] of teile) {
      r -= g;
      if (r > 0) continue;
      const o = bau(eigen ?? farbe, rng);
      if (groesse) o.scale.multiplyScalar(groesse);
      return o;
    }
    return teile[0][1](farbe, rng);
  };
};
/** Gold aus Lebensmittelfarbe statt Metall: gleiche Farbe, aber matt */
const matt = (bau: Builder): Builder => (farbe, rng) => bau(istMetallic(farbe) ? mische(farbe, '#f0b840', 0.45) : farbe, rng);
const ton = (nach: string, t: number, bau: Builder): Builder => (farbe, rng) => bau(istMetallic(farbe) ? farbe : mische(farbe, nach, t), rng);

export const builders: Record<string, Builder> = {
  erdbeere: (_f, rng) => erdbeere(rng),
  erdbeerhaelfte: (_f, rng) => erdbeerHaelfte(rng),
  himbeere: (_f, rng) => himbeere(rng),
  heidelbeere: (_f, rng) => heidelbeere(rng),
  beerenmix: berryMix,
  erdbeereGruen: (_f, rng) => erdbeereGruen(rng),
  waldbeeren: mischung([[5, (_f, r) => erdbeereGruen(r)], [4, (_f, r) => himbeere(r)], [4, (_f, r) => heidelbeere(r)], [5, obst.brombeere, '#2a1838', 0.9]]),
  obstmix: mischung([[4, (_f, r) => erdbeereGruen(r)], [3, (_f, r) => himbeere(r)], [3, (_f, r) => heidelbeere(r)], [2, obst.kiwi, '#7fb52e'], [2, obst.physalis, '#f09a1c'], [2, obst.zitrus, '#f0902a', 0.85], [1.5, obst.sternfrucht, '#e8c93a', 0.9]]),
  ...obst,
  ...blumen,
  bluete: blumen.zuckerbluete,
  blumenmix: mischung([[4, blumen.rose, null, 1.25], [2, blumen.pfingstrose, null, 0.95], [3, ton('#ffffff', 0.7, blumen.rosenknospe)], [2.5, blumen.laub, '#3f7a43'], [2, blumen.schleierkraut, '#ffffff', 0.8]]),
  tupfen: suesses.cremetupfen,
  macaron: suesses.macaron,
  donut: suesses.donut,
  donutStehend: suesses.donutStehend,
  eiswaffel: suesses.eiswaffel,
  cupcake: suesses.cupcake,
  praline: suesses.praline,
  roellchen: suesses.roellchen,
  schokostueck: suesses.schokostueck,
  riegel: suesses.riegel,
  marshmallow: suesses.marshmallow,
  doppelkeks: suesses.doppelkeks,
  lutscher: suesses.lutscher,
  zuckerstange: suesses.zuckerstange,
  waffelrolle: suesses.waffelrolle,
  popcorn: suesses.popcorn,
  candymix: mischung([[3, suesses.donutStehend, null, 0.85], [2, suesses.lutscher], [3, suesses.marshmallow, '#f8eef0'], [2, suesses.macaron], [2, suesses.riegel, '#5a3220'], [2, suesses.schokostueck, '#5a3220'], [3, ton('#ffffff', 0.5, schmuck.kugeln)], [1.5, schmuck.herzstecker]]),
  goldmix: mischung([[4, matt(suesses.roellchen)], [3, suesses.praline, null, 0.95], [2.5, matt(suesses.macaron), null, 0.9], [4, schmuck.kugeln], [2, matt(suesses.cremetupfen)]]),
  schokomix: mischung([[3, suesses.schokostueck], [3, suesses.riegel], [3, suesses.roellchen], [2, suesses.doppelkeks, '#2f1c14'], [2, suesses.praline, '#c9a23a'], [2, suesses.cremetupfen, '#6b4129']]),
  kugel: schmuck.kugeln,
  ...schmuck,
  ...figuren,
};

/** ein Platz für ein Stück: Ort, Ausrichtung (lokales +y zeigt von der Torte weg) und Größe */
interface Platz {
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: number;
}

/** alles, was die Anordnung über die Torte wissen muss */
export interface Umgebung {
  /** Etagen von unten nach oben */
  etagen: TierSurface[];
  /** Dicke der Glasur auf der obersten Etage */
  glasur: number;
  /** Höhe der Tortenplatte */
  platteY: number;
  tupfen?: { hoehe: number; plaetze: Array<{ x: number; z: number }> } | null;
  /** so weit steht der gespritzte Rand oben über */
  randDicke?: number;
  /** schon vergebene Plätze: spätere Deko sucht sich die Lücken */
  belegt?: Array<{ p: THREE.Vector3; r: number }>;
}

const OBEN = new THREE.Vector3(0, 1, 0);
const aufrecht = () => new THREE.Quaternion();
/** Halbmond und Kaskade sitzen ohne Drehung hinten links bzw. vorn links */
const MITTE_HALBMOND = -125;
const MITTE_KASKADE = -38;
const MITTE_FUSS = -45;

function plaetze(cfg: TopperKonfig, eintrag: TopperEintrag, u: Umgebung, rng: Rng): Platz[] {
  const oberste = u.etagen[u.etagen.length - 1];
  const top = oberste.outline;
  const y = oberste.topY + u.glasur;
  const radius = eintrag.radius * cfg.groesse;
  const count = cfg.anzahl;
  const winkel = cfg.winkel;
  const liste: Platz[] = [];
  const belegt = (u.belegt ??= []);
  const s = emptySample();
  const edge = insetOutline(top, Math.min(oberste.fillet + radius * 1.05, top.radius * 0.8));
  const lege = (p: THREE.Vector3, q = aufrecht(), groesse = 1, r = radius) => {
    liste.push({ p, q, s: groesse });
    belegt.push({ p, r: r * groesse });
  };
  /** freier Raum an einer Stelle: negativ = überlappt */
  const luft = (p: THREE.Vector3, r: number) => {
    let d = 99;
    for (const b of belegt) d = Math.min(d, p.distanceTo(b.p) - (b.r + r) * 0.82);
    return d;
  };
  /** probiert mehrere Stellen aus und nimmt die mit dem meisten Platz */
  const beste = <T extends { p: THREE.Vector3 }>(versuche: number, r: number, stelle: (k: number) => T | null): T | null => {
    let wahl: T | null = null;
    let max = -Infinity;
    for (let k = 0; k < versuche; k++) {
      const v = stelle(k);
      if (!v) continue;
      const d = luft(v.p, r);
      if (d > max) {
        max = d;
        wahl = v;
      }
      if (max > r * 1.5) break;
    }
    return wahl;
  };
  const aufDeckel = (rand: Outline) => {
    for (let k = 0; k < 12; k++) {
      const x = rand.minX + rng() * (rand.maxX - rand.minX);
      const z = rand.minZ + rng() * (rand.maxZ - rand.minZ);
      if (pointInOutline(rand, x, z)) return { p: new THREE.Vector3(x, y, z) };
    }
    return null;
  };

  if (cfg.anordnung === 'tupfen' && u.tupfen) {
    // gleichmäßig auf die Tupfen am Rand verteilt, höchstens ein Stück je Tupfen
    const n = Math.min(count, u.tupfen.plaetze.length);
    for (let i = 0; i < n; i++) {
      const p = u.tupfen.plaetze[Math.floor((i * u.tupfen.plaetze.length) / n)];
      lege(new THREE.Vector3(p.x, y + u.tupfen.hoehe, p.z), aufrecht(), 0.92);
    }
    return liste;
  }

  switch (cfg.anordnung) {
    // ohne Tupfen am Rand liegen die Stücke als Kranz
    case 'tupfen':
    case 'kranz':
      for (let i = 0; i < count; i++) {
        sampleOutline(edge, arcAtAngle(edge, winkel) + (i / count) * edge.length, s);
        lege(new THREE.Vector3(s.x, y, s.z));
      }
      break;
    case 'halbmond': {
      // a crescent hugging the edge, densest and largest in its middle
      const centre = arcAtAngle(edge, MITTE_HALBMOND + winkel);
      const span = Math.min(edge.length * 0.62, Math.max(edge.length * 0.42, (count * radius * 1.7) / 3));
      const rows = count > 12 ? 3 : count > 5 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const row = i % rows;
        const perRow = Math.ceil(count / rows);
        const t = perRow > 1 ? Math.floor(i / rows) / (perRow - 1) - 0.5 : 0;
        const fade = 1 - Math.abs(t) * 1.1;
        const inner = row * radius * 1.75 * (0.6 + 0.4 * Math.max(0.2, fade));
        const groesse = 0.76 + 0.34 * Math.max(0, fade) + (rng() - 0.5) * 0.12;
        const wahl = beste(7, radius * groesse, (k) => {
          const weit = 0.35 + k * 0.22;
          sampleOutline(edge, centre + t * span * (1 - row * 0.18) + (rng() - 0.5) * radius * weit * 1.6, s);
          const x = s.x - s.nx * inner + (rng() - 0.5) * radius * weit;
          const z = s.z - s.nz * inner + (rng() - 0.5) * radius * weit;
          return pointInOutline(top, x, z) ? { p: new THREE.Vector3(x, y, z) } : null;
        });
        if (wahl) lege(wahl.p, aufrecht(), groesse);
      }
      break;
    }
    case 'mitte': {
      // sunflower packing around the centre
      for (let i = 0; i < count; i++) {
        const r = radius * 1.28 * Math.sqrt(i);
        const a = i * 2.39996 + 0.6 + (winkel * Math.PI) / 180;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (pointInOutline(top, x, z)) lege(new THREE.Vector3(x, y, z), aufrecht(), 1 - Math.min(0.2, i * 0.008));
      }
      break;
    }
    case 'haufen': {
      // zwei Lagen: unten dicht an dicht, darüber in den Lücken aufgetürmt
      const untere = Math.ceil(count * 0.66);
      const innen = insetOutline(top, radius * 0.7);
      for (let i = 0; i < count; i++) {
        const zweite = i >= untere;
        const k = zweite ? i - untere : i;
        const r = radius * (zweite ? 1.12 : 1.16) * Math.sqrt(k + (zweite ? 0.15 : 0));
        const a = k * 2.39996 + (zweite ? 1.7 : 0.6);
        const p = new THREE.Vector3(Math.cos(a) * r, y + (zweite ? radius * 0.95 : 0), Math.sin(a) * r);
        if (!pointInOutline(innen, p.x, p.z)) continue;
        // außen nach außen geneigt, wie angelehnt
        const neig = zweite ? 0.5 : 0.42 * Math.min(1, r / (radius * 4));
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), -neig * (0.6 + rng() * 0.8));
        lege(p, q, 0.92 + rng() * 0.16);
      }
      break;
    }
    case 'flaeche':
    case 'verstreut': {
      const dicht = cfg.anordnung === 'flaeche';
      for (let i = 0; i < count; i++) {
        const wahl = beste(dicht ? 60 : 24, radius, () => aufDeckel(edge));
        if (!wahl || (!dicht && luft(wahl.p, radius) < -radius * 0.9)) continue;
        lege(wahl.p, aufrecht(), 0.87 + rng() * 0.26);
      }
      break;
    }
    case 'kaskade': {
      // Weg: ein Stück auf der Oberseite, dann über jede Kante, Wand und Stufe hinab
      type Strecke = { lang: number; ort: (d: number, quer: number) => { p: THREE.Vector3; n: THREE.Vector3 } };
      const weg: Strecke[] = [];
      const pt = emptySurfacePoint();
      const richtung = (i: number) => MITTE_KASKADE + winkel + (u.etagen.length - 1 - i) * 34;
      const punktOben = (e: TierSurface, hoehe: number, grad: number, von: number, bis: number): Strecke => ({
        lang: Math.abs(bis - von),
        ort: (d, quer) => {
          sampleOutline(e.outline, arcAtAngle(e.outline, grad) + quer, s);
          const ein = von + (bis > von ? d : -d);
          return { p: new THREE.Vector3(s.x - s.nx * ein, hoehe, s.z - s.nz * ein), n: new THREE.Vector3(s.nx * 0.25, 1, s.nz * 0.25).normalize() };
        },
      });
      for (let i = u.etagen.length - 1; i >= 0; i--) {
        const e = u.etagen[i];
        const grad = richtung(i);
        const stufe = i === u.etagen.length - 1 ? e.outline.radius * 0.62 : Math.max(radius, e.outline.radius - u.etagen[i + 1].outline.radius);
        weg.push(punktOben(e, e.topY + (i === u.etagen.length - 1 ? u.glasur : 0), grad, stufe, radius * 0.45));
        const wand = i === 0 ? e.sideHeight * 0.9 : e.sideHeight;
        weg.push({
          lang: wand,
          ort: (d, quer) => {
            e.at(arcAtAngle(e.outline, grad) + quer, e.sideHeight - d, radius * 0.08, pt);
            return { p: new THREE.Vector3(pt.x, pt.y, pt.z), n: new THREE.Vector3(pt.nx, 0.55, pt.nz).normalize() };
          },
        });
      }
      const gesamt = weg.reduce((t, w) => t + w.lang, 0);
      const laenge = Math.min(gesamt, 4 + count * radius * 1.15);
      for (let i = 0; i < count; i++) {
        const t = Math.pow((i + 0.4) / count, u.etagen.length > 1 ? 1 : 1.25);
        const groesse = (1.12 - 0.42 * t) * (0.9 + rng() * 0.2);
        const breit = radius * (2.3 - 1.7 * t) * Math.min(1.5, 0.6 + count * 0.035);
        const wahl = beste(14, radius * groesse, () => {
          let d = Math.min(gesamt, Math.max(0, (t + (rng() - 0.5) * 0.16) * laenge));
          for (const w of weg) {
            if (d <= w.lang || w === weg[weg.length - 1]) return w.ort(Math.min(d, w.lang), (rng() - 0.5) * 2 * breit);
            d -= w.lang;
          }
          return null;
        });
        if (!wahl) continue;
        lege(wahl.p, new THREE.Quaternion().setFromUnitVectors(OBEN, wahl.n), groesse);
      }
      break;
    }
    case 'rand': {
      const pt = emptySurfacePoint();
      const L = top.length;
      for (let i = 0; i < count; i++) {
        oberste.at(arcAtAngle(top, winkel) + (i / count) * L, oberste.sideHeight + oberste.filletArc * 0.5, 0.05 + (u.randDicke ?? 0), pt);
        const q = new THREE.Quaternion().setFromAxisAngle(OBEN, Math.atan2(pt.nx, pt.nz));
        lege(new THREE.Vector3(pt.x, pt.y + u.glasur * 0.5, pt.z), q);
      }
      break;
    }
    case 'mantel': {
      const e = u.etagen[0];
      const L = e.outline.length;
      for (let i = 0; i < count; i++) {
        sampleOutline(e.outline, (i / count) * L, s);
        const q = new THREE.Quaternion().setFromAxisAngle(OBEN, Math.atan2(s.nx, s.nz));
        lege(new THREE.Vector3(s.x + s.nx * radius * 0.8, e.y0, s.z + s.nz * radius * 0.8), q);
      }
      break;
    }
    case 'seite': {
      const pt = emptySurfacePoint();
      const flaechen = u.etagen.map((e) => e.outline.length * e.sideHeight);
      const summe = flaechen.reduce((a, b) => a + b, 0);
      for (let i = 0; i < count; i++) {
        const wahl = beste(26, radius, () => {
          let r = rng() * summe;
          const k = Math.max(0, flaechen.findIndex((f) => (r -= f) <= 0));
          const e = u.etagen[k];
          const frei = Math.min(radius * 0.7, e.sideHeight * 0.4);
          e.at(rng() * e.outline.length, frei + rng() * (e.sideHeight - 2 * frei), 0, pt);
          return { p: new THREE.Vector3(pt.x, pt.y, pt.z), n: new THREE.Vector3(pt.nx, pt.ny, pt.nz) };
        });
        if (!wahl) continue;
        // Herzen, Sterne, Figuren stehen aufrecht an der Wand, Blüten und Perlen schauen nach außen
        const q = eintrag.figur
          ? new THREE.Quaternion().setFromAxisAngle(OBEN, Math.atan2(wahl.n.x, wahl.n.z))
          : new THREE.Quaternion().setFromUnitVectors(OBEN, wahl.n);
        lege(wahl.p, q, 0.8 + rng() * 0.35);
      }
      break;
    }
    case 'fuss': {
      const o = u.etagen[0].outline;
      const mitte = arcAtAngle(o, MITTE_FUSS + winkel);
      for (let i = 0; i < count; i++) {
        sampleOutline(o, mitte + (i - (count - 1) / 2) * radius * 1.95, s);
        const weit = radius * (0.98 + 0.1 * rng());
        const q = new THREE.Quaternion().setFromAxisAngle(OBEN, Math.atan2(s.nx, s.nz));
        lege(new THREE.Vector3(s.x + s.nx * weit, u.platteY, s.z + s.nz * weit), q, 0.95 + rng() * 0.1);
      }
      break;
    }
    case 'frei': {
      const halbX = (edge.maxX - edge.minX) / 2;
      const halbZ = (edge.maxZ - edge.minZ) / 2;
      const q = new THREE.Quaternion().setFromAxisAngle(OBEN, (winkel * Math.PI) / 180);
      for (let i = 0; i < count; i++) {
        const r = radius * 1.6 * Math.sqrt(i);
        const a = i * 2.39996;
        const p = new THREE.Vector3((edge.minX + edge.maxX) / 2 + cfg.x * halbX + Math.cos(a) * r, y, (edge.minZ + edge.maxZ) / 2 + cfg.y * halbZ + Math.sin(a) * r);
        if (pointInOutline(top, p.x, p.z)) lege(p, q.clone());
      }
      break;
    }
  }
  return liste;
}

/** Builds one group of decorations and places it on the cake. */
export function buildToppers(cfg: TopperKonfig, eintrag: TopperEintrag, umgebung: Umgebung, rng: Rng): THREE.Group {
  const group = new THREE.Group();
  const builder = builders[eintrag.bau];
  if (!builder) return group;
  const farbe = eintrag.faerbbar ? cfg.farbe : eintrag.standardFarbe;
  const anDerWand = eintrag.figur && cfg.anordnung === 'seite';
  const gerichtet = eintrag.figur || cfg.anordnung === 'rand' || cfg.anordnung === 'frei';
  for (const platz of plaetze(cfg, eintrag, umgebung, rng)) {
    const holder = new THREE.Group();
    const piece = builder(farbe, rng);
    // Figuren schauen nach vorn, alles andere liegt zufällig gedreht
    const dreh = new THREE.Group();
    if (anDerWand) {
      // Rückseite an die Wand gerückt, in der Höhe mittig
      const b = new THREE.Box3().setFromObject(piece);
      piece.position.y -= (b.min.y + b.max.y) / 2;
      piece.position.z -= b.min.z + (b.max.z - b.min.z) * 0.25;
    } else if (!gerichtet) dreh.rotation.y = rng() * Math.PI * 2;
    else if (cfg.anzahl > 1 && cfg.anordnung !== 'rand') dreh.rotation.y = 0.25 + (rng() - 0.5) * 1.1;
    dreh.add(piece);
    holder.add(dreh);
    holder.position.copy(platz.p);
    holder.quaternion.copy(platz.q);
    holder.scale.setScalar(platz.s * cfg.groesse);
    group.add(holder);
  }
  return group;
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BorduereEintrag } from '../modell/typen';
import { decoMaterial } from './materials';
import { emptySample, sampleOutline } from './outline';
import { mulberry32, type Rng } from './random';
import { emptySurfacePoint, type TierSurface } from './tierSurface';

/** Eckpunktfarbe: In den Kerben der Creme fällt wenig Licht ein, sie werden dunkler und etwas wärmer. */
function kerbe(farbe: number[], hoch: number, tiefe: number): void {
  const d = tiefe * (1 - hoch);
  farbe.push(1 - d * 0.8, 1 - d, 1 - d * 1.1);
}

/** A piped star-tip dollop: wide ridged base tapering into a soft peak. Base sits on y = 0. */
export function makeDollop(radius: number, height: number, lobes = 7, twist = 0.9, rings = 14): THREE.BufferGeometry {
  const radial = lobes * 6;
  const position: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  for (let j = 0; j < rings; j++) {
    const t = j / rings;
    const body = 0.55 * Math.pow(1 - t, 1.8) + 0.45 * Math.sqrt(Math.max(0, 1 - t * t));
    const tuck = 0.86 + 0.14 * Math.min(1, t / 0.12);
    const r = radius * body * tuck;
    const amp = 0.2 * (1 - 0.6 * t);
    for (let i = 0; i < radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      // breite Rippen mit engen Kerben, wie sie eine Sterntülle zieht
      const c = Math.cos(lobes * (a + twist * t));
      const rippe = 1 - 2 * Math.pow((1 - c) / 2, 1.7);
      const rr = r * (1 + amp * rippe);
      kerbe(farbe, 0.5 + 0.5 * rippe, 0.3 * (1 - 0.6 * t) + 0.1 * (1 - Math.min(1, t / 0.15)));
      position.push(Math.cos(a) * rr, height * Math.pow(t, 0.92), Math.sin(a) * rr);
    }
  }
  const apex = position.length / 3;
  position.push(0, height, 0);
  kerbe(farbe, 1, 0);
  for (let j = 0; j < rings - 1; j++) {
    for (let i = 0; i < radial; i++) {
      const a = j * radial + i;
      const b = j * radial + ((i + 1) % radial);
      const c = a + radial;
      const d = b + radial;
      index.push(a, c, b, b, c, d);
    }
  }
  for (let i = 0; i < radial; i++) {
    const a = (rings - 1) * radial + i;
    const b = (rings - 1) * radial + ((i + 1) % radial);
    index.push(a, apex, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A piped shell: fat ridged head at +x, tail tapering towards -x, lying on y = 0.
 * Laid head-over-tail along the edge it forms the classic shell border.
 */
export function makeShell(size: number, lobes = 7): THREE.BufferGeometry {
  const length = size * 1.55;
  const rings = 18;
  const radial = lobes * 6;
  const position: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const head = Math.sin(Math.min(1, (t + 0.03) / 0.3) * Math.PI * 0.5);
    const tail = Math.pow(1 - t, 0.8);
    const r = size * 0.5 * head * tail + 0.001;
    const x = length * (0.5 - t);
    const cy = r * 0.85;
    for (let i = 0; i < radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      const c = Math.cos(lobes * a + t * 2.4);
      const rippe = 1 - 2 * Math.pow((1 - c) / 2, 1.7);
      const rr = r * (1 + 0.17 * rippe);
      kerbe(farbe, 0.5 + 0.5 * rippe, 0.3);
      position.push(x, Math.max(0, cy + Math.sin(a) * rr), Math.cos(a) * rr);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < radial; i++) {
      const a = j * radial + i;
      const b = j * radial + ((i + 1) % radial);
      const c = a + radial;
      const d = b + radial;
      index.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Gespritzte Rose: eine Spirale aus gerippter Creme, außen flach, in der Mitte leicht erhöht. */
function makeRosette(radius: number): THREE.BufferGeometry {
  const umlaeufe = 2.4;
  const n = 84;
  const radial = 10;
  const position: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n;
    const w = t * umlaeufe * Math.PI * 2;
    const bahn = radius * 0.7 * (1 - t * 0.98);
    const dick = radius * 0.36 * Math.min(1, (1 - t) * 8 + 0.12, t * 14 + 0.12);
    const hoch = radius * (0.24 + 0.34 * t);
    for (let i = 0; i < radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      const rippe = i % 2 ? -1 : 1;
      const rr = dick * (1 + 0.13 * rippe);
      const ab = bahn + Math.cos(a) * rr;
      kerbe(farbe, 0.5 + 0.5 * Math.sin(a), 0.42);
      position.push(Math.cos(w) * ab, Math.max(0, hoch + Math.sin(a) * rr), Math.sin(w) * ab);
      if (j < n) {
        const p = j * radial + i;
        const q = j * radial + ((i + 1) % radial);
        index.push(p, q, p + radial, q, q + radial, p + radial);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A tuft of piped grass strands. */
function makeGrassTuft(size: number, seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  const strands = 9;
  for (let i = 0; i < strands; i++) {
    const h = size * (0.6 + rng() * 0.6);
    const cone = new THREE.ConeGeometry(size * 0.085, h, 5, 1, true);
    cone.translate(0, h / 2, 0);
    const lean = 0.15 + rng() * 0.5;
    const dir = rng() * Math.PI * 2;
    cone.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean * Math.cos(dir), 0, lean * Math.sin(dir))));
    const r = Math.sqrt(rng()) * size * 0.32;
    const a = rng() * Math.PI * 2;
    cone.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
    parts.push(cone);
  }
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

export type BorderPlace = 'unten' | 'oben';

const eintragGross = (size: number) => size > 2;
const tupfenAbstand = (size: number) => size * (eintragGross(size) ? 1.15 : 0.93);
const obenEinzug = (surface: TierSurface, size: number) => -(surface.fillet + size * 0.42);

/** Plätze auf den Tupfen des oberen Rands, damit Früchte oder Kugeln genau darauf sitzen; null ohne Tupfen. */
export function tupfenPlaetze(surface: TierSurface, eintrag: BorduereEintrag): { hoehe: number; plaetze: Array<{ x: number; z: number }> } | null {
  if (eintrag.art !== 'tupfen') return null;
  const size = eintrag.groesse;
  const o = surface.outline;
  const count = Math.max(4, Math.round(o.length / tupfenAbstand(size)));
  const out = obenEinzug(surface, size);
  const s = emptySample();
  const plaetze = Array.from({ length: count }, (_, i) => {
    sampleOutline(o, (i / count) * o.length, s);
    return { x: s.x + s.nx * out, z: s.z + s.nz * out };
  });
  return { hoehe: size * (eintragGross(size) ? 0.33 : 0.4), plaetze };
}

/**
 * Piped border along the bottom or the top edge of a tier.
 * `lift` raises a top border (e.g. when glaze covers the top).
 */
export function buildBorder(
  surface: TierSurface,
  place: BorderPlace,
  eintrag: BorduereEintrag,
  farbe: string,
  rng: Rng,
  lift = 0,
): THREE.Object3D | null {
  if (eintrag.art === 'keine') return null;
  const size = eintrag.groesse;
  const o = surface.outline;
  const material = decoMaterial(farbe, { roughness: eintrag.art === 'perlen' ? 0.35 : 0.5, sheen: 0.2 });

  if (eintrag.art === 'band') {
    const mesh = new THREE.Mesh(buildRibbon(surface, place === 'unten' ? 0.05 : surface.sideHeight - size - 0.3, size), material);
    return mesh;
  }

  if (eintrag.art === 'welle') {
    // gespritzte Schnüre in weichen Bögen rund um die Wand
    const teile = [0.2, 0.5, 0.8].map((h, i) => makeSchnur(surface, h * surface.sideHeight, size * 0.5, 0.45, 5 + i, i * 1.7));
    const g = mergeGeometries(teile)!;
    teile.forEach((t) => t.dispose());
    return new THREE.Mesh(g, material);
  }

  let geometry: THREE.BufferGeometry;
  let spacing = size;
  let sink = 0;
  switch (eintrag.art) {
    case 'perlen':
      geometry = new THREE.SphereGeometry(size / 2, 20, 14);
      geometry.translate(0, size * 0.42, 0);
      spacing = size * 1.0;
      break;
    case 'tupfen':
      geometry = eintragGross(size) ? makeDollop(size / 2, size * 0.62, 8, 1.2, 20) : makeDollop(size / 2, size * 0.86);
      spacing = tupfenAbstand(size);
      break;
    case 'rosetten':
      geometry = makeRosette(size / 2);
      spacing = size * 0.98;
      break;
    case 'muscheln':
      geometry = makeShell(size);
      spacing = size * 0.92;
      break;
    case 'girlande':
      geometry = makeShell(size);
      break;
    case 'gras':
      geometry = makeGrassTuft(size, 5);
      spacing = size * 0.42;
      sink = 0.02;
      break;
    default:
      return null;
  }

  if (geometry.getAttribute('color')) material.vertexColors = true;
  if (eintrag.art === 'girlande') return buildSwags(surface, place, geometry, material, size, rng);

  const count = Math.max(4, Math.round(o.length / spacing));
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const s = emptySample();
  const m = new THREE.Matrix4();
  const basisX = new THREE.Vector3();
  const basisY = new THREE.Vector3(0, 1, 0);
  const basisZ = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const spin = new THREE.Quaternion();

  // where the pieces sit relative to the wall
  const out = place === 'unten' ? size * (eintrag.art === 'gras' ? 0.28 : 0.3) : obenEinzug(surface, size);
  const y = place === 'unten' ? surface.y0 : surface.topY + lift;

  for (let i = 0; i < count; i++) {
    sampleOutline(o, (i / count) * o.length, s);
    basisX.set(s.tx, 0, s.tz);
    basisZ.set(s.nx, 0, s.nz);
    m.makeBasis(basisX, basisY, basisZ);
    quat.setFromRotationMatrix(m);
    let k = 1;
    if (eintrag.art === 'gras') {
      spin.setFromAxisAngle(basisY, rng() * Math.PI * 2);
      quat.premultiply(spin);
      k = 0.8 + rng() * 0.45;
    } else if (eintrag.art === 'tupfen' || eintrag.art === 'rosetten') {
      // jeder Tupfen ist etwas anders gedreht, gelehnt und groß
      k = 0.93 + rng() * 0.13;
      spin.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.13, rng() * Math.PI * 2, (rng() - 0.5) * 0.13));
      quat.multiply(spin);
    } else if (eintrag.art === 'muscheln') {
      k = 0.95 + rng() * 0.1;
      spin.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.12, (rng() - 0.5) * 0.14, 0));
      quat.multiply(spin);
    }
    pos.set(s.x + s.nx * out, y - sink, s.z + s.nz * out);
    scale.set(k, k, k);
    m.compose(pos, quat, scale);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Gespritzte Schnur, die in Bögen um die Wand läuft. */
function makeSchnur(surface: TierSurface, hoehe: number, dicke: number, hub: number, boegen: number, versatz: number): THREE.BufferGeometry {
  const L = surface.outline.length;
  const pt = emptySurfacePoint();
  const punkte: THREE.Vector3[] = [];
  const n = 160;
  for (let i = 0; i < n; i++) {
    const p = hoehe + hub * Math.sin((i / n) * boegen * Math.PI * 2 + versatz);
    surface.at((i / n) * L, Math.min(surface.sideHeight, Math.max(0.2, p)), dicke * 0.25, pt);
    punkte.push(new THREE.Vector3(pt.x, pt.y, pt.z));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte, true), n * 3, dicke / 2, 8, true);
}

/** Vintage-Girlanden: Muscheln, die in durchhängenden Bögen an die Wand gespritzt sind, mit Tupfen an den Aufhängern. */
function buildSwags(surface: TierSurface, place: BorderPlace, muschel: THREE.BufferGeometry, material: THREE.Material, size: number, rng: Rng): THREE.Object3D {
  const group = new THREE.Group();
  const L = surface.outline.length;
  const boegen = Math.max(5, Math.round(L / 6.2));
  const hub = Math.min(2.4, surface.sideHeight * 0.26);
  const oben = place === 'oben' ? surface.sideHeight - 0.7 : surface.sideHeight * 0.45;
  const proBogen = Math.max(6, Math.round((L / boegen) * 1.45 / size));
  const mesh = new THREE.InstancedMesh(muschel, material, boegen * proBogen);
  const pt = emptySurfacePoint();
  const pt2 = emptySurfacePoint();
  const m = new THREE.Matrix4();
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  const lauf = (t: number) => oben - hub * 4 * t * (1 - t);
  for (let b = 0; b < boegen; b++) {
    for (let i = 0; i < proBogen; i++) {
      const t = (i + 0.5) / proBogen;
      surface.at(((b + t) / boegen) * L, lauf(t), 0, pt);
      surface.at(((b + t + 0.03) / boegen) * L, lauf(t + 0.03), 0, pt2);
      x.set(pt2.x - pt.x, pt2.y - pt.y, pt2.z - pt.z).normalize();
      y.set(pt.nx, pt.ny, pt.nz);
      z.crossVectors(x, y).normalize();
      const k = (0.72 + 0.4 * Math.sin(t * Math.PI)) * (0.96 + rng() * 0.08);
      m.makeBasis(x, y, z).scale(new THREE.Vector3(k, k, k)).setPosition(pt.x, pt.y, pt.z);
      mesh.setMatrixAt(b * proBogen + i, m);
    }
  }
  const stern = makeDollop(size * 0.62, size * 0.8, 7, 1.4, 12);
  const knoten = new THREE.InstancedMesh(stern, material, boegen);
  for (let b = 0; b < boegen; b++) {
    surface.at((b / boegen) * L, oben, 0, pt);
    y.set(pt.nx, pt.ny, pt.nz);
    x.set(pt.tx, 0, pt.tz);
    z.crossVectors(x, y).normalize();
    m.makeBasis(x, y, z).setPosition(pt.x, pt.y, pt.z);
    knoten.setMatrixAt(b, m);
  }
  group.add(mesh, knoten);
  return group;
}

/** Thin fondant ribbon wrapped around the wall, from profile height `from` upwards. */
export function buildRibbon(surface: TierSurface, from: number, height: number, thickness = 0.07): THREE.BufferGeometry {
  const o = surface.outline;
  const n = o.n;
  const rows: Array<{ p: number; off: number; ny: number }> = [
    { p: from, off: -0.01, ny: -1 },
    { p: from, off: thickness, ny: -0.4 },
    { p: from + height, off: thickness, ny: 0.4 },
    { p: from + height, off: -0.01, ny: 1 },
  ];
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const pt = emptySurfacePoint();
  rows.forEach((row, j) => {
    for (let i = 0; i <= n; i++) {
      surface.at((i % n) * o.step, row.p, row.off, pt);
      position.push(pt.x, pt.y, pt.z);
      const horizontal = Math.sqrt(Math.max(0, 1 - row.ny * row.ny));
      normal.push(pt.nx * horizontal, row.ny, pt.nz * horizontal);
      uv.push(i / n, j / (rows.length - 1));
    }
  });
  const cols = n + 1;
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * cols + i;
      index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

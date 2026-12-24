import * as THREE from 'three';
import { mulberry32 } from './random';
import { emptySample, sampleOutline, type Outline } from './outline';

export interface SurfacePoint {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  /** horizontal unit tangent along the wall */
  tx: number;
  tz: number;
}

/** Leichte Unregelmäßigkeit wie von Hand gestrichen: Wand und Deckel weichen um höchstens `staerke` cm ab. */
export interface Handarbeit {
  staerke: number;
  /** wellige, scharfe Oberkante (Creme) statt gleichmäßiger Rundung (Fondant) */
  kante: number;
  seed: number;
}

export function emptySurfacePoint(): SurfacePoint {
  return { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, tx: 1, tz: 0 };
}

/**
 * The visible skin of one tier: a vertical wall following the outline, a rounded top edge
 * (fillet) and a flat top. Points on it are addressed by
 *   s – arc length around the outline
 *   p – distance along the profile, measured upwards from the bottom edge
 * so decorations can be laid onto the wall and around the edge without knowing the shape.
 */
export class TierSurface {
  readonly fillet: number;
  readonly sideHeight: number;
  readonly filletArc: number;
  readonly profileLength: number;
  readonly topY: number;
  private readonly tmp = emptySample();
  private readonly wellen: Array<{ u: number; v: number; ph: number; a: number }> = [];

  constructor(
    readonly outline: Outline,
    readonly y0: number,
    readonly height: number,
    fillet: number,
    private readonly hand: Handarbeit | null = null,
  ) {
    this.fillet = Math.max(0.02, Math.min(fillet, height * 0.4, outline.radius * 0.25));
    this.sideHeight = height - this.fillet;
    this.filletArc = (this.fillet * Math.PI) / 2;
    this.profileLength = this.sideHeight + this.filletArc;
    this.topY = y0 + height;
    if (hand) {
      const rng = mulberry32(hand.seed * 131 + 7);
      for (const [wellenlaenge, a] of [[17, 0.45], [9, 0.3], [5, 0.17], [2.6, 0.08]]) {
        const runden = Math.max(1, Math.round(outline.length / wellenlaenge));
        this.wellen.push({ u: (runden * Math.PI * 2) / outline.length, v: (0.6 + rng() * 0.9) / wellenlaenge * 3, ph: rng() * 6.28, a });
      }
    }
  }

  get istHandarbeit(): boolean {
    return this.hand !== null;
  }

  /** Abweichung der Wand nach außen an der Stelle (s, p) */
  private abweichung(s: number, p: number): number {
    if (!this.hand) return 0;
    let d = 0;
    for (const w of this.wellen) d += w.a * Math.sin(s * w.u + p * w.v + w.ph);
    return d * this.hand.staerke;
  }

  /** Höhenversatz des Deckels, nach außen hin auslaufend in die Kante */
  deckel(x: number, z: number): number {
    if (!this.hand) return 0;
    let d = 0;
    this.wellen.forEach((w, i) => (d += w.a * Math.sin((x * Math.cos(i * 1.9) + z * Math.sin(i * 1.9)) * w.v * 1.6 + w.ph * 2)));
    return d * this.hand.staerke * 0.8;
  }

  /** Point at arc length `s`, profile position `p`, pushed `offset` along the surface normal. */
  at(s: number, p: number, offset: number, out: SurfacePoint): SurfacePoint {
    const o = sampleOutline(this.outline, s, this.tmp);
    let inset = 0;
    let y = p;
    let sin = 0;
    let cos = 1;
    if (p > this.sideHeight) {
      const a = Math.min((p - this.sideHeight) / this.fillet, Math.PI / 2);
      sin = Math.sin(a);
      cos = Math.cos(a);
      inset = this.fillet * (1 - cos);
      y = this.sideHeight + this.fillet * sin;
    } else if (p < 0) {
      y = 0;
    }
    out.nx = o.nx * cos;
    out.ny = sin;
    out.nz = o.nz * cos;
    let quer = offset;
    let hoch = 0;
    if (this.hand) {
      const d = this.abweichung(s, Math.min(p, this.sideHeight));
      quer += d * cos;
      hoch = sin * d * this.hand.kante;
    }
    out.x = o.x - o.nx * inset + o.nx * cos * quer;
    out.y = this.y0 + y + sin * offset + hoch;
    out.z = o.z - o.nz * inset + o.nz * cos * quer;
    out.tx = o.tx;
    out.tz = o.tz;
    return out;
  }
}

export type UvMode =
  /** texture repeats every `texSize` cm in both directions */
  | 'tile'
  /** v runs 0…1 over the wall height; edge and top use v > 1 (clamped) */
  | 'fit';

/** Triangulated wall + rounded edge + top of a tier. */
export function buildTierGeometry(surface: TierSurface, uvMode: UvMode, texSize: number, deckelGlatt = false): THREE.BufferGeometry {
  const o = surface.outline;
  const n = o.n;
  const filletSegments = 10;
  const wand = surface.istHandarbeit ? Math.max(4, Math.round(surface.sideHeight / 0.55)) : 1;
  const rows = wand + 1 + filletSegments;
  const cols = n + 1;
  const repeatU = Math.max(1, Math.round(o.length / texSize));
  // Deckel als Ringe zur Mitte hin, damit auch er leicht uneben sein kann
  const ringe = surface.istHandarbeit ? 14 : 1;

  const capStart = cols * rows;
  const vertexCount = capStart + n * ringe + 1;
  const position = new Float32Array(vertexCount * 3);
  const normal = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  const index: number[] = [];
  const pt = emptySurfacePoint();

  for (let j = 0; j < rows; j++) {
    const p = j <= wand ? (j / wand) * surface.sideHeight : surface.sideHeight + ((j - wand) / filletSegments) * surface.filletArc;
    for (let i = 0; i < cols; i++) {
      surface.at((i % n) * o.step, p, 0, pt);
      const k = j * cols + i;
      position[k * 3] = pt.x;
      position[k * 3 + 1] = pt.y;
      position[k * 3 + 2] = pt.z;
      normal[k * 3] = pt.nx;
      normal[k * 3 + 1] = pt.ny;
      normal[k * 3 + 2] = pt.nz;
      uv[k * 2] = (i / n) * repeatU;
      uv[k * 2 + 1] = uvMode === 'fit' ? p / surface.sideHeight : p / texSize;
    }
  }
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }

  const lastRow = (rows - 1) * cols;
  const deckelUv = (k: number) => {
    normal[k * 3 + 1] = 1;
    // gekämmt wird nur die Wand, oben bleibt die Creme glatt gestrichen
    if (deckelGlatt) return;
    uv[k * 2] = position[k * 3] / texSize;
    uv[k * 2 + 1] = uvMode === 'fit' ? 1.5 : position[k * 3 + 2] / texSize;
  };
  if (ringe === 1) {
    // flat top: triangulate the ring where the fillet ends
    const ring: THREE.Vector2[] = [];
    for (let i = 0; i < n; i++) {
      const k = capStart + i;
      for (let c = 0; c < 3; c++) position[k * 3 + c] = position[(lastRow + i) * 3 + c];
      deckelUv(k);
      ring.push(new THREE.Vector2(position[k * 3], position[k * 3 + 2]));
    }
    appendCap(ring, capStart, position, index);
  } else {
    let mx = 0;
    let mz = 0;
    for (let i = 0; i < n; i++) {
      mx += position[(lastRow + i) * 3] / n;
      mz += position[(lastRow + i) * 3 + 2] / n;
    }
    for (let r = 0; r <= ringe; r++) {
      const t = 1 - r / ringe;
      for (let i = 0; i < (r === ringe ? 1 : n); i++) {
        const k = capStart + r * n + i;
        const q = (lastRow + i) * 3;
        const x = mx + (position[q] - mx) * t;
        const z = mz + (position[q + 2] - mz) * t;
        const innen = Math.min(1, r / 2);
        position[k * 3] = x;
        position[k * 3 + 1] = position[q + 1] * (1 - innen) + (surface.topY + surface.deckel(x, z)) * innen;
        position[k * 3 + 2] = z;
        deckelUv(k);
        if (r === 0) continue;
        const a = k - n;
        if (r === ringe) for (let q2 = 0; q2 < n; q2++) index.push(capStart + (r - 1) * n + q2, k, capStart + (r - 1) * n + ((q2 + 1) % n));
        else {
          const a1 = a - i + ((i + 1) % n);
          index.push(a, k, a1, a1, k, k - i + ((i + 1) % n));
        }
      }
    }
  }

  // make sure the wall faces outwards
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  fixWinding(geometry);
  if (surface.istHandarbeit) {
    geometry.computeVertexNormals();
    // Naht der Wand und Übergang zum Deckel glätten
    const nn = geometry.getAttribute('normal');
    const paar = (a: number, b: number) => {
      const v = new THREE.Vector3(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize();
      nn.setXYZ(a, v.x, v.y, v.z);
      nn.setXYZ(b, v.x, v.y, v.z);
    };
    for (let j = 0; j < rows; j++) paar(j * cols, j * cols + n);
    for (let i = 0; i < n; i++) paar(lastRow + i, capStart + i);
    nn.setXYZ(lastRow + n, nn.getX(lastRow), nn.getY(lastRow), nn.getZ(lastRow));
  }
  return geometry;
}

/** Adds upward-facing triangles for a closed ring of existing vertices starting at `first`. */
export function appendCap(ring: THREE.Vector2[], first: number, position: ArrayLike<number>, index: number[]): void {
  const faces = THREE.ShapeUtils.triangulateShape(ring, []);
  for (const [a, b, c] of faces) {
    const ia = first + a;
    const ib = first + b;
    const ic = first + c;
    // y component of the face normal decides the winding
    const ux = position[ib * 3] - position[ia * 3];
    const uz = position[ib * 3 + 2] - position[ia * 3 + 2];
    const vx = position[ic * 3] - position[ia * 3];
    const vz = position[ic * 3 + 2] - position[ia * 3 + 2];
    const ny = uz * vx - ux * vz;
    if (ny >= 0) index.push(ia, ib, ic);
    else index.push(ia, ic, ib);
  }
}

/** Flips every triangle whose geometric normal disagrees with its vertex normals. */
export function fixWinding(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const idx = geometry.getIndex();
  if (!idx) return;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const face = new THREE.Vector3();
  const avg = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const array = idx.array as Uint16Array | Uint32Array;
  for (let i = 0; i < array.length; i += 3) {
    const ia = array[i];
    const ib = array[i + 1];
    const ic = array[i + 2];
    a.fromBufferAttribute(pos, ia);
    b.fromBufferAttribute(pos, ib);
    c.fromBufferAttribute(pos, ic);
    face.subVectors(b, a).cross(tmp.subVectors(c, a));
    avg.fromBufferAttribute(nor, ia).add(tmp.fromBufferAttribute(nor, ib)).add(tmp.fromBufferAttribute(nor, ic));
    if (face.dot(avg) < 0) {
      array[i + 1] = ic;
      array[i + 2] = ib;
    }
  }
  idx.needsUpdate = true;
}

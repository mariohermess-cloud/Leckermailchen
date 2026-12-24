import * as THREE from 'three';
import { mulberry32 } from './random';

/**
 * Procedural textures. Everything is generated in the browser, so the project needs no
 * image assets and every surface can be recoloured freely.
 */

const cache = new Map<string, THREE.Texture>();

function cached<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = cache.get(key) as T | undefined;
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Tileable value noise: `cellsX` × `cellsY` lattice, result in 0…1. */
function valueNoise(w: number, h: number, cellsX: number, cellsY: number, seed: number): Float32Array {
  const rng = mulberry32(seed);
  const lattice = new Float32Array(cellsX * cellsY);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const gy = (y / h) * cellsY;
    const y0 = Math.floor(gy) % cellsY;
    const y1 = (y0 + 1) % cellsY;
    const fy = smooth(gy - Math.floor(gy));
    for (let x = 0; x < w; x++) {
      const gx = (x / w) * cellsX;
      const x0 = Math.floor(gx) % cellsX;
      const x1 = (x0 + 1) % cellsX;
      const fx = smooth(gx - Math.floor(gx));
      const a = lattice[y0 * cellsX + x0];
      const b = lattice[y0 * cellsX + x1];
      const c = lattice[y1 * cellsX + x0];
      const d = lattice[y1 * cellsX + x1];
      out[y * w + x] = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
  }
  return out;
}

function fbm(w: number, h: number, octaves: Array<[number, number, number]>, seed: number): Float32Array {
  const out = new Float32Array(w * h);
  let total = 0;
  octaves.forEach(([cx, cy, weight], i) => {
    const layer = valueNoise(w, h, cx, cy, seed + i * 101);
    for (let k = 0; k < out.length; k++) out[k] += layer[k] * weight;
    total += weight;
  });
  for (let k = 0; k < out.length; k++) out[k] /= total;
  return out;
}

/** Converts a tileable height field into a tangent-space normal map. */
function normalMapFromHeight(height: Float32Array, w: number, h: number, strength: number): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = ((y + h - 1) % h) * w;
    const yp = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const xm = (x + w - 1) % w;
      const xp = (x + 1) % w;
      const dx = (height[y * w + xp] - height[y * w + xm]) * strength;
      const dy = (height[yp + x] - height[ym + x]) * strength;
      const l = Math.hypot(dx, dy, 1);
      const k = (y * w + x) * 4;
      data[k] = (-dx / l) * 127.5 + 127.5;
      data[k + 1] = (-dy / l) * 127.5 + 127.5;
      data[k + 2] = (1 / l) * 127.5 + 127.5;
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Fine horizontal spatula streaks of smoothed buttercream. */
export function buttercreamNormal(): THREE.Texture {
  return cached('buttercream', () => {
    const s = 512;
    const streaks = fbm(s, s, [[3, 40, 0.5], [5, 90, 0.3], [9, 170, 0.2]], 11);
    const grain = fbm(s, s, [[48, 48, 0.6], [110, 110, 0.4]], 23);
    const h = new Float32Array(s * s);
    for (let i = 0; i < h.length; i++) h[i] = streaks[i] * 0.75 + grain[i] * 0.25;
    return normalMapFromHeight(h, s, s, 5.5);
  });
}

/** Rustikal gespachtelt: übereinanderliegende Striche der Palette mit aufgeworfenen Rändern. */
export function spachtelNormal(): THREE.Texture {
  return cached('spachtel', () => {
    const s = 512;
    const rng = mulberry32(303);
    const h = fbm(s, s, [[4, 14, 0.7], [8, 40, 0.3]], 71);
    for (let i = 0; i < h.length; i++) h[i] *= 0.5;
    const rillen = fbm(s, s, [[2, 120, 0.6], [4, 220, 0.4]], 87);
    for (let n = 0; n < 170; n++) {
      const cx = rng() * s;
      const cy = rng() * s;
      const lang = s * (0.12 + rng() * 0.26);
      const breit = s * (0.016 + rng() * 0.032);
      const kipp = (rng() - 0.5) * 0.36;
      const neigung = (rng() - 0.35) * 0.5;
      const basis = 0.22 + rng() * 0.25;
      const steigung = (rng() - 0.5) * 0.25;
      for (let dx = -Math.ceil(lang); dx <= lang; dx++) {
        const u = dx / lang;
        const mitte = cy + dx * kipp * 0.35 + Math.sin(u * 2.5 + n) * 3;
        const hb = breit * Math.sqrt(1 - u * u * 0.96) * (1 + 0.12 * Math.sin(u * 9 + n));
        for (let dy = -Math.ceil(hb * 1.35); dy <= hb * 1.35; dy++) {
          const v = dy / hb;
          const x = ((Math.round(cx + dx) % s) + s) % s;
          const y = ((Math.round(mitte + dy) % s) + s) % s;
          const k = y * s + x;
          const deck = 1 - smoothstep(0.92, 1.3, Math.abs(v));
          const ziel = basis + neigung * v * 0.4 + steigung * u + rillen[k] * 0.09 + 0.17 * Math.exp(-(((Math.abs(v) - 0.98) / 0.13) ** 2)) * (v > 0 ? 1 : 0.35);
          h[k] = h[k] * (1 - deck) + ziel * deck;
        }
      }
    }
    return normalMapFromHeight(h, s, s, 5);
  });
}

/** Regular grooves left by a decorating comb. */
export function combedNormal(): THREE.Texture {
  return cached('combed', () => {
    const s = 512;
    const wobble = fbm(s, s, [[4, 6, 1]], 5);
    const h = new Float32Array(s * s);
    const grooves = 14;
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const v = y / s + (wobble[y * s + x] - 0.5) * 0.004;
        h[y * s + x] = 0.5 + 0.5 * Math.cos(v * grooves * Math.PI * 2);
      }
    }
    return normalMapFromHeight(h, s, s, 16);
  });
}

/** Very soft large-scale waviness so fondant does not look like plastic. */
export function fondantNormal(): THREE.Texture {
  return cached('fondant', () => {
    const s = 256;
    const h = fbm(s, s, [[5, 5, 0.66], [11, 11, 0.24], [90, 90, 0.1]], 31);
    return normalMapFromHeight(h, s, s, 3.2);
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  // work in display (sRGB) space for painting
  c.convertLinearToSRGB();
  return [c.r * 255, c.g * 255, c.b * 255];
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));

export interface NakedTextures {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
}

/**
 * Wall of a (semi-)naked cake: sponge layers with filling in between, thinly scraped cream on top.
 * u tiles around the cake, v = 0 is the bottom of the wall, v ≥ 1 is pure cream (edge and top).
 */
export function nakedTextures(creamHex: string, darkSponge: boolean): NakedTextures {
  const key = `naked:${creamHex}:${darkSponge}`;
  const map = cached(key, () => {
    const w = 1024;
    const h = 512;
    const cream = hexToRgb(creamHex);
    const sponge: [number, number, number] = darkSponge ? [74, 44, 28] : [226, 178, 104];
    const crust: [number, number, number] = darkSponge ? [48, 27, 17] : [176, 118, 58];
    const smear = fbm(w, h, [[5, 22, 0.45], [9, 46, 0.3], [20, 90, 0.25]], 3);
    const patches = fbm(w, h, [[6, 4, 0.6], [14, 9, 0.4]], 17);
    const pores = fbm(w, h, [[150, 80, 0.6], [280, 150, 0.4]], 41);
    const wave = fbm(w, 1, [[7, 1, 0.6], [17, 1, 0.4]], 59);

    const layers = 3;
    const gap = 0.05;
    const data = new Uint8ClampedArray(w * h * 4);
    const bump = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      const v = 1 - y / (h - 1);
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const vv = v + (wave[x] - 0.5) * 0.02;
        // position inside the stack of sponge layers
        const t = vv * layers;
        const inLayer = t - Math.floor(t);
        const edge = Math.min(inLayer, 1 - inLayer) / (gap * layers * 0.5);
        const isFilling = edge < 1 && vv > gap && vv < 1 - gap * 0.5;
        const crustAmount = 1 - smoothstep(1, 2.6, edge);
        const pore = smoothstep(0.62, 0.8, pores[i]);

        let r = mix(sponge[0], crust[0], crustAmount * 0.8);
        let g = mix(sponge[1], crust[1], crustAmount * 0.8);
        let b = mix(sponge[2], crust[2], crustAmount * 0.8);
        r *= 1 - pore * 0.22;
        g *= 1 - pore * 0.25;
        b *= 1 - pore * 0.3;

        // cream coverage: always at the layer seams, the top edge and the very bottom; streaky in between
        let cover = smoothstep(0.38, 0.62, smear[i] * 0.6 + patches[i] * 0.55);
        if (isFilling) cover = Math.max(cover, 0.94);
        cover = Math.max(cover, smoothstep(0.9, 0.97, vv));
        cover = Math.max(cover, 1 - smoothstep(0.0, 0.035, vv));
        const veil = 0.3; // thin film that is left everywhere after scraping
        const a = veil + (1 - veil) * cover;

        const k = i * 4;
        data[k] = mix(r, cream[0], a);
        data[k + 1] = mix(g, cream[1], a);
        data[k + 2] = mix(b, cream[2], a);
        data[k + 3] = 255;
        const bh = cover * 200 + (1 - cover) * (60 - pore * 60);
        bump[k] = bump[k + 1] = bump[k + 2] = bh;
        bump[k + 3] = 255;
      }
    }
    const tex = canvasTexture(w, h, data, true);
    tex.userData.bump = canvasTexture(w, h, bump, false);
    return tex;
  });
  return { map, bumpMap: map.userData.bump as THREE.Texture };
}

function canvasTexture(w: number, h: number, data: Uint8ClampedArray, color: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type FarbSpiel = 'verlauf' | 'aquarell' | 'marmor';

/** Zweifarbige Oberflächen: Farbverlauf von unten nach oben, Aquarell-Buttercreme und marmorierter Fondant. */
export function farbSpiel(art: FarbSpiel, hex: string, hex2: string): THREE.Texture {
  const key = `spiel:${art}:${hex}:${hex2}`;
  const alte = [...cache.keys()].filter((k) => k.startsWith('spiel:') && k !== key);
  if (alte.length > 12) {
    cache.get(alte[0])!.dispose();
    cache.delete(alte[0]);
  }
  return cached(key, () => {
    const s = 512;
    const a = hexToRgb(hex);
    const b = hexToRgb(hex2);
    const data = new Uint8ClampedArray(s * s * 4);
    const wisch = fbm(s, s, art === 'marmor' ? [[3, 3, 0.5], [7, 7, 0.3], [15, 15, 0.2]] : [[3, 16, 0.5], [6, 40, 0.3], [11, 100, 0.2]], 211);
    const wolke = fbm(s, s, [[4, 4, 0.6], [9, 9, 0.4]], 97);
    for (let y = 0; y < s; y++) {
      const v = 1 - y / (s - 1);
      for (let x = 0; x < s; x++) {
        const i = y * s + x;
        let t: number;
        if (art === 'verlauf') t = 1 - smoothstep(0.02, 0.86, v + (wisch[i] - 0.5) * 0.34 + (wolke[i] - 0.5) * 0.12);
        else if (art === 'aquarell') {
          const band = Math.exp(-(((v - 0.42 + (wolke[i] - 0.5) * 0.55) / 0.23) ** 2));
          t = Math.min(1, band * (0.55 + wisch[i] * 0.9)) * 0.92 + 0.35 * smoothstep(0.55, 0.75, wisch[i]) * (1 - smoothstep(0.6, 0.95, v));
          t *= 1 - smoothstep(0.88, 1, v);
        } else {
          // Adern: verzerrte Höhenlinien, dazu weiche Schleier
          const w = wolke[((y + Math.round(wisch[i] * 90)) % s) * s + ((x + Math.round(wisch[i] * 140)) % s)];
          const ader = Math.abs(((wisch[i] * 1.2 + w * 1.6) * 1.5) % 1 - 0.5) * 2;
          t = 0.75 * smoothstep(0.86, 1, ader) * smoothstep(0.35, 0.6, w) + 0.42 * smoothstep(0.42, 0.68, w);
        }
        t = Math.min(1, Math.max(0, t));
        for (let c = 0; c < 3; c++) data[i * 4 + c] = mix(a[c], b[c], t);
        data[i * 4 + 3] = 255;
      }
    }
    const tex = canvasTexture(s, s, data, true);
    if (art === 'marmor') tex.wrapT = THREE.RepeatWrapping;
    return tex;
  });
}

/** Feine Prägung der goldenen Tortenplatte. */
export function praegung(): THREE.Texture {
  return cached('praegung', () => {
    const s = 256;
    const h = fbm(s, s, [[40, 40, 0.35], [70, 70, 0.3], [6, 6, 0.35]], 401);
    return normalMapFromHeight(h, s, s, 3.4);
  });
}

/** Wood grain for the serving board. */
export function woodTexture(): THREE.Texture {
  return cached('wood', () => {
    const w = 512;
    const h = 512;
    const grain = fbm(w, h, [[2, 30, 0.5], [4, 70, 0.3], [9, 160, 0.2]], 77);
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const g = grain[i];
      const ring = 0.5 + 0.5 * Math.sin(g * 40);
      const t = g * 0.6 + ring * 0.4;
      data[i * 4] = mix(150, 205, t);
      data[i * 4 + 1] = mix(104, 160, t);
      data[i * 4 + 2] = mix(62, 108, t);
      data[i * 4 + 3] = 255;
    }
    const tex = canvasTexture(w, h, data, true);
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  });
}

export function disposeTextureCache(): void {
  cache.forEach((t) => {
    (t.userData.bump as THREE.Texture | undefined)?.dispose();
    t.dispose();
  });
  cache.clear();
}

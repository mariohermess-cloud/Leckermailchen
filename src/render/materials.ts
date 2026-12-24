import * as THREE from 'three';
import { istMetallic } from '../archiv/farben';
import type { UeberzugEintrag } from '../modell/typen';
import { buttercreamNormal, combedNormal, farbSpiel, fondantNormal, nakedTextures, spachtelNormal } from './textures';
import type { UvMode } from './tierSurface';

export interface CoatingLook {
  material: THREE.MeshPhysicalMaterial;
  uvMode: UvMode;
  /** size of one texture tile in cm */
  texSize: number;
}

const angepasst = new Map<THREE.Texture, THREE.Texture>();
/** Relief für Wände, deren Bild einmal um den Kuchen und einmal über die Höhe läuft. */
function reliefFuerWand(t: THREE.Texture): THREE.Texture {
  let k = angepasst.get(t);
  if (!k) {
    k = t.clone();
    k.repeat.set(2, 0.6);
    k.needsUpdate = true;
    angepasst.set(t, k);
  }
  return k;
}

/** Material for the skin of a tier, derived from the archive entry and the chosen colour. */
export function coatingMaterial(ueberzug: UeberzugEintrag, hex: string, hex2 = '#f2a8c0'): CoatingLook {
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: ueberzug.rauheit,
    metalness: 0,
    clearcoat: ueberzug.glanz,
    clearcoatRoughness: 0.12,
    sheen: ueberzug.samt,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.6),
  });
  let uvMode: UvMode = 'tile';
  let texSize = 18;

  switch (ueberzug.textur) {
    case 'buttercreme':
      material.normalMap = buttercreamNormal();
      material.normalScale = new THREE.Vector2(0.32, 0.32);
      texSize = 16;
      break;
    case 'rustikal':
      material.normalMap = spachtelNormal();
      material.normalScale = new THREE.Vector2(0.85, 0.85);
      texSize = 17;
      break;
    case 'gekaemmt':
      material.normalMap = combedNormal();
      material.normalScale = new THREE.Vector2(0.9, 0.9);
      texSize = 9;
      break;
    case 'naked': {
      const luminance = new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l;
      const tex = nakedTextures(hex, luminance < 0.35);
      material.color.set('#ffffff');
      material.map = tex.map;
      material.bumpMap = tex.bumpMap;
      material.bumpScale = 1.4;
      uvMode = 'fit';
      texSize = 34;
      break;
    }
    case 'glatt':
      material.normalMap = fondantNormal();
      material.normalScale = new THREE.Vector2(0.2, 0.2);
      texSize = 22;
      break;
  }
  if (ueberzug.farbspiel) {
    material.color.set('#ffffff');
    material.sheenColor.set('#ffffff');
    material.map = farbSpiel(ueberzug.farbspiel, hex, hex2);
    if (ueberzug.farbspiel !== 'marmor') {
      // Farbe folgt der Wandhöhe, das Relief wiederholt sich wie gewohnt
      uvMode = 'fit';
      texSize = 34;
      if (material.normalMap) material.normalMap = reliefFuerWand(material.normalMap);
    }
  }
  return { material, uvMode, texSize };
}

export interface DecoOptions {
  roughness?: number;
  clearcoat?: number;
  sheen?: number;
}

/**
 * Material for decorations (borders, symbols, lettering, toppers).
 * Palette colours flagged as metallic (gold, silver …) automatically get a metal look.
 */
export function decoMaterial(hex: string, options: DecoOptions = {}): THREE.MeshPhysicalMaterial {
  if (istMetallic(hex)) {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hex),
      metalness: 1,
      envMapIntensity: 3,
      roughness: 0.3,
      clearcoat: 0.3,
      clearcoatRoughness: 0.2,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    metalness: 0,
    roughness: options.roughness ?? 0.55,
    clearcoat: options.clearcoat ?? 0,
    clearcoatRoughness: 0.15,
    sheen: options.sheen ?? 0.25,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.6),
  });
}

/** Glossy ganache / glaze used for drips. */
export function dripMaterial(hex: string): THREE.MeshPhysicalMaterial {
  if (istMetallic(hex)) return decoMaterial(hex);
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: 0.2,
    metalness: 0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });
}

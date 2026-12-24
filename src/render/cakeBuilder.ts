import * as THREE from 'three';
import { archiv, finde } from '../archiv';
import type { BedienZiel, KuchenKonfig } from '../modell/typen';
import { buildBoard } from './board';
import { buildDrip, DRIP_THICKNESS } from './drip';
import { buildLettering, loadFont } from './lettering';
import type { MassDaten } from './masse';
import { coatingMaterial, dripMaterial } from './materials';
import { buildMotif, type TopArea } from './motifs';
import { makeOutline, scaleOutline, type Outline } from './outline';
import { buildPhotoTopper, buildSideBand } from './photoTopper';
import { buildBorder, tupfenPlaetze } from './piping';
import { mulberry32 } from './random';
import { buildSprinkles } from './sprinkles';
import { buildTierGeometry, TierSurface } from './tierSurface';
import { buildToppers, type Umgebung } from './toppers';

export interface CakeBuild {
  group: THREE.Group;
  /** for camera framing */
  radius: number;
  height: number;
  /** vertical centre of the cake itself */
  centreY: number;
  /** Maße der Schriftzüge (nach uid) für die Maßpfeile */
  masse: Map<string, MassDaten>;
  /** Etagen von unten nach oben, `lift` = Dicke der Glasur darauf */
  etagen: Array<{ surface: TierSurface; lift: number }>;
}

const unitOutlines = new Map<string, Outline>();

function unitOutline(formId: string): Outline {
  let o = unitOutlines.get(formId);
  if (!o) {
    o = makeOutline(finde(archiv.formen, formId).umriss(), 360);
    unitOutlines.set(formId, o);
  }
  return o;
}

/**
 * Turns a configuration into a 3D model. Pure function of the configuration (plus the seed in
 * it), apart from assets that load asynchronously (fonts, uploaded photo): when one of those
 * becomes available `requestRebuild` is called.
 */
/** Marks an object so a click in the preview jumps to the matching control. */
function ziel<T extends THREE.Object3D>(objekt: T, z: BedienZiel): T {
  objekt.userData.ziel = z;
  return objekt;
}

/** Tier surfaces of a configuration without building any meshes (for print files). */
export function tierSurfaces(cfg: KuchenKonfig): TierSurface[] {
  const unit = unitOutline(cfg.form);
  let y = 0;
  return cfg.etagen.map((etage) => {
    const surface = new TierSurface(scaleOutline(unit, etage.durchmesser / 2), y, etage.hoehe, finde(archiv.ueberzuege, etage.ueberzug).kante);
    y += etage.hoehe;
    return surface;
  });
}

export function buildCake(cfg: KuchenKonfig, requestRebuild: () => void): CakeBuild {
  const group = new THREE.Group();
  const unit = unitOutline(cfg.form);

  const bottomOutline = scaleOutline(unit, cfg.etagen[0].durchmesser / 2);
  // steht Deko vor der Torte, wird die Platte passend größer
  const vorgelagert = Math.max(0, ...cfg.topper.filter((t) => t.anordnung === 'fuss').map((t) => finde(archiv.topper, t.typ).radius * t.groesse * 2.1 + 0.3));
  const board = buildBoard(finde(archiv.platten, cfg.platte.typ), bottomOutline, vorgelagert);
  ziel(board.object, { abschnitt: 'platte', text: 'Tortenplatte' });
  group.add(board.object);

  let y = board.topY;
  const surfaces: TierSurface[] = [];
  const lifts: number[] = [];

  cfg.etagen.forEach((etage, i) => {
    const rng = mulberry32(cfg.seed * 7919 + i * 104729 + 13);
    const outline = i === 0 ? bottomOutline : scaleOutline(unit, etage.durchmesser / 2);
    const ueberzug = finde(archiv.ueberzuege, etage.ueberzug);
    const creme = ueberzug.textur !== 'glatt';
    const hand = { staerke: ueberzug.textur === 'rustikal' ? 0.16 : creme ? 0.085 : 0.075, kante: creme ? 0.8 : 0.3, seed: cfg.seed * 13 + i };
    const surface = new TierSurface(outline, y, etage.hoehe, ueberzug.kante, hand);
    surfaces.push(surface);

    const look = coatingMaterial(ueberzug, etage.farbe, etage.farbe2);
    const name = cfg.etagen.length > 1 ? `Etage ${i + 1}: ` : '';
    group.add(ziel(new THREE.Mesh(buildTierGeometry(surface, look.uvMode, look.texSize, ueberzug.textur === 'gekaemmt'), look.material), { abschnitt: 'ueberzug', etage: i, text: `${name}Überzug, Farbe, Teig & Füllung` }));

    const lift = etage.drip.aktiv && etage.drip.deckel !== false ? DRIP_THICKNESS : 0;
    lifts.push(lift);
    if (etage.drip.aktiv) {
      group.add(ziel(new THREE.Mesh(buildDrip(surface, etage.drip, rng), dripMaterial(etage.drip.farbe)), { abschnitt: 'rand', etage: i, anker: 'drip', text: `${name}Drip` }));
    }

    const band = buildSideBand(cfg.aufleger, finde(archiv.auflegerMotive, cfg.aufleger.motiv), surface, requestRebuild);
    if (band) group.add(ziel(band, { abschnitt: 'aufleger', anker: 'band', text: 'Seitenband (essbarer Druck)' }));

    const unten = buildBorder(surface, 'unten', finde(archiv.bordueren, etage.borduereUnten.typ), etage.borduereUnten.farbe, rng);
    if (unten) group.add(ziel(unten, { abschnitt: 'rand', etage: i, anker: 'borduereUnten', text: `${name}Bordüre unten` }));
    const oben = buildBorder(surface, 'oben', finde(archiv.bordueren, etage.borduereOben.typ), etage.borduereOben.farbe, rng, lift);
    if (oben) group.add(ziel(oben, { abschnitt: 'rand', etage: i, anker: 'borduereOben', text: `${name}Bordüre oben` }));

    y += etage.hoehe;
  });

  const topSurface = surfaces[surfaces.length - 1];
  const topLift = lifts[lifts.length - 1];
  const top: TopArea = { outline: topSurface.outline, y: topSurface.topY + topLift };
  const rng = mulberry32(cfg.seed * 15485863 + 101);

  const photo = buildPhotoTopper(cfg.aufleger, finde(archiv.auflegerMotive, cfg.aufleger.motiv), top, topSurface.fillet, requestRebuild);
  if (photo) group.add(ziel(photo, { abschnitt: 'aufleger', text: 'Essbarer Druck (Motiv)' }));

  const sprinkles = buildSprinkles(
    topSurface,
    surfaces[0],
    cfg.streusel,
    finde(archiv.streusel, cfg.streusel.typ),
    finde(archiv.streuselPaletten, cfg.streusel.palette),
    rng,
    topLift,
  );
  if (sprinkles) group.add(ziel(sprinkles, { abschnitt: 'deko', anker: 'streusel', text: 'Streusel' }));

  const obereEtage = cfg.etagen[surfaces.length - 1];
  const randOben = finde(archiv.bordueren, obereEtage.borduereOben.typ);
  const tupfen = tupfenPlaetze(topSurface, randOben);
  const umgebung: Umgebung = { etagen: surfaces, glasur: topLift, platteY: board.topY, tupfen, randDicke: ['keine', 'band', 'welle', 'girlande'].includes(randOben.art) ? 0 : randOben.groesse * 0.3, belegt: [] };
  for (const t of cfg.topper) {
    const eintrag = finde(archiv.topper, t.typ);
    group.add(ziel(buildToppers(t, eintrag, umgebung, rng), { abschnitt: 'deko', anker: t.uid, text: `Deko: ${eintrag.name}` }));
  }

  for (const s of cfg.symbole) {
    const surface = surfaces[Math.min(s.etage, surfaces.length - 1)];
    const eintrag = finde(archiv.symbole, s.symbol);
    group.add(ziel(buildMotif(s, eintrag, surface, top), { abschnitt: 'motive', anker: s.uid, text: `Motiv: ${eintrag.name}` }));
  }

  const masse = new Map<string, MassDaten>();
  for (const s of cfg.schrift) {
    const eintrag = finde(archiv.schriften, s.schrift);
    const surface = surfaces[Math.min(s.etage, surfaces.length - 1)];
    const result = buildLettering(s, eintrag, finde(archiv.schilder, s.schild), surface, top);
    group.add(ziel(result.group, { abschnitt: 'schrift', anker: s.uid, text: `Schrift: „${s.text}“` }));
    if (result.masse) masse.set(s.uid, result.masse);
    if (!result.ready) loadFont(eintrag).then(requestRebuild, () => undefined);
  }

  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const quiet = mesh.userData.noShadow === true;
    mesh.castShadow = !quiet;
    mesh.receiveShadow = true;
  });

  // tall decorations (candles, toppers on sticks) are included via a generous allowance
  const cakeHeight = y - board.topY;
  return {
    group,
    radius: Math.max(board.radius, bottomOutline.radius),
    height: y + 4,
    centreY: board.topY + cakeHeight / 2,
    masse,
    etagen: surfaces.map((surface, i) => ({ surface, lift: lifts[i] })),
  };
}

/** Frees GPU resources of a built cake (shared procedural textures and cached geometries stay). */
export function disposeCake(group: THREE.Group): void {
  group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.userData.shared) mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => material.dispose());
  });
}

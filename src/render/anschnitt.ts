import * as THREE from 'three';
import { archiv } from '../archiv';
import type { BedienZiel, KuchenKonfig } from '../modell/typen';
import type { CakeBuild } from './cakeBuilder';
import { arcAtAngle, emptySample, sampleOutline } from './outline';
import { mulberry32 } from './random';

/**
 * Anschnitt: nimmt ein Tortenstück heraus und zeigt Teig und Füllung.
 * Die Hülle der Torte wird über Schnittebenen geöffnet, die Schnittflächen bekommen eine
 * gezeichnete Textur mit Böden und Cremeschichten.
 */

export interface SchichtFarben {
  teig: string;
  /** null = ohne Füllung */
  fuellung: string | null;
  /** zweite Creme (z. B. Fruchtcreme) für jede zweite Schicht */
  fuellung2?: string;
  huelle: string;
  glasur?: string;
}

/** Farben der Teig- und Füllungsrezepte im Anschnitt; unbekannte Rezepte bekommen helle Vanilletöne. */
export const TEIG_FARBEN: Record<string, string> = { ruehrteig: '#ecc983', biskuit: '#f3dc9f', schokoteig: '#5a3420', nussteig: '#c39a68' };
export const FUELLUNG_FARBEN: Record<string, string> = {
  fuellungButtercreme: '#fbf1d8',
  fuellungSahneErdbeer: '#f6c3c8',
  fuellungMascarpone: '#fdf8ec',
  fuellungGanache: '#4a281a',
  fuellungHimbeer: '#e58ba2',
};

const mische = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** Krumige Struktur eines Bodens in ein Rechteck zeichnen. */
export function zeichneKrume(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, farbe: string, seed: number, dichte = 1): void {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = farbe;
  ctx.fillRect(x, y, w, h);
  const dunkel = mische(farbe, '#6b3a12', 0.42);
  const hell = mische(farbe, '#ffffff', 0.4);
  const anzahl = Math.round((w * h * dichte) / 34);
  for (let i = 0; i < anzahl; i++) {
    const px = x + rng() * w;
    const py = y + rng() * h;
    const r = 0.5 + rng() ** 3 * 3.4;
    ctx.globalAlpha = 0.16 + rng() * 0.4;
    ctx.fillStyle = rng() < 0.62 ? dunkel : hell;
    ctx.beginPath();
    ctx.ellipse(px, py, r * (1 + rng() * 0.7), r * 0.75, rng() * 3, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

/** Höhen im Querschnitt in cm: Überzug oben, dann abwechselnd Böden und Creme. */
export function schichtHoehen(hoeheCm: number, mitFuellung: boolean, boeden: number): { deckel: number; boden: number; creme: number } {
  const deckel = 0.42;
  const innen = hoeheCm - deckel;
  const creme = mitFuellung ? Math.min(0.9, innen * 0.12) : 0;
  return { deckel, creme, boden: (innen - creme * (boeden - 1)) / boeden };
}

/** Was liegt `tiefe` cm unter der Oberseite? Creme zählt etwas dicker, damit man sie auch mit dem Finger trifft. */
export function schichtBei(tiefe: number, hoeheCm: number, mitFuellung: boolean, boeden: number): 'teig' | 'fuellung' {
  if (!mitFuellung) return 'teig';
  const { deckel, boden, creme } = schichtHoehen(hoeheCm, true, boeden);
  const luft = Math.min(0.2, boden * 0.15);
  for (let i = 1; i < boeden; i++) {
    const oben = deckel + i * boden + (i - 1) * creme;
    if (tiefe >= oben - luft && tiefe <= oben + creme + luft) return 'fuellung';
  }
  return 'teig';
}

/** Querschnitt: links die Mitte der Torte, rechts der Rand, oben die Oberseite. */
export function querschnitt(f: SchichtFarben, breiteCm: number, hoeheCm: number, boeden = 3): THREE.CanvasTexture {
  const W = 768;
  const H = Math.max(192, Math.min(768, Math.round((W * hoeheCm) / breiteCm)));
  const cm = W / breiteCm;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const rand = 0.42 * cm;
  const hoehen = schichtHoehen(hoeheCm, !!f.fuellung, boeden);
  const deckel = hoehen.deckel * cm;
  ctx.fillStyle = f.huelle;
  ctx.fillRect(0, 0, W, H);
  const cremeH = hoehen.creme * cm;
  const bodenH = (H - deckel - cremeH * (boeden - 1)) / boeden;
  const rng = mulberry32(91);
  let y = deckel;
  for (let i = 0; i < boeden; i++) {
    zeichneKrume(ctx, 0, y, W - rand, bodenH + 1, f.teig, 17 + i * 31);
    // gebackene Kanten
    const kante = ctx.createLinearGradient(0, y, 0, y + bodenH);
    const braun = new THREE.Color(mische(f.teig, '#7a3f14', 0.6)).getStyle();
    kante.addColorStop(0, braun);
    kante.addColorStop(0.07, 'rgba(0,0,0,0)');
    kante.addColorStop(0.93, 'rgba(0,0,0,0)');
    kante.addColorStop(1, braun);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = kante;
    ctx.fillRect(0, y, W - rand, bodenH);
    ctx.globalAlpha = 1;
    y += bodenH;
    if (i < boeden - 1 && f.fuellung) {
      const creme = i % 2 && f.fuellung2 ? f.fuellung2 : f.fuellung;
      // leicht wellige Cremeschicht
      ctx.fillStyle = creme;
      ctx.beginPath();
      ctx.moveTo(0, y);
      const ph = rng() * 6;
      for (let x = 0; x <= W - rand; x += 12) ctx.lineTo(x, y - 1.5 - 2.2 * Math.sin(x * 0.021 + ph) - 1.6 * Math.sin(x * 0.067 + ph));
      for (let x = W - rand; x >= 0; x -= 12) ctx.lineTo(x, y + cremeH + 1.5 + 2.4 * Math.sin(x * 0.018 + ph * 2) + 1.5 * Math.sin(x * 0.053));
      ctx.fill();
      const licht = ctx.createLinearGradient(0, y, 0, y + cremeH);
      licht.addColorStop(0, 'rgba(255,255,255,.35)');
      licht.addColorStop(0.35, 'rgba(255,255,255,0)');
      licht.addColorStop(1, 'rgba(90,40,20,.18)');
      ctx.fillStyle = licht;
      ctx.fillRect(0, y, W - rand, cremeH);
      y += cremeH;
    }
  }
  if (f.glasur) {
    ctx.fillStyle = f.glasur;
    ctx.fillRect(0, 0, W, 0.17 * cm);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Schnittfläche von der Mitte zum Rand in Richtung `winkel` (0 = vorn, positiv = nach rechts). */
export function schnittFlaeche(tex: THREE.Texture, breite: number, y0: number, hoehe: number, winkel: number): THREE.Mesh {
  const g = new THREE.PlaneGeometry(breite, hoehe);
  g.translate(breite / 2, y0 + hoehe / 2, 0);
  g.rotateY(winkel - Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.6, roughness: 0.88, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

/** Ebenen, deren positive Seiten zusammen genau das Stück zwischen den Winkeln a0 und a1 einschließen. */
export function stueckEbenen(a0: number, a1: number): [THREE.Plane, THREE.Plane] {
  return [new THREE.Plane(new THREE.Vector3(Math.cos(a0), 0, -Math.sin(a0)), 0), new THREE.Plane(new THREE.Vector3(-Math.cos(a1), 0, Math.sin(a1)), 0)];
}

/** Mitte und halbe Breite des herausgenommenen Stücks (vorn rechts, zur Standardansicht passend). */
const MITTE = 0.62;
const HALB = 0.42;

/** Nimmt aus einer fertig gebauten Torte vorn ein Stück heraus. */
export function schneideAn(cake: CakeBuild, cfg: KuchenKonfig): void {
  const a0 = MITTE - HALB;
  const a1 = MITTE + HALB;
  const ebenen = stueckEbenen(a0, a1).map((e) => e.negate());
  const imStueck = (x: number, z: number) => {
    const a = Math.atan2(x, z);
    return a > a0 && a < a1;
  };
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const klemme = (o: THREE.Object3D) =>
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const inst = m as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, matrix);
          pos.setFromMatrixPosition(matrix);
          if (imStueck(pos.x, pos.z)) inst.setMatrixAt(i, matrix.makeScale(0, 0, 0));
        }
        inst.instanceMatrix.needsUpdate = true;
        return;
      }
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        mat.clippingPlanes = ebenen;
        mat.clipIntersection = true;
        mat.clipShadows = true;
      }
    });
  for (const teil of cake.group.children) {
    const ziel = teil.userData.ziel as BedienZiel | undefined;
    if (ziel?.abschnitt === 'platte') continue;
    const istTopper = ziel?.abschnitt === 'deko' && ziel.anker !== 'streusel';
    if (istTopper) teil.children.forEach((c) => (c.visible = !imStueck(c.position.x, c.position.z)));
    else klemme(teil);
  }
  const s = emptySample();
  const weiss = '#f6f3ee';
  cake.etagen.forEach(({ surface, lift }, i) => {
    const e = cfg.etagen[i];
    const h = surface.height + lift * 0.8;
    const boeden = surface.height > 11 ? 4 : 3;
    for (const a of [a0, a1]) {
      sampleOutline(surface.outline, arcAtAngle(surface.outline, (a * 180) / Math.PI), s);
      const breite = Math.hypot(s.x, s.z);
      const tex = querschnitt(
        {
          teig: TEIG_FARBEN[e.teig] ?? '#efcd86',
          fuellung: e.fuellung === 'keine' ? null : (FUELLUNG_FARBEN[e.fuellung] ?? '#fbf1d8'),
          huelle: archiv.farben.some((f) => f.metallic && f.hex === e.farbe) ? weiss : e.farbe,
          glasur: e.drip.aktiv ? e.drip.farbe : undefined,
        },
        breite,
        h,
        boeden,
      );
      const flaeche = schnittFlaeche(tex, breite, surface.y0, h, a);
      flaeche.userData.ziel = { abschnitt: 'geschmack', etage: i, text: 'Teig & Füllung' } satisfies BedienZiel;
      // Tippen auf Boden oder Creme führt genau zu dieser Auswahl
      flaeche.userData.zielBei = (uv: THREE.Vector2): BedienZiel => {
        const anker = schichtBei((1 - uv.y) * h, h, e.fuellung !== 'keine', boeden);
        return { abschnitt: 'geschmack', etage: i, anker, text: anker === 'teig' ? 'Teig' : 'Füllung' };
      };
      flaeche.userData.anschnitt = tex;
      cake.group.add(flaeche);
    }
  });
}

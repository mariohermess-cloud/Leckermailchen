import * as THREE from 'three';
import { archiv, finde } from '../archiv';
import { neuerTopper } from '../modell/konfig';
import type { KuchenKonfig } from '../modell/typen';
import { querschnitt, schnittFlaeche, stueckEbenen, zeichneKrume } from '../render/anschnitt';
import { buildCake, disposeCake, type CakeBuild } from '../render/cakeBuilder';
import { buildDrip, DRIP_THICKNESS } from '../render/drip';
import { lichtUmgebung } from '../render/licht';
import { coatingMaterial, dripMaterial } from '../render/materials';
import { makeOutline, scaleOutline } from '../render/outline';
import { makeDollop } from '../render/piping';
import { clamp, lerp, mulberry32, smoothstep } from '../render/random';
import { buildTierGeometry, TierSurface } from '../render/tierSurface';
import { buildToppers } from '../render/toppers';
import { Strahl, teigFlaeche } from './teig';

/**
 * Die Backstube: eine durchgehende 3D-Szene, gesteuert über die Zeitachse T.
 *   -1…0 fertige Torte aus dem Konfigurator · 0 Rühren · 1 Einfüllen · 2 Backen · 3 Füllen
 *   4 Einstreichen · 5 Verzieren · 6…7 Anschneiden
 * Alles entsteht aus Code, ohne Videos oder Bilder.
 */

const R = 11;
/** Oberkante des Drehtellers */
const B = 1.1;
const BODEN = 2.75;
const CREME = 0.72;
const STAPEL = BODEN * 3 + CREME * 2;
/** Winkel (Welt), an dem Palette und Spritztüte arbeiten */
const K = 0.62;
const TUPFEN = 24;
const DOTTER = 1.72;
/** Bahn des Schneebesens in der Schüssel */
const BAHN = 4.03;
/** Die erste Runde des Besens hängt am Scrollen: Sie reißt ein Eigelb nach dem anderen auf. */
const RUNDE = [0.2, 0.38] as const;
const BESEN0 = 0.35;
const dotterWinkel = (i: number) => BESEN0 + ((i + 0.62) / 3) * TAU;
const dotterBruch = (i: number) => RUNDE[0] + ((i + 0.62) / 3 - 0.075) * (RUNDE[1] - RUNDE[0]);
const HUELLE = '#f3e8dd';
const GLASUR = '#3b1d12';
const TAU = Math.PI * 2;

const zug = (T: number, a: number, b: number) => smoothstep(a, b, T);
const linear = (T: number, a: number, b: number) => clamp((T - a) / (b - a), 0, 1);
function hopser(t: number): number {
  if (t < 0.62) return (t / 0.62) ** 2;
  if (t < 0.84) return 1 - 0.07 * (1 - ((t - 0.73) / 0.11) ** 2);
  return 1 - 0.018 * (1 - ((t - 0.92) / 0.08) ** 2);
}

interface Kamera { T: number; az: number; pol: number; d: number; x: number; y: number; z: number }
const KAMERA: Kamera[] = [
  { T: 0, az: 0.3, pol: 0.84, d: 62, x: 0, y: 5.2, z: 0 },
  { T: 0.85, az: 0.12, pol: 0.74, d: 58, x: 0, y: 5.6, z: 0 },
  { T: 1.4, az: -0.1, pol: 1.02, d: 96, x: -3.5, y: 15, z: 0 },
  { T: 1.7, az: -0.02, pol: 0.96, d: 82, x: -2, y: 11, z: 0 },
  { T: 1.95, az: 0.05, pol: 0.8, d: 62, x: 0, y: 5.5, z: 0 },
  { T: 2.6, az: 0.4, pol: 0.88, d: 54, x: 0, y: 5.6, z: 0 },
  { T: 3.12, az: 0.5, pol: 1.02, d: 62, x: 0, y: 7, z: 0 },
  { T: 3.34, az: 0.46, pol: 1.1, d: 70, x: 0, y: 9, z: 0 },
  { T: 3.5, az: 0.4, pol: 0.86, d: 62, x: 0, y: 7.6, z: 0 },
  { T: 3.9, az: 0.3, pol: 0.9, d: 62, x: 0, y: 8.2, z: 0 },
  { T: 4.1, az: 0.34, pol: 1.0, d: 62, x: 0, y: 7.4, z: 0 },
  { T: 4.6, az: 0.2, pol: 1.16, d: 62, x: 0, y: 7.6, z: 0 },
  { T: 5.2, az: 0.24, pol: 0.94, d: 60, x: 0, y: 7.4, z: 0 },
  { T: 5.9, az: 0.36, pol: 0.98, d: 62, x: 0, y: 8, z: 0 },
  { T: 6.6, az: 0.56, pol: 1.06, d: 80, x: 7, y: 5.6, z: 8 },
  { T: 7, az: 0.72, pol: 1.13, d: 76, x: 8, y: 5.4, z: 9 },
];

const lathe = (p: Array<[number, number]>, seg = 72) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** Profil mit weich gerundetem Verlauf (Schüssel, Griff, Spritzbeutel). */
const weich = (p: Array<[number, number]>, n: number): Array<[number, number]> =>
  new THREE.SplineCurve(p.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((v) => [Math.max(0, v.x), v.y]);

function krumenTextur(farbe: string, seed: number, kruste: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = kruste ? 1024 : 512;
  c.height = kruste ? 128 : 512;
  const ctx = c.getContext('2d')!;
  zeichneKrume(ctx, 0, 0, c.width, c.height, farbe, seed, kruste ? 0.7 : 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Tortenboden mit gerundeten Kanten: Seite gebacken, Schnittfläche hell und krumig. */
function boden(seed: number): THREE.Mesh {
  const p: Array<[number, number]> = [[0, 0], [R - 0.25, 0], [R - 0.04, 0.1], [R, 0.35], [R, BODEN - 0.35], [R - 0.04, BODEN - 0.1], [R - 0.25, BODEN], [0, BODEN]];
  const g = lathe(p, 96);
  // zwei Gruppen: Seite und Schnittflächen, mit eigenen Texturkoordinaten
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const idx = g.getIndex()!;
  const seite: number[] = [];
  const flach: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const v = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    const ys = v.map((k) => pos.getY(k));
    (Math.max(...ys) - Math.min(...ys) < 0.02 ? flach : seite).push(...v);
  }
  const g1 = g.clone();
  g1.setIndex(seite);
  const u1 = g1.getAttribute('uv');
  for (let i = 0; i < u1.count; i++) u1.setXY(i, uv.getX(i) * 3, pos.getY(i) / BODEN);
  const g2 = g.clone();
  g2.setIndex(flach);
  const u2 = g2.getAttribute('uv');
  const n2 = g2.getAttribute('normal');
  for (let i = 0; i < u2.count; i++) {
    u2.setXY(i, pos.getX(i) / 11, pos.getZ(i) / 11);
    n2.setXYZ(i, 0, pos.getY(i) > BODEN / 2 ? 1 : -1, 0);
  }
  const kruste = krumenTextur('#bd8750', seed, true);
  const krume = krumenTextur('#ecd09a', seed + 5, false);
  const mesh = new THREE.Mesh(g1, new THREE.MeshStandardMaterial({ map: kruste, bumpMap: kruste, bumpScale: 1.2, roughness: 0.9, side: THREE.DoubleSide }));
  mesh.add(new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ map: krume, bumpMap: krume, bumpScale: 1.6, roughness: 0.95, side: THREE.DoubleSide })));
  return mesh;
}

/** Gespritzte Cremespirale; `zeige` blendet sie von innen nach außen ein. */
function spirale(farbe: string): { mesh: THREE.Mesh; zeige: (t: number) => { x: number; z: number } } {
  const abstand = 1.34;
  const rad = 0.72;
  const windungen = (R - 0.95) / abstand;
  const seg = 760;
  const m = 18;
  const punkt = (t: number) => {
    const u = Math.sqrt(t) * windungen;
    return { x: Math.sin(u * TAU) * u * abstand, z: Math.cos(u * TAU) * u * abstand, u };
  };
  const pos = new Float32Array((seg + 1) * m * 3);
  const index: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const p = punkt(i / seg);
    const q = punkt(Math.min(1, i / seg + 0.0005));
    const v = punkt(Math.max(0, i / seg - 0.0005));
    let tx = q.x - v.x;
    let tz = q.z - v.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const dick = rad * (1 + 0.045 * Math.sin(i * 0.9) + 0.03 * Math.sin(i * 0.37)) * Math.min(1, 0.4 + i / 20) * Math.min(1, 0.35 + (seg - i) / 14);
    for (let j = 0; j < m; j++) {
      const a = (j / m) * TAU;
      const rippe = 1 + 0.085 * Math.cos(a * 6 + i * 0.035);
      const k = (i * m + j) * 3;
      pos[k] = p.x + -tz * Math.cos(a) * dick * rippe;
      pos[k + 1] = rad * 0.86 + Math.sin(a) * dick * rippe * 0.92;
      pos[k + 2] = p.z + tx * Math.cos(a) * dick * rippe;
      if (i < seg) {
        const b = i * m + ((j + 1) % m);
        const c = i * m + j;
        index.push(c, c + m, b, b, c + m, b + m);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: farbe, roughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide }));
  return {
    mesh,
    zeige: (t) => {
      const n = Math.floor(clamp(t, 0, 1) * seg);
      g.setDrawRange(0, n * m * 6);
      mesh.visible = n > 0;
      return punkt(clamp(t, 0, 1));
    },
  };
}

export class Backstube {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 4, 400);
  private readonly key = new THREE.DirectionalLight('#fff6ec', 2.25);
  private readonly glut = new THREE.PointLight('#ffcf9c', 0, 90, 1.2);
  private readonly glut2 = new THREE.PointLight('#ffb87a', 0, 90, 1.2);

  private readonly held = new THREE.Group();
  private torte: CakeBuild | null = null;
  private heldKonfig: KuchenKonfig | null = null;
  private heldPuls = 0;
  private heldRadius = 13;
  private heldHoehe = 12;

  private readonly schuessel = new THREE.Group();
  private readonly besen = new THREE.Group();
  private readonly dotter: THREE.Mesh[] = [];
  private readonly eiklar: THREE.Mesh[] = [];
  /** Teigfaden, der beim Herausheben vom Besen läuft */
  private readonly faden = new Strahl(undefined, 0.34);
  private ruehrPhase = 0;
  private readonly mehl: THREE.Points;
  private readonly teig1 = teigFlaeche(9.6);
  private readonly teig2 = teigFlaeche(R);
  private readonly strahl = new Strahl();

  private readonly teller = new THREE.Group();
  private readonly form = new THREE.Group();
  private readonly gebacken: THREE.Mesh;
  private readonly boeden = [boden(3), boden(9), boden(21)];
  private readonly cremes = [spirale('#e58ba2'), spirale('#e58ba2')];
  private readonly rumpf = new THREE.Group();
  private readonly stueck = new THREE.Group();
  private readonly dessertteller: THREE.Mesh;
  private readonly palette = new THREE.Group();
  private readonly tuete = new THREE.Group();
  private readonly kanne = new THREE.Group();
  private readonly messer = new THREE.Group();
  /** Glasurstrahl aus dem Kännchen */
  private readonly guesse = new Strahl(new THREE.Color(GLASUR), 0.62);
  private readonly dampf: THREE.Sprite[] = [];
  private readonly tupfen: THREE.Object3D[] = [];
  private readonly beeren: Array<{ o: THREE.Object3D; y: number; start: number }> = [];

  private readonly streich = { uSweep: { value: 0 }, uTop: { value: 0 } };
  private readonly guss = { uPool: { value: 0 }, uLauf: { value: 0 }, uGY: { value: B + STAPEL + 0.35 + DRIP_THICKNESS } };
  private readonly huelle: THREE.Mesh;
  private readonly drip: THREE.Mesh;
  private readonly rumpfEbenen = [new THREE.Plane(), new THREE.Plane()];
  private readonly stueckEb = [new THREE.Plane(), new THREE.Plane()];
  private readonly lokalInnen: THREE.Plane[];
  private readonly w0 = ((-0.5 - 1) * TAU) / TUPFEN;
  private readonly w1 = ((1 + 0.5) * TAU) / TUPFEN;
  private readonly schnittTeile: THREE.Object3D[] = [];

  /** Drehung der fertigen Torte durch den Besucher */
  dreh = 0;
  /** Verschiebung des Motivs im Bild (Anteil der Breite/Höhe), z. B. für Text daneben */
  versatz = { x: 0, y: 0 };
  /** Anteil der Bildbreite bzw. -höhe, der für das Motiv frei ist */
  frei = { b: 1, h: 1 };

  constructor(readonly canvas: HTMLCanvasElement, handy: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, handy ? 1.75 : 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.setClearColor(0, 0);

    this.scene.environment = lichtUmgebung(this.renderer);
    this.scene.environmentIntensity = 0.66;

    this.key.position.set(-26, 42, 24);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(handy ? 1024 : 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.07;
    this.key.shadow.radius = 7;
    const sc = this.key.shadow.camera;
    sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 130;
    const fuell = new THREE.DirectionalLight('#e6e0ff', 0.5);
    fuell.position.set(40, 20, 30);
    const kontur = new THREE.DirectionalLight('#ffffff', 0.7);
    kontur.position.set(12, 30, -50);
    this.glut.position.set(0, 21, 6);
    this.glut2.position.set(13, 3, 16);
    this.scene.add(this.key, this.key.target, fuell, kontur, this.glut, this.glut2);

    const tisch = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#3a2140', opacity: 0.15 }));
    tisch.receiveShadow = true;
    this.scene.add(tisch, this.held);

    this.baueSchuessel();
    this.mehl = this.baueMehl();
    this.scene.add(this.mehl, this.strahl.mesh);
    this.gebacken = this.baueForm();
    const wedge = stueckEbenen(this.w0, this.w1);
    this.lokalInnen = wedge;
    [this.huelle, this.drip] = this.baueTorte();
    this.dessertteller = new THREE.Mesh(
      lathe([[0, 0.35], [6.2, 0.35], [6.8, 0.5], [9.4, 1.0], [9.6, 1.1], [9.5, 1.18], [6.7, 0.72], [6.1, 0.6], [0, 0.6]]),
      new THREE.MeshPhysicalMaterial({ color: '#e6dfec', roughness: 0.18, clearcoat: 0.7, clearcoatRoughness: 0.1, side: THREE.DoubleSide }),
    );
    this.scene.add(this.dessertteller);
    this.baueWerkzeug();
    this.baueDampf();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m === tisch) return;
      m.castShadow = true;
      m.receiveShadow = true;
    });
    this.huelle.castShadow = false;
    this.teig1.mesh.castShadow = this.teig2.mesh.castShadow = false;
  }

  /* ---------- Aufbau ---------- */

  private baueSchuessel(): void {
    const aussen = new THREE.Mesh(
      lathe([[0, 0], [4.6, 0], [4.8, 0.12], [4.8, 0.5], ...weich([[5.0, 0.62], [7.1, 1.7], [9.1, 3.9], [10.5, 6.8], [11.35, 10.2]], 40), [11.7, 10.4], [11.82, 10.6], [11.75, 10.82], [11.5, 10.95]], 128),
      new THREE.MeshPhysicalMaterial({ color: '#157f6d', roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.08, side: THREE.DoubleSide }),
    );
    const innen = new THREE.Mesh(
      lathe([[11.5, 10.95], [11.2, 10.8], ...weich([[11.02, 10.3], [10.2, 6.9], [8.7, 4.1], [6.6, 2.2], [3.6, 1.2], [0, 1.0]], 40)], 128),
      new THREE.MeshPhysicalMaterial({ color: '#f7f2f6', roughness: 0.25, clearcoat: 0.7, side: THREE.DoubleSide }),
    );
    this.teig1.mesh.position.y = 5.9;
    this.schuessel.add(aussen, innen, this.teig1.mesh);

    const stahl = new THREE.MeshStandardMaterial({ color: '#dfe1e6', metalness: 1, roughness: 0.18, envMapIntensity: 2.4 });
    for (let i = 0; i < 6; i++) {
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 24; j++) {
        const t = (j / 24) * 2 - 1;
        const a = t * Math.PI * 0.94;
        pts.push(new THREE.Vector3(2.55 * Math.sin(a) * (0.55 + 0.45 * Math.cos(a * 0.55)), 4.6 - 4.6 * Math.cos(a), 0));
      }
      const draht = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 54, 0.085, 8), stahl);
      draht.rotation.y = (i / 6) * Math.PI;
      this.besen.add(draht);
    }
    const griff = new THREE.Mesh(lathe(weich([[0, 8.7], [0.62, 8.75], [0.72, 9.4], [0.62, 10.8], [0.84, 14], [0.78, 17.4], [0.5, 18.2], [0, 18.3]], 40), 32), new THREE.MeshPhysicalMaterial({ color: '#b07a48', roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25 }));
    const huelse = new THREE.Mesh(lathe([[0.5, 8.5], [0.74, 8.5], [0.8, 8.7], [0.8, 10.1], [0.72, 10.3]], 32), stahl);
    this.besen.add(griff, huelse);
    this.schuessel.add(this.besen);

    // Eigelb: pralle Kuppel, darunter ein glasiger Rand Eiklar
    const gelb = new THREE.MeshPhysicalMaterial({ color: '#f59a0c', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, emissive: '#7a2e00', emissiveIntensity: 0.22, sheen: 0.3, sheenColor: new THREE.Color('#ffd27a') });
    const klar = new THREE.MeshPhysicalMaterial({ color: '#f2dc9c', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.34, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(DOTTER, 40, 26).scale(1, 0.66, 1), gelb);
      const e = new THREE.SphereGeometry(1, 48, 12, 0, TAU, 0, Math.PI / 2);
      const p = e.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const a = Math.atan2(p.getX(k), p.getZ(k));
        const w = 2.75 * (1 + 0.1 * Math.sin(a * 2 + i) + 0.07 * Math.sin(a * 3 + i * 2) + 0.04 * Math.sin(a * 5));
        p.setXYZ(k, p.getX(k) * w, p.getY(k) * 0.34, p.getZ(k) * w);
      }
      e.computeVertexNormals();
      const weiss = new THREE.Mesh(e, klar);
      this.dotter.push(d);
      this.eiklar.push(weiss);
      this.schuessel.add(d, weiss);
    }
    this.schuessel.add(this.faden.mesh);
    this.scene.add(this.schuessel);
  }

  private baueMehl(): THREE.Points {
    const n = 1100;
    const rng = mulberry32(8);
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * 3.4;
      p.set([Math.cos(a) * r, rng(), Math.sin(a) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uZeit: { value: 0 }, uAlpha: { value: 0 }, uGroesse: { value: 1 } },
      vertexShader: `uniform float uZeit,uGroesse; varying float vA; void main(){ float f=fract(position.y+uZeit*0.85); vec3 q=vec3(position.x*(.75+f*.45)-2.6, 21.0-15.0*f*f, position.z*(.75+f*.45)-1.0); vA=smoothstep(0.,.1,f)*smoothstep(1.,.93,f); vec4 mv=modelViewMatrix*vec4(q,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uGroesse*(.28+fract(position.y*37.)*.6)/-mv.z; }`,
      fragmentShader: `uniform float uAlpha; varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.985,.96, smoothstep(.5,.12,d)*vA*uAlpha); }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return pts;
  }

  private baueForm(): THREE.Mesh {
    this.teller.add(
      new THREE.Mesh(
        lathe([[0, 0], [7, 0], [7.4, 0.25], [7.2, 0.5], [14.2, 0.62], [14.6, 0.8], [14.6, 0.98], [14.3, B], [0, B]], 96),
        new THREE.MeshPhysicalMaterial({ color: '#ebe4f0', roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.12, side: THREE.DoubleSide }),
      ),
    );
    const blech = new THREE.MeshStandardMaterial({ color: '#d9dbe3', metalness: 1, roughness: 0.24, envMapIntensity: 2.2, side: THREE.DoubleSide });
    this.form.add(new THREE.Mesh(lathe([[R + 0.08, 0.05], [R + 0.08, 7.2], [R + 0.2, 7.42], [R + 0.42, 7.42], [R + 0.5, 7.2], [R + 0.34, 7.0], [R + 0.26, 0.5], [R + 0.46, 0.3], [R + 0.46, 0], [R + 0.08, 0]], 128), blech));
    this.form.position.y = B;
    this.teller.add(this.form);
    const seite = krumenTextur('#b5794a', 44, true);
    seite.repeat.set(3, 1);
    const g = lathe([[R, 0], [R, 1]], 128);
    const gebacken = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: seite, bumpMap: seite, bumpScale: 1.2, roughness: 0.9, side: THREE.DoubleSide }));
    this.teller.add(gebacken, this.teig2.mesh);
    this.scene.add(this.teller);
    return gebacken;
  }

  private baueTorte(): [THREE.Mesh, THREE.Mesh] {
    const kreis = makeOutline(Array.from({ length: 180 }, (_, i) => [Math.sin((i / 180) * TAU), Math.cos((i / 180) * TAU)] as [number, number]), 360);
    const flaeche = new TierSurface(scaleOutline(kreis, R + 0.42), B, STAPEL + 0.35, 0.45);
    this.teller.add(this.rumpf);
    this.boeden.forEach((b) => this.rumpf.add(b));
    this.cremes.forEach((c) => this.rumpf.add(c.mesh));

    // Einstreichen: die Hülle erscheint hinter der Palette
    const look = coatingMaterial(finde(archiv.ueberzuege, 'buttercreme'), HUELLE);
    const mat = look.material;
    mat.side = THREE.DoubleSide;
    mat.normalScale.set(0.7, 0.7);
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.streich);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uSweep;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vL = position; float wa = mod(atan(position.x, position.z) + 6.2831853, 6.2831853);
        float wd = uSweep - wa; if (uSweep < 6.28 && position.y < ${(B + STAPEL).toFixed(2)}) transformed += normal * .5 * exp(-wd*wd*55.0);`,
      );
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uSweep,uTop;').replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float wn = .05*sin(vL.y*2.3)+.035*sin(vL.y*5.1+1.)+.02*sin(vL.y*11.);
        if (vL.y > ${(B + STAPEL + 0.1).toFixed(2)}) { float rr=length(vL.xz); float an=atan(vL.x,vL.z); if (rr + .5*sin(an*5.)+.3*sin(an*11.+2.) > uTop) discard; }
        else { float wa = mod(atan(vL.x, vL.z) + 6.2831853, 6.2831853); if (wa + wn > uSweep) discard; }`,
      );
    };
    const huelle = new THREE.Mesh(buildTierGeometry(flaeche, look.uvMode, look.texSize), mat);

    // Glasur: erst fließt sie über die Oberseite, dann laufen die Tropfen
    const dm = dripMaterial(GLASUR);
    dm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.guss);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPool,uLauf,uGY;').replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n float ga=atan(position.x,position.z); float gw=mix(1.,1.+.09*sin(ga*4.)+.05*sin(ga*9.+1.),1.-uPool); transformed.xz*=min(1.,uPool*gw); transformed.y = uGY - (uGY-position.y)*uLauf;',
      );
    };
    const drip = new THREE.Mesh(buildDrip(flaeche, { aktiv: true, farbe: GLASUR, laenge: 0.62, dichte: 0.52 }, mulberry32(77)), dm);
    this.rumpf.add(huelle, drip);

    // Stück: dieselben Teile, aber nur innerhalb des Schnitts sichtbar
    this.teller.add(this.stueck);
    const klone: THREE.Object3D[] = [];
    for (const o of [huelle, drip]) {
      const c = new THREE.Mesh(o.geometry, (o.material as THREE.Material).clone());
      const quelle = o.material as THREE.MeshPhysicalMaterial;
      (c.material as THREE.Material).onBeforeCompile = quelle.onBeforeCompile;
      (c.material as THREE.Material).clippingPlanes = this.stueckEb;
      (c.material as THREE.Material).clipShadows = true;
      klone.push(c);
    }
    this.schnittTeile.push(...klone);
    const tex = querschnitt({ teig: '#efcd86', fuellung: '#e58ba2', huelle: HUELLE, glasur: GLASUR }, R + 0.42, STAPEL + 0.35 + DRIP_THICKNESS * 0.8);
    for (const a of [this.w0, this.w1]) {
      const f = () => schnittFlaeche(tex, R + 0.42, B, STAPEL + 0.35 + DRIP_THICKNESS * 0.8, a);
      const imRumpf = f();
      const imStueck = f();
      this.rumpf.add(imRumpf);
      this.schnittTeile.push(imStueck, imRumpf);
      klone.push(imStueck);
    }
    klone.forEach((k) => this.stueck.add(k));

    // Tupfen und Erdbeeren: dieselbe Verzierung wie in der Vorlage „schoko-beeren“, nichts darüber hinaus
    const oben = B + STAPEL + 0.35 + DRIP_THICKNESS;
    const tg = makeDollop(1.3, 1.6, 8, 1.2, 20);
    const tm = new THREE.MeshPhysicalMaterial({ color: '#f8efe6', vertexColors: true, roughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color('#ffffff') });
    const ra = R - 1.35;
    const rng = mulberry32(5);
    const beere = (typ: string, i: number) => {
      const g = buildToppers(neuerTopper({ uid: '', typ, anordnung: 'mitte', anzahl: 1, farbe: '#ffffff' }), finde(archiv.topper, typ), { etagen: [new TierSurface(scaleOutline(kreis, R), -10, 10, 0.4)], glasur: 0, platteY: 0 }, mulberry32(100 + i * 7));
      const o = g.children[0];
      o.position.set(0, 0, 0);
      return o;
    };
    for (let i = 0; i < TUPFEN; i++) {
      const a = (i / TUPFEN) * TAU;
      const t = new THREE.Mesh(tg, tm);
      t.position.set(Math.sin(a) * ra, oben - 0.03, Math.cos(a) * ra);
      t.rotation.y = rng() * 6;
      const ziel = i <= 1 || i === TUPFEN - 1 ? this.stueck : this.rumpf;
      ziel.add(t);
      this.tupfen.push(t);
      if (i % 2 === 0) {
        const b = beere('erdbeeren', i);
        b.position.set(t.position.x, 0, t.position.z);
        b.scale.setScalar(0.92);
        ziel.add(b);
        this.beeren.push({ o: b, y: oben + 0.86, start: i / TUPFEN });
      }
    }
    return [huelle, drip];
  }

  private baueWerkzeug(): void {
    const stahl = new THREE.MeshStandardMaterial({ color: '#dcdee4', metalness: 1, roughness: 0.2, envMapIntensity: 1.6 });
    const klinge = new THREE.Shape();
    klinge.moveTo(-1.5, 0);
    klinge.lineTo(1.5, 0);
    klinge.lineTo(1.5, 14);
    klinge.quadraticCurveTo(1.3, 15.6, 0.45, 16);
    klinge.lineTo(-0.45, 16);
    klinge.quadraticCurveTo(-1.3, 15.6, -1.5, 14);
    this.palette.add(new THREE.Mesh(new THREE.ExtrudeGeometry(klinge, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2 }), stahl));
    const griff = new THREE.Mesh(lathe([[0, 15.8], [0.55, 15.8], [0.72, 16.4], [0.68, 18], [0.95, 21], [0.85, 24.2], [0.5, 25], [0, 25.1]], 28), new THREE.MeshPhysicalMaterial({ color: '#4a2f22', roughness: 0.42, clearcoat: 0.4 }));
    this.palette.add(griff);
    const tuelle = new THREE.Mesh(lathe([[0.42, 0], [0.5, 0], [1.05, 3.2], [1.0, 3.3], [0.36, 0]], 28), stahl);
    const beutel = new THREE.Mesh(
      lathe(weich([[0.95, 2.6], [1.2, 3.1], [2.6, 7.2], [3.5, 11], [3.3, 13.4], [1.6, 15.4], [0.55, 16.4], [0.9, 18], [1.5, 19.2]], 48), 40),
      new THREE.MeshPhysicalMaterial({ color: '#f4eef7', roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide }),
    );
    this.tuete.add(tuelle, beutel);
    // Kännchen mit Schokoladenglasur: Porzellan, Ausguss auf der linken Seite
    const porzellan = new THREE.MeshPhysicalMaterial({ color: '#f7f2f6', roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
    const kanne = lathe(weich([[0, 0], [2.6, 0], [3.5, 1.4], [3.7, 3.4], [3.0, 5.6], [2.7, 6.8], [3.1, 8]], 44), 72);
    const kp = kanne.getAttribute('position');
    for (let i = 0; i < kp.count; i++) {
      const x = kp.getX(i), y = kp.getY(i), z = kp.getZ(i);
      const w = Math.max(0, -Math.cos(Math.atan2(z, -x) + Math.PI)) ** 10 * smoothstep(5, 8, y);
      kp.setXYZ(i, x - 1.5 * w, y + 0.35 * w, z * (1 - 0.35 * w));
    }
    kanne.computeVertexNormals();
    const henkel = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[2.8, 6.6, 0], [4.6, 7, 0], [5.5, 5.4, 0], [5, 3.2, 0], [3.5, 2.2, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 40, 0.34, 12), porzellan);
    const inhalt = new THREE.Mesh(new THREE.CircleGeometry(2.72, 48).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: GLASUR, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }));
    inhalt.position.y = 6.9;
    this.kanne.add(new THREE.Mesh(kanne, porzellan), henkel, inhalt);
    // Messer: lange Klinge, Schneide nach unten, Spitze nach innen (−z)
    const form = new THREE.Shape();
    form.moveTo(0, 0);
    form.lineTo(17.5, 0);
    form.quadraticCurveTo(20.4, 0.5, 21, 2.5);
    form.lineTo(0, 2.5);
    const messer = new THREE.Mesh(new THREE.ExtrudeGeometry(form, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).rotateY(Math.PI / 2), stahl);
    const heft = new THREE.Mesh(lathe([[0, 0], [0.62, 0], [0.7, 0.5], [0.62, 3], [0.8, 7.4], [0.7, 8.6], [0, 8.8]], 24).scale(0.75, 1, 1.45).rotateX(Math.PI / 2), griff.material);
    heft.position.set(0, 1.55, 0);
    this.messer.add(messer, heft);
    this.scene.add(this.palette, this.tuete, this.kanne, this.messer, this.guesse.mesh);
  }

  private baueDampf(): void {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,.75)');
    g.addColorStop(0.5, 'rgba(255,255,255,.25)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 }));
      this.dampf.push(s);
      this.scene.add(s);
    }
  }

  /* ---------- Fertige Torte im Kopfbereich ---------- */

  zeigeTorte(k: KuchenKonfig, puls = true, sofort = false): void {
    this.heldKonfig = k;
    this.bauHeld();
    if (sofort && this.torte) {
      this.heldRadius = this.torte.radius;
      this.heldHoehe = this.torte.height;
    }
    if (puls) this.heldPuls = 1;
  }

  private bauHeld(): void {
    if (!this.heldKonfig) return;
    if (this.torte) {
      this.held.remove(this.torte.group);
      disposeCake(this.torte.group);
    }
    this.torte = buildCake(this.heldKonfig, () => queueMicrotask(() => this.bauHeld()));
    this.held.add(this.torte.group);
  }

  /* ---------- Zeitachse ---------- */

  groesse(b: number, h: number): void {
    this.renderer.setSize(b, h, false);
    this.camera.aspect = b / h;
  }

  /** Zeichnet den Zustand zum Zeitpunkt T; `zeit` treibt die laufenden Bewegungen (Rühren, Fließen). */
  zeichne(T: number, zeit: number, dt: number): void {
    this.heldPuls = Math.max(0, this.heldPuls - dt * 1.7);
    this.setzeHeld(T);
    this.setzeSchuessel(T, zeit, dt);
    this.setzeForm(T, zeit);
    this.setzeTorte(T, zeit);
    this.setzeKamera(T);
    this.renderer.render(this.scene, this.camera);
  }

  private setzeHeld(T: number): void {
    const weg = zug(T, -0.62, -0.08);
    this.held.visible = weg < 0.995 && !!this.torte;
    if (!this.torte) return;
    this.held.position.set(-46 * weg, 0, 0);
    const p = this.heldPuls;
    const s = 1 + 0.035 * Math.sin(p * Math.PI * 3) * p;
    this.held.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    this.held.rotation.y = this.dreh;
    this.heldRadius += (this.torte.radius - this.heldRadius) * 0.1;
    this.heldHoehe += (this.torte.height - this.heldHoehe) * 0.1;
  }

  private setzeSchuessel(T: number, zeit: number, dt: number): void {
    const her = zug(T, -0.62, -0.06);
    const hoch = zug(T, 1.0, 1.24);
    const kipp = zug(T, 1.14, 1.42);
    const weg = zug(T, 1.86, 2.08);
    const s = this.schuessel;
    s.visible = T > -0.65 && T < 2.08;
    if (s.visible) {
      s.position.set(46 * (1 - her) - 21 * hoch - 60 * weg, 25 * hoch, 0);
      s.rotation.z = -1.42 * kipp * (1 - weg);
      const w = this.teig1.werte;
      const drin = zug(T, 0.15, 0.2);
      const raus = zug(T, 0.84, 1.0);
      const laeuft = zug(T, RUNDE[1] - 0.05, RUNDE[1] + 0.04) * (1 - zug(T, 0.82, 0.9));
      // Nach der ersten Runde rührt der Besen von selbst weiter; beim Zurückscrollen läuft er in die Ausgangslage
      if (T > RUNDE[1] - 0.05) this.ruehrPhase += dt * 2.7 * laeuft;
      else {
        this.ruehrPhase = Math.atan2(Math.sin(this.ruehrPhase), Math.cos(this.ruehrPhase)) * Math.exp(-dt * 9);
        if (Math.abs(this.ruehrPhase) < 0.002) this.ruehrPhase = 0;
      }
      const runde = linear(T, RUNDE[0], RUNDE[1]);
      const phi = BESEN0 + TAU * runde + this.ruehrPhase;
      w.uZeit.value = zeit;
      w.uPhi.value = phi % TAU;
      w.uSpur.value = (0.1 + 0.9 * drin * (0.35 + 0.65 * zug(T, 0.2, 0.26))) * (1 - 0.88 * zug(T, 0.86, 0.97));
      const mitgedreht = this.ruehrPhase * 0.42;
      w.uDreh.value = mitgedreht % TAU;
      w.uGlatt.value = zug(T, 0.4, 0.86);
      w.uMehl.value.set(zug(T, 0.44, 0.56) * (1 - zug(T, 0.6, 0.8)), 13 * zug(T, 0.5, 0.86) + 0.6 * linear(T, 0.44, 0.5));
      const teig = this.teig1.mesh;
      const leer = zug(T, 1.2, 1.8);
      teig.position.set(3.2 * kipp, 5.9 - 3.6 * leer, 0);
      teig.rotation.z = 0.62 * kipp;
      teig.scale.setScalar(1 - 0.55 * leer);
      teig.visible = leer < 0.98;
      const b = this.besen;
      b.visible = raus < 0.99 && drin > 0.01;
      const bahn = BAHN * (1 - 0.7 * raus);
      b.position.set(Math.sin(phi) * bahn, 3.5 + 26 * raus * raus + 24 * (1 - drin), Math.cos(phi) * bahn);
      b.rotation.set(Math.cos(phi) * 0.2 * (1 - raus), 0, -Math.sin(phi) * 0.2 * (1 - raus));
      b.children.forEach((k, i) => i < 6 && (k.rotation.y = (i / 6) * Math.PI + runde * 9 + this.ruehrPhase * 2.6 + 0.05 * Math.sin(zeit * 3)));
      this.dotter.forEach((d, i) => {
        const t0 = 0.015 + i * 0.035;
        const fall = hopser(linear(T, t0, t0 + 0.075));
        const bruch = dotterBruch(i);
        const auf = zug(T, bruch, bruch + 0.028);
        const a = dotterWinkel(i) + mitgedreht;
        const x = Math.sin(a) * 4.5;
        const z = Math.cos(a) * 4.5;
        // Der Besen drückt das Eigelb erst ein und zieht es dann in seine Richtung
        const zieh = 0.9 * auf;
        d.position.set(x + Math.cos(a) * zieh, 24 - 17.55 * fall - 0.45 * auf, z - Math.sin(a) * zieh);
        const wabbel = 0.05 * Math.sin(linear(T, t0 + 0.05, t0 + 0.12) * Math.PI * 4) * (1 - linear(T, t0 + 0.05, t0 + 0.12));
        d.scale.set((1 + wabbel) * (1 + 0.32 * auf), (1 - wabbel * 1.6) * (1 - 0.97 * auf), (1 + wabbel) * (1 + 0.12 * auf));
        d.rotation.y = a;
        d.visible = auf < 0.97 && T > t0;
        const e = this.eiklar[i];
        const lauf = zug(T, t0 + 0.05, t0 + 0.11);
        e.position.set(x, 5.99, z);
        e.scale.set(0.5 + 0.5 * lauf, lauf * (1 - auf), 0.5 + 0.5 * lauf);
        e.rotation.y = i * 1.9;
        e.visible = lauf > 0.02 && auf < 0.98;
        const wk = dotterWinkel(i);
        w.uDotter.value[i].set(Math.sin(wk) * 4.5, Math.cos(wk) * 4.5, zug(T, bruch, bruch + 0.02), 9 * Math.max(0, T - bruch) + 26 * Math.max(0, T - RUNDE[1]) ** 1.2);
      });
      // Zieht sich beim Herausheben als Band in die Schüssel zurück
      const band = linear(T, 0.86, 0.99);
      if (band > 0 && band < 1) {
        this.faden.setze(new THREE.Vector3(b.position.x, b.position.y + 0.15, b.position.z), new THREE.Vector3(b.position.x * 0.9, 5.95, b.position.z * 0.9), clamp(band * 1.9 - 0.9, 0, 1), 1, zeit * 0.6);
      } else this.faden.mesh.visible = false;
    }
    const mm = this.mehl.material as THREE.ShaderMaterial;
    mm.uniforms.uZeit.value = zeit;
    mm.uniforms.uAlpha.value = zug(T, 0.4, 0.46) * (1 - zug(T, 0.56, 0.63));
    mm.uniforms.uGroesse.value = this.renderer.domElement.height * 0.62;
    this.mehl.visible = mm.uniforms.uAlpha.value > 0.01;
  }

  private setzeForm(T: number, zeit: number): void {
    const her = zug(T, 0.98, 1.2);
    this.teller.visible = T > 0.98;
    this.teller.position.x = 72 * (1 - her);
    const voll = linear(T, 1.44, 1.86);
    const auf = zug(T, 2.12, 2.82);
    const ab = zug(T, 3.02, 3.24);
    const w = this.teig2.werte;
    const stand = 0.25 + 3.4 * voll;
    const hoehe = stand + 3.7 * auf;
    this.teig2.mesh.position.y = B + hoehe;
    this.teig2.mesh.visible = voll > 0.005 && T < 3.24;
    // Der erste Teig läuft als Pfütze auseinander, bis er den Rand der Form erreicht
    const breite = lerp(0.2, 1, Math.sqrt(linear(voll, 0, 0.3)));
    this.teig2.mesh.scale.set(breite, 1, breite);
    w.uAbfall.value = (stand + 0.1) * (1 - zug(breite, 0.9, 1)) * 1.02;
    w.uZeit.value = zeit;
    w.uRinge.value = zug(T, 1.44, 1.5) * (1 - zug(T, 1.84, 1.95));
    w.uKuppel.value = 1.5 * zug(T, 2.2, 2.85) * (1 - zug(T, 3.12, 3.24)) + 0.5 * (1 - breite);
    w.uBraun.value = zug(T, 2.3, 2.92);
    this.gebacken.visible = this.teig2.mesh.visible && T > 2.6;
    this.gebacken.position.y = B;
    this.gebacken.scale.set(0.999, hoehe, 0.999);
    this.form.position.y = B + 34 * ab * ab;
    this.form.visible = ab < 0.99;

    // Teigstrahl zwischen Schüssellippe und Form
    const start = linear(T, 1.36, 1.44);
    const ende = linear(T, 1.8, 1.88);
    if (start > 0 && ende < 1) {
      this.schuessel.updateMatrixWorld();
      const lippe = this.schuessel.localToWorld(new THREE.Vector3(11.35, 10.75, 0));
      this.strahl.setze(lippe, new THREE.Vector3(1.2, B + stand - 0.1, 0), ende, start, zeit);
    } else this.strahl.mesh.visible = false;

    // Ofen: warmes, leicht flackerndes Licht
    const ofen = zug(T, 2.04, 2.26) * (1 - zug(T, 2.86, 3.04));
    const flacker = 1 + 0.05 * Math.sin(zeit * 9) + 0.03 * Math.sin(zeit * 23);
    this.glut.intensity = 85 * ofen * flacker;
    this.glut2.intensity = 70 * ofen * flacker;
    this.key.intensity = 2.25 - 0.95 * ofen;
    this.scene.environmentIntensity = 0.66 - 0.22 * ofen;
    const dampf = zug(T, 2.7, 2.95) * (1 - zug(T, 3.1, 3.3));
    this.dampf.forEach((s, i) => {
      const f = (zeit * 0.22 + i / this.dampf.length) % 1;
      s.visible = dampf > 0.01;
      s.position.set(Math.sin(i * 2.4) * 6 + Math.sin(zeit + i) * f * 1.6, B + hoehe + 1 + f * 13, Math.cos(i * 1.7) * 5);
      s.scale.setScalar(4 + f * 8);
      s.material.opacity = 0.3 * dampf * Math.sin(f * Math.PI);
    });
  }

  private setzeTorte(T: number, zeit: number): void {
    const da = T >= 3.24;
    this.rumpf.visible = da;
    this.stueck.visible = da;
    this.palette.visible = this.tuete.visible = this.kanne.visible = this.messer.visible = this.guesse.mesh.visible = false;
    this.dessertteller.visible = T > 5.94;
    if (!da) return;

    // Füllen: der Boden wird geteilt, die oberen Lagen warten in der Luft, bis ihre Creme gespritzt ist
    const teilen = zug(T, 3.26, 3.36);
    const weg = zug(T, 3.36, 3.45);
    const unten = [1, zug(T, 3.59, 3.68), zug(T, 3.84, 3.94)];
    const druck = [zug(T, 3.64, 3.68), zug(T, 3.9, 3.94)];
    this.boeden.forEach((b, i) => {
      const liegt = B + i * BODEN + (i > 0 ? CREME * teilen : 0) + (i > 1 ? CREME * teilen : 0);
      b.position.y = liegt + (1 - unten[i]) * (i * 3.4 * teilen + 34 * weg);
      b.rotation.y = i * 1.7;
    });
    const aufgabe: Array<[number, number]> = [[3.44, 3.6], [3.68, 3.84]];
    this.cremes.forEach((c, i) => {
      const t = linear(T, aufgabe[i][0], aufgabe[i][1]);
      const p = c.zeige(t);
      c.mesh.position.y = this.boeden[i].position.y + BODEN - 0.04;
      c.mesh.scale.set(1 + 0.03 * druck[i], lerp(1, (CREME + 0.08) / 1.28, druck[i]), 1 + 0.03 * druck[i]);
      if (t > 0 && t < 1) this.haltTuete(new THREE.Vector3(p.x, c.mesh.position.y + 1.15, p.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), K - 1.6), 0.12);
    });

    // Einstreichen: Teller dreht, Palette steht
    const sweep = TAU * linear(T, 4.32, 4.9);
    const oben = zug(T, 4.04, 4.32);
    const fertig = T >= 4.9;
    this.streich.uSweep.value = fertig ? 9 : T < 4.32 ? -1 : sweep;
    this.streich.uTop.value = oben * (R + 3);
    this.huelle.visible = T > 4.04;
    this.huelle.castShadow = fertig;
    const spritz = linear(T, 5.42, 5.72);
    const dreh = K - sweep - TAU * spritz + 1.6 * (oben - 1);
    this.teller.rotation.y = dreh;
    const topY = B + STAPEL + 0.35;
    if (T > 4.0 && T < 4.99) {
      const p = this.palette;
      p.visible = true;
      const rein = zug(T, 4.0, 4.08);
      const um = zug(T, 4.27, 4.34);
      const raus = zug(T, 4.9, 4.99);
      const rr = R + 1.12;
      const seite = new THREE.Vector3(Math.sin(K) * rr, B + 0.15, Math.cos(K) * rr);
      const oa = K + 0.4 + oben * 5.2;
      const deckel = new THREE.Vector3(Math.sin(oa) * -2.5, topY + 0.12, Math.cos(oa) * -2.5);
      p.position.lerpVectors(deckel, seite, um).add(new THREE.Vector3(14 * raus + 8 * (1 - rein), 16 * (1 - rein) + 4 * raus, 14 * raus));
      const qSeite = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, K + 0.34, 0, 'YXZ'));
      const qDeckel = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.12, oa, 0, 'YXZ'));
      p.quaternion.slerpQuaternions(qDeckel, qSeite, um);
    }

    // Glasur: das Kännchen neigt sich, der Strahl trifft die Mitte und zieht einen Kreis
    if (T > 4.92 && T < 5.3) {
      const k = this.kanne;
      const da2 = zug(T, 4.92, 5.0) * (1 - zug(T, 5.2, 5.3));
      const neig = zug(T, 4.97, 5.02) * (1 - zug(T, 5.16, 5.21));
      const kr = 1.9 * zug(T, 5.04, 5.12);
      const ka = (T - 5.0) * 34;
      k.visible = true;
      k.position.set(9.5 + 34 * (1 - da2) + Math.sin(ka) * kr, topY + 7.5 + 7 * (1 - da2), Math.cos(ka) * kr);
      k.rotation.z = 1.32 * neig;
      k.updateMatrixWorld();
      const s0 = linear(T, 5.15, 5.19);
      const s1 = linear(T, 5.0, 5.03);
      if (s1 > 0 && s0 < 1) {
        const lippe = k.localToWorld(new THREE.Vector3(-4.4, 8.2, 0));
        this.guesse.setze(lippe, new THREE.Vector3(lippe.x - 1.1, topY + 0.2, lippe.z), s0, s1, zeit * 0.7);
      }
    }
    this.guss.uPool.value = Math.min(1, zug(T, 5.02, 5.21) * 1.12);
    this.guss.uLauf.value = 0.001 + 0.999 * (1 - (1 - linear(T, 5.16, 5.42)) ** 2.2);
    this.drip.visible = T > 5.02;

    // Tupfen
    const n = spritz * TUPFEN;
    this.tupfen.forEach((t, i) => {
      const g = clamp(n - i, 0, 1);
      t.visible = g > 0.02;
      t.scale.set(0.35 + 0.65 * g, 0.12 + 0.88 * g, 0.35 + 0.65 * g);
    });
    if (T > 5.36 && T < 5.8) {
      const rein = zug(T, 5.36, 5.42);
      const raus = zug(T, 5.72, 5.79);
      const g = n % 1;
      this.haltTuete(new THREE.Vector3(Math.sin(K) * (R - 1.35), topY + 0.3 + 1.6 * g + 22 * (1 - rein) + 22 * raus, Math.cos(K) * (R - 1.35)), 0.2);
    }
    this.beeren.forEach((b) => {
      const t = linear(T, 5.68 + b.start * 0.2, 5.76 + b.start * 0.2);
      b.o.visible = t > 0;
      b.o.position.y = b.y + 20 * (1 - hopser(t));
    });

    // Anschneiden
    const schnitt = T > 6.09;
    this.schnittTeile.forEach((o) => (o.visible = schnitt));
    // Zwei Schnitte, dann hebt die Palette das Stück heraus
    for (const [n2, w] of [this.w0, this.w1].entries()) {
      const a = 5.9 + n2 * 0.1;
      if (T <= a || T >= a + 0.1) continue;
      const m = this.messer;
      const t = (T - a) / 0.1;
      const tief = smoothstep(0.12, 0.55, t) * (1 - smoothstep(0.66, 1, t));
      const sage = Math.sin(clamp((t - 0.15) / 0.45, 0, 1) * Math.PI * 4) * 0.9;
      m.visible = true;
      m.rotation.set(0.16 * (1 - tief), w + dreh, 0, 'YXZ');
      const aussen = 16.5 + sage + 7 * (1 - tief);
      m.position.set(Math.sin(w + dreh) * aussen, B + 0.1 + (STAPEL + 5) * (1 - tief) + 9 * Math.max(0, 1 - Math.min(t * 6, (1 - t) * 5)), Math.cos(w + dreh) * aussen);
    }
    const dt = zug(T, 5.94, 6.1);
    const mitte = (this.w0 + this.w1) / 2 + dreh;
    const zx = Math.sin(mitte + 0.12);
    const zz = Math.cos(mitte + 0.12);
    const tellerPos = new THREE.Vector3(zx * 25.5, 0, zz * 25.5);
    this.dessertteller.position.set(lerp(70, tellerPos.x, dt), 0, tellerPos.z);
    const raus = zug(T, 6.16, 6.4);
    const rueber = zug(T, 6.36, 6.72);
    this.stueck.position.set(0, 0, 0);
    this.stueck.rotation.set(0, 0, 0);
    const richtung = new THREE.Vector3(Math.sin((this.w0 + this.w1) / 2), 0, Math.cos((this.w0 + this.w1) / 2));
    if (schnitt) {
      // Schwerpunkt des Stücks wandert auf den Dessertteller, dabei dreht es die Schnittseite nach vorn
      const sp = 6.6;
      const ziel = this.teller.worldToLocal(tellerPos.clone()).setY(0);
      const pos = richtung.clone().multiplyScalar(sp + 5.4 * raus).lerp(ziel, rueber);
      const rot = -1.2 * rueber;
      const versetzt = richtung.clone().multiplyScalar(sp).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      this.stueck.rotation.y = rot;
      this.stueck.position.set(pos.x - versetzt.x, this.hub(T) + 1.6 * Math.sin(rueber * Math.PI) + (0.62 - B) * rueber, pos.z - versetzt.z);
    }
    if (schnitt && T < 6.9) {
      // Palette liegt waagerecht unter dem Stück, Griff nach außen
      const p = this.palette;
      p.visible = true;
      const rein = zug(T, 6.09, 6.16);
      const weg2 = zug(T, 6.74, 6.88);
      const mitteLokal = richtung.clone().multiplyScalar(6.6);
      const ort = this.stueck.localToWorld(mitteLokal.clone());
      const blick = (this.w0 + this.w1) / 2 + this.stueck.rotation.y + dreh;
      const fern = 15 * (1 - rein) + 26 * weg2;
      p.quaternion.setFromEuler(new THREE.Euler(Math.PI / 2 - 0.04, blick, 0, 'YXZ'));
      p.position.set(ort.x + Math.sin(blick) * (fern - 5.5), Math.max(0.72, this.stueck.position.y + B - 0.08) + 5 * weg2, ort.z + Math.cos(blick) * (fern - 5.5));
    }
    this.scene.updateMatrixWorld();
    for (let i = 0; i < 2; i++) {
      this.stueckEb[i].copy(this.lokalInnen[i]).applyMatrix4(this.stueck.matrixWorld);
      this.rumpfEbenen[i].copy(this.lokalInnen[i]).negate().applyMatrix4(this.rumpf.matrixWorld);
    }
    const ebenen = schnitt ? this.rumpfEbenen : null;
    for (const m of this.rumpfMaterialien()) {
      if (m.clippingPlanes === ebenen) continue;
      m.clippingPlanes = ebenen;
      m.clipIntersection = true;
      m.clipShadows = true;
      m.needsUpdate = true;
    }
  }

  private hub(T: number): number {
    return 1.3 * zug(T, 6.13, 6.22) * (1 - zug(T, 6.64, 6.74));
  }

  private materialien: THREE.Material[] | null = null;
  private rumpfMaterialien(): THREE.Material[] {
    this.materialien ??= [
      ...this.boeden.flatMap((b) => [b.material as THREE.Material, (b.children[0] as THREE.Mesh).material as THREE.Material]),
      ...this.cremes.map((c) => c.mesh.material as THREE.Material),
      this.huelle.material as THREE.Material,
      this.drip.material as THREE.Material,
    ];
    return this.materialien;
  }

  private haltTuete(spitze: THREE.Vector3, neigung: number): void {
    this.tuete.visible = true;
    this.tuete.position.copy(spitze);
    this.tuete.rotation.set(-neigung, 0, -neigung * 1.6);
  }

  private setzeKamera(T: number): void {
    const heldD = Math.max((this.heldHoehe * 0.62 + this.heldRadius * 0.62) / Math.tan(Math.PI / 12), 40) * 1.06;
    const anfang: Kamera = { T: -0.6, az: 0.34, pol: 1.08, d: heldD, x: 0, y: this.heldHoehe * 0.42, z: 0 };
    const k = [anfang, ...KAMERA];
    let i = 0;
    while (i < k.length - 2 && T > k[i + 1].T) i++;
    const f = smoothstep(k[i].T, k[i + 1].T, T);
    const m = (n: keyof Kamera) => lerp(k[i][n], k[i + 1][n], f);
    // Breite: das Motiv braucht rund 32 cm Bildbreite, die fertige Torte ihren eigenen Durchmesser
    const cam = this.camera;
    const hoeheProCm = 2 * Math.tan(Math.PI / 12);
    const breite = lerp(this.heldRadius * 2.3, 33, zug(T, -0.6, 0));
    const d = Math.max(m('d') / this.frei.h, breite / (hoeheProCm * cam.aspect * this.frei.b));
    const pol = m('pol');
    const az = m('az');
    const zx = m('x'), zy = m('y'), zz = m('z');
    cam.position.set(zx + d * Math.sin(pol) * Math.sin(az), zy + d * Math.cos(pol), zz + d * Math.sin(pol) * Math.cos(az));
    cam.lookAt(zx, zy, zz);
    const s = this.renderer.getSize(new THREE.Vector2());
    cam.setViewOffset(s.x, s.y, -this.versatz.x * s.x, -this.versatz.y * s.y, s.x, s.y);
    cam.updateProjectionMatrix();
  }

  entsorgen(): void {
    this.renderer.dispose();
  }
}

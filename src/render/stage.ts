import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { BedienZiel, KuchenKonfig } from '../modell/typen';
import { baueMasse, entsorgeMasse } from './masse';
import { schneideAn } from './anschnitt';
import { Belichtung } from './belichtung';
import { lichtUmgebung } from './licht';
import { buildCake, disposeCake, type CakeBuild } from './cakeBuilder';

/** Der Strahl trifft auch, was beim Anschneiden weggeschnitten oder ausgeblendet ist: Das zählt nicht. */
function sichtbar(hit: THREE.Intersection): boolean {
  for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (!o.visible) return false;
  const material = (hit.object as THREE.Mesh).material;
  const m = Array.isArray(material) ? material[hit.face?.materialIndex ?? 0] : material;
  const ebenen = m?.clippingPlanes;
  if (!ebenen?.length) return true;
  const weg = (e: THREE.Plane) => e.distanceToPoint(hit.point) < 0;
  return !(m.clipIntersection ? ebenen.every(weg) : ebenen.some(weg));
}

/**
 * The 3D stage: renderer, studio lighting, camera and the current cake.
 * Renders on demand only (when something changed or the camera moves).
 */
export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 600);
  private readonly controls: OrbitControls;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly ground: THREE.Mesh;
  private readonly belichtung: Belichtung;
  private cake: CakeBuild | null = null;
  private config: KuchenKonfig | null = null;
  private dirty = true;
  private rebuildQueued = false;
  private framed = false;
  private frameKey = '';
  /** wird aufgerufen, wenn ein Teil der Torte angeklickt wird */
  onPick: ((ziel: BedienZiel) => void) | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly tipp: HTMLDivElement;
  private hoverQueued: PointerEvent | null = null;
  private masseUid: string | null = null;
  private masseGruppe: THREE.Object3D | null = null;

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';

    this.scene.environment = lichtUmgebung(this.renderer);
    // Der größere Teil des Raumlichts kommt aus der Belichtung, damit Fugen dunkel bleiben
    this.scene.environmentIntensity = 0.34;

    this.keyLight = new THREE.DirectionalLight('#fff2e2', 1.95);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.06;
    this.keyLight.shadow.radius = 6;
    this.scene.add(this.keyLight, this.keyLight.target);

    const fill = new THREE.DirectionalLight('#dfe9ff', 0.3);
    fill.position.set(50, 25, 35);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight('#ffffff', 0.35);
    rim.position.set(10, 35, -60);
    this.scene.add(rim);

    // table: matches the background, only shows the cake's shadow
    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(400, 64).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ color: '#3a2140', opacity: 0.16 }),
    );
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.belichtung = new Belichtung(this.renderer, this.scene, this.camera, this.keyLight, 1.5, new THREE.Color('#e9e2ec'));

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.addEventListener('change', () => (this.dirty = true));

    // Klick auf einen Teil der Torte → passende Einstellung im Bedienfeld
    this.tipp = document.createElement('div');
    this.tipp.className = 'tipp';
    this.tipp.hidden = true;
    host.appendChild(this.tipp);
    const canvas = this.renderer.domElement;
    let down: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
    canvas.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || e.button !== 0) return;
      down = null;
      const z = this.pick(e);
      if (z && this.onPick) {
        this.zeigeTipp(e, z.text);
        if (e.pointerType !== 'mouse') setTimeout(() => (this.tipp.hidden = true), 1800);
        this.onPick(z);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons !== 0) {
        this.tipp.hidden = true;
        return;
      }
      this.hoverQueued = e;
    });
    canvas.addEventListener('pointerleave', () => {
      this.hoverQueued = null;
      this.tipp.hidden = true;
      canvas.style.cursor = '';
    });

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  /** Shows the given configuration (rebuild is coalesced to once per frame). */
  show(config: KuchenKonfig, mitAufbau = false): void {
    this.config = config;
    this.rebuildQueued = true;
    if (mitAufbau && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.aufbauStart = performance.now();
  }

  private aufbauStart = 0;
  private schnitt = false;

  /** Nimmt vorn ein Stück heraus, damit Teig und Füllung sichtbar werden. */
  anschneiden(an: boolean): void {
    if (an === this.schnitt) return;
    this.schnitt = an;
    this.rebuildQueued = true;
  }

  /** Beim Wechsel der Vorlage: Etagen setzen sich nacheinander, danach fällt die Deko auf die Torte. */
  private aufbauBild(): void {
    if (!this.aufbauStart || !this.cake) return;
    const t = (performance.now() - this.aufbauStart) / 1000;
    let deko = 0;
    let fertig = true;
    for (const teil of this.cake.group.children) {
      const z = teil.userData.ziel as BedienZiel | undefined;
      const koerper = z?.abschnitt === 'ueberzug' || z?.abschnitt === 'rand' || z?.anker === 'band';
      const start = z?.abschnitt === 'platte' ? 0 : koerper ? 0.06 + (z?.etage ?? 0) * 0.13 : 0.34 + Math.min(deko++, 9) * 0.06;
      const f = z?.abschnitt === 'platte' ? 1 : Math.min(1, Math.max(0, (t - start) / 0.42));
      if (f < 1) fertig = false;
      const weich = 1 - (1 - f) ** 3;
      teil.userData.y0 ??= teil.position.y;
      teil.position.y = (teil.userData.y0 as number) + (1 - weich) * (koerper ? 9 : 14);
      teil.visible = f > 0 || z?.abschnitt === 'platte';
    }
    this.dirty = true;
    if (fertig) this.aufbauStart = 0;
  }

  /** Blendet Maßpfeile für den Schriftzug mit dieser uid ein (null = ausblenden). */
  zeigeMasse(uid: string | null): void {
    if (uid === this.masseUid) return;
    this.masseUid = uid;
    this.aktualisiereMasse();
  }

  private aktualisiereMasse(): void {
    if (this.masseGruppe) {
      this.scene.remove(this.masseGruppe);
      entsorgeMasse(this.masseGruppe);
      this.masseGruppe = null;
    }
    const daten = this.masseUid ? this.cake?.masse.get(this.masseUid) : undefined;
    if (daten) {
      this.masseGruppe = baueMasse(daten);
      this.scene.add(this.masseGruppe);
    }
    this.dirty = true;
  }

  /** Finds the clickable part of the cake under the pointer. */
  private pick(e: PointerEvent): BedienZiel | null {
    if (!this.cake) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    for (const hit of this.raycaster.intersectObject(this.cake.group, true)) {
      if (!sichtbar(hit)) continue;
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.ziel) o = o.parent;
      if (o) return hit.uv && o.userData.zielBei ? (o.userData.zielBei as (uv: THREE.Vector2) => BedienZiel)(hit.uv) : (o.userData.ziel as BedienZiel);
    }
    return null;
  }

  private zeigeTipp(e: PointerEvent, text: string): void {
    const r = this.host.getBoundingClientRect();
    this.tipp.textContent = text;
    this.tipp.style.left = `${e.clientX - r.left + 14}px`;
    this.tipp.style.top = `${e.clientY - r.top + 14}px`;
    this.tipp.hidden = false;
  }

  private hover(): void {
    const e = this.hoverQueued;
    if (!e) return;
    this.hoverQueued = null;
    const z = this.pick(e);
    this.renderer.domElement.style.cursor = z ? 'pointer' : '';
    if (z) this.zeigeTipp(e, `${z.text} – klicken zum Bearbeiten`);
    else this.tipp.hidden = true;
  }

  /** Moves the camera back to the default three-quarter view. */
  resetView(): void {
    this.framed = false;
    this.frameKey = '';
    this.rebuildQueued = true;
  }

  /** The 3D model of the current cake (built on demand), e.g. for AR export. */
  get torte(): THREE.Group | null {
    // für AR und Bilder immer die ganze, fertig aufgebaute Torte
    this.aufbauStart = 0;
    if (this.schnitt) this.anschneiden(false);
    this.cake?.group.children.forEach((c) => {
      if (c.userData.y0 !== undefined) c.position.y = c.userData.y0 as number;
      c.visible = true;
    });
    if (this.rebuildQueued && this.config) {
      this.rebuildQueued = false;
      this.rebuild();
    }
    return this.cake?.group ?? null;
  }

  /** PNG of the current view. */
  snapshot(): string {
    this.aufbauStart = 0;
    this.belichtung.fertig();
    this.dirty = true;
    return this.renderer.domElement.toDataURL('image/png');
  }

  /** Image of the cake from the default view at a fixed size (works even while the preview is hidden). */
  ansichtBild(breite = 900, hoehe = 760, proben = 24): string {
    if (this.torte === null) return '';
    const alt = new THREE.Vector2();
    this.renderer.getSize(alt);
    const aspect = this.camera.aspect;
    const pos = this.camera.position.clone();
    this.renderer.setSize(breite, hoehe, false);
    this.camera.aspect = breite / hoehe;
    this.camera.updateProjectionMatrix();
    this.belichtung.fertig(proben);
    const bild = this.renderer.domElement.toDataURL('image/png');
    this.renderer.setSize(alt.x, alt.y, false);
    this.camera.aspect = aspect;
    this.camera.position.copy(pos);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    return bild;
  }

  private rebuild(): void {
    if (!this.config) return;
    if (this.cake) {
      this.scene.remove(this.cake.group);
      disposeCake(this.cake.group);
    }
    this.cake = buildCake(this.config, () => (this.rebuildQueued = true));
    if (this.schnitt) schneideAn(this.cake, this.config);
    this.glanz(this.cake.group);
    this.scene.add(this.cake.group);
    this.frame(this.cake);
    this.aktualisiereMasse();
    this.dirty = true;
  }

  /** Metall und Glasur spiegeln den Raum in voller Stärke. */
  private glanz(gruppe: THREE.Object3D): void {
    gruppe.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
      if (!m || Array.isArray(m) || !m.isMeshStandardMaterial) return;
      const metall = m.metalness > 0.5;
      if (!metall && !(m.clearcoat >= 0.3)) return;
      m.envMap = this.scene.environment;
      m.envMapIntensity = metall ? 1.15 : 0.6;
    });
  }

  /** Fits lights and (when the overall size changed) the camera to the cake. */
  private frame(cake: CakeBuild): void {
    const reach = Math.max(cake.radius * 1.25, cake.height * 0.75);
    const target = new THREE.Vector3(0, cake.height * 0.42, 0);

    // key light from the upper left front: shadows fall to the right and stay visible
    this.keyLight.position.set(-reach * 1.9, cake.height + reach * 1.7, reach * 1.25);
    this.keyLight.target.position.copy(target);
    const cam = this.keyLight.shadow.camera;
    const extent = Math.max(cake.radius * 1.9, cake.height * 1.2);
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = 1;
    cam.far = (cake.height + reach * 2.4) * 3;
    cam.updateProjectionMatrix();
    this.belichtung.einrichten(this.keyLight.position, target, extent);

    // only re-frame the camera when the cake's overall size class changes, so that
    // adjusting a slider does not fight the user's own view
    const key = `${Math.round(cake.radius / 3)}:${Math.round(cake.height / 4)}`;
    if (this.framed && key === this.frameKey) return;
    this.frameKey = key;

    const aspect = this.camera.aspect;
    const fov = (this.camera.fov * Math.PI) / 180;
    const fitHeight = (cake.height * 0.62 + cake.radius * 0.55) / Math.tan(fov / 2);
    const fitWidth = (cake.radius * 1.12) / (Math.tan(fov / 2) * aspect);
    const distance = Math.max(fitHeight, fitWidth) * 1.12;
    const azimuth = this.framed ? this.controls.getAzimuthalAngle() : 0.42;
    const polar = this.framed ? this.controls.getPolarAngle() : 1.05;
    this.controls.target.copy(target);
    this.camera.position.set(
      target.x + distance * Math.sin(polar) * Math.sin(azimuth),
      target.y + distance * Math.cos(polar),
      target.z + distance * Math.sin(polar) * Math.cos(azimuth),
    );
    this.controls.minDistance = distance * 0.45;
    this.controls.maxDistance = distance * 1.9;
    this.controls.update();
    this.framed = true;
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // a different aspect ratio needs a different camera distance
    if (this.framed) {
      this.frameKey = '';
      if (this.cake) this.frame(this.cake);
    }
    this.dirty = true;
  }

  private tick(): void {
    this.hover();
    if (this.rebuildQueued) {
      this.rebuildQueued = false;
      this.rebuild();
    }
    this.aufbauBild();
    this.controls.update();
    if (this.dirty) this.render();
    else if (this.belichtung.offen && this.cake) this.belichtung.sammle();
  }

  private render(): void {
    this.dirty = false;
    this.belichtung.sofort();
  }
}

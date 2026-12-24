import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * Belichtung wie beim Fotografieren: Solange sich etwas bewegt, wird jedes Bild einmal gezeichnet.
 * Steht die Torte still, sammeln sich viele leicht versetzte Aufnahmen zu einem Bild: Das Fensterlicht
 * wandert dabei über seine Fläche und das Raumlicht kommt nacheinander aus allen Richtungen. So
 * entstehen weiche Schatten und die dunklen Fugen unter Tupfen, Früchten und Etagen von selbst.
 */

const PROBEN = 48;
/** auf langsamen Geräten reichen weniger Aufnahmen */
const PROBEN_LANGSAM = 14;
/** halbe Breite des Fensters, von der Torte aus gesehen (Bogenmaß) */
const FENSTER = 0.17;

/** Halton-Folge: verteilt wenige Punkte gleichmäßig zwischen 0 und 1 */
function halton(i: number, basis: number): number {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= basis;
    r += f * (i % basis);
    i = Math.floor(i / basis);
  }
  return r;
}

const VERTEX = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export class Belichtung {
  readonly himmel: THREE.DirectionalLight;
  private readonly raumlicht: THREE.HemisphereLight;
  private live: THREE.WebGLRenderTarget | null = null;
  private probe: THREE.WebGLRenderTarget | null = null;
  private summe: THREE.WebGLRenderTarget | null = null;
  private readonly mischer: FullScreenQuad;
  private readonly ausgabe: FullScreenQuad;
  private readonly mischMaterial: THREE.ShaderMaterial;
  private readonly ausgabeMaterial: THREE.ShaderMaterial;
  private readonly moeglich: boolean;
  private n = 0;
  private dauer = 0;
  private readonly fensterOrt = new THREE.Vector3();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly fenster: THREE.DirectionalLight,
    private readonly raumStaerke: number,
    readonly hintergrund: THREE.Color,
  ) {
    this.moeglich = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.raumlicht = new THREE.HemisphereLight('#fffaf6', '#000000', raumStaerke * 0.5);
    this.himmel = new THREE.DirectionalLight('#fffaf6', 0);
    this.himmel.castShadow = this.moeglich;
    this.himmel.shadow.mapSize.set(1024, 1024);
    this.himmel.shadow.bias = -0.0006;
    this.himmel.shadow.normalBias = 0.05;
    this.himmel.shadow.radius = 2;
    scene.add(this.raumlicht, this.himmel, this.himmel.target);

    this.mischMaterial = new THREE.ShaderMaterial({
      uniforms: { bild: { value: null } },
      vertexShader: VERTEX,
      fragmentShader: 'uniform sampler2D bild; varying vec2 vUv; void main(){ gl_FragColor=min(texture2D(bild,vUv),vec4(24.)); }',
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ConstantAlphaFactor,
      blendDst: THREE.OneMinusConstantAlphaFactor,
    });
    this.mischer = new FullScreenQuad(this.mischMaterial);
    this.ausgabeMaterial = new THREE.ShaderMaterial({
      uniforms: { live: { value: null }, summe: { value: null }, anteil: { value: 0 }, grund: { value: hintergrund } },
      vertexShader: VERTEX,
      fragmentShader: `uniform sampler2D live; uniform sampler2D summe; uniform float anteil; uniform vec3 grund; varying vec2 vUv;
        void main(){
          vec4 c=mix(texture2D(live,vUv),texture2D(summe,vUv),anteil);
          gl_FragColor=vec4(c.a>.0001?c.rgb/c.a:vec3(0.),1.);
          #include <tonemapping_fragment>
          gl_FragColor.rgb=mix(grund,gl_FragColor.rgb,clamp(c.a,0.,1.));
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.ausgabe = new FullScreenQuad(this.ausgabeMaterial);
    renderer.setClearColor(0x000000, 0);
  }

  /** Lichter und Schattenkameras auf die Größe der Torte einstellen. */
  einrichten(fensterOrt: THREE.Vector3, ziel: THREE.Vector3, ausdehnung: number): void {
    this.fensterOrt.copy(fensterOrt);
    this.himmel.target.position.copy(ziel);
    const k = this.himmel.shadow.camera;
    k.left = k.bottom = -ausdehnung;
    k.right = k.top = ausdehnung;
    k.near = 1;
    k.far = ausdehnung * 6;
    k.updateProjectionMatrix();
    this.himmel.userData.abstand = ausdehnung * 3;
  }

  private ziele(): void {
    const g = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.live && this.live.width === g.x && this.live.height === g.y) return;
    this.entsorge();
    const neu = (samples: number, tiefe: boolean) => new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, samples, depthBuffer: tiefe });
    this.live = neu(4, true);
    this.probe = neu(0, true);
    this.summe = neu(0, false);
  }

  private entsorge(): void {
    for (const z of [this.live, this.probe, this.summe]) z?.dispose();
    this.live = this.probe = this.summe = null;
  }

  /** Ein Bild sofort zeichnen und die Sammlung neu beginnen. */
  sofort(): void {
    this.n = 0;
    if (!this.moeglich) {
      this.scene.background = this.hintergrund;
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.ziele();
    this.himmel.intensity = 0;
    this.himmel.shadow.autoUpdate = false;
    this.raumlicht.intensity = this.raumStaerke * 0.5;
    this.fenster.position.copy(this.fensterOrt);
    this.renderer.setRenderTarget(this.live);
    this.renderer.render(this.scene, this.camera);
    this.zeige(0);
  }

  /** Zeigt an, ob weitere Aufnahmen das Bild noch verbessern. */
  get offen(): boolean {
    return this.moeglich && this.n < (this.n >= 4 && this.dauer / this.n > 70 ? PROBEN_LANGSAM : PROBEN);
  }

  /** Eine weitere Aufnahme einsammeln. */
  sammle(zeigen = true, gesamt = PROBEN): void {
    if (!this.moeglich) return;
    const beginn = performance.now();
    this.ziele();
    const i = this.n + 1;
    const a = halton(i, 2);
    const b = halton(i, 3);
    // Raumlicht: gleichmäßig über die Halbkugel
    const hoch = 0.06 + 0.94 * a;
    const flach = Math.sqrt(1 - hoch * hoch);
    const w = b * Math.PI * 2;
    const abstand = this.himmel.userData.abstand as number;
    this.himmel.position.set(Math.cos(w) * flach, hoch, Math.sin(w) * flach).multiplyScalar(abstand).add(this.himmel.target.position);
    this.himmel.intensity = this.raumStaerke;
    this.himmel.shadow.autoUpdate = true;
    this.raumlicht.intensity = 0;
    // Fensterlicht: ein Punkt auf der Fensterfläche
    const richtung = this.fensterOrt.clone().sub(this.fenster.target.position);
    const l = richtung.length();
    const quer = new THREE.Vector3(0, 1, 0).cross(richtung).normalize();
    const auf = richtung.clone().cross(quer).normalize();
    this.fenster.position
      .copy(this.fensterOrt)
      .addScaledVector(quer, (halton(i, 5) - 0.5) * 2 * FENSTER * l)
      .addScaledVector(auf, (halton(i, 7) - 0.5) * 2 * FENSTER * l);
    const g = this.probe!;
    this.camera.setViewOffset(g.width, g.height, halton(i, 11) - 0.5, halton(i, 13) - 0.5, g.width, g.height);
    this.renderer.setRenderTarget(g);
    this.renderer.render(this.scene, this.camera);
    this.camera.clearViewOffset();

    this.mischMaterial.uniforms.bild.value = g.texture;
    this.mischMaterial.blendAlpha = 1 / i;
    this.renderer.setRenderTarget(this.summe);
    const auto = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.mischer.render(this.renderer);
    this.renderer.autoClear = auto;
    this.n = i;
    this.fenster.position.copy(this.fensterOrt);
    this.dauer = i === 1 ? 0 : this.dauer + performance.now() - beginn;
    if (zeigen) this.zeige(THREE.MathUtils.smoothstep(i, 1, Math.min(12, gesamt)));
  }

  /** Fertiges Bild in einem Zug, z. B. für Anfrage und Druck. */
  fertig(proben = 24): void {
    this.sofort();
    if (!this.moeglich) return;
    for (let i = 0; i < proben; i++) this.sammle(false);
    this.zeige(1);
  }

  private zeige(anteil: number): void {
    const u = this.ausgabeMaterial.uniforms;
    u.live.value = this.live!.texture;
    u.summe.value = this.summe!.texture;
    u.anteil.value = anteil;
    this.renderer.setRenderTarget(null);
    this.ausgabe.render(this.renderer);
  }
}

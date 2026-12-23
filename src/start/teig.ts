import * as THREE from 'three';

/** Uniforms einer Teigoberfläche; alle Werte werden je Bild gesetzt. */
export interface TeigWerte {
  uZeit: { value: number };
  /** Winkel des Schneebesens */
  uPhi: { value: number };
  /** Stärke der Rührspur */
  uSpur: { value: number };
  /** 0 = Schlieren aus Eigelb und Mehl, 1 = glatt */
  uGlatt: { value: number };
  /** Ringe vom einlaufenden Teig */
  uRinge: { value: number };
  /** Wölbung beim Backen in cm */
  uKuppel: { value: number };
  /** 0 = roher Teig, 1 = goldbraun */
  uBraun: { value: number };
  uR: { value: number };
}

const HOEHE = /* glsl */ `
uniform float uZeit, uPhi, uSpur, uRinge, uKuppel, uR, uBraun;
float teigH(vec2 p){
  float r = length(p);
  float a = atan(p.x, p.y);
  float hinter = mod(uPhi - a, 6.2831853);
  float spur = sin(r*2.15 + hinter*2.0) * exp(-hinter*0.2) * smoothstep(0.4,1.8,r) * smoothstep(uR, uR*0.72, r);
  vec2 w = vec2(sin(uPhi), cos(uPhi)) * uR * 0.42;
  float d = length(p-w);
  float delle = -1.0*exp(-d*d/4.5) + 0.42*exp(-(d-2.9)*(d-2.9)*0.8);
  float ringe = sin(r*2.6 - uZeit*8.0) * exp(-r*0.3) * 0.16 + 0.75*exp(-r*r*0.5);
  float kuppel = uKuppel * (1.0 - r*r/(uR*uR)) + uBraun * 0.09 * (sin(p.x*1.7+p.y*.6)*sin(p.y*1.45-p.x*.3) + .5*sin(p.x*3.9)*sin(p.y*4.3));
  float randhoch = 0.16 * smoothstep(uR-0.7, uR, r) * (1.0-uBraun);
  return uSpur*(0.23*spur + delle) + uRinge*ringe + kuppel + randhoch;
}`;

const RAUSCHEN = /* glsl */ `
uniform float uGlatt; uniform float uBraun; uniform float uR; uniform float uPhi;
varying vec2 vTeig;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`;

export function teigFlaeche(R: number): { mesh: THREE.Mesh; werte: TeigWerte } {
  const werte: TeigWerte = {
    uZeit: { value: 0 }, uPhi: { value: 0 }, uSpur: { value: 0 }, uGlatt: { value: 1 },
    uRinge: { value: 0 }, uKuppel: { value: 0 }, uBraun: { value: 0 }, uR: { value: R },
  };
  const material = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.28 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, werte);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vTeig;\n${HOEHE}`)
      .replace('#include <beginnormal_vertex>', `
        vec2 tp = position.xz; float e = 0.12;
        float h0 = teigH(tp);
        vec3 objectNormal = normalize(vec3(teigH(tp-vec2(e,0.)) - teigH(tp+vec2(e,0.)), 2.0*e, teigH(tp-vec2(0.,e)) - teigH(tp+vec2(0.,e))));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y + h0, position.z); vTeig = tp;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${RAUSCHEN}`)
      .replace('#include <color_fragment>', `
        float tr = length(vTeig); float ta = atan(vTeig.x, vTeig.y);
        vec2 q = vTeig*0.42; q += 1.3*vec2(vn(q+uPhi*.05), vn(q+7.3));
        float st = sin(tr*1.55 + ta*2.0 - uPhi*0.3 + 5.0*vn(q));
        vec3 roh = vec3(0.905,0.735,0.395);
        vec3 schlieren = mix(roh, vec3(0.93,0.49,0.065), smoothstep(.35,.95,st));
        schlieren = mix(schlieren, vec3(0.97,0.92,0.82), smoothstep(.3,.95,-st)*.9);
        vec3 farbe = mix(schlieren, roh, uGlatt);
        float poren = vn(vTeig*7.0)*.55 + vn(vTeig*17.0)*.45;
        float fleck = vn(vTeig*.55+3.)*.6 + vn(vTeig*1.7)*.4;
        vec3 gold = mix(vec3(0.54,0.29,0.105), vec3(0.27,0.11,0.035), smoothstep(uR*.55,uR,tr)*.75 + (fleck-.5)*.7);
        gold *= .62 + .62*poren;
        diffuseColor.rgb = mix(farbe, gold, uBraun);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.86, uBraun);')
      .replace('#include <clearcoat_physical_fragment>', '')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= (1.0 - uBraun);\n#endif');
  };
  const ringe = 64;
  const seg = 144;
  const pos: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let j = 1; j <= ringe; j++) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push(Math.sin(a) * R * (j / ringe), 0, Math.cos(a) * R * (j / ringe));
  }
  for (let i = 0; i < seg; i++) index.push(0, 1 + i, 1 + ((i + 1) % seg));
  for (let j = 0; j < ringe - 1; j++) for (let i = 0; i < seg; i++) {
    const a = 1 + j * seg + i, b = 1 + j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return { mesh, werte };
}

/** Teigstrahl von der Schüssel in die Form; die Geometrie wird je Bild neu gesetzt. */
export class Strahl {
  readonly mesh: THREE.Mesh;
  private readonly n = 34;
  private readonly m = 18;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.n + 1) * this.m * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < this.n; i++) for (let j = 0; j < this.m; j++) {
      const a = i * this.m + j, b = i * this.m + ((j + 1) % this.m);
      index.push(a, b, a + this.m, b, b + this.m, a + this.m);
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.905, 0.735, 0.395), roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide }));
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** @param s0 Anfang, @param s1 Ende des sichtbaren Teils (0 = Lippe, 1 = Form) */
  setze(von: THREE.Vector3, bis: THREE.Vector3, s0: number, s1: number, zeit: number): void {
    this.mesh.visible = s1 - s0 > 0.01;
    if (!this.mesh.visible) return;
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= this.n; i++) {
      const s = s0 + ((s1 - s0) * i) / this.n;
      // Wurfparabel: anfangs seitlich, dann senkrecht
      const x = von.x + (bis.x - von.x) * (1 - (1 - s) ** 2.4);
      const y = von.y + (bis.y - von.y) * s ** 1.65;
      const z = von.z + (bis.z - von.z) * s;
      const wackel = 0.09 * s * Math.sin(zeit * 5 - s * 9);
      const breit = 0.62 + 2.1 * (1 - s) ** 5;
      const dick = 0.6 + 0.12 * Math.sin(s * 22 - zeit * 13) * s + 0.55 * Math.max(0, s - 0.9) * 10 * 0.6;
      const ende = Math.min(1, (s1 - s) * 14 + (s1 >= 1 ? 1 : 0.05)) * Math.min(1, (s - s0) * 14 + (s0 <= 0 ? 1 : 0.05));
      for (let j = 0; j < this.m; j++) {
        const a = (j / this.m) * Math.PI * 2;
        p.setXYZ(i * this.m + j, x + Math.cos(a) * dick * ende + wackel, y + (s < 0.12 ? Math.cos(a) * 0.35 * ende : 0), z + Math.sin(a) * breit * ende);
      }
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

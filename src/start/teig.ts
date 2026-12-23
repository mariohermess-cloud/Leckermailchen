import * as THREE from 'three';

/** Uniforms einer Teigoberfläche; alle Werte werden je Bild gesetzt. */
export interface TeigWerte {
  uZeit: { value: number };
  /** Winkel des Schneebesens */
  uPhi: { value: number };
  /** Stärke der Rührspur */
  uSpur: { value: number };
  /** Drehung der gesamten Masse */
  uDreh: { value: number };
  /** 0 = Schlieren aus Eigelb und Mehl, 1 = glatt */
  uGlatt: { value: number };
  /** Eigelbe: Ort im ruhenden Teig (x, z), Anteil ausgelaufen, Verwicklung im Bogenmaß */
  uDotter: { value: THREE.Vector4[] };
  /** Mehl: Menge auf der Oberfläche, Verwicklung */
  uMehl: { value: THREE.Vector2 };
  /** Ringe vom einlaufenden Teig */
  uRinge: { value: number };
  /** Rand fällt nach unten ab, solange der Teig in der Form noch auseinanderläuft (cm) */
  uAbfall: { value: number };
  /** Wölbung beim Backen in cm */
  uKuppel: { value: number };
  /** 0 = roher Teig, 1 = goldbraun */
  uBraun: { value: number };
  uR: { value: number };
}

/** Farbe des fertigen rohen Teigs (linear) */
const ROH = [0.9, 0.73, 0.4] as const;

const HOEHE = /* glsl */ `
uniform float uZeit, uPhi, uSpur, uRinge, uKuppel, uR, uBraun, uAbfall;
float teigH(vec2 p){
  float r = length(p);
  float a = atan(p.x, p.y);
  float hinter = mod(uPhi - a, 6.2831853);
  float spur = sin(r*2.15 + hinter*2.0) * exp(-hinter*0.2) * smoothstep(0.4,1.8,r) * smoothstep(uR, uR*0.72, r);
  vec2 w = vec2(sin(uPhi), cos(uPhi)) * uR * 0.42;
  float d = length(p-w);
  float delle = -1.0*exp(-d*d/4.5) + 0.42*exp(-(d-2.9)*(d-2.9)*0.8);
  // Teigband legt sich in Schlaufen übereinander und läuft wieder glatt
  float ringe = sin(r*2.6 - uZeit*7.0 + a) * exp(-r*0.3) * 0.17 + (0.75 + 0.18*sin(uZeit*9.0+a*2.0))*exp(-r*r*0.5);
  float kuppel = uKuppel * (1.0 - r*r/(uR*uR)) + uBraun * 0.09 * (sin(p.x*1.7+p.y*.6)*sin(p.y*1.45-p.x*.3) + .5*sin(p.x*3.9)*sin(p.y*4.3));
  float randhoch = 0.16 * smoothstep(uR-0.7, uR, r) * (1.0-uBraun);
  float q = r/uR; q *= q; q *= q;
  return uSpur*(0.23*spur + delle) + uRinge*ringe + kuppel + randhoch - uAbfall*q*q;
}`;

const FARBE = /* glsl */ `
uniform float uGlatt, uBraun, uR, uDreh; uniform vec4 uDotter[3]; uniform vec2 uMehl;
varying vec2 vTeig;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec2 dreh(vec2 p, float a){ float s=sin(a), c=cos(a); return vec2(p.x*c-p.y*s, p.x*s+p.y*c); }
// Wo war dieser Punkt, bevor der Besen ihn mitgenommen hat? Am stärksten zieht er auf seiner Bahn.
vec2 zurueck(vec2 p, float w){
  float r = length(p);
  float z = exp(-(r-4.1)*(r-4.1)/7.5);
  float f = min(1.0, w*0.28);
  vec2 q = p + f*0.75*(vec2(vn(p*0.75+3.1), vn(p*0.75+11.7))-0.5) + f*0.28*(vec2(vn(p*2.3+5.0), vn(p*2.3+1.7))-0.5);
  return dreh(q, w*z);
}
float blasen(vec2 p, float dichte){
  vec2 i=floor(p), f=fract(p)-0.5; float z=h21(i+0.7);
  vec2 o=(vec2(h21(i),h21(i+3.3))-0.5)*0.5; float d=length(f-o), g=0.08+0.17*h21(i+9.1);
  return step(1.0-dichte,z)*(smoothstep(g,g*0.72,d)*0.55 - 0.9*smoothstep(g*0.75,g*0.2,d));
}`;

export function teigFlaeche(R: number): { mesh: THREE.Mesh; werte: TeigWerte } {
  const werte: TeigWerte = {
    uZeit: { value: 0 }, uPhi: { value: 0 }, uSpur: { value: 0 }, uDreh: { value: 0 }, uGlatt: { value: 1 },
    uDotter: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uMehl: { value: new THREE.Vector2() },
    uRinge: { value: 0 }, uAbfall: { value: 0 }, uKuppel: { value: 0 }, uBraun: { value: 0 }, uR: { value: R },
  };
  const material = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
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
      .replace('#include <common>', `#include <common>\n${FARBE}`)
      .replace('#include <color_fragment>', `
        float tr = length(vTeig);
        vec2 ruhe = dreh(vTeig, uDreh);
        vec3 roh = vec3(${ROH.join(',')});
        // Eigelb läuft aus und wird vom Besen in immer feinere Bänder gezogen
        float gelb = 0.0, dick = 0.0;
        for (int i=0;i<3;i++){
          vec4 y = uDotter[i];
          vec2 q = zurueck(ruhe, y.w) - y.xy;
          float d = length(q);
          float rad = 1.75 + 0.25*y.z;
          gelb = max(gelb, y.z*smoothstep(rad, rad-0.55, d));
          dick = max(dick, y.z*smoothstep(rad*0.8, 0.0, d));
        }
        float rein = 1.0-uGlatt;
        vec3 hell = mix(vec3(0.93,0.85,0.66), roh, smoothstep(0.0,0.75,uGlatt));
        vec3 dotter = mix(vec3(0.96,0.44,0.028), vec3(0.88,0.30,0.008), dick);
        vec3 farbe = mix(hell, mix(roh, dotter, smoothstep(0.0,0.7,rein)), gelb*smoothstep(0.0,0.4,rein));
        // Mehl liegt erst als Puder obenauf und wird dann untergezogen
        vec2 mq = zurueck(ruhe, uMehl.y) - vec2(-1.6,-0.6);
        float haufen = smoothstep(4.6,1.0,length(mq) + 1.5*(vn(mq*1.6)-0.5));
        float mehl = uMehl.x*clamp(haufen*1.7 - 0.6*vn(mq*5.5) + 0.25*haufen*vn(mq*15.0), 0.0, 1.0);
        farbe = mix(farbe, vec3(0.96,0.94,0.89), mehl);
        // Backen: der Rand wird zuerst fest und braun, die Mitte folgt
        float poren = vn(vTeig*7.0)*.55 + vn(vTeig*17.0)*.45;
        float fleck = vn(vTeig*.55+3.)*.6 + vn(vTeig*1.7)*.4;
        float front = clamp(uBraun*2.1 - 1.1*(1.0-tr/uR) + 0.35*(fleck-0.5)*step(0.001,uBraun), 0.0, 1.0) * smoothstep(0.0,0.12,uBraun);
        float fest = smoothstep(0.0,0.45,front);
        vec3 gold = mix(vec3(0.60,0.33,0.115), vec3(0.27,0.11,0.035), smoothstep(uR*.6,uR,tr)*.7 + (fleck-.5)*.6);
        gold *= .62 + .62*poren;
        vec3 blass = vec3(0.86,0.64,0.30)*(0.86+0.2*poren);
        diffuseColor.rgb = mix(mix(farbe, blass, fest), gold, smoothstep(0.35,1.0,front));
        float relief = 0.10*gelb*rein + 0.05*dick*rein + 0.10*mehl*(0.6+0.8*vn(mq*9.0))
          + 0.085*(blasen(ruhe*1.15,0.16)+0.6*blasen(ruhe*2.3+4.0,0.13))*smoothstep(0.35,0.8,uGlatt)*(1.0-smoothstep(0.5,1.0,front))
          + 0.10*fest*poren;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, 0.14, gelb*rein), 0.9, max(fest, mehl));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx);
          float det=dot(sx,r1); normal=normalize(abs(det)*normal - sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2)); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= (1.0 - max(fest, mehl));\n#endif');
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

  constructor(farbe = new THREE.Color(...ROH), private readonly dicke = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.n + 1) * this.m * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < this.n; i++) for (let j = 0; j < this.m; j++) {
      const a = i * this.m + j, b = i * this.m + ((j + 1) % this.m);
      index.push(a, b, a + this.m, b, b + this.m, a + this.m);
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: farbe, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide }));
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
      const breit = this.dicke * (0.62 + 2.1 * (1 - s) ** 5);
      const dick = this.dicke * (0.6 + 0.12 * Math.sin(s * 22 - zeit * 13) * s + 0.55 * Math.max(0, s - 0.9) * 10 * 0.6);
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

import * as THREE from 'three';

/**
 * Lichtumgebung wie am Fototisch: heller Raum, ein großes Fenster links vorn, ein schmaler
 * Aufheller rechts und eine Lichtdecke. Glasur, Früchte und Metall spiegeln dadurch weiche
 * Fensterflächen statt eines leeren Raums.
 */
export function lichtUmgebung(renderer: THREE.WebGLRenderer): THREE.Texture {
  const raum = new THREE.Scene();
  const flaeche = (b: number, h: number, staerke: number, farbe: string, ort: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(farbe).multiplyScalar(staerke), side: THREE.DoubleSide }));
    m.position.set(...ort);
    m.lookAt(0, 0, 0);
    raum.add(m);
  };
  const kugel = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h=vP.y; vec3 c=mix(vec3(.94,.91,.95), vec3(.44,.39,.38), smoothstep(.12,.62,h)); c=mix(vec3(.80,.75,.80), c, smoothstep(-.35,.05,h)); gl_FragColor=vec4(c,1.); }',
    }),
  );
  raum.add(kugel);
  // Fenster mit Sprossen: vier Scheiben
  for (const [dx, dy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) flaeche(3.1, 3.7, 9, '#fff7ec', [-9 + dx * 1.35, 8 + dy * 2, 8 + dx * 1.35]);
  flaeche(2.2, 9, 3.2, '#efe9ff', [12, 5, 3]);
  flaeche(12, 5, 2.6, '#ffffff', [0, 14, -3]);
  // Heller Streifen hinter der Torte: liegt als weicher Glanz auf Glasur und Tellern
  flaeche(9, 3.2, 2.2, '#fff4ea', [-7, 9.5, -12]);
  flaeche(9, 2, 1.8, '#ffe9d6', [2, 3, -14]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const t = pmrem.fromScene(raum, 0.012).texture;
  pmrem.dispose();
  raum.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
  return t;
}

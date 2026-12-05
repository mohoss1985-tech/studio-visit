// Engine A · fx: cached canvas-generated radial textures and the meshes built from them.
import * as THREE from 'three';

const cache = {};
function canvasTex(key, size, draw) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return (cache[key] = t);
}
const radial = (stops) => (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`));
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
};
// smooth falloff (approx. gaussian) so there is no visible disc edge
const SOFT = [[0, 1], [0.15, 0.78], [0.35, 0.45], [0.6, 0.16], [0.82, 0.04], [1, 0]];

export function poolTexture() { return canvasTex('pool', 256, radial(SOFT)); }
export function glowTexture() { return canvasTex('glow', 128, radial([[0, 1], [0.1, 0.7], [0.3, 0.25], [0.6, 0.06], [1, 0]])); }

// soft rounded-rect shadow built from stacked low-alpha rects (no ctx.filter: iOS safe)
function shadowTexture() {
  return canvasTex('shadow', 128, (g, s) => {
    g.clearRect(0, 0, s, s);
    const steps = 22;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);              // 0 = outer, 1 = core
      const inset = 4 + t * (s * 0.30);
      const r = Math.max(2, s * 0.26 * (1 - t * 0.6));
      g.fillStyle = `rgba(0,0,0,${0.075})`;
      g.beginPath();
      g.roundRect ? g.roundRect(inset, inset, s - 2 * inset, s - 2 * inset, r) : g.rect(inset, inset, s - 2 * inset, s - 2 * inset);
      g.fill();
    }
  });
}

/** Dark soft shadow under furniture, lies flat at y=0.003. Size is the object footprint. */
export function contactShadow(w, d, opacity = 0.35) {
  const m = new THREE.MeshBasicMaterial({
    map: shadowTexture(), color: 0x000000, transparent: true, opacity,
    depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const k = 1.3;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * k + 0.06, d * k + 0.06), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.003;
  mesh.renderOrder = 1;
  mesh.userData.noPick = true;
  return mesh;
}

/** Additive warm light pool. Default lies on the floor; pass {wall:true} for a vertical decal. */
export function lightPool(radius = 0.9, { color = 0xffe6c4, opacity = 0.2, wall = false } = {}) {
  const m = new THREE.MeshBasicMaterial({
    map: poolTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), m);
  if (!wall) { mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.006; }
  mesh.renderOrder = 2;
  mesh.userData.noPick = true;
  return mesh;
}

/** Additive glow billboard for downlights / lamps. */
export function glowSprite(size = 0.5, { color = 0xfff0d8, opacity = 0.55 } = {}) {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false,
  });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  s.userData.noPick = true;
  return s;
}

/** Extra: dark gradient strip for wall-floor / wall-ceiling joins. Vertical plane, length along local x,
 *  gradient dark at the bottom edge fading up. Rotate/flip to taste. */
export function edgeShade(length, height = 0.12, opacity = 0.28) {
  const tex = canvasTex('edge', 64, (g, s) => {
    const gr = g.createLinearGradient(0, s, 0, 0);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const m = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(length, height), m);
  mesh.userData.noPick = true;
  return mesh;
}

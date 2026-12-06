// Engine A · materials. MeshStandardMaterial only. Hexes/roughness from research/04.
import * as THREE from 'three';

const TEX_SIZE = 1.2; // metres covered by one texture tile

function fabricNormal(size = 256, weave = 16) {
  // procedural woven-cloth height map -> tangent-space normal map on a canvas
  const h = new Float32Array(size * size);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cell = size / weave;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / cell) % 1, v = (y / cell) % 1;
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
    const over = (gx + gy) % 2 === 0;
    const a = Math.sin(Math.PI * u), b = Math.sin(Math.PI * v);
    h[y * size + x] = (over ? a * (0.6 + 0.4 * b) : b * (0.6 + 0.4 * a)) * 0.7 + rnd() * 0.3;
  }
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export async function loadMaterials(base = 'textures/') {
  const loader = new THREE.TextureLoader();
  const load = (file, srgb) => new Promise((res) => {
    loader.load(base + file, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      res(t);
    }, undefined, () => res(null));   // a missing texture must never break the scene
  });
  const set = async (name) => ({
    map: await load(`${name}-120x120cm.jpg`, true),
    rough: await load(`${name}-120x120cm-roughness.jpg`, false),
  });
  const [floor, walnutT, quartzT, bathT] = await Promise.all([
    set('floor-tile-60x60'), set('walnut-veneer-vertical'), set('quartz-white'), set('bath-tile')]);

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const textured = (t, { fallback, ...o }) => {
    const m = std({ color: 0xffffff, roughness: t.rough ? 1 : o.roughness, metalness: 0,
      map: t.map || null, roughnessMap: t.rough || null });
    if (!t.map && fallback) m.color.set(fallback);
    m.userData.texSize = TEX_SIZE;
    return m;
  };
  const fabN = fabricNormal();

  const M = {
    floorTile: textured(floor, { roughness: 0.35, fallback: 0xcbcac4 }),
    wall: std({ color: 0xd6cbb8, roughness: 0.9 }),
    ceiling: std({ color: 0xefefec, roughness: 0.95 }),
    skirting: std({ color: 0xa9a7a1, roughness: 0.6 }),
    walnut: textured(walnutT, { roughness: 0.5, fallback: 0x4a382d }),
    walnutDark: (() => { const m = textured(walnutT, { roughness: 0.5, fallback: 0x3a2b22 }); m.color.set(0xa89a92); return m; })(),
    quartz: textured(quartzT, { roughness: 0.22, fallback: 0xeae9e5 }),
    blackMetal: std({ color: 0x1d1c24, roughness: 0.5, metalness: 0.6, envMapIntensity: 1.0 }),
    blackMatte: std({ color: 0x1e1e22, roughness: 0.55 }),
    frostedGlass: std({ color: 0xaeb8bd, roughness: 0.6 }),
    darkGlass: std({ color: 0x515a60, roughness: 0.1, metalness: 0.2, envMapIntensity: 1.0 }),
    clearGlass: std({ color: 0xdde8ee, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }),
    mirror: std({ color: 0xd9d5cc, roughness: 0.02, metalness: 1, envMapIntensity: 1.0 }),
    ceramic: std({ color: 0xf3f1ec, roughness: 0.1, envMapIntensity: 0.6 }),
    bathTile: textured(bathT, { roughness: 0.45, fallback: 0xbdb3a3 }),
    chrome: std({ color: 0xd8d8da, roughness: 0.08, metalness: 1, envMapIntensity: 1.0 }),
    whiteGloss: std({ color: 0xf4f3f0, roughness: 0.15 }),
    whiteMatte: std({ color: 0xeae8e3, roughness: 0.85 }),
    whiteLaminate: std({ color: 0xedebe6, roughness: 0.45 }),
    greyLaminate: std({ color: 0x8e8d89, roughness: 0.5 }),
    fabricDarkGrey: std({ color: 0x3e3f42, roughness: 0.97, normalMap: fabN, normalScale: new THREE.Vector2(0.55, 0.55) }),
    fabricLinen: std({ color: 0xd2c8b6, roughness: 0.95, normalMap: fabN, normalScale: new THREE.Vector2(0.45, 0.45) }),
    sheetWhite: std({ color: 0xf2f0eb, roughness: 0.9 }),
    oakLight: std({ color: 0xc9a978, roughness: 0.6 }),
    rubberBlack: std({ color: 0x1a1a1b, roughness: 0.85 }),
    screenBlack: std({ color: 0x050506, roughness: 0.12, metalness: 0.3 }),
    emissiveWarm: std({ color: 0x222018, emissive: 0xfff1de, emissiveIntensity: 1.6, roughness: 0.5 }),
    plant: std({ color: 0x4a6b3a, roughness: 0.8 }),
    artPrint: std({ color: 0xd8cfc0, roughness: 0.9 }),
  };
  fabN.repeat.set(1, 1);
  M.fabricDarkGrey.userData.texSize = 0.4;
  M.fabricLinen.userData.texSize = 0.4;
  M.fabricDarkGrey.normalMap.repeat.set(3, 3);   // sensible default if used without M.repeat
  for (const k in M) M[k].name = k;

  /** Clone `mat` with texture repeat set for a surface of wMetres x hMetres.
   *  For 120 cm textures: repeat = size/1.2. Maps are cloned so surfaces do not fight over .repeat. */
  M.repeat = function (mat, wMetres, hMetres) {
    const c = mat.clone();
    const s = (mat.userData && mat.userData.texSize) || TEX_SIZE;
    for (const slot of ['map', 'roughnessMap', 'normalMap']) {
      if (!mat[slot]) continue;
      const t = mat[slot].clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(wMetres / s, hMetres / s);
      t.needsUpdate = true;
      c[slot] = t;
    }
    c.userData = { ...mat.userData };
    return c;
  };
  return M;
}

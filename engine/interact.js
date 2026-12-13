// Engine A · picking + soft "tap me" hints (a small pulsing dot sprite within 2.5 m and in view).
import * as THREE from 'three';

let dotTex;
function dot() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,236,205,1)'); gr.addColorStop(0.22, 'rgba(255,214,160,0.95)'); gr.addColorStop(0.4, 'rgba(200,146,90,0.35)'); gr.addColorStop(1, 'rgba(200,146,90,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,230,190,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 19, 0, Math.PI * 2); g.stroke();
  dotTex = new THREE.CanvasTexture(c); dotTex.colorSpace = THREE.SRGBColorSpace;
  return dotTex;
}

export function createInteractor({ camera, dom, scene, hintRange = 2.5 }) {
  const items = new Map();            // object3d -> {meta, sprite, center, hintPos, lastBox}
  const ray = new THREE.Raycaster(); ray.camera = camera; ray.far = 10;
  const box = new THREE.Box3(), v = new THREE.Vector3(), proj = new THREE.Vector3();
  let hints = true, raf = 0, tBox = 0;

  function recenter(o, it) {
    if (it.hintPos) { o.updateWorldMatrix(true, false); it.center.copy(it.hintPos).applyMatrix4(o.matrixWorld); return; }
    box.setFromObject(o);
    if (box.isEmpty()) { it.valid = false; return; }
    box.getCenter(it.center); it.valid = true;
    it.size = box.getSize(v).length();
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!hints || !items.size) return;
    const t = now / 1000;
    const recompute = now - tBox > 400; if (recompute) tBox = now;
    camera.updateMatrixWorld();
    for (const [o, it] of items) {
      if (recompute) recenter(o, it);
      let on = false;
      if (it.valid && isVisible(o) && !it.hideHint) {   // a piece switched off in Furnish hides its parent group, not its doors
        const d = camera.position.distanceTo(it.center);
        proj.copy(it.center).project(camera);
        on = d < hintRange && proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05;
        if (on) {
          const p = 0.5 + 0.5 * Math.sin(t * 3.0 + it.phase);
          const fade = Math.min(1, (hintRange - d) / 0.5);
          it.sprite.material.opacity = (0.35 + 0.5 * p) * fade;
          const s = 0.065 + 0.02 * p; it.sprite.scale.set(s, s, 1);
          it.sprite.position.copy(it.center);
        }
      }
      it.sprite.visible = on;
    }
  }
  raf = requestAnimationFrame(frame);

  function pick(cx, cy) {
    const r = dom.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    const hits = ray.intersectObjects(scene.children, true);
    for (const h of hits) {
      const o = h.object;
      if (o.userData.noPick || o.isSprite || o.isLight || !isVisible(o)) continue;
      if (o.material && o.material.opacity < 0.3 && o.material.transparent) continue;   // glass, decals
      for (let p = o; p; p = p.parent) {
        const it = items.get(p);
        if (it) return { object: p, meta: it.meta, point: h.point.clone(), distance: h.distance };
      }
      return null;      // first solid thing hit is not interactive: it blocks the ray
    }
    return null;
  }
  function isVisible(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

  return {
    add(object, meta = {}) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sprite.renderOrder = 50; sprite.visible = false; sprite.userData.noPick = true;
      scene.add(sprite);
      const it = { meta, sprite, center: new THREE.Vector3(), valid: false, phase: Math.random() * 6, hintPos: meta.hintPos || null, hideHint: !!meta.noHint };
      items.set(object, it); recenter(object, it);
      return object;
    },
    remove(object) {
      const it = items.get(object); if (!it) return;
      scene.remove(it.sprite); it.sprite.material.dispose(); items.delete(object);
    },
    pick,
    /** show/hide all hint dots */
    setHints(on) { hints = !!on; if (!on) for (const it of items.values()) it.sprite.visible = false; },
    /** force-recompute hint anchors after moving/opening an object */
    refresh() { for (const [o, it] of items) recenter(o, it); },
    get count() { return items.size; },
    dispose() { cancelAnimationFrame(raf); for (const o of [...items.keys()]) this.remove(o); },
  };
}

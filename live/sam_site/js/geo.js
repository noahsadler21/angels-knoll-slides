// Small planar helpers in site metres, shared by the layers.

/** Even-odd test: is (x, y) inside the ring [[x, y], ...]? */
export function ringContains(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Inside the ring, or within d metres of its boundary. */
export function nearRing(ring, x, y, d) {
  if (ringContains(ring, x, y)) return true;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    const dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / L2)) : 0;
    if (Math.hypot(x - xi - t * dx, y - yi - t * dy) <= d) return true;
  }
  return false;
}

/**
 * A texture drawn with a 2D canvas, but with its transparent pixels coloured `fill` instead of
 * black. A plain CanvasTexture stores transparent pixels as black, which bleeds into the edges of
 * blades and leaflets as the texture is mipmapped and turns distant foliage dark.
 */
export function alphaTexture(THREE, w, h, draw, fill = [200, 190, 150]) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  draw(g, w, h);
  const src = g.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  // Rows are flipped so the texture reads like an image (DataTexture does not flip).
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, a = src[i + 3];
    if (a > 0) { out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; }   // getImageData is un-premultiplied
    else { out[o] = fill[0]; out[o + 1] = fill[1]; out[o + 2] = fill[2]; }
    out[o + 3] = a;
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/**
 * Foliage cards are double-sided, and three.js flips the normal on a back face, so every blade or
 * leaf turned away from the sun renders near-black. Thin foliage transmits light, so both faces
 * are lit alike. Chains onto any existing onBeforeCompile (ez-tree's wind shader).
 */
export function foliageLighting(material) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal = normalize( vNormal );\nnonPerturbedNormal = normal;');
  };
  return material;
}

/** Deterministic random stream from any seed. */
export function rng(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

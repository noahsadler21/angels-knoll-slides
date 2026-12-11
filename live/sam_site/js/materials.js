// Shared surface textures (Poly Haven, CC0), packed so one shader can reach all of them through
// two samplers: a texture array of albedo (RGB) + roughness (A), and one of tangent-space normals.
// Every set is the 1k JPG (diff, nor_gl saved as _nor, rough) from https://polyhaven.com/a/<stem>,
// licence CC0 1.0. Fetched via https://api.polyhaven.com/files/<stem>.

export const FACADE_LAYERS = [
  // id                       file stem                   tile size on the wall (m)
  { id: 'brick_red',      stem: 'large_red_bricks',     tile: 2.2 },
  { id: 'brick_brown',    stem: 'brown_brick_02',       tile: 2.0 },
  { id: 'granite',        stem: 'granite_wall',         tile: 3.0 },
  { id: 'sandstone',      stem: 'large_sandstone_blocks', tile: 3.5 },
  { id: 'plaster',        stem: 'grey_plaster',         tile: 3.0 },
  { id: 'precast',        stem: 'concrete_panels',      tile: 4.0 },
  { id: 'tile_facade',    stem: 'concrete_tile_facade', tile: 3.0 },
  // added for the building detail pass (2026-10-05)
  { id: 'limestone',      stem: 'stone_tile_wall',      tile: 3.2 },   // ashlar: limestone, glazed terracotta when tinted cream
  { id: 'granite_panel',  stem: 'granite_tile_03',      tile: 3.0 },   // 1.5 m polished granite cladding panels (1970s-90s towers)
  { id: 'stucco',         stem: 'white_stucco',         tile: 3.0 },   // painted stucco, tinted per building
  { id: 'brick_buff',     stem: 'yellow_bricks',        tile: 1.1 },   // buff / tan face brick, common in the Historic Core
  { id: 'membrane',       stem: 'bitumen',              tile: 4.0 },   // roof membrane grain (used as luminance only)
];
export const LAYER = Object.fromEntries(FACADE_LAYERS.map((l, i) => [l.id, i]));

const SIZE = 1024;

async function image(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

function pixels(img, ctx2d) {
  ctx2d.clearRect(0, 0, SIZE, SIZE);
  ctx2d.drawImage(img, 0, 0, SIZE, SIZE);
  return ctx2d.getImageData(0, 0, SIZE, SIZE).data;
}

/** Build { albedo, normal } DataArrayTextures for FACADE_LAYERS. */
export async function facadeTextures(THREE, dataDir) {
  const n = FACADE_LAYERS.length;
  const alb = new Uint8Array(SIZE * SIZE * 4 * n), nor = new Uint8Array(SIZE * SIZE * 4 * n);
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const base = dataDir + 'assets/';
  const imgs = await Promise.all(FACADE_LAYERS.map(l => Promise.all(['diff', 'nor', 'rough'].map(k => image(`${base}${l.stem}_${k}_1k.jpg`)))));
  imgs.forEach(([d, nm, r], i) => {
    const off = i * SIZE * SIZE * 4;
    const D = pixels(d, g); alb.set(D, off);
    const R = pixels(r, g); for (let p = 0; p < SIZE * SIZE; p++) alb[off + p * 4 + 3] = R[p * 4];
    nor.set(pixels(nm, g), off);
  });
  const mk = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, SIZE, SIZE, n);
    t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  // The albedo array holds roughness in alpha, so it is decoded in the shader instead of as an
  // sRGB texture (an sRGB texture would leave alpha alone, but keep the sampling explicit).
  return { albedo: mk(alb, false), normal: mk(nor, false), tiles: FACADE_LAYERS.map(l => l.tile) };
}

/** A single tiling texture (repeat-wrapped, sRGB unless told otherwise). */
export async function tiledTexture(THREE, url, { srgb = true, anisotropy = 16 } = {}) {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

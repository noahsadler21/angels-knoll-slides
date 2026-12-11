// type "surfaces": the 0.2 m surface map built by _build/build_surfaces.py. Not drawn on its own:
// the terrain (heightgrid.js) samples it in its shader, snaps its mesh to the kerb line and draws
// the road markings (js/ground/markings.js) as part of the terrain group.
//
//   sdf   kerb signed distance (m), float16, row 0 = south: < 0 on the carriageway, 0 = kerb line
//         (lidar step where one was found, else OSM width; see the manifest entry)
//   a     R asphalt off the street (parking, service roads, dark photo), G plaza, B earth/planting
//   b     R building footprint, G wall coping, B street direction (deg mod 90 / 90)
//   c     R oil-drip band, G wheel-path wear, B red-kerb zone
// PNGs are north-up (three.js flips them, so v = 0 is south for every map).
export async function load(ctx, spec) {
  const { THREE } = ctx;
  const loader = new THREE.TextureLoader();
  const data = async f => {
    const t = await loader.loadAsync(ctx.DATA + f);
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    return t;
  };
  const [ta, tb, tc, buf, mk] = await Promise.all([data(spec.files.a), data(spec.files.b), data(spec.files.c),
    ctx.bin(spec.sdf), ctx.json(spec.markings).catch(() => ({ ribbons: [] }))]);
  const { nx, ny, cell } = spec;
  const [x0, y0, x1, y1] = spec.bounds;
  const half = new Uint16Array(buf);
  const sdfTex = new THREE.DataTexture(half, nx, ny, THREE.RedFormat, THREE.HalfFloatType);
  sdfTex.minFilter = sdfTex.magFilter = THREE.LinearFilter;
  sdfTex.generateMipmaps = false;
  sdfTex.wrapS = sdfTex.wrapT = THREE.ClampToEdgeWrapping;
  sdfTex.needsUpdate = true;

  // CPU copy for the mesh (kerb snapping) and groundAt: decode through a 64k lookup table
  const lut = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) lut[i] = THREE.DataUtils.fromHalfFloat(i);
  const S = new Float32Array(half.length);
  for (let i = 0; i < half.length; i++) S[i] = lut[half[i]];
  const MAX = spec.sdf_max || 8;
  const sdfAt = (x, y) => {
    const fx = (x - x0) / cell - 0.5, fy = (y - y0) / cell - 0.5;
    if (fx < 0 || fy < 0 || fx >= nx - 1 || fy >= ny - 1) return MAX;
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, k = j * nx + i;
    return (S[k] * (1 - tx) + S[k + 1] * tx) * (1 - ty) + (S[k + nx] * (1 - tx) + S[k + nx + 1] * tx) * ty;
  };
  const sdfGrad = (x, y) => [(sdfAt(x + cell, y) - sdfAt(x - cell, y)) / (2 * cell),
                             (sdfAt(x, y + cell) - sdfAt(x, y - cell)) / (2 * cell)];
  return {
    textures: { a: ta, b: tb, c: tc, sdf: sdfTex },
    bounds: spec.bounds, sdfMax: MAX, texel: [1 / nx, 1 / ny],
    sdfAt, sdfGrad, ribbons: mk.ribbons || [],
  };
}

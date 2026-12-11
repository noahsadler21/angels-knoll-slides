// type "image": a georeferenced raster over `bounds` [xmin, ymin, xmax, ymax] in site metres.
// Not drawn on its own; other layers (terrain) drape it. North is the top row of the file.
// spec.colour === "data" marks a raster of values (e.g. ground_class.png): no sRGB decoding.
export async function load(ctx, spec) {
  const { THREE, renderer } = ctx;
  const texture = await new THREE.TextureLoader().loadAsync(ctx.DATA + spec.file);
  const data = spec.colour === 'data';
  texture.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = data ? 4 : renderer.capabilities.getMaxAnisotropy();
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  const [x0, y0, x1, y1] = spec.bounds;
  // site (x, y) -> texture uv
  const uvAt = (x, y) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)];
  return { texture, uvAt, bounds: spec.bounds };
}

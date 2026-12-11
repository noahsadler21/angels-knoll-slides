// type "ground": a vertex-registered height grid (uint16 centimetres above z0, row 0 = south) that
// the terrain layer (heightgrid.js) draws in place of its own coarse mesh over the grid's extent.
// Not drawn on its own. Built by _build/build_ground.py (0.5 m, lidar class-2 median per cell).
export async function load(ctx, spec) {
  const raw = new Uint16Array(await ctx.bin(spec.file));
  const Z = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) Z[i] = spec.z0 + raw[i] * spec.z_scale;
  return { Z, nx: spec.nx, ny: spec.ny, cell: spec.cell, x0: spec.origin[0], y0: spec.origin[1] };
}

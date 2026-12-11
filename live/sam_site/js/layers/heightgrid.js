// type "heightgrid": terrain from a uint16 grid (centimetres above z0), row 0 = south.
// Sets ctx.groundAt(x, y) for every other layer.
//
// Two meshes share one material:
//   * the 1 m DTM (this layer's file) over the whole window, with a hole cut where...
//   * ...the 0.5 m DTM ("terrain_fine", type "ground", _build/build_ground.py) covers the core:
//     the parcel, Bunker Hill's walls down to Hill St and Flower St, and the tunnel portals.
//     Its border samples ARE the 1 m surface (vertex-registered, blended over 4 m), so no seam.
// Each grid quad is split along the diagonal joining its two most similar corners, so a wall that
// runs diagonally across the grid becomes a straight-ish face instead of a row of saw teeth.
//
// Drape: "imagery_ground" (NAIP with the tree crowns painted out; crowns are 3D trees now), falling
// back to "imagery". Close up, the 0.2 m surface map ("surfaces", _build/build_surfaces.py) picks
// PBR materials: asphalt with a generated crack/sealant overlay, a concrete gutter pan and kerb,
// scored sidewalk panels, plaza pavers, earth, dark ground under footprints; beyond its extent the
// 0.5 m "ground_class" does. The photo stays as a low-passed tint near the camera and becomes the
// drape itself with distance (js/ground/terrain_shader.js). Steep faces are classified PER
// TRIANGLE (so the wall top is a crisp edge) and get cast concrete projected along the wall; the
// lighting normal on a wall comes from a smoothed height gradient so the 0.5 m stair-stepping of a
// heightfield doesn't read as zig-zag shading. Kerbs: fine-mesh vertices next to a measured kerb
// step are moved onto the kerb line, so the kerb is a vertical face (see snapKerb). Painted road
// markings are draped ribbons (js/ground/markings.js) in the same group.
//
// The parcel's open ground is pickable through a small invisible copy of the mesh.
// Other layers can cut the terrain: layer.setCutouts([{ inv: Matrix4 (world -> box), half: Vector3 }])
// discards terrain fragments inside each box (tunnels.js uses it to open the portals).

import { ringContains } from '../geo.js';
import { MAX_CUT, terrainUniforms, patchTerrain } from '../ground/terrain_shader.js';
import { groundTextures } from '../ground/textures.js';
import { buildMarkings } from '../ground/markings.js';

const GRID_DEG = 52.1;     // downtown street grid (Hill / Olive / Grand) in degrees CCW from east, from OSM

/**
 * Indexed grid mesh. Vertex (c, r) is at site (xOf(c), yOf(r)) with height zAt(c, r).
 * skip(c, r) -> true drops the quad whose lower-left vertex is (c, r).
 */
function gridMesh(THREE, ctx, cols, rows, xOf, yOf, zAt, uvAt, skip = null, withWall = true, snap = null) {
  const n = cols * rows;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const wall = withWall ? new Float32Array(n * 2) : null;
  const v = new THREE.Vector3();
  const H = new Float32Array(n);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) H[r * cols + c] = zAt(c, r);
  const h = (c, r) => H[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
  let k = 0, snapped = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, k++) {
      let x = xOf(c), y = yOf(r), z = H[k];
      if (snap) {                      // kerb: move the vertex onto the kerb line (see snapKerb)
        const s = snap(x, y, z);
        if (s) { x = s[0]; y = s[1]; z = s[2]; snapped++; }
      }
      ctx.toWorld(x, y, z, v);
      pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
      const [u, w] = uvAt(x, y);
      uv[k * 2] = u; uv[k * 2 + 1] = w;
      if (wall) {
        // Smoothed downhill direction (5 x 5 Sobel-like), world XZ: the wall's outward normal.
        let gx = 0, gy = 0;
        for (let d = -2; d <= 2; d++) {
          gx += h(c + 2, r + d) - h(c - 2, r + d) + h(c + 1, r + d) - h(c - 1, r + d);
          gy += h(c + d, r + 2) - h(c + d, r - 2) + h(c + d, r + 1) - h(c + d, r - 1);
        }
        const L = Math.hypot(gx, gy) || 1;
        wall[k * 2] = -gx / L; wall[k * 2 + 1] = gy / L;      // site (-gx, -gy) -> world (x, -y)
      }
    }
  }
  const idx = new Uint32Array((cols - 1) * (rows - 1) * 6);
  k = 0;
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    if (skip && skip(c, r)) continue;
    const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
    // Counter-clockwise seen from above (site north is three.js -Z). Split along the diagonal whose
    // ends differ least in height.
    if (Math.abs(H[a] - H[e]) <= Math.abs(H[b] - H[d])) {
      idx[k++] = a; idx[k++] = b; idx[k++] = e;
      idx[k++] = a; idx[k++] = e; idx[k++] = d;
    } else {
      idx[k++] = a; idx[k++] = b; idx[k++] = d;
      idx[k++] = b; idx[k++] = e; idx[k++] = d;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (wall) g.setAttribute('aWall', new THREE.BufferAttribute(wall, 2));
  g.setIndex(new THREE.BufferAttribute(idx.subarray(0, k), 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.snapped = snapped;
  return g;
}

export async function load(ctx, spec) {
  const { THREE } = ctx;
  const { nx, ny, cell, z0, z_scale: zs } = spec;
  const [ox, oy] = spec.origin;
  const raw = new Uint16Array(await ctx.bin(spec.file));
  const Z = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) Z[i] = z0 + raw[i] * zs;
  const fine = await ctx.require('terrain_fine').catch(() => null);

  // bilinear ground height in site metres (fine grid where it exists)
  const coarseAt = (x, y) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x - ox) / cell - 0.5));
    const fy = Math.max(0, Math.min(ny - 1.001, (y - oy) / cell - 0.5));
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
    const a = Z[j * nx + i], b = Z[j * nx + i + 1], c = Z[(j + 1) * nx + i], d = Z[(j + 1) * nx + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  let surfAt = coarseAt;
  if (fine) {
    const { Z: F, nx: fnx, ny: fny, cell: fc, x0: fx0, y0: fy0 } = fine;
    surfAt = (x, y) => {
      const fx = (x - fx0) / fc, fy = (y - fy0) / fc;
      if (fx < 0 || fy < 0 || fx > fnx - 1.001 || fy > fny - 1.001) return coarseAt(x, y);
      const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
      const a = F[j * fnx + i], b = F[j * fnx + i + 1], c = F[(j + 1) * fnx + i], d = F[(j + 1) * fnx + i + 1];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    };
  }
  ctx.groundAt = surfAt;

  // Kerbs. The surface map's signed distance field puts the kerb line where the lidar shows the
  // step (or the OSM width where it doesn't). Within 0.6 m of that line, if the 0.5 m DTM rises
  // 5-45 cm across it, the kerb is a real step: fine-mesh vertices are moved onto the line (low
  // ones just on the street side, high ones just behind it) so the step becomes a vertical face,
  // and groundAt returns the gutter or the sidewalk level instead of the ramp in between.
  const surf = await ctx.require('surfaces').catch(() => null);
  const kerbInfo = (x, y) => {
    const d = surf.sdfAt(x, y);
    if (!(Math.abs(d) < 0.75)) return null;     // > the 0.5 m grid diagonal / 2, so every triangle crossing the line is caught
    const [ggx, ggy] = surf.sdfGrad(x, y);
    const L = Math.hypot(ggx, ggy);
    if (L < 0.4 || L > 1.8) return null;              // near a corner of the field: leave it
    const gx = ggx / L, gy = ggy / L, lx = x - gx * d, ly = y - gy * d;
    const hl = surfAt(lx - gx * 0.95, ly - gy * 0.95), hh = surfAt(lx + gx * 0.95, ly + gy * 0.95);
    const step = hh - hl;
    if (step < 0.035 || step > 0.45) return null;
    return { d, gx, gy, lx, ly, hl, hh };
  };
  const snapKerb = surf && fine ? (x, y, z) => {
    const k = kerbInfo(x, y);
    if (!k) return null;
    const hi = z > 0.5 * (k.hl + k.hh);
    const e = hi ? 0.004 : -0.004;
    return [k.lx + k.gx * e, k.ly + k.gy * e, hi ? Math.max(z, k.hh - 0.02) : Math.min(z, k.hl + 0.02)];
  } : null;
  if (surf && fine) {
    ctx.groundAt = (x, y) => {
      const k = kerbInfo(x, y);
      return k ? (k.d < 0 ? k.hl : k.hh) : surfAt(x, y);
    };
  }
  // Vertical origin: ground at the parcel centroid, so world Y = 0 is the site.
  ctx.origin.z = ctx.groundAt(ctx.origin.x, ctx.origin.y);

  const img = await ctx.require('imagery_ground').catch(() => ctx.require('imagery'));
  const cls = await ctx.require('ground_class').catch(() => null);

  // ---------------------------------------------------------------- geometry
  const meshes = [];
  // Coarse vertices sit at cell centres: x = ox + (i + 0.5) cell.
  const cx = i => ox + (i + 0.5) * cell, cy = j => oy + (j + 0.5) * cell;
  let skip = null;
  if (fine) {
    const fx1 = fine.x0 + (fine.nx - 1) * fine.cell, fy1 = fine.y0 + (fine.ny - 1) * fine.cell, e = 1e-3;
    skip = (c, r) => cx(c) >= fine.x0 - e && cx(c + 1) <= fx1 + e && cy(r) >= fine.y0 - e && cy(r + 1) <= fy1 + e;
  }
  meshes.push(gridMesh(THREE, ctx, nx, ny, cx, cy, (c, r) => Z[r * nx + c], img.uvAt, skip));
  if (fine) {
    const { Z: F, nx: fnx, cell: fc, x0: fx0, y0: fy0 } = fine;
    meshes.push(gridMesh(THREE, ctx, fine.nx, fine.ny, c => fx0 + c * fc, r => fy0 + r * fc,
                         (c, r) => F[r * fnx + c], img.uvAt, null, true, snapKerb));
    console.info(`terrain: ${meshes[1].userData.snapped} fine vertices snapped to kerb lines`);
  }

  // ---------------------------------------------------------------- material
  // Ground textures (Poly Haven CC0 + a generated crack overlay) in two texture arrays; the shader
  // is in js/ground/terrain_shader.js.
  const gt = await groundTextures(THREE, ctx.DATA, ctx.renderer);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const cut = { n: { value: 0 }, m: { value: Array.from({ length: MAX_CUT }, () => new THREE.Matrix4()) },
                h: { value: Array.from({ length: MAX_CUT }, () => new THREE.Vector3()) } };
  const U = terrainUniforms(THREE, { cls, surf, gt, blank, cut, origin: ctx.origin, gridRad: THREE.MathUtils.degToRad(GRID_DEG) });
  const mat = new THREE.MeshStandardMaterial({ map: img.texture, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = shader => patchTerrain(shader, U);
  const group = new THREE.Group();
  for (const g of meshes) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    group.add(mesh);
  }
  if (surf && surf.ribbons.length) group.add(buildMarkings(ctx, surf.ribbons));

  // Pick mesh over the parcel + 6 m, invisible.
  const parcel = (await ctx.json('parcel.json')).ring;
  ctx.parcelRing = parcel;
  const xs = parcel.map(p => p[0]), ys = parcel.map(p => p[1]);
  const pi0 = Math.max(0, Math.floor((Math.min(...xs) - 6 - ox) / cell)), pi1 = Math.min(nx - 1, Math.ceil((Math.max(...xs) + 6 - ox) / cell));
  const pj0 = Math.max(0, Math.floor((Math.min(...ys) - 6 - oy) / cell)), pj1 = Math.min(ny - 1, Math.ceil((Math.max(...ys) + 6 - oy) / cell));
  const pick = new THREE.Mesh(gridMesh(THREE, ctx, pi1 - pi0 + 1, pj1 - pj0 + 1, c => cx(pi0 + c), r => cy(pj0 + r),
                                       (c, r) => ctx.groundAt(cx(pi0 + c), cy(pj0 + r)), img.uvAt, null, false),
                              new THREE.MeshBasicMaterial({ visible: false }));
  group.add(pick);

  return {
    object: group, pickables: [pick], priority: 1, material: mat,
    setCutouts(list) {
      cut.n.value = Math.min(list.length, MAX_CUT);
      list.slice(0, MAX_CUT).forEach((c, i) => { cut.m.value[i].copy(c.inv); cut.h.value[i].copy(c.half); });
    },
    hover(hit) { const s = ctx.toSite(hit.point); return ringContains(parcel, s.x, s.y); },
    select(hit) {
      const s = ctx.toSite(hit.point);
      if (!ringContains(parcel, s.x, s.y)) return false;
      ctx.card.show(groundCard(), hit.point);
      return true;
    },
  };
}

function groundCard() {
  return `
  <header><h2>Ground layer</h2><div class="bot">Open slope between the trees</div>
    <span class="tag warn">Species not surveyed</span></header>
  <section><ul>
    <li>Turf through 2011; by the 2014 aerial it is bare, dry earth. The site has been fenced and unirrigated since 2013.</li>
    <li>Now dry grass and volunteer seedlings, per the 2018 photographs in the visual record. No herbaceous survey exists, so species here are unknown.</li>
    <li>The 2008 Jacci Den Hartog landscape (paths, benches, terraces) still exists under it.</li>
  </ul></section>
  <section class="src">Terrain: USGS 3DEP lidar 2023, class-2 ground, 0.5 m median per cell here (1 m beyond the core); cells with no ground return are filled (inferred). Imagery: USDA NAIP, 0.3 m, with tree crowns painted out because the trees are drawn in 3D (painted-out ground is invented, not photographed). Close-up ground materials are generic CC0 textures (Poly Haven) chosen by a surface map: kerb lines from the lidar step where found, else OSM widths; road markings laid out by rule from OSM lanes and crossings; cracks, stains and wear generated. Sources: 50_Visual-Record aerial series; 30_Parcel-Y-1 feasibility brief.</section>`;
}

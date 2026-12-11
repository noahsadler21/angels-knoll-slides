// type "pointcloud": binary PLY in site coordinates (x, y, z NAVD88) with RGB and a `layer` code
// from 60_Point-Cloud: -1 unknown, 2 ground, 3 low cover, 4 shrub, 5 canopy, 6 structure.
//
// The raw points are exposed to other layers (`raw`) -- the ground-cover layer plants grass where
// the low-cover and shrub returns are. Drawn as points, the cloud is a measurement view and is off by
// default; its number key toggles it.
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { nearRing } from '../geo.js';

const SHOW = new Set([-1, 3, 4, 6]);    // layers drawn when the cloud is switched on
const PARCEL_MARGIN = 1.5;              // the file's 25 m buffer is mostly street
const INFERRED = '#b9b4ab';             // tone for points whose colour 60_Point-Cloud inferred

export async function load(ctx, spec) {
  const { THREE } = ctx;
  const loader = new PLYLoader();
  loader.setCustomPropertyNameMapping({ layer: ['layer'], measured: ['colour_measured'], hag: ['hag'] });
  const src = loader.parse(await ctx.bin(spec.file));
  const P = src.getAttribute('position').array, C = src.getAttribute('color').array;
  const L = src.getAttribute('layer')?.array, M = src.getAttribute('measured')?.array, HAG = src.getAttribute('hag')?.array;
  const n = P.length / 3;
  const ring = (await ctx.json('parcel.json')).ring;

  const keep = new Uint8Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    if (L && !SHOW.has(L[i])) continue;
    if (M && !M[i] && L && L[i] !== 6) continue;      // an inferred colour is only plausible on a structure face
    if (nearRing(ring, P[i * 3], P[i * 3 + 1], PARCEL_MARGIN)) { keep[i] = 1; m++; }
  }
  const pos = new Float32Array(m * 3), col = new Float32Array(m * 3);
  const o = ctx.origin, c = new THREE.Color(), grey = new THREE.Color(INFERRED);
  for (let i = 0, k = 0; i < n; i++) {
    if (!keep[i]) continue;
    pos[k * 3] = P[i * 3] - o.x; pos[k * 3 + 1] = P[i * 3 + 2] - o.z; pos[k * 3 + 2] = -(P[i * 3 + 1] - o.y);
    if (M && !M[i]) c.copy(grey).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
    else c.setRGB(C[i * 3], C[i * 3 + 1], C[i * 3 + 2], THREE.SRGBColorSpace);   // file colours are sRGB
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    k++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.32, sizeAttenuation: true, vertexColors: true }));
  points.name = 'parcel-cloud';
  points.visible = false;
  return { object: points, visible: false, count: m, raw: { P, C, L, HAG, n }, ring };
}

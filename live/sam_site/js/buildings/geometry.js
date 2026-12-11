// Low-level mesh building for the context buildings: one growable vertex list per building that
// holds the massing (walls and roofs of every lidar part) and the relief generated from it
// (parapets, cornices, fins, canopies, rooftop equipment...). Everything is written in scene
// coordinates; plan points are given in site metres relative to the scene origin (x east, y north)
// and mapped to three.js as (x, z, -y).
//
// Vertex attributes (all consumed by the facade shader in layers/extrusions.js):
//   position, normal
//   aRun  vec4  massing walls: (s along the facade run, run length L (negative = closed loop),
//               part top, part base) -- s/L let the shader fit whole window bays to every facade
//               and find its corners. Details: (0, 0, part top, part base).
//   aDet  vec4  (r, g, b, kind): kind 0 = massing, else a detail material (see KIND), rgb a
//               linear colour for it.

export const KIND = {
  massing: 0, wall: 1, trim: 2, metal: 3, steel: 4, fabric: 5, sign: 6, penthouse: 7,
  wood: 8, paint: 9, darkglass: 10, concrete: 11,
};

export class Geo {
  constructor() { this.P = []; this.N = []; this.R = []; this.D = []; this.I = []; }
  get count() { return this.P.length / 3; }

  /** Add a vertex; p = [x, y, z] scene, n = [nx, ny, nz], r = aRun (4), d = aDet (4). */
  v(p, n, r, d) {
    this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]);
    this.R.push(r[0], r[1], r[2], r[3]); this.D.push(d[0], d[1], d[2], d[3]);
    return this.count - 1;
  }

  /** Quad a-b-c-d (any winding): wound so its front faces along n. */
  quad(a, b, c, d, n, r, det, rb = r, rc = r, rd = r) {
    const i = this.v(a, n, r, det), j = this.v(b, n, rb, det), k = this.v(c, n, rc, det), l = this.v(d, n, rd, det);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) this.I.push(i, j, k, i, k, l); else this.I.push(i, k, j, i, l, k);
  }

  /** Quad with its own per-vertex normals (smooth walls); winding from the mean normal. */
  quadN(a, b, c, d, na, nb, nc, nd, ra, rb, rc, rd, det) {
    const i = this.v(a, na, ra, det), j = this.v(b, nb, rb, det), k = this.v(c, nc, rc, det), l = this.v(d, nd, rd, det);
    const n = [na[0] + nb[0] + nc[0] + nd[0], na[1] + nb[1] + nc[1] + nd[1], na[2] + nb[2] + nc[2] + nd[2]];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) this.I.push(i, j, k, i, k, l); else this.I.push(i, k, j, i, l, k);
  }

  tri(a, b, c, n, r, det) {
    const i = this.v(a, n, r, det), j = this.v(b, n, r, det), k = this.v(c, n, r, det);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) this.I.push(i, j, k); else this.I.push(i, k, j);
  }

  /**
   * Oriented box. c = [x, y] plan centre (site m rel. origin), y0/y1 scene heights, w along the
   * direction (ux, uy), d across it. faces: skip bottom by default.
   */
  box(c, ux, uy, w, d, y0, y1, r, det, { bottom = false, top = true, detTop = det } = {}) {
    const vx = -uy, vy = ux, hw = w / 2, hd = d / 2;
    const P = (a, b, y) => [c[0] + ux * a + vx * b, y, -(c[1] + uy * a + vy * b)];
    const n3 = (x, y) => [x, 0, -y];
    const faces = [
      [[hw, -hd], [hw, hd], n3(ux, uy)], [[-hw, hd], [-hw, -hd], n3(-ux, -uy)],
      [[hw, hd], [-hw, hd], n3(vx, vy)], [[-hw, -hd], [hw, -hd], n3(-vx, -vy)],
    ];
    for (const [p, q, n] of faces) this.quad(P(...p, y0), P(...q, y0), P(...q, y1), P(...p, y1), n, r, det);
    if (top) this.quad(P(-hw, -hd, y1), P(hw, -hd, y1), P(hw, hd, y1), P(-hw, hd, y1), [0, 1, 0], r, detTop);
    if (bottom) this.quad(P(-hw, -hd, y0), P(hw, -hd, y0), P(hw, hd, y0), P(-hw, hd, y0), [0, -1, 0], r, det);
  }

  /** A box between two 3D points (a strut or rail), square section s. */
  strut(a, b, s, r, det) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const L = Math.hypot(dx, dy, dz); if (L < 1e-4) return;
    const t = [dx / L, dy / L, dz / L];
    let u = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let p = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    let pl = Math.hypot(...p); p = p.map(x => x / pl);
    const q = [t[1] * p[2] - t[2] * p[1], t[2] * p[0] - t[0] * p[2], t[0] * p[1] - t[1] * p[0]];
    const h = s / 2;
    const corner = (o, i, j) => [o[0] + (p[0] * i + q[0] * j) * h, o[1] + (p[1] * i + q[1] * j) * h, o[2] + (p[2] * i + q[2] * j) * h];
    const sides = [[1, 1, 1, -1, p], [1, -1, -1, -1, q.map(x => -x)], [-1, -1, -1, 1, p.map(x => -x)], [-1, 1, 1, 1, q]];
    for (const [i0, j0, i1, j1, n] of sides)
      this.quad(corner(a, i0, j0), corner(a, i1, j1), corner(b, i1, j1), corner(b, i0, j0), n, r, det);
  }

  /** Vertical cylinder (n sides) at plan c, radius rad, scene heights y0..y1, optional cone cap. */
  cylinder(c, rad, y0, y1, n, r, det, { cap = true, cone = 0, detTop = det } = {}) {
    const P = (a, y, rr = rad) => [c[0] + Math.cos(a) * rr, y, -(c[1] + Math.sin(a) * rr)];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const n0 = [Math.cos(a0), 0, -Math.sin(a0)], n1 = [Math.cos(a1), 0, -Math.sin(a1)];
      this.quadN(P(a0, y0), P(a1, y0), P(a1, y1), P(a0, y1), n0, n1, n1, n0, r, r, r, r, det);
      if (cone > 0) {
        const am = (a0 + a1) / 2, s = Math.hypot(rad, cone);
        this.tri(P(a0, y1), P(a1, y1), [c[0], y1 + cone, -c[1]], [Math.cos(am) * cone / s, rad / s, -Math.sin(am) * cone / s], r, detTop);
      } else if (cap) this.tri(P(a0, y1), P(a1, y1), [c[0], y1, -c[1]], [0, 1, 0], r, detTop);
    }
  }

  /**
   * Sweep a cross-section along a plan polyline. pts = [[x, y], ...] (site m rel. origin);
   * out[i] = outward mitre vector at pts[i] (unit normal / cos(half angle)); segN[i] = outward
   * unit normal of segment i. profile = [[o, z, det?], ...]: o metres outward, z scene height,
   * traversed with the solid on the left (so each face's normal is (dz, -do) in (outward, up)).
   * A segment's det is taken from its first point (or `det`).
   */
  sweep(pts, out, segN, closed, profile, r, det) {
    const np = pts.length, ns = closed ? np : np - 1;
    for (let k = 0; k + 1 < profile.length; k++) {
      const [o0, z0, d0] = profile[k], [o1, z1] = profile[k + 1];
      const dd = d0 || det;
      const fo = z1 - z0, fz = -(o1 - o0), fl = Math.hypot(fo, fz) || 1;
      for (let i = 0; i < ns; i++) {
        const j = (i + 1) % np;
        const sn = segN[i];
        const n = [sn[0] * fo / fl, fz / fl, -sn[1] * fo / fl];
        const A = (q, o, z) => [pts[q][0] + out[q][0] * o, z, -(pts[q][1] + out[q][1] * o)];
        this.quad(A(i, o0, z0), A(j, o0, z0), A(j, o1, z1), A(i, o1, z1), n, r, dd);
      }
    }
  }

  merge(g) {
    const off = this.count;
    this.P.push(...g.P); this.N.push(...g.N); this.R.push(...g.R); this.D.push(...g.D);
    for (const i of g.I) this.I.push(i + off);
  }

  toGeometry(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aRun', new THREE.Float32BufferAttribute(this.R, 4));
    g.setAttribute('aDet', new THREE.Float32BufferAttribute(this.D, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------------ plan helpers
/** Drop the closing duplicate and near-duplicate vertices of a ring. */
export function cleanRing(ring) {
  let r = ring.slice();
  if (r.length > 1 && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1]) r.pop();
  const out = [];
  for (const p of r) { const q = out.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) out.push(p); }
  if (out.length > 2 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) < 0.05) out.pop();
  return out;
}

export function signedArea(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] * r[i][1] - r[i][0] * r[j][1]);
  return a / 2;
}

/** Left (inward for a CCW exterior or a CW hole) unit normal of segment a->b. */
export function leftNormal(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  return [-dy / L, dx / L];
}

/**
 * Facade runs of a closed ring: consecutive edges that turn less than `sharpDeg` at their shared
 * vertex form one run (a curved or faceted facade reads as one wall). Returns per edge
 * { s0, s1, L, closed, n0, n1 } with outward normals n0/n1 at its ends (smoothed across soft
 * vertices) and arclength s along the run.
 */
export function ringRuns(r, sharpDeg = 28) {
  const n = r.length, E = [];
  for (let i = 0; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n];
    const ln = leftNormal(a, b);
    E.push({ a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]), out: [-ln[0], -ln[1]] });
  }
  const turn = i => {           // turn at vertex i (between edge i-1 and edge i), degrees
    const p = E[(i - 1 + n) % n], q = E[i];
    const c = p.out[0] * q.out[0] + p.out[1] * q.out[1];
    return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
  };
  const sharp = [];
  for (let i = 0; i < n; i++) sharp.push(turn(i) > sharpDeg);
  let start = sharp.indexOf(true);
  const closed = start < 0;
  if (closed) start = 0;
  // walk runs from `start`
  let k = 0;
  while (k < n) {
    const run = [];
    let i = (start + k) % n;
    do { run.push(i); k++; i = (start + k) % n; } while (k < n && !sharp[i]);
    let s = 0;
    for (const e of run) { E[e].s0 = s; s += E[e].len; E[e].s1 = s; }
    for (const e of run) E[e].L = closed ? -s : s;
  }
  for (let i = 0; i < n; i++) {
    const e = E[i], prev = E[(i - 1 + n) % n], next = E[(i + 1) % n];
    const avg = (u, v) => { const x = u[0] + v[0], y = u[1] + v[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    e.n0 = sharp[i] ? e.out : avg(prev.out, e.out);
    e.n1 = sharp[(i + 1) % n] ? e.out : avg(e.out, next.out);
    e.sharp0 = sharp[i]; e.sharp1 = sharp[(i + 1) % n];
  }
  return E;
}

/** Outward mitre offsets for an open or closed polyline whose solid is on its left. */
export function mitres(pts, closed) {
  const n = pts.length, segN = [], out = [];
  const ns = closed ? n : n - 1;
  for (let i = 0; i < ns; i++) { const l = leftNormal(pts[i], pts[(i + 1) % n]); segN.push([-l[0], -l[1]]); }
  for (let i = 0; i < n; i++) {
    let a, b;
    if (closed) { a = segN[(i - 1 + n) % n]; b = segN[i % n]; }
    else { a = segN[Math.max(0, i - 1)]; b = segN[Math.min(ns - 1, i)]; }
    let x = a[0] + b[0], y = a[1] + b[1]; const l = Math.hypot(x, y);
    if (l < 1e-6) { out.push(a); continue; }
    x /= l; y /= l;
    const c = Math.max(0.35, x * a[0] + y * a[1]);       // clamp very sharp spikes
    out.push([x / c, y / c]);
  }
  return { out, segN };
}

/** Point-in-ring (even-odd). */
export function inRing(r, x, y) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Polygon (exterior + holes) contains point. */
export function inPoly(p, x, y) {
  if (x < p.bb[0] || x > p.bb[2] || y < p.bb[1] || y > p.bb[3]) return false;
  if (!inRing(p.ring, x, y)) return false;
  for (const h of p.holes) if (inRing(h, x, y)) return false;
  return true;
}

export function bbox(r) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

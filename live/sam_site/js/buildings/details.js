// Geometry for one building: the lidar massing (walls + roofs of every part) and the relief built
// from it. What is measured and what is inferred:
//   measured  footprints (OSM), part heights and setbacks (lidar), parapet height where the lidar
//             had enough returns along a roof edge, rooftop structures (lidar returns standing above
//             each roof: position, footprint rectangle, height)
//   inferred  what those rooftop structures are (penthouse, HVAC unit, cooling tower, tank, mast,
//             parked car), and everything on the walls: cornices, belt courses, plinths, fins and
//             piers, storefront canopies, awnings, sign panels, fire escapes, balconies
import { Geo, KIND, cleanRing, signedArea, ringRuns, mitres, inPoly, bbox } from './geometry.js';
import { LAYER } from '../materials.js';

const AWNING = ['#34483c', '#563432', '#2c3640', '#262626', '#8a7c62', '#64443a', '#45535c', '#6a3034', '#4a5240'];
const SIGN = ['#2a3440', '#6a3430', '#b8a888', '#34403a', '#ddd8cc', '#3a3a3a', '#8a6a44', '#44566a', '#8a4a40'];
const CARS = ['#d8d8d4', '#1a1a1c', '#8c9196', '#5a5f66', '#e8e6df', '#6a2a28', '#2a3a50', '#3a3d40', '#b9b4a8', '#c8c8c6', '#2a2b2d'];
const METAL = ['#b9bcbc', '#a9aeb0', '#c8c6be', '#9ea4a6', '#cfd0cc'];

const lin = (THREE, hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/**
 * @param THREE
 * @param b      building record (data/buildings.json)
 * @param S      style (style.js)
 * @param R      roof_features entry or null
 * @param env    { o: origin, isOpen(x, y, yScene): no other building standing above yScene there, rand, naipOK }
 * @returns { major: Geo, minor: Geo, info }
 */
export function buildBuilding(THREE, b, S, R, env) {
  const { o, rand } = env;
  const oz = o.z;
  const major = new Geo(), minor = new Geo();
  const info = { parapetMeasured: 0, parapetEdges: 0, items: {}, inferred: new Set() };
  const C = hex => lin(THREE, hex);
  const det = (kind, hex = '#ffffff') => { const c = typeof hex === 'string' ? C(hex) : hex; return [c[0], c[1], c[2], kind]; };
  const rel = ([x, y]) => [x - o.x, y - o.y];

  // ---------------------------------------------------------------- parts
  const raw = (b.parts && b.parts.length) ? b.parts : [{ ring: b.ring, holes: [], base: b.base, top: b.top }];
  const parts = [];
  raw.forEach((p, idx) => {
    let ring = cleanRing(p.ring).map(rel);
    if (ring.length < 3) return;
    if (signedArea(ring) < 0) ring.reverse();
    const holes = (p.holes || []).map(h => { const r = cleanRing(h).map(rel); if (signedArea(r) > 0) r.reverse(); return r; }).filter(h => h.length >= 3);
    parts.push({ idx, ring, holes, bb: bbox(ring), base: p.base, top: p.top, y0: p.base - oz, y1: Math.max(p.base + 0.5, p.top) - oz });
  });
  if (!parts.length) return null;
  const B0 = b.base - oz;                                  // building base, scene Y
  const covered = (k, x, y) => {
    const t = parts[k].top;
    for (let q = 0; q < parts.length; q++) if (q !== k && Math.abs(parts[q].base - t) < 0.35 && inPoly(parts[q], x, y)) return true;
    return false;
  };
  const gfTop = B0 + S.gf;
  const W = det(KIND.massing);
  const isMasonry = !S.curtain && !S.parking;
  const parW = det(S.curtain || S.parking ? KIND.concrete : KIND.wall, S.curtain ? '#b8b6b0' : '#ffffff');
  const copeD = det(KIND.trim, S.coping);
  const trimCol = S.historic ? (S.layer === LAYER.limestone ? S.tint : S.coping) : S.coping;
  const trimD = det(KIND.trim, trimCol);

  for (let k = 0; k < parts.length; k++) {
    const P = parts[k];
    const Rd = [0, 0, P.y1, P.y0];
    let hp = R && R.parapet ? R.parapet[P.idx] : null;
    const measured = hp != null && hp >= 0.25 && hp <= 2.2;
    if (!measured) hp = S.parapet * (0.85 + rand() * 0.3);
    hp = Math.min(hp, Math.max(0.4, (P.y1 - P.y0) * 0.5));

    // roof cap
    {
      const contour = P.ring.map(([x, y]) => new THREE.Vector2(x, y));
      const holes = P.holes.map(h => h.map(([x, y]) => new THREE.Vector2(x, y)));
      const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
      const all = [...contour, ...holes.flat()];
      for (const [a, c, d] of tris) {
        const A = all[a], Bp = all[c], Cp = all[d];
        major.tri([A.x, P.y1, -A.y], [Bp.x, P.y1, -Bp.y], [Cp.x, P.y1, -Cp.y], [0, 1, 0], Rd, W);
      }
    }

    for (const ring of [P.ring, ...P.holes]) {
      const E = ringRuns(ring);
      const pieces = [];
      for (const e of E) {
        const m = Math.max(1, Math.ceil(e.len / 2.5));
        for (let j = 0; j < m; j++) {
          const t0 = j / m, t1 = (j + 1) / m, tm = (t0 + t1) / 2;
          const px = e.a[0] + (e.b[0] - e.a[0]) * tm, py = e.a[1] + (e.b[1] - e.a[1]) * tm;
          const cov = covered(k, px - e.out[0] * 0.35, py - e.out[1] * 0.35);
          const ox = px + e.out[0] * 1.6, oy = py + e.out[1] * 1.6;
          pieces.push({ e, t0, t1, exposed: !cov, ox, oy, start: j === 0, end: j === m - 1 });
        }
      }
      // walls: merge pieces of one edge with the same exposure into one quad
      for (let i = 0; i < pieces.length;) {
        const p = pieces[i]; let j = i;
        while (j + 1 < pieces.length && pieces[j + 1].e === p.e && pieces[j + 1].exposed === p.exposed) j++;
        const e = p.e, t0 = p.t0, t1 = pieces[j].t1;
        const at = t => [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t];
        const nn = t => { const x = e.n0[0] * (1 - t) + e.n1[0] * t, y = e.n0[1] * (1 - t) + e.n1[1] * t, l = Math.hypot(x, y) || 1; return [x / l, 0, -y / l]; };
        const a = at(t0), c = at(t1), yt = P.y1 + (p.exposed ? hp : 0);
        const s0 = e.s0 + e.len * t0, s1 = e.s0 + e.len * t1;
        const ra = [s0, e.L, P.y1, P.y0], rb = [s1, e.L, P.y1, P.y0];
        major.quadN([a[0], P.y0, -a[1]], [c[0], P.y0, -c[1]], [c[0], yt, -c[1]], [a[0], yt, -a[1]],
                    nn(t0), nn(t1), nn(t1), nn(t0), ra, rb, rb, ra, W);
        i = j + 1;
      }
      info.parapetEdges += pieces.filter(p => p.exposed).length;
      if (measured) info.parapetMeasured += pieces.filter(p => p.exposed).length;

      // chains of consecutive pieces passing a test, as plan polylines
      const chains = test => {
        const n = pieces.length, out = [];
        const firstBad = pieces.findIndex(p => !test(p));
        if (firstBad < 0) return [{ pts: ring.slice(), closed: true }];
        let cur = null;
        for (let q = 1; q <= n; q++) {
          const p = pieces[(firstBad + q) % n];
          if (test(p)) {
            const at = t => [p.e.a[0] + (p.e.b[0] - p.e.a[0]) * t, p.e.a[1] + (p.e.b[1] - p.e.a[1]) * t];
            if (!cur) cur = [at(p.t0)];
            const nxt = pieces[(firstBad + q + 1) % n];
            if (p.end || !test(nxt) || q === n) cur.push(at(p.t1));
          } else if (cur) { if (cur.length >= 2) out.push({ pts: cur, closed: false }); cur = null; }
        }
        if (cur && cur.length >= 2) out.push({ pts: cur, closed: false });
        return out;
      };
      const sweepChains = (test, profile, g, d) => {
        for (const ch of chains(test)) {
          const { out, segN } = mitres(ch.pts, ch.closed);
          g.sweep(ch.pts, out, segN, ch.closed, profile, Rd, d);
        }
      };

      // parapet inner face + coping, on every exposed roof edge
      const t = S.curtain ? 0.3 : 0.28, lip = S.copingOut, ct = 0.08, y1 = P.y1;
      sweepChains(p => p.exposed, [
        [0, y1 + hp - 0.03, copeD], [lip, y1 + hp - 0.03, copeD], [lip, y1 + hp + ct, copeD],
        [-t - 0.03, y1 + hp + ct, copeD], [-t - 0.03, y1 + hp - 0.03, copeD], [-t, y1 + hp - 0.03, parW], [-t, y1, parW],
      ], major, copeD);

      // cornice: a projecting crown along street-facing roof edges of historic buildings
      if (S.cornice > 0 && P.y1 - P.y0 > 3) {
        const s = S.cornice;
        sweepChains(p => p.exposed && env.isOpen(p.ox, p.oy, y1 - 1.5 * s), [
          [0, y1 - 1.25 * s], [0.08 * s, y1 - 1.25 * s], [0.08 * s, y1 - 0.9 * s], [0.18 * s, y1 - 0.9 * s], [0.18 * s, y1 - 0.74 * s],
          [0.32 * s, y1 - 0.7 * s], [0.34 * s, y1 - 0.6 * s], [0.68 * s, y1 - 0.52 * s], [0.7 * s, y1 - 0.24 * s],
          [0.82 * s, y1 - 0.16 * s], [0.82 * s, y1 - 0.04 * s], [0, y1 + 0.06 * s],
        ], major, trimD);
        info.inferred.add('cornice');
      }

      // belt courses (historic) and floor-line ledges (Moderne / banded curtain walls)
      const belt = (yb, d, g, dd) => {
        if (yb < P.y0 + 0.6 || yb > P.y1 - 0.8) return;
        sweepChains(p => env.isOpen(p.ox, p.oy, yb), [[0, yb - 0.22], [d * 0.8, yb - 0.22], [d, yb - 0.08], [d, yb + 0.02], [0, yb + 0.1]], g, dd);
      };
      if (S.belts) {
        belt(gfTop, 0.16, major, trimD);
        const top = Math.max(...parts.map(q => q.y1));
        if (top - B0 > 6 * S.floor) belt(top - S.floor - 0.35, 0.14, major, trimD);
        if (top - B0 > 4 * S.floor) belt(gfTop + S.floor, 0.1, major, trimD);
        info.inferred.add('belt courses');
      }
      if (S.ledges) {
        const d = S.ledges.d;
        const dd = S.curtain ? det(KIND.steel, S.mullion) : trimD;
        for (let yb = gfTop; yb < P.y1 - 1; yb += S.floor)
          if (yb > P.y0 + 0.5) sweepChains(p => env.isOpen(p.ox, p.oy, yb), [[0, yb - 0.06], [d, yb - 0.06], [d, yb + 0.06], [0, yb + 0.08]], minor, dd);
        info.inferred.add('floor-line ledges');
      }
      // plinth / base course on the street walls of the base part
      if (S.plinth && P.y0 <= B0 + 0.5) {
        sweepChains(p => env.isOpen(p.ox, p.oy, P.y0 + 0.3), [[0.1, P.y0], [0.1, P.y0 + 0.95], [0, P.y0 + 1.02]], major, det(KIND.trim, S.plinth));
        info.inferred.add('stone base course');
      }

      // vertical fins / piers on the bay lines
      if (S.fins && ring === P.ring) {
        const F = S.fins;
        const fd = F.mat === 'steel' ? det(KIND.steel, S.mullion) : det(KIND.wall);
        const yb = Math.max(P.y0, P.y0 <= B0 + 0.5 ? gfTop : P.y0), yt = P.y1 - (F.mat === 'steel' ? 0.0 : 0.15);
        if (yt - yb > 2) {
          for (const e of E) {
            const L = Math.abs(e.L), nb = Math.max(1, Math.round(L / S.bay)), bw = L / nb;
            const step = bw * F.every;
            for (let s = Math.ceil(e.s0 / step - 1e-6) * step; s < e.s1 - 1e-6; s += step) {
              const t = (s - e.s0) / e.len;
              if (e.L > 0 && (s < 0.3 || s > L - 0.3)) continue;       // not on a corner
              const x = e.a[0] + (e.b[0] - e.a[0]) * t, y = e.a[1] + (e.b[1] - e.a[1]) * t;
              const nx = e.n0[0] * (1 - t) + e.n1[0] * t, ny = e.n0[1] * (1 - t) + e.n1[1] * t, nl = Math.hypot(nx, ny) || 1;
              if (!env.isOpen(x + nx / nl * 1.6, y + ny / nl * 1.6, (yb + yt) / 2)) continue;
              const ux = -ny / nl, uy = nx / nl;
              (F.mat === 'steel' ? minor : major).box([x + nx / nl * F.d / 2, y + ny / nl * F.d / 2], ux, uy, F.w, F.d, yb, yt, Rd, fd);
            }
          }
          info.inferred.add(F.mat === 'steel' ? 'mullion fins' : 'piers');
        }
      }
    }
  }

  // ---------------------------------------------------------------- street level (base part edges)
  const base = parts.filter(p => p.y0 <= B0 + 0.5);
  const streetEdges = [];
  for (const P of base) for (const e of ringRuns(P.ring)) {
    if (e.len < 4) continue;
    const mx = (e.a[0] + e.b[0]) / 2, my = (e.a[1] + e.b[1]) / 2;
    if (env.isOpen(mx + e.out[0] * 1.6, my + e.out[1] * 1.6, gfTop) && env.isOpen(mx + e.out[0] * 6, my + e.out[1] * 6, gfTop)) streetEdges.push({ e, P });
  }
  const along = (e, s) => { const t = s / e.len; return [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t]; };
  const R0 = [0, 0, B0 + S.gf, B0];

  if (S.retail && S.gfType === 0 && !S.parking) {
    for (const { e } of streetEdges) {
      const L = Math.abs(e.L), nb = Math.max(1, Math.round(L / S.bay)), mod = 2 * L / nb;   // the shader's shopfront module
      const ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len, [nx, ny] = e.out;
      const r = rand();
      const type = r < 0.45 ? 'awnings' : r < 0.65 ? 'marquee' : 'none';
      const signs = rand() < 0.75;
      const ya = gfTop - 0.75;
      for (let s = Math.ceil(e.s0 / mod - 1e-6) * mod; s + mod <= e.s1 + 1e-6; s += mod) {
        const s0 = s - e.s0 + 0.15, s1 = s - e.s0 + mod - 0.15;
        if (s1 - s0 < 1.2) continue;
        const a = along(e, s0), c = along(e, s1);
        const mid = along(e, (s0 + s1) / 2);
        if (signs && rand() < 0.8) {
          const sc = det(KIND.sign, SIGN[Math.floor(rand() * SIGN.length)]);
          const hgt = 0.55 + rand() * 0.35, y0s = gfTop - 0.25 - hgt;
          minor.box([mid[0] + nx * 0.05, mid[1] + ny * 0.05], ux, uy, s1 - s0 - 0.2, 0.1, y0s, y0s + hgt, R0, sc, { bottom: true });
          info.inferred.add('sign panels (blank)');
        }
        if (type === 'awnings' && rand() < 0.85) {
          const ac = det(KIND.fabric, AWNING[Math.floor(rand() * AWNING.length)]);
          const dep = 1.1 + rand() * 0.5, drop = 0.6;
          const P3 = (p, out, y) => [p[0] + nx * out, y, -(p[1] + ny * out)];
          const sl = Math.hypot(dep, drop), nrm = [nx * drop / sl, dep / sl, -ny * drop / sl];
          minor.quad(P3(a, 0, ya), P3(c, 0, ya), P3(c, dep, ya - drop), P3(a, dep, ya - drop), nrm, R0, ac);       // slope
          minor.quad(P3(a, dep, ya - drop), P3(c, dep, ya - drop), P3(c, dep, ya - drop - 0.25), P3(a, dep, ya - drop - 0.25), [nx, 0, -ny], R0, ac); // valance
          for (const [p, sgn] of [[a, -1], [c, 1]]) minor.tri(P3(p, 0, ya), P3(p, dep, ya - drop), P3(p, dep, ya - drop - 0.25), [ux * sgn, 0, -uy * sgn], R0, ac);
          // underside, seen from the street
          minor.quad(P3(a, 0, ya - 0.02), P3(c, 0, ya - 0.02), P3(c, dep, ya - drop - 0.02), P3(a, dep, ya - drop - 0.02), [-nrm[0], -nrm[1], -nrm[2]], R0, ac);
          info.inferred.add('awnings');
        }
      }
      if (type === 'marquee' && e.len > 5) {
        const dep = 1.6 + rand() * 1.0, yc = gfTop - 0.9;
        const mc = det(rand() < 0.5 ? KIND.steel : KIND.sign, rand() < 0.5 ? '#2a2c2e' : SIGN[Math.floor(rand() * SIGN.length)]);
        const s0 = 0.4, s1 = e.len - 0.4, mid = along(e, (s0 + s1) / 2);
        minor.box([mid[0] + nx * dep / 2, mid[1] + ny * dep / 2], ux, uy, s1 - s0, dep, yc - 0.3, yc, R0, mc, { bottom: true });
        // tie rods back to the wall
        for (const sx of [s0 + 0.5, (s0 + s1) / 2, s1 - 0.5]) {
          const p = along(e, sx);
          minor.strut([p[0] + nx * (dep - 0.2), yc, -(p[1] + ny * (dep - 0.2))], [p[0], yc + 1.6, -p[1]], 0.05, R0, det(KIND.steel, '#2a2c2e'));
        }
        info.inferred.add('canopies');
      }
    }
  }

  // projecting blade sign (Broadway / Hill St theatres and department stores)
  if (S.historic && b.top - b.base > 15 && streetEdges.length && rand() < 0.35) {
    const { e } = streetEdges[Math.floor(rand() * streetEdges.length)];
    const p = along(e, e.len * (rand() < 0.5 ? 0.12 : 0.88));
    const hgt = Math.min(11, (b.top - b.base) * 0.4), y0 = gfTop + 0.8;
    major.box([p[0] + e.out[0] * 0.85, p[1] + e.out[1] * 0.85], e.out[0], e.out[1], 1.3, 0.3, y0, y0 + hgt, R0,
              det(KIND.sign, ['#b8a888', '#ddd8cc', '#8a4a40', '#44566a', '#8a6a44'][Math.floor(rand() * 5)]), { bottom: true });
    info.inferred.add('blade sign (blank)');
  }

  // fire escapes on historic brick: one stack per long street wall, up to two
  if (S.fireEscape) {
    const cand = streetEdges.filter(({ e }) => e.len > 7).sort((a, c) => c.e.len - a.e.len).slice(0, 2);
    const steel = det(KIND.steel, '#1f2224');
    for (const { e, P } of cand) {
      if (rand() < 0.3 && cand.length > 1) continue;
      const L = Math.abs(e.L), nb = Math.max(1, Math.round(L / S.bay)), bw = L / nb;
      const k0 = Math.max(1, Math.floor((e.len / bw) * (0.25 + rand() * 0.5)));
      const sc = Math.min(e.len - 2.7, Math.max(2.7, k0 * bw));
      const w = Math.min(4.6, 2 * bw - 0.3), dep = 1.05;
      const ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len, [nx, ny] = e.out;
      const c = along(e, sc);
      const pt = (u, out, y) => [c[0] + ux * u + nx * out, y, -(c[1] + uy * u + ny * out)];
      const top = P.y1 - 1.2;
      let i = 0;
      for (let yf = gfTop; yf < top; yf += S.floor, i++) {
        minor.box([c[0] + nx * dep / 2, c[1] + ny * dep / 2], ux, uy, w, dep, yf - 0.06, yf, R0, steel, { bottom: true });
        minor.strut(pt(-w / 2, dep, yf + 1.0), pt(w / 2, dep, yf + 1.0), 0.04, R0, steel);
        minor.strut(pt(-w / 2, 0, yf + 1.0), pt(-w / 2, dep, yf + 1.0), 0.04, R0, steel);
        minor.strut(pt(w / 2, 0, yf + 1.0), pt(w / 2, dep, yf + 1.0), 0.04, R0, steel);
        for (const u of [-w / 2, -w / 6, w / 6, w / 2]) minor.strut(pt(u, dep, yf), pt(u, dep, yf + 1.0), 0.03, R0, steel);
        if (yf + S.floor < top) {
          const sg = i % 2 ? 1 : -1;
          minor.strut(pt(sg * (w / 2 - 0.3), dep * 0.55, yf), pt(-sg * (w / 2 - 1.3), dep * 0.55, yf + S.floor), 0.09, R0, steel);
          minor.strut(pt(sg * (w / 2 - 0.3), dep * 0.55, yf + 0.9), pt(-sg * (w / 2 - 1.3), dep * 0.55, yf + S.floor + 0.9), 0.03, R0, steel);
        } else {
          // gooseneck ladder to the roof
          minor.strut(pt(w / 2 - 0.3, dep * 0.6, yf), pt(w / 2 - 0.3, 0.1, P.y1 + 1.0), 0.05, R0, steel);
        }
      }
      // counterbalanced drop ladder below the first platform
      minor.strut(pt(-w / 2 + 0.4, dep - 0.15, gfTop - 2.4), pt(-w / 2 + 0.4, dep - 0.15, gfTop), 0.04, R0, steel);
      minor.strut(pt(-w / 2 + 0.85, dep - 0.15, gfTop - 2.4), pt(-w / 2 + 0.85, dep - 0.15, gfTop), 0.04, R0, steel);
      info.inferred.add('fire escapes');
    }
  }

  // balconies on apartment blocks: slab + glass rail every other bay, from the 2nd floor
  if (S.balconies) {
    const glass = det(KIND.darkglass, '#30383c'), slab = det(KIND.concrete, '#dcd8d0');
    for (const P of parts) {
      for (const e of ringRuns(P.ring)) {
        if (e.len < 6) continue;
        const mx = (e.a[0] + e.b[0]) / 2, my = (e.a[1] + e.b[1]) / 2;
        if (!env.isOpen(mx + e.out[0] * 2, my + e.out[1] * 2, P.y0 + S.floor)) continue;
        const L = Math.abs(e.L), nb = Math.max(1, Math.round(L / S.bay)), bw = L / nb;
        const ux = (e.b[0] - e.a[0]) / e.len, uy = (e.b[1] - e.a[1]) / e.len, [nx, ny] = e.out;
        for (let s = Math.ceil(e.s0 / bw) * bw + bw * 0.5; s < e.s1 - bw * 0.5; s += 2 * bw) {
          const c = along(e, s - e.s0);
          for (let yf = Math.max(P.y0, gfTop) + S.floor; yf < P.y1 - 1.5; yf += S.floor) {
            minor.box([c[0] + nx * 0.6, c[1] + ny * 0.6], ux, uy, bw * 1.1, 1.2, yf - 0.18, yf, R0, slab, { bottom: true });
            minor.box([c[0] + nx * 1.18, c[1] + ny * 1.18], ux, uy, bw * 1.1, 0.04, yf, yf + 1.0, R0, glass, { top: false });
          }
        }
      }
    }
    info.inferred.add('balconies');
  }

  // ---------------------------------------------------------------- rooftop structures (lidar)
  const items = R && R.items ? R.items : [];
  const count = k => { info.items[k] = (info.items[k] || 0) + 1; };
  for (const it of items) {
    const [cx, cy, w, d, ang, slab, h, peak, mr, ncell] = it;
    if (mr > 0.25 || peak > 15.5 || h < 0.6) continue;           // vegetation, truncated, or noise
    const area = w * d;
    const c = [cx - o.x, cy - o.y];
    const a = ang * Math.PI / 180;
    let ux = Math.cos(a), uy = Math.sin(a), ww = w, dd = d;
    if (dd > ww) { [ww, dd] = [dd, ww]; [ux, uy] = [-uy, ux]; }
    const y0 = slab - oz - 0.05, Rr = [0, 0, y0, y0];
    const small = area < 6;
    const g = small ? minor : major;
    if (S.parking && h < 2.4 && area < 70) {
      // parked cars on the top deck: one car per ~11 m2 of the blob, laid along its long side
      const n = Math.max(1, Math.round(area / 11)), per = Math.max(n === 1 ? ww : ww / n, 2.2);
      for (let q = 0; q < n; q++) {
        const off = (q - (n - 1) / 2) * per;
        const lng = ww / n > 3.2 ? 4.4 : dd > 3.2 ? 4.4 : 4.2;
        const along2 = ww / n > dd;           // car axis along the blob if the slot is long that way
        const cux = along2 ? ux : -uy, cuy = along2 ? uy : ux;
        const cc = [c[0] + ux * off, c[1] + uy * off];
        const paint = det(KIND.paint, CARS[Math.floor(rand() * CARS.length)]);
        minor.box(cc, cux, cuy, lng, 1.8, y0 + 0.2, y0 + 0.85, Rr, paint);
        minor.box([cc[0] - cux * 0.2, cc[1] - cuy * 0.2], cux, cuy, 2.3, 1.6, y0 + 0.85, y0 + 1.4, Rr, det(KIND.darkglass, '#202428'),
                  { detTop: paint });
        count('parked cars');
      }
      continue;
    }
    if (area < 1.6 && peak > 2.5) {
      const st = det(KIND.steel, '#6d7174');
      g.cylinder(c, 0.1 + Math.min(0.15, area * 0.05), y0, y0 + peak, 6, Rr, st);
      if (peak > 5) for (const f of [0.6, 0.85]) g.box(c, ux, uy, 1.2, 0.06, y0 + peak * f, y0 + peak * f + 0.06, Rr, st);
      count('masts / antennas'); continue;
    }
    if (area < 1.6) {
      g.box(c, ux, uy, Math.max(0.6, ww), Math.max(0.6, dd), y0, y0 + Math.max(0.6, h), Rr, det(KIND.metal, METAL[Math.floor(rand() * METAL.length)]));
      count('vents'); continue;
    }
    const aspect = ww / Math.max(dd, 0.1);
    if (S.historic && area >= 4 && area <= 30 && aspect < 1.45 && h >= 3 && h <= 11) {
      // Historic Core wooden water tank on a steel stand
      const rad = Math.min(ww, dd) * 0.45, stand = h * 0.35, body = h * 0.52;
      const st = det(KIND.steel, '#2a2b2c');
      for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]])
        g.strut([c[0] + sx * rad * 0.7, y0, -(c[1] + sy * rad * 0.7)], [c[0] + sx * rad * 0.7, y0 + stand, -(c[1] + sy * rad * 0.7)], 0.12, Rr, st);
      g.box(c, ux, uy, rad * 1.6, rad * 1.6, y0 + stand - 0.15, y0 + stand, Rr, st, { bottom: true });
      g.cylinder(c, rad, y0 + stand, y0 + stand + body, 14, Rr, det(KIND.wood, '#6e5a44'), { cone: h * 0.13, detTop: det(KIND.steel, '#3a3634') });
      count('water tanks'); continue;
    }
    if (area > 28 && h > 2.4) {
      // mechanical penthouse / elevator overrun: masonry on masonry buildings, metal panels otherwise
      const pd = isMasonry ? det(KIND.penthouse) : det(KIND.metal, METAL[Math.floor(rand() * METAL.length)]);
      g.box(c, ux, uy, ww, dd, y0, y0 + h, Rr, pd);
      count('penthouses'); continue;
    }
    if (area > 8 && h > 2.2 && !S.historic && rand() < 0.6) {
      // cooling tower: louvred box with fan stacks
      const md = det(KIND.metal, METAL[Math.floor(rand() * METAL.length)]);
      g.box(c, ux, uy, ww, dd, y0, y0 + h, Rr, md);
      const nf = Math.max(1, Math.min(4, Math.round(ww / Math.max(dd, 1.5))));
      const rf = Math.min(dd, ww / nf) * 0.38;
      for (let q = 0; q < nf; q++) {
        const off = (q - (nf - 1) / 2) * (ww / nf);
        g.cylinder([c[0] + ux * off, c[1] + uy * off], rf, y0 + h, y0 + h + 0.6, 12, Rr, det(KIND.steel, '#55595c'), { detTop: det(KIND.darkglass, '#141516') });
      }
      count('cooling towers'); continue;
    }
    g.box(c, ux, uy, ww, dd, y0, y0 + h, Rr, det(KIND.metal, METAL[Math.floor(rand() * METAL.length)]));
    count('HVAC units / equipment');
  }
  return { major, minor, info };
}

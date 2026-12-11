// Broadleaf template geometry as plain typed arrays, so it can run in a worker (./worker.js) or on
// the main thread. ez-tree (lib/ez-tree, MIT) grows the branching skeleton and places the leaf cards;
// everything after that is ours:
//   - bark UVs that follow each stem's length (ez-tree repeats the texture per section)
//   - root flare, and the floss silk's bottle-swollen trunk and conical prickles
//   - leaf cards resized to the species' sprig size in metres, assigned to atlas cells (leaf tones,
//     flowers / fruit / first autumn leaves on the outer, upper crown), normals bent toward the
//     crown's outward direction and a darkening toward the crown's interior (cheap self-shadowing)
//   - cheaper levels of detail: fewer, larger leaf cards and only the main limbs.
import { rng } from '../geo.js';
import { leafAtlasCells } from './textures.js';

// Leaf cards are drawn larger than one sprig's true size: a crown holds far fewer cards than real
// shoots, so each card stands for a small cluster of them.
const CARD = 1.5;
const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function ezOptions(o, ez, seed, key, rand) {
  o.seed = 1000 + seed * 7919 + (hash(key) % 5000);
  o.type = ez.type || 'deciduous';
  o.bark.textured = false;
  const b = o.branch;
  b.levels = ez.levels ?? 3;
  ez.angle.forEach((v, i) => { b.angle[i + 1] = v + (rand() - 0.5) * 8; });
  ez.children.forEach((v, i) => { b.children[i] = Math.max(1, Math.round(v + (i === 0 ? (rand() - 0.5) * 2.2 : 0))); });
  ez.length.forEach((v, i) => { b.length[i] = v * (1 + (rand() - 0.5) * 0.16); });
  ez.radius.forEach((v, i) => { b.radius[i] = v; });
  ez.start.forEach((v, i) => { b.start[i + 1] = v; });
  (ez.gnarl || [0.03, 0.12, 0.1, 0.05]).forEach((v, i) => { b.gnarliness[i] = v; });
  (ez.taper || [0.7, 0.7, 0.7, 0.7]).forEach((v, i) => { b.taper[i] = v; });
  (ez.twist || [0, 0, 0, 0]).forEach((v, i) => { b.twist[i] = v; });
  (ez.sections || [12, 8, 6, 4]).forEach((v, i) => { b.sections[i] = v; });
  (ez.segments || [10, 6, 4, 3]).forEach((v, i) => { b.segments[i] = v; });
  b.force.direction = { x: 0, y: 1, z: 0 };
  b.force.strength = (ez.force || 0) + (rand() - 0.5) * 0.004;
  const L = o.leaves;
  L.billboard = ez.leaves.billboard || 'double';
  L.angle = ez.leaves.angle; L.count = ez.leaves.count; L.start = ez.leaves.start;
  L.size = 1; L.sizeVariance = 0.3;
}

const index = (arr, nVerts) => (nVerts > 65535 ? Uint32Array.from(arr) : Uint16Array.from(arr));

/**
 * Template arrays for one species variant. Tree: the ez-tree class. lods: [{ keep, grow, branchLevel }].
 * Returns { branches: { position, normal, uv, index }, lods: [{ branchIndex|null, leaves: {...} }], box, tris }.
 */
export function templateData(Tree, key, form, seed, lods) {
  const rand = rng(key + '#tpl' + seed);
  const tree = new Tree();
  ezOptions(tree.options, form.ez, seed, key, rand);
  const rec = [];
  const grow = tree.generateBranch.bind(tree);
  tree.generateBranch = br => {
    rec.push({ v: tree.branches.verts.length / 3, i: tree.branches.indices.length, level: br.level, S: br.sectionCount, G: br.segmentCount, r: br.radius });
    grow(br);
  };
  // ez-tree builds its own meshes at the end of generate(); we only need its arrays.
  tree.createBranchesGeometry = () => {}; tree.createLeavesGeometry = () => {}; tree.createTrellis = () => {};
  tree.generate();

  // ---- branches
  const P = tree.branches.verts, N = tree.branches.normals, I = tree.branches.indices;
  const UV = new Array((P.length / 3) * 2).fill(0);
  rec.forEach((r, ri) => {
    const ring = r.G + 1, rings = r.S + 1, C = 2 * Math.PI * Math.max(r.r, 1e-3);
    let cum = 0, px = 0, py = 0, pz = 0;
    for (let i = 0; i < rings; i++) {
      const base = r.v + i * ring;
      let cx = 0, cy = 0, cz = 0;
      for (let j = 0; j < r.G; j++) { cx += P[(base + j) * 3]; cy += P[(base + j) * 3 + 1]; cz += P[(base + j) * 3 + 2]; }
      cx /= r.G; cy /= r.G; cz /= r.G;
      if (i) cum += Math.hypot(cx - px, cy - py, cz - pz);
      px = cx; py = cy; pz = cz;
      if (ri === 0) {   // trunk: root flare, and the bottle swelling where the form has one
        const h = i / r.S;
        const m = 1 + (i === 0 ? 0.35 : i === 1 ? 0.1 : 0) + (form.bottle ? form.bottle * Math.exp(-(((h - 0.24) / 0.2) ** 2)) : 0);
        if (m !== 1) for (let j = 0; j <= r.G; j++) { const k = (base + j) * 3; P[k] = cx + (P[k] - cx) * m; P[k + 2] = cz + (P[k + 2] - cz) * m; }
      }
      for (let j = 0; j <= r.G; j++) { UV[(base + j) * 2] = j / r.G; UV[(base + j) * 2 + 1] = cum / (2 * C); }
    }
  });
  const nBranchIdx = I.length;
  if (form.thorns) addThorns(P, N, UV, I, rec, form.thorns, rand);
  const nbv = P.length / 3;
  let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
  for (let i = 0; i < P.length; i += 3) {
    minX = Math.min(minX, P[i]); maxX = Math.max(maxX, P[i]); minY = Math.min(minY, P[i + 1]); maxY = Math.max(maxY, P[i + 1]); minZ = Math.min(minZ, P[i + 2]); maxZ = Math.max(maxZ, P[i + 2]);
  }
  const Hu = Math.max(1e-3, maxY - minY);
  const branches = { position: Float32Array.from(P), normal: Float32Array.from(N), uv: Float32Array.from(UV), index: index(I, nbv) };

  // ---- leaves
  const LP = tree.leaves.verts, LU = tree.leaves.uvs;
  const per = tree.options.leaves.billboard === 'double' ? 2 : 1;
  const nLeaves = Math.floor(LP.length / 12 / per);
  const k = CARD * form.leafM * (Hu / form.href);    // card size in model units (ez-tree size = 1)
  const O = new Float32Array(nLeaves * 3);
  let lx0 = 1e9, ly0 = 1e9, lz0 = 1e9, lx1 = -1e9, ly1 = -1e9, lz1 = -1e9;
  for (let l = 0; l < nLeaves; l++) {
    const q = l * per * 12;
    const x = (LP[q + 3] + LP[q + 6]) / 2, y = (LP[q + 4] + LP[q + 7]) / 2, z = (LP[q + 5] + LP[q + 8]) / 2;
    O[l * 3] = x; O[l * 3 + 1] = y; O[l * 3 + 2] = z;
    lx0 = Math.min(lx0, x); lx1 = Math.max(lx1, x); ly0 = Math.min(ly0, y); ly1 = Math.max(ly1, y); lz0 = Math.min(lz0, z); lz1 = Math.max(lz1, z);
  }
  const cx = (lx0 + lx1) / 2, cy = (ly0 + ly1) / 2, cz = (lz0 + lz1) / 2;
  const rx = Math.max(1e-3, (lx1 - lx0) / 2), ry = Math.max(1e-3, (ly1 - ly0) / 2), rz = Math.max(1e-3, (lz1 - lz0) / 2);
  const { cells, extraCell: special } = leafAtlasCells(form.leaf);
  const normalCells = [...Array(cells).keys()].filter(i => i !== special);
  const xf = form.extra || {};
  const dR = new Float32Array(nLeaves), wts = new Float32Array(nLeaves);
  let sumW = 0;
  for (let l = 0; l < nLeaves; l++) {
    dR[l] = Math.hypot((O[l * 3] - cx) / rx, (O[l * 3 + 1] - cy) / ry, (O[l * 3 + 2] - cz) / rz);
    const up = (O[l * 3 + 1] - ly0) / (2 * ry);
    const w = Math.max(0.02, 0.2 + 1.3 * (dR[l] - 0.5) + 1.0 * (up - 0.5));
    wts[l] = 1 + (xf.top ?? 0.5) * (w - 1); sumW += wts[l];
  }
  const meanW = sumW / Math.max(1, nLeaves);
  const cellOf = new Uint8Array(nLeaves);
  for (let l = 0; l < nLeaves; l++) {
    if (special >= 0 && xf.frac && rand() < xf.frac * wts[l] / meanW) cellOf[l] = special;
    else if (dR[l] < 0.55 && rand() < 0.55) cellOf[l] = normalCells[Math.min(2, normalCells.length - 1)];   // shaded interior
    else cellOf[l] = normalCells[Math.floor(rand() * normalCells.length)];
  }

  const buildLeaves = (keep, growK) => {
    const r2 = rng(key + '#lod' + seed + ':' + keep);
    const kept = [];
    for (let l = 0; l < nLeaves; l++) if (keep >= 1 || r2() <= keep) kept.push(l);
    // distant levels keep one card of each crossed pair (the crown is seen from one side at a time)
    const pl = keep < 1 ? 1 : per;
    const nv = kept.length * pl * 4;
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
    const ind = nv > 65535 ? new Uint32Array(kept.length * pl * 6) : new Uint16Array(kept.length * pl * 6);
    let v = 0, ii = 0;
    const s = k * growK;
    for (const l of kept) {
      const ox = O[l * 3], oy = O[l * 3 + 1], oz = O[l * 3 + 2];
      const up = (oy - ly0) / (2 * ry);
      const ao = Math.min(1, (0.42 + 0.58 * smoothstep(0.1, 1.0, dR[l])) * (0.8 + 0.2 * up));
      const cell = cellOf[l];
      for (let qd = 0; qd < pl; qd++) {
        const q = (l * per + qd) * 12, base = v;
        // corners, scaled about the card's attachment point
        const X = [], Y = [], Z = [];
        for (let i = 0; i < 4; i++) { X.push(ox + (LP[q + i * 3] - ox) * s); Y.push(oy + (LP[q + i * 3 + 1] - oy) * s); Z.push(oz + (LP[q + i * 3 + 2] - oz) * s); }
        // face normal
        const ax = X[1] - X[0], ay = Y[1] - Y[0], az = Z[1] - Z[0], bx = X[2] - X[0], by = Y[2] - Y[0], bz = Z[2] - Z[0];
        let fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
        const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
        for (let i = 0; i < 4; i++) {
          // radial direction out of the (ellipsoidal) crown, nudged upward toward the sky
          let nx = (X[i] - cx) / rx, ny = (Y[i] - cy) / ry + 0.25, nz = (Z[i] - cz) / rz;
          const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
          const sg = fx * nx + fy * ny + fz * nz < 0 ? -0.3 : 0.3;
          let mx = fx * sg + nx * 0.7, my = fy * sg + ny * 0.7, mz = fz * sg + nz * 0.7;
          const ml = Math.hypot(mx, my, mz) || 1;
          pos[v * 3] = X[i]; pos[v * 3 + 1] = Y[i]; pos[v * 3 + 2] = Z[i];
          nrm[v * 3] = mx / ml; nrm[v * 3 + 1] = my / ml; nrm[v * 3 + 2] = mz / ml;
          const u = LU[(q / 3 + i) * 2], w = LU[(q / 3 + i) * 2 + 1];
          uv[v * 2] = (cell + 0.006 + u * 0.988) / cells; uv[v * 2 + 1] = w;
          col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = ao;
          v++;
        }
        ind[ii++] = base; ind[ii++] = base + 1; ind[ii++] = base + 2; ind[ii++] = base; ind[ii++] = base + 2; ind[ii++] = base + 3;
      }
    }
    return { position: pos, normal: nrm, uv, color: col, index: ind };
  };

  const out = lods.map(L => {
    let branchIndex = null;
    if (L.branchLevel < 9) {
      const sub = [];
      rec.forEach((r, ri) => { if (r.level <= L.branchLevel) { const end = ri + 1 < rec.length ? rec[ri + 1].i : nBranchIdx; for (let i = r.i; i < end; i++) sub.push(I[i]); } });
      branchIndex = index(sub, nbv);
    }
    return { branchIndex, leaves: buildLeaves(L.keep, L.grow) };
  });
  // overall box: branches and full-detail leaves
  const lp = out[0].leaves.position;
  for (let i = 0; i < lp.length; i += 3) {
    minX = Math.min(minX, lp[i]); maxX = Math.max(maxX, lp[i]); minY = Math.min(minY, lp[i + 1]); maxY = Math.max(maxY, lp[i + 1]); minZ = Math.min(minZ, lp[i + 2]); maxZ = Math.max(maxZ, lp[i + 2]);
  }
  return { branches, lods: out, box: [minX, minY, minZ, maxX, maxY, maxZ], tris: (I.length + out[0].leaves.index.length) / 3 };
}

/** Conical prickles on the trunk (and a few on the main limbs): floss silk. */
function addThorns(P, N, UV, I, rec, count, rand) {
  const trunk = rec[0], limbs = rec.filter(r => r.level === 1);
  for (let n = 0; n < count; n++) {
    const r = rand() < 0.78 || !limbs.length ? trunk : limbs[Math.floor(rand() * limbs.length)];
    const ring = r.G + 1, i = 1 + Math.floor(rand() * (r === trunk ? r.S * 0.85 : r.S * 0.4)), j = Math.floor(rand() * r.G);
    const a = (r.v + i * ring + j) * 3, b = (r.v + i * ring + j + 1) * 3, t = rand();
    const p = [P[a] + (P[b] - P[a]) * t, P[a + 1] + (P[b + 1] - P[a + 1]) * t, P[a + 2] + (P[b + 2] - P[a + 2]) * t];
    let cx = 0, cy = 0, cz = 0;
    for (let q = 0; q < r.G; q++) { const k = (r.v + i * ring + q) * 3; cx += P[k]; cy += P[k + 1]; cz += P[k + 2]; }
    cx /= r.G; cy /= r.G; cz /= r.G;
    const out = norm3([p[0] - cx, p[1] - cy, p[2] - cz]), rr = Math.hypot(p[0] - cx, p[2] - cz);
    const h = rr * (0.07 + rand() * 0.06), w = h * 0.5;
    const t1 = norm3(cross(out, [0, 1, 0])), t2 = cross(out, t1);
    const base = P.length / 3, sides = 5;
    for (let s = 0; s < sides; s++) {
      const ang = s / sides * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      P.push(p[0] + (t1[0] * ca + t2[0] * sa) * w - out[0] * h * 0.15, p[1] + (t1[1] * ca + t2[1] * sa) * w - out[1] * h * 0.15, p[2] + (t1[2] * ca + t2[2] * sa) * w - out[2] * h * 0.15);
      N.push(...norm3([out[0] * 0.5 + t1[0] * ca + t2[0] * sa, out[1] * 0.5 + t1[1] * ca + t2[1] * sa, out[2] * 0.5 + t1[2] * ca + t2[2] * sa]));
      UV.push(0.3 + 0.1 * s, 0.37);
    }
    P.push(p[0] + out[0] * h, p[1] + out[1] * h, p[2] + out[2] * h); N.push(...out); UV.push(0.5, 0.4);
    const apex = base + sides;
    for (let s = 0; s < sides; s++) {
      const i0 = base + s, i1 = base + (s + 1) % sides;
      const A = [P[i0 * 3], P[i0 * 3 + 1], P[i0 * 3 + 2]], B = [P[i1 * 3], P[i1 * 3 + 1], P[i1 * 3 + 2]], C = [P[apex * 3], P[apex * 3 + 1], P[apex * 3 + 2]];
      const fn = cross(sub(B, A), sub(C, A)), mid = [(A[0] + B[0]) / 2 - p[0], (A[1] + B[1]) / 2 - p[1], (A[2] + B[2]) / 2 - p[2]];
      if (dot(fn, mid) >= 0) I.push(i0, i1, apex); else I.push(i1, i0, apex);
    }
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

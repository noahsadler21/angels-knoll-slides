// Procedural foliage, flower, frond and bark textures for the tree layer.
//
// Everything here is drawn in code at load time (2D canvas for leaves, per-pixel tileable noise for
// bark): there are no image files, so no third-party assets or licences are involved. Shapes and
// colours follow the species descriptions in ./species.js (early October in Los Angeles).
//
// Leaf textures are atlases of square cells, each a sprig drawn with its attachment point at the
// bottom centre (the bottom of the cell is where the leaf card meets its twig). Mipmaps are built
// here with coverage-preserving alpha, so distant crowns keep their density instead of thinning out
// as the alpha-tested leaves are averaged away.
import { rng } from '../geo.js';

// ------------------------------------------------------------------ texture from RGBA pixels
/**
 * A DataTexture from canvas pixels (rows flipped so it reads like an image) with a hand-built mip
 * chain: colour averaged by alpha (transparent texels never darken the edges) and alpha rescaled per
 * level so the fraction of texels above `cutoff` stays what it was at full size.
 */
export function coverageTexture(THREE, src, w, h, opts = {}) {
  return levelsTexture(THREE, coverageLevels(src, w, h, opts), opts.srgb ?? true);
}
/** A DataTexture from a prepared mip chain [{ data, width, height }, ...] (level 0 first). */
export function levelsTexture(THREE, levels, srgb = true) {
  const { data, width, height } = levels[0];
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  if (levels.length > 1) { t.mipmaps = levels; t.generateMipmaps = false; } else t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** The flipped base level and coverage-preserving mip chain for canvas RGBA pixels. */
export function coverageLevels(src, w, h, { cutoff = 0.35, mips = true } = {}) {
  // Mean opaque colour fills the transparent texels (mip and filtering bleed then stays leaf-coloured).
  let mr = 0, mg = 0, mb = 0, mn = 0;
  for (let i = 0; i < w * h * 4; i += 4) if (src[i + 3] > 128) { mr += src[i]; mg += src[i + 1]; mb += src[i + 2]; mn++; }
  const fill = mn ? [mr / mn, mg / mn, mb / mn] : [128, 128, 128];
  const base = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, a = src[i + 3];
    if (a > 0) { base[o] = src[i]; base[o + 1] = src[i + 1]; base[o + 2] = src[i + 2]; }
    else { base[o] = fill[0]; base[o + 1] = fill[1]; base[o + 2] = fill[2]; }
    base[o + 3] = a;
  }
  const levels = [{ data: base, width: w, height: h }];
  if (mips) {
    const cut = cutoff * 255;
    let cov0 = 0; for (let i = 3; i < base.length; i += 4) if (base[i] > cut) cov0++;
    cov0 /= w * h;
    let cur = levels[0];
    while (cur.width > 1 || cur.height > 1) {
      const nw = Math.max(1, cur.width >> 1), nh = Math.max(1, cur.height >> 1);
      const d = new Uint8Array(nw * nh * 4), s = cur.data, cw = cur.width;
      const fx = cur.width > 1 ? 2 : 1, fy = cur.height > 1 ? 2 : 1;
      const hist = new Uint32Array(256);
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        let r = 0, g = 0, b = 0, a = 0, A = 0;
        for (let dy = 0; dy < fy; dy++) for (let dx = 0; dx < fx; dx++) {
          const i = ((y * fy + dy) * cw + (x * fx + dx)) * 4, al = s[i + 3] + 1;
          r += s[i] * al; g += s[i + 1] * al; b += s[i + 2] * al; A += al; a += s[i + 3];
        }
        const o = (y * nw + x) * 4, n = fx * fy;
        d[o] = r / A; d[o + 1] = g / A; d[o + 2] = b / A; d[o + 3] = a / n;
        hist[d[o + 3]]++;
      }
      // alpha value q above which a fraction cov0 of texels lie; scale so q maps to the cutoff
      const target = cov0 * nw * nh;
      let acc = 0, q = 255;
      for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= target) { q = v; break; } }
      const k = Math.min(4, Math.max(1, q > 0 ? cut / q : 4));
      if (k > 1.001) for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * k);
      cur = { data: d, width: nw, height: nh };
      levels.push(cur);
    }
  }
  return levels;
}

// Works on the main thread and in a worker (OffscreenCanvas).
function canvas(w, h) {
  const cv = typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : new OffscreenCanvas(w, h);
  return { cv, g: cv.getContext('2d', { willReadFrequently: true }) };
}

// ------------------------------------------------------------------ colour helpers
const clamp01 = v => Math.max(0, Math.min(1, v));
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbStr([r, g, b], a = 1) { return `rgba(${r | 0},${g | 0},${b | 0},${a})`; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function shade(c, k) { return k >= 0 ? mix(c, [255, 255, 255], k) : mix(c, [0, 0, 0], -k); }
function jitter(c, rand, amt = 0.08) { const k = (rand() - 0.5) * 2 * amt; return [c[0] * (1 + k + (rand() - 0.5) * amt * 0.6), c[1] * (1 + k), c[2] * (1 + k + (rand() - 0.5) * amt * 0.6)].map(v => Math.max(0, Math.min(255, v))); }

// ------------------------------------------------------------------ single leaves
// Leaf outlines in a local frame: base at (0, 0), tip at (len, 0). Profiles give the half-width.
const PROFILES = {
  elliptic:   t => Math.sin(Math.PI * t),
  ovate:      t => Math.sin(Math.PI * Math.pow(t, 0.72)),
  obovate:    t => Math.sin(Math.PI * Math.pow(t, 1.45)),
  lanceolate: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 1.1) * (1 - 0.25 * t),
  acuminate:  t => Math.sin(Math.PI * Math.pow(t, 0.8)) * (t > 0.8 ? 1 - Math.pow((t - 0.8) / 0.2, 0.7) * 0.55 : 1),
  linear:     t => Math.pow(Math.min(1, t * 6, (1 - t) * 4), 0.7),
  oblong:     t => Math.pow(Math.min(1, t * 3.2, (1 - t) * 3.2), 0.55),
  round:      t => Math.pow(Math.sin(Math.PI * t), 0.7),
};

/** Draws one leaf. c: base RGB. opts: shape, gloss, serrate, lobes, under (show underside), vein. */
function drawLeaf(g, x, y, ang, len, wid, c, rand, o = {}) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const shape = o.shape || 'elliptic';
  g.beginPath();
  if (o.lobes) {
    // Palmately lobed blade (plane, fig, maple-like): polar outline around a centre near the base.
    const n = o.lobes, R = len * 0.55, cx = len * 0.42, depth = o.lobeDepth ?? 0.35, N = 90;
    for (let i = 0; i <= N; i++) {
      const th = -Math.PI * 0.92 + (i / N) * Math.PI * 1.84;              // 0 = toward the tip
      // lobe tips at the leaf tip and every PI/k (k = 2.5: 3 main lobes, 2.86: 5); exponents below 1
      // give pointed tips (plane, maple), above 1 rounded ones (fig)
      const lobe = 1 - Math.pow(Math.abs(Math.sin(th * (n === 3 ? 2.5 : 2.86))), o.lobeSharp ?? 0.8);
      let r = R * (1 - depth + depth * lobe) * (1 - 0.18 * Math.abs(th) / Math.PI);
      if (o.serrate) r *= 1 + ((i % 2) ? 0.025 : -0.025);
      const px = cx + Math.cos(th) * r, py = Math.sin(th) * r * (wid / len) * 1.1;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
  } else if (shape === 'fan') {
    // Ginkgo: a wedge widening to a wavy, notched outer edge.
    g.moveTo(0, 0);
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const th = -0.75 + 1.5 * i / N, notch = Math.abs(i - N / 2) < 1.2 ? 0.8 : 1;
      g.lineTo(Math.cos(th) * len * notch * (0.95 + 0.05 * Math.sin(i * 2.3)), Math.sin(th) * len * notch * (wid / len) * 1.4);
    }
    g.closePath();
  } else {
    const prof = PROFILES[shape] || PROFILES.elliptic, N = 28;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N; let w = prof(t) * wid / 2;
      if (o.serrate && i > 1 && i < N - 1) w *= (i % 2) ? 1.06 : 0.94;
      pts.push([t * len, w]);
    }
    g.moveTo(0, 0);
    for (const [px, w] of pts) g.lineTo(px, -w);
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }
  // Light falls across the blade: one half lighter, base slightly darker than the tip.
  const lit = rand() < 0.5 ? -1 : 1;
  const gr = g.createLinearGradient(0, -wid / 2 * lit, 0, wid / 2 * lit);
  const cc = o.under ? o.under : c;
  gr.addColorStop(0, rgbStr(shade(cc, 0.12 + (o.gloss || 0) * 0.12)));
  gr.addColorStop(0.5, rgbStr(cc));
  gr.addColorStop(1, rgbStr(shade(cc, -0.22)));
  g.fillStyle = gr; g.fill();
  if (o.edge !== false) { g.strokeStyle = rgbStr(shade(cc, -0.3), 0.35); g.lineWidth = Math.max(0.6, wid * 0.03); g.stroke(); }
  // Midrib and a few veins.
  if (len > 7 && o.vein !== false) {
    g.strokeStyle = rgbStr(shade(cc, o.under ? -0.15 : 0.22), 0.55); g.lineWidth = Math.max(0.6, wid * 0.05);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(len * (o.lobes ? 0.9 : 0.92), 0); g.stroke();
    if (o.lobes) {
      for (const th of [-0.9, 0.9, -1.8, 1.8].slice(0, o.lobes - 1)) { g.beginPath(); g.moveTo(len * 0.38, 0); g.lineTo(len * 0.38 + Math.cos(th) * len * 0.42, Math.sin(th) * len * 0.42 * (wid / len)); g.stroke(); }
    } else if (len > 16) {
      g.lineWidth = Math.max(0.5, wid * 0.025); g.strokeStyle = rgbStr(shade(cc, 0.15), 0.3);
      for (let t = 0.2; t < 0.85; t += 0.13) for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(t * len, 0); g.lineTo((t + 0.12) * len, s * wid * 0.38 * PROFILES[shape in PROFILES ? shape : 'elliptic'](t + 0.06)); g.stroke();
      }
    }
  }
  // Glossy leaves: a soft specular streak along one half.
  if (o.gloss && !o.under) {
    const hl = g.createLinearGradient(len * 0.15, 0, len * 0.8, 0);
    hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.45, `rgba(240,250,235,${0.28 * o.gloss})`); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl;
    g.beginPath(); g.ellipse(len * 0.48, -wid * 0.14 * lit, len * 0.32, wid * 0.13, 0, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function twig(g, pts, w0, w1, col) {
  g.strokeStyle = rgbStr(col); g.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    g.lineWidth = w0 + (w1 - w0) * (i / (pts.length - 1));
    g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke();
  }
}
// A gently curved polyline from (x0,y0) heading `ang` (canvas radians, -PI/2 = up) for length L.
function curve(x0, y0, ang, L, bend, n = 10) {
  const pts = [[x0, y0]]; let x = x0, y = y0, a = ang;
  for (let i = 0; i < n; i++) { a += bend / n; x += Math.cos(a) * L / n; y += Math.sin(a) * L / n; pts.push([x, y]); }
  return pts;
}
const at = (pts, t) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; };
const dirAt = (pts, t) => { const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))); return Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); };

// ------------------------------------------------------------------ sprig layouts (one cell)
// S = cell size in px. L.* are fractions of S. Colours come in as RGB arrays.
const UP = -Math.PI / 2;
const SPRIGS = {
  // Simple leaves along a twig (alternate, or opposite with L.opposite), with side twigs if L.side.
  simple(g, S, L, P, rand) {
    const drawShoot = (x0, y0, ang, len, depth) => {
      const pts = curve(x0, y0, ang, len, (rand() - 0.5) * 0.8);
      twig(g, pts, S * 0.012 * (depth ? 0.7 : 1), S * 0.004, P.twig);
      const n = Math.max(2, Math.round((L.nodes || 7) * (depth ? 0.7 : 1)));
      for (let i = 0; i < n; i++) {
        const t = 0.18 + 0.8 * i / n, [px, py] = at(pts, t), d = dirAt(pts, t);
        const sides = L.opposite ? [-1, 1] : [i % 2 ? -1 : 1];
        for (const s of sides) {
          const ll = S * L.len * (0.75 + rand() * 0.4) * (1 - 0.25 * Math.abs(t - 0.55));
          const fore = 0.45 + rand() * 0.55;
          const a = d + s * (L.spread ?? 0.85) * (0.75 + rand() * 0.5);
          drawLeaf(g, px, py, a, ll, ll * L.wid * fore, jitter(pick(P.leaf, rand), rand), rand, { ...L, under: rand() < (L.underFrac || 0) ? P.under : null });
        }
        if (L.side && !depth && i % 3 === 1) drawShoot(px, py, d + (i % 2 ? -1 : 1) * 0.7, len * 0.55, 1);
      }
      const [tx, ty] = pts[pts.length - 1];
      drawLeaf(g, tx, ty, dirAt(pts, 0.98) + (rand() - 0.5) * 0.3, S * L.len * 0.9, S * L.len * L.wid * 0.8, jitter(pick(P.leaf, rand), rand), rand, L);
    };
    const shoots = L.shoots || 1;
    for (let k = 0; k < shoots; k++) {
      const a = UP + (shoots > 1 ? (k / (shoots - 1) - 0.5) * 0.9 : 0) + (rand() - 0.5) * 0.25;
      drawShoot(S / 2 + (rand() - 0.5) * S * 0.05, S * 0.99, a, S * (L.twigLen || 0.78) * (0.85 + rand() * 0.2), 0);
    }
  },
  // Leaves crowded at the twig end (magnolia, Brisbane box, cape chestnut, carrotwood-like rosettes).
  cluster(g, S, L, P, rand) {
    const rosettes = L.rosettes || 2;
    for (let k = 0; k < rosettes; k++) {
      const a0 = UP + (rosettes > 1 ? (k / (rosettes - 1) - 0.5) * 0.7 : 0);
      const pts = curve(S / 2, S * 0.99, a0, S * (0.3 + rand() * 0.15), (rand() - 0.5) * 0.4);
      twig(g, pts, S * 0.016, S * 0.009, P.twig);
      const [cx, cy] = pts[pts.length - 1], n = L.nodes || 7;
      // back leaves first (darker), then front
      for (let i = 0; i < n; i++) {
        const a = UP + (i / (n - 1) - 0.5) * (L.fan || 2.6) + (rand() - 0.5) * 0.3;
        const ll = S * L.len * (0.7 + rand() * 0.4), fore = 0.5 + rand() * 0.5;
        drawLeaf(g, cx, cy, a, ll, ll * L.wid * fore, jitter(pick(P.leaf, rand), rand), rand, { ...L, under: rand() < (L.underFrac || 0) ? P.under : null });
      }
    }
  },
  // Pinnately compound leaves radiating from a twig (tipu, carob, ash, pistache, carrotwood).
  pinnate(g, S, L, P, rand) {
    const leaves = L.leaves || 3;
    const tw = curve(S / 2, S * 0.99, UP + (rand() - 0.5) * 0.2, S * 0.35, (rand() - 0.5) * 0.4);
    twig(g, tw, S * 0.014, S * 0.008, P.twig);
    for (let k = 0; k < leaves; k++) {
      const t = 0.3 + 0.7 * k / Math.max(1, leaves - 1), [x0, y0] = at(tw, t);
      const a = UP + (leaves > 1 ? (k / (leaves - 1) - 0.5) * (L.fan || 2.0) : 0) + (rand() - 0.5) * 0.3;
      const rl = S * (L.rachis || 0.6) * (0.8 + rand() * 0.3);
      const pts = curve(x0, y0, a, rl, (rand() - 0.5) * 0.6);
      twig(g, pts, S * 0.006, S * 0.003, P.rachis || P.twig);
      const n = L.pairs || 6, fore = 0.55 + rand() * 0.45;
      for (let i = 0; i < n; i++) {
        const tt = 0.12 + 0.84 * i / n, [px, py] = at(pts, tt), d = dirAt(pts, tt);
        const ll = S * L.len * (0.8 + rand() * 0.3) * (L.taperPairs ? 1 - 0.4 * tt : 1);
        for (const s of [-1, 1]) drawLeaf(g, px, py, d + s * (L.spread ?? 1.1), ll, ll * L.wid * fore, jitter(pick(P.leaf, rand), rand, 0.06), rand, L);
      }
      if (!L.even) { const [ex, ey] = pts[pts.length - 1]; drawLeaf(g, ex, ey, dirAt(pts, 0.98), S * L.len, S * L.len * L.wid * fore, jitter(pick(P.leaf, rand), rand), rand, L); }
    }
  },
  // Bipinnate, fern-like (jacaranda: tiny leaflets; flame tree: larger ones).
  bipinnate(g, S, L, P, rand) {
    const leaves = L.leaves || 2;
    for (let k = 0; k < leaves; k++) {
      const a = UP + (leaves > 1 ? (k / (leaves - 1) - 0.5) * (L.fan || 1.2) : 0) + (rand() - 0.5) * 0.3;
      const pts = curve(S / 2, S * 0.99, a, S * (L.rachis || 0.9) * (0.85 + rand() * 0.15), (rand() - 0.5) * 0.5);
      twig(g, pts, S * 0.008, S * 0.003, P.rachis || P.twig);
      const np = L.pinnae || 8;
      for (let i = 0; i < np; i++) {
        const t = 0.15 + 0.82 * i / np, [px, py] = at(pts, t), d = dirAt(pts, t);
        for (const s of [-1, 1]) {
          const pl = S * (L.pinna || 0.22) * (1 - 0.5 * Math.abs(t - 0.45)) * (0.85 + rand() * 0.3);
          const pp = curve(px, py, d + s * (L.pinnaAngle || 1.0), pl, s * 0.2, 6);
          twig(g, pp, S * 0.0035, S * 0.002, P.rachis || P.twig);
          const nl = L.leaflets || 9, fore = 0.5 + rand() * 0.5;
          for (let j = 0; j < nl; j++) {
            const tt = 0.1 + 0.88 * j / nl, [lx, ly] = at(pp, tt), dd = dirAt(pp, tt);
            const ll = S * L.len * (0.8 + rand() * 0.4);
            for (const s2 of [-1, 1]) drawLeaf(g, lx, ly, dd + s2 * (L.spread ?? 1.0), ll, ll * L.wid * fore, jitter(pick(P.leaf, rand), rand, 0.07), rand, { ...L, vein: false, edge: false });
          }
        }
      }
    }
  },
  // Palmately compound leaves: leaflets radiating from the end of a long petiole (floss silk, trumpet tree).
  palmate(g, S, L, P, rand) {
    const leaves = L.leaves || 3;
    for (let k = 0; k < leaves; k++) {
      const a = UP + (leaves > 1 ? (k / (leaves - 1) - 0.5) * (L.fan || 1.6) : 0) + (rand() - 0.5) * 0.3;
      const pts = curve(S / 2, S * 0.99, a, S * (L.petiole || 0.35) * (0.8 + rand() * 0.4), (rand() - 0.5) * 0.5);
      twig(g, pts, S * 0.008, S * 0.005, P.rachis || P.twig);
      const [cx, cy] = pts[pts.length - 1], d = dirAt(pts, 0.95), n = L.leaflets || 5, fore = 0.5 + rand() * 0.5;
      for (let i = 0; i < n; i++) {
        const off = (i / (n - 1) - 0.5) * (L.spread ?? 2.4);
        const ll = S * L.len * (1 - 0.45 * Math.abs(off) / 1.3) * (0.85 + rand() * 0.25);
        drawLeaf(g, cx, cy, d + off, ll, ll * L.wid * fore, jitter(pick(P.leaf, rand), rand), rand, L);
      }
    }
  },
  // Many narrow leaves set spirally along shoots (fern pine, yew pine, bottlebrush, olive).
  needle(g, S, L, P, rand) {
    const shoots = L.shoots || 3;
    for (let k = 0; k < shoots; k++) {
      const a = UP + (shoots > 1 ? (k / (shoots - 1) - 0.5) * (L.fan || 1.0) : 0) + (rand() - 0.5) * 0.25;
      const pts = curve(S / 2 + (rand() - 0.5) * S * 0.08, S * 0.99, a, S * (L.twigLen || 0.85) * (0.8 + rand() * 0.25), (rand() - 0.5) * 0.6);
      twig(g, pts, S * 0.01, S * 0.004, P.twig);
      const n = L.nodes || 22;
      for (let i = 0; i < n; i++) {
        const t = 0.08 + 0.9 * i / n, [px, py] = at(pts, t), d = dirAt(pts, t);
        const s = (i % 2 ? -1 : 1), ll = S * L.len * (0.7 + rand() * 0.5) * (t > 0.85 ? 0.7 : 1);
        drawLeaf(g, px, py, d + s * (L.spread ?? 0.6) * (0.6 + rand() * 0.7), ll, ll * L.wid * (0.6 + rand() * 0.4), jitter(pick(P.leaf, rand), rand), rand, { ...L, vein: ll > 12 });
      }
    }
  },
  // Palo verde: green zig-zag twigs carrying long thin pinnae with tiny, widely spaced leaflets.
  sparse(g, S, L, P, rand) {
    const shoots = L.shoots || 3;
    for (let k = 0; k < shoots; k++) {
      const a = UP + (k / Math.max(1, shoots - 1) - 0.5) * 1.3 + (rand() - 0.5) * 0.3;
      const pts = curve(S / 2, S * 0.99, a, S * 0.55 * (0.8 + rand() * 0.3), (rand() - 0.5) * 0.9, 6);
      twig(g, pts, S * 0.012, S * 0.006, P.twig);
      for (let i = 0; i < 4; i++) {
        const t = 0.3 + 0.7 * i / 4, [px, py] = at(pts, t), d = dirAt(pts, t);
        for (const s of [-1, 1]) {
          const pp = curve(px, py, d + s * 0.55, S * 0.38 * (0.7 + rand() * 0.4), s * 0.25, 8);
          twig(g, pp, S * 0.004, S * 0.0025, P.rachis);
          for (let j = 1; j < 9; j++) {
            const [lx, ly] = at(pp, j / 9), dd = dirAt(pp, j / 9);
            for (const s2 of [-1, 1]) drawLeaf(g, lx, ly, dd + s2 * 1.2, S * L.len, S * L.len * L.wid, jitter(pick(P.leaf, rand), rand), rand, { shape: 'elliptic', vein: false, edge: false });
          }
        }
      }
    }
  },
};
const pick = (arr, rand) => arr[Math.floor(rand() * arr.length)];

// ------------------------------------------------------------------ flower / fruit cells
const EXTRAS = {
  // Floss silk: five-petalled pink flowers, white-cream throats, among a few palmate leaves.
  ceibaFlower(g, S, L, P, rand) {
    SPRIGS.palmate(g, S, { ...L, leaves: 3 }, P, rand);
    const n = 6 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const x = S * (0.25 + rand() * 0.5), y = S * (0.15 + rand() * 0.45), r = S * (0.075 + rand() * 0.03);
      twig(g, [[S / 2, S * 0.75], [x, y]], S * 0.006, S * 0.004, P.twig);
      const pink = jitter(hex2rgb(pick(['#e0679e', '#ea7fb0', '#d65a92', '#f08cbb'], rand)), rand, 0.06);
      g.save(); g.translate(x, y); g.rotate(rand() * 6.28); g.scale(1, 0.6 + rand() * 0.4);
      for (let k = 0; k < 5; k++) {
        g.rotate(Math.PI * 2 / 5);
        const gr = g.createLinearGradient(0, 0, r, 0);
        gr.addColorStop(0, rgbStr([250, 240, 215])); gr.addColorStop(0.35, rgbStr(shade(pink, 0.15))); gr.addColorStop(1, rgbStr(pink));
        g.fillStyle = gr; g.beginPath(); g.ellipse(r * 0.55, 0, r * 0.55, r * 0.26, 0, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = rgbStr([245, 235, 190]); g.beginPath(); g.arc(0, 0, r * 0.14, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  },
  // Chinese flame tree: upright panicles of papery three-sided capsules, salmon to rose.
  capsules(g, S, L, P, rand) {
    const stems = curve(S / 2, S * 0.99, UP, S * 0.8, (rand() - 0.5) * 0.3);
    twig(g, stems, S * 0.01, S * 0.004, [120, 105, 70]);
    for (let i = 0; i < 42; i++) {
      const t = 0.2 + rand() * 0.8, [bx, by] = at(stems, t), side = rand() < 0.5 ? -1 : 1;
      const br = curve(bx, by, UP + side * (0.5 + rand() * 0.6), S * (0.12 + 0.2 * (1 - t)), side * 0.3, 4);
      twig(g, br, S * 0.004, S * 0.003, [130, 110, 75]);
      const [cx, cy] = br[br.length - 1], h = S * (0.085 + rand() * 0.035), w = h * 0.85;
      const col = jitter(hex2rgb(pick(P.fruit || ['#e58f78', '#d9786a', '#efab8a', '#c96f62', '#e9a07c'], rand)), rand, 0.07);
      g.save(); g.translate(cx, cy); g.rotate((rand() - 0.5) * 0.8);
      const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0);
      gr.addColorStop(0, rgbStr(shade(col, -0.2))); gr.addColorStop(0.5, rgbStr(shade(col, 0.15))); gr.addColorStop(1, rgbStr(shade(col, -0.1)));
      g.fillStyle = gr; g.beginPath();
      g.moveTo(0, -h); g.quadraticCurveTo(w * 0.75, -h * 0.55, 0, h * 0.25); g.quadraticCurveTo(-w * 0.75, -h * 0.55, 0, -h); g.fill();
      g.strokeStyle = rgbStr(shade(col, -0.35), 0.5); g.lineWidth = 1; g.beginPath(); g.moveTo(0, -h); g.lineTo(0, h * 0.2); g.stroke();
      g.restore();
    }
  },
  // Lemon bottlebrush: crimson brushes of stamens with yellow anthers below a tuft of narrow leaves.
  bottlebrush(g, S, L, P, rand) {
    for (let k = 0; k < 2; k++) {
      const pts = curve(S * (0.38 + k * 0.24), S * 0.99, UP + (k - 0.5) * 0.5, S * 0.85, (rand() - 0.5) * 0.4);
      twig(g, pts, S * 0.01, S * 0.005, P.twig);
      for (let i = 0; i < 70; i++) {
        const t = 0.3 + rand() * 0.38, [px, py] = at(pts, t), d = dirAt(pts, t) + (rand() < 0.5 ? -1 : 1) * (1.2 + rand() * 0.5);
        const ll = S * (0.07 + rand() * 0.03), ex = px + Math.cos(d) * ll, ey = py + Math.sin(d) * ll;
        g.strokeStyle = rgbStr(jitter([196, 26, 38], rand, 0.1)); g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey); g.stroke();
        g.fillStyle = rgbStr([235, 200, 70]); g.fillRect(ex - 1, ey - 1, 2, 2);
      }
      for (let i = 0; i < 12; i++) {
        const t = 0.7 + 0.3 * i / 12, [px, py] = at(pts, t), d = dirAt(pts, t) + (i % 2 ? -1 : 1) * 0.5;
        drawLeaf(g, px, py, d, S * 0.16, S * 0.025, jitter(pick(P.leaf, rand), rand), rand, { shape: 'lanceolate' });
      }
    }
  },
  // Chitalpa: loose clusters of pale pink, frilled trumpet flowers among narrow leaves.
  trumpets(g, S, L, P, rand) {
    SPRIGS.simple(g, S, { ...L, nodes: 5 }, P, rand);
    for (let i = 0; i < 9; i++) {
      const x = S * (0.3 + rand() * 0.4), y = S * (0.1 + rand() * 0.35), r = S * 0.05;
      const col = jitter(hex2rgb(pick(['#f0c8dc', '#e8b4cf', '#f5dbe7'], rand)), rand, 0.05);
      g.fillStyle = rgbStr(col); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgbStr([170, 110, 160], 0.6); g.beginPath(); g.arc(x, y, r * 0.35, 0, Math.PI * 2); g.fill();
    }
  },
  // Southern magnolia: rust-red seed cones (October) in the leaf rosette.
  cones(g, S, L, P, rand) {
    SPRIGS.cluster(g, S, { ...L, rosettes: 1 }, P, rand);
    const x = S * (0.45 + rand() * 0.1), y = S * 0.4;
    g.fillStyle = rgbStr([170, 70, 50]); g.beginPath(); g.ellipse(x, y, S * 0.05, S * 0.1, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 14; i++) { g.fillStyle = rgbStr([215, 50, 40]); g.beginPath(); g.arc(x + (rand() - 0.5) * S * 0.07, y + (rand() - 0.5) * S * 0.16, S * 0.012, 0, 6.3); g.fill(); }
  },
  // Glossy privet / carob: panicles or bunches of dark fruit.
  berries(g, S, L, P, rand) {
    SPRIGS[L.kind || 'simple'](g, S, { ...L, nodes: Math.max(3, (L.nodes || 6) - 2) }, P, rand);
    const stems = curve(S / 2, S * 0.7, UP, S * 0.4, 0.3, 5);
    twig(g, stems, S * 0.006, S * 0.003, [110, 120, 80]);
    for (let i = 0; i < 40; i++) {
      const [bx, by] = at(stems, rand());
      g.fillStyle = rgbStr(jitter(hex2rgb(pick(P.fruit || ['#2c3350', '#3b3f62', '#4a4f6d'], rand)), rand, 0.1));
      g.beginPath(); g.arc(bx + (rand() - 0.5) * S * 0.18, by + (rand() - 0.5) * S * 0.1, S * 0.016, 0, 6.3); g.fill();
    }
  },
};

/**
 * Leaf atlas for one species: `cells` square cells in a row. Cells 0..n-1 are leaf sprigs in a few
 * tones (fresh, mature, shaded); the last cell may be a flower / fruit / autumn cell (spec.extra).
 * Returns { texture, cells, extraCell } (extraCell = index of the special cell, or -1).
 */
export function leafAtlas(THREE, spec, key) {
  const d = leafAtlasData(spec, key);
  return { texture: levelsTexture(THREE, d.levels), cells: d.cells, extraCell: d.extraCell };
}
/** Pixel data for leafAtlas (runs in a worker too): { levels, cells, extraCell }. */
export function leafAtlasCells(spec) { const cells = spec.cells || 4; return { cells, extraCell: (spec.extra || spec.autumn) && cells > 1 ? cells - 1 : -1 }; }
export function leafAtlasData(spec, key) {
  const S = 256, cells = spec.cells || 4;
  const { cv, g } = canvas(S * cells, S);
  const rand = rng('leaf:' + key);
  const leafCols = (spec.colors || ['#5f7a3a']).map(hex2rgb);
  const P = {
    leaf: leafCols, under: spec.under ? hex2rgb(spec.under) : null,
    twig: hex2rgb(spec.twig || '#6d5a43'), rachis: hex2rgb(spec.rachis || spec.twig || '#6d6a43'),
    fruit: spec.extra?.colors,
  };
  const L = { ...spec.sprig };
  const nLeafCells = spec.extra ? cells - 1 : cells;
  for (let c = 0; c < nLeafCells; c++) {
    g.save(); g.translate(c * S, 0);
    g.beginPath(); g.rect(2, 2, S - 4, S - 4); g.clip();
    // tone per cell: 0 fresh/light, 1 mature, 2 shade-darker, 3 mixed
    const tone = [0.1, 0, -0.12, 0.04][c];
    const Pc = { ...P, leaf: P.leaf.map(col => shade(col, tone)) };
    if (spec.autumn && c === nLeafCells - 1) Pc.leaf = spec.autumn.map(hex2rgb);
    SPRIGS[L.kind](g, S, L, Pc, rand);
    g.restore();
  }
  if (spec.extra) {
    g.save(); g.translate((cells - 1) * S, 0); g.beginPath(); g.rect(2, 2, S - 4, S - 4); g.clip();
    EXTRAS[spec.extra.kind](g, S, L, P, rand);
    g.restore();
  }
  const px = g.getImageData(0, 0, cv.width, cv.height).data;
  return { levels: coverageLevels(px, cv.width, cv.height), ...leafAtlasCells(spec) };
}

// ------------------------------------------------------------------ tileable noise
function makeNoise(seed) {
  const r = rng(seed), perm = new Uint16Array(512), grad = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; grad[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  const h = (x, y) => grad[perm[(perm[x & 255] + y) & 511] & 255];
  const sm = t => t * t * (3 - 2 * t);
  /** value noise in [0,1], periodic with period (px, py) lattice cells */
  return (x, y, px, py) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
    const a = h(x0, y0), b = h(x1, y0), c = h(x0, y1), d = h(x1, y1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
function fbm(n, u, v, fx, fy, oct = 4) {
  let s = 0, amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) { s += amp * n(u * fx, v * fy, fx, fy); tot += amp; fx *= 2; fy *= 2; amp *= 0.5; }
  return s / tot;
}
// Cellular (Worley-like) on a periodic grid: distance to nearest and second-nearest feature points.
function makeCells(seed, cx, cy, aspect = 2) {
  const r = rng(seed), pts = [];
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) pts.push([(i + r()) / cx, (j + r()) / cy, r()]);
  return (u, v) => {
    const gi = Math.floor(u * cx), gj = Math.floor(v * cy);
    let d1 = 9, d2 = 9, id = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ((gi + di) % cx + cx) % cx, jj = ((gj + dj) % cy + cy) % cy, p = pts[jj * cx + ii];
      // nearest periodic copy of the feature point; v is `aspect` times longer than u on the stem
      let dx = p[0] - u, dy = p[1] - v; dx -= Math.round(dx); dy -= Math.round(dy); dy *= aspect;
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
    }
    return { d1: Math.sqrt(d1), d2: Math.sqrt(d2), id };
  };
}

// ------------------------------------------------------------------ bark
// Bark styles: (u, v, noise) -> [height 0..1, r, g, b]. u runs around the stem, v along it.
// The texture is 128 x 256, so one repeat covers a stem's circumference and twice that along it.
const BARK = {
  // Rough, vertically furrowed (tipu, ash, oaks, carob, robinia, jacaranda, trumpet tree).
  furrowed(u, v, N, C, P) {
    const warp = fbm(N, u, v, 4, 4, 3) - 0.5;
    const ridge = Math.abs(Math.sin((u * (P.ridges || 9) + warp * 1.6) * Math.PI));
    const brk = fbm(N, u + 3.1, v, 10, 6, 3);
    let h = Math.pow(ridge, 0.6) * (0.55 + 0.45 * brk);
    h *= 0.8 + 0.2 * fbm(N, u, v + 7, 16, 32, 2);
    const c = mix(C.dark, C.light, clamp01(h * 1.1 + (fbm(N, u, v, 8, 8, 2) - 0.5) * 0.5));
    return [h, ...c];
  },
  // London plane / sycamore: smooth, flaking in jigsaw patches of cream, olive and grey-brown.
  mottled(u, v, N, C, P, cells) {
    const w = fbm(N, u, v, 6, 6, 3) - 0.5;
    const c1 = cells(u + w * 0.06, v + w * 0.06);
    const edge = clamp01((c1.d2 - c1.d1) * (P.edge || 22));
    const pal = C.patches;
    const k = Math.min(pal.length - 1, Math.floor(c1.id * pal.length));
    let col = pal[k];
    col = mix(col, C.light, (fbm(N, u, v, 20, 20, 2) - 0.5) * 0.3 + 0.1);
    const h = 0.5 + 0.25 * (c1.id - 0.5) * edge + 0.08 * fbm(N, u, v, 30, 30, 2) - (1 - edge) * 0.25;
    if (edge < 1) col = mix(shade(col, -0.25), col, edge);
    return [h, ...col];
  },
  // Smooth bark with faint horizontal lenticels and soft blotches (figs, magnolia, pear, privet).
  smooth(u, v, N, C, P) {
    const b = fbm(N, u, v, 4, 8, 4);
    const len = Math.pow(fbm(N, u, v, 6, 90, 2), 6) * 3;   // stretched across the stem
    const h = 0.5 + (b - 0.5) * 0.25 - len * 0.2;
    const col = mix(mix(C.dark, C.light, clamp01(b * 1.2)), C.dark, clamp01(len));
    return [h, ...col];
  },
  // Floss silk: green, smooth, with grey-green streaks running up the stem.
  streaked(u, v, N, C, P) {
    const s = fbm(N, u, v, 14, 2, 3), b = fbm(N, u, v, 4, 6, 3);
    const h = 0.5 + (s - 0.5) * 0.3;
    const col = mix(mix(C.dark, C.light, clamp01(b * 1.3 - 0.1)), C.streak, clamp01((s - 0.55) * 3));
    return [h, ...col];
  },
  // Chinese elm / Brisbane box lower trunk: small flakes, orange-tan under grey.
  flaky(u, v, N, C, P, cells) {
    const c1 = cells(u, v), w = fbm(N, u, v, 10, 10, 2);
    const edge = clamp01((c1.d2 - c1.d1) * 40);
    const col = c1.id < (P.under ?? 0.35) ? mix(C.under, C.light, w * 0.4) : mix(C.dark, C.light, w);
    const h = (c1.id < (P.under ?? 0.35) ? 0.35 : 0.6) * edge + 0.2 * w;
    return [h, ...(edge < 1 ? mix(shade(col, -0.3), col, edge) : col)];
  },
  // Papery, fibrous, finely fissured (bottlebrush, olive when old).
  fibrous(u, v, N, C, P) {
    const f = fbm(N, u, v, 40, 3, 3), b = fbm(N, u, v, 5, 5, 3);
    const h = Math.pow(f, 1.4) * 0.8 + b * 0.2;
    return [h, ...mix(C.dark, C.light, clamp01(f * 1.2))];
  },
};

/**
 * Bark colour + normal map for a style and palette. P.style picks the generator. Returns
 * { map, normalMap } tiling in both directions.
 */
export function barkTextures(THREE, P, key) {
  const d = barkData(P, key);
  return barkWrap(THREE, d);
}
export function barkWrap(THREE, { color, normal, W, H }) {
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  };
  return { map: mk(color, true), normalMap: mk(normal, false) };
}
/** Pixel data for barkTextures (runs in a worker too): { color, normal, W, H }. */
export function barkData(P, key) {
  const W = 128, H = 256, N = makeNoise('bark:' + key);
  const cells = makeCells('barkc:' + key, P.cellsX || 6, P.cellsY || 12);
  const C = {
    dark: hex2rgb(P.dark || '#4a3f33'), light: hex2rgb(P.light || '#8c7c66'),
    streak: hex2rgb(P.streak || '#8f9a80'), under: hex2rgb(P.underCol || '#b07a4a'),
    patches: (P.patches || ['#c9c4a2', '#9aa07a', '#7d7a66', '#d8d2b8']).map(hex2rgb),
  };
  const fn = BARK[P.style || 'furrowed'];
  const hgt = new Float32Array(W * H), col = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [h, r, g, b] = fn(x / W, y / H, N, C, P, cells);
    const i = y * W + x; hgt[i] = h;
    col[i * 4] = r; col[i * 4 + 1] = g; col[i * 4 + 2] = b; col[i * 4 + 3] = 255;
  }
  const nrm = new Uint8Array(W * H * 4), k = P.relief ?? 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const hx = hgt[y * W + (x + 1) % W] - hgt[y * W + (x - 1 + W) % W];
    const hy = hgt[((y + 1) % H) * W + x] - hgt[((y - 1 + H) % H) * W + x];
    let nx = -hx * k, ny = hy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * W + x) * 4;
    nrm[i] = (nx * 0.5 + 0.5) * 255; nrm[i + 1] = (ny * 0.5 + 0.5) * 255; nrm[i + 2] = (nz * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
  }
  return { color: col, normal: nrm, W, H };
}

// ------------------------------------------------------------------ palm textures
/**
 * Palm frond atlas, 1024 x 1024. Regions (u0, v0, u1, v1 in texture space, v up):
 *   fan:  live costapalmate blade (u across the segments, v from the hastula out to the tips)
 *   dead: the same blade dried to straw-brown and tattered (fan-palm skirt)
 *   strip: leaflet strip for pinnate fronds (u along the rachis, v from the rachis outward)
 *   rachis: solid petiole / rachis colour
 *   fruit: hanging fruit bunch (dates, queen-palm fruit)
 */
export const PALM_REGIONS = {
  fan: [0, 0.5, 0.875, 1], dead: [0, 0, 0.875, 0.5],
  stripA: [0, 0.5, 0.875, 0.75], stripB: [0, 0.75, 0.875, 1], stripDead: [0, 0, 0.875, 0.25],
  rachis: [0.89, 0.02, 0.99, 0.48], fruit: [0.885, 0.52, 0.995, 0.98],
};
export function palmAtlas(THREE, kind, P, key) {
  const W = 1024, H = 1024, { cv, g } = canvas(W, H), rand = rng('palm:' + key);
  const live = (P.frond || ['#6f8a48']).map(hex2rgb), dead = (P.dead || ['#9c7f55', '#8a6c45', '#b39466']).map(hex2rgb);
  const region = (r, fn) => {   // region in texture space (v up) -> canvas rect (y down)
    const [u0, v0, u1, v1] = r, x = u0 * W, y = (1 - v1) * H, w = (u1 - u0) * W, h = (v1 - v0) * H;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore();
  };
  if (kind === 'fan') {
    // Segments run bottom (hastula, v=0) to top (tips, v=1); split for the outer ~45% into drooping
    // ribbons with threadlike filaments between them (Washingtonia).
    const blade = (cols, tatter) => (w, h) => {
      const nseg = 44, sw = w / nseg;
      for (let i = 0; i < nseg; i++) {
        const c = jitter(pick(cols, rand), rand, 0.07), x0 = i * sw;
        const split = h * (0.42 + rand() * 0.12);          // canvas y where the segment frees itself
        const tip = h * (tatter ? 0.02 + rand() * 0.25 : 0.01 + rand() * 0.06);
        const gr = g.createLinearGradient(x0, 0, x0 + sw, 0);
        gr.addColorStop(0, rgbStr(shade(c, -0.18))); gr.addColorStop(0.5, rgbStr(shade(c, 0.1))); gr.addColorStop(1, rgbStr(shade(c, -0.12)));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x0 - 0.5, h); g.lineTo(x0 + sw + 0.5, h); g.lineTo(x0 + sw + 0.5, split);
        g.quadraticCurveTo(x0 + sw * 0.8, (split + tip) / 2, x0 + sw * 0.55, tip);
        g.lineTo(x0 + sw * 0.45, tip); g.quadraticCurveTo(x0 + sw * 0.2, (split + tip) / 2, x0 - 0.5, split);
        g.closePath(); g.fill();
        // fold line down the segment
        g.strokeStyle = rgbStr(shade(c, 0.22), 0.5); g.lineWidth = 1;
        g.beginPath(); g.moveTo(x0 + sw / 2, h); g.lineTo(x0 + sw / 2, tip + 4); g.stroke();
        // filaments hanging in the gaps (Washingtonia carries few when old; more on young leaves)
        if (rand() < 0.6) {
          g.strokeStyle = rgbStr(tatter ? shade(c, -0.1) : [190, 180, 150], 0.7); g.lineWidth = 0.8;
          g.beginPath(); g.moveTo(x0, split); g.quadraticCurveTo(x0 + (rand() - 0.5) * sw, split * 0.6, x0 + (rand() - 0.5) * sw * 2, split * (0.2 + rand() * 0.4)); g.stroke();
        }
        if (tatter && rand() < 0.4) { g.clearRect(x0, h * (0.3 + rand() * 0.4), sw, h * 0.08 * rand()); }
      }
    };
    region(PALM_REGIONS.fan, blade(live, false));
    region(PALM_REGIONS.dead, blade(dead, true));
  } else {
    // Leaflet strips: the rachis along the bottom edge (v=0), leaflets running outward and
    // forward (toward u=1, the frond tip), shortening toward both ends of the frond.
    const strip = (cols, phase, droop, isDead) => (w, h) => {
      const n = P.leaflets || 120;
      for (let i = 0; i < n; i++) {
        const t = (i + phase + rand() * 0.4) / n, x0 = t * w;
        const lenK = Math.sin(Math.PI * Math.min(1, 0.06 + t * 1.02)) * (0.75 + rand() * 0.25) * (t < 0.12 ? t / 0.12 : 1);
        const L = h * 0.96 * lenK, fw = (P.leafletW || 5) * (0.8 + rand() * 0.5);
        const c = jitter(pick(cols, rand), rand, 0.07);
        const ang = (P.forward ?? 0.55) + (rand() - 0.5) * 0.15;   // lean toward the tip
        const x1 = x0 + Math.sin(ang) * L, y1 = h - Math.cos(ang) * L;
        const cxp = x0 + Math.sin(ang) * L * 0.5 + droop * L * 0.25, cyp = h - Math.cos(ang) * L * 0.5;
        const gr = g.createLinearGradient(x0 - fw, 0, x0 + fw, 0);
        gr.addColorStop(0, rgbStr(shade(c, -0.15))); gr.addColorStop(0.5, rgbStr(shade(c, 0.12))); gr.addColorStop(1, rgbStr(shade(c, -0.1)));
        g.fillStyle = rgbStr(c);
        g.beginPath(); g.moveTo(x0 - fw / 2, h);
        g.quadraticCurveTo(cxp - fw / 2, cyp, x1, y1 + droop * L * 0.3);
        g.quadraticCurveTo(cxp + fw / 2, cyp, x0 + fw / 2, h); g.closePath(); g.fill();
        g.strokeStyle = rgbStr(shade(c, 0.25), 0.55); g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(x0, h); g.quadraticCurveTo(cxp, cyp, x1, y1 + droop * L * 0.3); g.stroke();
        if (isDead && rand() < 0.3) g.clearRect(x0, 0, fw * 2, h * rand());
      }
      // spines at the base (date palm)
      if (P.spines) for (let i = 0; i < 18; i++) {
        const x0 = (i / 18) * w * 0.12, L = h * (0.2 + rand() * 0.25);
        g.strokeStyle = rgbStr([170, 160, 110]); g.lineWidth = 2;
        g.beginPath(); g.moveTo(x0, h); g.lineTo(x0 + L * 0.5, h - L); g.stroke();
      }
    };
    region(PALM_REGIONS.stripA, strip(live, 0, P.droop || 0, false));
    region(PALM_REGIONS.stripB, strip(live.map(c => shade(c, -0.06)), 0.5, P.droop || 0, false));
    region(PALM_REGIONS.stripDead, strip(dead, 0.2, 0.6, true));
  }
  region(PALM_REGIONS.rachis, (w, h) => {
    const c = hex2rgb(P.rachis || '#8c8a5a');
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, rgbStr(shade(c, -0.2))); gr.addColorStop(0.5, rgbStr(shade(c, 0.1))); gr.addColorStop(1, rgbStr(shade(c, -0.2)));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  region(PALM_REGIONS.fruit, (w, h) => {
    // Hanging bunch: strands from the top centre with fruit along them.
    const fc = (P.fruitCol || ['#c8792e', '#b5622a', '#d8923a']).map(hex2rgb);
    for (let i = 0; i < 22; i++) {
      const x1 = w * (0.15 + rand() * 0.7), y1 = h * (0.55 + rand() * 0.4);
      g.strokeStyle = rgbStr([190, 150, 70]); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(w / 2, 0); g.quadraticCurveTo(w / 2, y1 * 0.4, x1, y1); g.stroke();
      for (let k = 0; k < 9; k++) {
        const t = 0.35 + k / 13, x = w / 2 + (x1 - w / 2) * t * t, y = y1 * t;
        g.fillStyle = rgbStr(jitter(pick(fc, rand), rand, 0.1)); g.beginPath(); g.ellipse(x, y, 3.2, 4.5, 0, 0, 6.3); g.fill();
      }
    }
  });
  const px = g.getImageData(0, 0, W, H).data;
  return coverageTexture(THREE, px, W, H, { cutoff: 0.4 });
}

/** Palm trunk bark: rings (washingtonia, queen palm) or diamond leaf-base scars (date palm). */
export function palmTrunkTextures(THREE, style, P, key) {
  const W = 256, H = 256, N = makeNoise('ptrunk:' + key);
  const C = { dark: hex2rgb(P.dark || '#5d5246'), light: hex2rgb(P.light || '#9a8d7a') };
  const hgt = new Float32Array(W * H), col = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H; let h, c;
    if (style === 'diamond') {
      // Persistent leaf bases cut back: a lattice of diamond-shaped "boots" (8 around, 4 up per tile).
      const a = u * 8 + v * 4, b = u * 8 - v * 4;
      const fa = a - Math.floor(a), fb = b - Math.floor(b);
      const ridge = Math.min(Math.min(fa, 1 - fa), Math.min(fb, 1 - fb)) * 2;    // 0 at the seams
      const n = fbm(N, u, v, 8, 8, 3);
      h = Math.pow(ridge, 0.5) * (0.7 + 0.3 * n);
      const fibre = fbm(N, u, v, 64, 8, 2);
      c = mix(C.dark, C.light, clamp01(h * 0.9 + (fibre - 0.5) * 0.4));
    } else {
      // Fine horizontal rings (leaf scars) on grey bark, with vertical fissuring.
      const rings = P.rings || 24, n = fbm(N, u, v, 6, 6, 3);
      const rr = Math.abs(Math.sin((v * rings + (n - 0.5) * 0.6) * Math.PI));
      const fis = fbm(N, u, v, 24, 3, 3);
      h = 0.55 + 0.25 * Math.pow(rr, 0.4) - 0.25 * Math.pow(1 - rr, 6) - Math.max(0, fis - 0.62) * 0.8;
      c = mix(C.dark, C.light, clamp01(h * 0.8 + (n - 0.5) * 0.5));
    }
    const i = y * W + x; hgt[i] = h;
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = 255;
  }
  const nrm = new Uint8Array(W * H * 4), k = style === 'diamond' ? 5 : 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const hx = hgt[y * W + (x + 1) % W] - hgt[y * W + (x - 1 + W) % W];
    const hy = hgt[((y + 1) % H) * W + x] - hgt[((y - 1 + H) % H) * W + x];
    let nx = -hx * k, ny = hy * k, nz = 1; const l = Math.hypot(nx, ny, nz);
    const i = (y * W + x) * 4;
    nrm[i] = (nx / l * 0.5 + 0.5) * 255; nrm[i + 1] = (ny / l * 0.5 + 0.5) * 255; nrm[i + 2] = (nz / l * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
  }
  const mk = (data, srgb) => {
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { map: mk(col, true), normalMap: mk(nrm, false) };
}

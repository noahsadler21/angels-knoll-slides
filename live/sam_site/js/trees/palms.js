// Palms for the tree layer, built from geometry here (no ez-tree): a curved trunk sized to the tree,
// and a shared, seeded head of fronds per species.
//   Washingtonia robusta: tall, thin, slightly curving trunk flared at the base; a tight head of
//     costapalmate fans (pleated, V-folded blades whose segment tips droop) on long petioles; a
//     skirt of dead, straw-brown fans hanging against the trunk where it is not pruned.
//   Phoenix dactylifera: thick trunk patterned with diamond leaf-base scars and a knob of leaf
//     bases under the head; many stiff, blue-grey pinnate fronds with V-set leaflets; dates.
//   Syagrus romanzoffiana: smooth grey ringed trunk; fewer, strongly arching fronds whose soft
//     leaflets leave the rachis in several planes and droop (plumose).
// All textures come from ./textures.js (procedural, no image files).
import { foliageLighting, rng } from '../geo.js';
import { palmAtlas, palmTrunkTextures, PALM_REGIONS } from './textures.js';

// ------------------------------------------------------------------ tiny mesh builder
class Builder {
  constructor(THREE) { this.p = []; this.uv = []; this.idx = []; this.v = new THREE.Vector3(); }
  get n() { return this.p.length / 3; }
  /** rows x cols vertex grid from fn(i, j) -> [x, y, z, u, v]; quads between neighbours. */
  grid(rows, cols, fn, M) {
    const o = this.n, v = this.v;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const [x, y, z, u, w] = fn(i, j);
      v.set(x, y, z); if (M) v.applyMatrix4(M);
      this.p.push(v.x, v.y, v.z); this.uv.push(u, w);
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
      const a = o + i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      this.idx.push(a, c, b, b, c, d);
    }
  }
  geometry(THREE, normals = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    if (normals) g.computeVertexNormals();
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
const reg = (r, u, v) => [r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ fronds
// Frond-local frame: x = outward along the petiole, y = up, z = across. M places it on the head.
function fanFrond(THREE, B, M, o) {
  const { Lp, Rb, Phi, droop, dead } = o;
  const arch = o.arch ?? 0.12;
  // petiole: two crossed ribbons along a slight arch
  const cp = s => [s * Lp, Lp * arch * Math.sin(Math.PI * s * 0.8), 0];
  const w0 = 0.05, w1 = 0.03;
  for (const axis of [1, 2]) B.grid(5, 2, (i, j) => {
    const s = i / 4, c = cp(s), w = (w0 + (w1 - w0) * s) * (j ? 0.5 : -0.5);
    const [u, v] = reg(PALM_REGIONS.rachis, j, s);
    return axis === 1 ? [c[0], c[1], c[2] + w, u, v] : [c[0], c[1] + w, c[2], u, v];
  }, M);
  // blade: radial rings x angular pleats, centred on the hastula (petiole tip)
  // J pleats across the blade (the texture draws 44 segments, so each pleat carries two)
  const H = cp(1), K = o.K || 4, J = o.J || 22;
  const region = dead ? PALM_REGIONS.dead : PALM_REGIONS.fan;
  B.grid(K + 1, J + 1, (k, j) => {
    const r = Rb * (0.04 + 0.96 * k / K), phi = -Phi + 2 * Phi * j / J, rr = r / Rb;
    let x = Math.cos(phi) * r, z = Math.sin(phi) * r;
    // Pleats (accordion folds between segments), the costapalmate V lifting both halves, and the
    // free segment tips falling away beyond about half the radius.
    let y = ((j % 2) ? 1 : -1) * Rb * 0.035 * rr * (rr > 0.5 ? 0.6 : 1);
    y += Math.abs(Math.sin(phi)) * r * (o.vfold ?? 0.32);
    y -= droop * Rb * Math.pow(Math.max(0, rr - 0.45) / 0.55, 2) * (0.6 + 0.4 * Math.abs(Math.cos(phi * 0.5)));
    x -= droop * Rb * 0.15 * Math.pow(Math.max(0, rr - 0.45) / 0.55, 2) * Math.cos(phi);
    const [u, v] = reg(region, j / J, k / K);
    return [H[0] + x, H[1] + y, H[2] + z, u, v];
  }, M);
}

function pinnateFrond(THREE, B, M, o) {
  const { L, pitch, bendK, planes, W, droop, petiole, dead } = o;
  const N = 10, pts = [], nrm = [];
  let x = 0, y = 0;
  for (let i = 0; i <= N; i++) {
    const s = i / N, th = pitch - bendK * Math.pow(s, 1.6);
    pts.push([x, y]); nrm.push([-Math.sin(th), Math.cos(th)]);
    x += Math.cos(th) * L / N; y += Math.sin(th) * L / N;
  }
  // rachis: crossed ribbons, tapering
  for (const axis of [1, 2]) B.grid(N + 1, 2, (i, j) => {
    const s = i / N, w = (0.07 * (1 - s) + 0.012) * (j ? 0.5 : -0.5), [px, py] = pts[i];
    const [u, v] = reg(PALM_REGIONS.rachis, j, s);
    return axis === 1 ? [px, py, w, u, v] : [px + nrm[i][0] * w, py + nrm[i][1] * w, 0, u, v];
  }, M);
  // leaflet strips: each side, each plane; rachis at v=0, leaflet tips at v=1
  const i0 = Math.round(petiole * N);
  planes.forEach((elev, pi) => {
    const region = dead ? PALM_REGIONS.stripDead : (pi % 2 ? PALM_REGIONS.stripB : PALM_REGIONS.stripA);
    for (const side of [-1, 1]) B.grid(N + 1 - i0, 3, (ii, j) => {
      const i = ii + i0, s = (i - i0) / (N - i0), [px, py] = pts[i], [nx, ny] = nrm[i];
      const t = j / 2, ww = W * t;
      // out = across the frond, raised by the plane's elevation toward the frond's own normal
      const ce = Math.cos(elev), se = Math.sin(elev);
      let X = px + nx * se * ww, Y = py + ny * se * ww, Z = side * ce * ww;
      Y -= droop * W * t * t * 0.7;                     // soft leaflets hang at their tips
      const [u, v] = reg(region, s, t);
      return [X, Y, Z, u, v];
    }, M);
  });
}

function fruitBunch(B, M, len) {
  // two crossed cards hanging from the origin
  for (const a of [0, Math.PI / 2]) B.grid(2, 2, (i, j) => {
    const x = (j - 0.5) * len * 0.55, y = -i * len;
    const [u, v] = reg(PALM_REGIONS.fruit, j, 1 - i);
    return [Math.cos(a) * x, y, Math.sin(a) * x, u, v];
  }, M);
}

// ------------------------------------------------------------------ heads
function buildHead(THREE, sp, seed, skirtLen) {
  const rand = rng(sp.key + '#head' + seed), B = new Builder(THREE);
  const M = new THREE.Matrix4(), R = new THREE.Matrix4(), T = new THREE.Matrix4();
  const place = (az, pitch, roll, attachY, attachR) => {
    // frond frame: yaw about y, then pitch the outward x axis up (+) or down (-), then roll
    M.makeRotationY(az);
    R.makeRotationZ(pitch); M.multiply(R);
    R.makeRotationX(roll); M.multiply(R);
    T.makeTranslation(Math.cos(-az) * attachR, attachY, Math.sin(-az) * attachR);
    return T.clone().multiply(M);
  };
  const n = sp.fronds + Math.floor((rand() - 0.5) * sp.fronds * 0.2);
  const GOLD = 2.39996;
  if (sp.kind === 'fan') {
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), az = i * GOLD + (rand() - 0.5) * 0.3;
      const spear = i < 2;
      const pitch = spear ? 1.35 + rand() * 0.15 : (1.15 - f * 1.6) + (rand() - 0.5) * 0.2;
      const Lp = sp.petiole * (0.75 + rand() * 0.35) * (spear ? 0.8 : 1);
      fanFrond(THREE, B, place(az, pitch, (rand() - 0.5) * 0.5, -f * 0.55, 0.12),
        { Lp, Rb: sp.blade * (0.85 + rand() * 0.25) * (spear ? 0.5 : 1), Phi: spear ? 0.35 : 1.95 + rand() * 0.25,
          droop: spear ? 0 : 0.25 + f * 0.55 + rand() * 0.15, vfold: spear ? 1.2 : 0.3 });
    }
  } else {
    const plumose = sp.style === 'plumose';
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1), az = i * GOLD + (rand() - 0.5) * 0.25;
      const pitch = (plumose ? 1.05 - f * 1.55 : 1.3 - f * 1.55) + (rand() - 0.5) * 0.15;
      const L = (plumose ? 3.4 : 3.6) * sp.frondL * (0.85 + rand() * 0.25) * (i < 3 ? 0.75 : 1);
      pinnateFrond(THREE, B, place(az, 0, (rand() - 0.5) * 0.3, -f * (plumose ? 0.6 : 0.9), plumose ? 0.12 : 0.25), {
        L, pitch, bendK: plumose ? 0.9 + f * 0.8 + rand() * 0.2 : 0.2 + f * 0.35 + rand() * 0.1,
        planes: plumose ? [0.75, 0.05, -0.6] : [0.8, 0.42, 0.05], W: plumose ? 0.78 : 0.7,
        droop: plumose ? 0.75 : 0.05, petiole: plumose ? 0.14 : 0.04,
      });
    }
    for (let i = 0; i < (sp.fruit || 0); i++) {
      const az = rand() * 6.28, r = sp.style === 'plumose' ? 0.3 : 0.5;
      const m = new THREE.Matrix4().makeTranslation(Math.cos(az) * r, -0.6 - rand() * 0.5, Math.sin(az) * r);
      m.multiply(new THREE.Matrix4().makeRotationY(rand() * 3).multiply(new THREE.Matrix4().makeRotationZ(0.25 * (rand() - 0.5))));
      fruitBunch(B, m, 0.8 + rand() * 0.4);
    }
  }
  // Fan palms that are not trimmed carry a skirt of dead fronds hanging against the trunk.
  if (skirtLen > 0) skirtInto(THREE, B, sp, skirtLen, sp.trunkR[0], rand);
  return B.geometry(THREE);
}

/** Dead fans hanging against the trunk, from just under the head down `len` metres. */
function skirtInto(THREE, B, sp, len, trunkR, rand) {
  const M = new THREE.Matrix4(), R = new THREE.Matrix4();
  const rows = Math.max(1, Math.round(len / 0.45));
  for (let r = 0; r < rows; r++) {
    const per = 7;
    for (let k = 0; k < per; k++) {
      const az = (k + (r % 2) * 0.5) / per * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const y = -0.5 - r * 0.45 - rand() * 0.1, rad = trunkR * 1.05 + 0.06 + r * 0.004;
      M.makeTranslation(Math.cos(-az) * rad, y, Math.sin(-az) * rad);
      R.makeRotationY(az); M.multiply(R);
      R.makeRotationZ(-1.42 - rand() * 0.12); M.multiply(R);   // hanging straight down
      R.makeRotationX((rand() - 0.5) * 0.3); M.multiply(R);
      fanFrond(THREE, B, M, { Lp: 0.25, Rb: 0.95 + rand() * 0.25, Phi: 0.6 + rand() * 0.2, droop: 0.05, dead: true, vfold: 0.15, arch: 0, J: 8, K: 3 });
    }
  }
}

// ------------------------------------------------------------------ trunk
function trunkGeometry(THREE, sp, H, rand) {
  const [rTop, rBase] = sp.trunkR, flare = sp.flare || 1.3;
  const rows = Math.max(6, Math.min(60, Math.round(H / 0.35))), seg = sp.trunk.style === 'diamond' ? 16 : 12;
  const dir = rand() * Math.PI * 2, bend = (sp.bend || 0.01) * (0.5 + rand()) * H, lean = (rand() - 0.5) * 0.02 * H;
  const spine = h => { const k = h / H; return [Math.cos(dir) * (bend * k * k + lean * k), h, Math.sin(dir) * (bend * k * k + lean * k)]; };
  const radius = h => {
    const k = Math.min(1, Math.max(0, h / H));
    let r = sp.kind === 'fan' ? rTop + (rBase - rTop) * Math.pow(1 - k, 2.5) : rTop + (rBase - rTop) * (1 - k);
    r *= 1 + (flare - 1) * Math.exp(-h / 0.45);                        // root flare
    if (sp.boss) r *= 1 + 0.5 * smooth(H - 1.6, H - 0.2, h);          // knob of cut leaf bases under the head
    return r;
  };
  const tile = sp.trunk.style === 'diamond' ? 1.0 : 0.8;              // metres per texture tile
  const B = new Builder(THREE);
  const reps = h => Math.max(1, Math.round(2 * Math.PI * radius(h) / tile));
  const ru = reps(H * 0.5);
  B.grid(rows + 1, seg + 1, (i, j) => {
    const h = H * i / rows, [cx, cy, cz] = spine(h), r = radius(h), a = j / seg * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r, j / seg * ru, h / tile];
  });
  // close the top under the head
  const g = B.geometry(THREE);
  const top = new THREE.Vector3(...spine(H)), below = new THREE.Vector3(...spine(H * 0.97));
  return { geometry: g, top, axis: top.clone().sub(below).normalize(), rTop: radius(H) };
}

// ------------------------------------------------------------------ public
const KITS = new Map(), HEADS = new Map();
// Skirt classes (metres of dead fronds below the head, before the head is scaled).
export const SKIRTS = [0, 0.9, 2.6];

/** Shared materials for a palm species: fronds (+ shadow depth) and trunk. Not yet patched for highlight. */
export function palmKit(THREE, sp) {
  if (KITS.has(sp.key)) return KITS.get(sp.key);
  const atlas = palmAtlas(THREE, sp.kind, sp, sp.key);
  const frond = new THREE.MeshStandardMaterial({ name: 'palm-fronds', map: atlas, alphaTest: 0.4, alphaToCoverage: true,
    side: THREE.DoubleSide, roughness: sp.style === 'stiff' ? 0.62 : 0.7, metalness: 0 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: 0.45 });
  const tt = palmTrunkTextures(THREE, sp.trunk.style, sp.trunk, sp.key);
  const trunk = new THREE.MeshStandardMaterial({ name: 'palm-trunk', map: tt.map, normalMap: tt.normalMap, roughness: 0.92 });
  const k = { frond, depth, trunk };
  KITS.set(sp.key, k);
  return k;
}

/** Shared head geometry (fronds, fruit, skirt) for a species, seed and skirt class. */
export function palmHead(THREE, sp, seed, skirt) {
  const id = sp.key + '#' + seed + '#' + skirt;
  if (!HEADS.has(id)) {
    const g = buildHead(THREE, sp, seed, SKIRTS[skirt]);
    HEADS.set(id, { id, geometry: g, box: g.boundingBox.clone(), seed, skirt });
  }
  return HEADS.get(id);
}

/**
 * Layout of one palm, in coordinates relative to its trunk base: { trunk: BufferGeometry | null,
 * head (shared, from palmHead), headMatrix }. t: { H, ns, ew, bt_m, on_parcel } in metres.
 */
export function palmLayout(THREE, t, sp, rand) {
  const seed = Math.floor(rand() * 3);
  // Skirt: a guess, since no survey of pruning exists. Unpruned parcel fan palms carry a long one;
  // street palms are usually trimmed to a short petticoat or none.
  let skirt = 0;
  const probe = palmHead(THREE, sp, seed, 0);
  const R = Math.max(0.8, (t.ew + t.ns) / 4);
  const reach = Math.max(probe.box.max.x, -probe.box.min.x, probe.box.max.z, -probe.box.min.z);
  const headTop = probe.box.max.y;
  let s = Math.min(1.6, Math.max(0.45, R / reach));
  let trunkH = t.bt_m != null ? t.bt_m : t.H - headTop * s * 0.85;
  if (trunkH + headTop * s > t.H * 1.15 && t.H > 1) s = Math.max(0.35, (t.H - trunkH) / headTop);
  trunkH = Math.max(0.05, Math.min(trunkH, t.H));
  if (!Number.isFinite(s)) s = 1;
  if (sp.skirt && trunkH > 2.5) {
    const r = rand();
    skirt = t.on_parcel === false ? (r < 0.55 ? 1 : 0) : (r < 0.6 ? 2 : 1);
    if (SKIRTS[skirt] * s > trunkH * 0.6) skirt = 1;
  }
  const head = palmHead(THREE, sp, seed, skirt);
  const m = new THREE.Matrix4();
  let trunk = null;
  const q = new THREE.Quaternion(), p = new THREE.Vector3(0, 0.1, 0);
  if (trunkH > 0.3) {
    const tr = trunkGeometry(THREE, sp, trunkH, rand);
    trunk = tr.geometry;
    p.copy(tr.top);
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tr.axis);
  }
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2));
  m.compose(p, q, new THREE.Vector3(s, s, s));
  return { trunk, head, headMatrix: m, trunkH, scale: s, skirt };
}
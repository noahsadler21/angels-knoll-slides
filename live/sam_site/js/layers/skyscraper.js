// type "skyscraper": a SPECULATIVE mile-high tower (1,609 m) over Angels Knoll. Not a real proposal.
//
// A three-lobed glass shaft that tapers and turns as it rises, wrapped in a steel diagrid, ends in a
// lit lantern and a spire. It does not sit on the knoll: the shaft's underside floats ~84 m up and the
// whole tower comes down on three slender raking legs, each landing on one ~2 m steel pin. The pins
// stand on a 24 m circle round the parcel centroid, rotated so each is >= 6 m clear of every surveyed
// tree crown (trees.json), and well clear of Angels Flight (NE edge) and the Metro portal (S corner).
// Terrain, trees and paths are untouched.
//
// Hidden on load. Toggle with the tower button or the T key. While it is shown the layer widens the
// view (camera far/near, orbit distance, fog, sun shadow box) and lifts the orbit target toward the
// tower's middle as you zoom out; everything is restored when it is hidden again.
import * as THREE from 'three';

const MILE = 1609.344;                 // spire tip, m above the knoll at the axis
const C = { x: 23.46, y: 9.97 };       // tower axis = parcel centroid (site frame)
const PIN_R = 24, PIN_ANG = THREE.MathUtils.degToRad(116);   // footing circle; bearing of leg 0 (CCW from east)
const HS = 84;                         // underside (soffit) of the shaft
const HC = 1405, HT = 1500;            // lantern crown HC..HT, spire HT..MILE
const R0 = 38, R1 = 4.6;               // lobe-tip radius at the base / at the crown
const TWIST = THREE.MathUtils.degToRad(105);
const BAND_EVERY = 118, BAND_H = 9, BAND_IN = 0.05;          // recessed sky-garden bands
const NDIA = 12, KDIA = 0.0205, DOFF = 1.5;                   // diagrid members per direction, rad/m, offset
const FLOOR = 4.2, MODS = 168;         // floor height; curtain-wall modules round the plan
const LIFT_MAX = 760;                  // orbit target rises this far when zoomed right out

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tN = h => Math.min(1, Math.max(0, (h - HS) / (HT - HS)));
function Rtip(h) {
  let r = R1 + (R0 - R1) * Math.pow(1 - tN(h), 0.92);
  const b = h - HS;                    // round the underside's edge
  if (b < 34) { const q = Math.max(0, 34 - b) / 34; r *= 0.58 + 0.42 * Math.sqrt(Math.max(0, 1 - q * q)); }
  return r;
}
const twist = h => TWIST * Math.pow(tN(h), 1.15);
const lobeA = h => 0.04 + 0.2 * Math.pow(1 - tN(h), 0.7);
const lobe = (th, a) => 1 - a * (1 - Math.cos(3 * th)) / 2;
function band(h) {
  if (h < HS + 60 || h > HC - 20) return 0;
  const k = Math.round((h - HS) / BAND_EVERY), c = HS + k * BAND_EVERY;
  return 1 - sstep(BAND_H / 2 - 0.5, BAND_H / 2 + 0.5, Math.abs(h - c));
}
const bandCentres = [];
for (let k = 1; HS + k * BAND_EVERY < HC - 20; k++) bandCentres.push(HS + k * BAND_EVERY);
// plan radius at bearing phi (site frame, CCW from east) and height h
const radius = (phi, h, inset = true) => Rtip(h) * (inset ? 1 - BAND_IN * band(h) : 1) * lobe(phi - PIN_ANG - twist(h), lobeA(h));
// local frame of the group: x east, y up, z south (= world axes, origin at the axis on the knoll)
const L = (x, y, h, out = new THREE.Vector3()) => out.set(x, h, -y);

// ---------------------------------------------------------------- curtain-wall textures
function wallTextures(maxAniso) {
  const W = 256, H = 256, NU = 8, NV = 8, cw = W / NU, ch = H / NV;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const col = mk(), rough = mk(), glow = mk();
  const g = col.getContext('2d'), r = rough.getContext('2d'), e = glow.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const x = i * cw, y = j * ch, vis = ch * 0.74;
    const t = (rnd() - 0.5) * 14, rr = 6 + rnd() * 14;
    g.fillStyle = `rgb(${132 + t},${148 + t},${166 + t})`; g.fillRect(x, y, cw, vis);              // vision glass
    g.fillStyle = `rgb(${78 + t / 2},${86 + t / 2},${96 + t / 2})`; g.fillRect(x, y + vis, cw, ch - vis);   // spandrel
    r.fillStyle = `rgb(0,${rr},0)`; r.fillRect(x, y, cw, vis);
    r.fillStyle = 'rgb(0,70,0)'; r.fillRect(x, y + vis, cw, ch - vis);
    const lit = rnd() < 0.82 ? 235 - rnd() * 60 : 90;
    e.fillStyle = `rgb(${lit},${lit * 0.9},${lit * 0.72})`; e.fillRect(x, y, cw, vis);
    e.fillStyle = 'rgb(40,34,26)'; e.fillRect(x, y + vis, cw, ch - vis);
  }
  for (const [c2, mull] of [[g, 'rgb(205,208,210)'], [r, 'rgb(0,95,0)'], [e, 'rgb(20,18,15)']]) {
    c2.fillStyle = mull;
    for (let i = 0; i < NU; i++) c2.fillRect(i * cw, 0, 2.5, H);                  // mullions
    for (let j = 0; j < NV; j++) { c2.fillRect(0, j * ch, W, 2); c2.fillRect(0, j * ch + ch * 0.74 - 1, W, 2); }  // transoms
  }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; return t; };
  const map = tex(col), emi = tex(glow), rgh = tex(rough);
  map.colorSpace = emi.colorSpace = THREE.SRGBColorSpace;
  return { map, rgh, emi, NU, NV };
}

// ---------------------------------------------------------------- geometry helpers
class Acc {                                         // position / normal / index accumulator
  constructor() { this.p = []; this.n = []; this.i = []; }
  get nv() { return this.p.length / 3; }
  v(P, N) { this.p.push(P.x, P.y, P.z); this.n.push(N.x, N.y, N.z); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const _T = new THREE.Vector3(), _N = new THREE.Vector3(), _B = new THREE.Vector3(), _Q = new THREE.Vector3(), _M = new THREE.Vector3();
const tangentAt = (pts, s, closed) => {
  const n = pts.length;
  const a = pts[s > 0 ? s - 1 : (closed ? n - 2 : 0)], b = pts[s < n - 1 ? s + 1 : (closed ? 1 : n - 1)];
  return _T.subVectors(b, a).normalize();
};
// rectangular section swept along pts; outs = outward unit vectors (the section's depth axis)
function sweepRect(acc, pts, outs, w, d, closed = false) {
  const base = acc.nv;
  for (let s = 0; s < pts.length; s++) {
    const T = tangentAt(pts, s, closed);
    _N.copy(outs[s]).addScaledVector(T, -outs[s].dot(T)).normalize();
    _B.crossVectors(T, _N);
    const ww = (typeof w === 'function' ? w(s) : w) / 2, dd = (typeof d === 'function' ? d(s) : d) / 2, P = pts[s];
    const c = [[dd, ww], [dd, -ww], [-dd, -ww], [-dd, ww]].map(([a, b]) => P.clone().addScaledVector(_N, a).addScaledVector(_B, b));
    const fn = [_N.clone(), _B.clone().negate(), _N.clone().negate(), _B.clone()];
    for (let f = 0; f < 4; f++) { acc.v(c[f], fn[f]); acc.v(c[(f + 1) % 4], fn[f]); }
  }
  for (let s = 0; s < pts.length - 1; s++) for (let f = 0; f < 4; f++) {
    const v0 = base + s * 8 + f * 2, v1 = v0 + 1, v2 = v0 + 8, v3 = v2 + 1;
    acc.i.push(v0, v2, v1, v1, v2, v3);
  }
}
// round section swept along pts (parallel-transport frame), radius r(s)
function sweepRound(acc, pts, r, sides) {
  const base = acc.nv;
  let N = null;
  for (let s = 0; s < pts.length; s++) {
    const T = tangentAt(pts, s, false).clone();
    if (!N) { N = Math.abs(T.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(T).normalize() : new THREE.Vector3(1, 0, 0).cross(T).normalize(); }
    else N.addScaledVector(T, -N.dot(T)).normalize();
    const B = new THREE.Vector3().crossVectors(T, N), rr = r(s);
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2;
      _Q.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      acc.v(_M.copy(pts[s]).addScaledVector(_Q, rr), _Q);
    }
  }
  const k = sides + 1;
  for (let s = 0; s < pts.length - 1; s++) for (let j = 0; j < sides; j++) {
    const a = base + s * k + j, b = a + 1, c = a + k, d = c + 1;
    acc.i.push(a, b, c, b, d, c);
  }
}

// The shaft as one continuous loft: soffit vault (centre -> edge), the shaft (bottom -> crown), a low
// dome on top. Material groups: 0 glass, 1 sky-garden band, 2 lantern, 3 soffit / caps.
function shaftGeometry(nu, step, edge) {
  const rows = [];                                   // [h, scale, zOffset, group]
  for (let j = 0; j <= 10; j++) { const s = j / 10; rows.push([HS + 9 * (1 - s * s), s, 3]); }
  const hs = new Set();
  for (let h = HS; h < HT; h += step) hs.add(+h.toFixed(2));
  hs.add(HT);
  if (edge) for (const c of bandCentres) for (const e of [-BAND_H / 2 - 0.5, -BAND_H / 2 + 0.5, BAND_H / 2 - 0.5, BAND_H / 2 + 0.5]) hs.add(c + e);
  if (edge) for (let h = HS; h < HS + 34; h += 2) hs.add(h);
  hs.add(HC);
  const shaft = [...hs].sort((a, b) => a - b);
  for (const h of shaft) rows.push([h, 1, h >= HC ? 2 : (band(h) > 0.5 ? 1 : 0)]);
  for (let j = 0; j <= 6; j++) { const s = 1 - j / 6; rows.push([HT + 4 * (1 - s * s), s, 3]); }

  const pos = [], uv = [], P = new THREE.Vector3();
  const byMat = [[], [], [], []];                    // triangles sorted by material: one draw per material
  for (const [h, s] of rows) for (let i = 0; i <= nu; i++) {
    const phi = i / nu * Math.PI * 2, rr = radius(phi, h) * s;
    L(rr * Math.cos(phi), rr * Math.sin(phi), h, P); pos.push(P.x, P.y, P.z);
    uv.push(i / nu * MODS / 8, h / FLOOR / 8);
  }
  const g = new THREE.BufferGeometry();
  const k = nu + 1;
  for (let j = 0; j < rows.length - 1; j++) {
    // a row strip takes its lower row's material; the vault and dome strips are soffit, above HC lantern
    const m = rows[j][2] === 3 || (rows[j + 1][2] === 3 && j >= rows.length - 8) ? 3 : (rows[j + 1][0] > HC ? 2 : rows[j][2]);
    for (let i = 0; i < nu; i++) { const a = j * k + i, b = a + 1, c = a + k, d = c + 1; byMat[m].push(a, b, c, b, d, c); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(byMat.flat());
  let s0 = 0;
  byMat.forEach((list, m) => { if (list.length) g.addGroup(s0, list.length, m); s0 += list.length; });
  g.computeVertexNormals();
  const nrm = g.attributes.normal;                  // weld the seam's normals
  for (let j = 0; j < rows.length; j++) {
    const a = j * k, b = a + nu;
    _Q.set(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), nrm.getZ(a) + nrm.getZ(b)).normalize();
    nrm.setXYZ(a, _Q.x, _Q.y, _Q.z); nrm.setXYZ(b, _Q.x, _Q.y, _Q.z);
  }
  g.computeBoundingSphere();
  return g;
}

export async function load(ctx, spec) {
  const { camera, controls, scene } = ctx;
  const oz = ctx.origin.z;                            // knoll ground at the centroid (NAVD88)
  const base = ctx.toWorld(C.x, C.y, oz);
  const group = new THREE.Group(); group.name = 'mile-tower'; group.position.copy(base);
  group.visible = false;

  // ---------- materials (a few, shared). Their fog is thinned so the tower reads through the haze
  // that is drawn over the far city, and their reflections never look below the horizon (the HDRI's
  // lower half is a flat dark blue, which made the glass read navy; a real tower reflects the haze).
  const ENV = '#include <envmap_physical_pars_fragment>';
  const envSkyOnly = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
    /reflectVec = inverseTransformDirection\( reflectVec, viewMatrix \);/,
    'reflectVec = inverseTransformDirection( reflectVec, viewMatrix ); reflectVec.y = max( reflectVec.y, 0.035 ); reflectVec = normalize( reflectVec );');
  const thinFog = m => {
    m.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace(ENV, envSkyOnly);
      s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
        float fogFactor = 0.85 * smoothstep(fogNear, fogFar, vFogDepth * 0.45);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
      #endif`);
    };
    m.customProgramCacheKey = () => 'mile-thinfog';
    return m;
  };
  const tx = wallTextures(ctx.renderer.capabilities.getMaxAnisotropy());
  const glass = thinFog(new THREE.MeshStandardMaterial({ map: tx.map, roughnessMap: tx.rgh, roughness: 1, metalness: 0.92, envMapIntensity: 1.15 }));
  const garden = thinFog(new THREE.MeshStandardMaterial({ color: '#2a3330', roughness: 0.55, metalness: 0.2, emissive: '#55603f', emissiveIntensity: 0.25 }));
  const lantern = thinFog(new THREE.MeshStandardMaterial({ map: tx.map, roughnessMap: tx.rgh, roughness: 1, metalness: 0.6,
                                                           emissive: '#ffdcae', emissiveMap: tx.emi, emissiveIntensity: 2.4 }));
  const soffit = thinFog(new THREE.MeshStandardMaterial({ color: '#dcd6cb', roughness: 0.55, metalness: 0.1, emissive: '#fff0d8', emissiveIntensity: 0.12 }));
  const steel = thinFog(new THREE.MeshStandardMaterial({ color: '#e4e2dc', roughness: 0.32, metalness: 0.75 }));
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 2.2, 1.6) });

  // ---------- shaft
  const shaft = new THREE.Mesh(shaftGeometry(176, 5, true), [glass, garden, lantern, soffit]);
  shaft.castShadow = shaft.receiveShadow = true;

  // ---------- steel: diagrid, belt rings, legs, pins, spire (one merged mesh)
  const acc = new Acc();
  const H0 = HS + 5;
  for (let k = 0; k < NDIA; k++) for (const dir of [1, -1]) {
    const pts = [], outs = [], sc = [];
    for (let h = H0; h <= HT + 0.01; h += 4) {
      const phi = PIN_ANG + twist(h) + 2 * Math.PI * k / NDIA + dir * KDIA * (h - H0);
      const rr = radius(phi, h, false) + DOFF * (0.4 + 0.6 * Rtip(h) / R0);
      pts.push(L(rr * Math.cos(phi), rr * Math.sin(phi), h));
      outs.push(L(Math.cos(phi), Math.sin(phi), 0));
      sc.push(Math.sqrt(Rtip(h) / R0));
    }
    sweepRect(acc, pts, outs, s => 0.35 + 1.5 * sc[s], s => 0.3 + 1.0 * sc[s]);
  }
  for (const hb of [...bandCentres.map(c => c + BAND_H / 2 + 0.6), HC, HT]) {    // belt trusses
    const pts = [], outs = [], n = 120;
    for (let i = 0; i <= n; i++) {
      const phi = i / n * Math.PI * 2, rr = radius(phi, hb, false) + DOFF * (0.4 + 0.6 * Rtip(hb) / R0);
      pts.push(L(rr * Math.cos(phi), rr * Math.sin(phi), hb)); outs.push(L(Math.cos(phi), Math.sin(phi), 0));
    }
    const s = Math.sqrt(Rtip(hb) / R0);
    sweepRect(acc, pts, outs, 0.5 + 1.2 * s, 0.4 + 1.0 * s, true);
  }
  // legs: from a pin on the knoll, rising almost vertically, then bowing outward into a lobe tip
  const pins = [];
  for (let k = 0; k < 3; k++) {
    const a = PIN_ANG + k * 2 * Math.PI / 3, px = C.x + PIN_R * Math.cos(a), py = C.y + PIN_R * Math.sin(a);
    const g = ctx.groundAt(px, py) - oz;
    pins.push({ x: px, y: py, g });
    const hTop = HS + 7, rTop = radius(a, hTop) - 1.2, H = hTop - g;
    const P0 = L(PIN_R * Math.cos(a), PIN_R * Math.sin(a), g - 0.8);
    const P1 = L(PIN_R * Math.cos(a), PIN_R * Math.sin(a), g + 0.42 * H);
    const P3 = L(rTop * Math.cos(a), rTop * Math.sin(a), hTop);
    const P2 = P3.clone().sub(L(0.55 * Math.cos(a), 0.55 * Math.sin(a), 1).normalize().multiplyScalar(0.34 * H));
    const curve = new THREE.CubicBezierCurve3(P0, P1, P2, P3);
    const pts = curve.getPoints(44);
    sweepRound(acc, pts, s => 1.0 + 3.7 * Math.pow(s / 44, 1.7), 24);
    // the pin's steel shoe: a short collar into the ground
    const shoe = [L(PIN_R * Math.cos(a), PIN_R * Math.sin(a), g - 0.4), L(PIN_R * Math.cos(a), PIN_R * Math.sin(a), g + 0.25), L(PIN_R * Math.cos(a), PIN_R * Math.sin(a), g + 0.9)];
    sweepRound(acc, shoe, s => [1.55, 1.35, 1.04][s], 24);
  }
  // spire and beacon
  const spire = [];
  for (let h = HT + 1; h <= MILE - 1.2; h += 3) spire.push(L(0, 0, h));
  sweepRound(acc, spire, s => 0.2 + 2.9 * Math.pow(1 - s / (spire.length - 1), 1.5), 14);
  for (const hr of [HT + 22, HT + 48, HT + 70]) {
    const t = (hr - HT) / (MILE - HT), rr = 0.2 + 2.9 * Math.pow(1 - t, 1.5) + 0.5, pts = [], outs = [];
    for (let i = 0; i <= 24; i++) { const p = i / 24 * Math.PI * 2; pts.push(L(rr * Math.cos(p), rr * Math.sin(p), hr)); outs.push(L(Math.cos(p), Math.sin(p), 0)); }
    sweepRect(acc, pts, outs, 0.6, 0.5, true);
  }
  const steelMesh = new THREE.Mesh(acc.geo(), steel);
  steelMesh.castShadow = steelMesh.receiveShadow = true;
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 10), beaconMat);
  beacon.position.copy(L(0, 0, MILE - 0.6));
  group.add(shaft, steelMesh, beacon);

  // ---------- haze skirt: from far out the 800 m data tile would float over the HDRI's dark lower half,
  // so while the tower is shown a sphere round the camera paints everything below the horizon in the
  // fog colour (fading out just above it). It is behind all geometry, so it only fills the void.
  const skirtMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: scene.fog.color } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; varying vec3 vDir; void main() { float y = normalize(vDir).y; gl_FragColor = vec4(uColor, 1.0 - smoothstep(-0.01, 0.1, y)); }',
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
  });
  const skirt = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), skirtMat);
  skirt.frustumCulled = false; skirt.renderOrder = -10;
  group.add(skirt);

  // ---------- picking proxy (low-poly, never drawn)
  const proxyAcc = new Acc();
  for (const p of pins) {
    const a = Math.atan2(p.y - C.y, p.x - C.x), hTop = HS + 7, rTop = radius(a, hTop) - 1.2;
    sweepRound(proxyAcc, [L(PIN_R * Math.cos(a), PIN_R * Math.sin(a), p.g), L(PIN_R * Math.cos(a), PIN_R * Math.sin(a), (p.g + hTop) / 2), L(rTop * Math.cos(a), rTop * Math.sin(a), hTop)], () => 3.2, 6);
  }
  const proxy = new THREE.Group();
  proxy.add(new THREE.Mesh(shaftGeometry(36, 40, false), new THREE.MeshBasicMaterial()), new THREE.Mesh(proxyAcc.geo(), new THREE.MeshBasicMaterial()));
  proxy.visible = false;
  group.add(proxy);

  // ---------- figures for the card
  const ring = ctx.parcelRing || (await ctx.json('parcel.json')).ring;
  let area = 0; for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  area = Math.abs(area) / 2;
  const contact = 3 * Math.PI * 1.55 * 1.55;
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const html = `<header><h2>The Mile</h2><div class="bot">Speculative design &mdash; not a real proposal</div>
    <span class="tag warn">speculative</span><span class="tag">${fmt(MILE)} m &middot; 5,280 ft</span><span class="tag">${fmt((HT - HS) / FLOOR)} floors</span></header>
    <section><h3>Concept</h3>A three-lobed glass shaft that narrows from ${fmt(2 * R0)} m to ${fmt(2 * R1)} m and turns ${fmt(TWIST * 180 / Math.PI)}&deg; as it climbs,
      wrapped in a white steel diagrid whose members stand more upright as the plan shrinks. Recessed sky-garden bands every
      ${BAND_EVERY} m; a lit lantern from ${fmt(HC)} m; a spire and beacon at one mile.</section>
    <section><h3>Touching the knoll</h3>The shaft's underside floats ${HS} m above the hilltop. Three raking legs, one under each lobe,
      come down to single steel pins about 2 m across on a ${PIN_R} m circle round the centroid, placed clear of every surveyed tree
      crown (6 m or more), Angels Flight and the Metro portal. Ground contact about ${fmt(contact)} m&sup2; of the
      ${fmt(area)} m&sup2; parcel (${(100 * contact / area).toFixed(2)}%); no terrain or trees are changed.</section>
    <section><dl><dt>Height</dt><dd>${fmt(MILE)} m above the knoll (spire tip)</dd>
      <dt>Occupied</dt><dd>${HS}&ndash;${HT} m</dd><dt>Base</dt><dd>${fmt(2 * R0)} m across the lobes</dd>
      <dt>Slenderness</dt><dd>about 1 : ${fmt(MILE / (2 * R0))}</dd></dl>
      <div class="note">Massing study only: no engineering, wind, code or zoning analysis. Toggle with the tower button or T.</div></section>`;

  // ---------- view switching
  const fog = scene.fog, sun = ctx.sun, sc = sun?.shadow.camera;
  let on = false, baseY = 0, saved = null, lastHalf = 0;
  const axisWorld = base.clone();
  function setShadowHalf(hf) {
    if (!sc || Math.abs(hf - lastHalf) < 2) return;
    lastHalf = hf; sc.left = sc.bottom = -hf; sc.right = sc.top = hf; sc.updateProjectionMatrix();
  }
  function apply(nowOn) {
    if (nowOn) {
      saved = { far: camera.far, near: camera.near, maxD: controls.maxDistance, fn: fog.near, ff: fog.far, sunDist: ctx.sunDist,
                ao: ctx.gtao?.blendIntensity, sh: sc &&{ l: sc.left, r: sc.right, t: sc.top, b: sc.bottom, f: sc.far } };
      baseY = controls.target.y;
      camera.far = 7000; controls.maxDistance = 3500; ctx.sunDist = 2300;
      if (sc) { sc.far = 4800; lastHalf = 0; setShadowHalf(saved.sh.r); }
    } else if (saved) {
      const dl = baseY - controls.target.y; camera.position.y += dl; controls.target.y += dl;
      camera.far = saved.far; camera.near = saved.near; controls.maxDistance = saved.maxD;
      fog.near = saved.fn; fog.far = saved.ff; ctx.sunDist = saved.sunDist;
      if (ctx.gtao) { ctx.gtao.blendIntensity = saved.ao; ctx.gtao.enabled = true; }
      if (sc) { Object.assign(sc, { left: saved.sh.l, right: saved.sh.r, top: saved.sh.t, bottom: saved.sh.b, far: saved.sh.f }); sc.updateProjectionMatrix(); }
      camera.updateProjectionMatrix();
      saved = null;
    }
  }
  let blink = 0;
  return {
    object: group, pickables: [proxy], priority: 2, visible: false, hotkey: 't',
    hover() { return true; },
    select(hit) { ctx.card.show(html, hit.point); return true; },
    tick() {
      if (group.visible !== on) { on = group.visible; apply(on); }
      if (!on) return;
      // as you zoom out the orbit target (and camera with it) climbs toward the tower's middle
      const D = camera.position.distanceTo(controls.target);
      const dl = baseY + LIFT_MAX * sstep(300, 2800, D) - controls.target.y;
      if (Math.abs(dl) > 1e-3) { camera.position.y += dl; controls.target.y += dl; }
      const near = Math.min(20, Math.max(1, D * 0.006));
      if (Math.abs(near - camera.near) > 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
      const Db = camera.position.distanceTo(axisWorld);
      // fog follows the camera out, so the city tile's edges stay lost in haze at any distance
      fog.near = Math.max(saved.fn, 0.2 * Db); fog.far = Math.max(saved.ff, Db + 150);
      skirt.position.copy(camera.position).sub(group.position);
      setShadowHalf(saved.sh ? saved.sh.r + 800 * sstep(350, 2600, D) : 0);
      // screen-space AO turns distant tree crowns into black specks over the haze: fade it out far away
      if (ctx.gtao) { const ao = saved.ao * (1 - sstep(700, 1600, D)); ctx.gtao.blendIntensity = ao; ctx.gtao.enabled = ao > 0.002; }
      blink = (performance.now() % 1600) / 1600;
      beaconMat.color.setRGB(9, 2.2, 1.6).multiplyScalar(blink < 0.12 ? 1 : 0.08);
    },
  };
}

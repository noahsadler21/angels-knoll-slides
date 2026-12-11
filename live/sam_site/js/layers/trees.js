// type "trees": surveyed, inventoried or lidar-detected trees. Used by three manifest layers: the
// parcel survey (trees.json), the City street-tree inventory (street_trees.json) and lidar context
// crowns with no species (context_trees.json). Each tree stands at its recorded position and is
// scaled to its own measured height and N-S / E-W crown spread.
//
// Form: every species has its own crown architecture, leaf sprig, bark and October details
// (../trees/forms.js). Broadleaf skeletons are grown with ez-tree (lib/ez-tree, MIT, used only for
// branching and leaf placement); leaves, bark, flowers and palms are drawn procedurally in
// ../trees/textures.js and ../trees/palms.js (no image assets). 2-3 seeded variants per species are
// built once and drawn as instanced meshes, with two cheaper levels of detail for distant trees.
// These are species-appropriate models: position and size are measured, the form is not a scan.
// Click a tree for its card. Species facts and the age estimate live in ../species.js.
import { Tree } from 'ez-tree';
import { foliageLighting, rng } from '../geo.js';
import { formFor, palmFor } from '../trees/forms.js';
import { leafAtlas, leafAtlasData, barkData, barkWrap, levelsTexture } from '../trees/textures.js';
import { templateData } from '../trees/build.js';
import { palmKit, palmLayout } from '../trees/palms.js';

const FT = 0.3048;
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const SEEDS = 3;
// Levels of detail by camera distance (m): share of leaf cards kept (enlarged to keep the crown's
// cover), and the deepest branch level drawn.
const LODS = [
  { dist: 0,   keep: 1,    grow: 1,   branchLevel: 9 },
  { dist: 60,  keep: 0.45, grow: 1.45, branchLevel: 2 },   // distant levels: one card of each crossed pair
  { dist: 150, keep: 0.2,  grow: 2.1, branchLevel: 1 },
  { dist: 380, keep: 0.08, grow: 3.4, branchLevel: 1 },
];
const HYST = 8;   // metres of hysteresis between levels

// ------------------------------------------------------------------ shared shader state
let U = null;
function uniforms(THREE) {
  return U ??= { uTime: { value: 0 }, uWind: { value: 0.045 },
    uHover: { value: new THREE.Color('#203018') }, uSelect: { value: new THREE.Color('#5a3e08') } };
}
// Leaf flutter in world space (so instanced trees do not sway in step): the tip of each card (uv.y = 1)
// moves a few centimetres, its base stays on the twig.
const WIND = `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 wp = modelMatrix * mvPosition;
float ph = dot( wp.xz, vec2( 0.21, 0.17 ) ) + wp.y * 0.13;
float wk = uv.y * uWind;
wp.x += wk * ( 0.6 * sin( uTime * 1.7 + ph ) + 0.4 * sin( uTime * 3.9 + ph * 1.9 ) );
wp.z += wk * ( 0.6 * cos( uTime * 1.3 + ph * 1.4 ) + 0.4 * sin( uTime * 3.1 + ph * 0.8 ) );
wp.y += wk * 0.5 * sin( uTime * 2.3 + ph * 2.3 );
mvPosition = viewMatrix * wp;
gl_Position = projectionMatrix * mvPosition;`;

/** Instanced tree material: per-instance highlight (aHi 0 none, 1 hover, 2 selected) and, for leaves, wind. */
function patchInstanced(mat, wind, foliage = wind) {
  const S = U;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: S.uTime, uWind: S.uWind, uHover: S.uHover, uSelect: S.uSelect });
    sh.vertexShader = 'attribute float aHi;\nvarying float vHi;\nuniform float uTime;\nuniform float uWind;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHi = aHi;');
    if (wind) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', WIND);
    sh.fragmentShader = 'varying float vHi;\nuniform vec3 uHover;\nuniform vec3 uSelect;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vHi > 1.5 ? uSelect : ( vHi > 0.5 ? uHover : vec3( 0.0 ) );');
  };
  mat.customProgramCacheKey = () => 'ak-tree-' + (wind ? 'leaf' : foliage ? 'frond' : 'bark');
  if (foliage) foliageLighting(mat);
  return mat;
}

// ------------------------------------------------------------------ worker pool
// Templates and species textures are built in module workers (../trees/worker.js); if workers are
// unavailable everything is built here instead, with the same code.
const STATS = { kits: 0, templates: 0, workers: 0 };
let POOL = null;
function pool() {
  return POOL ??= (async () => {
    try {
      if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('no module workers / OffscreenCanvas');
      // ez-tree imports "three" by bare name; a worker has no import map, so give it a copy that
      // imports three by URL.
      const threeUrl = new URL('../../lib/three.module.min.js', import.meta.url).href;
      const src = await (await fetch(new URL('../../lib/ez-tree/ez-tree.es.js', import.meta.url))).text();
      const ezUrl = URL.createObjectURL(new Blob([src.replace(/from\s*["']three["']/g, `from "${threeUrl}"`).replace(/\/\/# sourceMappingURL=.*$/m, '')], { type: 'text/javascript' }));
      const n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
      const ws = [];
      for (let i = 0; i < n; i++) {
        const w = new Worker(new URL('../trees/worker.js', import.meta.url), { type: 'module' });
        const W = { w, busy: 0, pending: new Map(), seq: 0 };
        w.onmessage = e => { const p = W.pending.get(e.data.id); W.pending.delete(e.data.id); W.busy--; e.data.error ? p.reject(new Error(e.data.error)) : p.resolve(e.data.result); };
        w.onerror = e => { for (const p of W.pending.values()) p.reject(e); W.pending.clear(); };
        ws.push(W);
      }
      POOL_WORKERS = ws;
      await Promise.all(ws.map(W => send(W, { type: 'init', ezUrl })));
      STATS.workers = n;
      return true;
    } catch (err) {
      console.warn('trees: building on the main thread (' + (err.message || err) + ')');
      POOL_WORKERS = null;
      return false;
    }
  })();
}
let POOL_WORKERS = null;
function send(W, msg) {
  return new Promise((resolve, reject) => { const id = ++W.seq; W.pending.set(id, { resolve, reject }); W.busy++; W.w.postMessage({ ...msg, id }); });
}
async function job(msg, local) {
  if (await pool()) {
    const W = POOL_WORKERS.reduce((a, b) => (b.busy < a.busy ? b : a));
    try { return await send(W, msg); } catch (err) { console.warn('trees: worker job failed, retrying here', err); }
  }
  await new Promise(r => setTimeout(r));     // keep the page responsive between main-thread builds
  return local();
}

// ------------------------------------------------------------------ per-species materials
const KITS = new Map();
function speciesKit(THREE, key, form) {
  if (!KITS.has(key)) KITS.set(key, (async () => {
    const t0 = performance.now();
    const d = await job({ type: 'kit', key }, () => ({ atlas: leafAtlasData(form.leaf, key), bark: barkData(form.bark || {}, key) }));
    STATS.kits += performance.now() - t0;
    uniforms(THREE);
    const atlas = { texture: levelsTexture(THREE, d.atlas.levels), cells: d.atlas.cells, extraCell: d.atlas.extraCell };
    const bt = barkWrap(THREE, d.bark);
    const leaf = patchInstanced(new THREE.MeshStandardMaterial({ name: 'leaves', map: atlas.texture, vertexColors: true, side: THREE.DoubleSide,
      alphaTest: 0.35, alphaToCoverage: true, roughness: form.rough ?? 0.7, metalness: 0 }), true);
    const bark = patchInstanced(new THREE.MeshStandardMaterial({ name: 'branches', map: bt.map, normalMap: bt.normalMap, roughness: 0.93, metalness: 0 }), false);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.texture, alphaTest: 0.45 });
    return { atlas, leaf, bark, depth };
  })());
  return KITS.get(key);
}

// ------------------------------------------------------------------ templates
const TEMPLATES = new Map();
function getTemplate(THREE, key, form, seed) {
  const id = key + '#' + seed;
  if (!TEMPLATES.has(id)) TEMPLATES.set(id, (async () => {
    const kitP = speciesKit(THREE, key, form);
    const t0 = performance.now();
    const d = await job({ type: 'tpl', key, seed, lods: LODS }, () => templateData(Tree, key, form, seed, LODS));
    STATS.templates += performance.now() - t0;
    const kit = await kitP;
    const geo = (a, extra) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
      if (a.color) g.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
      g.setIndex(new THREE.BufferAttribute(a.index, 1));
      return g;
    };
    const gB = geo(d.branches);
    gB.computeBoundingBox(); gB.computeBoundingSphere();
    const lods = d.lods.map(L => {
      let b = gB;
      if (L.branchIndex) {
        b = new THREE.BufferGeometry();
        for (const a of ['position', 'normal', 'uv']) b.setAttribute(a, gB.getAttribute(a));
        b.setIndex(new THREE.BufferAttribute(L.branchIndex, 1));
        b.boundingBox = gB.boundingBox; b.boundingSphere = gB.boundingSphere;
      }
      const l = geo(L.leaves);
      l.computeBoundingBox(); l.computeBoundingSphere();
      return { branches: b, leaves: l };
    });
    const box = new THREE.Box3(new THREE.Vector3(d.box[0], d.box[1], d.box[2]), new THREE.Vector3(d.box[3], d.box[4], d.box[5]));
    const ok = [...d.box].every(Number.isFinite) && box.max.y > box.min.y && lods.every(L => Number.isFinite(L.leaves.boundingSphere.radius)) && Number.isFinite(gB.boundingSphere.radius);
    if (!ok) { console.warn('trees: template', id, 'has non-finite geometry; skipped'); return null; }
    return { id, key, kit, lods, box, tris: d.tris, ms: Math.round(performance.now() - t0) };
  })());
  return TEMPLATES.get(id);
}

// ------------------------------------------------------------------ instanced batches (one per template per layer)
function makeBatch(THREE, tpl, trees) {
  const n = trees.length, meshes = [];
  const levels = tpl.lods.map((L, li) => {
    const mk = (geo, mat, leaf) => {
      const g = new THREE.BufferGeometry();
      for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]);
      g.setIndex(geo.index);
      g.boundingBox = geo.boundingBox; g.boundingSphere = geo.boundingSphere;
      g.setAttribute('aHi', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      const m = new THREE.InstancedMesh(g, mat, n);
      m.count = 0; m.castShadow = li < LODS.length - 1; m.receiveShadow = true;   // the farthest level casts no shadow (mostly outside the shadow map)
      if (leaf) { m.customDepthMaterial = tpl.kit.depth; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); }
      m.userData.slots = [];
      m.name = tpl.id + (leaf ? ' leaves' : ' branches');
      meshes.push(m);
      return m;
    };
    return { b: mk(L.branches, tpl.kit.bark, false), l: mk(L.leaves, tpl.kit.leaf, true), list: [] };
  });
  return { tpl, trees, levels, meshes, dirty: true };
}
function writeBatch(batch) {
  for (const L of batch.levels) {
    const { b, l, list } = L;
    list.forEach((t, i) => {
      b.instanceMatrix.array.set(t.mtx.elements, i * 16);
      l.instanceMatrix.array.set(t.mtx.elements, i * 16);
      l.instanceColor.array[i * 3] = t.tint.r; l.instanceColor.array[i * 3 + 1] = t.tint.g; l.instanceColor.array[i * 3 + 2] = t.tint.b;
      b.geometry.attributes.aHi.array[i] = l.geometry.attributes.aHi.array[i] = t.hi;
      b.userData.slots[i] = l.userData.slots[i] = t;
      t.slot = { L, i };
    });
    for (const m of [b, l]) {
      m.count = list.length; m.userData.slots.length = list.length;
      m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aHi.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.visible = list.length > 0;
      if (list.length) m.computeBoundingSphere();
    }
  }
  batch.dirty = false;
}

// ------------------------------------------------------------------ layer
let groundLeaf = null;   // a single-cell leaf texture for the ground cover's shrubs

export async function load(ctx, spec) {
  const { THREE } = ctx;
  const raw = await ctx.json(spec.file);
  const group = new THREE.Group();
  group.name = spec.id || 'trees';
  uniforms(THREE);
  const ghost = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false });

  const pickables = [], trees = [], byTpl = new Map(), palmHeads = new Map(), palmTrunks = new Map();
  const t0 = performance.now();
  // Seeded variants per species: more for common species, one for a lone tree.
  const perSpecies = new Map();
  for (const r of raw) { const k = formFor(r.botanical_name || null, r.id).key; perSpecies.set(k, (perSpecies.get(k) || 0) + 1); }
  const seedsFor = (key, generic) => { const n = perSpecies.get(key) || 1; return generic ? 2 : n >= 12 ? SEEDS : n >= 3 ? 2 : 1; };
  // Sanitised measurements: every number finite and positive, with fallbacks.
  const pos = (...vs) => { for (const v of vs) if (num(v) != null && v > 0) return v; return null; };
  const clampM = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---- pass 1: records -> trees, and the templates they need (built in parallel)
  const jobs = [];
  for (const r of raw) {
    if (num(r.local_x) == null || num(r.local_y) == null) continue;
    const crown = pos(r.crown_diameter_m);
    const H = clampM(pos(num(r.height_ft) != null ? r.height_ft * FT : null, r.height_m, num(r.lidar_2023_canopy_m)) ?? 15 * FT, 0.8, 90);
    const spread = v => clampM(pos(num(v) != null ? v * FT : null, crown) ?? Math.max(2, H * 0.6), 1.0, 60);
    const t = {
      ...r, species: r.botanical_name || null, H, ns: spread(r.spread_ns_ft), ew: spread(r.spread_ew_ft),
      bt_m: pos(r.palm_brown_trunk_ft) != null ? Math.min(r.palm_brown_trunk_ft * FT, H) : null, hi: 0,
    };
    t.rand = rng(r.id);
    t.gone = String(r.present_2023).toLowerCase() === 'absent';
    let palm = palmFor(t.species);
    if (!palm && !t.species && String(r.canopy_form).toLowerCase() === 'palm') {
      // species not recorded: a narrow crown reads as a fan palm, a broad one as a Canary date palm
      palm = palmFor((crown ?? (t.ns + t.ew) / 2) > 6.5 ? 'Phoenix canariensis' : 'Washingtonia robusta');
      t.formNote = 'Species not recorded: drawn as a ' + (palm.kind === 'fan' ? 'Mexican fan palm' : 'Canary Island date palm') + ', the commonest palm of that crown shape downtown.';
    }
    if (palm) t.palmSpec = palm;
    else {
      const { key, form, generic, approx } = formFor(t.species, r.id);
      if (generic) t.formNote = 'Species not recorded: drawn with one of four common downtown street-tree forms.';
      else if (approx) t.formNote = `No model of its own: drawn with the form of its relative ${key}.`;
      const seed = hash(r.id + 'seed') % seedsFor(key, generic);
      t.tplP = getTemplate(THREE, key, form, seed);
      jobs.push(t.tplP);
    }
    trees.push(t);
  }
  await Promise.all(jobs);

  // ---- pass 2: place each tree
  const tmpS = new THREE.Vector3();
  for (const t of trees) {
    const r = t, rand = t.rand;
    let zGround = r.on_roof && num(r.ground_navd88_m) != null ? r.ground_navd88_m : ctx.groundAt(r.local_x, r.local_y);
    if (!Number.isFinite(zGround)) zGround = num(r.ground_navd88_m) ?? ctx.origin.z;
    const node = new THREE.Group();
    ctx.toWorld(r.local_x, r.local_y, zGround - 0.05, node.position);
    t.node = node;
    if (t.palmSpec) {
      const sp = t.palmSpec, lay = palmLayout(THREE, t, sp, rand), kit = palmKit(THREE, sp);
      t.palm = sp.key;
      node.updateMatrix();
      t.mtx = node.matrix.clone().multiply(lay.headMatrix);
      t.center = node.position.clone(); t.center.y += t.H * 0.5;
      if (!t.mtx.elements.every(Number.isFinite)) { console.warn('trees: non-finite palm placement for', r.id, '; skipped'); continue; }
      if (t.gone) {
        if (lay.trunk) node.add(new THREE.Mesh(lay.trunk, ghost));
        const h = new THREE.Mesh(lay.head.geometry, ghost); h.matrixAutoUpdate = false; h.matrix.copy(lay.headMatrix); node.add(h);
        node.traverse(o => { if (o.isMesh) { o.userData.tree = t; pickables.push(o); } });
      } else {
        if (!palmHeads.has(lay.head)) palmHeads.set(lay.head, { head: lay.head, kit, trees: [] });
        palmHeads.get(lay.head).trees.push(t);
        if (lay.trunk) {
          if (!palmTrunks.has(sp.key)) palmTrunks.set(sp.key, { kit, parts: [] });
          palmTrunks.get(sp.key).parts.push({ t, g: lay.trunk, at: node.position.clone() });
        }
      }
    } else {
      const tpl = await t.tplP;
      if (!tpl) { console.warn('trees: no template for', r.id); continue; }
      // Rotate by quarter turns only (plus a little), so the measured N-S / E-W spreads stay on their axes.
      const quarter = Math.floor(rand() * 4), yaw = quarter * Math.PI / 2 + (rand() - 0.5) * 0.25;
      node.rotation.set((rand() - 0.5) * 0.04, yaw, (rand() - 0.5) * 0.04);
      const size = tpl.box.getSize(tmpS);
      const sy = t.H / Math.max(1e-3, size.y);
      const clampH = s => (Number.isFinite(s) ? Math.min(Math.max(s, sy * 0.5), sy * 1.9) : sy);
      let sx = clampH(t.ew / Math.max(1e-3, size.x)), sz = clampH(t.ns / Math.max(1e-3, size.z));
      if (quarter % 2) [sx, sz] = [sz, sx];
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(-(tpl.box.min.x + tpl.box.max.x) / 2 * sx, -tpl.box.min.y * sy, -(tpl.box.min.z + tpl.box.max.z) / 2 * sz),
        new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
      node.updateMatrix();
      t.mtx = node.matrix.clone().multiply(local);
      if (!t.mtx.elements.every(Number.isFinite)) { console.warn('trees: non-finite placement for', r.id, '; skipped'); continue; }
      t.center = node.position.clone(); t.center.y += t.H * 0.5;
      // per-tree colour: slight variation; poorer health reads a little yellower
      t.tint = new THREE.Color(1, 1, 1).offsetHSL((rand() - 0.5) * 0.025, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.1);
      if (/^[CD]/.test(String(r.health || '').toUpperCase())) t.tint.multiply(new THREE.Color(1.05, 1.0, 0.82));
      t.tpl = tpl; t.lod = -1;
      if (t.gone) {
        const inner = new THREE.Group(); inner.matrixAutoUpdate = false; inner.matrix.copy(local);
        for (const g of [tpl.lods[0].branches, tpl.lods[0].leaves]) inner.add(new THREE.Mesh(g, ghost));
        node.add(inner);
        node.traverse(o => { if (o.isMesh) { o.userData.tree = t; pickables.push(o); } });
      } else {
        // batches per template and 160 m tile, so off-screen tiles are culled as a whole
        const bk = tpl.id + '@' + Math.floor(r.local_x / 160) + ',' + Math.floor(r.local_y / 160);
        if (!byTpl.has(bk)) byTpl.set(bk, { tpl, list: [] });
        byTpl.get(bk).list.push(t);
      }
    }
    if (t.gone) node.traverse(o => { if (o.isMesh) { o.material = ghost; o.castShadow = false; } });
    delete t.rand; delete t.tplP;
    group.add(node);
  }
  for (let i = trees.length - 1; i >= 0; i--) if (!trees[i].node?.parent) trees.splice(i, 1);
  // final guard: no non-finite vertex reaches the GPU
  group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const p = o.geometry.attributes.position.array;
    for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) { console.warn('trees: non-finite vertices in', o.userData.tree?.id, '; hidden'); o.visible = false; break; }
  });

  const batches = [];
  for (const { tpl, list } of byTpl.values()) {
    const b = makeBatch(THREE, tpl, list);
    list.forEach(t => { t.batch = b; });
    batches.push(b);
    for (const m of b.meshes) { group.add(m); pickables.push(m); }
  }
  // ---- palms: instanced heads per (species, seed, skirt); trunks merged into one mesh per species
  const patched = new Map();
  const patchedMat = (m, foliage) => { if (!patched.has(m)) patched.set(m, patchInstanced(m.clone(), false, foliage)); return patched.get(m); };
  for (const { head, kit, trees: list } of palmHeads.values()) {
    const g = new THREE.BufferGeometry();
    for (const a in head.geometry.attributes) g.setAttribute(a, head.geometry.attributes[a]);
    g.setIndex(head.geometry.index); g.boundingBox = head.geometry.boundingBox; g.boundingSphere = head.geometry.boundingSphere;
    g.setAttribute('aHi', new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1));
    const m = new THREE.InstancedMesh(g, patchedMat(kit.frond, true), list.length);
    m.customDepthMaterial = kit.depth; m.castShadow = true; m.receiveShadow = true; m.name = head.id;
    m.userData.slots = list;
    list.forEach((t, i) => { m.setMatrixAt(i, t.mtx); t.headSlot = { m, i }; });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    group.add(m); pickables.push(m);
  }
  for (const { kit, parts } of palmTrunks.values()) {
    let nv = 0, ni = 0;
    for (const p of parts) { nv += p.g.attributes.position.count; ni += p.g.index.count; }
    const P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), I = new Uint32Array(ni);
    const ranges = [];
    let v = 0, ii = 0;
    for (const p of parts) {
      const pa = p.g.attributes.position.array, ia = p.g.index.array, n = pa.length / 3;
      for (let k = 0; k < n; k++) { P[(v + k) * 3] = pa[k * 3] + p.at.x; P[(v + k) * 3 + 1] = pa[k * 3 + 1] + p.at.y; P[(v + k) * 3 + 2] = pa[k * 3 + 2] + p.at.z; }
      Nn.set(p.g.attributes.normal.array, v * 3); UV.set(p.g.attributes.uv.array, v * 2);
      for (let k = 0; k < ia.length; k++) I[ii + k] = ia[k] + v;
      const rg = { t: p.t, i0: ii, i1: ii + ia.length, v0: v, v1: v + n };
      ranges.push(rg); p.t.trunkRange = rg;
      v += n; ii += ia.length; p.g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aHi', new THREE.BufferAttribute(new Float32Array(nv), 1));
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, patchedMat(kit.trunk, false));
    m.castShadow = true; m.receiveShadow = true; m.name = 'palm trunks'; m.userData.ranges = ranges;
    for (const rg of ranges) rg.t.trunkMesh = m;
    group.add(m); pickables.push(m);
  }
  const buildMs = Math.round(performance.now() - t0);

  // ---- level of detail by distance to the camera
  const camPos = new THREE.Vector3(1e9, 0, 0);
  let frame = 0;
  function updateLOD(camera, force) {
    if (!force && camera.position.distanceToSquared(camPos) < 9 && frame % 30) return;
    camPos.copy(camera.position);
    for (const b of batches) {
      let changed = b.dirty;
      for (const t of b.trees) {
        const d = camera.position.distanceTo(t.center);
        let lv = 0;
        for (let i = LODS.length - 1; i > 0; i--) if (d > LODS[i].dist + (t.lod >= i ? -HYST : HYST)) { lv = i; break; }
        if (lv !== t.lod) { t.lod = lv; changed = true; }
      }
      if (changed) {
        b.levels.forEach(L => { L.list.length = 0; });
        for (const t of b.trees) b.levels[t.lod].list.push(t);
        writeBatch(b);
      }
    }
  }
  updateLOD(ctx.camera, true);

  // ---- highlight: instanced trees flag their instance (aHi); palms and ghosts swap materials
  const variants = new Map();
  function variant(mat, kind) {
    if (!variants.has(mat)) {
      const mk = col => { const c = mat.clone(); c.emissive = new THREE.Color(col); c.emissiveIntensity = 1; return c; };
      variants.set(mat, { hover: mk('#203018'), select: mk('#5a3e08') });
    }
    return variants.get(mat)[kind];
  }
  let hovered = null, selected = null;
  function paint(t) {
    if (!t || t.gone) return;
    const kind = t === selected ? 'select' : t === hovered ? 'hover' : null;
    if (t.batch) {
      t.hi = kind === 'select' ? 2 : kind === 'hover' ? 1 : 0;
      if (t.slot) for (const m of [t.slot.L.b, t.slot.L.l]) { m.geometry.attributes.aHi.array[t.slot.i] = t.hi; m.geometry.attributes.aHi.needsUpdate = true; }
      return;
    }
    if (t.palm) {
      t.hi = kind === 'select' ? 2 : kind === 'hover' ? 1 : 0;
      if (t.headSlot) { const a = t.headSlot.m.geometry.attributes.aHi; a.array[t.headSlot.i] = t.hi; a.needsUpdate = true; }
      if (t.trunkRange) { const a = t.trunkMesh.geometry.attributes.aHi; a.array.fill(t.hi, t.trunkRange.v0, t.trunkRange.v1); a.needsUpdate = true; }
      return;
    }
    t.node.traverse(o => {
      if (!o.isMesh) return;
      o.userData.baseMat ??= o.material;
      o.material = kind ? variant(o.userData.baseMat, kind) : o.userData.baseMat;
    });
  }
  const treeOf = hit => {
    const u = hit.object.userData;
    if (u.slots) return u.slots[hit.instanceId];
    if (u.ranges) { const fi = hit.faceIndex * 3; return u.ranges.find(r => fi >= r.i0 && fi < r.i1)?.t; }
    return u.tree;
  };

  if (!groundLeaf) groundLeaf = leafAtlas(THREE, { cells: 1, sprig: { kind: 'simple', shoots: 3, nodes: 8, len: 0.17, wid: 0.5, shape: 'elliptic', side: true },
    colors: ['#93aa6c', '#a1b77a', '#879e60'], twig: '#7a6a50' }, 'ground-shrub').texture;

  const tris = batches.reduce((s, b) => s + b.tpl.tris * b.trees.length, 0);
  console.info(`trees ${group.name}: ${trees.length} trees, ${batches.length} instanced templates (${TEMPLATES.size} built in all, ${STATS.workers || 'no'} workers), ${buildMs} ms; ${(tris / 1e6).toFixed(1)} M triangles if all were near`);

  const clock = new THREE.Clock();
  return {
    object: group, pickables, priority: 10, trees, batches, stats: STATS, templates: TEMPLATES,
    leafTexture: groundLeaf,   // reused by the ground cover
    tick(camera) {
      U.uTime.value = clock.getElapsedTime();
      frame++;
      if (camera) updateLOD(camera, false);
    },
    hover(hit) { const prev = hovered; hovered = treeOf(hit); if (!hovered) return false; if (prev !== hovered) { paint(prev); paint(hovered); } return true; },
    unhover() { const prev = hovered; hovered = null; paint(prev); },
    select(hit) {
      const t = treeOf(hit); if (!t) return false;
      const prev = selected; selected = t; paint(prev); paint(selected);
      const anchor = selected.node.position.clone(); anchor.y += selected.H;
      ctx.card.show(treeCard(selected), anchor);
      return true;
    },
    deselect() { const prev = selected; selected = null; paint(prev); },
  };
}

// ------------------------------------------------------------------ card
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ft2m = v => (typeof v === 'number') ? (v * FT).toFixed(1) + ' m' : '—';

function treeCard(t) {
  const sp = speciesInfo(t.botanical_name, t.common_name);
  const age = estimateAge(t, sp);
  const pres = String(t.present_2023).toLowerCase();
  const status = pres === 'present' ? ['good', 'Vegetation here in 2023 lidar']
               : pres === 'absent' ? ['warn', 'Open ground here in 2023 lidar: likely gone'] : ['', 'Presence in 2023 unclear'];
  const trunk = t.palm_brown_trunk_ft != null ? `${t.palm_brown_trunk_ft} ft brown trunk`
              : t.dbh_in != null ? `${t.dbh_in} in (${(t.dbh_in * 2.54).toFixed(0)} cm)${t.multitrunk ? ', multi-trunk' : ''}` : esc(t.dbh_raw || '—');
  const lidar = typeof t.lidar_2023_canopy_m === 'number' ? `${t.lidar_2023_canopy_m.toFixed(1)} m` : '—';
  const lidarOnly = t.position_confidence === 'lidar';
  const kind = lidarOnly ? 'Lidar crown' : t.source ? 'Street tree' : 'Tree';
  return `
  <header>
    <h2>${esc(sp.common || t.common_name)}</h2>
    <div class="bot">${esc(t.botanical_name || 'species not recorded')}${sp.family ? ' · ' + esc(sp.family) : ''}</div>
    <span class="tag">${kind} ${esc(t.id)}</span><span class="tag ${status[0]}">${status[1]}</span>${t.on_parcel === false && t.source && !lidarOnly ? '<span class="tag warn">Street tree, not parcel</span>' : ''}${t.on_roof ? '<span class="tag">On a roof</span>' : ''}
  </header>
  ${!lidarOnly ? `<section>
    <h3>Estimated age</h3>
    <div class="age">${age.text}</div>
    <div class="note">${age.basis}</div>
  </section>` : ''}
  <section>
    <h3>${lidarOnly ? 'Lidar 2023' : t.source ? 'Inventory and lidar' : 'Surveyed 2018'}</h3>
    <dl>
      ${lidarOnly ? '' : `<dt>Trunk</dt><dd>${trunk}</dd>`}
      <dt>Height</dt><dd>${t.height_ft ?? '—'} ft (${ft2m(t.height_ft)})</dd>
      <dt>Canopy</dt><dd>${t.spread_ns_ft ?? '—'} × ${t.spread_ew_ft ?? '—'} ft N–S × E–W</dd>
      ${lidarOnly ? `<dt>Crown form</dt><dd>${esc(t.canopy_form || '—')}</dd>` : `<dt>Health</dt><dd>${esc(t.health || '—')}</dd>
      <dt>Structure</dt><dd>${esc(t.structure || '—')}</dd>
      <dt>Status</dt><dd>${esc(t.protected_status || '—')}${t.disposition ? ' · slated: ' + esc(t.disposition) : ''}</dd>`}
      <dt>Lidar 2023</dt><dd>${lidar} max canopy within the crown</dd>
    </dl>
  </section>
  ${sp.origin || sp.facts?.length ? `<section>
    <h3>About the species</h3>
    ${sp.origin ? `<dl><dt>Native to</dt><dd>${esc(sp.origin)}</dd>${sp.mature ? `<dt>Mature size</dt><dd>${esc(sp.mature)}</dd>` : ''}</dl>` : ''}
    ${sp.facts?.length ? `<ul style="margin-top:8px">${sp.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
  </section>` : ''}
  ${sp.onSite || t.notes ? `<section><h3>On this site</h3><ul>${sp.onSite ? `<li>${esc(sp.onSite)}</li>` : ''}${t.notes ? `<li>${esc(t.notes)}</li>` : ''}</ul></section>` : ''}
  <section class="src">${t.source
    ? `Record: ${esc(t.source)}. Height and crown: USGS 3DEP lidar 2023.`
    : `Measurements: Carlberg Associates arborist inventory, May 2018, on the OLIN Tree Survey and Removal Plan (21 May 2020), registered to the parcel (${esc(t.position_confidence || '—')}). Canopy: USGS 3DEP lidar 2023.`}
    ${lidarOnly ? 'Position (crown centre) and size are measured from the lidar' : 'Position and size are measured'}; the 3D form is a model of the species' typical branching, leaves and bark, not a scan of this tree.${t.formNote ? ' ' + esc(t.formNote) : ''}${lidarOnly ? '' : ' Age is an estimate.'}</section>`;
}

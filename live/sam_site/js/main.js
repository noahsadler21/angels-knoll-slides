// Angels Knoll site viewer: everything is drawn from local files in ../data, described by
// data/manifest.json. Each manifest layer has a `type`; the module js/layers/<type>.js loads it.
// To add a new kind of data: write its file into data/, add a manifest entry, add a layer module.
//
// Site frame (same as 20_Site-Survey and 60_Point-Cloud): X metres east, Y metres north, Z NAVD88 m.
// three.js is Y-up, so a site point (x, y, z) is drawn at (x - cx, z - cz, -(y - cy)), centred on
// the parcel centroid to keep float precision high.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const DATA = 'data/';
const CENTROID = { x: 23.46, y: 9.97 };       // parcel area centroid, Site-Metrics.md
const VIEW = { minDist: 20, maxDist: 1100, maxPolar: THREE.MathUtils.degToRad(86), start: { az: 205, el: 30, dist: 230 } };
const SKY_HDR = 'assets/sky_qwantani_afternoon_puresky_2k.hdr';   // Poly Haven, CC0

// ------------------------------------------------------------------ renderer
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;   // AgX desaturated the dry-season greens
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const HAZE = new THREE.Color('#c9d3dc');
scene.background = HAZE;
scene.fog = new THREE.Fog(HAZE, 320, 1700);         // aerial perspective: LA haze takes the far city

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 3000);

// Post: scene -> ambient occlusion (GTAO) -> tone mapping / sRGB. MSAA on the composer's target.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * PR, innerHeight * PR, { type: THREE.HalfFloatType, samples: 4 }));
composer.setPixelRatio(PR);
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
gtao.updateGtaoMaterial({ radius: 2.5, distanceExponent: 1.5, thickness: 3, scale: 1.1, samples: 16, distanceFallOff: 1 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
gtao.blendIntensity = 0.7;
composer.addPass(gtao);
// Bloom only above HDR white: sun glints off glass and bright sky, not the whole frame.
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.5, 1.1));
composer.addPass(new OutputPass());
// Display-space grade: a gentle S-curve, slight warmth, and a soft vignette.
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
      c *= vec3(1.02, 1.0, 0.97);
      float v = smoothstep(1.15, 0.35, length(vUv - 0.5) * 1.4);
      gl_FragColor = vec4(c * mix(0.82, 1.0, v), 1.0);
    }`,
}));

// ------------------------------------------------------------------ frame
const ctx = {
  THREE, scene, camera, renderer, DATA,
  origin: { x: CENTROID.x, y: CENTROID.y, z: 95 },        // cz set once terrain loads
  toWorld(x, y, z, out = new THREE.Vector3()) { return out.set(x - this.origin.x, z - this.origin.z, -(y - this.origin.y)); },
  toSite(v) { return { x: v.x + this.origin.x, y: -v.z + this.origin.y, z: v.y + this.origin.z }; },
  async json(file) { const r = await fetch(DATA + file); if (!r.ok) throw new Error(file + ' ' + r.status); return r.json(); },
  async bin(file) { const r = await fetch(DATA + file); if (!r.ok) throw new Error(file + ' ' + r.status); return r.arrayBuffer(); },
  layers: new Map(),            // id -> loaded layer result
  require: null,                // set below: load another layer by id (memoised)
  groundAt: null,               // set by the terrain layer: (x, y) site -> ground Z NAVD88
  card: null,                   // set below
};

// ------------------------------------------------------------------ light
// Sky: a photographed HDRI lights the scene (image-based lighting) and is the visible sky. The sun
// is placed where the HDRI's own sun is, so shadows agree with the sky.
const hemi = new THREE.HemisphereLight('#eef3f8', '#8a8069', 0.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
sun.position.set(-0.55, 0.62, 0.55).normalize().multiplyScalar(700);      // until the HDRI is read
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -230, right: 230, top: 230, bottom: -230, near: 50, far: 2000 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.5;
scene.add(sun, sun.target);
ctx.sun = sun;                                  // a layer may widen the shadow box (ctx.sunDist: light distance)
ctx.gtao = gtao;                                // ... or fade the AO for very distant views

function sunFromHDR(tex) {
  // Brightest pixel of the equirect image -> direction, using three.js's equirect convention.
  const { data, width: w, height: h } = tex.image;
  const half = data instanceof Uint16Array, ch = data.length / (w * h);
  const val = i => half ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i];
  let best = -1, bi = 0, bj = 0;
  for (let j = 0; j < h / 2; j += 2) for (let i = 0; i < w; i += 2) {
    const k = (j * w + i) * ch, L = val(k) * 0.2126 + val(k + 1) * 0.7152 + val(k + 2) * 0.0722;
    if (L > best) { best = L; bi = i; bj = j; }
  }
  const u = (bi + 0.5) / w, v = 1 - (bj + 0.5) / h;          // row 0 is the top of the image
  const phi = (u - 0.5) * 2 * Math.PI, el = (v - 0.5) * Math.PI;
  return new THREE.Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el));
}
function horizonColour(tex) {
  const { data, width: w, height: h } = tex.image;
  const half = data instanceof Uint16Array, ch = data.length / (w * h);
  const val = i => half ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i];
  const c = [0, 0, 0]; let n = 0;
  const j = Math.floor(h * 0.47);                               // just above the horizon
  for (let i = 0; i < w; i += 4, n++) for (let q = 0; q < 3; q++) c[q] += val((j * w + i) * ch + q);
  return new THREE.Color(c[0] / n, c[1] / n, c[2] / n);
}
new RGBELoader().loadAsync(DATA + SKY_HDR).then(tex => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = tex;
  scene.environment = tex;
  scene.environmentIntensity = 0.9;
  const d = sunFromHDR(tex);
  if (d.y < 0.12) d.y = 0.12;                                   // keep the shadow camera sensible
  sun.position.copy(d.normalize()).multiplyScalar(700).add(sun.target.position);
  scene.fog.color.copy(horizonColour(tex)).multiplyScalar(0.95);
  ctx.sunDir = d;
}).catch(e => console.warn('sky', e));

// ------------------------------------------------------------------ controls: orbit the site only
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, {
  enablePan: false, enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.6, zoomSpeed: 0.9,
  minDistance: VIEW.minDist, maxDistance: VIEW.maxDist, maxPolarAngle: VIEW.maxPolar, zoomToCursor: false,
});
ctx.controls = controls;
function placeCamera({ az, el, dist }) {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  // az is the compass bearing *from* the site to the camera
  camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(dist).add(controls.target);
  controls.update();
}

// ------------------------------------------------------------------ card
const cardEl = document.getElementById('card'), cardBody = document.getElementById('cardBody');
let cardAnchor = null;
ctx.card = {
  show(html, anchorWorld) { cardBody.innerHTML = html; cardEl.classList.add('on'); cardEl.scrollTop = 0; cardAnchor = anchorWorld.clone(); placeCard(); },
  hide() { cardEl.classList.remove('on'); cardAnchor = null; },
};
const tmpV = new THREE.Vector3();
function placeCard() {
  if (!cardAnchor) return;
  tmpV.copy(cardAnchor).project(camera);
  if (tmpV.z > 1) return;
  const sx = (tmpV.x + 1) / 2 * innerWidth, sy = (1 - tmpV.y) / 2 * innerHeight;
  const w = cardEl.offsetWidth, h = cardEl.offsetHeight, gap = 18;
  let x = sx + gap, y = sy - h / 2;
  if (x + w > innerWidth - 16) x = sx - w - gap;
  cardEl.style.left = Math.max(16, Math.min(x, innerWidth - w - 16)) + 'px';
  cardEl.style.top = Math.max(16, Math.min(y, innerHeight - h - 16)) + 'px';
}

// ------------------------------------------------------------------ picking
// A layer can return { pickables: Object3D[], priority, hover(hit), unhover(), select(hit) -> bool, deselect() }.
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let hovered = null, selected = null;

function pickAt(clientX, clientY) {
  ndc.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const pickers = [...ctx.layers.values()].filter(l => l.pickables?.length && l.visible !== false)
                                          .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  // Nearest hit wins, except that a higher-priority layer hit no more than 1.5 m behind it wins
  // instead (so a tree trunk is pickable where it meets the terrain).
  const hits = [];
  for (const l of pickers) {
    const hit = raycaster.intersectObjects(l.pickables, true)[0];
    if (hit) hits.push({ layer: l, hit });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a.hit.distance - b.hit.distance);
  let best = hits[0];
  for (const h of hits)
    if ((h.layer.priority || 0) > (best.layer.priority || 0) && h.hit.distance - hits[0].hit.distance < 1.5) best = h;
  return best;
}

let pointerDown = null;
canvas.addEventListener('pointerdown', e => { pointerDown = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', e => {
  if (!pointerDown) return;
  const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
  pointerDown = null;
  if (moved > 5) return;                         // that was an orbit drag, not a click
  const p = pickAt(e.clientX, e.clientY);
  if (selected) { selected.layer.deselect?.(); selected = null; }
  if (p && p.layer.select?.(p.hit)) selected = p; else ctx.card.hide();
});
let hoverQueued = null;
canvas.addEventListener('pointermove', e => { if (!pointerDown) hoverQueued = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerleave', () => { hoverQueued = null; if (hovered) { hovered.layer.unhover?.(); hovered = null; } });
function doHover() {
  if (!hoverQueued) return;
  const p = pickAt(hoverQueued.x, hoverQueued.y); hoverQueued = null;
  const same = p && hovered && p.layer === hovered.layer;
  if (hovered && !same) hovered.layer.unhover?.();
  const live = p && p.layer.hover?.(p.hit);
  hovered = live ? p : null;
  canvas.classList.toggle('hovering', !!live);
}
document.querySelector('#card .x').onclick = () => { if (selected) { selected.layer.deselect?.(); selected = null; } ctx.card.hide(); };
function setLayerVisible(l, on) {
  l.object.visible = on; l.visible = on;
  if (!on && selected?.layer === l) { l.deselect?.(); selected = null; ctx.card.hide(); }
  document.querySelectorAll(`[data-layer="${l.id}"]`).forEach(b => b.setAttribute('aria-pressed', String(on)));
}
ctx.setLayerVisible = setLayerVisible;
// On-screen toggles: <button data-layer="id">. A layer with a `hotkey` letter is left out of the number keys.
document.querySelectorAll('[data-layer]').forEach(b => b.addEventListener('click', () => {
  const l = ctx.layers.get(b.dataset.layer);
  if (l?.object) setLayerVisible(l, !l.object.visible);
}));
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (selected) { selected.layer.deselect?.(); selected = null; } ctx.card.hide(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // Number keys toggle layers in manifest order (no on-screen labels by design).
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 9) {
    const l = [...ctx.layers.values()].filter(l => l.object && !l.hotkey)[n - 1];
    if (l) setLayerVisible(l, !l.object.visible);
  }
  const hk = e.key.length === 1 && [...ctx.layers.values()].find(l => l.object && l.hotkey === e.key.toLowerCase());
  if (hk) setLayerVisible(hk, !hk.object.visible);
});

// ------------------------------------------------------------------ layers
const bar = document.querySelector('#loading i'), barBox = document.getElementById('loading');
let manifest;
const pending = new Map();
ctx.require = id => {
  if (!pending.has(id)) pending.set(id, (async () => {
    const spec = manifest.layers.find(l => l.id === id);
    if (!spec) throw new Error('no layer ' + id);
    const t0 = performance.now();
    const mod = await import(`./layers/${spec.type}.js`);
    const res = (await mod.load(ctx, spec)) || {};
    res.id = id; res.spec = spec;
    if (res.object) scene.add(res.object);
    ctx.layers.set(id, res);
    console.info(`layer ${id}: ${Math.round(performance.now() - t0)} ms (includes layers it waited on)`);    return res;
  })());
  return pending.get(id);
};

(async () => {
  manifest = await ctx.json('manifest.json');
  ctx.manifest = manifest;
  // Terrain first: it fixes the vertical origin and gives every other layer its ground.
  await ctx.require('terrain');
  controls.target.set(0, ctx.groundAt(CENTROID.x, CENTROID.y) - ctx.origin.z, 0);
  placeCamera(VIEW.start);
  sun.target.position.copy(controls.target);
  let done = 1;
  const ids = manifest.layers.map(l => l.id);
  await Promise.all(ids.map(id => ctx.require(id).catch(err => console.error('layer', id, err))
    .finally(() => { done++; bar.style.width = (100 * done / (ids.length + 1)) + '%'; })));
  barBox.classList.add('done');
})();

// ------------------------------------------------------------------ loop
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  gtao.setSize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(() => {
  controls.update();
  doHover();
  for (const l of ctx.layers.values()) l.tick?.(camera);
  if (ctx.sunDir) sun.position.copy(sun.target.position).addScaledVector(ctx.sunDir, ctx.sunDist || 700);
  composer.render();
  placeCard();
});

window.__site = ctx;   // for debugging from the console

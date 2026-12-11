// type "extrusions": buildings from data/buildings.json. Each building is drawn from its lidar
// massing `parts` (stacked slabs, so setbacks, podiums and crowns show) when present, otherwise from
// its footprint prism, plus geometric relief generated from those parts (js/buildings/details.js):
// parapets and copings on every roof edge, cornices and belt courses on Historic Core masonry,
// stone plinths, fins and piers, shopfront awnings, canopies and blank sign panels, fire escapes,
// balconies, and rooftop structures found in the lidar (data/roof_features.json, from
// _build/build_roofs.py).
//
// Appearance is generated per building from what OSM records about it (data/building_tags.json:
// construction year, use, colour and material tags) and its height (js/buildings/style.js). One
// shader draws everything: facade texture arrays, window bays fitted to each facade run, recessed
// openings by analytic parallax (jambs, sills and heads with their sun shadows), interior rooms
// behind glass, curtain-wall spandrels and mullions box-filtered so they never shimmer at distance,
// membrane roofs coloured from NAIP. Measured: footprints, massing, parapet heights where the lidar
// saw them, rooftop structure positions/sizes. Inferred: the skin and all wall relief.
import { facadeTextures, LAYER } from '../materials.js';
import { rng } from '../geo.js';
import { styleFor } from '../buildings/style.js';
import { buildBuilding } from '../buildings/details.js';
import { cleanRing, bbox, inPoly, signedArea } from '../buildings/geometry.js';

const LOD_FAR = 350;          // m: small details (fins, awnings, fire escapes, small equipment) drop beyond this

// ------------------------------------------------------------------ shader
const FRAG_PARS = `
varying vec3 vWPos; varying vec3 vWN; varying vec4 vRun; varying vec4 vDet;
uniform highp sampler2DArray uAlb; uniform highp sampler2DArray uNor;
uniform sampler2D uRoof; uniform vec4 uBounds; uniform vec2 uOrigin;
uniform float uLayer; uniform float uTile; uniform vec3 uTint; uniform vec3 uGlass; uniform vec3 uMullion; uniform vec3 uTrim;
uniform vec4 uGrid;      // bay, floor, mullion fraction, seed
uniform vec4 uWin;       // sill, head, ground-floor height, lights fraction
uniform vec4 uStyle;     // curtain, parking, reflectivity, reveal depth (m)
uniform vec4 uExtra;     // quoins, rustication, ground-floor type, roof axis (rad)
uniform vec2 uSpan;      // building base, top (scene Y)
uniform vec3 uSun;       // world direction to the sun
uniform float uPal;      // 1 = photographed colours per facade side (uSideC: N, NE, E, SE, S, SW, W, NW)
uniform vec3 uSideC[8];
#define L_MEMBRANE ${LAYER.membrane}.0
#define L_LIME ${LAYER.limestone}.0
#define L_PRECAST ${LAYER.precast}.0
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Box-filtered periodic pulse: the fraction of [x - w/2, x + w/2] where fract(x) lies in [a, b].
// At distance (w >= 1) it settles on the pattern's average, so grids fade instead of shimmering.
float pInt(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x), a, b) - a; }
float fpulse(float x, float a, float b, float w) { w = max(w, 1e-4); return clamp((pInt(x + 0.5 * w, a, b) - pInt(x - 0.5 * w, a, b)) / w, 0.0, 1.0); }

// Parallax interior: a room behind each window cell. p = position in the pane (0..1),
// d = view ray in pane units (z into the building). Returns the colour of the surface the ray hits.
vec3 interior(vec2 p, vec3 d, vec2 cell, float lit, float seed) {
  vec3 p0 = vec3(p, 0.0);
  float tx = (d.x > 0.0 ? 1.0 - p0.x : -p0.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
  float ty = (d.y > 0.0 ? 1.0 - p0.y : -p0.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
  float tz = 1.0 / max(d.z, 1e-4);
  float t = min(min(tx, ty), tz);
  vec3 h = p0 + d * t;
  float r = hash12(cell + seed);
  vec3 wallC = mix(vec3(0.55, 0.52, 0.48), vec3(0.62, 0.64, 0.66), r);
  vec3 c;
  if (t == tz) {
    c = wallC * (0.75 + 0.25 * vnoise(h.xy * vec2(6.0, 3.0) + r * 9.0));
    c *= mix(0.55, 1.0, smoothstep(0.30, 0.34, h.y));
  } else if (t == ty) {
    c = d.y > 0.0 ? vec3(0.78, 0.78, 0.76) * (0.8 + 0.4 * step(0.6, fract(h.z * 3.0 + r)) * lit)
                  : vec3(0.28, 0.27, 0.26) * (0.8 + 0.3 * r);
  } else {
    c = wallC * 0.8;
  }
  c *= mix(1.0, 0.55, smoothstep(0.0, 1.0, h.z));
  return c * mix(0.45, 0.9, lit);
}
// Wall texture (albedo lifted toward a sunlit wall, roughness) at uv on layer L.
vec4 wallTex(vec2 uv, float L) {
  vec4 a = texture(uAlb, vec3(uv, L));
  vec3 al = toLin(a.rgb); al = mix(vec3(lum(al)), al, 0.75) * 1.45;
  return vec4(al, clamp(a.a, 0.35, 1.0));
}
// Photographed wall colour for a facade facing n: blend of the two nearest compass sides, with the
// texture's own light/dark variation (relative to its mean) as grain.
vec3 palWall(vec3 n, vec2 uv, float L) {
  float cb = mod(atan(n.x, -n.z) / 0.78539816 + 8.0, 8.0);
  int i0 = int(floor(cb)) % 8; int i1 = (i0 + 1) % 8;
  vec3 sc = mix(uSideC[i0], uSideC[i1], fract(cb));
  float g = lum(toLin(texture(uAlb, vec3(uv, L)).rgb)) / max(lum(toLin(textureLod(uAlb, vec3(0.5, 0.5, L), 10.0).rgb)), 0.02);
  return sc * clamp(mix(1.0, g, 0.6), 0.55, 1.45);
}`;

const FRAG_MAIN = `
  vec3 fn = normalize(vWN);
  vec3 nW = fn; float fRough = 0.85, fMetal = 0.0, glassMask = 0.0; vec3 fEmit = vec3(0.0);
  float kind = floor(vDet.w + 0.5);
  vec2 sxy = vec2(vWPos.x + uOrigin.x, -vWPos.z + uOrigin.y);
  vec3 naip = texture2D(uRoof, (sxy - uBounds.xy) / (uBounds.zw - uBounds.xy)).rgb;
  vec3 sunW = normalize(uSun);
  vec3 V = normalize(vWPos - cameraPosition);
  if (kind < 0.5 && fn.y > 0.6) {
    // ---------------- roof: NAIP colour over membrane grain, seams, drains, ponding stains
    vec2 ax = vec2(cos(uExtra.w), sin(uExtra.w));
    vec2 rp = vec2(dot(vWPos.xz, ax), dot(vWPos.xz, vec2(-ax.y, ax.x)));
    vec3 mt = texture(uAlb, vec3(rp / 4.0, L_MEMBRANE)).rgb;
    float meanM = lum(textureLod(uAlb, vec3(0.5, 0.5, L_MEMBRANE), 10.0).rgb);
    float g = clamp(lum(mt) / max(meanM, 0.02), 0.7, 1.3);
    // the orthophoto is hazy and bright at roof level: a touch more contrast and a little darker
    vec3 c = pow(naip, vec3(1.12)) * 0.95 * mix(1.0, g, 0.35) * (0.92 + 0.12 * vnoise(vWPos.xz * 0.35));
    float sw = fwidth(rp.x / 0.95);
    c *= 1.0 - 0.14 * fpulse(rp.x / 0.95, 0.0, 0.04, sw) * (1.0 - smoothstep(0.2, 0.7, sw));
    vec2 df = fract((rp + uGrid.w * 3.0) / 11.0) - 0.5;
    c *= 1.0 - 0.55 * (1.0 - smoothstep(0.014, 0.024, length(df))) * (1.0 - uStyle.y);
    c *= 1.0 - 0.07 * smoothstep(0.55, 0.85, vnoise(rp * 0.12 + uGrid.w));
    diffuseColor.rgb = c;
    vec3 tn = texture(uNor, vec3(rp / 4.0, L_MEMBRANE)).xyz * 2.0 - 1.0;
    nW = normalize(vec3(ax.x, 0.0, ax.y) * tn.x * 0.5 + vec3(-ax.y, 0.0, ax.x) * tn.y * 0.5 + fn * tn.z);
    fRough = 0.9;
  } else if (kind < 0.5 && fn.y < -0.6) {
    diffuseColor.rgb = vec3(0.3);
  } else if (kind < 0.5) {
    // ---------------- facade
    vec3 T = normalize(vec3(fn.z, 0.0, -fn.x)), Bv = vec3(0.0, 1.0, 0.0);
    float sM = vRun.x, Lr = max(abs(vRun.y), 0.01), closed = step(vRun.y, 0.0);
    float yM = vWPos.y, above = yM - uSpan.x, below = vRun.z - yM;
    float dc = closed > 0.5 ? 1e3 : min(sM, Lr - sM);       // distance to the facade's corner

    vec3 wallC = uMullion; float wallR = 0.45;
    if (uLayer >= 0.0) {
      vec2 tuv = vec2(sM, yM) / uTile;
      vec4 a = wallTex(tuv, uLayer);
      wallC = uPal > 0.5 ? palWall(fn, tuv, uLayer) : a.rgb * uTint; wallR = a.a;
      vec3 tn = texture(uNor, vec3(tuv, uLayer)).xyz * 2.0 - 1.0;
      nW = normalize(T * tn.x + Bv * tn.y + fn * max(tn.z, 0.2));
    }
    float masonry = (1.0 - uStyle.x) * (1.0 - uStyle.y);
    // quoins: alternating long and short stones up the corners of some brick buildings
    if (uExtra.x > 0.5 && masonry > 0.5) {
      float course = floor(yM / 0.62);
      float qw = mod(course, 2.0) < 0.5 ? 0.75 : 0.45;
      float q = 1.0 - smoothstep(qw - 0.02, qw, dc);
      float joint = fpulse(yM / 0.62, 0.0, 0.04, fwidth(yM / 0.62) * 1.5);
      wallC = mix(wallC, uTrim * (0.92 + 0.1 * vnoise(vec2(course, sM))) * (1.0 - 0.4 * joint), q);
    }
    // rusticated base: deep horizontal joints in stone up to the top of the ground floor
    if (uExtra.y > 0.5 && above < uWin.z) {
      float j = fpulse(yM / 0.55, 0.0, 0.07, fwidth(yM / 0.55) * 1.5);
      wallC *= 1.0 - 0.4 * j;
      nW = normalize(mix(nW, normalize(fn - Bv * 0.6), j * 0.7));
    }

    // --- window grid: whole bays fitted to each facade run
    float nb = max(1.0, floor(Lr / uGrid.x + 0.5));
    float bayW = Lr / nb;
    float u = sM / bayW, vF = (above - uWin.z) / uGrid.y;
    float wu = fwidth(u) * 1.25, wv = fwidth(vF) * 1.25;
    float mx = fpulse(u, uGrid.z, 1.0 - uGrid.z, wu), my = fpulse(vF, uWin.x, uWin.y, wv);
    float win = mx * my;
    vec2 cell = floor(vec2(u, vF)); vec2 f = fract(vec2(u, vF));
    vec2 wf = vec2((f.x - uGrid.z) / (1.0 - 2.0 * uGrid.z), (f.y - uWin.x) / (uWin.y - uWin.x));
    vec2 paneM = vec2(bayW * (1.0 - 2.0 * uGrid.z), uGrid.y * (uWin.y - uWin.x));
    float gfloor = 0.0;
    if (above < uWin.z && uStyle.y < 0.5) {
      gfloor = 1.0;
      float gt = uExtra.z;
      float gw = fwidth(above);
      if (gt < 0.5) {            // shopfronts in two-bay modules over a stone stall riser
        float fs = fract(u * 0.5);
        win = fpulse(u * 0.5, 0.04, 0.96, wu * 0.5) * fpulse(above / 100.0, 0.006, (uWin.z - 0.6) / 100.0, gw / 100.0);
        wf = vec2((fs - 0.04) / 0.92, (above - 0.6) / (uWin.z - 1.2));
        paneM = vec2(2.0 * bayW * 0.92, uWin.z - 1.2);
        cell = vec2(floor(u * 0.5), -1.0);
      } else if (gt < 1.5) {     // lobby: storey-high glazing between thin mullions
        win = fpulse(u, 0.02, 0.98, wu) * fpulse(above / 100.0, 0.0015, (uWin.z - 0.45) / 100.0, gw / 100.0);
        wf = vec2((f.x - 0.02) / 0.96, (above - 0.15) / (uWin.z - 0.6));
        paneM = vec2(bayW * 0.96, uWin.z - 0.6);
        cell = vec2(floor(u), -1.0);
      } else {                   // solid base: a door or window every third bay
        float fs = fract(u / 3.0);
        win = fpulse(u / 3.0, 0.36, 0.64, wu / 3.0) * fpulse(above / 100.0, 0.001, 0.028, gw / 100.0);
        wf = vec2((fs - 0.36) / 0.28, (above - 0.1) / 2.7);
        paneM = vec2(3.0 * bayW * 0.28, 2.7);
        cell = vec2(floor(u / 3.0), -1.0);
      }
    }
    win *= smoothstep(1.1, 1.3, below) * (1.0 - step(Lr, 0.6 * uGrid.x) * (1.0 - closed));
    // grid detail fades with distance: per-cell variety averages out instead of sparkling
    float far = smoothstep(0.25, 0.8, max(wu, wv));

    // --- weathering, contact shadow at every part base, corner joints
    float streak = vnoise(vec2(sM * 2.2, yM * 0.08)) * smoothstep(0.65, 0.95, vnoise(vec2(sM * 0.7, 3.1)));
    float grime = 1.0 - 0.22 * smoothstep(1.8, 0.0, above) - 0.18 * streak * (1.0 - win);
    float contact = mix(0.62, 1.0, smoothstep(0.0, 1.8, yM - vRun.w));
    float edge = 1.0 - smoothstep(0.0, max(0.05, fwidth(sM) * 1.2), dc);
    wallC *= grime * contact * (1.0 - 0.3 * edge);

    // --- recessed openings: analytic parallax into a box of depth D behind the pane outline
    float D = uStyle.w * (gfloor > 0.5 ? 0.6 : 1.0) * masonry;
    float Vt = dot(V, T), Vu = V.y, Vn = dot(V, -fn);
    vec2 pm = clamp(wf, 0.0, 1.0) * paneM;
    vec2 gp = pm;              // where the view ray meets the glass plane
    float revealHit = 0.0; vec3 revealN = fn; float revealDepth = 0.0;
    float Ln = dot(sunW, fn);
    float sunLit = 1.0;
    if (D > 0.0 && win > 0.001 && Vn > 0.02) {
      vec2 dir = vec2(Vt, Vu) / Vn;               // lateral metres per metre of depth
      vec2 hit = pm + dir * D;
      if (hit.x >= 0.0 && hit.y >= 0.0 && hit.x <= paneM.x && hit.y <= paneM.y) { gp = hit; revealDepth = D; }
      else {
        float tx = dir.x > 0.0 ? (paneM.x - pm.x) / dir.x : dir.x < 0.0 ? -pm.x / dir.x : 1e9;
        float ty = dir.y > 0.0 ? (paneM.y - pm.y) / dir.y : dir.y < 0.0 ? -pm.y / dir.y : 1e9;
        revealDepth = min(tx, ty); gp = pm + dir * revealDepth; revealHit = 1.0;
        revealN = tx < ty ? (dir.x > 0.0 ? -T : T) : (dir.y > 0.0 ? -Bv : Bv);
      }
      // sun shadow inside the recess: trace back toward the sun to the wall plane
      if (Ln > 0.02) {
        vec2 ex = gp + vec2(dot(sunW, T), sunW.y) / Ln * revealDepth;
        vec2 o = max(-ex, ex - paneM);
        sunLit = 1.0 - smoothstep(-0.02, 0.03, max(o.x, o.y));
        if (revealHit > 0.5 && dot(revealN, sunW) <= 0.0) sunLit = 0.0;
      }
      sunLit = mix(sunLit, 0.7, far);
      revealHit *= 1.0 - far;
    }
    vec2 wfG = gp / paneM;

    // --- glass with a room behind it
    float r = mix(hash12(cell + uGrid.w), 0.5, far);
    float lit = mix(step(1.0 - uWin.w, hash12(cell * 1.7 + uGrid.w + 4.0)), uWin.w, far);
    float depthM = uStyle.y > 0.5 ? 18.0 : 6.0;
    vec3 d = vec3(Vt / paneM.x, Vu / paneM.y, Vn / depthM);
    vec3 room = interior(clamp(wfG, 0.0, 1.0), d, cell, max(lit, gfloor * 0.7), uGrid.w);
    room = mix(room, vec3(0.3, 0.29, 0.28) * mix(0.45, 0.9, uWin.w), far);
    float blind = step(0.55, r) * step(1.0 - (0.2 + 0.7 * fract(r * 7.3)), wfG.y) * (1.0 - far);
    room = mix(room, vec3(0.62, 0.6, 0.55) * (0.85 + 0.15 * step(0.5, fract(wfG.y * 40.0))), blind);
    vec3 glassC;
    if (uStyle.y > 0.5) {
      glassC = room * 0.35;
    } else {
      glassC = mix(room * 0.8, toLin(uGlass), uStyle.x * 0.55) * (0.9 + 0.2 * r);
    }
    // window trim on masonry: frame, meeting rail, projecting sill, lintel
    vec3 trimC = mix(vec3(0.62, 0.6, 0.56), vec3(0.85, 0.83, 0.78), r);
    float mas = masonry * (1.0 - gfloor);
    float inPane = step(0.0, wf.x) * step(wf.x, 1.0);
    float sillBand = mas * inPane * (smoothstep(-0.12, -0.08, wf.y) * smoothstep(0.0, -0.02, wf.y));
    float lintel = mas * inPane * (smoothstep(1.0, 1.02, wf.y) * smoothstep(1.1, 1.06, wf.y));
    float frame = masonry * win * (1.0 - smoothstep(0.02, 0.05, min(min(wfG.x, 1.0 - wfG.x), min(wfG.y, 1.0 - wfG.y))));
    float bar = mas * win * (1.0 - smoothstep(0.008, 0.02, abs(wfG.y - 0.55)));
    frame *= 1.0 - far; bar *= 1.0 - far;
    wallC = mix(wallC, trimC * grime, max(sillBand, lintel));
    glassC = mix(glassC, trimC * 0.9, max(frame, bar));
    glassC *= mix(0.4, 1.0, sunLit);
    vec3 revealC = wallC * 0.82 * mix(0.45, 1.0, sunLit);
    vec3 openC = mix(glassC, revealC, revealHit);

    // curtain walls: spandrel glass between the vision bands, metal transoms and mullions
    vec3 solidC = wallC;
    float spandrel = 0.0;
    if (uStyle.x > 0.5) {
      float tr = fpulse(vF, uWin.y, min(uWin.y + 0.015, 0.999), wv) + fpulse(vF, max(uWin.x - 0.015, 0.0), uWin.x, wv);
      spandrel = mx * (1.0 - my) * (1.0 - clamp(tr, 0.0, 1.0)) * (1.0 - gfloor);
      solidC = mix(uMullion * grime, toLin(uGlass) * 0.55 * (0.92 + 0.12 * hash12(cell + 3.0)), spandrel);
    }
    diffuseColor.rgb = mix(solidC, openC, win);
    glassMask = win * (1.0 - uStyle.y) * (1.0 - max(frame, bar)) * (1.0 - revealHit);
    // panes are never flat: per-pane tilt, insulated-unit pillowing, slow roller waves
    vec2 tilt = (vec2(hash12(cell + 11.0), hash12(cell + 23.0)) - 0.5) * 0.03 * (1.0 - far);
    vec2 pillow = (clamp(wfG, 0.0, 1.0) - 0.5) * (0.012 + 0.02 * uStyle.x) * (1.0 - far);
    float wave = (vnoise(vec2(sM * 0.15, yM * 0.6)) - 0.5) * 0.012;
    vec3 gN = normalize(fn + T * (tilt.x + pillow.x) + Bv * (tilt.y + pillow.y + wave));
    nW = normalize(mix(nW, gN, max(glassMask, spandrel * (1.0 - win))));
    if (revealHit > 0.5 && win > 0.5) nW = revealN;
    if (sillBand > 0.5) nW = normalize(fn + Bv * 0.6);
    float spec = max(glassMask, spandrel * (1.0 - win));
    fRough = mix(mix(wallR, 0.32, uStyle.x * (1.0 - spandrel)), mix(0.04, 0.12, spandrel * (1.0 - win)), spec);
    // reflectance follows the tint: dark and blue-green glass reflects more than clear
    float tintRefl = clamp(uStyle.z + 0.25 * (0.35 - lum(toLin(uGlass)) * 4.0), 0.1, 0.9);
    fMetal = mix(uStyle.x > 0.5 ? 0.55 : 0.0, tintRefl, spec);
    fEmit = room * 0.06 * win * (lit + gfloor * 0.6) * (1.0 - 0.6 * uStyle.x) * (1.0 - revealHit);
  } else {
    // ---------------- relief and rooftop equipment
    vec3 dcl = vDet.rgb;
    bool up = fn.y > 0.6;
    vec3 Tt = abs(fn.y) < 0.6 ? normalize(vec3(fn.z, 0.0, -fn.x)) : vec3(1.0, 0.0, 0.0);
    vec2 puv = abs(fn.y) < 0.6 ? vec2(dot(vWPos, Tt), vWPos.y) : vWPos.xz;
    vec3 c = dcl; fRough = 0.7;
    if (kind < 1.5 || (kind > 6.5 && kind < 7.5)) {           // wall material: parapet backs, piers, masonry penthouses
      if (kind > 6.5 && up) { c = naip; fRough = 0.9; }
      else if (uLayer >= 0.0) {
        vec4 a = wallTex(puv / uTile, uLayer);
        c = (uPal > 0.5 ? palWall(fn, puv / uTile, uLayer) : a.rgb * uTint) * dcl; fRough = a.a;
        vec3 tn = texture(uNor, vec3(puv / uTile, uLayer)).xyz * 2.0 - 1.0;
        vec3 Bt = abs(fn.y) < 0.6 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
        nW = normalize(Tt * tn.x + Bt * tn.y + fn * max(tn.z, 0.2));
      } else c = vec3(0.55, 0.55, 0.53) * dcl;
    } else if (kind < 2.5) {                                   // cast stone / terracotta trim
      float g = lum(wallTex(puv / 1.6, L_LIME).rgb);
      c = dcl * (0.72 + 0.24 * clamp(g / 0.55, 0.6, 1.4));
      fRough = 0.72;
    } else if (kind < 3.5) {                                   // metal equipment, top as photographed
      if (up) { c = mix(naip, dcl * 0.8, 0.3); fRough = 0.75; }
      else {
        float w1 = fwidth(puv.x / 1.2), w2 = fwidth(puv.y / 0.09);
        float seam = fpulse(puv.x / 1.2, 0.0, 0.02, w1);
        float louv = fpulse(puv.y / 0.09, 0.0, 0.45, w2) * step(0.5, fract(puv.x / 2.4 + 0.25));
        c = dcl * (1.0 - 0.35 * seam) * (1.0 - 0.35 * louv) * (0.9 + 0.1 * vnoise(puv * 0.7));
        fRough = 0.5; fMetal = 0.25;
      }
    } else if (kind < 4.5) { fRough = 0.5; fMetal = 0.6; }      // steel
    else if (kind < 5.5) { c = dcl * (0.9 + 0.1 * vnoise(puv * 8.0)); fRough = 0.95; }   // awning fabric
    else if (kind < 6.5) { fRough = 0.45; }                    // blank sign panel
    else if (kind < 8.5) {                                     // timber water tank: staves and hoops
      float st = fpulse(puv.x / 0.14, 0.0, 0.12, fwidth(puv.x / 0.14));
      float hoop = fpulse(puv.y / 0.7, 0.0, 0.06, fwidth(puv.y / 0.7));
      c = dcl * (1.0 - 0.3 * st) * mix(1.0, 0.25, hoop) * (0.85 + 0.2 * vnoise(puv * vec2(6.0, 0.5)));
      fRough = 0.85;
    }
    else if (kind < 9.5) { fRough = 0.28; fMetal = 0.35; }     // car paint
    else if (kind < 10.5) { fRough = 0.06; fMetal = 0.85; }    // dark glass
    else {                                                     // concrete
      vec4 a = wallTex(puv / 4.0, L_PRECAST);
      c = vec3(lum(a.rgb)) * dcl * 1.05; fRough = 0.85;
    }
    if (fn.y < -0.6) c *= 0.7;                                 // undersides sit in shade
    diffuseColor.rgb = c;
  }`;

function compileFacade(sh, U) {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aRun; attribute vec4 aDet;\nvarying vec3 vWPos; varying vec3 vWN; varying vec4 vRun; varying vec4 vDet;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal); vRun = aRun; vDet = aDet;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
    .replace('#include <map_fragment>', '#include <map_fragment>\n' + FRAG_MAIN)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = fRough;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = fMetal;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEmit;');
}

// Dominant facade direction of a ring (for aligning roof membrane seams), radians.
function roofAxis(ring) {
  let best = 0, ang = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > best) { best = L; ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); }    // scene xz: z = -y
  }
  return ang;
}

// ------------------------------------------------------------------ layer
export async function load(ctx, spec) {
  const { THREE } = ctx;
  const [list, tags, img, tex, roofs, palettes] = await Promise.all([
    ctx.json(spec.file), ctx.json('building_tags.json').catch(() => ({})), ctx.require('imagery'), facadeTextures(THREE, ctx.DATA),
    ctx.json('roof_features.json').catch(() => ({})), ctx.json('facade_palettes.json').then(p => p.buildings).catch(() => ({})),
  ]);
  const o = ctx.origin;
  const [bx0, by0, bx1, by1] = img.bounds;
  const sunU = { value: new THREE.Vector3(-0.55, 0.62, 0.55).normalize() };

  // Footprints and part heights of every building, on a 25 m grid, for "is this side of the wall
  // open to the street, or against a neighbour taller than height y?"
  const foot = list.map(b => {
    const ring = cleanRing(b.ring).map(([x, y]) => [x - o.x, y - o.y]);
    const parts = (b.parts?.length ? b.parts : [{ ring: b.ring, holes: [], top: b.top }]).map(p => {
      const r = cleanRing(p.ring).map(([x, y]) => [x - o.x, y - o.y]);
      return { ring: r, holes: (p.holes || []).map(h => cleanRing(h).map(([x, y]) => [x - o.x, y - o.y])), bb: bbox(r), y1: p.top - o.z };
    });
    return { id: b.id, ring, holes: [], bb: bbox(ring), parts, y0: b.base - o.z };
  });
  const G = 25, grid = new Map();
  foot.forEach(f => {
    for (let gx = Math.floor(f.bb[0] / G); gx <= Math.floor(f.bb[2] / G); gx++)
      for (let gy = Math.floor(f.bb[1] / G); gy <= Math.floor(f.bb[3] / G); gy++) {
        const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(f);
      }
  });
  const openFor = id => (x, y, yS = -1e9) => {
    const cand = grid.get(Math.floor(x / G) + ',' + Math.floor(y / G));
    if (!cand) return true;
    for (const f of cand) {
      if (f.id === id || !inPoly(f, x, y)) continue;
      let h = f.y0;
      for (const p of f.parts) if (p.y1 > h && inPoly(p, x, y)) h = p.y1;
      if (h > yS + 0.5) return false;
    }
    return true;
  };

  const cache = new Map();
  function facadeMaterial(B, { emissive = null, fade = false } = {}) {
    const key = [B.id, emissive, fade].join('|');
    if (cache.has(key)) return cache.get(key);
    const S = B.S;
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0,
                                               transparent: fade, opacity: fade ? 0.12 : 1, depthWrite: !fade });
    if (emissive) m.emissive.set(emissive);
    const U = {
      uAlb: { value: tex.albedo }, uNor: { value: tex.normal },
      uRoof: { value: img.texture }, uBounds: { value: new THREE.Vector4(bx0, by0, bx1, by1) }, uOrigin: { value: new THREE.Vector2(o.x, o.y) },
      uLayer: { value: S.layer }, uTile: { value: S.layer >= 0 ? tex.tiles[S.layer] : 1 },
      uTint: { value: new THREE.Color(S.tint) }, uGlass: { value: new THREE.Color(S.glass).convertLinearToSRGB() },
      uMullion: { value: new THREE.Color(S.mullion) }, uTrim: { value: new THREE.Color(S.coping) },
      uGrid: { value: new THREE.Vector4(S.bay, S.floor, S.mul, B.seed) },
      uWin: { value: S.noWindows ? new THREE.Vector4(0.5, 0.5, S.gf, 0) : new THREE.Vector4(S.sill, S.head, S.gf, S.lights) },
      uStyle: { value: new THREE.Vector4(S.curtain, S.parking, S.reflect, S.reveal) },
      uExtra: { value: new THREE.Vector4(S.quoins, S.rustic, S.gfType, B.roofAxis) },
      uSpan: { value: new THREE.Vector2(B.base - o.z, B.top - o.z) },
      uSun: sunU,
      uPal: { value: S.sides ? 1 : 0 },
      uSideC: { value: Array.from({ length: 8 }, (_, i) => new THREE.Color(S.sides?.[i] || S.tint).multiplyScalar(0.82)) },
    };
    m.onBeforeCompile = sh => compileFacade(sh, U);
    m.customProgramCacheKey = () => 'facade-v4';
    cache.set(key, m);
    return m;
  }

  const group = new THREE.Group(), meshes = [];
  let partCount = 0, tris = 0;
  const t0 = performance.now();
  for (const b of list) {
    const T = tags[b.id] || {};
    const rand = rng(b.id);
    const h = Math.max(1, b.top - b.base);
    const S = styleFor(b, T, h, rand, palettes[b.id] || null);
    const R = roofs[b.id] || null;
    const built = buildBuilding(THREE, b, S, R, { o, rand, isOpen: openFor(b.id) });
    if (!built) continue;
    partCount += b.parts?.length || 1;
    const ringRel = cleanRing(b.ring).map(([x, y]) => [x - o.x, y - o.y]);
    if (signedArea(ringRel) < 0) ringRel.reverse();
    const B = { id: b.id, S, base: b.base, top: b.top, seed: rand() * 100, roofAxis: roofAxis(ringRel), info: built.info };
    const mat = facadeMaterial(B);
    const m = new THREE.Mesh(built.major.toGeometry(THREE), mat);
    m.castShadow = m.receiveShadow = true;
    m.userData = { building: b, B, tags: T };
    tris += built.major.I.length / 3;
    if (built.minor.count) {
      const d = new THREE.Mesh(built.minor.toGeometry(THREE), mat);
      d.castShadow = d.receiveShadow = true;
      d.raycast = () => {};                 // the massing takes the clicks
      d.userData = { root: m, lod: true };
      m.add(d);
      m.userData.detail = d;
      tris += built.minor.I.length / 3;
    }
    meshes.push(m);
  }
  group.add(...meshes);
  console.info(`buildings: ${meshes.length} meshes, ${(tris / 1e6).toFixed(2)} M triangles, built in ${Math.round(performance.now() - t0)} ms`);
  const baseMat = m => facadeMaterial(m.userData.B);
  const hoverMat = m => facadeMaterial(m.userData.B, { emissive: '#2a2418' });
  const fadeMat = m => facadeMaterial(m.userData.B, { fade: true });
  const setMat = (m, mat) => { m.material = mat; if (m.userData.detail) m.userData.detail.material = mat; };

  // Line of sight: any building standing between the camera and the parcel fades out (relief
  // included), so the site is never hidden while orbiting. Tested against rays to the site centre
  // and its corners. Small relief is hidden beyond LOD_FAR.
  const boxes = meshes.map(m => m.geometry.boundingBox);
  const ring = (await ctx.json('parcel.json')).ring;
  const targets = [[o.x, o.y], ...ring.filter((_, i) => i % 8 === 0)].map(([x, y]) => ctx.toWorld(x, y, ctx.groundAt(x, y) + 2));
  const ray = new THREE.Ray(), hitP = new THREE.Vector3(), lastCam = new THREE.Vector3(Infinity, 0, 0);
  let faded = new Set();
  function tick(camera) {
    if (ctx.sunDir) sunU.value.copy(ctx.sunDir).normalize();
    if (camera.position.distanceToSquared(lastCam) < 0.25) return;
    lastCam.copy(camera.position);
    for (let i = 0; i < meshes.length; i++) {
      const d = meshes[i].userData.detail;
      if (d) d.visible = boxes[i].distanceToPoint(camera.position) < LOD_FAR;
    }
    const now = new Set();
    for (const t of targets) {
      ray.origin.copy(camera.position);
      ray.direction.copy(t).sub(camera.position);
      const dist = ray.direction.length();
      ray.direction.divideScalar(dist);
      for (let i = 0; i < boxes.length; i++)
        if (ray.intersectBox(boxes[i], hitP) && hitP.distanceTo(camera.position) < dist - 1) now.add(meshes[i]);
    }
    // A faded building keeps its shadow but stops taking clicks, so the site behind it is clickable.
    for (const m of faded) if (!now.has(m)) { setMat(m, m === hovered ? hoverMat(m) : baseMat(m)); m.raycast = THREE.Mesh.prototype.raycast; }
    for (const m of now) { setMat(m, fadeMat(m)); m.raycast = () => {}; }
    faded = now;
  }

  let hovered = null;
  const rootOf = o3 => o3.userData.root || o3;
  const unhover = () => { if (hovered && !faded.has(hovered)) setMat(hovered, baseMat(hovered)); hovered = null; };
  return {
    object: group, pickables: meshes, priority: 2, tick, partCount,
    hover(hit) { const m = rootOf(hit.object); if (faded.has(m)) return false; unhover(); hovered = m; setMat(m, hoverMat(m)); return true; },
    unhover,
    select(hit) {
      const m = rootOf(hit.object);
      const { building: b, B, tags: T } = m.userData;
      const h = b.top - b.base;
      const nParts = b.parts?.length || 1;
      const I = B.info;
      const items = Object.entries(I.items).map(([k, n]) => `${n} ${k}`).join(', ');
      const par = I.parapetEdges ? Math.round(100 * I.parapetMeasured / I.parapetEdges) : 0;
      ctx.card.show(`
        <header><h2>${b.name ? esc(b.name) : 'Building'}</h2><div class="bot">${esc(B.S.kind)}${T.year ? ', built ' + T.year : ''}</div>
          <span class="tag">${h.toFixed(0)} m tall</span>${b.levels ? `<span class="tag">${esc(b.levels)} storeys (OSM)</span>` : ''}${T.historic ? '<span class="tag">historic</span>' : ''}</header>
        <section><dl>
          <dt>Height</dt><dd>${h.toFixed(1)} m (${(h / 0.3048).toFixed(0)} ft)</dd>
          <dt>Base</dt><dd>${b.base.toFixed(1)} m NAVD88</dd>
          <dt>Roof</dt><dd>${b.top.toFixed(1)} m NAVD88</dd>
          <dt>Massing</dt><dd>${nParts > 1 ? nParts + ' lidar-measured levels' : 'single block'}</dd>
          <dt>Use</dt><dd>${esc(T.building || b.use || '—')}</dd>
          <dt>On the roof</dt><dd>${items ? esc(items) : 'no structures above the roof in the lidar'}</dd>
          ${B.S.palette ? `<dt>Colours</dt><dd>measured from ${B.S.palette.photos} Wikimedia Commons photos${Object.keys(B.S.palette.sides || {}).length ? ', per facade side' : ''}: ${esc(B.S.palette.note)}</dd>` : ''}
          <dt>Parapet</dt><dd>${par ? `height measured on ${par}% of roof edges` : 'height assumed'}</dd>
        </dl></section>
        <section class="src">Footprint © OpenStreetMap contributors (ODbL), ${esc(b.id)}. Height, massing, parapet heights and rooftop structures (position, size, height): USGS 3DEP lidar 2023; what each structure is, is interpreted. Roof colour: NAIP. Inferred, not recorded: the facade skin${I.inferred.size ? ' and ' + esc([...I.inferred].join(', ')) : ''}, from the building's era, use and height.</section>`,
        hit.point);
      return true;
    },
  };
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Terrain material: NAIP drape at distance, PBR ground materials up close.
//
// Classes (per fragment): street (kerb SDF < 0, with a 0.6 m concrete gutter pan), kerb top (0 to
// 0.15 m behind the kerb line) and kerb face (the vertical faces the mesh gets by snapping to the
// kerb line), sidewalk / generic concrete paving, plaza pavers, off-street asphalt, earth, unseen
// ground under footprints, and walls (steep triangles, per-triangle so the top edge is crisp).
// What is measured vs generated is listed in build_surfaces.py; in short: kerb line from lidar or
// OSM, everything about cracks / stains / panels / gum is generated.
//
// Blend: the material colour is the class albedo, tinted by a heavily low-passed NAIP colour
// (clamped, so photographed shadows only shade it a little); beyond ~60-230 m it fades into the
// NAIP drape itself (luminance compressed per class to real albedos).

export const MAX_CUT = 16;

export function terrainUniforms(THREE, o) {
  const U = {
    uClass: { value: o.cls ? o.cls.texture : o.blank }, uHasClass: { value: o.cls ? 1 : 0 },
    uClassXf: { value: xf(THREE, o.cls ? o.cls.bounds : [0, 0, 1, 1], o.origin) },
    uSA: { value: o.surf ? o.surf.textures.a : o.blank }, uSB: { value: o.surf ? o.surf.textures.b : o.blank },
    uSC: { value: o.surf ? o.surf.textures.c : o.blank }, uSDF: { value: o.surf ? o.surf.textures.sdf : o.blank },
    uHasSurf: { value: o.surf ? 1 : 0 },
    uSurfXf: { value: xf(THREE, o.surf ? o.surf.bounds : [0, 0, 1, 1], o.origin) },
    uSurfTexel: { value: new THREE.Vector2(...(o.surf ? o.surf.texel : [1, 1])) },
    uSdfMax: { value: o.surf ? o.surf.sdfMax : 8 },
    uGAlb: { value: o.gt.albedo }, uGNor: { value: o.gt.normal },
    uTile: { value: o.gt.tiles }, uMean: { value: o.gt.means },
    uGrid: { value: new THREE.Vector2(Math.cos(o.gridRad), Math.sin(o.gridRad)) },
    uCutN: o.cut.n, uCut: o.cut.m, uCutH: o.cut.h,
  };
  return U;
}

// world (x, -z) -> uv over bounds [x0, y0, x1, y1] (site metres); world is origin-centred
function xf(THREE, b, origin) {
  const [b0, b1, b2, b3] = b;
  return new THREE.Vector4(1 / (b2 - b0), 1 / (b3 - b1), (origin.x - b0) / (b2 - b0), (origin.y - b1) / (b3 - b1));
}

export function patchTerrain(shader, U) {
  Object.assign(shader.uniforms, U);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 aWall; varying vec2 vWall; varying vec3 vWPos; varying vec3 vNw;')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvNw = normal; vWall = aWall;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\n' + HEAD)
    .replace('#include <map_fragment>', '#include <map_fragment>\n' + MAIN)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);');
}

const HEAD = /* glsl */`
#define MAX_CUT ${MAX_CUT}
#define L_ASPH 0.0
#define L_CONC 1.0
#define L_PLAZA 2.0
#define L_EARTH 3.0
#define L_WALL 4.0
#define L_CRACK 5.0
varying vec2 vWall; varying vec3 vWPos; varying vec3 vNw;
uniform sampler2D uClass, uSA, uSB, uSC, uSDF;
uniform sampler2DArray uGAlb, uGNor;
uniform float uTile[6]; uniform float uMean[6];
uniform int uHasClass, uHasSurf; uniform vec2 uGrid; uniform vec4 uClassXf, uSurfXf; uniform vec2 uSurfTexel; uniform float uSdfMax;
uniform int uCutN; uniform mat4 uCut[MAX_CUT]; uniform vec3 uCutH[MAX_CUT];
vec3 gN; float gRough;
float lumOf(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 s2l(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return 0.5 * vn(p) + 0.3 * vn(p * 2.03 + 7.1) + 0.2 * vn(p * 4.1 + 3.3); }
// Anti-tiling: a low-frequency noise picks one of 8 random offsets per patch of ~6 tiles and
// cross-fades between neighbours (after I. Quilez, "texture repetition", technique 3).
struct NT { vec2 uv; vec2 a; vec2 b; float f; vec2 dx; vec2 dy; };
NT ntSetup(vec2 uv) {
  NT t; t.uv = uv; float l = vn(uv * 0.17) * 8.0, ia = floor(l);
  t.f = smoothstep(0.3, 0.7, fract(l));
  t.a = sin(vec2(3.0, 7.0) * ia) * 17.13; t.b = sin(vec2(3.0, 7.0) * (ia + 1.0)) * 17.13;
  t.dx = dFdx(uv); t.dy = dFdy(uv); return t; }
vec4 ntA(float layer, NT t) {
  return mix(textureGrad(uGAlb, vec3(t.uv + t.a, layer), t.dx, t.dy), textureGrad(uGAlb, vec3(t.uv + t.b, layer), t.dx, t.dy), t.f); }
vec4 ntN(float layer, NT t) {
  return mix(textureGrad(uGNor, vec3(t.uv + t.a, layer), t.dx, t.dy), textureGrad(uGNor, vec3(t.uv + t.b, layer), t.dx, t.dy), t.f); }
// AA line: 1 inside a band of half-width w around 0, filtered by the pixel footprint fw
// (coverage-limited: when the pixel is wider than the line, the line fades instead of widening)
float band(float d, float w, float fw) { float f = max(fw, 1e-5); return (1.0 - smoothstep(w - f, w + f, abs(d))) * min(1.0, 2.0 * w / f); }
`;

const MAIN = /* glsl */`
vec3 Pw = vWPos;
for (int i = 0; i < MAX_CUT; i++) {            // tunnel portals: no terrain inside the box
  if (i >= uCutN) break;
  vec3 q = (uCut[i] * vec4(Pw, 1.0)).xyz;
  if (all(lessThan(abs(q), uCutH[i]))) discard;
}
vec3 fN = normalize(cross(dFdx(Pw), dFdy(Pw)));
if (dot(fN, cameraPosition - Pw) < 0.0) fN = -fN;
vec3 vN = normalize(vNw);
float dist = distance(cameraPosition, Pw);
float steep = 1.0 - smoothstep(0.64, 0.72, fN.y);       // steeper than ~45 deg: a wall face
vec2 site = vec2(Pw.x, -Pw.z);

// ------------------------------------------------------------ surface classes
vec2 suv = site * uSurfXf.xy + uSurfXf.zw;
float inS = (uHasSurf == 1 && all(greaterThan(suv, vec2(0.001))) && all(lessThan(suv, vec2(0.999)))) ? 1.0 : 0.0;
vec3 sa = texture2D(uSA, suv).rgb, sb = texture2D(uSB, suv).rgb, sc3 = texture2D(uSC, suv).rgb;
float sd = mix(uSdfMax, texture2D(uSDF, suv).r, inS);
vec2 cuv = site * uClassXf.xy + uClassXf.zw;
vec4 cw = uHasClass == 1 ? texture2D(uClass, cuv) : vec4(0.0);
float fwSd = max(fwidth(sd), 1e-3);
float street = inS * (1.0 - smoothstep(-fwSd, fwSd, sd));
float wF = mix(cw.b, sb.r, inS);
float wAo = mix(cw.r, sa.r, inS) * (1.0 - street);                 // off-street asphalt
float wPl = sa.g * inS * (1.0 - street);
float wEa = mix(max(0.0, 1.0 - cw.r - cw.g - cw.b), sa.b, inS) * (1.0 - street);
float wSt = street * (1.0 - wF);
float wCo = max(0.0, 1.0 - wSt - wAo - wPl - wEa - wF);              // concrete: sidewalks, paving
float ang = inS > 0.5 ? sb.b * 1.5707963 : atan(uGrid.y, uGrid.x);
float oilB = sc3.r * inS, wheel = sc3.g * inS, red = sc3.b * inS, wCap = sb.g * inS;
float nearK = inS * (1.0 - step(uSdfMax - 0.6, sd));              // within reach of a kerb
// kerb zones (crisp, AA by the SDF's screen derivative)
float gutter = street * smoothstep(-0.6 - fwSd, -0.6 + fwSd, sd);
float kerbTop = nearK * smoothstep(-fwSd, fwSd, sd) * (1.0 - smoothstep(0.15 - fwSd, 0.15 + fwSd, sd));
// the vertical faces the mesh got by snapping to the kerb line: kerb face, not a retaining wall
float kerbFace = nearK * (1.0 - smoothstep(0.35, 0.6, abs(sd))) * (1.0 - smoothstep(0.93, 0.985, fN.y));
// steep ground inside earth areas (the parcel's terraces and banks) stays soil, not concrete
float wallW = steep * (1.0 - kerbFace) * (1.0 - smoothstep(0.3, 0.8, wEa));

// ------------------------------------------------------------ far colour: the photo, compressed
vec3 photo = diffuseColor.rgb;
float wAsAll = wSt + wAo, wPvAll = wCo + wPl;
{
  float pl0 = max(lumOf(photo), 1e-4);
  float tgt = mix(pl0, clamp(pl0, 0.04, 0.13), wAsAll);
  tgt = mix(tgt, clamp(tgt, 0.08, 0.34), wPvAll);
  photo *= tgt / pl0;
  photo *= mix(1.0, 0.35, wF);
}
// low-passed photo for the tint (about 2-3 m), with the same compression
vec3 tint = texture2D(map, vMapUv, 3.0).rgb;
{
  float tl = max(lumOf(tint), 1e-4);
  float tg = mix(tl, clamp(tl, 0.04, 0.13), wAsAll);
  tg = mix(tg, clamp(tg, 0.08, 0.34), wPvAll);
  tint *= tg / tl;
}
float tintL = max(lumOf(tint), 1e-4);
vec3 tintC = tint / tintL;                                          // photo chroma (lum 1)

// ------------------------------------------------------------ frames and uvs (derivatives here)
vec2 sdir = vec2(cos(ang), sin(ang)), sperp = vec2(-sdir.y, sdir.x);
vec2 gpos = vec2(dot(site, sdir), dot(site, sperp));               // street-aligned metres
vec3 Tg = vec3(sdir.x, 0.0, -sdir.y), Bg = vec3(sperp.x, 0.0, -sperp.y);
// kerb-aligned frame for sidewalks: along the kerb / away from it
vec2 kg = vec2(texture2D(uSDF, suv + vec2(uSurfTexel.x, 0.0)).r - texture2D(uSDF, suv - vec2(uSurfTexel.x, 0.0)).r,
               texture2D(uSDF, suv + vec2(0.0, uSurfTexel.y)).r - texture2D(uSDF, suv - vec2(0.0, uSurfTexel.y)).r);
float useK = (nearK > 0.5 && sd < 6.0 && length(kg) > 1e-5) ? 1.0 : 0.0;
vec2 kn = useK > 0.5 ? normalize(kg) : sperp;                       // away from the street
vec2 ka = vec2(kn.y, -kn.x);                                        // along the kerb
vec2 ppos = useK > 0.5 ? vec2(dot(site, ka), sd - 0.15) : gpos;     // panel coords
vec3 Tk = vec3(ka.x, 0.0, -ka.y), Bk = vec3(kn.x, 0.0, -kn.y);
if (useK < 0.5) { Tk = Tg; Bk = Bg; }
NT tAs = ntSetup(gpos / uTile[0]);
NT tCr = ntSetup(gpos / uTile[5]);
NT tCo = ntSetup(ppos / uTile[1]);
NT tPl = ntSetup(gpos / uTile[2]);
NT tEa = ntSetup(gpos / uTile[3]);
vec2 fwP = fwidth(ppos);
float fwPm = max(fwP.x, fwP.y);

// wall frame (smoothed downhill direction from the mesh; face normal says it IS a wall)
vec3 wd = vec3(vWall.x, 0.0, vWall.y);
vec3 fh = vec3(fN.x, 0.0, fN.z);
wd = length(wd) > 0.5 && dot(wd, fh) > 0.0 ? normalize(wd) : normalize(fh + vec3(1e-4, 0.0, 0.0));
vec3 wt = vec3(-wd.z, 0.0, wd.x);
vec2 wpos = vec2(dot(Pw, wt), Pw.y);
NT tWa = ntSetup(wpos / uTile[4]);
vec2 fwW = fwidth(wpos);

// ------------------------------------------------------------ near materials
float nearMix = 1.0 - smoothstep(60.0, 230.0, dist);
float fine = 1.0 - smoothstep(12.0, 45.0, dist);                    // mm-scale details
vec3 nGround = (dot(vN, fN) < 0.97 && fN.y > 0.9) ? fN : vN;
vec3 accC = vec3(0.0), accN = vec3(0.0); float accR = 0.0, accW = 0.0;

if (nearMix > 0.001) {
  float macro = fbm(site * 0.045) * 0.7 + fbm(site * 0.21) * 0.3;  // metre-scale tone drift

  // ---- street and off-street asphalt
  float wAs = wSt * (1.0 - gutter) + wAo;
  if (wAs > 0.002) {
    vec4 a = ntA(L_ASPH, tAs);
    vec4 an = ntN(L_ASPH, tAs);
    float det = lumOf(s2l(a.rgb)) / uMean[0];
    det = mix(1.0, det, 0.85);
    vec4 ov = ntA(L_CRACK, tCr);
    vec4 on = ntN(L_CRACK, tCr);
    float crk = smoothstep(0.3, 0.62, fbm(site * 0.021 + 5.0));          // some blocks freshly paved, some cracked
    float seal = ov.r * crk, crack = ov.g * mix(0.35, 1.0, fine) * smoothstep(0.15, 0.5, crk + 0.2), ptch = ov.b, stain = ov.a, ravel = on.a;
    // aged LA asphalt: ~0.10-0.14 linear, tinted by the photo
    float L0 = 0.10 * clamp(tintL / 0.10, 0.72, 1.3) * (0.88 + 0.24 * macro);
    vec3 c = L0 * mix(vec3(1.0), tintC, 0.25) * vec3(0.98, 0.99, 1.02) * det;
    c *= 0.9 + 0.2 * ravel;
    float isP = smoothstep(0.03, 0.09, ptch);
    c *= mix(1.0, 0.72 + 0.25 * ptch, isP);                           // patches: newer, darker
    float oil = oilB * smoothstep(0.45, 0.8, stain + 0.15 * macro);
    oil += wSt * smoothstep(-2.7, -1.9, sd) * (1.0 - smoothstep(-1.1, -0.75, sd)) * smoothstep(0.55, 0.85, stain) * 0.7;
    c *= 1.0 - 0.45 * clamp(oil, 0.0, 1.0);
    c *= 1.0 - 0.08 * wheel;
    c = mix(c, vec3(0.032, 0.032, 0.034), seal * 0.9);                 // sealant "tar snakes"
    c *= 1.0 - 0.38 * crack;
    float r = mix(a.a, 0.9, 0.3);
    r = mix(r, 0.45, seal); r = mix(r, 0.6, clamp(oil, 0.0, 1.0)); r -= 0.07 * wheel;
    vec3 n = an.xyz * 2.0 - 1.0; n.xy *= 0.9;
    vec3 n2 = on.xyz * 2.0 - 1.0;
    n = normalize(vec3(n.xy + n2.xy * 0.55, n.z));
    vec3 nw = normalize(Tg * n.x + Bg * n.y + nGround * max(n.z, 0.25));
    accC += wAs * c; accN += wAs * nw; accR += wAs * r; accW += wAs;
  }

  // ---- concrete: gutter pan, kerb top, sidewalks, generic paving
  float wG = wSt * gutter;
  float wC = wCo;
  if (wG + wC > 0.002) {
    vec4 a = ntA(L_CONC, tCo);
    vec4 an = ntN(L_CONC, tCo);
    float det = mix(1.0, lumOf(s2l(a.rgb)) / uMean[1], 0.75);
    // LA sidewalk: light warm grey ~0.30 linear
    float L0 = 0.235 * clamp(tintL / 0.24, 0.8, 1.2) * (0.9 + 0.2 * macro);
    vec3 cc = L0 * mix(vec3(1.0, 0.985, 0.95), tintC, 0.2) * det;
    // scored panels: 5 ft (1.524 m) squares, tooled joints; an expansion joint every 4th
    vec2 pc = floor(ppos / 1.524);
    vec2 pf = ppos - (pc + 0.5) * 1.524;                                 // -0.762..0.762
    vec2 jd = 0.762 - abs(pf);
    float jw = mix(0.005, 0.009, step(3.0, mod(pc.x, 4.0)) * step(0.0, pf.x));
    float joint = max(band(jd.x, jw, fwP.x), band(jd.y, 0.005, fwP.y)) * (1.0 - smoothstep(30.0, 70.0, dist));
    float hp = h12(pc + 17.3);
    float tone = 0.93 + 0.14 * hp;
    float repl = step(0.93, h12(pc + 3.1));                              // a replaced panel: newer, lighter
    tone *= mix(1.0, 1.1, repl);
    // a cracked panel: one wandering crack across it
    float ckd = 0.0;
    if (h12(pc + 5.7) > 0.86) {
      vec2 o = (h22(pc + 9.1) - 0.5) * 0.8;
      float th = h12(pc + 2.3) * 3.1416;
      vec2 cn = vec2(-sin(th), cos(th));
      float dd = dot(pf - o, cn) + 0.012 * sin(dot(pf, vec2(cos(th), sin(th))) * 23.0 + hp * 9.0);
      ckd = band(dd, 0.0025, fwPm) * fine;
    }
    // chewing gum: flattened dark discs, denser near the kerb
    float gum = 0.0;
    {
      vec2 gc = floor(ppos / 0.21);
      float gh = h12(gc + 41.0);
      float dens = mix(0.035, 0.11, 1.0 - smoothstep(1.0, 3.0, sd));
      if (gh < dens) {
        vec2 c0 = (gc + 0.2 + 0.6 * h22(gc + 7.0)) * 0.21;
        float r0 = 0.006 + 0.011 * h12(gc + 1.7);
        gum = (1.0 - smoothstep(r0 - fwPm, r0 + fwPm, length(ppos - c0))) * (1.0 - smoothstep(10.0, 25.0, dist));
      }
    }
    float stainS = smoothstep(0.45, 0.9, fbm(site * 0.33 + 3.0)) * 0.16 + smoothstep(0.6, 0.95, fbm(site * 1.7)) * 0.07;
    vec3 side = cc * tone * (1.0 - stainS);
    side *= 1.0 - 0.55 * joint;
    side *= 1.0 - 0.6 * ckd;
    side = mix(side, vec3(0.055, 0.052, 0.05), gum * 0.85);
    // kerb top: integral concrete kerb, a little paler and smoother, darkened at its outer edge
    float kt = kerbTop;
    vec3 kerbC = cc * 1.08 * (1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.05, sd)));
    float redP = red * (0.35 + 0.6 * smoothstep(0.3, 0.75, fbm(site * 2.0)));
    kerbC = mix(kerbC, vec3(0.19, 0.055, 0.045) * (0.75 + 0.35 * fbm(site * 1.3)), redP);
    side = mix(side, kerbC, kt);
    // gutter pan: smoother trowelled concrete, dirt and grit collect at the kerb
    vec3 gut = cc * 0.86 * (0.62 + 0.38 * smoothstep(-0.02, -0.28, sd));
    gut *= 1.0 - 0.35 * band(sd + 0.6, 0.006, fwSd);                    // joint to the asphalt
    gut *= 1.0 - 0.2 * smoothstep(0.55, 0.85, fbm(site * 2.3));          // leaf litter / grime
    vec3 c = (wG * gut + wC * side) / (wG + wC);
    float r = mix(a.a, 0.85, 0.3);
    r = mix(r, 0.75, kt); r = mix(r, 0.7, redP * kt); r = mix(r, 0.6, gum);
    vec3 n = an.xyz * 2.0 - 1.0;
    n.xy *= mix(0.9, 0.35, wG / (wG + wC + 1e-4));
    vec3 nw = normalize(Tk * n.x + Bk * n.y + nGround * max(n.z, 0.25));
    // rounded kerb nose: tilt towards the street over its first 3 cm
    nw = normalize(nw - vec3(kn.x, 0.0, -kn.y) * 0.6 * kt * (1.0 - smoothstep(0.0, 0.04, sd)));
    float w = wG + wC;
    accC += w * c; accN += w * nw; accR += w * r; accW += w;
  }

  // ---- plaza pavers (OSM pedestrian areas, e.g. California Plaza)
  if (wPl > 0.002) {
    vec4 a = ntA(L_PLAZA, tPl);
    vec4 an = ntN(L_PLAZA, tPl);
    vec3 tc = s2l(a.rgb) / uMean[2];
    float L0 = 0.30 * clamp(tintL / 0.24, 0.75, 1.3) * (0.92 + 0.16 * macro);
    vec3 c = L0 * mix(tc, tintC * lumOf(tc), 0.45);
    vec3 n = an.xyz * 2.0 - 1.0;
    vec3 nw = normalize(Tg * n.x + Bg * n.y + nGround * max(n.z, 0.25));
    accC += wPl * c; accN += wPl * nw; accR += wPl * mix(a.a, 0.7, 0.3); accW += wPl;
  }

  // ---- earth / planting (the parcel's dry grass is the groundcover layer; this is the soil)
  if (wEa > 0.002) {
    vec4 a = ntA(L_EARTH, tEa);
    vec4 an = ntN(L_EARTH, tEa);
    float det = clamp(lumOf(s2l(a.rgb)) / uMean[3], 0.35, 1.8);
    vec3 c = tint * mix(1.0, det, 0.8) * (0.9 + 0.2 * macro);
    vec3 n = an.xyz * 2.0 - 1.0;
    vec3 nw = normalize(Tg * n.x + Bg * n.y + nGround * max(n.z, 0.25));
    accC += wEa * c; accN += wEa * nw; accR += wEa * 0.96; accW += wEa;
  }

  // ---- unseen ground in a footprint
  if (wF > 0.002) {
    accC += wF * tint * 0.35; accN += wF * nGround; accR += wF * 0.95; accW += wF;
  }
}

// coping on the top edge of walls (flat ground right at a lidar drop): pale smooth concrete
vec3 nearC = accW > 1e-4 ? accC / accW : photo;
vec3 nearN = accW > 1e-4 ? normalize(accN) : nGround;
float nearR = accW > 1e-4 ? accR / accW : 0.95;
float capW = wCap * (1.0 - steep) * nearMix;
nearC = mix(nearC, vec3(0.31, 0.305, 0.29) * (0.9 + 0.2 * fbm(site * 0.8)), capW * 0.85);
nearR = mix(nearR, 0.8, capW);

vec3 gCol = mix(photo, nearC, nearMix);
vec3 nG = normalize(mix(nGround, nearN, nearMix));
gRough = mix(0.95, nearR, nearMix);

// ------------------------------------------------------------ kerb face (vertical, 12-30 cm)
if (kerbFace > 0.001) {
  float kl = 0.24 * clamp(tintL / 0.24, 0.8, 1.2);
  vec3 kc = vec3(kl) * vec3(1.0, 0.985, 0.96) * (0.92 + 0.16 * vn(vec2(dot(site, ka) * 2.0, Pw.y * 9.0)));
  kc = mix(kc, vec3(0.15, 0.05, 0.042) * (0.8 + 0.4 * vn(vec2(dot(site, ka) * 1.7, Pw.y * 5.0))), red * (0.35 + 0.55 * smoothstep(0.3, 0.75, fbm(site * 2.0))));
  gCol = mix(gCol, kc, kerbFace);
  nG = normalize(mix(nG, fN, kerbFace));
  gRough = mix(gRough, 0.8, kerbFace);
}

// ------------------------------------------------------------ walls: cast concrete, along the wall
vec3 nWall = nG;
if (wallW > 0.001) {
  vec4 a = ntA(L_WALL, tWa);
  vec4 an = ntN(L_WALL, tWa);
  vec3 conc = s2l(a.rgb) / uMean[4];
  conc = mix(vec3(lumOf(conc)), conc, 0.45) * vec3(0.97, 0.975, 1.0) * 0.20;     // ~0.2 albedo, weathered
  float wu = wpos.x, wy = wpos.y;
  // form panels: 2.44 x 1.22 m plywood, seams; snap-tie holes on a 0.61 m grid (generated)
  float seamV = band(fract(wu / 2.44 + 0.5) - 0.5, 0.004 / 2.44, fwW.x / 2.44);
  float seamH = band(fract(wy / 1.22 + 0.5) - 0.5, 0.004 / 1.22, fwW.y / 1.22);
  vec2 tc = floor(wpos / 0.61);
  vec2 tf = wpos - (tc + 0.5) * 0.61;
  float tie = band(length(tf), 0.011, max(fwW.x, fwW.y));
  // efflorescence below some ties; water streaks from the top; overall staining
  float eff = step(0.72, h12(tc + 3.3)) * (1.0 - smoothstep(0.0, 0.012 + 0.01 * h12(tc), abs(tf.x)))
            * smoothstep(-0.3, -0.015, tf.y) * step(tf.y, -0.012);
  float streak = vn(vec2(wu * 2.6, wy * 0.12)) * smoothstep(0.5, 0.9, vn(vec2(wu * 0.45, 3.0)));
  conc *= (1.0 - 0.3 * streak) * (0.9 + 0.2 * vn(vec2(wu, wy) * 0.35));
  conc *= 1.0 - 0.35 * max(seamV, seamH) * fine;
  conc = mix(conc, vec3(0.42, 0.42, 0.40), eff * 0.6 * fine);
  conc *= 1.0 - 0.75 * tie * fine;
  conc *= mix(1.0, 0.3, wF);
  gCol = mix(gCol, conc, wallW);
  vec3 nm = an.xyz * 2.0 - 1.0;
  nm.xy *= 1.0 - smoothstep(40.0, 160.0, dist);
  nm.xy += tf / 0.011 * tie * 0.6 * fine;                              // dimple
  float fy = clamp(fN.y, 0.0, 0.5);
  vec3 wn = normalize(wd * sqrt(1.0 - fy * fy) + vec3(0.0, fy, 0.0));
  nWall = normalize(wt * nm.x + vec3(0.0, 1.0, 0.0) * nm.y + wn * max(nm.z, 0.2));
  gRough = mix(gRough, mix(a.a, 0.9, 0.4), wallW);
}
diffuseColor.rgb = gCol;
gN = normalize(mix(nG, nWall, wallW));
`;

// type "angelsflight": Angels Flight, the 2 ft 6 in funicular between Hill St and California Plaza on the
// north-east edge of Angels Knoll. Built from data/angels_flight.json (_build/build_angels_flight.py).
//
// MEASURED (2023 USGS 3DEP B23 lidar + OpenStreetMap, see the build script):
//   track axis (OSM ways 27254600 / 460638691 / 322957619 / 454612615 / 460638690, straight to +-0.35 m);
//   deck line z = 88.40 + 0.3447 s (RMS 0.08 m): 34.5 % / 19.0 deg, rise 29.5 m (96.7 ft) over 85.5 m plan,
//   90.4 m (297 ft) along the slope; the two cars' positions, width (~2.0 m roof), roof height (2.8 m above the
//   rails) and length (~8.5 m plan), caught passing in the loop by the lidar flight; the passing-loop branch
//   offset (+-0.92 m); the upper station house footprint (6.6 x 5.3 m), its north wing and roof heights; the
//   Hill St arch position, width (4.2 m) and top (5.9 m above the sidewalk); the public stair's profile.
// FROM SOURCES / PHOTOS (modelled):
//   * NTSB RAR-03/03 (2003) p.1, 10: "298 feet long on an approximately 33-percent grade", "single track at the
//     top and bottom with offset passing sidings midway", "standard steel rails attached to concrete ties, all
//     supported on an elevated framework from 10 to 20 feet above the ground"; 6 ft cable drums in the upper
//     station house. NTSB RAB-14/02 (2014): third rail beside the guideway feeding the car track brakes.
//   * NRHP nomination 00001168 (2000) as summarised by historic-structures.com: 30 in gauge; concrete ties
//     "textured to recall the wooden ties"; concrete trestles; seven decorative metal hoops (1910) over the
//     track; cars of wood frame and siding, "slightly barrel-arched wood frame roofs clad in canvas", seven bays
//     plus an open-air eighth bay at the upper (west) end, slatted seats either side of a centre aisle, orange
//     and black scheme; station house Beaux-Arts with Tuscan columns, Doric frieze with round medallions, a
//     3'6" open loading porch with a flattened arch lined with bulbs, gable roof N-S hidden by parapets; Hill St
//     arch: Tuscan columns, Doric entablature, parapet panels (lettering NOT modelled: blank panels).
//   * Wikipedia "Angels Flight" / LAPL blog: opened 31 Dec 1901 at 3rd & Hill; closed 18 May 1969; reopened
//     24 Feb 1996 half a block south; 2001 collision; 2013 derailment and shutdown; reopened 31 Aug 2017;
//     cars Sinai and Olivet, 16 seats each.
//   * Photographs: project Media/04_Fenced_2013-present 60, 61, 65, 66 and the Wikimedia Commons set in
//     data/assets/angels_flight/refs (licences in refs/sources.json). The rails follow photo 60: a THREE-RAIL
//     layout at both ends (two outer rails + a shared centre rail), the centre rail splitting into two at the
//     loop; galvanised steel walkway-stair on the north side (2017); concrete public stair on the south side.
// Which car is Sinai and which Olivet is not established from the sources, so the card names both.
// No lettering anywhere: the arch and station parapet panels and the cars' roof boards are blank.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, box, cyl, strut, merge } from './furniture.js';

// colours sampled from the photos (sunlit, then lifted to albedo)
const C = {
  arch: '#d6531c',       // Hill St arch / station: deep vermilion-orange
  car: '#ec8848',        // car body orange (a touch lighter / yellower than the arch)
  hoop: '#d98a62',       // salmon-orange painted pipe hoops
  blk: '#1d1d20',        // black trim (car frames, cornices, plinths)
  cream: '#d8d3c6',      // canvas roof
  board: '#ece6d6',      // blank roof board
  wood: '#8c5a33',       // varnished slats and floors
  tie: '#5e4a40',        // brown concrete ties
  conc: '#b7b2a8',       // trestle concrete
  stair: '#c9c6bd',      // stair concrete / walls
  galv: '#9ea5a8',       // galvanised walkway
  rail: '#5d544c',       // rail steel, rusty brown
  brass: '#b08d3c',
  roof: '#5a4a42',
  dark: '#14110f',       // doorway voids
};

export async function load(ctx, spec) {
  const D = await ctx.json(spec.file || 'angels_flight.json');
  const [Ax, Ay] = D.axis.A, [ux, uy] = D.axis.u, [nx, ny] = D.axis.n;
  const G = D.deck.grade, z0 = D.deck.z0, S_TOP = D.deck.s_top;
  const site = (s, t) => [Ax + ux * s + nx * t, Ay + uy * s + ny * t];
  // track-local frame: X = s (horizontal, uphill), Y = z - z0, Z = -t (north positive)
  const gY = (s, t) => ctx.groundAt(...site(s, t)) - z0;
  const dY = s => G * s;                                   // top of rail

  const root = new THREE.Group(); root.name = 'angels-flight';
  ctx.toWorld(Ax, Ay, z0, root.position); root.rotation.y = Math.atan2(uy, ux);

  // ---------------------------------------------------------------- materials
  const tex = await new THREE.TextureLoader().loadAsync(ctx.DATA + 'assets/concrete_wall_008_diff_1k.jpg').catch(() => null);
  if (tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; }
  const mats = {
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.0 }),
    conc: detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 }), tex, 0.45, 0.55),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: '#253238', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.34, depthWrite: false }),
    bulb: new THREE.MeshBasicMaterial({ color: '#fff2d2' }),
    mesh: new THREE.MeshStandardMaterial({ color: '#18181a', roughness: 0.5, metalness: 0.4, alphaMap: gridTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
  };
  mats.mesh.alphaMap.wrapS = mats.mesh.alphaMap.wrapT = THREE.RepeatWrapping;
  mats.mesh.alphaMap.repeat.set(3, 3);

  const pickables = [];
  // A component collects parts per material and becomes meshes with one card.
  const comp = () => ({ paint: [], conc: [], metal: [], glass: [], bulb: [], mesh: [] });
  const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const shear = new THREE.Matrix4().set(1, 0, 0, 0, G, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);   // y += G x
  const xform = (list, M) => { for (const p of list) p.m.premultiply(M); return list; };
  function build(cp, card, anchor) {
    const g = new THREE.Group();
    for (const [k, list] of Object.entries(cp)) {
      if (!list.length) continue;
      let geo;
      if (k === 'mesh') geo = mergeGeometries(list.map(p => p.g.clone().applyMatrix4(p.m)));
      else geo = merge(list);
      const m = new THREE.Mesh(geo, mats[k]);
      m.castShadow = k !== 'glass' && k !== 'bulb'; m.receiveShadow = k !== 'bulb';
      m.userData.card = { ...card, anchor };
      g.add(m); pickables.push(m);
    }
    root.add(g);
    return g;
  }
  const L = (s, t, dz = 0) => [s, dY(s) + dz, -t];            // a point on the track, dz above the rail plane

  // ---------------------------------------------------------------- track layout (photo 60 + lidar)
  const HALF = 0.381, LOOP = 0.92;                           // half gauge; branch centre offset (lidar)
  const sA = 24.0, sB = 31.0, sC = 55.0, sD = 62.0;          // loop: diverge, full, start merging, merged
  const ss = x => x * x * (3 - 2 * x);
  const f = s => s <= sA || s >= sD ? 0 : s < sB ? ss((s - sA) / (sB - sA)) : s > sC ? ss((sD - s) / (sD - sC)) : 1;
  const carT = (s, side) => side * (HALF + (LOOP - HALF) * f(s));      // side +1 south, -1 north
  // rail offsets t(s): outer rails at +-2*HALF in the end sections, one shared centre rail that splits into
  // two inner rails through the loop (each car keeps to its own side: north car t<0, south car t>0)
  const D2 = LOOP - HALF;
  const rails = [[s => -2 * HALF - D2 * f(s), 0, 1e9],     // north outer
                 [s => -D2 * f(s), 0, 1e9],                 // north inner = the centre rail outside the loop
                 [s => +D2 * f(s), sA, sD],                 // south inner, only inside the loop
                 [s => 2 * HALF + D2 * f(s), 0, 1e9]];      // south outer
  const S_END = Math.min(S_TOP, D.upper_station.s[0] + 1.1);   // rails stop inside the station porch

  // ================================================================= TRACK + STRUCTURE
  const trk = comp();
  const sampS = []; for (let s = 0.2; s < S_END; s += (s > sA - 1 && s < sD + 1 ? 0.5 : 1.5)) sampS.push(s); sampS.push(S_END);
  for (const [r, lo, hi] of rails) for (let k = 0; k < sampS.length - 1; k++) {
    const a = sampS[k], b = sampS[k + 1];
    if (a >= lo - 1e-6 && b <= hi + 1e-6) trk.metal.push(strut(L(a, r(a), -0.06), L(b, r(b), -0.06), [0.12, 0.065], C.rail));
  }
  // haul cables (one per car, in the middle of its gauge) and the track-brake power rail beside each
  for (const side of [-1, 1]) for (let k = 0; k < sampS.length - 1; k++) {
    const a = sampS[k], b = sampS[k + 1];
    trk.metal.push(strut(L(a, carT(a, side), -0.1), L(b, carT(b, side), -0.1), 0.024, '#3d3b39'));
    trk.metal.push(strut(L(a, carT(a, side) + 0.2 * side, -0.1), L(b, carT(b, side) + 0.2 * side, -0.1), [0.05, 0.03], '#4a4744'));
  }
  // concrete ties, 0.5 m pitch along the slope; every other one runs long on the south (photos 60, Standseilbahn)
  const th = Math.atan(G), pitch = 0.5 / Math.sqrt(1 + G * G);
  let k = 0;
  for (let s = 0.3; s < S_TOP - 0.1; s += pitch, k++) {
    const lo = -1.45, hi = k % 2 ? 1.75 : 1.5, mid = (lo + hi) / 2;
    trk.conc.push(box(0.22, 0.16, hi - lo, C.tie, L(s, mid, -0.2), [0, 0, th]));
  }
  // thin concrete deck slab between the beams (shows pale between the ties, photo 60)
  trk.conc.push(strut(L(0.0, 0, -0.33), L(S_TOP, 0, -0.33), [0.1, 2.5], '#a7a39b'));
  // two longitudinal edge beams under the tie ends, concrete
  const BEAM_T = 1.12, BEAM_H = 0.85;
  for (const t of [-BEAM_T, BEAM_T]) trk.conc.push(strut(L(0.0, t, -0.28 - BEAM_H / 2), L(S_TOP, t, -0.28 - BEAM_H / 2), [BEAM_H, 0.34], C.conc));
  // bents every ~6.2 m: two splayed concrete legs, cap beam, steel X bracing between bents (photo 65)
  const bentS = []; for (let s = 6.5; s < 83; s += 6.2) bentS.push(s);
  const capTop = s => dY(s) - 0.28 - BEAM_H;
  for (const s of bentS) {
    const top = capTop(s) - 0.02;
    const g1 = Math.min(gY(s, -1.3), gY(s, 1.3));
    if (top - g1 < 0.6) continue;
    trk.conc.push(box(0.5, 0.55, 4.05, C.conc, [s, top - 0.275, -(-0.47)], [0, 0, 0]));   // cap beam t -2.5..+1.55
    for (const t of [-1.12, 1.12]) {
      const gb = gY(s, t * 1.25) - 0.3;
      trk.conc.push(strut([s, top - 0.5, -t], [s, gb, -t * 1.25], [0.42, 0.42], C.conc));
      trk.conc.push(box(1.0, 0.3, 1.0, C.conc, [s, gb + 0.1, -t * 1.25]));                  // footing
    }
    // transverse X brace in the bent plane
    const gm = Math.max(gY(s, -1.12), gY(s, 1.12)) + 0.3;
    if (top - 0.6 - gm > 1.5) {
      trk.metal.push(strut([s, top - 0.6, 1.1], [s, gm, -1.25], 0.035, '#2a2b2d'));
      trk.metal.push(strut([s, top - 0.6, -1.1], [s, gm, 1.25], 0.035, '#2a2b2d'));
    }
  }
  for (let i = 0; i < bentS.length - 1; i++) for (const t of [-1.2, 1.2]) {
    const a = bentS[i], b = bentS[i + 1];
    const ta = capTop(a) - 0.6, tb = capTop(b) - 0.6, ga = gY(a, t) + 0.5, gb = gY(b, t) + 0.5;
    if (ta - ga < 1.5 || tb - gb < 1.5) continue;
    trk.metal.push(strut([a, ta, -t * 1.03], [b, gb, -t * 1.03], 0.035, '#2a2b2d'));
    trk.metal.push(strut([a, ga, -t * 1.03], [b, tb, -t * 1.03], 0.035, '#2a2b2d'));
  }
  // where the deck is low (the first metres above Hill St) a solid concrete plinth instead of bents
  for (let s = 0; s < 12; s += 1) {
    const top = dY(s + 0.5) - 0.3, g = Math.min(gY(s + 0.5, -1.3), gY(s + 0.5, 1.3)) - 0.3;
    if (top - g < 2.2 && top - g > 0.05) trk.conc.push(box(1.0, top - g, 2.7, C.conc, [s + 0.5, (top + g) / 2, 0]));
  }
  // north walkway-stair: galvanised grating treads on two stringers, outer handrail (2017; photo 60)
  const W0 = -1.55, W1 = -2.35, Wm = (W0 + W1) / 2, RISE = 0.18, RUN = RISE / G;
  for (let s = 0.4; s < 83.5; s += RUN) trk.paint.push(box(RUN + 0.02, 0.04, W0 - W1, C.galv, [s + RUN / 2, dY(s) + 0.03, -Wm]));
  for (const t of [W0 - 0.03, W1 + 0.03]) trk.paint.push(strut(L(0.3, t, -0.2), L(83.6, t, -0.2), [0.3, 0.04], C.galv));
  for (let s = 0.8; s < 83.5; s += 1.9) trk.paint.push(box(0.05, 1.07, 0.05, C.galv, [s, dY(s) + 0.55, -(W1 + 0.04)]));
  for (const h of [1.07, 0.55]) trk.paint.push(strut(L(0.8, W1 + 0.04, h), L(83.3, W1 + 0.04, h), 0.045, C.galv));
  // seven decorative pipe hoops (1910) over the track, plumb, legs on the tie ends / walkway edge
  const hoopPts = [];
  const HR = 1.62, HLEG = 3.55;
  for (let i = 0; i <= 8; i++) hoopPts.push(new THREE.Vector3(0, HLEG * i / 8, HR));
  for (let i = 1; i < 24; i++) { const a = Math.PI * i / 24; hoopPts.push(new THREE.Vector3(0, HLEG + Math.sin(a) * HR, Math.cos(a) * HR)); }
  for (let i = 8; i >= 0; i--) hoopPts.push(new THREE.Vector3(0, HLEG * i / 8, -HR));
  const hoopGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hoopPts, false, 'catmullrom', 0.02), 80, 0.045, 7, false);
  const hoops = comp();
  for (let i = 0; i < 7; i++) {
    const s = 7 + i * 11.6, y = dY(s) - 0.15;
    hoops.paint.push(part(hoopGeo, C.hoop, [s, y, 0.05]));
    for (const z of [HR, -HR]) {
      hoops.paint.push(cyl(0.07, 0.07, 0.12, C.hoop, [s, y + 1.2, z + 0.05], [0, 0, 0], 10), cyl(0.07, 0.07, 0.12, C.hoop, [s, y + 2.6, z + 0.05], [0, 0, 0], 10));
      hoops.paint.push(box(0.22, 0.05, 0.22, C.hoop, [s, y + 0.02, z + 0.05]));
    }
    // scroll finial and a hanging bulb
    const ty = y + HLEG + HR;
    for (const sgn of [-1, 1]) hoops.paint.push(part(new THREE.TorusGeometry(0.11, 0.018, 5, 14, Math.PI * 1.5), C.hoop, [s, ty + 0.11, 0.05 + sgn * 0.13], [0, Math.PI / 2, sgn > 0 ? 0 : Math.PI]));
    hoops.paint.push(cyl(0.012, 0.012, 0.35, C.blk, [s, ty - 0.2, 0.05], [0, 0, 0], 4));
    hoops.bulb.push(part(new THREE.SphereGeometry(0.06, 8, 6), C.board, [s, ty - 0.42, 0.05]));
  }

  const trackCard = {
    title: 'Angels Flight funicular',
    sub: 'Opened 1901 at 3rd & Hill; rebuilt here 1996; reopened 2017',
    html: `<section><h3>The line</h3>Two counterbalanced cars, <i>Sinai</i> and <i>Olivet</i> (16 seats each), on a
      2 ft 6 in (762 mm) gauge three-rail track with a passing loop midway. Published: 298 ft (91 m), about 33 %.
      Measured here (2023 lidar): rise ${D.deck.rise.toFixed(1)} m (${(D.deck.rise * 3.2808).toFixed(0)} ft), grade
      ${(G * 100).toFixed(1)} % (${(Math.atan(G) * 180 / Math.PI).toFixed(1)}&deg;), ${D.deck.length_slope.toFixed(1)} m
      along the slope, top of rail ${z0.toFixed(1)} m &rarr; ${D.deck.z_top.toFixed(1)} m NAVD88.</section>
      <section><h3>History</h3>Opened 31 Dec 1901 beside the 3rd St tunnel; arch and station house 1908-10; closed
      18 May 1969 for the Bunker Hill redevelopment; rebuilt half a block south, reopened 24 Feb 1996; closed after
      the 2001 collision and again after the 2013 derailment; reopened 31 Aug 2017.</section>`,
    note: 'Measured: track line (OSM), deck slope and heights, car positions and size, station and arch footprints (USGS 3DEP 2023 lidar). Modelled from photographs and the NRHP/NTSB descriptions: rails, ties, trestle bents, hoops, walkway, all detail.',
  };
  build(trk, trackCard, ctx.toWorld(...site(60, 0), z0 + G * 60 + 4));
  build(hoops, trackCard, ctx.toWorld(...site(60, 0), z0 + G * 60 + 4));

  // ================================================================= CARS
  // Built in a car frame (X along the track, Y up, Z across) on the rail line through the car centre, then
  // SHEARED (y += G x) so verticals stay plumb and the floor/roof lines follow the slope, as on the real cars.
  // Floors, benches and wheels are added unsheared (horizontal). Open bay at the upper (+X) end.
  function car(sc, side) {
    const cp = comp(), sh = { paint: [], glass: [], mesh: [] };
    const HL = 4.1, hw = 0.95, BAY = 2 * HL / 8, xOpen = HL - BAY;
    const sideBox = (x, y, len, h, col, d = 0.05, out = 0) => { for (const sg of [-1, 1]) sh.paint.push(box(len, h, d, col, [x, y, sg * (hw - d / 2 + out)])); };
    // chassis skirt, lower panels framed in black, belt rail
    sh.paint.push(box(2 * HL, 0.35, 1.8, C.blk, [0, 0.43, 0]));
    sideBox((xOpen - HL) / 2, 0.9, xOpen + HL, 0.6, C.car, 0.05);
    for (const y of [0.63, 1.17]) sideBox((xOpen - HL) / 2, y, xOpen + HL, 0.06, C.blk, 0.05, 0.015);
    sideBox((xOpen - HL) / 2, 1.26, xOpen + HL, 0.12, C.blk, 0.05, 0.02);
    // window zone: per bay orange frame + glass; black posts at the bay lines
    for (let i = 0; i < 8; i++) {
      const x0 = -HL + i * BAY, xc = x0 + BAY / 2;
      sideBox(x0, 1.9, 0.07, 1.16, C.blk, 0.06, 0.01);
      sideBox(x0, 0.9, 0.06, 0.6, C.blk, 0.05, 0.016);
      if (i === 7) break;
      sideBox(xc, 1.37, BAY - 0.07, 0.1, C.car, 0.045);
      sideBox(xc, 2.35, BAY - 0.07, 0.26, C.car, 0.045);
      sideBox(x0 + 0.075, 1.85, 0.08, 0.76, C.car, 0.045); sideBox(x0 + BAY - 0.075, 1.85, 0.08, 0.76, C.car, 0.045);
      // a small black chamfer line under the header, as on the cars' pointed transoms
      sideBox(xc, 2.2, BAY - 0.2, 0.03, C.blk, 0.05, 0.005);
      for (const sg of [-1, 1]) sh.glass.push(box(BAY - 0.22, 0.76, 0.01, '#000', [xc, 1.85, sg * (hw - 0.03)]));
    }
    sh.paint.push(box(2 * HL - 0.02, 0.05, 1.86, C.car, [0, 2.46, 0]));      // ceiling under the roof
    sh.paint.push(box(2 * HL + 0.3, 0.1, 2.02, C.blk, [0, 2.53, 0]));       // eave / fascia
    // corner posts, upper end posts
    for (const x of [-HL, HL]) for (const z of [-hw, hw]) sh.paint.push(box(0.08, 2.3, 0.08, C.blk, [x, 1.4, z]));
    // closed lower end: panel, belt, two windows and a glazed door
    sh.paint.push(box(0.05, 0.6, 1.9, C.car, [-HL, 0.9, 0]), box(0.06, 0.12, 1.94, C.blk, [-HL - 0.01, 1.26, 0]),
      box(0.05, 0.26, 1.9, C.car, [-HL, 2.35, 0]), box(0.05, 0.1, 1.9, C.car, [-HL, 1.37, 0]));
    for (const z of [-0.36, 0.36]) sh.paint.push(box(0.07, 0.86, 0.07, C.blk, [-HL - 0.005, 1.85, z]));
    for (const [z, w] of [[-0.66, 0.5], [0, 0.6], [0.66, 0.5]]) sh.glass.push(box(0.01, 0.76, w, '#000', [-HL - 0.02, 1.85, z]));
    // partition between the last closed bay and the open bay: lower panel + glazed door
    sh.paint.push(box(0.05, 0.6, 1.9, C.car, [xOpen, 0.9, 0]), box(0.05, 0.3, 1.9, C.car, [xOpen, 2.33, 0]));
    for (const z of [-0.7, 0.7]) sh.paint.push(box(0.05, 0.86, 0.5, C.car, [xOpen, 1.75, z]));
    sh.glass.push(box(0.01, 0.86, 0.9, '#000', [xOpen, 1.75, 0]));
    // open bay: black frame, wire-mesh side panels and end gate (alpha-tested grid)
    for (const sg of [-1, 1]) {
      sh.paint.push(box(BAY, 0.05, 0.06, C.blk, [xOpen + BAY / 2, 1.56, sg * (hw - 0.03)]));
      sh.mesh.push(part(new THREE.PlaneGeometry(BAY - 0.08, 0.92), '#000', [xOpen + BAY / 2, 1.1, sg * (hw - 0.03)]));
    }
    sh.paint.push(box(0.06, 0.05, 1.9, C.blk, [HL, 1.06, 0]));
    sh.mesh.push(part(new THREE.PlaneGeometry(1.8, 0.42), '#000', [HL, 0.84, 0], [0, Math.PI / 2, 0]));
    // roof: canvas barrel (crown 2.80, the lidar's 2.8 m) over the whole car with a short overhang
    const rs = new THREE.Shape();
    rs.moveTo(-1.02, 2.58); rs.lineTo(1.02, 2.58); rs.lineTo(1.02, 2.63); rs.quadraticCurveTo(0, 2.97, -1.02, 2.63); rs.closePath();
    const rg = new THREE.ExtrudeGeometry(rs, { depth: 2 * HL + 0.3, bevelEnabled: false, curveSegments: 10 });
    rg.rotateY(Math.PI / 2); rg.translate(-HL - 0.15, 0, 0);
    sh.paint.push(part(rg, C.cream));
    xform(sh.paint, shear); xform(sh.glass, shear); xform(sh.mesh, shear);
    cp.paint.push(...sh.paint); cp.glass.push(...sh.glass); cp.mesh.push(...sh.mesh);
    // unsheared: stepped horizontal floors, benches, roof board, grab poles, wheels
    for (let i = 0; i < 8; i++) {
      const x0 = -HL + i * BAY, x1 = x0 + BAY, yf = 0.62 + G * x1;
      cp.paint.push(box(BAY, 0.5, 1.84, C.wood, [x0 + BAY / 2, yf - 0.25, 0]));
      if (i === 7) { cp.paint.push(box(0.3, 0.05, 1.4, C.blk, [HL + 0.15, yf - 0.32, 0])); continue; }
      for (const sg of [-1, 1]) {
        const zc = sg * 0.6;
        cp.paint.push(box(0.42, 0.05, 0.6, C.wood, [x1 - 0.32, yf + 0.44, zc]),
          box(0.05, 0.5, 0.6, C.wood, [x1 - 0.1, yf + 0.7, zc]),
          box(0.05, 0.44, 0.05, C.blk, [x1 - 0.45, yf + 0.22, zc]));
      }
    }
    const bx = HL - 0.55, by = 2.8 + G * bx;
    cp.paint.push(box(0.05, 0.4, 1.4, C.blk, [bx, by + 0.3, 0]),
      box(0.012, 0.32, 1.32, C.board, [bx - 0.03, by + 0.3, 0]), box(0.012, 0.32, 1.32, C.board, [bx + 0.03, by + 0.3, 0]),
      box(0.04, 0.12, 0.04, C.blk, [bx, by + 0.03, -0.6]), box(0.04, 0.12, 0.04, C.blk, [bx, by + 0.03, 0.6]));
    for (const z of [-0.45, 0.45]) { const x = HL - 0.25, yb = 0.62 + G * HL; cp.metal.push(cyl(0.02, 0.02, 2.4 + G * 0 - 0.62 - 0.05, C.brass, [x, yb + (2.46 + G * x - yb) / 2 + 0.0, z], [0, 0, 0], 8)); }
    for (const x of [-2.9, 2.9]) {
      for (const z of [-HALF, HALF]) cp.metal.push(cyl(0.25, 0.25, 0.08, '#2c2a28', [x, G * x + 0.25, z], [Math.PI / 2, 0, 0], 16));
      cp.metal.push(cyl(0.05, 0.05, 0.9, '#2c2a28', [x, G * x + 0.25, 0], [Math.PI / 2, 0, 0], 8));
    }
    const tc = carT(sc, side);
    for (const k of Object.keys(cp)) xform(cp[k], T(sc, dY(sc), -tc));
    return cp;
  }
  // Positions as the 2023 lidar caught them, passing in the loop (roof returns): north-branch car
  // s ~34.5-43.5, south-branch car s ~40.0-48.5. Using the measured snapshot avoids inventing a timetable
  // position and shows the passing loop, the railway's signature moment.
  const cl = D.cars_lidar;
  const cN = (cl[0].s[0] + cl[0].s[1]) / 2, cS = (cl[1].s[0] + cl[1].s[1]) / 2;
  const carCard = (which) => ({
    title: 'Angels Flight car (Sinai / Olivet)',
    sub: `${which} car of the pair, as the 2023 lidar caught it`,
    html: `<section><h3>The cars</h3>Wood-framed and wood-sided, orange and black scheme of the 1930s-60s, barrel
      canvas roof; seven glazed bays with stepped floors and slatted seats either side of a centre aisle, plus an
      open-air bay with gates at the upper end; 16 seats. About 8.5 m long, 2.0 m wide, roof 2.8 m above the rails
      (lidar). Built 1901, rebuilt 1905; restored for 1996 and 2017.</section>`,
    note: 'Measured: position on the track, length, width, roof height. Modelled from photographs: panels, windows, roof board (blank), mesh gates, seats, wheels. Which car is Sinai and which Olivet was not established.',
  });
  for (const [sc, side, w] of [[cN, -1, 'North-branch (descending or ascending)'], [cS, 1, 'South-branch']]) {
    const cp = car(sc, side);
    build(cp, carCard(w.split(' ')[0]), ctx.toWorld(...site(sc, carT(sc, side)), z0 + dY(sc) + 3.5));
  }

  // ================================================================= HILL ST ARCH (c.1910)
  {
    const A = D.arch, sa = (A.s[0] + A.s[1]) / 2, ta = (A.t[0] + A.t[1]) / 2, ya = A.z_sidewalk - z0;
    const cp = comp(), P = cp.paint;
    const CX = 1.42, DEP = 1.1;
    for (const z of [-CX, CX]) {
      P.push(box(0.78, 0.42, 0.78, C.blk, [0, 0.21, z]), box(0.7, 0.08, 0.7, C.blk, [0, 0.46, z]));
      P.push(part(lathe([[0.31, 0], [0.3, 0.6], [0.27, 2.0]]), C.arch, [0, 0.5, z], [0, 0, 0], [0.82, 1, 1]));
      P.push(cyl(0.29, 0.29, 0.07, C.blk, [0, 2.48, z], [0, 0, 0], 16), part(new THREE.TorusGeometry(0.28, 0.06, 6, 16), C.arch, [0, 2.56, z], [Math.PI / 2, 0, 0], [0.85, 1, 1]),
        box(0.72, 0.1, 0.72, C.blk, [0, 2.65, z]));
      // pier behind each column carrying the arch ring
      P.push(box(0.5, 2.7, 0.5, C.arch, [0.42, 1.35 + 0.0, z * 1.02]));
    }
    // spandrel with the round arch (springing 2.68, radius 1.12) and the black ring with bulbs
    const sp = new THREE.Shape();
    sp.moveTo(-1.12, 2.7); sp.lineTo(-1.12, 3.85); sp.lineTo(1.12, 3.85); sp.lineTo(1.12, 2.7); sp.absarc(0, 2.7, 1.12, 0, Math.PI, false);
    P.push(part(extrudeX(sp, 0.42), C.arch, [0.0, 0, 0]));
    const ring = new THREE.Shape();
    ring.moveTo(1.12, 2.7); ring.absarc(0, 2.7, 1.12, 0, Math.PI, false); ring.lineTo(-0.97, 2.7); ring.absarc(0, 2.7, 0.97, Math.PI, 0, true);
    P.push(part(extrudeX(ring, 0.5), C.blk, [0.0, 0, 0]));
    for (let i = 1; i < 14; i++) { const a = Math.PI * i / 14; cp.bulb.push(part(new THREE.SphereGeometry(0.035, 6, 4), '#fff', [-0.26, 2.7 + Math.sin(a) * 1.045, Math.cos(a) * 1.045])); }
    // entablature: architrave, frieze with round medallions, black cornice
    P.push(box(DEP, 0.2, 4.2, C.arch, [0.15, 3.95, 0]), box(DEP + 0.02, 0.04, 4.22, C.blk, [0.15, 4.06, 0]),
      box(DEP, 0.32, 4.2, C.arch, [0.15, 4.24, 0]), box(DEP + 0.3, 0.16, 4.55, C.blk, [0.15, 4.48, 0]), box(DEP + 0.36, 0.05, 4.62, C.blk, [0.15, 4.58, 0]));
    for (let i = -3; i <= 3; i++) for (const x of [0.15 - DEP / 2 - 0.01, 0.15 + DEP / 2 + 0.01]) P.push(cyl(0.085, 0.085, 0.03, C.blk, [x, 4.24, i * 0.6], [0, 0, Math.PI / 2], 14));
    // attic: blank central panel (the lettering is deliberately not modelled), pedestals with domes
    P.push(box(0.6, 0.72, 2.2, C.arch, [0.15, 4.96, 0]));
    for (const x of [0.15 - 0.31, 0.15 + 0.31]) P.push(box(0.02, 0.5, 1.9, C.blk, [x, 5.02, 0]), box(0.025, 0.44, 1.84, C.arch, [x + Math.sign(x - 0.15) * 0.004, 5.02, 0]),
      box(0.02, 0.03, 1.9, C.blk, [x, 4.74, 0]));
    // small cartouche on top of the panel
    P.push(part(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 16, 1, false, 0, Math.PI), C.arch, [0.15, 5.32, 0], [0, 0, Math.PI / 2], [1, 1, 1]),
      box(0.14, 0.06, 0.7, C.blk, [0.15, 5.33, 0]));
    for (const z of [-CX, CX]) {
      P.push(box(0.68, 0.82, 0.68, C.arch, [0.15, 5.0, z]), box(0.76, 0.07, 0.76, C.blk, [0.15, 5.44, z]),
        box(0.6, 0.06, 0.6, C.blk, [0.15, 4.66, z]),
        part(new THREE.SphereGeometry(0.28, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.arch, [0.15, 5.47, z], [0, 0, 0], [1, 1.25, 1]),
        part(new THREE.SphereGeometry(0.06, 8, 6), C.arch, [0.15, 5.86, z]));
      // laurel roundel on the pedestal faces (abstract disc)
      for (const x of [0.15 - 0.35, 0.15 + 0.35]) P.push(cyl(0.16, 0.16, 0.025, C.blk, [x, 5.05, z], [0, 0, Math.PI / 2], 16), cyl(0.12, 0.12, 0.03, C.arch, [x, 5.05, z], [0, 0, Math.PI / 2], 16));
    }
    // fare gates between the columns: black pickets
    for (let z = -1.05; z <= 1.06; z += 0.11) P.push(box(0.025, 1.1, 0.025, C.blk, [-0.1, 0.55, z]));
    P.push(box(0.05, 0.05, 2.2, C.blk, [-0.1, 1.1, 0]), box(0.05, 0.05, 2.2, C.blk, [-0.1, 0.12, 0]));
    for (const k of Object.keys(cp)) xform(cp[k], T(sa, ya, -ta));
    build(cp, {
      title: 'Angels Flight arch, Hill St',
      sub: 'Beaux-Arts entrance arch, c.1908-10 (B.P.O.E. gift)',
      html: `<section><h3>Form</h3>Elliptical Tuscan columns on black plinths, round arch lined with bulbs, Roman
        Doric entablature with round medallions, attic panel between domed pedestals. Lettering on the panels is
        left blank by design.</section>`,
      note: `Measured: position, width ${(A.t[1] - A.t[0]).toFixed(1)} m and top ${(A.z_top - A.z_sidewalk).toFixed(1)} m above the sidewalk (2023 lidar). Profile modelled from photographs (Commons, 2019-2023).`,
    }, ctx.toWorld(...site(sa, ta), A.z_sidewalk + 6.5));
  }

  // ================================================================= UPPER STATION HOUSE (1908, altered c.1920)
  {
    const U = D.upper_station, sf = U.s[0] + 0.15, tc = (U.t[0] + U.t[1]) / 2, yp = U.z_platform - z0;
    const DEPTH = U.s[1] - U.s[0] - 0.3, HW = (U.t[1] - U.t[0]) / 2, PORCH = 1.07;
    const cp = comp(), P = cp.paint, Q = cp.conc;
    // floor slabs: under the house, and the side platforms in front beside the track gap (|Z| < 1.45)
    Q.push(box(DEPTH - PORCH + 0.2, 0.4, 2 * HW + 0.2, C.stair, [PORCH + (DEPTH - PORCH) / 2, -0.2, 0]));
    for (const sg of [-1, 1]) Q.push(box(PORCH + 1.6, 0.4, HW - 1.45 + 0.1, C.stair, [(PORCH - 1.6) / 2, -0.2, sg * (1.45 + (HW - 1.45) / 2)]));
    // corner piers and porch columns
    for (const sg of [-1, 1]) {
      for (const x of [0.3, DEPTH - 0.3]) P.push(box(0.6, 3.55, 0.6, C.arch, [x, 1.775, sg * (HW - 0.3)]), box(0.66, 0.3, 0.66, C.blk, [x, 0.15, sg * (HW - 0.3)]), box(0.66, 0.1, 0.66, C.blk, [x, 3.4, sg * (HW - 0.3)]));
      // Tuscan porch columns, set just outside the car envelope (a docked car spans |Z| < 1.4)
      P.push(box(0.5, 0.3, 0.5, C.blk, [0.3, 0.15, sg * 1.72]), part(lathe([[0.22, 0], [0.21, 0.8], [0.185, 2.55]]), C.arch, [0.3, 0.3, sg * 1.72]),
        cyl(0.24, 0.24, 0.06, C.blk, [0.3, 2.87, sg * 1.72], [0, 0, 0], 14), box(0.5, 0.08, 0.5, C.blk, [0.3, 2.94, sg * 1.72]));
    }
    // flattened (segmental) arch over the track bay, lined with twelve bulbs; header across the porch front
    const HC = 1.5, SAG = 0.4, R = (HC * HC + SAG * SAG) / (2 * SAG), yc = 2.85 + SAG - R, a0 = Math.atan2(2.85 - yc, HC);
    const sp = new THREE.Shape();
    sp.moveTo(-HC, 2.85); sp.lineTo(-HC, 3.55); sp.lineTo(HC, 3.55); sp.lineTo(HC, 2.85);
    sp.absarc(0, yc, R, a0, Math.PI - a0, false);
    P.push(part(extrudeX(sp, 0.5), C.arch, [0.3, 0, 0]));
    for (let i = 0; i < 12; i++) { const a = a0 + (Math.PI - 2 * a0) * (i + 0.5) / 12; cp.bulb.push(part(new THREE.SphereGeometry(0.035, 6, 4), '#fff', [0.02, yc + Math.sin(a) * (R - 0.04), Math.cos(a) * (R - 0.04)])); }
    for (const sg of [-1, 1]) P.push(box(0.5, 0.7, HW - HC, C.arch, [0.3, 3.2, sg * (HC + (HW - HC) / 2)]));
    // enclosed rooms behind the porch: front wall with dark openings, side and back walls
    P.push(box(0.15, 3.55, 2 * HW - 0.6, '#3a2219', [PORCH, 1.775, 0]));          // porch back wall, in deep shade in every photo
    for (const z of [-1.6, 1.6]) P.push(box(0.03, 2.2, 0.9, C.dark, [PORCH - 0.08, 1.1, z]));
    P.push(box(0.03, 1.0, 1.6, C.dark, [PORCH - 0.08, 1.75, 0]), box(0.04, 0.06, 1.7, C.blk, [PORCH - 0.09, 1.22, 0]));
    for (const sg of [-1, 1]) P.push(box(DEPTH - PORCH, 3.55, 0.15, C.arch, [PORCH + (DEPTH - PORCH) / 2, 1.775, sg * (HW - 0.12)]));
    P.push(box(0.15, 3.55, 2 * HW - 0.6, C.arch, [DEPTH - 0.1, 1.775, 0]));
    // west side: three arched panels of wood infill (darker), south side: vertical siding lines
    for (const z of [-1.6, 0, 1.6]) { const a = new THREE.Shape(); a.moveTo(-0.55, 0.4); a.lineTo(0.55, 0.4); a.lineTo(0.55, 2.3); a.absarc(0, 2.3, 0.55, 0, Math.PI, false); a.closePath(); P.push(part(extrudeX(a, 0.03), '#b2451a', [DEPTH - 0.0, 0, z])); }
    for (let x = PORCH + 0.25; x < DEPTH - 0.5; x += 0.18) P.push(box(0.015, 3.1, 0.02, '#a8431a', [x, 1.75, -(HW - 0.03)]));
    // entablature round the block: architrave, frieze with medallions and triglyphs, black cornice
    P.push(box(DEPTH, 0.2, 2 * HW, C.arch, [DEPTH / 2, 3.65, 0]), box(DEPTH + 0.02, 0.04, 2 * HW + 0.02, C.blk, [DEPTH / 2, 3.76, 0]),
      box(DEPTH, 0.34, 2 * HW, C.arch, [DEPTH / 2, 3.95, 0]), box(DEPTH + 0.3, 0.15, 2 * HW + 0.3, C.blk, [DEPTH / 2, 4.19, 0]));
    for (let i = 0; i < 7; i++) {
      const z = -HW + 0.4 + i * (2 * HW - 0.8) / 6;
      P.push(cyl(0.09, 0.09, 0.03, C.blk, [-0.01, 3.95, z], [0, 0, Math.PI / 2], 14));
      if (i < 6) { const zt = z + (2 * HW - 0.8) / 12; for (const d of [-0.05, 0, 0.05]) P.push(box(0.02, 0.3, 0.018, C.blk, [-0.005, 3.95, zt + d])); }
    }
    // parapet: pierced front panel (orange with black voids), plain sides, pedestals with domes and pennants
    P.push(box(0.2, 0.6, 2 * HW - 1.2, C.arch, [0.1, 4.56, 0]));
    for (let i = 0; i < 8; i++) { const z = -HW + 0.9 + i * (2 * HW - 1.8) / 7; P.push(box(0.21, 0.32, 0.2, C.blk, [0.1, 4.58, z]), box(0.215, 0.08, 0.08, C.arch, [0.1, 4.58, z])); }
    for (const sg of [-1, 1]) P.push(box(DEPTH - 1.2, 0.45, 0.18, C.arch, [DEPTH / 2, 4.48, sg * (HW - 0.1)]));
    P.push(box(0.18, 0.45, 2 * HW - 1.2, C.arch, [DEPTH - 0.1, 4.48, 0]));
    for (const x of [0.3, DEPTH - 0.3]) for (const sg of [-1, 1]) {
      const z = sg * (HW - 0.3);
      P.push(box(0.66, 0.75, 0.66, C.arch, [x, 4.63, z]), box(0.74, 0.07, 0.74, C.blk, [x, 5.03, z]),
        part(new THREE.SphereGeometry(0.31, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.arch, [x, 5.06, z], [0, 0, 0], [1, 1.35, 1]),
        part(new THREE.SphereGeometry(0.07, 8, 6), C.arch, [x, 5.52, z]));
      if (x === 0.3) {
        P.push(cyl(0.018, 0.018, 1.9, C.blk, [x, 6.35, z], [0, 0, 0], 5));
        const pen = new THREE.Shape(); pen.moveTo(0, 0); pen.lineTo(0.75, -0.18); pen.lineTo(0, -0.36); pen.closePath();
        const pg = new THREE.ExtrudeGeometry(pen, { depth: 0.01, bevelEnabled: false }); pg.rotateY(-Math.PI / 2 * sg * 0 + Math.PI / 2);
        P.push(part(pg, '#e88a1e', [x, 7.25, z]));
      }
    }
    // gable roof, ridge north-south (along Z), hidden behind the parapets
    const ra = Math.atan(0.55 / (DEPTH / 2));
    P.push(box(DEPTH / 2 / Math.cos(ra) + 0.05, 0.07, 2 * HW - 0.2, C.roof, [DEPTH / 4, 4.52, 0], [0, 0, ra]),
      box(DEPTH / 2 / Math.cos(ra) + 0.05, 0.07, 2 * HW - 0.2, C.roof, [DEPTH * 3 / 4, 4.52, 0], [0, 0, -ra]));
    // north wing (operator's booth and drive room): lower flat-roofed block
    const wz0 = -(U.wing_t[1]) - (-tc), wz1 = -(U.wing_t[0]) - (-tc), wh = U.z_wing - U.z_platform;
    P.push(box(DEPTH, wh, wz1 - wz0, C.arch, [DEPTH / 2, wh / 2, (wz0 + wz1) / 2]),
      box(DEPTH + 0.2, 0.14, wz1 - wz0 + 0.2, C.blk, [DEPTH / 2, wh - 0.07, (wz0 + wz1) / 2]),
      box(DEPTH + 0.06, 0.25, wz1 - wz0 + 0.06, C.blk, [DEPTH / 2, 0.125, (wz0 + wz1) / 2]));
    for (const z of [wz0 + 1.0, wz1 - 1.0]) cp.glass.push(box(0.02, 1.0, 1.3, '#000', [-0.01, 1.7, z]));
    for (const z of [wz0 + 1.0, wz1 - 1.0]) P.push(box(0.04, 1.1, 1.4, C.blk, [0.0, 1.7, z]));
    // orange spindle balustrades along the platform edges beside the track gap
    for (const sg of [-1, 1]) {
      for (let x = -1.55; x < 0; x += 0.15) P.push(box(0.045, 0.9, 0.045, C.arch, [x, 0.45, sg * 1.5]));
      P.push(box(1.6, 0.07, 0.09, C.arch, [-0.8, 0.94, sg * 1.5]), box(1.6, 0.05, 0.07, C.arch, [-0.8, 0.08, sg * 1.5]));
      for (let z = 1.55; z < HW; z += 0.15) P.push(box(0.045, 0.9, 0.045, C.arch, [-1.55, 0.45, sg * z]));
      P.push(box(0.09, 0.07, HW - 1.5, C.arch, [-1.55, 0.94, sg * (1.5 + (HW - 1.5) / 2)]));
    }
    for (const k of Object.keys(cp)) xform(cp[k], T(sf, yp, -tc));
    build(cp, {
      title: 'Angels Flight upper station house',
      sub: 'California Plaza terminus; Beaux-Arts station house, 1908',
      html: `<section><h3>Form</h3>Tuscan columns and corner piers carrying a Roman Doric entablature with round
        medallions; a 3'6" open loading porch under a flattened arch lined with bulbs; pierced parapet and domed
        corner pedestals hiding a north-south gable roof; the operator's booth and the cable drums sit inside.</section>`,
      note: `Measured: footprint ${(U.s[1] - U.s[0]).toFixed(1)} x ${(U.t[1] - U.t[0]).toFixed(1)} m, north wing to ${(-U.wing_t[0]).toFixed(1)} m, platform ${U.z_platform.toFixed(1)} m and roof ${U.z_roof_med.toFixed(1)}-${U.z_roof_max.toFixed(1)} m NAVD88 (2023 lidar). Elevations modelled from photographs.`,
    }, ctx.toWorld(...site(sf + 3, tc), U.z_platform + 7));
  }

  // ================================================================= PUBLIC STAIR (south side)
  {
    // measured: lidar ground (class 2) in the band t 1.6-3.4; smoothed, made monotonic, cut into 165 mm risers
    const prof = D.stair_profile.filter(p => p[0] > -1 && p[0] < 83);
    const zAt = s => { let i = 1; while (i < prof.length - 1 && prof[i][0] < s) i++; const a = prof[i - 1], b = prof[i]; const f = Math.max(0, Math.min(1, (s - a[0]) / ((b[0] - a[0]) || 1))); return a[1] + (b[1] - a[1]) * f; };
    const st = []; for (let s = -0.5; s <= 82.5; s += 0.1) st.push([s, zAt(s)]);
    const sm = st.map((p, i) => { const w = st.slice(Math.max(0, i - 6), i + 7).map(q => q[1]).sort((a, b) => a - b); return [p[0], w[w.length >> 1]]; });
    for (let i = 1; i < sm.length; i++) sm[i][1] = Math.max(sm[i][1], sm[i - 1][1]);
    const RS = 0.165, zs0 = sm[0][1];
    const runs = [];
    for (const [s, z] of sm) { const q = zs0 + Math.round((z - zs0) / RS) * RS; const r = runs[runs.length - 1]; if (r && Math.abs(r.z - q) < 1e-6) r.s1 = s; else runs.push({ s0: s, s1: s, z: q }); }
    const cp = comp(), Q = cp.conc, M = cp.metal;
    const T0 = 1.55, T1 = 3.05, Tm = (T0 + T1) / 2;
    for (const r of runs) {
      const s0 = r.s0 - 0.05, s1 = r.s1 + 0.05, len = Math.max(0.1, s1 - s0), y = r.z - z0, sm_ = (s0 + s1) / 2;
      Q.push(box(len, 0.5, T1 - T0, C.stair, [sm_, y - 0.25, -Tm]));
      Q.push(box(len, 1.45, 0.2, C.stair, [sm_, y + 0.2, -(T1 + 0.1)]));          // parcel-side wall, 0.95 m above the tread
    }
    // black picket railing on the trestle side, black handrail on the wall
    const yAt = s => zAt(Math.max(-0.4, Math.min(82.4, s))) - z0;
    for (let s = -0.3; s < 82.3; s += 1.0) {
      const a = s, b = s + 1.0, ya = yAt(a), yb = yAt(b);
      M.push(strut([a, ya + 1.1, -T0], [b, yb + 1.1, -T0], 0.04, C.blk), strut([a, ya + 0.12, -T0], [b, yb + 0.12, -T0], 0.03, C.blk),
        strut([a, ya + 1.05, -(T1 + 0.1)], [b, yb + 1.05, -(T1 + 0.1)], 0.045, C.blk));
      for (let q = 0; q < 1.0; q += 0.14) { const y = yAt(a + q) ; M.push(box(0.018, 1.0, 0.018, C.blk, [a + q, y + 0.6, -T0])); }
      if (Math.round(s) % 2 === 0) M.push(box(0.04, 0.22, 0.04, C.blk, [a, ya + 0.93, -(T1 + 0.1)]));
    }
    build(cp, {
      title: 'Angels Flight stairs',
      sub: 'Public stairway beside the railway (south side)',
      html: '<section><h3>Form</h3>Concrete flights and landings with a low wall on the Angels Knoll side and a black picket railing beside the trestle.</section>',
      note: 'Measured: the stair profile (2023 lidar ground returns in the stair band). Width, wall and railings modelled from photographs (2013, 2019). The connection at the top to California Plaza is not modelled.',
    }, ctx.toWorld(...site(40, 2.3), zAt(40) + 3));
  }

  console.info(`angels_flight: ${pickables.length} meshes, ${pickables.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) | 0} triangles`);
  return {
    object: root, pickables, priority: 6,
    hover() { return true; },
    select(hit) {
      const d = hit.object.userData.card; if (!d) return false;
      ctx.card.show(`<header><h2>${d.title}</h2><div class="bot">${d.sub}</div></header>${d.html || ''}<section><h3>Measured / modelled</h3>${d.note}</section>`, d.anchor || hit.point);
      return true;
    },
  };
}

// ---------------------------------------------------------------- helpers
/** Lathe solid from [radius, height] profile points (closed at both ends). */
function lathe(pts) {
  const v = [new THREE.Vector2(0, pts[0][1]), ...pts.map(([r, h]) => new THREE.Vector2(r, h)), new THREE.Vector2(0, pts[pts.length - 1][1])];
  return new THREE.LatheGeometry(v, 18);
}
/** Extrude a shape drawn in (Z, Y) through depth d along X, centred on X = 0. */
function extrudeX(shape, d) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 24 });
  g.rotateY(Math.PI / 2); g.translate(-d / 2, 0, 0);
  return g;
}
/** Wire-mesh alpha texture for the cars' open-bay grilles. */
function gridTexture() {
  const N = 64, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const on = (x % 8) < 2 || (y % 8) < 2 || x < 3 || y < 3 || x > N - 4 || y > N - 4;
    const i = (y * N + x) * 4; data[i] = data[i + 1] = data[i + 2] = on ? 255 : 0; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}
/** World-space box-projected detail: modulates albedo and roughness by a CC0 texture's luminance. */
function detail(mat, tex, scale, amount) {
  if (!tex) return mat;
  mat.onBeforeCompile = sh => {
    sh.uniforms.tDetail = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDW; varying vec3 vDN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDW = (modelMatrix * vec4(transformed, 1.0)).xyz; vDN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tDetail; varying vec3 vDW; varying vec3 vDN;
      float detailLum() { vec3 w = pow(abs(vDN), vec3(4.0)); w /= (w.x + w.y + w.z);
        vec3 p = vDW * ${scale.toFixed(3)};
        vec3 c = texture2D(tDetail, p.yz).rgb * w.x + texture2D(tDetail, p.xz).rgb * w.y + texture2D(tDetail, p.xy).rgb * w.z;
        return dot(c, vec3(0.299, 0.587, 0.114)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat dl = detailLum(); diffuseColor.rgb *= mix(1.0, 0.6 + 0.7 * dl, ${amount.toFixed(2)});`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (0.5 - dl) * 0.2, 0.0, 1.0);`);
  };
  return mat;
}

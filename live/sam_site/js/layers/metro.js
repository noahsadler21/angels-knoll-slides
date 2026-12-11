// type "metro": the NORTH entrance of Pershing Square station (Metro B Line + D Line, opened 30 Jan 1993 with
// the Red Line's first segment) at the SE corner of Angels Knoll / Bunker Hill Parcel Y-1, 4th St & Hill St.
// Numbers come from data/metro.json (_build/build_metro.py); everything is in one local frame (see `L`).
//
// WHAT IT IS (sources):
//   * A stair + escalator well cut into the plaza, descending SOUTH toward the station's north mezzanine under
//     4th St / Hill St: "two escalators with a staircase on each side out to a plaza" (subwaynut.com, Pershing
//     Square page, J. Cox); OSM steps ways 322961353 / 322961354 (incline=down, running N -> S). The well, its
//     polished rose-granite walls (grey granite copings) and the plaza date from 1993-95 ("in approximately
//     1995, the on-site Metro subway portal and associated plaza was constructed": Angels Landing Initial
//     Study, City of LA 2019, p.69; CRA/LA 2010-12 Implementation Plan: plaza "art concrete paving designed by
//     Jacci Den Hartog"). Pre-canopy view down the well: subwaynut photo pershing_square8 (not shipped).
//   * The glass canopy over it was added in 2013: one of five identical Red Line portal canopies, "an
//     artistic, cantilever tripod design with an elliptical shape measuring approximately 70 feet by 44 feet
//     and 15 feet in height ... covered in structural glass", lighting / CCTV / drainage inside the structure
//     (Griffith Company, builder, $5.5 M for five); "canopy roof glazing rests on tubular rafters spanning
//     across an oval pipe ring, which is carried by three sloped box columns", architect STV Inc., 2,800 sq ft
//     (Severud Associates, structural engineer). Under construction Jan 2013 (Wikimedia Commons, "Pershing
//     Square Metro Red & Purple Lines Station 3.JPG", CC BY-SA 3.0).
//   * Photographs read for form, colour and the tripod's layout: Commons "Pershing Square LA Metro entrance.jpg"
//     (Downtowngal, 5 Nov 2013, CC BY-SA 3.0; = project Media 64) and project Media 50 (GPA 2018, from the SE).
//     Refs and licences: data/assets/metro/refs/sources.json.
// MEASURED (2023 USGS 3DEP B23 lidar, build_metro.py): canopy ellipse 23.2 x 13.7 m, long axis ~N-S, ring top
//   z 93.42 (4.7 m above the plaza, level), glass crown z 93.94 along the long axis (E-W sections a shallow
//   gable -> rafters span E-W); the mast top z 97.7 at the SOUTH end (4th St side) and the two short stays
//   from it to the ring's south shoulders; plaza z 88.69; the granite enclosure wall, a circular arc
//   (centre 27.71,-39.37, r 8.20, top z 89.6, ~1 m above the plaza, ~1.9 m above the street-side planting
//   bed); the well's width (<= 6.8 m between plaza returns seen under the canopy).
// MODELLED (photos / typical Metro practice; not surveyed): the well's depth and the stair and escalator
//   geometry (30 deg escalators, 0.17 / 0.29 m stairs), the two legs' positions (tripod at N-W / N-E; the
//   2013 photo shows the far legs leaning outward), section sizes, the tunnel under the headwall, finishes,
//   lights, the pylon's position and size. No lettering anywhere: the pylon's disc and the wall sign are blank.
//
// The terrain cannot be cut from here, so the well is a sunk box drawn BEFORE everything else (renderOrder -2);
// an invisible "lid" over the opening (renderOrder -1, colour writes off) then lays down the ground plane's
// depth, so the terrain (drawn later at the same level) fails the depth test inside the opening and the well
// shows through. The paving around the opening is raised just above the terrain so the terrain never pokes up.
import * as THREE from 'three';
import { part, box, strut, merge } from './furniture.js';

const C = {
  paint: '#b9bcb7',      // canopy ring / columns: light warm-grey paint (photo 64, shade side)
  rafter: '#c8cbc8',
  granite: '#b8958b',    // rose granite, weathered polish (photo 64 sunlit #c4a196 -> albedo)
  graniteDk: '#a07d74',
  mulch: '#4b3b2e',
  cap: '#77706d',        // grey granite coping band
  paving: '#bdb6aa',     // plaza concrete (warm light grey)
  conc: '#a9a59d',
  enamel: '#e7e6e1',     // white wall panels down the well
  red: '#b3252a',        // Metro Red Line stripe
  steel: '#c4c8ca',      // stainless
  dark: '#2b2d2f',       // escalator steps / rubber
  yellow: '#c9a227',
  floor: '#7f7c77',      // granite stair treads
  void: '#0c0d0e',
  pylon: '#2c2e31',
};

export async function load(ctx, spec) {
  const M = (await ctx.json(spec?.file && spec.file.startsWith('metro') ? spec.file : 'metro.json')).measured;
  const H = THREE.MathUtils.degToRad(2.0);           // long axis: north end 2 deg west of north (PCA -0.4, OSM steps -4.8)
  const [cx, cy] = M.canopy.centre;
  const e = [Math.cos(H), Math.sin(H)], n = [-Math.sin(H), Math.cos(H)];
  const site = (u, v) => [cx + u * e[0] + v * n[0], cy + u * e[1] + v * n[1]];
  const local = (x, y) => [(x - cx) * e[0] + (y - cy) * e[1], (x - cx) * n[0] + (y - cy) * n[1]];

  // ---------------------------------------------------------------- the frame and the plaza level
  // Plaza / paving level: the measured plaza (88.69), raised if the terrain mesh is higher anywhere inside the
  // paved area (it must stay under the paving and under the well's lid).
  // The fitted arc (r 8.2) is the wall + the planting bed outside it: radial lidar sections show the plaza
  // returns stopping at r 6.5-7.25 (the wall's inner face), a 1.7 m band of tops at z 89.55-89.7 (wall coping,
  // then shrubs over soil returns at 88.2-88.6), and the lawn at r ~9.0 (z 87.6). Photo 64: a low granite wall,
  // a mulched bed sloping down in front of it with a concrete edge to the lawn; the mast foot stands in the bed.
  const [wcu, wcv] = local(...M.wall.centre);
  const R_IN = 6.85, R_OUT = 7.27, R_BED = 8.9;
  const A0 = THREE.MathUtils.degToRad(-162) - H, A1 = THREE.MathUtils.degToRad(8) - H;   // wall span (measured -151..+2, ends extended to the photo's returns)
  const pave = pavingOutline();
  // the walled platform (r < R_IN round the wall centre) and the well's lid are flat at Z0 = the measured plaza,
  // raised if the terrain mesh is higher anywhere there; outside, the paving drapes the (gently sloping) terrain
  let tmax = -1e9;
  for (let u = -9; u <= 9; u += 0.25) for (let v = -15; v <= 15; v += 0.25)
    if (Math.hypot(u - wcu, v - wcv) < R_IN + 0.3 || (Math.abs(u - 0.15) < 3.6 && v < 5 && v > -9)) tmax = Math.max(tmax, ctx.groundAt(...site(u, v)));
  const Z0 = Math.max(M.plaza_z, tmax + 0.04);
  if (Z0 > M.plaza_z + 0.2) console.warn(`metro: terrain on the portal platform reaches ${tmax.toFixed(2)}; platform raised to ${Z0.toFixed(2)}`);
  const gh = (u, v) => ctx.groundAt(...site(u, v)) - Z0;     // terrain height in the local frame
  const paveH = (u, v) => {            // flat on the platform and round the well's mouth, draped beyond
    const r = Math.hypot(u - wcu, v - wcv), tc = THREE.MathUtils.smoothstep(r, R_IN - 0.5, R_IN + 1.5);
    const dr = Math.max(Math.abs(u - 0.15) - 4.0, v - 6.0, 0), tr = THREE.MathUtils.smoothstep(dr, 0, 2.0);
    const t = Math.min(tc, tr), gz = gh(u, v) + 0.05;
    return Math.max(gz, t * gz);
  };
  const bedH = r => (88.95 - Z0) + (88.35 - 88.95) * (r - R_OUT) / (R_BED - R_OUT);   // bed soil: 88.95 at the wall to 88.35 at the edge

  const root = new THREE.Group(); root.name = 'metro-portal';
  ctx.toWorld(cx, cy, Z0, root.position); root.rotation.y = H;
  // L(u, h, v): local east u, height h above the plaza, local north v -> group coordinates
  const L = (u, h, v) => [u, h, -v];

  // ---------------------------------------------------------------- materials
  const loadTex = f => new THREE.TextureLoader().loadAsync(ctx.DATA + 'assets/' + f).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }).catch(() => null);
  const [tGranite, tPave, tConc] = await Promise.all([loadTex('granite_wall_diff_1k.jpg'), loadTex('concrete_pavement_03_diff_1k.jpg'), loadTex('concrete_wall_008_diff_1k.jpg')]);
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const mats = {
    paint: std({ roughness: 0.45, metalness: 0.05 }),
    steel: std({ roughness: 0.34, metalness: 0.85 }),
    granite: detail(std({ roughness: 0.32, metalness: 0.02 }), tGranite, 0.9, 0.55),
    graniteDS: detail(std({ roughness: 0.32, metalness: 0.02, side: THREE.DoubleSide }), tGranite, 0.9, 0.55),
    wallDS: detail(std({ roughness: 0.3, metalness: 0.02, side: THREE.DoubleSide }), tGranite, 0.9, 0.3),
    paving: detail(std({ roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide }), tPave, 0.33, 0.6),
    conc: detail(std({ roughness: 0.88, metalness: 0.0 }), tConc, 0.4, 0.5),
    bed: detail(std({ roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide }), tConc, 1.3, 0.8),
    enamel: std({ roughness: 0.3, metalness: 0.05 }),
    dark: std({ roughness: 0.55, metalness: 0.45 }),
    rubber: std({ roughness: 0.7, metalness: 0.0 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#dbe5e3', roughness: 0.32, metalness: 0.0, transparent: true, opacity: 0.5,
                                            side: THREE.DoubleSide, depthWrite: false, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
    lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };

  const pickables = [];
  const comp = () => ({ paint: [], steel: [], granite: [], paving: [], conc: [], enamel: [], dark: [], rubber: [], lamp: [], raw: [] });
  // build(cp, card, anchor, interior): merge each material's parts into one mesh; `raw` holds finished geometries
  function build(cp, card, interior = false) {
    const g = new THREE.Group();
    for (const [k, list] of Object.entries(cp)) {
      if (!list.length || k === 'raw') continue;
      const m = new THREE.Mesh(merge(list), mats[k]);
      add(m, k);
    }
    for (const [geo, k] of cp.raw) add(new THREE.Mesh(geo, mats[k]), k);
    function add(m, k) {
      m.castShadow = !interior && k !== 'lamp' && k !== 'glass';
      m.receiveShadow = k !== 'lamp';
      if (interior) m.renderOrder = -2;
      m.userData.card = card;
      g.add(m); pickables.push(m);
    }
    root.add(g); g.userData.card = card;
    return g;
  }

  // ================================================================= CANOPY (2013)
  const RT = 0.29;                                             // ring pipe radius (photo: a ~0.6 m pipe)
  const A_C = M.canopy.semi_axes_outer[0] + 0.08 - RT;         // ring centreline semi-axes (outer edge 11.6 x 6.9)
  const B_C = M.canopy.semi_axes_outer[1] + 0.08 - RT;
  const H_RT = 93.42 - Z0, H_R = H_RT - RT;                     // ring top (measured 93.40-93.47), ring centre
  const CROWN = M.canopy.crown_z - 93.42;                       // glass rise at the long axis (0.52 m)
  const AG = A_C - 0.12, BG = B_C - 0.12;                       // glazing edge
  const half = v => BG * Math.sqrt(Math.max(0, 1 - (v / AG) ** 2));
  const hGlass = (u, v) => H_RT + CROWN * Math.sqrt(Math.max(0, 1 - (v / AG) ** 2)) * (1 - Math.min(1, Math.abs(u) / Math.max(half(v), 1e-3)));
  const ring = (t, du = 0) => [(B_C + du) * Math.cos(t), (A_C + du) * Math.sin(t)];   // (u, v) on the ring centreline
  const can = comp();
  {
    class Ellipse extends THREE.Curve {
      getPoint(t, o = new THREE.Vector3()) { const a = t * 2 * Math.PI; return o.set(B_C * Math.cos(a), H_R, -A_C * Math.sin(a)); }
    }
    can.raw.push([colored(new THREE.TubeGeometry(new Ellipse(), 220, RT, 14, true), C.paint), 'paint']);
    // glazing: one surface, a gable across (E-W) whose ridge follows an elliptic arch along the long axis
    const NS = 56, NT = 28, pos = [], idx = [];
    for (let i = 0; i <= NS; i++) {
      const v = -AG + 2 * AG * i / NS;
      for (let j = 0; j <= NT; j++) { const u = (-1 + 2 * j / NT) * half(v); pos.push(...L(u, hGlass(u, v) + 0.02, v)); }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) { const a = i * (NT + 1) + j, b = a + NT + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); gg.computeVertexNormals();
    var glass = new THREE.Mesh(gg, mats.glass); glass.receiveShadow = false; pickables.push(glass);
    // rafters: tubes every 0.9 m spanning E-W from the ring up to the ridge and down again; a ridge spine
    for (let v = -AG + 0.75; v < AG - 0.5; v += 0.9) {
      const w = half(v) + 0.1;
      can.paint.push(strut(L(-w, H_R + 0.05, v), L(0, hGlass(0, v) - 0.07, v), 0.1, C.rafter), strut(L(0, hGlass(0, v) - 0.07, v), L(w, H_R + 0.05, v), 0.1, C.rafter));
    }
    for (let i = 0; i < 24; i++) { const v0 = -AG + 0.3 + (2 * AG - 0.6) * i / 24, v1 = -AG + 0.3 + (2 * AG - 0.6) * (i + 1) / 24; can.paint.push(strut(L(0, hGlass(0, v0) - 0.1, v0), L(0, hGlass(0, v1) - 0.1, v1), [0.16, 0.18], C.rafter)); }
    // inner flat bar under the ring carrying the glass edge, and recessed downlights round the ring's underside
    for (let i = 0; i < 96; i++) {
      const [u0, v0] = ring(i / 96 * 2 * Math.PI, -0.18), [u1, v1] = ring((i + 1) / 96 * 2 * Math.PI, -0.18);
      can.steel.push(strut(L(u0, H_R - 0.05, v0), L(u1, H_R - 0.05, v1), 0.07, C.steel));
    }
    for (let i = 0; i < 30; i++) { const [u, v] = ring((i + 0.5) / 30 * 2 * Math.PI, -0.05); can.lamp.push(part(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), '#fff1d6', L(u, H_R - RT + 0.005, v))); }
    root.add(glass);
  }
  // the tripod: a tall mast at the SOUTH end (measured top), two legs at the north-west and north-east
  // mast foot: in the planting bed just outside the wall (photo 64), on the arc at -86 deg (r 7.65)
  const [mfu, mfv] = local(M.wall.centre[0] + 7.65 * Math.cos(THREE.MathUtils.degToRad(-86)), M.wall.centre[1] + 7.65 * Math.sin(THREE.MathUtils.degToRad(-86)));
  const [mtu, mtv] = local(M.mast_top[0], M.mast_top[1]);     // mast top (lidar)
  const MT_H = M.mast_top[2] - Z0 - 0.38;                     // top of the box; the sloped cap reaches the measured top
  const footH = bedH(R_OUT + 0.4);
  const mastAt = h => { const t = (h - footH) / (MT_H - footH); return [mfu + (mtu - mfu) * t, mfv + (mtv - mfv) * t]; };
  {
    const P1 = L(mfu, footH - 0.3, mfv), [ru, rv] = mastAt(H_R + 0.4), P2 = L(ru, H_R + 0.4, rv), P3 = L(mtu, MT_H, mtv);
    can.paint.push(tbox(P1, P2, [0.46, 0.40], [0.78, 0.56], C.paint), tbox(P2, P3, [0.78, 0.56], [0.44, 0.40], C.paint));
    can.paint.push(part(wedgeCap(0.44, 0.40, 0.42), C.paint, P3));                     // the sloped top (photo)
    can.conc.push(box(1.1, 0.25, 1.1, C.conc, L(mfu, footH - 0.08, mfv)));             // footing pad in the bed
    // two bolted bracket plates where the ring's south arm meets the mast (photo 64)
    for (const h of [H_R - 0.1, H_R + 1.35]) { const [bu, bv] = mastAt(h); can.steel.push(box(0.9, 0.32, 0.66, C.steel, L(bu, h, bv))); }
    // arm from the ring's south end to the mast (lidar returns at z 94.4-95.4 between them)
    const [su, sv] = ring(-Math.PI / 2), [au, av] = mastAt(H_R + 1.35);
    can.paint.push(cylBetween(L(su, H_R + 0.1, sv), L(au, H_R + 1.35, av), 0.13, C.paint));
    const [bu2, bv2] = mastAt(H_R - 0.1);
    can.paint.push(cylBetween(L(su, H_R - 0.05, sv + 0.1), L(bu2, H_R - 0.1, bv2), 0.11, C.paint));
    // stays from the mast head to the ring's south shoulders (lidar inverted V; they land at u ~ -4.0 / +4.3)
    for (const us of [-4.0, 4.3]) {
      const ku = us, kv = -A_C * Math.sqrt(1 - (us / B_C) ** 2);
      can.steel.push(cylBetween(L(mtu, MT_H - 0.35, mtv), L(ku, H_R + 0.15, kv), 0.075, C.steel));
      can.steel.push(cylBetween(L(ku, H_R + 0.1, kv), L(ku, H_R + 0.5, kv), 0.14, C.steel));      // clevis lug on the ring
    }
    // two legs, leaning outward like the far legs in photo 64
    for (const s of [-1, 1]) {
      const t = Math.PI / 2 - s * THREE.MathUtils.degToRad(57);
      const [tu, tv] = ring(t);
      const fu = tu * 0.8, fv = tv - 1.5;
      can.paint.push(tbox(L(fu, -0.05, fv), L(tu, H_R - 0.05, tv), [0.36, 0.30], [0.6, 0.42], C.paint));
      can.steel.push(box(0.7, 0.04, 0.6, C.steel, L(fu, 0.02, fv)));
    }
  }
  glass.userData.card = build(can, {
    title: 'Pershing Square station: portal canopy', sub: 'Glass canopy over the 4th &amp; Hill entrance, added 2013',
    html: `<section><h3>Structure</h3>An oval steel pipe ring carrying tubular rafters and structural glass, held up by three sloped box columns: a tall mast at the 4th St end with two stays, and two legs on the plaza side. One of five identical canopies Metro added over Red Line portals in 2013 (architect STV Inc.; structural engineer Severud Associates; builder Griffith Company).</section>`,
    note: `Measured (2023 lidar): plan ellipse ${(2 * (A_C + RT)).toFixed(1)} x ${(2 * (B_C + RT)).toFixed(1)} m, long axis north-south; ring top ${(93.42 - M.plaza_z).toFixed(1)} m above the plaza (z 93.4); glass crown +${CROWN.toFixed(2)} m along the long axis; mast top ${(M.mast_top[2] - M.plaza_z).toFixed(1)} m above the plaza (z ${M.mast_top[2]}), at the 4th St end; the two stays. Published: about 70 x 44 ft, 15 ft high, 2,800 sq ft. Modelled from photographs (2013, 2018): the leg positions, section sizes, glass tint, lights.`,
    anchor: new THREE.Vector3(...L(0, H_RT + 1, 0)).applyMatrix4(groupMatrix()),
  }).userData.card;

  // ================================================================= WELL (1993): stairs, escalators, walls, tunnel
  const UC = 0.15, HW = 3.25;                  // well centre offset and half clear width (6.5 m: lidar <= 6.8)
  const VT = local(27.0, -28.6)[1];            // top edge of the opening (escalator newels at y -27.3..-30 in the lidar)
  const VH = local(27.4, -41.0)[1];            // headwall: the escalators run on under the plaza slab south of here
  const VE = VH - 7.0;                         // end of the modelled tunnel
  const TAN = Math.tan(THREE.MathUtils.degToRad(30));
  const ESC_TOP = VT - 1.2;                    // escalator incline starts after the landing plates
  const hEsc = v => v >= ESC_TOP ? 0 : -(ESC_TOP - v) * TAN;
  // stairs: 0.17 m risers, 0.29 m goings; 18 risers, a 1.4 m landing, then on down
  const RISE = 0.17, GO = 0.29;
  const stairPts = [];
  { let v = VT, h = 0, k = 0; while (v > VE) { if (k === 18) { stairPts.push([v, h, 1.4]); v -= 1.4; } stairPts.push([v, h, GO]); v -= GO; h -= RISE; k++; } }
  const hStair = v => { for (const [v0, h0, d] of stairPts) if (v <= v0 && v > v0 - d) return h0; return stairPts[stairPts.length - 1][1]; };
  const hLine = v => Math.min(hEsc(v), hStair(v));           // the lower of the two pitch lines (for walls / soffit)
  const soffit = v => hLine(v) + 3.0;                        // tunnel ceiling 3 m above the steps
  const H_SOF = soffit(VH);

  const well = comp();
  // side walls (inner faces at UC +- HW): granite down to a line parallel to the stairs, a red stripe, then white
  // enamel panels (subwaynut photo 8); quads every 0.5 m. A void colour closes the end of the tunnel.
  {
    const pos = [], col = [], cG = new THREE.Color(C.granite), cR = new THREE.Color(C.red), cW = new THREE.Color(C.enamel);
    const quad = (a, b, cc, d, k) => { pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); for (let i = 0; i < 6; i++) col.push(k.r, k.g, k.b); };
    const vs = []; for (let v = VT; v > VE; v -= 0.25) vs.push(v); vs.push(VH, VH + 1e-3, VE); vs.sort((a, b) => b - a);
    const bands = v => { const top = v > VH ? 0 : soffit(v), gl = Math.min(top, Math.min(0, hEsc(v) + 2.4)), bot = hLine(v) - 1.0;
                         return v > VH ? [[gl, top, cG], [gl - 0.22, gl, cR], [bot, gl - 0.22, cW]] : [[bot, top, cW]]; };
    for (const s of [-1, 1]) {
      const u = UC + s * HW;
      for (let k = 0; k < vs.length - 1; k++) {
        const v0 = vs[k], v1 = vs[k + 1]; if (v0 - v1 < 1e-6) continue;
        const B0 = bands(v0), B1 = bands(v1 + 1e-4);
        if (B0.length !== B1.length) continue;
        for (let b = 0; b < B0.length; b++) quad(L(u, B0[b][0], v0), L(u, B1[b][0], v1), L(u, B1[b][1], v1), L(u, B0[b][1], v0), B0[b][2]);
      }
    }
    const gw = new THREE.BufferGeometry(); gw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gw.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    gw.computeVertexNormals(); well.raw.push([gw, 'wallDS']);
    // headwall (concrete, grey granite band at the top) and the tunnel's sloping soffit with light strips
    well.granite.push(box(2 * HW + 0.6, 0.55, 0.7, C.cap, L(UC, -0.3, VH - 0.35)));
    well.conc.push(box(2 * HW + 0.6, -0.55 - H_SOF, 0.7, C.conc, L(UC, (H_SOF - 0.55) / 2, VH - 0.35)));
    for (let v = VH - 0.7; v > VE; v -= 0.5) {
      well.conc.push(box(2 * HW + 0.6, 0.3, 0.52, C.conc, L(UC, soffit(v - 0.25) + 0.15, v - 0.25)));
      if (Math.round((VH - v) / 0.5) % 3 === 0) for (const du of [-1.6, 1.6]) well.lamp.push(box(0.12, 0.02, 0.5, '#fff4e0', L(UC + du, soffit(v - 0.25) - 0.005, v - 0.25)));
    }
    well.dark.push(box(2 * HW + 0.6, 6, 0.3, C.void, L(UC, hLine(VE) + 1.5, VE - 0.15)));
    // north face under the top landing, and a continuous floor slab under everything (no gaps to the terrain)
    well.conc.push(box(2 * HW + 0.6, 1.4, 0.3, C.conc, L(UC, -0.75, VT + 0.15)));
    for (let v = VT; v > VE; v -= 0.5) well.conc.push(box(2 * HW, 0.3, 0.52, C.floor, L(UC, hLine(v - 0.25) - 0.45, v - 0.25)));
  }
  // the two stairs (west 1.5 m, east 1.7 m), granite treads with dark nosing strips
  const STAIRS = [[UC - HW, UC - 1.75], [UC + 1.55, UC + HW]];
  for (const [ua, ub] of STAIRS) {
    const w = ub - ua, um = (ua + ub) / 2;
    for (const [v0, h0, d] of stairPts) {
      well.granite.push(box(w, 0.55, d + 0.02, C.floor, L(um, h0 - 0.275, v0 - d / 2)));
      if (d === GO) well.dark.push(box(w, 0.012, 0.05, '#3b3a38', L(um, h0 + 0.004, v0 - 0.03)));
    }
    // handrails: stainless tube 0.9 m above the nosing line, on posts, both sides
    for (const ur of [ua + 0.07, ub - 0.07]) {
      let prev = null;
      for (let v = VT + 0.3; v > VH - 4; v -= 0.6) {
        const p = L(ur, hStair(Math.min(v, VT)) + 0.92, v);
        if (prev) well.steel.push(strut(prev, p, 0.045, C.steel));
        if (Math.round((VT - v) / 0.6) % 3 === 0) well.steel.push(strut(L(ur, hStair(Math.min(v, VT)), v), p, 0.035, C.steel));
        prev = p;
      }
    }
  }
  // the two escalators (step width 1.0 m, 1.65 m overall), stainless balustrades, black handrails
  for (const ue of [UC - 0.925, UC + 0.725]) {
    const nSteps = Math.ceil((ESC_TOP - VE) / 0.4);
    for (let k = 0; k < nSteps; k++) {
      const v0 = ESC_TOP - k * 0.4, hh = -k * 0.4 * TAN;
      well.dark.push(box(1.0, 0.24, 0.41, C.dark, L(ue, hh - 0.12, v0 - 0.2)));
      well.dark.push(box(1.0, 0.012, 0.05, C.yellow, L(ue, hh + 0.004, v0 - 0.03)));
      for (const s of [-1, 1]) well.dark.push(box(0.04, 0.012, 0.4, C.yellow, L(ue + s * 0.48, hh + 0.004, v0 - 0.2)));
    }
    well.steel.push(box(1.1, 0.03, ESC_TOP < VT ? VT + 0.9 - ESC_TOP : 1, C.steel, L(ue, 0.0, (VT + 0.9 + ESC_TOP) / 2)));   // landing / comb plates
    for (const s of [-1, 1]) {
      const ub = ue + s * 0.72;
      // balustrade: a solid stainless panel following the pitch line, horizontal over the landing, round newel
      for (let v = VT + 0.9; v > VE; v -= 0.4) {
        const v1 = v - 0.4, h0 = hEsc(v), h1 = hEsc(v1);
        well.steel.push(strut(L(ub, h0 + 0.4, v), L(ub, h1 + 0.4, v1), [0.12, 1.15], C.steel));
        well.rubber.push(strut(L(ub, h0 + 1.0, v), L(ub, h1 + 1.0, v1), [0.11, 0.06], C.dark));
      }
      // newel: a half-disc balustrade end on the plaza, the handrail looping round it
      well.steel.push(part(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 20, 1, false, Math.PI / 2, Math.PI), C.steel, L(ub, 0.56, VT + 0.9), [0, 0, Math.PI / 2]));
      let prev = null;
      for (let k = 0; k <= 10; k++) {
        const f = -Math.PI / 2 + Math.PI * k / 10, p = L(ub, 0.56 + 0.45 * Math.sin(f), VT + 0.9 + 0.45 * Math.cos(f));
        if (prev) well.rubber.push(strut(prev, p, [0.11, 0.06], C.dark));
        prev = p;
      }
    }
  }
  // deck between the two escalators
  for (let v = VT + 0.9; v > VE; v -= 0.4) well.steel.push(strut(L(UC - 0.1, hEsc(v) + 0.99, v), L(UC - 0.1, hEsc(v - 0.4) + 0.99, v - 0.4), [0.34, 0.04], C.steel));
  build(well, {
    title: 'Pershing Square station: 4th &amp; Hill entrance', sub: 'Metro B Line and D Line &middot; opened 30 January 1993',
    html: `<section><h3>The portal</h3>Two escalators between two stairs run down southward, under the plaza and 4th St, to the station's north mezzanine. The station's other entrances: the north-east corner of 4th &amp; Hill (across Hill St), and 5th &amp; Hill by Pershing Square. Rose-granite walls with grey copings; white enamel panels with the Red Line stripe lower down.</section>`,
    note: 'Measured: the well\'s position and width (lidar returns on the plaza seen under the canopy), its axis (canopy axis and OpenStreetMap steps ways 322961353 / 322961354). Modelled from photographs: the depth (escalators at 30 degrees), the stair and escalator detail, the finishes. The mezzanine and platforms below are not modelled.',
    anchor: new THREE.Vector3(...L(UC, 1.5, (VT + VH) / 2)).applyMatrix4(groupMatrix()),
  }, true);

  // the lid: depth only, at the plaza level over the opening (see the header)
  {
    const g = new THREE.PlaneGeometry(2 * HW + 0.02, VT - VH + 0.02); g.rotateX(-Math.PI / 2);
    const lid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true }));
    lid.position.set(...L(UC, 0.0, (VT + VH) / 2)); lid.renderOrder = -1; lid.castShadow = false; lid.receiveShadow = false;
    root.add(lid);
  }

  // ================================================================= ABOVE GROUND: parapets, enclosure wall, paving
  const stone = comp();
  // well parapets: granite, 1.0 m, grey cap; piers at the top; a parapet over the headwall
  for (const s of [-1, 1]) {
    const um = UC + s * (HW + 0.175), len = VT - (VH - 0.35), vm = (VT + VH - 0.35) / 2;
    stone.granite.push(box(0.35, 1.0, len, C.granite, L(um, 0.5, vm)));
    stone.granite.push(box(0.43, 0.07, len + 0.06, C.cap, L(um, 1.035, vm)));
    stone.granite.push(box(0.6, 1.22, 0.6, C.graniteDk, L(UC + s * (HW + 0.3), 0.61, VT - 0.3)), box(0.66, 0.06, 0.66, C.cap, L(UC + s * (HW + 0.3), 1.25, VT - 0.3)));
  }
  stone.granite.push(box(2 * HW, 1.0, 0.35, C.granite, L(UC, 0.5, VH - 0.175)), box(2 * HW + 0.06, 0.07, 0.43, C.cap, L(UC, 1.035, VH - 0.175)));
  // the enclosure wall: rose granite arc (measured), down to the planting bed outside, grey coping
  {
    const WT = M.wall.top_z + 0.04 - Z0, pos = [], col = [], c1 = new THREE.Color(C.granite), c2 = new THREE.Color(C.cap);
    const N = Math.ceil((A1 - A0) / THREE.MathUtils.degToRad(2));
    const quad = (a, b, cc, d, colr) => { pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); for (let i = 0; i < 6; i++) col.push(colr.r, colr.g, colr.b); };
    const P = (r, a, h) => L(wcu + r * Math.cos(a), h, wcv + r * Math.sin(a));
    for (let i = 0; i < N; i++) {
      const a0 = A0 + (A1 - A0) * i / N, a1 = A0 + (A1 - A0) * (i + 1) / N;
      const b0 = bedH(R_OUT) - 0.12, b1 = b0;
      quad(P(R_OUT, a0, b0), P(R_OUT, a1, b1), P(R_OUT, a1, WT - 0.07), P(R_OUT, a0, WT - 0.07), c1);     // outer face
      quad(P(R_IN, a1, -0.2), P(R_IN, a0, -0.2), P(R_IN, a0, WT - 0.07), P(R_IN, a1, WT - 0.07), c1);       // inner face
      quad(P(R_OUT + 0.03, a0, WT), P(R_OUT + 0.03, a1, WT), P(R_IN - 0.03, a1, WT), P(R_IN - 0.03, a0, WT), c2);   // coping top
      quad(P(R_OUT + 0.03, a1, WT - 0.07), P(R_OUT + 0.03, a1, WT), P(R_OUT + 0.03, a0, WT), P(R_OUT + 0.03, a0, WT - 0.07), c2);
      quad(P(R_IN - 0.03, a0, WT - 0.07), P(R_IN - 0.03, a0, WT), P(R_IN - 0.03, a1, WT), P(R_IN - 0.03, a1, WT - 0.07), c2);
      // panel joints on the outer face every ~1.5 m
      if (i % 4 === 0) { const [ju, jv] = [wcu + (R_OUT + 0.005) * Math.cos(a0), wcv + (R_OUT + 0.005) * Math.sin(a0)]; stone.granite.push(box(0.012, WT - 0.07 - b0, 0.012, '#6d5550', L(ju, (WT - 0.07 + b0) / 2, jv))); }
    }
    for (const a of [A0, A1]) {                                  // end faces
      const b = Math.min(-0.2, gh(wcu + R_OUT * Math.cos(a), wcv + R_OUT * Math.sin(a)) - 0.15);
      quad(P(R_IN, a, -0.2), P(R_OUT, a, b), P(R_OUT, a, WT), P(R_IN, a, WT), c1);
    }
    // the planting bed outside the wall: mulch sloping from the wall's foot to a concrete edge, then the lawn
    const cm = new THREE.Color(C.mulch), ce = new THREE.Color(C.conc), posB = [], colB = [];
    const quadB = (a, b, cc, d, colr) => { posB.push(...a, ...b, ...cc, ...a, ...cc, ...d); for (let i = 0; i < 6; i++) colB.push(colr.r, colr.g, colr.b); };
    for (let i = 0; i < N; i++) {
      const a0 = A0 + (A1 - A0) * i / N, a1 = A0 + (A1 - A0) * (i + 1) / N;
      const lawn = a => Math.min(bedH(R_BED) - 0.15, gh(wcu + (R_BED + 0.15) * Math.cos(a), wcv + (R_BED + 0.15) * Math.sin(a)) - 0.1);
      quadB(P(R_OUT, a1, bedH(R_OUT)), P(R_OUT, a0, bedH(R_OUT)), P(R_BED, a0, bedH(R_BED)), P(R_BED, a1, bedH(R_BED)), cm);
      quadB(P(R_BED, a0, bedH(R_BED) + 0.04), P(R_BED + 0.15, a0, bedH(R_BED) + 0.04), P(R_BED + 0.15, a1, bedH(R_BED) + 0.04), P(R_BED, a1, bedH(R_BED) + 0.04), ce);
      quadB(P(R_BED + 0.15, a0, lawn(a0)), P(R_BED + 0.15, a1, lawn(a1)), P(R_BED + 0.15, a1, bedH(R_BED) + 0.04), P(R_BED + 0.15, a0, bedH(R_BED) + 0.04), ce);
      quadB(P(R_BED, a1, bedH(R_BED)), P(R_BED, a0, bedH(R_BED)), P(R_BED, a0, bedH(R_BED) + 0.04), P(R_BED, a1, bedH(R_BED) + 0.04), ce);
    }
    for (const a of [A0, A1]) quadB(P(R_OUT, a, bedH(R_OUT)), P(R_BED + 0.15, a, bedH(R_BED) + 0.04), P(R_BED + 0.15, a, Math.min(-0.3, gh(wcu + R_BED * Math.cos(a), wcv + R_BED * Math.sin(a)) - 0.1)), P(R_OUT, a, -0.3), cm);
    const gb = new THREE.BufferGeometry(); gb.setAttribute('position', new THREE.Float32BufferAttribute(posB, 3)); gb.setAttribute('color', new THREE.Float32BufferAttribute(colB, 3));
    gb.computeVertexNormals(); stone.raw.push([gb, 'bed']);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); stone.raw.push([g, 'graniteDS']);
    // a blank sign panel on the street face near the west end (photo 64: a dark plate there; no lettering)
    const as = A0 + 0.16;
    stone.dark.push(box(1.3, 0.42, 0.04, '#33363a', L(wcu + (R_OUT + 0.03) * Math.cos(as), WT - 0.42, wcv + (R_OUT + 0.03) * Math.sin(as)), [0, Math.atan2(Math.cos(as), -Math.sin(as)), 0]));
  }
  // paving: the plaza level inside the wall and round the canopy, with the opening cut out and a skirt down to
  // the terrain at its edge
  {
    // a grid in (u, v) whose lines include the opening's edges, each cell clipped to the (convex) outline
    const lines = (lo, hi, extra) => { const s = new Set(extra.map(x => +x.toFixed(4))); for (let x = Math.floor(lo); x <= hi; x += 0.5) s.add(x); return [...s].sort((a, b) => a - b); };
    const us = pave.map(p => p[0]), vs = pave.map(p => p[1]);
    const gu = lines(Math.min(...us), Math.max(...us), [UC - HW, UC + HW]), gv = lines(Math.min(...vs), Math.max(...vs), [VH, VT]);
    const pos = [], col = [], cc = new THREE.Color(C.paving);
    for (let i = 0; i < gu.length - 1; i++) for (let j = 0; j < gv.length - 1; j++) {
      const um = (gu[i] + gu[i + 1]) / 2, vm = (gv[j] + gv[j + 1]) / 2;
      if (um > UC - HW && um < UC + HW && vm > VH && vm < VT) continue;           // the opening
      const poly = clipConvex([[gu[i], gv[j]], [gu[i + 1], gv[j]], [gu[i + 1], gv[j + 1]], [gu[i], gv[j + 1]]], pave);
      for (let k = 1; k + 1 < poly.length; k++) for (const [u, v] of [poly[0], poly[k + 1], poly[k]]) { pos.push(...L(u, paveH(u, v), v)); col.push(cc.r, cc.g, cc.b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); stone.raw.push([g, 'paving']);
    for (let k = 0; k < pave.length; k++) {                    // edge skirt down into the terrain
      const [u0, v0] = pave[k], [u1, v1] = pave[(k + 1) % pave.length], len = Math.hypot(u1 - u0, v1 - v0), um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
      stone.paving.push(box(len + 0.05, 0.4, 0.06, C.paving, L(um, paveH(um, vm) - 0.2, vm), [0, Math.atan2(v1 - v0, u1 - u0), 0]));
    }
  }
  build(stone, {
    title: 'Portal walls and plaza', sub: 'Rose granite, grey granite copings; plaza paving',
    html: '<section><h3>Form</h3>A low curved granite wall rings the portal on the 4th St / Hill St side, about 1 m above the plaza and nearly 2 m above the planting bed on the street side. Granite parapets line the well. The plaza north of the portal (art concrete paving by Jacci Den Hartog, CRA/LA) leads in from Hill St and 4th St.</section>',
    note: `Measured (2023 lidar): the wall's arc (centre ${M.wall.centre.join(', ')}, radius ${M.wall.r_outer} m, RMS ${M.wall.rms} m), its top (z ${M.wall.top_z}), the plaza level (z ${M.plaza_z}). Modelled: wall thickness, parapets, joints, paving pattern (not known, drawn plain).`,
    anchor: new THREE.Vector3(...L(wcu, 2, wcv - R_OUT)).applyMatrix4(groupMatrix()),
  });

  // ================================================================= PYLON (station totem, 2013 photo; no lettering)
  {
    const PX = 33.55, PY = -50.55;                             // on the lawn near the corner (photo 64, Commons "Station 2")
    const [pu, pv] = local(PX, PY), pb = gh(pu, pv);
    const py = comp(), face = THREE.MathUtils.degToRad(-35);   // faces the 4th & Hill corner (south-south-east)
    const g = new THREE.Group();
    py.conc.push(box(0.8, 0.22, 0.55, C.conc, [0, 0.07, 0]));
    py.paint.push(box(0.56, 3.55, 0.3, C.pylon, [0, 0.18 + 1.775, 0]));
    for (const s of [-1, 1]) py.steel.push(box(0.04, 3.55, 0.32, C.steel, [s * 0.28, 0.18 + 1.775, 0]));
    py.steel.push(box(0.6, 0.04, 0.34, C.steel, [0, 3.75, 0]));
    for (const s of [-1, 1]) {
      py.paint.push(part(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 28), '#1b1c1e', [0, 3.33, s * 0.155], [Math.PI / 2, 0, 0]));
      py.enamel.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 28), '#f2f1ec', [0, 3.33, s * 0.165], [Math.PI / 2, 0, 0]));   // blank disc
      py.enamel.push(part(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), '#d6232a', [-0.09, 2.62, s * 0.16], [Math.PI / 2, 0, 0]));
      py.enamel.push(part(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), '#8f4f9d', [0.09, 2.62, s * 0.16], [Math.PI / 2, 0, 0]));
    }
    const grp = build(py, {
      title: 'Metro station pylon', sub: 'Pershing Square &middot; B Line (red) and D Line (purple)',
      html: '<section><h3>Form</h3>Free-standing station totem by the 4th &amp; Hill corner: dark panel with stainless edges, the Metro disc at the top and line colours below. Lettering is not modelled.</section>',
      note: 'Modelled from the 5 Nov 2013 photograph (Commons) and a 2013 Commons close-up of a pylon here; position and size estimated, not surveyed.',
      anchor: new THREE.Vector3(...L(pu, pb + 4.2, pv)).applyMatrix4(groupMatrix()),
    });
    root.remove(grp); g.add(grp); grp.position.set(0, 0, 0);
    g.position.set(...L(pu, pb - 0.05, pv)); g.rotation.y = face - H; root.add(g);
  }

  // The procedural groundcover plants tufts at lidar low-cover returns; on this measured hardscape (the
  // platform and plaza paving, the wall itself) those returns are people, bins and the wall's coping, so its
  // instances there are collapsed. Read-only towards the groundcover layer's data; skipped if it is absent.
  ctx.require('groundcover').then(gc => {
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    let n = 0;
    gc.object?.traverse(o => {
      if (!o.isInstancedMesh) return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); const s = ctx.toSite(p), [u, v] = local(s.x, s.y);
        const r = Math.hypot(u - wcu, v - wcv), a = Math.atan2(v - wcv, u - wcu);
        if (inPoly(pave, u, v) || (r > R_IN - 0.1 && r < R_OUT + 0.08 && a > A0 && a < A1)) { o.setMatrixAt(i, zero); n++; }
      }
      o.instanceMatrix.needsUpdate = true;
    });
    console.info(`metro: ${n} groundcover tufts removed from the portal's paving and wall`);
  }).catch(() => {});

  console.info(`metro: plaza ${Z0.toFixed(2)} (measured ${M.plaza_z}), terrain max on the platform ${tmax.toFixed(2)}, ${pickables.length} meshes`);
  return {
    object: root, pickables, priority: 6,
    hover() { return true; },
    select(hit) {
      const d = hit.object.userData.card; if (!d) return false;
      ctx.card.show(`<header><h2>${d.title}</h2><div class="bot">${d.sub}</div></header>${d.html || ''}<section><h3>Measured / modelled</h3>${d.note}</section>`, d.anchor || hit.point);
      return true;
    },
  };

  // ---------------------------------------------------------------- local helpers (need the frame)
  function groupMatrix() { root.updateMatrix(); return root.matrix.clone(); }
  /** Paving outline (local u, v): the wall's inner arc on the south, an ellipse round the canopy on the north. */
  function pavingOutline() {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const a = A0 + (A1 - A0) * i / 40; pts.push([wcu + (R_IN - 0.02) * Math.cos(a), wcv + (R_IN - 0.02) * Math.sin(a)]); }
    const a = M.canopy.semi_axes_outer[0] + 1.6, b = M.canopy.semi_axes_outer[1] + 0.7;
    for (let i = 0; i < 72; i++) { const t = i / 72 * 2 * Math.PI; pts.push([b * Math.cos(t), a * Math.sin(t) + 0.6]); }
    return hull(pts);
  }
}

// ---------------------------------------------------------------- helpers
function hull(P) {
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
/** Sutherland-Hodgman: clip polygon P by the convex polygon K (either winding). */
function clipConvex(P, K) {
  let area = 0; for (let i = 0; i < K.length; i++) { const [a, b] = K[i], [c, d] = K[(i + 1) % K.length]; area += a * d - b * c; }
  const s = Math.sign(area);
  let out = P;
  for (let i = 0; i < K.length && out.length; i++) {
    const A = K[i], B = K[(i + 1) % K.length], inp = out; out = [];
    const side = p => s * ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) >= 0;
    const cut = (p, q) => { const d1 = (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]), d2 = (B[0] - A[0]) * (q[1] - A[1]) - (B[1] - A[1]) * (q[0] - A[0]), t = d1 / (d1 - d2); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
    for (let k = 0; k < inp.length; k++) {
      const p = inp[k], q = inp[(k + 1) % inp.length], ip = side(p), iq = side(q);
      if (ip) out.push(p);
      if (ip !== iq) out.push(cut(p, q));
    }
  }
  return out;
}
function inPoly(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  return c;
}
/** Tapered box from A to B, section [w, d] at A and [w, d] at B (w across in the plane of the column). */
function tbox(A, B, s0, s1, c) {
  const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B), d = b.clone().sub(a), Ln = d.length();
  const g = new THREE.BoxGeometry(1, Ln, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / Ln + 0.5; p.setX(i, p.getX(i) * (s0[0] + (s1[0] - s0[0]) * t)); p.setZ(i, p.getZ(i) * (s0[1] + (s1[1] - s0[1]) * t)); }
  g.computeVertexNormals();
  // keep the section's "w" horizontal and across the column's lean
  const up = d.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  const xAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(q), horiz = new THREE.Vector3(-up.z, 0, up.x).normalize();
  if (horiz.lengthSq() > 0.5) { const ang = Math.atan2(xAxis.clone().cross(horiz).dot(up), xAxis.dot(horiz)); q.premultiply(new THREE.Quaternion().setFromAxisAngle(up, ang)); }
  return { g, c, m: new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)) };
}
function cylBetween(A, B, r, c) {
  const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B), d = b.clone().sub(a);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  return { g: new THREE.CylinderGeometry(r, r, d.length(), 12), c, m: new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)) };
}
/** A sloped cap for the mast head: w x d at the base, rising h on one side (the outer, south side). */
function wedgeCap(w, d, h) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(d / 2, h), new THREE.Vector2(-d / 2, 0.05)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
  return g;
}
function colored(g, colour) {
  const c = new THREE.Color(colour), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** World-space tri-planar detail: modulates albedo and roughness by a CC0 texture's luminance. */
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

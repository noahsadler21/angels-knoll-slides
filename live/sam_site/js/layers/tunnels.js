// type "tunnels": road-tunnel portals and road bridge decks (data/tunnels.json, _build/build_ground.py).
//
// Portal: found where an OSM tunnel=yes road meets a lidar cliff. Measured: where (OSM way end +
// lidar cliff foot), the road grade (lidar ground on the open side), the hill top above. Inferred:
// opening width (OSM man_made=tunnel outline less piers), clear height (ASSUMED), the interior.
// Each portal is a concrete headwall with the opening cut through it, a dark tube receding into the
// hill with a row of ceiling lights, and a cut-out box handed to the terrain so the hillside mesh
// (which the lidar draws as a solid cliff across the mouth) is not drawn inside the opening.
//
// Bridge: OSM bridge=yes road centreline with the deck top measured from lidar class-17 returns;
// drawn as a 1.2 m slab with parapets (thickness and parapets inferred).

const TUBE_LEN = 70;

function openingShape(THREE, p) {
  const w = p.width / 2, h = p.clear, s = new THREE.Shape();
  if (p.shape === 'arch') {
    // segmental arch: vertical sides to the springing, then an arc to the crown
    const spring = p.spring ?? h * 0.62, rise = h - spring;
    const R = (w * w + rise * rise) / (2 * rise), cy = h - R, a0 = Math.atan2(spring - cy, w);
    s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, spring);
    s.absarc(0, cy, R, a0, Math.PI - a0, false);
    s.lineTo(-w, 0);
  } else {
    const c = Math.min(0.9, h * 0.15);       // chamfered soffit corners
    s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h - c); s.lineTo(w - c, h); s.lineTo(-w + c, h); s.lineTo(-w, h - c); s.lineTo(-w, 0);
  }
  return s;
}

const tubeVert = `varying vec3 vL; varying vec3 vN;
  void main() { vL = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const tubeFrag = `varying vec3 vL; varying vec3 vN; uniform float uW; uniform float uH; uniform vec3 uDay;
  float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  void main() {
    float d = max(vL.z, 0.0);
    bool floorF = vN.y < -0.5;               // BackSide: the floor's outward normal points down
    vec3 base = floorF ? vec3(0.055, 0.055, 0.058) : vec3(0.42, 0.41, 0.38);
    if (!floorF) {                           // wall tile courses / grime band at the foot
      base *= 0.85 + 0.15 * step(0.04, fract(vL.y / 0.3)) ;
      base *= mix(0.45, 1.0, smoothstep(0.0, 1.2, vL.y));
    } else {                                 // lane lines
      float lx = abs(fract(vL.x / (uW / 2.0) + 0.5) - 0.5) * (uW / 2.0);
      base += vec3(0.25, 0.22, 0.12) * (1.0 - smoothstep(0.06, 0.09, lx)) * step(0.5, fract(vL.z / 6.0)) * step(abs(vL.x), uW * 0.4);
    }
    // daylight falls off a few metres in; then only the tunnel's own lights
    float day = exp(-d / 7.0);
    float lit = 0.05 + 0.06 * (0.5 + 0.5 * cos(vL.z * 6.2832 / 6.0));
    vec3 c = base * (uDay * day + vec3(1.0, 0.93, 0.8) * lit);
    // luminaires: a strip along the soffit, one every 6 m
    float strip = (1.0 - smoothstep(0.15, 0.3, abs(vL.x))) * step(uH - 0.35, vL.y) * (1.0 - smoothstep(0.6, 0.9, abs(fract(vL.z / 6.0) - 0.5) * 6.0));
    c += vec3(3.2, 3.0, 2.6) * strip;
    c *= mix(1.0, 0.25, smoothstep(30.0, ${TUBE_LEN - 2}.0, d));   // the far end recedes into the dark
    gl_FragColor = vec4(c, 1.0);
  }`;

export async function load(ctx, spec) {
  const { THREE } = ctx;
  const data = await ctx.json(spec.file);
  const terrain = await ctx.require('terrain');
  const group = new THREE.Group();
  group.name = 'tunnels';
  const texLoader = new THREE.TextureLoader();
  const conc = await texLoader.loadAsync(ctx.DATA + 'assets/concrete_wall_008_diff_1k.jpg');
  const concN = await texLoader.loadAsync(ctx.DATA + 'assets/concrete_wall_008_nor_1k.jpg');
  for (const t of [conc, concN]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  conc.colorSpace = THREE.SRGBColorSpace;
  const wallMat = new THREE.MeshStandardMaterial({ map: conc, normalMap: concN, color: '#8a93a0', roughness: 0.9 });   // blue-grey tint cancels the texture's beige
  const cutouts = [], pickables = [];

  for (const p of data.portals) {
    const node = new THREE.Group();
    node.position.copy(ctx.toWorld(p.x, p.y, p.z_road));
    // local +Z into the tunnel, +X across, +Y up
    const dz = new THREE.Vector3(p.dir[0], 0, -p.dir[1]).normalize();
    const dx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dz).normalize();
    node.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dx, new THREE.Vector3(0, 1, 0), dz));
    node.updateMatrixWorld(true);

    const hole = openingShape(THREE, p);
    // headwall: from below the road to a parapet 1 m over the hill top, 3 m wider each side
    const hw = p.width / 2 + 3.0, top = Math.max(p.hill_z - p.z_road + 1.0, p.clear + 1.5);
    const outer = new THREE.Shape();
    outer.moveTo(-hw, -2.5); outer.lineTo(hw, -2.5); outer.lineTo(hw, top); outer.lineTo(-hw, top); outer.lineTo(-hw, -2.5);
    outer.holes.push(hole);
    const hg = new THREE.ExtrudeGeometry(outer, { depth: 2.6, bevelEnabled: false });
    hg.translate(0, 0, -0.5);
    // texture coordinates in metres / 3.5
    const uv = hg.attributes.uv, pos = hg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + pos.getZ(i)) / 3.5, pos.getY(i) / 3.5);
    const head = new THREE.Mesh(hg, wallMat);
    head.castShadow = head.receiveShadow = true;
    head.userData.portal = p;
    // the soffit band over the opening, a slightly proud coping at the top
    const cop = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.4, 0.35, 0.9), wallMat);
    cop.position.set(0, top + 0.17, 0.0); cop.castShadow = true;

    // A building passage climbs through its mouth: tilt the tube (and its terrain cut) by the grade.
    const tilt = -Math.atan(p.grade || 0);
    const tg = new THREE.ExtrudeGeometry(hole, { depth: p.length ?? TUBE_LEN, bevelEnabled: false, curveSegments: 24 });
    const tube = new THREE.Mesh(tg, new THREE.ShaderMaterial({
      vertexShader: tubeVert, fragmentShader: tubeFrag, side: THREE.BackSide,
      uniforms: { uW: { value: p.width }, uH: { value: p.clear }, uDay: { value: new THREE.Color(0.55, 0.56, 0.58) } },
    }));
    tube.position.z = -0.5;          // flush with the headwall face: its floor is the threshold
    tube.rotation.x = tilt;
    node.add(head, cop, tube);
    group.add(node);
    pickables.push(head);

    // Terrain cut-outs (local boxes: centre, half size):
    //  1. the opening, from the headwall face 19 m into the hill, down below the road (the tube's
    //     floor replaces the lidar road there);
    //  2. the opening's air space forward 8 m, above the kerb line, where the 0.5 m cliff leans out.
    const boxes = [
      [[0, p.clear / 2 - 1.5, 9.05], [p.width / 2 - 0.02, p.clear / 2 + 1.5 - 0.02, 9.5]],
      [[0, (p.clear + 0.25) / 2, -4.0], [p.width / 2 - 0.02, (p.clear - 0.25) / 2, 4.0]],
    ];
    // (A third box cutting cliff that stands proud of the headwall either side of the opening was
    // tried and removed: it opened see-through holes into the hill's underside at its ends.)
    for (const [bi, [c, h]] of boxes.entries()) {
      const M = node.matrixWorld.clone();
      if (bi === 0 && tilt) M.multiply(new THREE.Matrix4().makeRotationX(tilt));   // follows the tube's grade
      const inv = M.multiply(new THREE.Matrix4().makeTranslation(...c)).invert();
      cutouts.push({ inv, half: new THREE.Vector3(...h) });
    }
  }
  terrain.setCutouts?.(cutouts);

  // ---- bridges
  for (const b of data.bridges) {
    const P = b.pts.map(([x, y, z]) => ctx.toWorld(x, y, z));
    if (P.length < 2) continue;
    const pos = [], col = [], idx = [];
    const w = b.width / 2, T = 1.2, par = 1.05;
    // cross-section (local x across, y up), drawn as a strip per edge of the section polygon
    const sec = [[-w - 0.25, par], [-w, par], [-w, 0], [w, 0], [w, par], [w + 0.25, par], [w + 0.25, -T], [-w - 0.25, -T]];
    // linear albedo per section EDGE (edge k runs from sec[k] to sec[k+1]): parapet concrete,
    // asphalt deck, soffit
    const C = [0.22, 0.215, 0.2], tint = [C, C, [0.05, 0.05, 0.052], C, C, C, [0.12, 0.118, 0.11], C];
    const up = new THREE.Vector3(0, 1, 0);
    const S = sec.length;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)];
      const t = new THREE.Vector3().subVectors(c, a); t.y = 0; t.normalize();
      const n = new THREE.Vector3().crossVectors(up, t).normalize();
      for (let s = 0; s < S; s++) for (const e of [sec[s], sec[(s + 1) % S]]) {   // own vertices per edge: flat faces
        pos.push(P[i].x + n.x * e[0], P[i].y + e[1], P[i].z + n.z * e[0]);
        col.push(...tint[s]);
      }
    }
    for (let i = 0; i < P.length - 1; i++) for (let s = 0; s < S; s++) {
      const a = (i * S + s) * 2, b2 = a + 1, c = a + S * 2, d = b2 + S * 2;
      idx.push(a, c, b2, b2, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = true;
    m.userData.bridge = b;
    group.add(m);
    pickables.push(m);
  }

  return {
    object: group, pickables, priority: 2,
    hover: () => true,
    select(hit) {
      const p = hit.object.userData.portal, b = hit.object.userData.bridge;
      if (p) ctx.card.show(portalCard(p), hit.point);
      else if (b) ctx.card.show(bridgeCard(b), hit.point);
      else return false;
      return true;
    },
  };
}

function portalCard(p) {
  return `<header><h2>${p.name || p.street || 'Road tunnel'}</h2><div class="bot">${p.street || ''} portal</div>
    <span class="tag good">Position measured</span><span class="tag warn">Opening size inferred</span></header>
  <section><dl>
    <dt>Road at portal</dt><dd>${p.z_road.toFixed(2)} m NAVD88 (lidar)</dd>
    <dt>Hill above</dt><dd>${p.hill_z.toFixed(2)} m (${(p.hill_z - p.z_road).toFixed(1)} m over the road, lidar)</dd>
    <dt>Opening</dt><dd>${p.width} m wide, ${p.clear} m clear (assumed)</dd>
    ${p.kind === 'building_passage' ? `<dt>Passage</dt><dd>Road runs under a building (OSM building_passage), ${(100 * p.grade).toFixed(1)}% grade into the mouth; headwall ${p.headwall} (assumed)</dd>` : ''}
    <dt>Lanes (OSM)</dt><dd>${p.lanes || '-'}${p.oneway === 'yes' ? ', one way' : ''}</dd>
  </dl></section>
  <section class="src">Measured: ${p.measured}. Inferred: ${p.inferred}. OSM way ${p.osm_way} (c) OpenStreetMap contributors, ODbL; lidar USGS 3DEP 2023.</section>`;
}

function bridgeCard(b) {
  return `<header><h2>${b.name || 'Road bridge'}</h2><div class="bot">Bridge deck</div>
    <span class="tag good">Deck height measured</span></header>
  <section><dl><dt>Width</dt><dd>${b.width} m</dd><dt>Deck from lidar</dt><dd>${Math.round(b.measured_fraction * 100)}% of its length</dd></dl></section>
  <section class="src">${b.source}. Slab thickness (1.2 m) and parapets are drawn, not measured. OSM way ${b.osm_way}, ODbL.</section>`;
}

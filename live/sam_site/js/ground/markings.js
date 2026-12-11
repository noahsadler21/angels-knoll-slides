// Painted road markings as thin draped ribbons (crisp at any distance, unlike the 0.3 m photo).
// Geometry comes from data/road_markings.json (_build/build_surfaces.py): positions follow OSM
// streets, crossings and lane counts, but the line layout, dash pattern, bar spacing and stop bars
// are RULES, not a survey. Paint wear is generated noise.
//
// Each ribbon: [colour 'w'|'y', width m, x0, y0, x1, y1, ...] in site metres. It is cut into
// <= 0.5 m pieces and draped 12 mm over ctx.groundAt (kerb-aware), with a polygon offset.

const PAINT = { w: [0.78, 0.78, 0.75], y: [0.80, 0.55, 0.09] };     // linear albedo of fresh paint
const STEP = 0.5, LIFT = 0.012;

export function buildMarkings(ctx, ribbons) {
  const { THREE } = ctx;
  const pos = [], col = [], rib = [], idx = [];
  const v = new THREE.Vector3();
  let nv = 0;
  ribbons.forEach((r, ri) => {
    const [c, w] = r;
    const P = [];
    for (let k = 2; k + 1 < r.length; k += 2) P.push([r[k], r[k + 1]]);
    // densify
    const Q = [P[0]];
    for (let k = 1; k < P.length; k++) {
      const [ax, ay] = P[k - 1], [bx, by] = P[k];
      const L = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(L / STEP));
      for (let s = 1; s <= m; s++) Q.push([ax + (bx - ax) * s / m, ay + (by - ay) * s / m]);
    }
    if (Q.length < 2) return;
    const rgb = PAINT[c] || PAINT.w, seed = (ri * 0.6180339) % 1;
    let along = 0;
    for (let k = 0; k < Q.length; k++) {
      const a = Q[Math.max(0, k - 1)], b = Q[Math.min(Q.length - 1, k + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const nx = -ty * w / 2, ny = tx * w / 2;
      if (k > 0) along += Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]);
      for (const s of [-1, 1]) {
        const x = Q[k][0] + nx * s, y = Q[k][1] + ny * s;
        ctx.toWorld(x, y, ctx.groundAt(x, y) + LIFT, v);
        pos.push(v.x, v.y, v.z);
        col.push(rgb[0], rgb[1], rgb[2]);
        rib.push(along, s, seed);
      }
      if (k > 0) {
        const o = nv + (k - 1) * 2;
        idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
    nv += Q.length * 2;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aRib', new THREE.Float32BufferAttribute(rib, 3));
  g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeVertexNormals();
  // the ribbons lie on the ground: the normal is "up" regardless of winding
  const nrm = g.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  g.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.62, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRib; varying vec3 vRib; varying vec3 vMW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRib = aRib; vMW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRib; varying vec3 vMW;
        float mh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        float mn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 q = vMW.xz;
          float d = distance(cameraPosition, vMW);
          // generated wear: worn patches (traffic), fine flaking, and the asphalt grain showing through
          float big = mn(q * 0.9 + vRib.z * 40.0) * 0.6 + mn(q * 2.7) * 0.4;
          float fine = mn(q * 9.0) * 0.55 + mn(q * 27.0) * 0.45;
          float wear = smoothstep(0.52, 0.9, big + 0.25 * vRib.z) * 0.75 + smoothstep(0.6, 0.9, fine) * 0.45;
          wear = clamp(wear, 0.0, 0.9) * (1.0 - smoothstep(25.0, 80.0, d) * 0.6);
          diffuseColor.rgb *= 0.86 + 0.14 * mn(q * 7.0);
          // soft edge (a few mm) so the ribbon does not look cut out; MSAA handles the rest
          float e = abs(vRib.y), fw = fwidth(vRib.y);
          float edge = 1.0 - smoothstep(1.0 - 1.5 * fw, 1.0, e);
          diffuseColor.a = (1.0 - wear) * edge * (1.0 - smoothstep(180.0, 380.0, d));
        }`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'road_markings';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

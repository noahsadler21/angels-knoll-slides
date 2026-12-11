// type "fence": the chain-link perimeter fence (about 2.4 m, in place since 2013) around the parcel ring in
// data/parcel.json. Posts every ~3 m, a top rail, and one semi-transparent mesh strip (alpha-tested canvas texture).
import * as THREE from 'three';
import { alphaTexture, ringContains } from '../geo.js';
import { merge, box, cyl, stdMat } from './furniture.js';

const H = 2.4, POST = 3.0;

export async function load(ctx, spec) {
  const ring = (await ctx.json('parcel.json')).ring;
  // chain-link: diamonds, 2 px wires on a 32 px tile (tile = 0.4 m)
  const tex = alphaTexture(THREE, 64, 64, (g, w, h) => {
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.2;
    g.beginPath();
    for (const [x0, y0, x1, y1] of [[0, 0, 64, 64], [0, 64, 64, 0], [-32, 32, 32, 96], [32, -32, 96, 32], [-32, 32, 32, -32], [32, 96, 96, 32]]) { g.moveTo(x0, y0); g.lineTo(x1, y1); }
    // second diamond lattice at half pitch
    for (const [x0, y0, x1, y1] of [[0, 32, 32, 0], [32, 0, 64, 32], [64, 32, 32, 64], [32, 64, 0, 32]]) { g.moveTo(x0, y0); g.lineTo(x1, y1); }
    g.stroke();
  }, [150, 155, 158]);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;

  // collect the ring as a polyline resampled to <= 3 m segments
  const pts = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / POST));
    for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
  }
  // The Metro portal (SE corner) stands OUTSIDE the fence in the 2013 / 2018 photographs although it is
  // inside the parcel line, so the fence leaves the boundary near it and arcs round it on the parcel side.
  const furniture = await ctx.json('furniture.json').catch(() => []);
  const portal = furniture.find(f => f.type === 'metro_portal');
  if (portal) {
    const R = 8.5, NEAR = 20;
    const d = p => Math.hypot(p[0] - portal.x, p[1] - portal.y);
    const near = pts.map(p => d(p) < NEAR);
    const i0 = near.indexOf(true), i1 = near.lastIndexOf(true);
    if (i0 > 0 && i1 > i0 && i1 < pts.length - 1) {
      const A = pts[i0 - 1], B = pts[i1 + 1];
      const a0 = Math.atan2(A[1] - portal.y, A[0] - portal.x), a1 = Math.atan2(B[1] - portal.y, B[0] - portal.x);
      // Two ways round the portal; take the one that runs deeper into the parcel (both may be inside it),
      // so the portal ends up on the street side of the fence.
      let sweep = a1 - a0; if (sweep > Math.PI) sweep -= 2 * Math.PI; if (sweep < -Math.PI) sweep += 2 * Math.PI;
      const depth = (x, y) => {                 // signed distance to the parcel line, + inside
        let best = Infinity;
        for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
          const [xi, yi] = ring[k], [xj, yj] = ring[j], dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy;
          const t = L2 ? Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / L2)) : 0;
          best = Math.min(best, Math.hypot(x - xi - t * dx, y - yi - t * dy));
        }
        return ringContains(ring, x, y) ? best : -best;
      };
      const other = sweep > 0 ? sweep - 2 * Math.PI : sweep + 2 * Math.PI;
      const at = s => depth(portal.x + Math.cos(a0 + s / 2) * R, portal.y + Math.sin(a0 + s / 2) * R);
      if (at(other) > at(sweep)) sweep = other;
      const n = Math.max(6, Math.ceil(Math.abs(sweep) * R / POST));
      const arc = [];
      for (let k = 1; k < n; k++) { const a = a0 + sweep * k / n; arc.push([portal.x + Math.cos(a) * R, portal.y + Math.sin(a) * R]); }
      pts.splice(i0, i1 - i0 + 1, ...arc);
    }
  }
  pts.push(pts[0]);
  const pos = [], uv = [], idx = [], posts = [];
  let u = 0;
  const wv = new THREE.Vector3();
  const base = pts.map(p => ctx.groundAt(p[0], p[1]));
  for (let i = 0; i < pts.length; i++) {
    if (i) u += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const g = base[i] - 0.05;
    ctx.toWorld(pts[i][0], pts[i][1], g, wv); pos.push(wv.x, wv.y, wv.z); uv.push(u / 0.4, 0);
    ctx.toWorld(pts[i][0], pts[i][1], g + H - 0.1, wv); pos.push(wv.x, wv.y, wv.z); uv.push(u / 0.4, (H - 0.1) / 0.4);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    ctx.toWorld(pts[i][0], pts[i][1], g, wv);
    posts.push(wv.clone());
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.35, side: THREE.DoubleSide, color: '#b8bdc0', metalness: 0.6, roughness: 0.5 }));
  mesh.receiveShadow = true;

  // posts (instanced) and the top rail (one thin strip)
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.05, H, 6), new THREE.MeshStandardMaterial({ color: '#8d9296', metalness: 0.6, roughness: 0.45 }), posts.length);
  const m4 = new THREE.Matrix4();
  posts.forEach((p, i) => post.setMatrixAt(i, m4.makeTranslation(p.x, p.y + H / 2 - 0.05, p.z)));
  post.castShadow = true; post.instanceMatrix.needsUpdate = true; post.frustumCulled = false;
  const railPos = [], railIdx = [];
  for (let i = 0; i < posts.length; i++) {
    railPos.push(posts[i].x, posts[i].y + H - 0.05, posts[i].z, posts[i].x, posts[i].y + H - 0.1, posts[i].z);
    if (i) { const a = (i - 1) * 2; railIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3)); rg.setIndex(railIdx);
  const rail = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#7d8286', side: THREE.DoubleSide }));

  const group = new THREE.Group(); group.name = 'parcel-fence';
  group.add(mesh, post, rail);
  const v = new THREE.Vector3();
  return {
    object: group, pickables: [mesh], priority: 3,
    hover() { return true; },
    select(hit) {
      ctx.card.show('<header><h2>Perimeter fence</h2><div class="bot">Inferred: drawn along the parcel boundary</div></header><section><h3>Note</h3>Chain-link, about 2.4 m, posts about every 3 m. Fenced since 2013 (see 50_Visual-Record). Height and exact line are not surveyed.</section>', hit.point);
      return true;
    },
  };
}

// type "furniture": street furniture from data/furniture.json (OSM positions, or inferred where OSM has none;
// built by _build/build_furniture.py). One InstancedMesh per type (plus a small unlit "glow" mesh for lenses).
// Everything is simple low-poly with plain PBR; no text anywhere. The Metro portal is drawn by metro.js from
// the same file; Angels Flight by angelsflight.js (data/angels_flight.json).
import * as THREE from 'three';

// ---------------------------------------------------------------- tiny geometry kit (shared with metro.js)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function part(geo, colour, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e);
  return { g: geo, c: colour, m: new THREE.Matrix4().compose(new THREE.Vector3(...p), _q.clone(), new THREE.Vector3(...s)) };
}
export const box = (w, h, d, c, p, r, s) => part(new THREE.BoxGeometry(w, h, d), c, p, r, s);
export const cyl = (rt, rb, h, c, p, r, seg = 10) => part(new THREE.CylinderGeometry(rt, rb, h, seg), c, p, r);
/** A box of cross-section t x t (or [tw, td]) running from a to b. */
export function strut(a, b, t, c) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  const [tw, td] = Array.isArray(t) ? t : [t, t];
  return { g: new THREE.BoxGeometry(tw, L, td), c, m: new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)) };
}
/** Merge parts into one non-indexed geometry with a linear vertex colour attribute. */
export function merge(parts) {
  const pos = [], nor = [], col = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(), nm = new THREE.Matrix3();
  for (const { g, m, c: colour } of parts) {
    const ng = g.index ? g.toNonIndexed() : g;
    const P = ng.attributes.position, N = ng.attributes.normal;
    nm.getNormalMatrix(m); c.set(colour);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
export const stdMat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, ...o });

// ---------------------------------------------------------------- the types
const GREY_GREEN = '#8f9c91', GALV = '#8c9195', DARK = '#1c1f22';

function armBetween(a, b, r, c) { return strut(a, b, r * 2, c); }

const TYPES = {
  streetlamp: {
    label: 'Street light',
    body: () => [
      cyl(0.17, 0.2, 0.7, GREY_GREEN, [0, 0.35, 0]),
      cyl(0.065, 0.12, 8.8, GREY_GREEN, [0, 0.7 + 4.4, 0]),
      armBetween([0, 8.7, 0], [2.4, 9.25, 0], 0.045, GREY_GREEN),
      box(0.95, 0.16, 0.38, '#a3aaa5', [2.35, 9.3, 0]),
      box(0.5, 0.1, 0.3, '#a3aaa5', [1.85, 9.26, 0]),
    ],
    glow: () => [box(0.8, 0.03, 0.3, '#d9d7c4', [2.4, 9.2, 0])],
  },
  signal: {
    label: 'Traffic signal',
    body: () => {
      const p = [
        cyl(0.16, 0.2, 0.5, GALV, [0, 0.25, 0]),
        cyl(0.09, 0.15, 6.0, GALV, [0, 3.4, 0]),
        armBetween([0, 5.7, 0], [6.4, 6.05, 0], 0.06, GALV),
        box(0.45, 0.9, 0.35, '#7c8186', [0.3, 1.4, 0.2]),          // controller cabinet
        box(0.5, 0.5, 0.3, DARK, [0.28, 2.7, 0]),                  // pedestrian head
      ];
      for (const x of [3.2, 5.6]) {
        p.push(box(0.34, 1.05, 0.3, DARK, [x, 5.2, 0]));
        p.push(box(0.5, 1.25, 0.04, DARK, [x, 5.2, -0.17]));       // back plate
        for (const dy of [0.35, 0, -0.35]) p.push(box(0.3, 0.05, 0.14, DARK, [x, 5.2 + dy + 0.17, 0.2]));  // visors
      }
      return p;
    },
    glow: () => {
      const p = [box(0.34, 0.34, 0.05, '#8d8d86', [0.28, 2.7, 0.16])];
      for (const x of [3.2, 5.6]) {
        p.push(cyl(0.11, 0.11, 0.05, '#7a1818', [x, 5.55, 0.17], [Math.PI / 2, 0, 0], 12));
        p.push(cyl(0.11, 0.11, 0.05, '#6b5210', [x, 5.2, 0.17], [Math.PI / 2, 0, 0], 12));
        p.push(cyl(0.11, 0.11, 0.05, '#145c33', [x, 4.85, 0.17], [Math.PI / 2, 0, 0], 12));
      }
      return p;
    },
  },
  hydrant: {
    label: 'Fire hydrant',
    body: () => [
      cyl(0.14, 0.15, 0.1, '#7a6a2a', [0, 0.05, 0]),
      cyl(0.1, 0.11, 0.5, '#e0b21c', [0, 0.35, 0]),
      cyl(0.12, 0.12, 0.05, '#e0b21c', [0, 0.62, 0]),
      part(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#b9bec2', [0, 0.64, 0]),
      cyl(0.045, 0.045, 0.34, '#b9bec2', [0, 0.42, 0], [0, 0, Math.PI / 2], 8),
      cyl(0.06, 0.06, 0.2, '#b9bec2', [0, 0.36, 0.12], [Math.PI / 2, 0, 0], 8),
    ],
  },
  bench: {
    label: 'Bench',
    body: () => [
      box(1.8, 0.06, 0.45, '#8b5a2b', [0, 0.45, 0]),
      box(1.8, 0.4, 0.05, '#8b5a2b', [0, 0.78, -0.2], [-0.12, 0, 0]),
      box(0.06, 0.45, 0.45, '#2b2e30', [-0.8, 0.225, 0]),
      box(0.06, 0.45, 0.45, '#2b2e30', [0.8, 0.225, 0]),
      box(0.06, 0.3, 0.45, '#2b2e30', [-0.88, 0.62, 0]),
      box(0.06, 0.3, 0.45, '#2b2e30', [0.88, 0.62, 0]),
    ],
  },
  bin: {
    label: 'Waste bin',
    body: () => [cyl(0.3, 0.27, 0.9, '#2f3b34', [0, 0.45, 0], [0, 0, 0], 14), cyl(0.32, 0.32, 0.06, '#1d2420', [0, 0.93, 0], [0, 0, 0], 14)],
  },
  bollard: {
    label: 'Bollard',
    body: () => [cyl(0.1, 0.1, 0.9, '#9a9ea2', [0, 0.45, 0], [0, 0, 0], 10), part(new THREE.SphereGeometry(0.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#9a9ea2', [0, 0.9, 0])],
  },
  bus_stop: {
    label: 'Bus stop',
    body: () => [
      cyl(0.04, 0.045, 3.3, '#8c9195', [0, 1.65, 0], [0, 0, 0], 8),
      box(0.04, 0.6, 0.5, '#2b5aa6', [0, 2.85, 0.28]),
      box(0.045, 0.3, 0.3, '#e8eaec', [0, 2.9, 0.28]),
    ],
  },
};

const NOTE = { osm: 'Measured: position from OpenStreetMap', inferred: 'Inferred: placed by rule, not surveyed' };

export async function load(ctx, spec) {
  const items = await ctx.json(spec.file || 'furniture.json');
  const group = new THREE.Group(); group.name = 'furniture';
  const pickables = [];
  const counts = {};
  const dummy = new THREE.Object3D();
  for (const [type, def] of Object.entries(TYPES)) {
    const list = items.filter(i => i.type === type);
    if (!list.length) continue;
    counts[type] = list.length;
    const meshes = [];
    const bodyGeo = merge(def.body());
    const body = new THREE.InstancedMesh(bodyGeo, stdMat(), list.length);
    meshes.push(body);
    if (def.glow) meshes.push(new THREE.InstancedMesh(merge(def.glow()), new THREE.MeshBasicMaterial({ vertexColors: true }), list.length));
    list.forEach((it, k) => {
      const gz = ctx.groundAt(it.x, it.y);
      ctx.toWorld(it.x, it.y, gz, dummy.position);
      dummy.rotation.set(0, it.heading || 0, 0); dummy.updateMatrix();
      for (const m of meshes) m.setMatrixAt(k, dummy.matrix);
    });
    for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.frustumCulled = false; group.add(m); }
    body.castShadow = true; body.receiveShadow = true;
    body.userData = { type, list, label: def.label };
    pickables.push(body);
  }

  const v = new THREE.Vector3();
  const html = (it, label) => `<header><h2>${label}</h2><div class="bot">${NOTE[it.source]}</div></header>
    <section><h3>Source</h3>${it.source === 'osm' ? 'OpenStreetMap' + (it.osm_id ? ' node ' + it.osm_id : '') : 'Rule-based placement' + (it.note ? ' (' + it.note + ')' : '')}${it.name ? '<br>' + it.name : ''}</section>`;
  return {
    object: group, pickables, priority: 5, counts,
    hover() { return true; },
    select(hit) {
      const { list, label } = hit.object.userData, it = list[hit.instanceId];
      if (!it) return false;
      ctx.toWorld(it.x, it.y, ctx.groundAt(it.x, it.y) + 2, v);
      ctx.card.show(html(it, label), v);
      return true;
    },
  };
}

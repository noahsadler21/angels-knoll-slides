// type "groundcover": grass and low shrubs planted where the lidar measured them.
//
// Every low-cover return (0.15-0.5 m above ground) inside the parcel becomes a grass tuft, and
// every shrub return (0.5-2 m) a larger weedy clump. Heights follow the return's height above
// ground; colour is the NAIP orthophoto at that spot, so dry ground reads dry. Bare paths stay bare
// because the lidar found nothing there. The plants are generic (no herbaceous survey exists);
// their locations, density and height are measured.
import { ringContains, rng, alphaTexture, foliageLighting } from '../geo.js';

function bladeTexture(THREE, seed, { blades = 70, curl = 0.25 } = {}) {
  const rand = rng(seed);
  return alphaTexture(THREE, 256, 256, g => {
    for (let i = 0; i < blades; i++) {
      const x0 = 128 + (rand() - 0.5) * 170, h = 110 + rand() * 140, lean = (rand() - 0.5) * 120 * curl * 4;
      const v = 205 + rand() * 50;
      g.strokeStyle = `rgb(${v},${v * (0.93 + rand() * 0.05)},${v * (0.76 + rand() * 0.1)})`;
      g.lineWidth = 1 + rand() * 1.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, 256); g.quadraticCurveTo(x0 + lean * 0.3, 256 - h * 0.6, x0 + lean, 256 - h); g.stroke();
    }
  }, [220, 210, 175]);
}

function tuftGeometry(THREE, planes = 3) {
  const parts = [];
  for (let i = 0; i < planes; i++) {
    const p = new THREE.PlaneGeometry(1, 1, 1, 2);
    p.translate(0, 0.5, 0);
    p.rotateY((i / planes) * Math.PI);
    parts.push(p);
  }
  // merge by hand (all PlaneGeometry, same attributes)
  const g = new THREE.BufferGeometry();
  const attrs = ['position', 'normal', 'uv'];
  for (const a of attrs) {
    const arrs = parts.map(p => p.getAttribute(a).array);
    const out = new Float32Array(arrs.reduce((s, x) => s + x.length, 0));
    let o = 0; for (const x of arrs) { out.set(x, o); o += x.length; }
    g.setAttribute(a, new THREE.BufferAttribute(out, parts[0].getAttribute(a).itemSize));
  }
  const idx = []; let base = 0;
  for (const p of parts) { for (const i of p.index.array) idx.push(i + base); base += p.getAttribute('position').count; }
  g.setIndex(idx);
  // Normals point up so the tufts light like a lawn surface, not like vertical cards.
  const nrm = g.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return g;
}

export async function load(ctx, spec) {
  const { THREE } = ctx;
  const cloud = await ctx.require('cloud');
  const img = await ctx.require('imagery');
  const { P, L, HAG, n } = cloud.raw;
  const ring = cloud.ring;

  // NAIP pixels over the parcel, for per-tuft colour.
  const [bx0, by0, bx1, by1] = img.bounds;
  const W = img.texture.image.width, H = img.texture.image.height;
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const px0 = Math.floor((Math.min(...xs) - bx0) / (bx1 - bx0) * W), px1 = Math.ceil((Math.max(...xs) - bx0) / (bx1 - bx0) * W);
  const py0 = Math.floor((1 - (Math.max(...ys) - by0) / (by1 - by0)) * H), py1 = Math.ceil((1 - (Math.min(...ys) - by0) / (by1 - by0)) * H);
  const cv = document.createElement('canvas'); cv.width = px1 - px0; cv.height = py1 - py0;
  const g2 = cv.getContext('2d', { willReadFrequently: true });
  g2.drawImage(img.texture.image, px0, py0, cv.width, cv.height, 0, 0, cv.width, cv.height);
  const pix = g2.getImageData(0, 0, cv.width, cv.height).data;
  const naipAt = (x, y, out) => {
    const i = Math.min(cv.width - 1, Math.max(0, Math.floor((x - bx0) / (bx1 - bx0) * W) - px0));
    const j = Math.min(cv.height - 1, Math.max(0, Math.floor((1 - (y - by0) / (by1 - by0)) * H) - py0));
    const k = (j * cv.width + i) * 4;
    return out.setRGB(pix[k] / 255, pix[k + 1] / 255, pix[k + 2] / 255, THREE.SRGBColorSpace);
  };

  const grass = [], shrubs = [];
  for (let i = 0; i < n; i++) {
    const l = L[i];
    if (l !== 3 && l !== 4) continue;
    const x = P[i * 3], y = P[i * 3 + 1];
    if (!ringContains(ring, x, y)) continue;
    (l === 3 ? grass : shrubs).push(i);
  }

  const group = new THREE.Group(); group.name = 'groundcover';
  const rand = rng('groundcover');
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();

  function plant(list, { tex, perPoint, size, height, tint, cast, planes = 3 }) {
    const count = list.length * perPoint;
    const mat = foliageLighting(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.95 }));
    const mesh = new THREE.InstancedMesh(tuftGeometry(THREE, planes), mat, count);
    let k = 0;
    for (const i of list) {
      const x0 = P[i * 3], y0 = P[i * 3 + 1], hag = HAG ? HAG[i] : 0.2;
      for (let r = 0; r < perPoint; r++) {
        // Lidar spacing is ~0.26 m; jitter within it so tufts don't line up along scan lines.
        const x = x0 + (rand() - 0.5) * 0.5, y = y0 + (rand() - 0.5) * 0.5;
        ctx.toWorld(x, y, ctx.groundAt(x, y) - 0.03, pos);
        q.setFromAxisAngle(up, rand() * Math.PI);
        const h = height(hag, rand), w = size(h, rand);
        scl.set(w, h, w);
        mesh.setMatrixAt(k, m4.compose(pos, q, scl));
        naipAt(x, y, col); tint(col, rand);
        mesh.setColorAt(k, col);
        k++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    mesh.receiveShadow = true; mesh.castShadow = cast;
    mesh.frustumCulled = false;
    group.add(mesh);
    return count;
  }

  // Grass colour: a dry-straw base with only part of the photo mixed in. The photo under a tree is
  // canopy and shade, not grass, so taking it whole paints the grass dark.
  const straw = new THREE.Color('#a99b78'), strawDry = new THREE.Color('#bdae88');
  const nGrass = plant(grass, {
    tex: bladeTexture(THREE, 'grass', { blades: 260 }), perPoint: 1,
    // Wide, low tufts that overlap into a continuous sward rather than separate dots.
    height: (hag, r) => Math.min(0.55, Math.max(0.14, 0.16 + Math.max(0, hag) * 1.0 + r() * 0.1)),
    size: (h, r) => 0.7 + h * 0.9 + r() * 0.2,
    tint: (c, r) => { const photo = c.clone().multiplyScalar(1.35); return c.copy(straw).lerp(strawDry, r()).lerp(photo, 0.3); },
    cast: false,
  });
  // Shrubs: leafy clumps (the trees' green leaf texture) rather than blade cards.
  const leaf = (await ctx.require('trees')).leafTexture;
  const nShrub = plant(shrubs, {
    tex: leaf || bladeTexture(THREE, 'shrub', { blades: 140, curl: 0.5 }), perPoint: 1, planes: 5,
    height: (hag, r) => Math.min(2.0, Math.max(0.5, hag * (0.9 + r() * 0.2))),
    size: (h, r) => 0.8 + h * 0.6 + r() * 0.3,
    tint: (c, r) => c.set('#a3ad86').offsetHSL((r() - 0.5) * 0.04, -0.05, (r() - 0.5) * 0.1),
    cast: true,
  });

  return { object: group, count: { grass: nGrass, shrubs: nShrub } };
}

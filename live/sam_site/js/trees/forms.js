// Species forms for the tree layer: crown architecture (ez-tree options), leaf sprig drawing, bark,
// and October details (flowers, fruit, first autumn colour), as seen in downtown Los Angeles.
//
// Each tree on the site is drawn from one of 2-4 seeded variants of its species' form and then
// scaled to its own measured height and crown spread. The form is a botanical description turned
// into geometry, not a scan of the individual tree.
//
// ez: compact ez-tree options. Arrays are per branch level: angle [1,2,3] (degrees from the parent),
//     children [0,1,2], length [0,1,2,3], radius [0,1,2,3] (child radius as a fraction of the
//     parent's), start [1,2,3] (where on the parent children begin, 0-1), gnarl [0..3], taper
//     [0..3], twist [0..3]; force = growth force toward +y (negative droops); leaves {count, angle,
//     start, billboard}; type 'evergreen' gives ez-tree's conical habit (children shorten upward).
// leafM: leaf card size in metres (one card = one drawn sprig). href: a typical height in metres,
//     used to turn leafM into model units. leaf: sprig drawing (see textures.js). rough: leaf
//     roughness (glossy leaves lower). bark: bark style and palette. extra.frac: share of leaf cards
//     drawn with the flower / fruit / autumn cell; extra.top: how strongly they favour the outer,
//     upper crown. bottle: trunk swelling (floss silk). thorns: number of trunk prickles.

const G = { dry: '#6d5a43', grey: '#6f6a5c', green: '#6f7d48' };

export const FORMS = {
  // ---------------------------------------------------------------- parcel inventory
  'Tipuana tipu': {
    // Broad, flat-topped umbrella, often wider than tall; fine pinnate leaves, light fresh green.
    ez: { angle: [58, 52, 45], children: [6, 6, 4], length: [16, 36, 15, 5], radius: [2.8, 0.62, 0.7, 0.7],
          start: [0.6, 0.25, 0.1], gnarl: [0.02, 0.1, 0.12, 0.06], taper: [0.7, 0.6, 0.7, 0.7], force: -0.012,
          leaves: { count: 9, angle: 60, start: 0.05 } },
    leafM: 0.5, href: 10,
    leaf: { sprig: { kind: 'pinnate', leaves: 6, pairs: 9, len: 0.085, wid: 0.48, shape: 'oblong', rachis: 0.62, fan: 2.6, spread: 1.15 },
            colors: ['#7f9c48', '#8ba852', '#738f40', '#94ad5c'], twig: '#6b5c45', rachis: '#7c8a4a' },
    rough: 0.75, bark: { style: 'furrowed', dark: '#3d342b', light: '#7a6b59', ridges: 10, relief: 3.5 },
  },
  'Ficus microcarpa': {
    // Dense, rounded evergreen dome on low heavy limbs; very many small glossy dark leaves; smooth grey bark.
    ez: { angle: [62, 50, 48], children: [9, 6, 5], length: [12, 30, 13, 5], radius: [3.6, 0.6, 0.7, 0.7],
          start: [0.25, 0.2, 0.05], gnarl: [0.04, 0.12, 0.1, 0.05], taper: [0.6, 0.6, 0.7, 0.7], force: -0.008,
          leaves: { count: 15, angle: 45, start: 0 } },
    leafM: 0.34, href: 9,
    leaf: { sprig: { kind: 'simple', shoots: 3, nodes: 9, len: 0.17, wid: 0.45, shape: 'acuminate', spread: 0.8, side: true, gloss: 1, twigLen: 0.7 },
            colors: ['#3d5a2b', '#47652f', '#355226', '#52703a'], twig: '#7a705c' },
    rough: 0.42, bark: { style: 'smooth', dark: '#6e6a62', light: '#a9a59a' },
  },
  'Ceiba speciosa': {
    // Green, bottle-swollen trunk studded with conical prickles; sparse upright branching; palmate
    // leaves; early October = first pink flowers opening while the tree is still in leaf.
    ez: { angle: [38, 42, 40], children: [6, 5, 4], length: [50, 24, 11, 5], radius: [2.6, 0.55, 0.65, 0.7],
          start: [0.55, 0.25, 0.1], gnarl: [0.02, 0.08, 0.12, 0.05], taper: [0.72, 0.7, 0.7, 0.7], force: 0.004,
          leaves: { count: 11, angle: 50, start: 0.1 } },
    leafM: 0.5, href: 10, bottle: 0.45, thorns: 260,
    leaf: { sprig: { kind: 'palmate', leaves: 5, leaflets: 7, len: 0.27, wid: 0.36, shape: 'elliptic', petiole: 0.42, spread: 2.5, fan: 1.5 },
            colors: ['#6c8c43', '#79984c', '#62803c'], twig: '#6f7c4c', rachis: '#7d8a50',
            extra: { kind: 'ceibaFlower' } },
    extra: { frac: 0.1, top: 0.85 },
    rough: 0.7, bark: { style: 'streaked', dark: '#53684a', light: '#7d9163', streak: '#a3a692', relief: 2 },
  },
  'Platanus x acerifolia': {
    // Tall oval crown on a straight bole; big maple-like lobed leaves; bark flaking in cream, olive and
    // grey patches. October: a few leaves already tired and browning.
    ez: { angle: [40, 45, 42], children: [9, 5, 3], length: [46, 26, 12, 5], radius: [2.4, 0.58, 0.68, 0.7],
          start: [0.32, 0.2, 0.1], gnarl: [0.02, 0.1, 0.12, 0.06], taper: [0.75, 0.7, 0.7, 0.7], force: 0.006,
          leaves: { count: 9, angle: 50, start: 0.1 } },
    leafM: 0.55, href: 11,
    leaf: { sprig: { kind: 'simple', shoots: 2, nodes: 5, len: 0.34, wid: 0.95, lobes: 5, lobeDepth: 0.36, spread: 1.1, twigLen: 0.62 },
            colors: ['#6e8a43', '#7b954c', '#65803d'], twig: '#7a6a4f', autumn: ['#a39a55', '#b09a5c', '#8f8a4a'] },
    extra: { frac: 0.22, top: 0.3 },
    rough: 0.75, bark: { style: 'mottled', patches: ['#d8d1b2', '#a9ab84', '#8c8a70', '#c6c09a', '#77775f'], light: '#e2dcc4', edge: 25, relief: 1.2 },
  },
  'Ulmus parvifolia': {
    // Fine twigs weeping at the ends; small leathery leaves; mottled flaking bark (grey over orange).
    ez: { angle: [50, 48, 32], children: [7, 6, 5], length: [28, 28, 16, 10], radius: [2.2, 0.6, 0.6, 0.5],
          start: [0.35, 0.25, 0.1], gnarl: [0.03, 0.14, 0.1, 0.06], taper: [0.7, 0.7, 0.7, 0.7], force: -0.05,
          leaves: { count: 12, angle: 40, start: 0.15 } },
    leafM: 0.32, href: 8,
    leaf: { sprig: { kind: 'simple', shoots: 2, nodes: 10, len: 0.13, wid: 0.5, shape: 'ovate', serrate: true, spread: 1.0, side: true, twigLen: 0.85 },
            colors: ['#5c7a37', '#68863f', '#536f32'], twig: '#5f4e3a' },
    rough: 0.68, bark: { style: 'flaky', dark: '#77705f', light: '#a39a85', underCol: '#b5784a', under: 0.4, cellsX: 10, cellsY: 20 },
  },
  'Fraxinus uhdei': {
    // Upright oval evergreen ash; pinnate leaves with 5-9 lance leaflets; grey furrowed bark.
    ez: { angle: [34, 42, 40], children: [9, 5, 3], length: [46, 24, 11, 5], radius: [2.3, 0.6, 0.68, 0.7],
          start: [0.32, 0.2, 0.1], gnarl: [0.02, 0.1, 0.1, 0.05], taper: [0.72, 0.7, 0.7, 0.7], force: 0.01,
          leaves: { count: 9, angle: 45, start: 0.1 } },
    leafM: 0.5, href: 12,
    leaf: { sprig: { kind: 'pinnate', leaves: 3, pairs: 3, len: 0.2, wid: 0.32, shape: 'lanceolate', rachis: 0.62, serrate: true, fan: 1.6 },
            colors: ['#5d7b37', '#698641', '#55712f'], twig: '#6a6152' },
    rough: 0.68, bark: { style: 'furrowed', dark: '#4e4a42', light: '#8e897c', ridges: 12, relief: 3 },
  },
  'Jacaranda mimosifolia': {
    // Open, vase-shaped, a few crooked ascending limbs; feathery fern-like bipinnate leaves (not in bloom in October).
    ez: { angle: [32, 48, 42], children: [5, 4, 4], length: [22, 32, 15, 6], radius: [2.2, 0.6, 0.65, 0.7],
          start: [0.6, 0.35, 0.15], gnarl: [0.04, 0.18, 0.15, 0.06], taper: [0.7, 0.68, 0.7, 0.7], force: -0.01,
          leaves: { count: 7, angle: 50, start: 0.2 } },
    leafM: 0.6, href: 8,
    leaf: { sprig: { kind: 'bipinnate', leaves: 3, rachis: 0.88, pinnae: 11, pinna: 0.22, leaflets: 12, len: 0.02, wid: 0.5, shape: 'elliptic', fan: 1.5 },
            colors: ['#5f8a3e', '#6b9446', '#577f38', '#74a04c'], twig: '#5e5444', rachis: '#6e8a44' },
    rough: 0.75, bark: { style: 'furrowed', dark: '#4a4136', light: '#857868', ridges: 16, relief: 2.5 },
  },
  'Koelreuteria bipinnata': {
    // Rounded, bipinnate; in early autumn the crown carries salmon-pink papery capsules over yellow-green.
    ez: { angle: [48, 48, 42], children: [7, 5, 3], length: [30, 24, 12, 5], radius: [2.3, 0.6, 0.68, 0.7],
          start: [0.42, 0.22, 0.1], gnarl: [0.03, 0.12, 0.1, 0.05], taper: [0.72, 0.7, 0.7, 0.7], force: -0.004,
          leaves: { count: 9, angle: 50, start: 0.1 } },
    leafM: 0.55, href: 8,
    leaf: { sprig: { kind: 'bipinnate', leaves: 2, rachis: 0.85, pinnae: 4, pinna: 0.32, leaflets: 4, len: 0.075, wid: 0.42, shape: 'ovate', fan: 1.2, pinnaAngle: 0.9, spread: 0.9 },
            colors: ['#7f9447', '#8c9d4d', '#748a40'], twig: '#6b5c45', rachis: '#7c8a48',
            extra: { kind: 'capsules', colors: ['#f0a08a', '#e98c7c', '#f5bb9a', '#e6907e', '#f2b08c', '#d8b070'] } },
    extra: { frac: 0.22, top: 0.9 },
    rough: 0.72, bark: { style: 'furrowed', dark: '#4d4337', light: '#8a7b66', ridges: 12, relief: 2.6 },
  },
  'Calodendrum capense': {
    // Dense rounded evergreen; glossy oval leaves; smooth grey bark.
    ez: { angle: [50, 48, 45], children: [8, 6, 4], length: [28, 22, 11, 5], radius: [2.4, 0.6, 0.7, 0.7],
          start: [0.35, 0.2, 0.05], gnarl: [0.03, 0.1, 0.1, 0.05], taper: [0.7, 0.7, 0.7, 0.7], force: -0.004,
          leaves: { count: 12, angle: 45, start: 0.05 } },
    leafM: 0.4, href: 7,
    leaf: { sprig: { kind: 'simple', nodes: 6, opposite: true, len: 0.3, wid: 0.5, shape: 'elliptic', gloss: 0.8, spread: 0.8, twigLen: 0.6 },
            colors: ['#4e6d30', '#5a7a37', '#46632b'], twig: '#6b6656' },
    rough: 0.5, bark: { style: 'smooth', dark: '#6a6559', light: '#9a958a' },
  },
  'Chitalpa tashkentensis': {
    // Small multi-stemmed tree; narrow leaves; pale pink trumpet flowers into autumn.
    ez: { angle: [26, 45, 40], children: [5, 5, 3], length: [3, 30, 12, 5], radius: [1.8, 0.75, 0.65, 0.7],
          start: [0.0, 0.3, 0.1], gnarl: [0.02, 0.12, 0.12, 0.06], taper: [0.5, 0.7, 0.7, 0.7], force: -0.01,
          leaves: { count: 15, angle: 45, start: 0.05 } },
    leafM: 0.42, href: 5,
    leaf: { sprig: { kind: 'simple', nodes: 7, len: 0.32, wid: 0.2, shape: 'lanceolate', spread: 0.7, twigLen: 0.75 },
            colors: ['#7a9450', '#86a05a', '#6f8a48'], twig: '#6a5c48', extra: { kind: 'trumpets' } },
    extra: { frac: 0.1, top: 0.7 },
    rough: 0.72, bark: { style: 'furrowed', dark: '#5a5045', light: '#8e8272', ridges: 14, relief: 2 },
  },
  'Ceratonia siliqua': {
    // Dense, dark, rounded evergreen; even-pinnate leaves of round leathery leaflets; pods.
    ez: { angle: [60, 50, 45], children: [8, 6, 4], length: [16, 26, 12, 5], radius: [3.0, 0.6, 0.7, 0.7],
          start: [0.3, 0.2, 0.05], gnarl: [0.05, 0.14, 0.1, 0.05], taper: [0.65, 0.65, 0.7, 0.7], force: -0.01,
          leaves: { count: 12, angle: 45, start: 0 } },
    leafM: 0.42, href: 6,
    leaf: { sprig: { kind: 'pinnate', leaves: 3, pairs: 3, even: true, len: 0.13, wid: 0.75, shape: 'round', rachis: 0.5, gloss: 0.6, fan: 1.8 },
            colors: ['#3c5228', '#455d2e', '#344a24'], twig: '#5a4c3a',
            extra: { kind: 'berries', colors: ['#4a3322', '#5b3d26', '#3e2a1c'] } },
    extra: { frac: 0.08, top: 0.2 },
    rough: 0.55, bark: { style: 'furrowed', dark: '#3e3730', light: '#6f665a', ridges: 8, relief: 3 },
  },
  "Parkinsonia x 'Desert Museum'": {
    // Low, wide, very airy; smooth green bark on zig-zag stems; long thin leaves with tiny leaflets.
    ez: { angle: [55, 50, 45], children: [4, 5, 4], length: [5, 30, 14, 8], radius: [2.0, 0.75, 0.65, 0.6],
          start: [0.1, 0.2, 0.1], gnarl: [0.06, 0.25, 0.2, 0.1], taper: [0.55, 0.7, 0.7, 0.7], force: -0.02,
          leaves: { count: 4, angle: 50, start: 0.3 } },
    leafM: 0.5, href: 4,
    leaf: { sprig: { kind: 'sparse', shoots: 3, len: 0.012, wid: 0.6 }, colors: ['#8fa64e', '#9bb058', '#83993f'], twig: '#86a040', rachis: '#8aa447' },
    rough: 0.7, bark: { style: 'smooth', dark: '#6f8a3a', light: '#a7bb62' },
  },
  'Chionanthus retusus': {
    ez: { angle: [45, 45, 42], children: [6, 5, 3], length: [12, 22, 10, 4], radius: [2.0, 0.65, 0.7, 0.7],
          start: [0.2, 0.2, 0.1], gnarl: [0.03, 0.12, 0.1, 0.05], taper: [0.65, 0.7, 0.7, 0.7], force: -0.004,
          leaves: { count: 10, angle: 45, start: 0.1 } },
    leafM: 0.36, href: 4,
    leaf: { sprig: { kind: 'simple', nodes: 6, opposite: true, len: 0.26, wid: 0.5, shape: 'elliptic', gloss: 0.4, spread: 0.85, twigLen: 0.65 },
            colors: ['#5a7a38', '#668641', '#526f32'], twig: '#6a5a46' },
    rough: 0.6, bark: { style: 'flaky', dark: '#6a6050', light: '#93887a', underCol: '#9a8160', under: 0.3 },
  },
  'Ligustrum lucidum': {
    // Dense glossy dark evergreen; panicles of blue-black fruit ripening in autumn.
    ez: { angle: [45, 45, 42], children: [7, 5, 4], length: [20, 22, 10, 4], radius: [2.2, 0.62, 0.7, 0.7],
          start: [0.3, 0.2, 0.05], gnarl: [0.03, 0.1, 0.1, 0.05], taper: [0.7, 0.7, 0.7, 0.7], force: -0.004,
          leaves: { count: 13, angle: 45, start: 0.05 } },
    leafM: 0.36, href: 6,
    leaf: { sprig: { kind: 'simple', nodes: 6, opposite: true, len: 0.26, wid: 0.45, shape: 'acuminate', gloss: 1, spread: 0.8, twigLen: 0.65 },
            colors: ['#3d5a2a', '#46632f', '#355024'], twig: '#6a6656', extra: { kind: 'berries' } },
    extra: { frac: 0.08, top: 0.6 },
    rough: 0.42, bark: { style: 'smooth', dark: '#64604f', light: '#95907e' },
  },
  'Ficus carica': {
    // Low, multi-stemmed, open; very large three-to-five-lobed leaves; smooth pale grey bark.
    ez: { angle: [45, 50, 45], children: [5, 4, 3], length: [3, 24, 10, 3], radius: [2.4, 0.7, 0.7, 0.75],
          start: [0, 0.25, 0.2], gnarl: [0.04, 0.16, 0.14, 0.05], taper: [0.5, 0.7, 0.7, 0.7], force: -0.004,
          leaves: { count: 6, angle: 50, start: 0.3 } },
    leafM: 0.55, href: 4,
    leaf: { sprig: { kind: 'cluster', rosettes: 2, nodes: 5, fan: 2.4, len: 0.4, wid: 0.95, lobes: 5, lobeDepth: 0.55, lobeSharp: 1.8 },
            colors: ['#6e9242', '#7aa04a', '#64883c'], twig: '#8a8670' },
    rough: 0.75, bark: { style: 'smooth', dark: '#85827a', light: '#b8b5aa' },
  },
  'Handroanthus impetiginosus': {
    // Open, irregular crown; palmate leaves of five leaflets; grey-brown furrowed bark (blooms late winter, not October).
    ez: { angle: [38, 45, 42], children: [5, 4, 3], length: [34, 24, 12, 5], radius: [2.2, 0.6, 0.68, 0.7],
          start: [0.5, 0.25, 0.1], gnarl: [0.03, 0.15, 0.12, 0.05], taper: [0.72, 0.7, 0.7, 0.7], force: 0,
          leaves: { count: 7, angle: 50, start: 0.15 } },
    leafM: 0.45, href: 8,
    leaf: { sprig: { kind: 'palmate', leaves: 3, leaflets: 5, len: 0.26, wid: 0.45, shape: 'elliptic', petiole: 0.3, spread: 2.0 },
            colors: ['#5f7c3a', '#6a8842', '#557134'], twig: '#6a5a46', rachis: '#6f7a46' },
    rough: 0.65, bark: { style: 'furrowed', dark: '#4a453d', light: '#857d70', ridges: 14, relief: 2.6 },
  },
  'Callistemon citrinus': {
    // Shrubby, multi-stemmed, arching; narrow stiff leaves; scattered crimson bottlebrushes.
    ez: { angle: [24, 35, 35], children: [6, 5, 4], length: [1.5, 26, 10, 5], radius: [1.6, 0.8, 0.7, 0.7],
          start: [0, 0.3, 0.2], gnarl: [0.02, 0.1, 0.12, 0.06], taper: [0.5, 0.7, 0.7, 0.7], force: -0.025,
          leaves: { count: 12, angle: 35, start: 0.2 } },
    leafM: 0.36, href: 3,
    leaf: { sprig: { kind: 'needle', shoots: 3, nodes: 18, len: 0.2, wid: 0.13, shape: 'lanceolate', spread: 0.5 },
            colors: ['#59703a', '#4f6534', '#637a42'], twig: '#6a5a48', extra: { kind: 'bottlebrush' } },
    extra: { frac: 0.09, top: 0.7 },
    rough: 0.7, bark: { style: 'fibrous', dark: '#4e463c', light: '#8c8070' },
  },

  // ---------------------------------------------------------------- street-tree inventory
  'Magnolia grandiflora': {
    // Dense pyramidal-oval evergreen; large glossy leaves, rusty undersides; red seed cones in autumn.
    ez: { type: 'evergreen', levels: 2, angle: [62, 45, 40], children: [22, 6, 3], length: [70, 26, 10, 4], radius: [2.6, 0.55, 0.7, 0.7],
          start: [0.12, 0.2, 0.1], gnarl: [0.02, 0.1, 0.08, 0.05], taper: [0.7, 0.7, 0.7, 0.7], force: 0.004,
          sections: [14, 7, 5, 3], leaves: { count: 10, angle: 45, start: 0.25 } },
    leafM: 0.62, href: 11,
    leaf: { sprig: { kind: 'cluster', rosettes: 2, nodes: 7, fan: 2.8, len: 0.42, wid: 0.42, shape: 'elliptic', gloss: 1, underFrac: 0.2 },
            colors: ['#2f4a22', '#385426', '#2a421f'], under: '#8a6238', twig: '#6a5e4a', extra: { kind: 'cones' } },
    extra: { frac: 0.04, top: 0.8 },
    rough: 0.36, bark: { style: 'smooth', dark: '#5b564c', light: '#8d877a' },
  },
  'Afrocarpus falcatus': {
    // Dense upright oval conifer-like evergreen; narrow sickle leaves; flaking grey-brown bark.
    ez: { angle: [40, 45, 40], children: [10, 5, 4], length: [48, 22, 10, 4], radius: [2.4, 0.55, 0.7, 0.7],
          start: [0.25, 0.2, 0.1], gnarl: [0.02, 0.08, 0.08, 0.05], taper: [0.75, 0.7, 0.7, 0.7], force: 0.008,
          leaves: { count: 12, angle: 40, start: 0.1 } },
    leafM: 0.34, href: 10,
    leaf: { sprig: { kind: 'needle', shoots: 3, nodes: 22, len: 0.16, wid: 0.12, shape: 'linear', spread: 0.7 },
            colors: ['#4b6838', '#55723f', '#425e32'], twig: '#6a5f4a' },
    rough: 0.6, bark: { style: 'flaky', dark: '#5a4e42', light: '#8a7c6a', underCol: '#8e5e3e', under: 0.3 },
  },
  'Podocarpus macrophyllus': {
    ez: { angle: [30, 40, 35], children: [12, 5, 3], length: [50, 14, 8, 3], radius: [2.0, 0.55, 0.7, 0.7],
          start: [0.15, 0.2, 0.1], gnarl: [0.01, 0.06, 0.06, 0.04], taper: [0.75, 0.7, 0.7, 0.7], force: 0.02,
          leaves: { count: 12, angle: 35, start: 0.1 } },
    leafM: 0.34, href: 8,
    leaf: { sprig: { kind: 'needle', shoots: 3, nodes: 16, len: 0.24, wid: 0.1, shape: 'linear', spread: 0.6, gloss: 0.5 },
            colors: ['#3c5a2e', '#456333', '#355028'], twig: '#6a6048' },
    rough: 0.5, bark: { style: 'fibrous', dark: '#5a4c40', light: '#8a7a68' },
  },
  'Cupaniopsis anacardioides': {
    // Rounded, dense; pinnate leaves of leathery, glossy, blunt leaflets.
    ez: { angle: [50, 48, 42], children: [8, 5, 4], length: [24, 22, 10, 4], radius: [2.4, 0.6, 0.7, 0.7],
          start: [0.35, 0.2, 0.05], gnarl: [0.03, 0.1, 0.1, 0.05], taper: [0.7, 0.7, 0.7, 0.7], force: -0.004,
          leaves: { count: 11, angle: 45, start: 0.05 } },
    leafM: 0.46, href: 8,
    leaf: { sprig: { kind: 'pinnate', leaves: 3, pairs: 4, even: true, len: 0.2, wid: 0.42, shape: 'obovate', rachis: 0.62, gloss: 0.9, fan: 1.7 },
            colors: ['#3f5b2c', '#4a6732', '#385227'], twig: '#5e5446' },
    rough: 0.45, bark: { style: 'smooth', dark: '#5c564a', light: '#8a8374' },
  },
  'Lophostemon confertus': {
    // Dense upright oval; glossy leaves crowded in whorls at the branch tips; smooth salmon upper bark.
    ez: { angle: [36, 42, 40], children: [9, 5, 3], length: [44, 22, 10, 4], radius: [2.4, 0.58, 0.7, 0.7],
          start: [0.3, 0.2, 0.1], gnarl: [0.02, 0.1, 0.1, 0.05], taper: [0.75, 0.7, 0.7, 0.7], force: 0.008,
          leaves: { count: 9, angle: 45, start: 0.4 } },
    leafM: 0.46, href: 11,
    leaf: { sprig: { kind: 'cluster', rosettes: 3, nodes: 6, fan: 2.6, len: 0.3, wid: 0.4, shape: 'elliptic', gloss: 0.8 },
            colors: ['#46632e', '#507036', '#3e5829'], twig: '#7a6650' },
    rough: 0.48, bark: { style: 'flaky', dark: '#6a5a4c', light: '#b48a6c', underCol: '#c08868', under: 0.55 },
  },
  'Brachychiton populneus': {
    // Dense pyramidal-oval; glossy poplar-like leaves that flutter; stout smooth green-grey trunk.
    ez: { angle: [40, 45, 42], children: [9, 5, 4], length: [42, 20, 10, 4], radius: [3.0, 0.55, 0.7, 0.7],
          start: [0.3, 0.2, 0.1], gnarl: [0.02, 0.08, 0.1, 0.05], taper: [0.78, 0.7, 0.7, 0.7], force: 0.006,
          leaves: { count: 11, angle: 50, start: 0.05 } },
    leafM: 0.36, href: 9,
    leaf: { sprig: { kind: 'simple', shoots: 2, nodes: 7, len: 0.24, wid: 0.62, shape: 'acuminate', gloss: 0.9, spread: 0.9, side: true },
            colors: ['#4e6e30', '#5a7a37', '#46632b'], twig: '#6a6a50' },
    rough: 0.45, bark: { style: 'smooth', dark: '#626a55', light: '#97a08a' },
  },
  'Prunus caroliniana': {
    ez: { angle: [45, 45, 42], children: [8, 5, 4], length: [22, 22, 10, 4], radius: [2.2, 0.6, 0.7, 0.7],
          start: [0.3, 0.2, 0.05], gnarl: [0.03, 0.1, 0.1, 0.05], taper: [0.7, 0.7, 0.7, 0.7], force: 0,
          leaves: { count: 12, angle: 45, start: 0.05 } },
    leafM: 0.34, href: 7,
    leaf: { sprig: { kind: 'simple', shoots: 2, nodes: 8, len: 0.22, wid: 0.38, shape: 'acuminate', gloss: 1, spread: 0.8, side: true },
            colors: ['#3e5c2a', '#486630', '#365224'], twig: '#5a4c40' },
    rough: 0.4, bark: { style: 'smooth', dark: '#4e463e', light: '#7a7064' },
  },
  'Quercus virginiana': {
    // Wide-spreading, low heavy limbs; small dark leathery leaves; dark blocky bark.
    ez: { angle: [62, 50, 45], children: [7, 6, 4], length: [14, 36, 14, 5], radius: [3.4, 0.62, 0.7, 0.7],
          start: [0.35, 0.2, 0.05], gnarl: [0.04, 0.16, 0.12, 0.06], taper: [0.65, 0.65, 0.7, 0.7], force: -0.012,
          leaves: { count: 13, angle: 45, start: 0.05 } },
    leafM: 0.32, href: 10,
    leaf: { sprig: { kind: 'simple', shoots: 3, nodes: 8, len: 0.15, wid: 0.45, shape: 'elliptic', spread: 0.8, side: true, gloss: 0.4 },
            colors: ['#3f5530', '#485f36', '#384c2b'], twig: '#5a4c3e' },
    rough: 0.58, bark: { style: 'furrowed', dark: '#2f2a25', light: '#5e5648', ridges: 7, relief: 4 },
  },
  'Quercus agrifolia': {
    // Dense rounded, gnarled limbs; small spiny cupped leaves, dark and glossy.
    ez: { angle: [55, 50, 45], children: [7, 6, 4], length: [16, 30, 13, 5], radius: [3.2, 0.62, 0.7, 0.7],
          start: [0.3, 0.2, 0.05], gnarl: [0.06, 0.2, 0.14, 0.06], taper: [0.65, 0.65, 0.7, 0.7], force: -0.008,
          leaves: { count: 13, angle: 45, start: 0.05 } },
    leafM: 0.3, href: 9,
    leaf: { sprig: { kind: 'simple', shoots: 3, nodes: 8, len: 0.14, wid: 0.65, shape: 'ovate', serrate: true, gloss: 0.7, spread: 0.8, side: true },
            colors: ['#3b5228', '#445d2e', '#344a24'], twig: '#5a4c3e' },
    rough: 0.5, bark: { style: 'furrowed', dark: '#3a352f', light: '#6d6558', ridges: 9, relief: 3 },
  },
  'Olea europaea': {
    // Gnarled, often multi-trunked; narrow grey-green leaves with silvery undersides.
    ez: { angle: [40, 48, 42], children: [5, 6, 4], length: [6, 26, 12, 5], radius: [2.6, 0.75, 0.7, 0.7],
          start: [0.1, 0.25, 0.1], gnarl: [0.08, 0.22, 0.15, 0.06], taper: [0.55, 0.7, 0.7, 0.7], force: -0.006,
          leaves: { count: 11, angle: 40, start: 0.1 } },
    leafM: 0.34, href: 6,
    leaf: { sprig: { kind: 'needle', shoots: 3, nodes: 14, len: 0.22, wid: 0.17, shape: 'lanceolate', spread: 0.6, underFrac: 0.35 },
            colors: ['#77815f', '#838c6c', '#6b7556'], under: '#a8ad98', twig: '#776d5c' },
    rough: 0.7, bark: { style: 'fibrous', dark: '#4f4a42', light: '#8e877a' },
  },
  'Pistacia chinensis': {
    // Rounded; pinnate leaves; October = the first leaves turning orange-red.
    ez: { angle: [48, 48, 42], children: [7, 5, 4], length: [26, 24, 11, 5], radius: [2.3, 0.6, 0.68, 0.7],
          start: [0.4, 0.2, 0.1], gnarl: [0.03, 0.12, 0.1, 0.05], taper: [0.72, 0.7, 0.7, 0.7], force: 0,
          leaves: { count: 10, angle: 45, start: 0.1 } },
    leafM: 0.46, href: 8,
    leaf: { sprig: { kind: 'pinnate', leaves: 3, pairs: 5, even: true, len: 0.12, wid: 0.32, shape: 'lanceolate', rachis: 0.6, fan: 1.8 },
            colors: ['#5d7a36', '#68863e', '#55702f'], twig: '#6a5a46', autumn: ['#c4703a', '#d08a3a', '#b9562f'] },
    extra: { frac: 0.18, top: 0.7 },
    rough: 0.68, bark: { style: 'flaky', dark: '#5f5446', light: '#8e8070', underCol: '#a87a56', under: 0.3 },
  },
  'Pyrus calleryana': {
    ez: { angle: [30, 40, 40], children: [9, 5, 3], length: [36, 22, 10, 4], radius: [2.2, 0.6, 0.7, 0.7],
          start: [0.3, 0.2, 0.1], gnarl: [0.02, 0.08, 0.1, 0.05], taper: [0.72, 0.7, 0.7, 0.7], force: 0.015,
          leaves: { count: 11, angle: 45, start: 0.05 } },
    leafM: 0.34, href: 8,
    leaf: { sprig: { kind: 'simple', shoots: 2, nodes: 7, len: 0.22, wid: 0.65, shape: 'ovate', gloss: 0.9, spread: 0.85, side: true },
            colors: ['#4e6e2e', '#5a7a35', '#466328'], twig: '#5a4c40', autumn: ['#8e3e32', '#a5563a', '#7a3a35'] },
    extra: { frac: 0.08, top: 0.6 },
    rough: 0.45, bark: { style: 'furrowed', dark: '#4a4239', light: '#7d7366', ridges: 12, relief: 2.2 },
  },
  'Platanus racemosa': {
    // California sycamore: irregular, leaning, open; deeply lobed leaves; white-and-tan patchy bark.
    ez: { angle: [44, 48, 42], children: [7, 5, 3], length: [36, 28, 12, 5], radius: [2.4, 0.6, 0.68, 0.7],
          start: [0.35, 0.2, 0.1], gnarl: [0.05, 0.18, 0.14, 0.06], taper: [0.72, 0.7, 0.7, 0.7], force: 0,
          leaves: { count: 8, angle: 50, start: 0.1 } },
    leafM: 0.55, href: 12,
    leaf: { sprig: { kind: 'simple', shoots: 2, nodes: 5, len: 0.34, wid: 0.95, lobes: 5, lobeDepth: 0.55, lobeSharp: 0.7, spread: 1.1, twigLen: 0.62 },
            colors: ['#788a4c', '#839454', '#6d8044'], twig: '#7a6a4f', autumn: ['#a89458', '#9a8450', '#b29c62'] },
    extra: { frac: 0.25, top: 0.4 },
    rough: 0.78, bark: { style: 'mottled', patches: ['#e8e4d6', '#d2cbb4', '#b8ad94', '#efece2', '#9c9580'], light: '#f0ece0', edge: 20, relief: 1.2 },
  },
  'Robinia pseudoacacia': {
    ez: { angle: [38, 45, 42], children: [6, 5, 3], length: [34, 24, 11, 5], radius: [2.2, 0.6, 0.68, 0.7],
          start: [0.4, 0.25, 0.1], gnarl: [0.04, 0.16, 0.12, 0.05], taper: [0.72, 0.7, 0.7, 0.7], force: 0,
          leaves: { count: 8, angle: 45, start: 0.1 } },
    leafM: 0.46, href: 10,
    leaf: { sprig: { kind: 'pinnate', leaves: 3, pairs: 5, len: 0.1, wid: 0.55, shape: 'elliptic', rachis: 0.6, fan: 1.8 },
            colors: ['#748e48', '#7f9a50', '#6a8440'], twig: '#6a5a46' },
    rough: 0.72, bark: { style: 'furrowed', dark: '#3e352c', light: '#776a58', ridges: 8, relief: 4 },
  },
  'Ginkgo biloba': {
    ez: { angle: [42, 45, 40], children: [7, 4, 3], length: [44, 18, 8, 4], radius: [2.2, 0.55, 0.7, 0.7],
          start: [0.25, 0.2, 0.1], gnarl: [0.02, 0.08, 0.08, 0.05], taper: [0.75, 0.7, 0.7, 0.7], force: 0.01,
          leaves: { count: 9, angle: 50, start: 0.2 } },
    leafM: 0.34, href: 10,
    leaf: { sprig: { kind: 'cluster', rosettes: 3, nodes: 5, fan: 2.2, len: 0.18, wid: 0.9, shape: 'fan' },
            colors: ['#86a04a', '#93ab52', '#7a9442'], twig: '#6a5c48', autumn: ['#c8b040', '#d4bf50', '#b8a03c'] },
    extra: { frac: 0.2, top: 0.5 },
    rough: 0.7, bark: { style: 'furrowed', dark: '#4a4239', light: '#7d7366', ridges: 10, relief: 2.5 },
  },

};

// Close relatives drawn with a sibling's form.
const SAME_AS = {
  'Handroanthus heptaphyllus': 'Handroanthus impetiginosus',
  'Koelreuteria paniculata': 'Koelreuteria bipinnata',
  'Pyrus kawakamii': 'Pyrus calleryana',
  'Prunus lyonii': 'Prunus caroliniana',
  'Ficus nitida': 'Ficus microcarpa', 'Ficus retusa': 'Ficus microcarpa', 'Ficus rubiginosa': 'Ficus microcarpa',
  'Platanus occidentalis': 'Platanus x acerifolia', 'Platanus acerifolia': 'Platanus x acerifolia',
};
const BY_GENUS = {
  Ficus: 'Ficus microcarpa', Platanus: 'Platanus x acerifolia', Quercus: 'Quercus agrifolia', Magnolia: 'Magnolia grandiflora',
  Jacaranda: 'Jacaranda mimosifolia', Pyrus: 'Pyrus calleryana', Prunus: 'Prunus caroliniana', Koelreuteria: 'Koelreuteria bipinnata',
  Ulmus: 'Ulmus parvifolia', Fraxinus: 'Fraxinus uhdei', Podocarpus: 'Podocarpus macrophyllus', Afrocarpus: 'Afrocarpus falcatus',
  Handroanthus: 'Handroanthus impetiginosus', Tabebuia: 'Handroanthus impetiginosus', Ceiba: 'Ceiba speciosa', Chorisia: 'Ceiba speciosa',
  Callistemon: 'Callistemon citrinus', Melaleuca: 'Callistemon citrinus', Ligustrum: 'Ligustrum lucidum', Olea: 'Olea europaea',
  Pistacia: 'Pistacia chinensis', Brachychiton: 'Brachychiton populneus', Lophostemon: 'Lophostemon confertus', Tristania: 'Lophostemon confertus',
  Cupaniopsis: 'Cupaniopsis anacardioides', Tipuana: 'Tipuana tipu', Ceratonia: 'Ceratonia siliqua', Parkinsonia: "Parkinsonia x 'Desert Museum'",
  Cercidium: "Parkinsonia x 'Desert Museum'", Chitalpa: 'Chitalpa tashkentensis', Calodendrum: 'Calodendrum capense', Robinia: 'Robinia pseudoacacia',
  Ginkgo: 'Ginkgo biloba', Chionanthus: 'Chionanthus retusus', Lagerstroemia: 'Chionanthus retusus', Cinnamomum: 'Cupaniopsis anacardioides',
  Metrosideros: 'Cupaniopsis anacardioides', Pittosporum: 'Ligustrum lucidum', Schinus: 'Jacaranda mimosifolia', Eucalyptus: 'Lophostemon confertus',
  Liquidambar: 'Platanus x acerifolia', Gleditsia: 'Robinia pseudoacacia', Sophora: 'Robinia pseudoacacia', Erythrina: 'Ceiba speciosa',
  Arbutus: 'Prunus caroliniana', Geijera: 'Olea europaea', Bauhinia: 'Chitalpa tashkentensis', Hymenosporum: 'Ligustrum lucidum',
  Pinus: 'Afrocarpus falcatus', Juniperus: 'Podocarpus macrophyllus', Cupressus: 'Podocarpus macrophyllus',
};
// Unknown species (lidar context crowns): plausible downtown street-tree habits, chosen per tree by id.
// These are not identifications; the card says so.
const GENERIC = ['Ficus microcarpa', 'Platanus x acerifolia', 'Jacaranda mimosifolia', 'Cupaniopsis anacardioides'];

// ---------------------------------------------------------------- palms
// trunkR: [top, base] radius in metres; kind: fan / pinnate. Washingtonia carries a dead-frond skirt
// when unpruned; street palms are usually trimmed, leaving a short petticoat under the head.
export const PALMS = {
  'Washingtonia robusta': {
    kind: 'fan', trunkR: [0.2, 0.3], flare: 1.7, fronds: 26, petiole: 1.2, blade: 0.85, bend: 0.025,
    frond: ['#6e8a45', '#7a954c', '#66803f', '#83994f'], dead: ['#9c7f55', '#8a6c45', '#a88a5c', '#7d6040'], rachis: '#8a8352',
    trunk: { style: 'rings', dark: '#5f574c', light: '#9b9182', rings: 18 }, skirt: true,
  },
  'Washingtonia filifera': { same: 'Washingtonia robusta', trunkR: [0.38, 0.45], bend: 0.005 },
  'Phoenix dactylifera': {
    kind: 'pinnate', style: 'stiff', trunkR: [0.34, 0.4], flare: 1.25, fronds: 52, frondL: 1.0, bend: 0.01,
    frond: ['#7e9076', '#8a9a80', '#73866c', '#93a088'], dead: ['#a08a60', '#8e7650'], rachis: '#a39a6c',
    leaflets: 140, leafletW: 5.5, forward: 0.62, droop: 0.0, spines: true, fruitCol: ['#c8792e', '#b5622a', '#d8923a', '#9e5225'], fruit: 5,
    trunk: { style: 'diamond', dark: '#5a4a38', light: '#9a8466' }, boss: true,
  },
  'Phoenix canariensis': { same: 'Phoenix dactylifera', trunkR: [0.5, 0.55], fronds: 70, frond: ['#5f7e3a', '#6a8842', '#56733a'], fruit: 3 },
  'Syagrus romanzoffiana': {
    kind: 'pinnate', style: 'plumose', trunkR: [0.17, 0.21], flare: 1.25, fronds: 19, frondL: 1.0, bend: 0.03,
    frond: ['#5f8a3a', '#6b9442', '#567e34', '#76a04a'], dead: ['#9c8458', '#8a7248'], rachis: '#8a9050',
    leaflets: 150, leafletW: 3, forward: 0.4, droop: 0.9, fruitCol: ['#d98a2a', '#e6a038', '#c47622'], fruit: 2,
    trunk: { style: 'rings', dark: '#7a776e', light: '#b2aea2', rings: 8 },
  },
};
const PALM_GENUS = {
  Washingtonia: 'Washingtonia robusta', Livistona: 'Washingtonia robusta', Trachycarpus: 'Washingtonia robusta', Sabal: 'Washingtonia robusta',
  Chamaerops: 'Washingtonia robusta', Brahea: 'Washingtonia robusta', Phoenix: 'Phoenix dactylifera', Syagrus: 'Syagrus romanzoffiana',
  Archontophoenix: 'Syagrus romanzoffiana', Butia: 'Phoenix dactylifera', Arecastrum: 'Syagrus romanzoffiana', Howea: 'Syagrus romanzoffiana',
};

export function palmFor(name) {
  if (!name) return null;
  let key = PALMS[name] ? name : PALM_GENUS[String(name).split(/\s+/)[0]];
  if (!key && /palm|arecaceae/i.test(name)) key = /fan/i.test(name) ? 'Washingtonia robusta' : 'Syagrus romanzoffiana';
  if (!key) return null;
  const p = PALMS[key];
  if (p.same) return { ...PALMS[p.same], ...p, key };
  return { ...p, key };
}

/** The form for a botanical name (or null/unknown), resolving siblings, genera and generic mixes. */
export function formFor(name, id) {
  let key = name && FORMS[name] ? name : SAME_AS[name] || BY_GENUS[String(name || '').split(/\s+/)[0]];
  let generic = false;
  if (!key) { generic = true; let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; key = GENERIC[h % GENERIC.length]; }
  return { key, form: FORMS[key], generic, approx: !generic && key !== name };
}

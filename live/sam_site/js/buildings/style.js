// Per-building appearance, inferred from what OSM records (construction year, use, colour and
// material tags) and the measured height. Nothing here is a record of the real facade: it is the
// kind of skin and relief a building of that era and use in downtown Los Angeles typically has.
import { LAYER } from '../materials.js';

const GLASS_TINTS = ['#3c5862', '#4b5057', '#5c4c3d', '#4d6b80', '#6c757e', '#3f4a52', '#2f3b45', '#4f5a58'];
const MULLIONS = ['#8f979d', '#2f3337', '#6d6457', '#b4b8ba', '#4a4f55'];
const STUCCO = ['#efe6d6', '#e8dcc5', '#dfe2de', '#f1e9dc', '#d9cdb8', '#e9e2d0', '#cfd4d2', '#e6d3bd', '#d8c3a5'];
const STONE = ['#f3ead8', '#ece2cf', '#e4dccd', '#f6efe2', '#ddd5c6'];          // limestone / cream terracotta tints
const TRIM = ['#c9c2b4', '#d4cdbf', '#bdb6a8', '#b0a898', '#ddd6c8'];

export function styleFor(b, tags, h, rand, P = null) {
  const y = tags.year, use = (tags.building || b.use || '').toLowerCase();
  const name = (tags.name || b.name || '').toLowerCase();
  const pick = a => a[Math.floor(rand() * a.length)];
  const colour = (tags['building:colour'] || '').split(';')[0] || null;
  const S = {
    layer: -1, tint: '#ffffff', glass: pick(GLASS_TINTS), mullion: pick(MULLIONS),
    bay: 1.8, floor: 3.8, mul: 0.14, sill: 0.28, head: 0.82, curtain: 0, parking: 0, lights: 0.3, reflect: 0.2,
    gf: 5.0, kind: 'generic',
    reveal: 0.12,            // window recess depth (m), drawn by parallax in the shader
    parapet: 0.9,            // default parapet height when the lidar did not measure one
    coping: pick(TRIM), copingOut: 0.05,
    cornice: 0, belts: false, plinth: null, quoins: 0, rustic: 0,
    retail: false, fireEscape: false, balconies: false,
    fins: null,              // { w, d, every, mat: 'steel'|'wall', col }
    ledges: null,            // { d } horizontal floor-line ledges
    gfType: 0,               // ground floor: 0 shopfronts, 1 tall lobby glazing, 2 solid base
    historic: false,
  };
  const historic = (y && y < 1936) || !!tags.historic;

  if (/parking|garage/.test(use) || /parking|garage/.test(name)) {
    Object.assign(S, { kind: 'parking structure', layer: LAYER.precast, parking: 1, floor: 3.1, bay: 8, mul: 0.03, sill: 0.36, head: 0.97,
                       lights: 0, tint: '#e3ded4', reveal: 0, parapet: 1.1, coping: '#cfcac0', gfType: 2 });
  } else if (historic) {
    S.historic = true;
    const tall = h > 38;
    const deco = y && y >= 1925;
    if (tall || (deco && rand() < 0.5)) {
      // Beaux-Arts / Art Deco high-rise: limestone or glazed terracotta over a granite base
      Object.assign(S, { kind: deco ? 'Art Deco stone and terracotta' : 'Beaux-Arts stone and terracotta', layer: LAYER.limestone,
                         tint: pick(STONE), bay: 2.2 * (0.9 + rand() * 0.25), floor: 3.9 * (0.95 + rand() * 0.1), mul: 0.2, sill: 0.26, head: 0.84,
                         gf: 5.8, glass: '#2d3337', lights: 0.25, reveal: 0.24, parapet: 1.1, cornice: deco ? 0 : 1.0 + Math.min(0.4, h / 150),
                         belts: true, plinth: '#5a5856', rustic: 1, retail: true, gfType: 0, coping: pick(TRIM) });
      if (deco) S.fins = { w: 0.5, d: 0.22, every: 1, mat: 'wall' };
    } else {
      const r = rand();
      const terracotta = r < 0.3;
      const layer = terracotta ? LAYER.limestone : r < 0.55 ? LAYER.brick_red : r < 0.8 ? LAYER.brick_brown : LAYER.brick_buff;
      Object.assign(S, { kind: terracotta ? 'terracotta-faced commercial' : 'historic brick commercial', layer,
                         bay: 2.5 * (0.85 + rand() * 0.35), floor: 4.2 * (0.95 + rand() * 0.1), mul: 0.22, sill: 0.3, head: 0.8, gf: 5.5,
                         tint: terracotta ? pick(STONE) : pick(['#ffffff', '#f4e8e0', '#e8ddd6', '#fff4ea']), lights: 0.25, glass: '#30363b',
                         reveal: 0.2, parapet: 1.0, cornice: rand() < 0.85 ? 0.7 + Math.min(0.5, h / 60) : 0, belts: h > 9,
                         quoins: !terracotta && rand() < 0.3 ? 1 : 0, retail: true, gfType: 0,
                         fireEscape: !terracotta && h >= 10 && rand() < 0.7, coping: pick(TRIM) });
    }
  } else if (tags['building:material'] === 'glass' || (h > 60 && (!y || y >= 1975) && rand() < 0.7)) {
    const r = rand();
    Object.assign(S, { kind: 'glass curtain wall', curtain: 1, bay: 1.5 * (0.85 + rand() * 0.4), floor: 4.0 * (0.95 + rand() * 0.1),
                       mul: 0.03, sill: 0.18 + rand() * 0.2, head: 0.97, reflect: 0.45 + rand() * 0.25, lights: 0.35,
                       reveal: 0, parapet: 1.3, gfType: 1, gf: 6.5, coping: '#9aa0a4', copingOut: 0.08 });
    if (r < 0.4) S.fins = { w: 0.07, d: 0.12 + rand() * 0.3, every: 1, mat: 'steel' };
    else if (r < 0.65) S.ledges = { d: 0.12 + rand() * 0.18 };
  } else if (h > 45) {
    const granite = rand() < 0.55;
    Object.assign(S, { kind: granite ? 'granite-clad tower' : 'precast concrete tower', layer: granite ? LAYER.granite_panel : LAYER.precast,
                       bay: 1.6 * (0.9 + rand() * 0.4), floor: 3.9, mul: 0.12, sill: 0.22, head: 0.86, reflect: 0.25, lights: 0.35,
                       tint: granite ? pick(['#ffffff', '#f2e6dc', '#e6e2dc', '#f0d8c8', '#d8c8c0']) : pick(['#ffffff', '#ece6dc', '#e2e0dc']),
                       reveal: granite ? 0.12 : 0.2, parapet: 1.2, gfType: 1, gf: 6.0, plinth: granite ? '#4a4846' : null });
    S.fins = granite ? { w: 0.32, d: 0.14, every: 2, mat: 'wall' } : { w: 0.45, d: 0.3, every: 1, mat: 'wall' };
  } else if (y && y < 1960) {
    const r = rand();
    Object.assign(S, { kind: 'mid-century', layer: r < 0.45 ? LAYER.stucco : r < 0.75 ? LAYER.brick_buff : LAYER.limestone, bay: 2.4, floor: 3.8, mul: 0.2,
                       sill: 0.32, head: 0.8, tint: pick(STUCCO), lights: 0.25, reveal: 0.12, retail: rand() < 0.7, gfType: 0 });
    if (rand() < 0.3) S.ledges = { d: 0.18 };     // Streamline Moderne bands
  } else if (y && y < 1980) {
    Object.assign(S, { kind: 'precast concrete', layer: rand() < 0.6 ? LAYER.precast : LAYER.tile_facade, bay: 2.0, floor: 3.6, mul: 0.16, sill: 0.3, head: 0.78,
                       tint: pick(['#ffffff', '#ece6dc', '#e2e0dc']), lights: 0.3, reveal: 0.26, retail: rand() < 0.5, gfType: rand() < 0.5 ? 0 : 2 });
    if (rand() < 0.5) S.fins = { w: 0.4, d: 0.28, every: 1, mat: 'wall' };
  } else if (/apartment|residential|hotel|dormitory/.test(use)) {
    Object.assign(S, { kind: 'residential', layer: LAYER.stucco, bay: 3.0 * (0.85 + rand() * 0.3), floor: 3.2, mul: 0.26, sill: 0.3, head: 0.8,
                       tint: pick(STUCCO), lights: 0.2, glass: '#2b3136', reveal: 0.1, retail: rand() < 0.5, balconies: rand() < 0.6, gfType: 0 });
  } else {
    Object.assign(S, { kind: 'low-rise', layer: pick([LAYER.stucco, LAYER.tile_facade, LAYER.brick_brown, LAYER.precast, LAYER.plaster, LAYER.brick_buff]),
                       bay: 3.0, floor: 4.0, mul: 0.24, sill: 0.32, head: 0.78, tint: pick(STUCCO), lights: 0.25, reveal: 0.12,
                       retail: rand() < 0.6, gfType: rand() < 0.75 ? 0 : 2 });
  }
  // civic and cultural landmarks: no shopfront clutter or fire escapes
  if (/library|museum|church|cathedral|chapel|courthouse|school|hall/.test(name)) { S.retail = false; S.fireEscape = false; if (S.gfType === 0) S.gfType = 2; }
  if (colour) S.tint = colour;
  if (P) applyPalette(S, P, name);
  return S;
}

// Photographed colours (data/facade_palettes.json, measured from Wikimedia Commons photos in the
// user's Bunker Hill project) override the inferred skin for the buildings they cover. The wall
// texture then only supplies grain: the shader takes its luminance and multiplies by the measured
// colour of the facade side facing that way (S.sides: N, NE, ... NW).
const SIDE_KEYS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function applyPalette(S, P, name) {
  const note = (P.note || '').toLowerCase();
  const curtain = /curtain/.test(note) || P.mat === 'glass' || (S.curtain && !P.wall);
  S.palette = P;
  S.photo = true;
  const wall = P.wall || null;
  S.sides = SIDE_KEYS.map(k => P.sides?.[k] || wall);
  if (P.glass) S.glass = P.glass;
  const museum = /museum|broad|contemporary/.test(name);
  switch (P.mat) {
    case 'steel': Object.assign(S, { layer: LAYER.plaster, curtain: 0, noWindows: true, kind: 'stainless steel panels' }); break;
    case 'gfrc': Object.assign(S, { layer: LAYER.stucco, curtain: 0, noWindows: true, kind: 'GFRC veil', fins: null, ledges: null }); break;
    case 'sandstone': Object.assign(S, { layer: LAYER.sandstone, curtain: 0, kind: 'sandstone' }); break;
    case 'granite': if (!curtain) Object.assign(S, { layer: LAYER.granite_panel, curtain: 0, kind: 'granite and glass', reveal: Math.max(S.reveal, 0.18) }); break;
    case 'terracotta': if (!curtain) Object.assign(S, { layer: LAYER.limestone, curtain: 0, kind: 'terracotta and brick' }); break;
    case 'precast': if (!curtain) Object.assign(S, { layer: LAYER.precast, curtain: 0, kind: 'concrete' }); break;
    case 'stucco': if (!curtain) Object.assign(S, { layer: LAYER.stucco, curtain: 0, kind: 'stucco' }); break;
    case 'stone': if (!curtain) Object.assign(S, { layer: LAYER.limestone, curtain: 0, kind: 'stone' }); break;
    default: break;
  }
  if (curtain && !['steel', 'gfrc', 'sandstone'].includes(P.mat)) {
    Object.assign(S, { curtain: 1, layer: -1, kind: 'glass curtain wall', mul: 0.03, head: 0.97, reveal: 0 });
    if (wall) S.mullion = wall;
  }
  if (/windowless/.test(note) && !S.curtain) S.noWindows = true;
  if (museum && S.curtain === 0) { S.noWindows = true; S.retail = false; S.gfType = 2; }
  if (S.noWindows) { S.retail = false; S.fireEscape = false; S.gfType = 2; S.cornice = 0; S.belts = false; }
  if (!S.curtain && S.layer < 0) S.layer = LAYER.precast;
  S.tint = '#ffffff';
  S.kind += ' (photographed colours)';
}

// Module worker for the tree layer: grows ez-tree skeletons into template arrays (./build.js) and
// draws leaf atlases and bark (./textures.js, OffscreenCanvas), so a few hundred species variants
// are built in parallel off the main thread. Results go back as transferable typed arrays.
import { templateData } from './build.js';
import { leafAtlasData, barkData } from './textures.js';
import { FORMS } from './forms.js';

let Tree = null;
const xfer = o => {
  const list = [];
  const walk = v => {
    if (!v || typeof v !== 'object') return;
    if (ArrayBuffer.isView(v)) { if (!list.includes(v.buffer)) list.push(v.buffer); return; }
    for (const k in v) walk(v[k]);
  };
  walk(o); return list;
};

self.onmessage = async e => {
  const m = e.data;
  try {
    let result;
    if (m.type === 'init') {
      // ez-tree loads its own bark / leaf images when imported; there is no DOM here, so give it an
      // inert image element for the duration of the import (those textures are never used).
      const had = 'document' in self;
      if (!had) self.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
      Tree = (await import(m.ezUrl)).Tree;
      if (!had) delete self.document;
      result = true;
    } else if (m.type === 'kit') {
      const f = FORMS[m.key];
      result = { atlas: leafAtlasData(f.leaf, m.key), bark: barkData(f.bark || {}, m.key) };
    } else if (m.type === 'tpl') {
      result = templateData(Tree, m.key, FORMS[m.key], m.seed, m.lods);
    }
    self.postMessage({ id: m.id, result }, xfer(result));
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err && err.stack || err) });
  }
};

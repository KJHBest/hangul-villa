// Worker for procedural material textures  [lookdev]  (see texgen.js / materials.js)
import { generateFamily } from './texgen.js';
self.onmessage = (e) => {
  const { id, name, size, full } = e.data;
  try {
    const r = generateFamily(name, size, full);
    const tr = [r.alb, r.nrm, r.orm].filter(Boolean).map((a) => a.buffer);
    self.postMessage({ id, ...r }, tr);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};

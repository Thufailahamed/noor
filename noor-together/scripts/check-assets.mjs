import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { furniture, starter } from '../packages/types/src/hearth.ts';
const hashes = {
  "snow-care-v1.png":"a33d08f9c3e5b021c385c06524b7fe05ebf448135b73662fe97f65f0d1f9735e",
  'honey-v1.png': 'bbee4ca1fe071a02ab98cd645d9bcf35b61c5f04e9c7ca81dd220d2be3a6de11',
  'maple-v1.png': '66382289052a64536e30554e94b3f1c5412f46c9ea46dbd013a4b5b889f3764c',
  'bloom-v1.png': '16409e9aea4a9c7913af35c4062039ebddaf25a8b9b885fc66933aea7824a5ce',
  'garden-v1.png': 'c2d3893522ebec5a4354722dff5df910086c093e6a939bb62dfda7810c9d0449',
  'mist-v1.png': 'e796d66f3b9847105c280ca42c76bb9ad61399a3ab12831b9198ae7408ac213c',
  'hearth-v1.png': '3890eac4d4f383943db1a843b18a988a862060350be237de073b020d1d106b48',
  'salon-v1.png': '8553149eeaa5f098cdb7075ad61969c5de00b20baf1d6e651c85d123f71609ab',
};
for (const [path, hash] of Object.entries(hashes)) {
  const bytes = readFileSync(new URL('../apps/mobile/assets/' + path, import.meta.url));
  assert(bytes.length <= 4194304, path);
  assert.equal(bytes.readUInt32BE(16), 1254);
  assert.equal(bytes.readUInt32BE(20), 1254);
  assert.equal(bytes[25], 6, 'Expected RGBA');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash);
}
const ids = new Set();
for (const a of furniture) {
  assert(!ids.has(a.id), a.id);
  ids.add(a.id);
  const [x, y, w, h] = a.crop;
  assert(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1254 && y + h <= 1254, a.id);
  assert(a.anchor >= 0 && a.anchor <= 1 && a.width > 0);
  assert([a.w, a.d].every((n) => Number.isInteger(n) && n > 0 && n <= 10));
  assert(a.rotations.includes(0) && a.rotations.every((r) => [0, 90].includes(r)));
  assert(hashes[a.image] && hashes[a.preview]);
}
for (const id in starter) assert(ids.has(id));
console.log(ids.size, 'sprites verified');

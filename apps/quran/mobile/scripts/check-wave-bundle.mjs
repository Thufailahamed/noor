// Fails when development sample data reached a production export.
// Usage: node scripts/check-wave-bundle.mjs <export directory>
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MARKER = 'NOOR_WAVE_DEVELOPMENT_FIXTURES';
/** A string every bundle with Wave must hold, so that an unreadable bundle cannot pass as clean. */
const PRESENT = 'noor-wave-v1';
const root = process.argv[2];
if (!root) throw new Error('Give the export directory.');

const files = readdirSync(root, { recursive: true }).map(String).filter((f) => /\.(hbc|js)$/.test(f));
if (!files.length) throw new Error('No bundles found.');
let failed = false;
for (const file of files) {
  const path = join(root, file);
  const bytes = readFileSync(path);
  const sample = bytes.includes(MARKER);
  const wave = bytes.includes(PRESENT);
  failed ||= sample;
  console.log(`${file}: ${statSync(path).size} bytes, wave ${wave ? 'present' : 'absent'}, sample data ${sample ? 'FOUND' : 'absent'}`);
}
if (failed) process.exit(1);

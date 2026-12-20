import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeedSql } from './seed-builder';

const directory = dirname(fileURLToPath(import.meta.url));
const outputPath = join(directory, 'local.generated.sql');
const sql = buildSeedSql(new Date());
writeFileSync(outputPath, sql, 'utf8');
console.log(`Generated development seed SQL (${sql.length.toLocaleString()} chars) at ${outputPath}`);

import { applyD1Migrations } from 'cloudflare:test';
import { testEnv } from './helpers';

await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);

/** Splits a SQL script on semicolons that are outside string literals and comments. */
function splitSql(script: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inString = false;
  for (let i = 0; i < script.length; i++) {
    const ch = script[i]!;
    const next = script[i + 1];
    if (!inString && ch === '-' && next === '-') {
      const end = script.indexOf('\n', i);
      i = end === -1 ? script.length : end;
      continue;
    }
    if (ch === "'") {
      if (inString && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inString = !inString;
      current += ch;
      continue;
    }
    if (!inString && ch === ';') {
      const trimmed = current.trim();
      if (trimmed && !/^(BEGIN TRANSACTION|COMMIT)$/i.test(trimmed)) statements.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }
  const last = current.trim();
  if (last) statements.push(last);
  return statements;
}

const statements = splitSql(testEnv.TEST_SEED);
for (let i = 0; i < statements.length; i += 100) {
  await testEnv.DB.batch(statements.slice(i, i + 100).map((s) => testEnv.DB.prepare(s)));
}

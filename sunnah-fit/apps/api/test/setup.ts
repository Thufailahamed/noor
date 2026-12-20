import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

interface TestEnv {
  DB: D1Database;
  TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
  TEST_SEED: string;
}

const testEnv = env as unknown as TestEnv;
await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);

const statements = testEnv.TEST_SEED.replace(/^\s*--.*$/gm, '')
  .split(';\n')
  .map((statement) => statement.trim())
  .filter(Boolean);

for (const statement of statements) {
  await testEnv.DB.prepare(statement).run();
}

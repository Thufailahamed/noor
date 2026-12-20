import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('../../packages/database/migrations');
  const seed = readFileSync('../../packages/database/seeds/local.generated.sql', 'utf8');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            ENVIRONMENT: 'test',
            ALLOWED_ORIGINS: 'http://localhost:3000,http://localhost:3001',
            ALLOW_DEMO_AUTH: 'true',
            SESSION_TTL_DAYS: '30',
            RATE_LIMIT_MAX: '10000',
            RATE_LIMIT_WINDOW_SECONDS: '60',
            AI_DEFAULT_PROVIDER: 'mock',
            AI_DEFAULT_MODEL: 'mock-coach-v1',
            TEST_MIGRATIONS: migrations,
            TEST_SEED: seed,
          },
        },
      }),
    ],
    test: {
      setupFiles: ['./test/setup.ts'],
      testTimeout: 30_000,
      include: ['test/**/*.test.ts'],
    },
  };
});

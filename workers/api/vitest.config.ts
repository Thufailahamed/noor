import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('../../database/migrations');
  const seed = readFileSync('../../database/seeds/reference.sql', 'utf8');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          // Test only values. Credentials are blanked so tests never reach the real provider.
          bindings: {
            ENVIRONMENT: 'test',
            QF_CLIENT_ID: '',
            QF_CLIENT_SECRET: '',
            IMMERSIVE_EDITOR_IDS: 'test-immersive-editor',
            IMMERSIVE_REVIEWER_IDS: 'test-immersive-reviewer',
            REVENUECAT_API_KEY: '',
            REVENUECAT_PROJECT_ID: '',
            REVENUECAT_PRODUCTS: '',
            REVENUECAT_WEBHOOK_AUTH: '',
            TEST_MIGRATIONS: migrations,
            TEST_SEED: seed,
          },
        },
      }),
    ],
    test: { setupFiles: ['./test/setup.ts'], testTimeout: 30_000 },
  };
});

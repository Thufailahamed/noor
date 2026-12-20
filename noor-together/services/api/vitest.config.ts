import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('../../database/migrations');
  const seed = ['reference.sql', 'questions.sql', 'connection_content.sql', 'phase41_content.sql', 'deen_content.sql', 'deen_v2_content.sql', 'memories.sql', 'creative_studio.sql', 'our_life.sql', 'intelligent_life.sql', 'academy_content.sql', 'immersive_content.sql']
    .map((file) => readFileSync(`../../database/seeds/${file}`, 'utf8'))
    .join('\n');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            ENVIRONMENT: 'test',
            REQUIRE_VERIFIED_EMAIL: 'false',
            GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', APPLE_BUNDLE_ID: 'app.noor.together', RESEND_API_KEY: '',
            REVENUECAT_WEBHOOK_AUTH: 'test-webhook-secret',
            REVENUECAT_PRODUCTS: '{"prod_month":"plus_month","prod_year":"plus_year"}',
            TEST_MIGRATIONS: migrations,
            TEST_SEED: seed,
          },
        },
      }),
    ],
    test: { setupFiles: ['./test/setup.ts'], testTimeout: 60_000 },
  };
});

import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/schema/index.ts',
  out: './migrations',
  dbCredentials: {
    url: './.local.sqlite',
  },
  strict: true,
  verbose: false,
});

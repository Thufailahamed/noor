import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/.expo/**',
      '**/.wrangler/**',
      '**/dist/**',
      '**/next-env.d.ts',
      '**/worker-configuration.d.ts',
      'apps/quran/mobile/expo-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/scripts/**/*.mjs'],
    languageOptions: {
      globals: Object.fromEntries(
        ['AbortSignal', 'Buffer', 'URL', 'console', 'fetch', 'process', 'setTimeout'].map((name) => [name, 'readonly']),
      ),
    },
  },
  {
    files: ['apps/quran/site/public/**/*.js'],
    languageOptions: {
      globals: Object.fromEntries(
        ['IntersectionObserver', 'cancelAnimationFrame', 'document', 'performance', 'requestAnimationFrame', 'setTimeout', 'window'].map((name) => [name, 'readonly']),
      ),
    },
  },
);

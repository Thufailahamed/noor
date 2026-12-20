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
  // Two config files (this one and another in the workspace) make typescript-eslint's root ambiguous; name it.
  { languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } } },
  {
    // noor-together was imported with the same relaxed rules as sunnah-fit: unused names and any are warnings,
    // and CommonJS requires are allowed.
    files: ['noor-together/**/*.{ts,tsx,mts,js,mjs,cjs}'],
    languageOptions: {
      globals: Object.fromEntries(['crypto', 'module', 'performance', 'require'].map((name) => [name, 'readonly'])),
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-require-imports': 'off',
      // Left as warnings until someone who knows that code reviews each one.
      'no-useless-assignment': 'warn',
      'no-self-assign': 'warn',
      '@typescript-eslint/no-unused-expressions': 'warn',
    },
  },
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

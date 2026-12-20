import { hasKey } from '@noor-together/localization';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = [
  'app/(tabs)/connect.tsx',
  'src/features/modules/connect.tsx',
  ...readdirSync('src/features/connect').map((f) => `src/features/connect/${f}`),
];

describe('Connect copy', () => {
  it('has an English dictionary entry for every literal string used', () => {
    const missing = new Set<string>();
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/\bt\(\s*'([^']+)'/g)) {
        const key = match[1]!;
        if (!key.includes('${') && !hasKey(key)) missing.add(`${key} (${file})`);
      }
      for (const match of source.matchAll(/\bt\(\s*`([^`$]+)`/g)) {
        const key = match[1]!;
        if (!hasKey(key)) missing.add(`${key} (${file})`);
      }
    }
    expect([...missing].sort()).toEqual([]);
  });
});

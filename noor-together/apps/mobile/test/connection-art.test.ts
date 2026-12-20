import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const files = [
  'packages/ui/src/connection-art.tsx',
  ...readdirSync(resolve(root, 'apps/mobile/src/features/connect')).map((f) => `apps/mobile/src/features/connect/${f}`),
];

describe('Connection artwork', () => {
  it('never leaves template interpolation inside a static JSX string', () => {
    const broken: string[] = [];
    for (const file of files) {
      const source = readFileSync(resolve(root, file), 'utf8');
      source.split('\n').forEach((line, index) => {
        if (/="[^"]*\$\{[^"]*"/.test(line)) broken.push(`${file}:${index + 1}`);
      });
    }
    expect(broken).toEqual([]);
  });
});

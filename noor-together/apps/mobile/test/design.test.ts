import { describe, expect, it } from 'vitest';
import { themeColors, resolvePalette } from '@noor-together/design-tokens';
import { games } from '@noor-together/content';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

function luminance(hex: string) {
  const linear = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
}

function readable(text: string, background: string) {
  const [a, b] = [luminance(text), luminance(background)].sort((x, y) => y - x);
  expect((a! + 0.05) / (b! + 0.05), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
}

describe('Personal themes', () => {
  it('respects an explicit choice independently of spouse role', () => {
    // 'auto' never infers a theme from role/gender; it is the neutral Azure default for everyone.
    expect(resolvePalette('auto', 'wife')).toBe('ocean');
    expect(resolvePalette('auto', 'husband')).toBe('ocean');
    expect(resolvePalette(undefined, 'wife')).toBe('ocean');
    expect(resolvePalette('rose', 'husband')).toBe('rose');
    expect(resolvePalette('ocean', 'wife')).toBe('ocean');
  });
  for (const palette of ['ocean', 'rose'] as const) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${palette} ${mode} supports normal text contrast`, () => {
        const c = themeColors(mode, 'default', palette);
        for (const bg of [c.background, c.surface, c.surfaceMuted, c.primarySoft, ...Object.values(c.feature)]) {
          readable(c.text, bg);
          readable(c.textMuted, bg);
        }
        readable(c.textOnPrimary, c.action);
        readable(c.textOnPrimary, c.actionPressed);
        readable(c.primaryText, c.primarySoft);
        readable(c.primaryText, c.feature.connect);
        readable(c.warning, c.background);
        readable(c.premium, c.background);
        readable(c.danger, c.dangerSoft);
        readable(c.success, c.successSoft);
        readable(c.reward, c.rewardSoft);
      });
    }
  }
});

it('ships local artwork for each game', () => {
  for (const game of games) {
    expect(existsSync(resolve(import.meta.dirname, '../../../packages/ui/src/artwork', game.key + '.webp'))).toBe(true);
  }
});

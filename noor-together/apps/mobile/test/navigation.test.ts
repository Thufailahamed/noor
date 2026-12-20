/** Smoke test: every screen has copy, a component entry, and every literal link resolves. */
import { hasKey } from '@noor-together/localization';
import { featureById } from '@noor-together/types';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { manifest } from '../src/features/manifest';
import { nextOnboardingRoute, safeRoute } from '../src/lib/routes';

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const sources = [...walk('app'), ...walk('src')].map((f) => readFileSync(f, 'utf8')).join('\n');
const screens = Object.entries(manifest).flatMap(([module, list]) => Object.keys(list).map((screen) => [module, screen, list[screen]!] as const));
const staticRoutes = walk('app').filter((f) => !f.includes('[') && !f.includes('_layout')).map((f) => f.replace(/^app/, '').replace('/(tabs)', '').replace(/\.tsx$/, '').replace(/\/index$/, '/'));

describe('navigation', () => {
  it('has copy and a registered feature for every screen', () => {
    for (const [module, screen, meta] of screens) {
      expect(hasKey(`screens.${module}.${screen}.title`), `${module}/${screen}`).toBe(true);
      expect(featureById(meta.feature)).toBeDefined();
    }
  });

  it('has a component for every screen', () => {
    for (const [module, screen] of screens) {
      const file = ['home', 'connect', 'play', 'settings', 'deen'].includes(module) ? module : ['memories', 'future'].includes(module) ? 'journey' : module === 'widgets' ? 'widgets' : 'more';
      const source = readFileSync(`src/features/modules/${file}.tsx`, 'utf8');
      const block = source.slice(source.indexOf(`export const ${module} = {`));
      expect(block, `${module}/${screen}`).toMatch(new RegExp(`\\n  ['"]?${screen}['"]?[:,]`));
    }
  });

  it('only links to screens that exist', () => {
    const links = [...sources.matchAll(/(?:push|replace)\(\s*['`](\/[^'`?$]*)(?=['`?])|href=['"](\/[^'"]*)['"]|to: '(\/[^']*)'/g)].map((m) => (m[1] ?? m[2] ?? m[3])!);
    expect(links.length).toBeGreaterThan(30);
    for (const link of links) {
      const [, module, screen] = link.split('/');
      const ok = staticRoutes.includes(link) || Boolean(manifest[module!]?.[screen!]);
      expect(ok, link).toBe(true);
    }
  });

  it('refuses unknown notification routes', () => {
    expect(safeRoute('/connect/question')).toBe('/connect/question');
    expect(safeRoute('https://evil.example')).toBeNull();
    expect(safeRoute('/../secret')).toBeNull();
  });

  it('routes onboarding in order', () => {
    expect(nextOnboardingRoute({ emailVerified: false, onboarded: false, hasCouple: false, pendingCode: null })).toBe('/onboarding/verify');
    expect(nextOnboardingRoute({ emailVerified: true, onboarded: false, hasCouple: false, pendingCode: null })).toBe('/onboarding/profile');
    expect(nextOnboardingRoute({ emailVerified: true, onboarded: true, hasCouple: false, pendingCode: 'X' })).toBe('/onboarding/join');
    expect(nextOnboardingRoute({ emailVerified: true, onboarded: true, hasCouple: true, pendingCode: null })).toBe('/home');
  });
});

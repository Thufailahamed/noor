import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { manifest } from '../src/features/manifest';

const ACADEMY_SCREENS = [
  'dashboard', 'paths', 'path', 'catalog', 'course', 'lesson', 'scenarios', 'scenario', 'programs', 'program',
  'daily', 'library', 'search', 'journal', 'worksheets', 'shared', 'my-learning', 'certificates', 'preferences',
  'progress', 'saved', 'safety-resources',
  // Phase 10.1 immersive
  'stories', 'story', 'simulations', 'simulation', 'skills', 'skill', 'labs', 'onboarding', 'workshops', 'workshop',
];

// Same source-level check as navigation.test.ts (importing the registry pulls in Expo mocks).
const moreSource = readFileSync('src/features/modules/more.tsx', 'utf8');
const learnBlock = moreSource.slice(moreSource.indexOf('export const learn = {'));

describe('NOOR Academy mobile module (Phase 10)', () => {
  it('registers a live component for every academy screen', () => {
    for (const screen of ACADEMY_SCREENS) {
      expect(manifest.learn?.[screen], screen).toBeDefined();
      expect(manifest.learn?.[screen]?.live, screen).toBe(true);
      expect(learnBlock, screen).toMatch(new RegExp(`\\n  ['"]?${screen.replaceAll('-', '\\-')}['"]?[:,]`));
    }
  });

  it('gates Learn Together behind a couple space', () => {
    expect(manifest.learn?.shared?.couple).toBe('space');
    // Individual learning must not require pairing (spec §17).
    expect(manifest.learn?.dashboard?.couple).toBeUndefined();
    expect(manifest.learn?.journal?.couple).toBeUndefined();
  });

  it('keeps safety resources reachable without a course prerequisite', () => {
    expect(manifest.learn?.['safety-resources']?.live).toBe(true);
  });

  it('registers optional onboarding and the couples workshop flow as live screens', () => {
    expect(manifest.learn?.onboarding?.live).toBe(true);
    expect(manifest.learn?.onboarding?.couple).toBeUndefined();
    expect(manifest.learn?.workshops?.feature).toBe('academy.workshops');
    expect(manifest.learn?.workshop?.feature).toBe('academy.workshops');
    expect(manifest.learn?.workshops?.live).toBe(true);
  });

  it('uses the path-themed editorial hero components across Academy courses and home', () => {
    const screens = readFileSync('src/features/academy/screens.tsx', 'utf8');
    const components = readFileSync('src/features/academy/components.tsx', 'utf8');
    expect(screens).toContain('AcademyHero');
    expect(screens).toContain('CourseCard');
    expect(screens).toContain('PathCard');
    expect(components).toContain('AcademyHero');
    expect(readFileSync('src/features/academy/theme.ts', 'utf8')).toContain('academyPathTheme');
    expect(readFileSync('src/features/academy/art.tsx', 'utf8')).toContain('PATH_MOTIFS');
    expect(screens).toContain('lesson.pathKey');
  });

  it('labels workshop sharing as explicit and private preparation as owner-only in UI copy', () => {
    const workshop = readFileSync('src/features/academy/workshop-screens.tsx', 'utf8');
    expect(workshop).toContain('Only you can see this until you choose to share');
    expect(workshop).toContain('never marks them as present early');
    expect(workshop).toContain('Save private response');
    expect(readFileSync('src/features/academy/screens.tsx', 'utf8')).not.toContain('stay available on this device');
  });
});

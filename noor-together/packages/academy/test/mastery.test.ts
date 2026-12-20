import { describe, expect, it } from 'vitest';
import {
  ACADEMY_COURSES, ACADEMY_DESIGN_TOKENS, ACADEMY_PATH_THEMES, ACADEMY_PATHS, ACADEMY_SOURCES, COURSE_CONTAINING_SENSITIVE_SAFETY_LESSON, academyPathTheme,
  DAILY_LESSONS, SIMULATIONS, SKILLS, STORIES, WORKSHOPS, academyContrastRatio, allPublishedLessons,
  exerciseRouteFor, replayStorySession, storyBranchReport, validateAcademyCatalog, validateLessonContent,
  validateStoryGraph, validateWorkshopDefinition, workshopByKey,
  type StoryDefinition,
} from '../src/index.js';

const registries = {
  characterKeys: ['adam', 'maryam', 'yusuf', 'amina-fintech', 'ibrahim', 'safiya', 'omar', 'hana', 'zayd', 'layla-finance', 'hassan', 'khadija-elder'],
  environmentKeys: [
    'cozy-living-room', 'modern-apartment', 'family-dining-room', 'peaceful-garden', 'coffee-shop', 'home-office',
    'kitchen', 'family-courtyard', 'study-room', 'park', 'airport-waiting', 'ramadan-dining', 'evening-balcony',
    'family-gathering', 'wedding-prep', 'finance-workspace', 'childrens-playroom', 'traditional-courtyard',
    'rainy-afternoon-home', 'sunset-seaside',
  ],
  sourceIds: ACADEMY_SOURCES.map((s) => s.id),
  skillKeys: SKILLS.map((s) => s.key),
};

describe('Phase 10.2 narrative validation mastery', () => {
  it('every story and simulation validates, every chapter is covered for published stories, and branch report reaches every choice', () => {
    for (const def of [...STORIES, ...SIMULATIONS]) {
      const v = validateStoryGraph(def, registries);
      expect(v.errors, `${def.key}: ${v.errors.join('; ')}`).toEqual([]);
      const report = storyBranchReport(def, registries);
      expect(report.valid, `${def.key}: ${report.errors.join('; ')}`).toBe(true);
      expect(report.reachableNodes.length, def.key).toBe(def.nodes.length);
      expect(report.reachableChoices).toBe(report.totalChoices);
      expect(report.endings.length, def.key).toBeGreaterThan(0);
      expect(report.deadEnds, def.key).toEqual([]);
    }
  });

  it('rejects dead-end nodes, missing explanations, bad expressions, uncovered chapters and duplicate choices', () => {
    const base = STORIES.find((s) => s.key === 'the-unspoken-expectation')!;
    const clone = (mutate: (d: StoryDefinition) => void): StoryDefinition => {
      const d = structuredClone(base) as StoryDefinition;
      mutate(d);
      return d;
    };
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'd1')!.nextNodeId = null; }), registries).errors.join(' ')).toContain('dead end');
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'dec1')!.choices![0]!.label = ''; }), registries).errors.join(' ')).toContain('label');
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'dec1')!.choices![0]!.explanation = ''; }), registries).errors.join(' ')).toContain('explanation');
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'd1')!.expression = 'furious'; }), registries).errors.join(' ')).toContain('expression');
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'd1')!.characterKey = 'stranger'; }), registries).errors.join(' ')).toContain('character');
    expect(validateStoryGraph(clone((d) => { d.chapters.push({ id: 'ch3', title: 'Empty chapter' }); }), registries).errors.join(' ')).toContain('chapter');
    expect(validateStoryGraph(clone((d) => { const c = d.nodes.find((n) => n.id === 'dec1')!.choices!; c[1]!.id = c[0]!.id; }), registries).errors.join(' ')).toContain('duplicate choice');
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'dec1')!.choices![0]!.condition = { var: 'flag', op: 'gt', value: 'yes' }; }), registries).errors.join(' ')).toContain('condition');
  });

  it('replayStorySession derives deterministic checkpoints and rejects impossible or extra choices', () => {
    const def = STORIES.find((s) => s.key === 'the-unspoken-expectation')!;
    const early = replayStorySession(def, 'b-assume', ['assume']);
    expect(early).not.toBeNull();
    expect(early!.nodeId).toBe('b-assume');
    expect(early!.variables.assumed).toBe(true);
    expect(replayStorySession(def, 'b-assume', [])).toBeNull();
    expect(replayStorySession(def, 'b-assume', ['assume', 'assign'])).toBeNull();
    expect(replayStorySession(def, 'end', ['ask'])).toBeNull();

    const finished = replayStorySession(def, 'end', ['ask', 'assign']);
    expect(finished).not.toBeNull();
    expect(finished!.finished).toBe(true);
    expect(finished!.completedChapters).toEqual(['ch1', 'ch2']);
    expect(finished!.takenChoices).toEqual(['ask', 'assign']);
    expect(finished!.variables.mapped).toBe(true);
    expect(replayStorySession(def, 'end', ['nope', 'assign'])).toBeNull();
  });
});

describe('Phase 10.2 curriculum and source integrity', () => {
  it('catalog validation passes and source registry covers every reference', () => {
    const report = validateAcademyCatalog();
    expect(report.errors).toEqual([]);
    expect(report.valid).toBe(true);
    expect(report.counts.paths).toBe(20);
    expect(report.counts.courses).toBe(ACADEMY_COURSES.length);
    expect(report.counts.courses).toBe(20);
    expect(report.counts.publishedCourses).toBe(15);
    expect(report.counts.draftCourses).toBe(5);
    expect(report.counts.lessons).toBe(130);
    expect(report.counts.authoredLessons).toBe(170);
    expect(report.counts.sources).toBe(ACADEMY_SOURCES.length);
    expect(report.counts.workshops).toBe(WORKSHOPS.length);
    expect(report.counts.scenarios).toBe(26);
    expect(report.counts.dailyLessons).toBe(40);
    expect(report.counts.programs).toBe(18);
    expect(report.counts.worksheets).toBe(23);
    expect(new Set(ACADEMY_SOURCES.map((s) => s.id)).size).toBe(ACADEMY_SOURCES.length);
    expect(ACADEMY_PATHS).toHaveLength(20);
    expect(COURSE_CONTAINING_SENSITIVE_SAFETY_LESSON.key).toBe('navigating-disagreements');

    const ids = new Set(ACADEMY_SOURCES.map((s) => s.id));
    for (const b of allPublishedLessons.flatMap((l) => l.blocks)) {
      if (b.kind === 'source_card') expect(ids.has(b.sourceId), b.sourceId).toBe(true);
    }
    for (const d of DAILY_LESSONS) expect(ids.has(d.sourceId), d.sourceId).toBe(true);
    expect(ids.has('quran-4-21')).toBe(true);
  });

  it('registers the Qur’an 4:21 reference used by the nikah lesson and drops misapplied citations', () => {
    expect(ACADEMY_SOURCES.find((s) => s.id === 'quran-4-21')?.reference).toContain("Qur'an 4:21");
    const nikah = allPublishedLessons.find((l) => l.slug === 'nikah-covenant')!;
    expect(nikah.sourceIds).toContain('quran-4-21');
    const hospitality = allPublishedLessons.find((l) => l.slug === 'hospitality-boundaries')!;
    expect(hospitality.sourceIds).not.toContain('quran-49-10');
    const sharedIntention = DAILY_LESSONS.find((d) => d.key === 'd14')!;
    expect(sharedIntention.sourceId).not.toBe('quran-2-228');
  });

  it('validateLessonContent catches missing sources, empty objectives and short alt text', () => {
    const lesson = allPublishedLessons[0]!;
    expect(validateLessonContent(lesson, { sourceIds: lessonsSourceIds() }).valid).toBe(true);
    expect(validateLessonContent({ ...lesson, sourceIds: ['missing'] }, { sourceIds: lessonsSourceIds() }).errors.join(' ')).toContain('source');
    expect(validateLessonContent({ ...lesson, objective: '' }, { sourceIds: lessonsSourceIds() }).errors.join(' ')).toContain('objective');
    const reading = lesson.blocks.find((b) => b.kind === 'illustrated_reading');
    if (reading?.kind === 'illustrated_reading') {
      expect(validateLessonContent({ ...lesson, blocks: lesson.blocks.map((b) => (b.id === reading.id ? { ...b, altText: '' } : b)) }, { sourceIds: lessonsSourceIds() }).errors.join(' ')).toContain('alt text');
    }
  });
});

function lessonsSourceIds() {
  return ACADEMY_SOURCES.map((s) => s.id);
}

describe('Phase 10.2 Our Shared Vision Workshop', () => {
  it('ships a complete, validated, private-prep + explicitly-shared workshop', () => {
    expect(WORKSHOPS.length).toBeGreaterThanOrEqual(1);
    const w = workshopByKey('our-shared-vision')!;
    expect(w.status).toBe('published');
    expect(w.steps.some((s) => s.kind === 'reflection_private' && s.share === 'private')).toBe(true);
    expect(w.steps.some((s) => s.kind === 'shared_activity' && s.share === 'explicit')).toBe(true);
    expect(w.steps.some((s) => s.kind === 'vision_statement')).toBe(true);
    expect(w.steps.some((s) => s.kind === 'commitment')).toBe(true);
    expect(w.objectives.length).toBeGreaterThan(1);
    expect(JSON.stringify(w)).not.toMatch(/compatibilityScore|marriageScore|diagnos/i);
    expect(validateWorkshopDefinition(w, registries).valid).toBe(true);
  });

  it('rejects invalid workshop definitions', () => {
    const base = workshopByKey('our-shared-vision')!;
    const bad = structuredClone(base);
    bad.steps.push(structuredClone(bad.steps[0]!));
    expect(validateWorkshopDefinition(bad, registries).errors.join(' ')).toContain('duplicate step');
    const missingSource = { ...structuredClone(base), sourceIds: ['missing'] };
    expect(validateWorkshopDefinition(missingSource, registries).errors.join(' ')).toContain('source');
    const privateShared = structuredClone(base);
    const step = privateShared.steps.find((s) => s.share === 'private')!;
    step.share = 'explicit';
    step.kind = 'reflection_private';
    expect(validateWorkshopDefinition(privateShared, registries).errors.join(' ')).toContain('private');
    const unreviewed = { ...structuredClone(base), reviewStatus: 'draft' };
    expect(validateWorkshopDefinition(unreviewed, registries).errors.join(' ')).toContain('review');
  });
});

describe('Phase 10.2 design tokens and accessibility', () => {
  it('exposes the editorial palette with WCAG AA text pairings in light and dark', () => {
    const t = ACADEMY_DESIGN_TOKENS;
    expect(t.palette.deepEmerald).toBe('#25463C');
    expect(t.palette.champagneGold).toBe('#C5A46D');
    expect(t.palette.warmIvory).toBe('#FAF7EF');
    expect(t.palette.midnightNavy).toBe('#26334D');
    for (const [name, pair] of Object.entries(t.contrastPairs)) {
      expect(academyContrastRatio(pair[0], pair[1]), name).toBeGreaterThanOrEqual(4.5);
    }
    expect(t.dark.paper).not.toBe(t.light.paper);
    expect(t.motion.reducedMs).toBe(0);
  });

  it('gives every one of the 20 learning paths its own light/dark theme and motif', () => {
    for (const path of ACADEMY_PATHS) {
      const theme = ACADEMY_PATH_THEMES[path.key];
      expect(theme, path.key).toBeDefined();
      expect(theme!.label.length).toBeGreaterThan(2);
      expect(theme!.motif.length).toBeGreaterThan(2);
      expect(theme!.light.soft).not.toBe(theme!.light.softAlt);
      expect(academyPathTheme(path.key, 'dark').soft).not.toBe(academyPathTheme(path.key, 'light').soft);
      for (const [accent, bg] of [[theme!.light.accent, ACADEMY_DESIGN_TOKENS.light.paper], [theme!.light.accent, theme!.light.soft], [theme!.dark.accent, ACADEMY_DESIGN_TOKENS.dark.paper], [theme!.dark.accent, theme!.dark.soft]] as const) {
        expect(academyContrastRatio(accent, bg), `${path.key} accent contrast`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(Object.keys(ACADEMY_PATH_THEMES)).toHaveLength(20);
  });

  it('maps story exercise refs to real, routable learning destinations', () => {
    expect(exerciseRouteFor('shared-responsibilities')).toBe('/learn/skill');
    expect(exerciseRouteFor('labs:finance')).toBe('/learn/labs');
    expect(exerciseRouteFor('finance-lab')).toBe('/learn/labs');
    for (const def of STORIES.filter((s) => s.status === 'published')) {
      for (const n of def.nodes) {
        if (n.kind === 'exercise' && n.exerciseRef) expect(exerciseRouteFor(n.exerciseRef), `${def.key}/${n.id}`).toBeTruthy();
      }
    }
  });
});

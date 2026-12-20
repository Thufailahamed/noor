/**
 * NOOR Academy (Phase 10) — Islamic Marriage Academy API.
 *
 * Privacy architecture (§29, §54): lesson reflections, journal bodies and assessment
 * answers are owner-scoped rows. They are returned only to their owner, never through
 * couple endpoints, dashboard "shared" fields, admin routes, widgets or analytics.
 * Sensitive paths (safety, adult intimacy) are excluded from dashboard continue/saved/
 * completed lists, recommendations, library and search results served as shared
 * surfaces. Shared learning synchronizes only lesson id, block index and revision.
 */
import {
  ACADEMY_PATHS, LESSON_ACTIONS, certificateEligible, dailyLessonForDay, evaluateExercise,
  isSensitivePath, programItemForDay, recommendCourses, validateLessonBlocks,
  type AcademyLesson, type LessonBlock,
} from '@noor-together/academy';
import type {
  AcademyCourseDetailDto, AcademyCourseSummaryDto, AcademyDashboardDto, AcademyLessonDetailDto,
  AcademyLessonSummaryDto, AcademyPathDto, AcademyPreferencesDto,
} from '@noor-together/types';
import {
  academyAssessmentSchema, academyCertificateSchema, academyCheckSchema, academyDownloadSchema,
  academyEnrollSchema, academyJournalSchema, academyJournalUpdateSchema, academyLessonProgressSchema,
  academyPreferencesSchema, academyProgramActionSchema, academyProgramEnrollSchema,
  academyScenarioRespondSchema, academySharedSessionActionSchema, academySharedSessionCreateSchema,
  academyWorksheetResponseSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, publish, requireCouple } from '../lib/couple';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

const NOTICE = 'NOOR Academy lessons are original editorial relationship education. Qur’an references are paraphrases linked to the source registry and are pending qualified scholarly review — they are not rulings, therapy, or a guarantee of any outcome.';
const SESSION_TTL_MS = 7 * 86_400_000;

interface CourseRow { id: string; path_key: string; title: string; description: string; audience: string; difficulty: string; cover_key: string; tier: string; review_status: string; religious_review: string; status: string }
interface LessonRow { id: string; course_id: string; module_id: string | null; slug: string; title: string; objective: string; minutes: number; illustration_key: string; blocks: string; source_ids: string; version: number; review_status: string; religious_review: string; professional_review: string; position: number }
interface ProgressRow { completed_at: number | null; saved: number; position: number; reflection: string | null; answers: string | null; time_spent_seconds: number; audio_position_seconds: number; updated_at: number }
interface PrefRow { interests: string; life_stage: string | null; preferred_minutes: number | null; preferred_formats: string; personalization_enabled: number; daily_categories: string; preferred_schedule: string; preferred_mode: string; adult_confirmed: number }

const safeJson = <T>(raw: string | null | undefined, fallback: T): T => { try { return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } };
const lessonBlocks = (row: LessonRow): LessonBlock[] => safeJson<LessonBlock[]>(row.blocks, []);

async function prefsOf(env: Env, userId: string): Promise<AcademyPreferencesDto> {
  const r = await first<PrefRow>(env, 'SELECT interests,life_stage,preferred_minutes,preferred_formats,personalization_enabled,daily_categories,preferred_schedule,preferred_mode,adult_confirmed FROM academy_preferences WHERE user_id=?', userId);
  return {
    interests: safeJson<string[]>(r?.interests, []), lifeStage: r?.life_stage ?? null,
    preferredMinutes: r?.preferred_minutes ?? null,
    preferredFormats: safeJson<string[]>(r?.preferred_formats, []), personalizationEnabled: r ? Boolean(r.personalization_enabled) : true,
    dailyCategories: safeJson<string[]>(r?.daily_categories, []),
    preferredSchedule: (['any', 'morning', 'evening', 'weekend'].includes(r?.preferred_schedule ?? '') ? r!.preferred_schedule : 'any') as AcademyPreferencesDto['preferredSchedule'],
    preferredMode: (['individual', 'shared', 'either'].includes(r?.preferred_mode ?? '') ? r!.preferred_mode : 'either') as AcademyPreferencesDto['preferredMode'],
    adultConfirmed: Boolean(r?.adult_confirmed),
  };
}

async function progressOf(env: Env, userId: string, lessonId: string): Promise<ProgressRow | null> {
  return first<ProgressRow>(env, 'SELECT completed_at,saved,position,reflection,answers,time_spent_seconds,audio_position_seconds,updated_at FROM academy_lesson_progress WHERE user_id=? AND lesson_id=?', userId, lessonId);
}

function toLessonSummary(row: LessonRow, p: ProgressRow | null): AcademyLessonSummaryDto {
  return { id: row.id, slug: row.slug, title: row.title, objective: row.objective, minutes: row.minutes, completedAt: p?.completed_at ?? null, saved: Boolean(p?.saved), position: p?.position ?? 0 };
}

async function courseSummary(env: Env, userId: string, row: CourseRow): Promise<AcademyCourseSummaryDto> {
  const path = ACADEMY_PATHS.find((x) => x.key === row.path_key);
  const count = await first<{ n: number; mins: number }>(env, 'SELECT COUNT(*) AS n, COALESCE(SUM(minutes),0) AS mins FROM academy_lessons WHERE course_id=? AND status=\'published\'', row.id);
  const done = await first<{ n: number }>(env, `SELECT COUNT(*) AS n FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id WHERE p.user_id=? AND l.course_id=? AND p.completed_at IS NOT NULL`, userId, row.id);
  const enrolled = await first<{ id: string }>(env, 'SELECT id FROM academy_enrollments WHERE user_id=? AND course_id=?', userId, row.id);
  const total = count?.n ?? 0;
  const completedCount = done?.n ?? 0;
  return {
    id: row.id, title: row.title, description: row.description, pathKey: row.path_key, pathTitle: path?.title ?? row.path_key,
    audience: row.audience, difficulty: row.difficulty, coverKey: row.cover_key, tier: row.tier,
    lessonCount: total, minutes: count?.mins ?? 0, reviewStatus: row.review_status, religiousReview: row.religious_review,
    enrolled: Boolean(enrolled), completedCount, percent: total ? Math.round((completedCount / total) * 100) : 0,
  };
}

async function publishedCourse(env: Env, key: string): Promise<CourseRow> {
  const row = await first<CourseRow>(env, "SELECT * FROM academy_courses WHERE id=? AND status='published'", key);
  if (!row) throw notFound();
  return row;
}

async function publishedLesson(env: Env, id: string): Promise<LessonRow & { course_title: string; path_key: string }> {
  const row = await first<LessonRow & { course_title: string; path_key: string }>(env,
    `SELECT l.*, c.title AS course_title, c.path_key AS path_key FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id
     WHERE l.id=? AND l.status='published' AND c.status='published'`, id);
  if (!row) throw notFound();
  return row;
}

async function guardAdultPath(env: Env, userId: string, pathKey: string) {
  const path = ACADEMY_PATHS.find((p) => p.key === pathKey);
  if (path?.adultRequired) {
    const prefs = await prefsOf(env, userId);
    if (!prefs.adultConfirmed) throw new ApiError(403, 'adult_confirmation_required', 'This adult education path needs a one-time confirmation in your Academy preferences.');
  }
}

export function academyRoutes(app: Hono<AppEnv>) {
  // ---- Dashboard ---------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy', summary: 'Academy dashboard from real learning progress (sensitive activity excluded)', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const profile = await first<{ display_name: string | null }>(c.env, 'SELECT display_name FROM user_profiles WHERE user_id=?', userId);
    const prefs = await prefsOf(c.env, userId);
    const membership = await membershipOf(c.env, userId);

    const enrolled = await all<CourseRow>(c.env, `SELECT c.* FROM academy_enrollments e JOIN academy_courses c ON c.id=e.course_id JOIN academy_learning_paths ap ON ap.key=c.path_key WHERE e.user_id=? AND c.status='published' AND ap.sensitive=0`, userId);
    const summaries = await Promise.all(enrolled.map((r) => courseSummary(c.env, userId, r)));
    const completedCourses = summaries.filter((s) => s.percent === 100).map((s) => s.id);

    const inProgress = await all<LessonRow & { course_title: string }>(c.env,
      `SELECT l.*, c.title AS course_title FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id
       JOIN academy_courses c ON c.id=l.course_id JOIN academy_learning_paths ap ON ap.key=c.path_key
       WHERE p.user_id=? AND p.completed_at IS NULL AND p.position>0 AND ap.sensitive=0 ORDER BY p.updated_at DESC LIMIT 5`, userId);
    const savedRows = await all<LessonRow>(c.env,
      `SELECT l.* FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id JOIN academy_courses c ON c.id=l.course_id
       JOIN academy_learning_paths ap ON ap.key=c.path_key WHERE p.user_id=? AND p.saved=1 AND ap.sensitive=0 ORDER BY p.updated_at DESC LIMIT 10`, userId);
    const recentDone = await all<LessonRow>(c.env,
      `SELECT l.* FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id JOIN academy_courses c ON c.id=l.course_id
       JOIN academy_learning_paths ap ON ap.key=c.path_key WHERE p.user_id=? AND p.completed_at IS NOT NULL AND ap.sensitive=0 ORDER BY p.completed_at DESC LIMIT 10`, userId);
    const savedSummaries = await Promise.all(savedRows.map(async (r) => toLessonSummary(r, await progressOf(c.env, userId, r.id))));
    const doneSummaries = await Promise.all(recentDone.map(async (r) => toLessonSummary(r, await progressOf(c.env, userId, r.id))));
    const continueLearning = await Promise.all(inProgress.map(async (r) => ({ ...toLessonSummary(r, await progressOf(c.env, userId, r.id)), courseId: r.course_id, courseTitle: r.course_title })));

    const allCourses = await all<CourseRow>(c.env, "SELECT * FROM academy_courses WHERE status='published' ORDER BY title");
    const allSummaries = await Promise.all(allCourses.map((r) => courseSummary(c.env, userId, r)));
    const recommended = prefs.personalizationEnabled
      ? recommendCourses({ interests: prefs.interests, lifeStage: prefs.lifeStage, preferredMinutes: prefs.preferredMinutes, preferredFormats: prefs.preferredFormats, personalizationEnabled: true, dailyCategories: prefs.dailyCategories },
        { completedCourseKeys: completedCourses, savedLessonIds: savedRows.map((r) => r.id), enrolledCourseKeys: enrolled.map((r) => r.id) })
      : [];
    const recommendedCourses = recommended.map((r) => allSummaries.find((s) => s.id === r.key)!).filter(Boolean);
    const recommendedPathRow = recommended[0] ? ACADEMY_PATHS.find((p) => p.key === recommended[0]!.pathKey) : undefined;

    const daily = dailyLessonForDay(new Date().toISOString().slice(0, 10), prefs.dailyCategories);
    const dailyRow = await first<{ key: string; title: string; category: string; insight: string; example: string; activity: string; minutes: number; source_id: string | null }>(c.env, "SELECT key,title,category,insight,example,activity,minutes,source_id FROM academy_daily_lessons WHERE key=? AND status='published'", daily.key);

    let pendingSessionId: string | null = null;
    let activeSessionId: string | null = null;
    if (membership?.partnerId) {
      const pending = await first<{ id: string }>(c.env, "SELECT id FROM academy_shared_sessions WHERE couple_id=? AND status='invited' AND invited_by<>? ORDER BY created_at DESC LIMIT 1", membership.coupleId, userId);
      const active = await first<{ id: string }>(c.env, "SELECT id FROM academy_shared_sessions WHERE couple_id=? AND status IN ('active','paused') ORDER BY updated_at DESC LIMIT 1", membership.coupleId);
      pendingSessionId = pending?.id ?? null;
      activeSessionId = active?.id ?? null;
    }

    const programRow = await first<{ id: string; program_key: string; current_day: number; status: string; days: number; title: string }>(c.env,
      `SELECT e.id,e.program_key,e.current_day,e.status,p.days,p.title FROM academy_program_enrollments e JOIN academy_programs p ON p.key=e.program_key WHERE e.user_id=? AND e.status IN ('active','paused') ORDER BY e.updated_at DESC LIMIT 1`, userId);

    const totals = await first<{ completed: number; saved: number; enrolled: number; certs: number; journal: number }>(c.env,
      `SELECT (SELECT COUNT(*) FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id JOIN academy_courses c ON c.id=l.course_id JOIN academy_learning_paths ap ON ap.key=c.path_key WHERE p.user_id=? AND p.completed_at IS NOT NULL AND ap.sensitive=0) AS completed,
              (SELECT COUNT(*) FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id JOIN academy_courses c ON c.id=l.course_id JOIN academy_learning_paths ap ON ap.key=c.path_key WHERE p.user_id=? AND p.saved=1 AND ap.sensitive=0) AS saved,
              (SELECT COUNT(*) FROM academy_enrollments e JOIN academy_courses c ON c.id=e.course_id JOIN academy_learning_paths ap ON ap.key=c.path_key WHERE e.user_id=? AND ap.sensitive=0) AS enrolled,
              (SELECT COUNT(*) FROM academy_certificates cert JOIN academy_courses c ON c.id=cert.course_id JOIN academy_learning_paths ap ON ap.key=c.path_key WHERE cert.user_id=? AND ap.sensitive=0) AS certs,
              (SELECT COUNT(*) FROM academy_journal_entries WHERE user_id=?) AS journal`, userId, userId, userId, userId, userId);

    const dashboard: AcademyDashboardDto = {
      greetingName: profile?.display_name?.split(' ')[0] ?? 'there',
      continueLearning,
      todaysLesson: dailyRow ? { key: dailyRow.key, title: dailyRow.title, category: dailyRow.category, insight: dailyRow.insight, example: dailyRow.example, activity: dailyRow.activity, minutes: dailyRow.minutes, sourceId: dailyRow.source_id } : null,
      recommendedPath: recommendedPathRow ? { key: recommendedPathRow.key, title: recommendedPathRow.title, summary: recommendedPathRow.summary, topics: recommendedPathRow.topics, status: recommendedPathRow.status, sensitive: recommendedPathRow.sensitive, adultRequired: recommendedPathRow.adultRequired, courseCount: allSummaries.filter((s) => s.pathKey === recommendedPathRow.key).length } : null,
      recommendedCourses,
      featuredCourse: allSummaries.find((s) => s.id === 'foundations-of-a-muslim-marriage') ?? allSummaries[0] ?? null,
      learnTogether: { available: Boolean(membership?.partnerId), pendingSessionId, activeSessionId },
      currentProgram: programRow ? { id: programRow.id, programKey: programRow.program_key, title: programRow.title, currentDay: programRow.current_day, totalDays: programRow.days, status: programRow.status } : null,
      savedLessons: savedSummaries,
      recentlyCompleted: doneSummaries,
      totals: { enrolledCourses: totals?.enrolled ?? 0, completedLessons: totals?.completed ?? 0, savedLessons: totals?.saved ?? 0, certificates: totals?.certs ?? 0, journalEntries: totals?.journal ?? 0 },
      notice: NOTICE,
    };
    return c.json(dashboard);
  });

  // ---- Paths & courses -----------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/paths', summary: 'All 20 learning paths with honest publication status', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; summary: string; topics: string; status: string; sensitive: number; adult_required: number }>(c.env, 'SELECT * FROM academy_learning_paths ORDER BY position');
    const counts = await all<{ path_key: string; n: number }>(c.env, "SELECT path_key, COUNT(*) AS n FROM academy_courses WHERE status='published' GROUP BY path_key");
    const byKey = new Map(counts.map((r) => [r.path_key, r.n]));
    const items: AcademyPathDto[] = rows.map((r) => ({
      key: r.key, title: r.title, summary: r.summary, topics: safeJson<string[]>(r.topics, []),
      status: r.status, sensitive: Boolean(r.sensitive), adultRequired: Boolean(r.adult_required), courseCount: byKey.get(r.key) ?? 0,
    }));
    return c.json({ items, notice: 'Draft paths are structured curriculum awaiting authoring and review — they are not placeholder courses sold as complete.' });
  });

  register(app, { method: 'get', path: '/academy/paths/:key', summary: 'One learning path with its published courses', auth: 'user' }, requireUser, async (c) => {
    const key = c.req.param('key')!;
    const path = ACADEMY_PATHS.find((p) => p.key === key);
    if (!path) throw notFound();
    const rows = await all<CourseRow>(c.env, "SELECT * FROM academy_courses WHERE path_key=? AND status='published' ORDER BY title", key);
    const courses = await Promise.all(rows.map((r) => courseSummary(c.env, c.get('userId'), r)));
    return c.json({ path: { ...path, courseCount: courses.length } satisfies AcademyPathDto, courses, notice: path.sensitive ? 'This path is private by default. Its activity never appears in shared dashboards, notifications, widgets or recommendations.' : NOTICE });
  });

  register(app, { method: 'get', path: '/academy/courses', summary: 'Published courses, optionally filtered by path or search', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ path: z.string().max(60).optional(), search: z.string().max(120).optional() }), c.req.query());
    const rows = q.path
      ? await all<CourseRow>(c.env, "SELECT * FROM academy_courses WHERE status='published' AND path_key=? ORDER BY title", q.path)
      : await all<CourseRow>(c.env, "SELECT * FROM academy_courses WHERE status='published' ORDER BY title");
    let summaries = await Promise.all(rows.map((r) => courseSummary(c.env, c.get('userId'), r)));
    if (q.search) {
      const needle = q.search.toLowerCase();
      summaries = summaries.filter((s) => `${s.title} ${s.description} ${s.pathTitle}`.toLowerCase().includes(needle));
    }
    summaries = summaries.filter((s) => !isSensitivePath(s.pathKey));
    return c.json({ items: summaries });
  });

  register(app, { method: 'get', path: '/academy/courses/:key', summary: 'Course detail with modules, lessons and your progress', auth: 'user' }, requireUser, async (c) => {
    const row = await publishedCourse(c.env, c.req.param('key')!);
    await guardAdultPath(c.env, c.get('userId'), row.path_key);
    const summary = await courseSummary(c.env, c.get('userId'), row);
    const modules = await all<{ id: string; title: string; position: number }>(c.env, 'SELECT * FROM academy_modules WHERE course_id=? ORDER BY position', row.id);
    const detailModules = [];
    for (const m of modules) {
      const lessons = await all<LessonRow>(c.env, "SELECT * FROM academy_lessons WHERE module_id=? AND status='published' ORDER BY position", m.id);
      detailModules.push({ id: m.id, title: m.title, position: m.position, lessons: await Promise.all(lessons.map(async (l) => toLessonSummary(l, await progressOf(c.env, c.get('userId'), l.id)))) });
    }
    const detail: AcademyCourseDetailDto = { ...summary, modules: detailModules, action: LESSON_ACTIONS[row.path_key] ?? null };
    return c.json({ course: detail, notice: NOTICE });
  });

  register(app, { method: 'post', path: '/academy/courses/:key/enroll', summary: 'Enroll in a published course', auth: 'user', body: academyEnrollSchema }, requireUser, async (c) => {
    await readBody(c, academyEnrollSchema).catch(() => ({}));
    const row = await publishedCourse(c.env, c.req.param('key')!);
    await guardAdultPath(c.env, c.get('userId'), row.path_key);
    const now = Date.now();
    await run(c.env, 'INSERT OR IGNORE INTO academy_enrollments (id,user_id,course_id,enrolled_at,completed_at) VALUES (?,?,?,?,NULL)', uid(), c.get('userId'), row.id, now);
    await track(c.env, 'academy_enrolled', c.get('userId'), null);
    return c.json({ course: await courseSummary(c.env, c.get('userId'), row) }, 201);
  });

  // ---- Lessons --------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/lessons/:id', summary: 'One published lesson with blocks, sources and your private progress', auth: 'user' }, requireUser, async (c) => {
    const row = await publishedLesson(c.env, c.req.param('id')!);
    await guardAdultPath(c.env, c.get('userId'), row.path_key);
    const p = await progressOf(c.env, c.get('userId'), row.id);
    const sources = await all<{ id: string; type: string; title: string; reference: string; detail: string; review_status: string }>(c.env,
      `SELECT s.* FROM academy_sources s JOIN academy_content_source_links l ON l.source_id=s.id WHERE l.content_type='lesson' AND l.content_id=?`, row.id);
    let action: { label: string; route: string } | null = LESSON_ACTIONS[row.path_key] ?? null;
    // Financial/communication actions are offered, never auto-applied (spec §22).
    if (row.course_id === 'financial-harmony') action = LESSON_ACTIONS['financial-harmony']!;
    const lesson: AcademyLessonDetailDto = {
      id: row.id, slug: row.slug, title: row.title, objective: row.objective, minutes: row.minutes,
      courseId: row.course_id, courseTitle: row.course_title, pathKey: row.path_key, illustrationKey: row.illustration_key,
      blocks: lessonBlocks(row), sources: sources.map((s) => ({ id: s.id, type: s.type, title: s.title, reference: s.reference, detail: s.detail, reviewStatus: s.review_status })),
      version: row.version, reviewStatus: row.review_status, religiousReview: row.religious_review, professionalReview: row.professional_review,
      saved: Boolean(p?.saved), completedAt: p?.completed_at ?? null, position: p?.position ?? 0,
      reflection: p?.reflection ?? null, answers: safeJson(p?.answers, null),
      timeSpentSeconds: p?.time_spent_seconds ?? 0, audioPositionSeconds: p?.audio_position_seconds ?? 0,
      action, notice: NOTICE,
    };
    return c.json({ lesson });
  });

  register(app, { method: 'put', path: '/academy/lessons/:id/progress', summary: 'Save private lesson progress, reflection and exercise answers (owner only)', auth: 'user', body: academyLessonProgressSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyLessonProgressSchema);
    const row = await publishedLesson(c.env, c.req.param('id')!);
    await guardAdultPath(c.env, c.get('userId'), row.path_key);
    const userId = c.get('userId');
    const existing = await progressOf(c.env, userId, row.id);
    const now = Date.now();
    const completedAt = input.completed === undefined ? (existing?.completed_at ?? null) : input.completed ? (existing?.completed_at ?? now) : null;
    await run(c.env,
      `INSERT INTO academy_lesson_progress (id,user_id,lesson_id,completed_at,saved,position,reflection,answers,time_spent_seconds,audio_position_seconds,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id,lesson_id) DO UPDATE SET completed_at=excluded.completed_at, saved=excluded.saved, position=excluded.position,
         reflection=excluded.reflection, answers=excluded.answers, time_spent_seconds=excluded.time_spent_seconds,
         audio_position_seconds=excluded.audio_position_seconds, updated_at=excluded.updated_at`,
      uid(), userId, row.id, completedAt,
      input.saved === undefined ? (existing?.saved ?? 0) : input.saved ? 1 : 0,
      input.position ?? existing?.position ?? 0,
      input.reflection === undefined ? (existing?.reflection ?? null) : input.reflection,
      input.answers === undefined ? (existing?.answers ?? null) : JSON.stringify(input.answers),
      input.timeSpentSeconds ?? existing?.time_spent_seconds ?? 0,
      input.audioPositionSeconds ?? existing?.audio_position_seconds ?? 0,
      now);
    if (completedAt && !existing?.completed_at) {
      await track(c.env, 'academy_lesson_completed', userId, null);
      await run(c.env, 'INSERT OR IGNORE INTO academy_enrollments (id,user_id,course_id,enrolled_at,completed_at) VALUES (?,?,?,?,?)', uid(), userId, row.course_id, now, null);
      // Bookmark mirror for saved lessons keeps /saved in sync with one source of truth.
    }
    if (input.saved) await run(c.env, 'INSERT OR IGNORE INTO academy_bookmarks (user_id,lesson_id,created_at) VALUES (?,?,?)', userId, row.id, now);
    if (input.saved === false) await run(c.env, 'DELETE FROM academy_bookmarks WHERE user_id=? AND lesson_id=?', userId, row.id);
    const fresh = await publishedLesson(c.env, row.id);
    const p = await progressOf(c.env, userId, row.id);
    return c.json({ lessonId: fresh.id, completedAt: p?.completed_at ?? null, saved: Boolean(p?.saved), position: p?.position ?? 0 });
  });

  register(app, { method: 'post', path: '/academy/lessons/:id/check', summary: 'Evaluate knowledge-check answers for one lesson (factual only, retryable)', auth: 'user', body: academyCheckSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyCheckSchema);
    const row = await publishedLesson(c.env, c.req.param('id')!);
    await guardAdultPath(c.env, c.get('userId'), row.path_key);
    const blocks = lessonBlocks(row);
    const results = input.answers.map((a) => {
      const block = blocks.find((b) => b.id === a.blockId);
      if (!block) return { blockId: a.blockId, correct: null, explanation: 'Unknown block.' };
      const answer = a.kind === 'multiple_choice' ? { blockId: a.blockId, kind: 'multiple_choice' as const, selectedIndex: a.selectedIndex ?? -1 }
        : a.kind === 'true_false' ? { blockId: a.blockId, kind: 'true_false' as const, value: Boolean(a.value) }
        : a.kind === 'ordering' ? { blockId: a.blockId, kind: 'ordering' as const, order: a.order ?? [] }
        : a.kind === 'matching' ? { blockId: a.blockId, kind: 'matching' as const, mapping: a.mapping ?? {} }
        : a.kind === 'categorize' ? { blockId: a.blockId, kind: 'categorize' as const, assignment: a.assignment ?? {} }
        : { blockId: a.blockId, kind: 'text' as const, text: a.text ?? '' };
      return evaluateExercise(block, answer);
    });
    return c.json({ results, notice: 'Knowledge checks test lesson ideas only. They never score your marriage, faith or spouse.' });
  });

  register(app, { method: 'post', path: '/academy/courses/:key/assessment', summary: 'Submit the course knowledge assessment (factual only, unlimited retries)', auth: 'user', body: academyAssessmentSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyAssessmentSchema);
    const row = await publishedCourse(c.env, c.req.param('key')!);
    await guardAdultPath(c.env, c.get('userId'), row.path_key);
    const lessons = await all<LessonRow>(c.env, "SELECT * FROM academy_lessons WHERE course_id=? AND status='published' ORDER BY position", row.id);
    let correct = 0; let total = 0;
    const explanations: { blockId: string; correct: boolean; explanation: string }[] = [];
    for (const l of lessons) {
      for (const b of lessonBlocks(l)) {
        if (b.kind !== 'multiple_choice') continue;
        total += 1;
        const ok = input.answers[b.id] === b.answerIndex;
        if (ok) correct += 1;
        explanations.push({ blockId: b.id, correct: ok, explanation: b.explanation });
      }
    }
    const percent = total ? Math.round((correct / total) * 100) : 0;
    const passed = percent >= 70;
    await run(c.env, 'INSERT INTO academy_assessment_attempts (id,user_id,course_id,percent,passed,answers,created_at) VALUES (?,?,?,?,?,?,?)', uid(), c.get('userId'), row.id, percent, passed ? 1 : 0, JSON.stringify(input.answers), Date.now());
    return c.json({ correct, total, percent, passed, explanations, notice: 'Retries are free. This assesses lesson knowledge only — never your marriage or faith.' });
  });

  // ---- Certificates ----------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/certificates', summary: 'Your course completion certificates', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ id: string; course_id: string; participant_name: string; identifier: string; design_key: string; issued_at: number; title: string }>(c.env,
      `SELECT cert.*, c.title FROM academy_certificates cert JOIN academy_courses c ON c.id=cert.course_id WHERE cert.user_id=? ORDER BY cert.issued_at DESC`, c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, courseId: r.course_id, courseTitle: r.title, participantName: r.participant_name, identifier: r.identifier, designKey: r.design_key, issuedAt: r.issued_at, notice: 'NOOR Together course completion record. Not an accredited qualification, professional certification or religious authority.' })) });
  });

  register(app, { method: 'post', path: '/academy/courses/:key/certificate', summary: 'Issue a completion certificate when eligible (all lessons + passing assessment)', auth: 'user', body: academyCertificateSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyCertificateSchema).catch(() => ({} as { participantName?: string; designKey?: string }));
    const row = await publishedCourse(c.env, c.req.param('key')!);
    await guardAdultPath(c.env, c.get('userId'), row.path_key);
    const total = await first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM academy_lessons WHERE course_id=? AND status='published'", row.id);
    const done = await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id WHERE p.user_id=? AND l.course_id=? AND p.completed_at IS NOT NULL`, c.get('userId'), row.id);
    const best = await first<{ percent: number }>(c.env, 'SELECT MAX(percent) AS percent FROM academy_assessment_attempts WHERE user_id=? AND course_id=?', c.get('userId'), row.id);
    const completedIds = (await all<{ id: string }>(c.env, `SELECT l.id FROM academy_lesson_progress p JOIN academy_lessons l ON l.id=p.lesson_id WHERE p.user_id=? AND l.course_id=? AND p.completed_at IS NOT NULL`, c.get('userId'), row.id)).map((r) => r.id);
    if (!total?.n || done?.n !== total.n || !certificateEligible(row.id, completedIds, best?.percent ?? null)) {
      throw new ApiError(403, 'not_eligible', 'A certificate needs every published lesson completed and a passing assessment (70%+).');
    }
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM academy_certificates WHERE user_id=? AND course_id=?', c.get('userId'), row.id);
    if (existing) return c.json({ id: existing.id, alreadyIssued: true });
    const profile = await first<{ display_name: string | null }>(c.env, 'SELECT display_name FROM user_profiles WHERE user_id=?', c.get('userId'));
    const id = uid();
    const identifier = `NOOR-ACAD-${id.slice(0, 8).toUpperCase()}`;
    await run(c.env, 'INSERT INTO academy_certificates (id,user_id,course_id,participant_name,identifier,design_key,issued_at) VALUES (?,?,?,?,?,?,?)',
      id, c.get('userId'), row.id, input.participantName ?? profile?.display_name ?? 'Learner', identifier, input.designKey ?? 'academy-certificate-emerald-v1', Date.now());
    await track(c.env, 'academy_certificate_issued', c.get('userId'), null);
    return c.json({ id, courseId: row.id, courseTitle: row.title, participantName: input.participantName ?? profile?.display_name ?? 'Learner', identifier, designKey: input.designKey ?? 'academy-certificate-emerald-v1', issuedAt: Date.now(), notice: 'NOOR Together course completion record. Not an accredited qualification.' }, 201);
  });

  register(app, { method: 'get', path: '/academy/certificates/:id/export', summary: 'Export your certificate record as JSON or text', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ format: z.enum(['json', 'text']).default('json') }), c.req.query());
    const r = await first<{ course_id: string; participant_name: string; identifier: string; issued_at: number; title: string }>(c.env,
      `SELECT cert.course_id,cert.participant_name,cert.identifier,cert.issued_at,c.title FROM academy_certificates cert JOIN academy_courses c ON c.id=cert.course_id WHERE cert.id=? AND cert.user_id=?`, c.req.param('id')!, c.get('userId'));
    if (!r) throw notFound();
    const record = { course: r.title, participant: r.participant_name, identifier: r.identifier, issuedAt: new Date(r.issued_at).toISOString(), label: 'NOOR Together course completion record — not an accredited qualification' };
    if (q.format === 'text') return c.json({ format: 'text', content: `${record.course}\n${record.participant}\n${record.identifier}\n${record.issuedAt}\n${record.label}` });
    return c.json({ format: 'json', certificate: record });
  });

  // ---- Search, daily, library --------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/search', summary: 'Search published academy content (never journal entries)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ q: z.string().trim().min(1).max(120) }), c.req.query());
    const like = `%${q.q}%`;
    const [courses, lessons, paths] = await Promise.all([
      all<CourseRow>(c.env, "SELECT c.* FROM academy_courses c JOIN academy_learning_paths p ON p.key=c.path_key WHERE c.status='published' AND p.sensitive=0 AND (c.title LIKE ? OR c.description LIKE ?) LIMIT 10", like, like),
      all<LessonRow>(c.env, `SELECT l.* FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id JOIN academy_learning_paths p ON p.key=c.path_key WHERE l.status='published' AND p.sensitive=0 AND (l.title LIKE ? OR l.objective LIKE ?) LIMIT 20`, like, like),
      all<{ key: string; title: string; summary: string; topics: string; status: string; sensitive: number; adult_required: number; position: number; course_count: number }>(c.env,
        `SELECT p.key,p.title,p.summary,p.topics,p.status,p.sensitive,p.adult_required,p.position,
                (SELECT COUNT(*) FROM academy_courses c WHERE c.path_key=p.key AND c.status='published') AS course_count
         FROM academy_learning_paths p
         WHERE p.sensitive=0 AND p.status='published' AND (p.title LIKE ? OR p.summary LIKE ?) LIMIT 10`, like, like),
    ]);
    return c.json({
      courses: await Promise.all(courses.map((r) => courseSummary(c.env, c.get('userId'), r))),
      lessons: lessons.map((l) => ({ id: l.id, courseId: l.course_id, title: l.title, objective: l.objective })),
      paths: paths.map((p) => ({ key: p.key, title: p.title, summary: p.summary, topics: safeJson<string[]>(p.topics, []), status: p.status, sensitive: Boolean(p.sensitive), adultRequired: Boolean(p.adult_required), position: p.position, courseCount: p.course_count })),
    });
  });

  register(app, { method: 'get', path: '/academy/daily', summary: 'Today’s short daily lesson (deterministic, reviewed library content)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), c.req.query());
    const prefs = await prefsOf(c.env, c.get('userId'));
    const pick = dailyLessonForDay(q.day ?? new Date().toISOString().slice(0, 10), prefs.dailyCategories);
    const row = await first<{ key: string; title: string; category: string; insight: string; example: string; activity: string; minutes: number; source_id: string | null }>(c.env, "SELECT * FROM academy_daily_lessons WHERE key=? AND status='published'", pick.key);
    if (!row) throw notFound();
    return c.json({ lesson: { key: row.key, title: row.title, category: row.category, insight: row.insight, example: row.example, activity: row.activity, minutes: row.minutes, sourceId: row.source_id } });
  });

  register(app, { method: 'get', path: '/academy/library', summary: 'Marriage Library: published lessons, daily lessons and worksheets', auth: 'user' }, requireUser, async (c) => {
    const lessons = await all<LessonRow>(c.env,
      `SELECT l.* FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id JOIN academy_learning_paths p ON p.key=c.path_key
       WHERE l.status='published' AND p.sensitive=0 ORDER BY c.title, l.position LIMIT 200`);
    const daily = await all<{ key: string; title: string; category: string; minutes: number }>(c.env, "SELECT key,title,category,minutes FROM academy_daily_lessons WHERE status='published' ORDER BY key");
    const sheets = await all<{ key: string; title: string; summary: string }>(c.env, "SELECT key,title,summary FROM academy_worksheets WHERE status='published' ORDER BY title");
    return c.json({
      lessons: await Promise.all(lessons.map(async (l) => toLessonSummary(l, await progressOf(c.env, c.get('userId'), l.id)))),
      dailyLessons: daily,
      worksheets: sheets,
      sources: await all(c.env, 'SELECT id,type,title,reference,review_status FROM academy_sources ORDER BY type,title'),
    });
  });

  // ---- Scenarios -----------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/scenarios', summary: 'Published interactive scenarios', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; context: string; illustration_key: string }>(c.env, "SELECT key,title,context,illustration_key FROM academy_scenarios WHERE status='published' ORDER BY title");
    const done = await all<{ scenario_key: string }>(c.env, 'SELECT DISTINCT scenario_key FROM academy_scenario_responses WHERE user_id=?', c.get('userId'));
    const doneSet = new Set(done.map((r) => r.scenario_key));
    return c.json({ items: rows.map((r) => ({ key: r.key, title: r.title, context: r.context, illustrationKey: r.illustration_key, started: doneSet.has(r.key) })) });
  });

  register(app, { method: 'get', path: '/academy/scenarios/:key', summary: 'One scenario with branching nodes', auth: 'user' }, requireUser, async (c) => {
    const key = c.req.param('key')!;
    const s = await first<{ key: string; title: string; context: string; characters: string; illustration_key: string; reflection_prompt: string }>(c.env, "SELECT * FROM academy_scenarios WHERE key=? AND status='published'", key);
    if (!s) throw notFound();
    const nodes = await all<{ node_id: string; speaker: string; dialogue: string; position: number }>(c.env, 'SELECT * FROM academy_scenario_nodes WHERE scenario_key=? ORDER BY position', key);
    const withChoices = [];
    for (const n of nodes) {
      const choices = await all<{ choice_id: string; label: string; explanation: string; perspective: string; next_node_id: string | null }>(c.env, 'SELECT * FROM academy_scenario_choices WHERE scenario_key=? AND node_id=?', key, n.node_id);
      withChoices.push({ id: n.node_id, speaker: n.speaker, dialogue: n.dialogue, choices: choices.map((x) => ({ id: x.choice_id, label: x.label, explanation: x.explanation, perspective: x.perspective, nextNodeId: x.next_node_id })) });
    }
    return c.json({ scenario: { key: s.key, title: s.title, context: s.context, characters: safeJson(s.characters, []), illustrationKey: s.illustration_key, reflectionPrompt: s.reflection_prompt, nodes: withChoices }, notice: 'Fictional scenario. Relationship choices have perspectives, not one universal answer; nothing here diagnoses your marriage.' });
  });

  register(app, { method: 'post', path: '/academy/scenarios/:key/respond', summary: 'Record a private scenario choice and get its educational explanation', auth: 'user', body: academyScenarioRespondSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyScenarioRespondSchema);
    const key = c.req.param('key')!;
    const choice = await first<{ label: string; explanation: string; perspective: string; next_node_id: string | null }>(c.env,
      'SELECT * FROM academy_scenario_choices WHERE scenario_key=? AND node_id=? AND choice_id=?', key, input.nodeId, input.choiceId);
    if (!choice) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO academy_scenario_responses (id,user_id,scenario_key,node_id,choice_id,created_at) VALUES (?,?,?,?,?,?)', uid(), c.get('userId'), key, input.nodeId, input.choiceId, Date.now());
    await track(c.env, 'academy_scenario_completed', c.get('userId'), null);
    return c.json({ explanation: choice.explanation, perspective: choice.perspective, nextNodeId: choice.next_node_id, done: !choice.next_node_id });
  });

  // ---- Programs ------------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/programs', summary: 'Guided programs (published first; drafts listed honestly)', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; days: number; course_key: string; summary: string; shared: number; status: string }>(c.env, 'SELECT * FROM academy_programs ORDER BY days,title');
    const enrolled = await all<{ id: string; program_key: string; status: string }>(c.env, 'SELECT id,program_key,status FROM academy_program_enrollments WHERE user_id=?', c.get('userId'));
    const byKey = new Map(enrolled.map((r) => [r.program_key, r]));
    return c.json({ items: rows.map((r) => ({ key: r.key, title: r.title, days: r.days, courseKey: r.course_key, summary: r.summary, shared: Boolean(r.shared), status: r.status, enrolled: byKey.has(r.key), enrollmentId: byKey.get(r.key)?.id ?? null, enrollmentStatus: byKey.get(r.key)?.status ?? null })) });
  });

  register(app, { method: 'post', path: '/academy/programs/:key/enroll', summary: 'Enroll in a published guided program', auth: 'user', body: academyProgramEnrollSchema }, requireUser, async (c) => {
    await readBody(c, academyProgramEnrollSchema).catch(() => ({}));
    const program = await first<{ key: string }>(c.env, "SELECT key FROM academy_programs WHERE key=? AND status='published'", c.req.param('key')!);
    if (!program) throw notFound();
    const now = Date.now();
    await run(c.env, 'INSERT OR IGNORE INTO academy_program_enrollments (id,user_id,program_key,status,current_day,completed_days,skipped_days,started_at,updated_at) VALUES (?,?,?,\'active\',0,\'[]\',\'[]\',?,?)', uid(), c.get('userId'), program.key, now, now);
    await track(c.env, 'academy_program_enrolled', c.get('userId'), null);
    const row = await first<{ id: string }>(c.env, 'SELECT id FROM academy_program_enrollments WHERE user_id=? AND program_key=?', c.get('userId'), program.key);
    return c.json({ id: row!.id, programKey: program.key }, 201);
  });

  const programView = async (env: Env, userId: string, enrollmentId: string) => {
    const e = await first<{ id: string; program_key: string; status: string; current_day: number; completed_days: string; skipped_days: string; days: number; title: string; course_key: string }>(env,
      `SELECT e.id,e.program_key,e.status,e.current_day,e.completed_days,e.skipped_days,p.days,p.title,p.course_key FROM academy_program_enrollments e JOIN academy_programs p ON p.key=e.program_key WHERE e.id=? AND e.user_id=?`, enrollmentId, userId);
    if (!e) throw notFound();
    const lessons = await all<LessonRow>(env, "SELECT * FROM academy_lessons WHERE course_id=? AND status='published' ORDER BY position", e.course_key);
    const item = programItemForDay({ key: e.program_key, title: e.title, days: e.days, courseKey: e.course_key, summary: '', shared: true, status: 'published' }, e.current_day);
    const lesson = item.lessonIndex !== null && lessons.length ? lessons[item.lessonIndex % lessons.length] : undefined;
    return {
      id: e.id, programKey: e.program_key, title: e.title, status: e.status, currentDay: e.current_day, totalDays: e.days,
      completedDays: safeJson<number[]>(e.completed_days, []), skippedDays: safeJson<number[]>(e.skipped_days, []),
      today: { dayIndex: e.current_day, kind: item.kind, lessonIndex: item.lessonIndex, lesson: lesson ? toLessonSummary(lesson, await progressOf(env, userId, lesson.id)) : null },
    };
  };

  register(app, { method: 'get', path: '/academy/programs/enrollments/:id', summary: 'Your program enrollment with today’s item', auth: 'user' }, requireUser, async (c) => c.json(await programView(c.env, c.get('userId'), c.req.param('id')!)));

  register(app, { method: 'post', path: '/academy/programs/enrollments/:id/action', summary: 'Complete, skip, pause or resume a program day (no penalties)', auth: 'user', body: academyProgramActionSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyProgramActionSchema);
    const id = c.req.param('id')!;
    const e = await first<{ program_key: string; status: string; current_day: number; completed_days: string; skipped_days: string; days: number }>(c.env,
      `SELECT e.program_key,e.status,e.current_day,e.completed_days,e.skipped_days,p.days FROM academy_program_enrollments e JOIN academy_programs p ON p.key=e.program_key WHERE e.id=? AND e.user_id=?`, id, c.get('userId'));
    if (!e) throw notFound();
    let { status, current_day: day } = e;
    const completed = safeJson<number[]>(e.completed_days, []);
    const skipped = safeJson<number[]>(e.skipped_days, []);
    if (input.action === 'pause') status = 'paused';
    else if (input.action === 'resume') status = 'active';
    else if (input.action === 'abandon') status = 'abandoned';
    else {
      if (status === 'paused') status = 'active';
      if (input.action === 'complete_day' && !completed.includes(day)) completed.push(day);
      if (input.action === 'skip_day' && !skipped.includes(day)) skipped.push(day);
      day = Math.min(e.days, day + 1);
      if (day >= e.days) status = 'completed';
    }
    await run(c.env, 'UPDATE academy_program_enrollments SET status=?,current_day=?,completed_days=?,skipped_days=?,updated_at=? WHERE id=? AND user_id=?', status, day, JSON.stringify(completed), JSON.stringify(skipped), Date.now(), id, c.get('userId'));
    return c.json(await programView(c.env, c.get('userId'), id));
  });

  // ---- Learn Together (shared sessions) ------------------------------------------------------------------------------
  const sessionView = async (env: Env, userId: string, sessionId: string, coupleId?: string) => {
    const s = await first<{ id: string; couple_id: string; course_id: string | null; lesson_id: string; invited_by: string; status: string; current_block: number; revision: number; shared_takeaway: string | null; expires_at: number; created_at: number; updated_at: number; lesson_title: string }>(env,
      `SELECT s.*, l.title AS lesson_title FROM academy_shared_sessions s JOIN academy_lessons l ON l.id=s.lesson_id WHERE s.id=?`, sessionId);
    if (!s) throw notFound();
    if (coupleId && s.couple_id !== coupleId) throw notFound();
    const participants = await all<{ user_id: string; joined_at: number | null }>(env, 'SELECT user_id,joined_at FROM academy_shared_session_participants WHERE session_id=?', sessionId);
    const lesson = await first<LessonRow>(env, 'SELECT * FROM academy_lessons WHERE id=?', s.lesson_id);
    return {
      id: s.id, coupleId: s.couple_id, courseId: s.course_id, lessonId: s.lesson_id, lessonTitle: s.lesson_title,
      status: s.status, currentBlock: s.current_block, revision: s.revision, blockCount: lesson ? lessonBlocks(lesson).length : 0,
      invitedBy: s.invited_by, isMine: s.invited_by === userId,
      participants: participants.map((p) => ({ userId: p.user_id, joined: p.joined_at !== null })),
      sharedTakeaway: s.shared_takeaway, expiresAt: s.expires_at, createdAt: s.created_at, updatedAt: s.updated_at,
      expired: Date.now() > s.expires_at && s.status !== 'completed' && s.status !== 'cancelled',
    };
  };

  register(app, { method: 'post', path: '/academy/shared-sessions', summary: 'Invite your spouse to a synchronized Learn Together lesson', auth: 'couple', body: academySharedSessionCreateSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, academySharedSessionCreateSchema);
    const lesson = await publishedLesson(c.env, input.lessonId);
    if (isSensitivePath(lesson.path_key)) throw new ApiError(400, 'sensitive_not_shareable', 'Sensitive learning stays private and cannot start a shared session.');
    const now = Date.now();
    const id = uid();
    await run(c.env, 'INSERT INTO academy_shared_sessions (id,couple_id,course_id,lesson_id,invited_by,status,current_block,revision,created_at,updated_at,expires_at) VALUES (?,?,?,?,?,\'invited\',0,1,?,?,?)',
      id, c.get('coupleId'), lesson.course_id, lesson.id, c.get('userId'), now, now, now + SESSION_TTL_MS);
    await run(c.env, 'INSERT INTO academy_shared_session_participants (session_id,user_id,role,joined_at) VALUES (?,?,?,?)', id, c.get('userId'), 'host', now);
    if (c.get('partnerId')) await run(c.env, 'INSERT INTO academy_shared_session_participants (session_id,user_id,role,joined_at) VALUES (?,?,?,NULL)', id, c.get('partnerId'), 'guest');
    await publish(c.env, c.get('coupleId'), 'academy.invitation.created', c.get('userId'), { sessionId: id, lessonId: lesson.id });
    await track(c.env, 'academy_shared_invited', c.get('userId'), c.get('coupleId'));
    return c.json(await sessionView(c.env, c.get('userId'), id, c.get('coupleId')), 201);
  });

  register(app, { method: 'get', path: '/academy/shared-sessions/:id', summary: 'Shared session state (position and revision only — never private answers)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    return c.json(await sessionView(c.env, c.get('userId'), c.req.param('id')!, c.get('coupleId')));
  });

  register(app, { method: 'post', path: '/academy/shared-sessions/:id/action', summary: 'Accept, decline, advance, pause, resume, complete or leave a shared session (role, state and revision checked)', auth: 'couple', body: academySharedSessionActionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, academySharedSessionActionSchema);
    const id = c.req.param('id')!;
    const userId = c.get('userId');
    const s = await first<{ status: string; revision: number; current_block: number; lesson_id: string; expires_at: number }>(c.env, 'SELECT * FROM academy_shared_sessions WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    if (!s) throw notFound();
    const expired = Date.now() > s.expires_at && s.status !== 'completed' && s.status !== 'cancelled';
    if (expired) throw new ApiError(410, 'session_expired', 'This shared session has expired. Start a new one.');
    const participants = await all<{ user_id: string; joined_at: number | null }>(c.env, 'SELECT user_id,joined_at FROM academy_shared_session_participants WHERE session_id=?', id);
    const mine = participants.find((p) => p.user_id === userId);
    if (!mine) throw notFound();
    const partnerJoined = participants.some((p) => p.user_id !== userId && p.joined_at !== null);
    const bothJoined = participants.length >= 2 && participants.every((p) => p.joined_at !== null);
    // Role is derived from the invitation host, not from participant ordering.
    const hostId = (await first<{ invited_by: string }>(c.env, 'SELECT invited_by FROM academy_shared_sessions WHERE id=?', id))!.invited_by;
    const actorIsGuest = userId !== hostId;
    // Idempotent guest accept: if already active and joined, return the current state unchanged.
    if (input.action === 'accept' && actorIsGuest && s.status === 'active' && mine.joined_at !== null) {
      return c.json(await sessionView(c.env, userId, id, c.get('coupleId')));
    }
    if (s.status === 'completed' || s.status === 'cancelled') throw new ApiError(409, 'invalid_transition', 'This session has already ended.');
    if (input.baseRevision === undefined) throw new ApiError(400, 'revision_required', 'Send the session revision you loaded so concurrent changes are not overwritten.');
    if (input.baseRevision !== s.revision) throw new ApiError(409, 'revision_conflict', 'This session changed since you loaded it. Refresh and try again.');

    const now = Date.now();
    let status = s.status;
    let block = s.current_block;
    let takeaway: string | null | undefined;
    const fail = (code: string, message: string): never => { throw new ApiError(409, code, message); };
    if (input.action === 'accept') {
      if (!actorIsGuest) throw new ApiError(403, 'host_cannot_accept', 'Only the invited spouse can accept this session.');
      if (s.status !== 'invited') fail('invalid_transition', 'This invitation is no longer waiting for acceptance.');
      await run(c.env, 'UPDATE academy_shared_session_participants SET joined_at=? WHERE session_id=? AND user_id=?', now, id, userId);
      status = 'active';
    } else if (input.action === 'decline') {
      if (!actorIsGuest) throw new ApiError(403, 'host_cannot_decline', 'Only the invited spouse can decline this session.');
      if (s.status !== 'invited') fail('invalid_transition', 'Only an open invitation can be declined.');
      status = 'cancelled';
    } else if (input.action === 'cancel') {
      if (actorIsGuest) throw new ApiError(403, 'host_only', 'Only the host can cancel this session; use Leave to step away.');
      if (!['invited', 'active', 'paused'].includes(s.status)) fail('invalid_transition', 'This session cannot be cancelled now.');
      status = 'cancelled';
    } else if (input.action === 'start') {
      if (s.status !== 'active' || !bothJoined) fail('session_not_active', 'The session starts only after your spouse accepts.');
      status = 'active';
    } else if (input.action === 'advance') {
      if (s.status !== 'active') fail('session_not_active', 'Advance is available only while the session is active.');
      if (!partnerJoined || !mine.joined_at) fail('session_not_active', 'Both spouses must be present before advancing.');
      const lesson = await first<LessonRow>(c.env, 'SELECT * FROM academy_lessons WHERE id=?', s.lesson_id);
      const maxBlock = lesson ? Math.max(0, lessonBlocks(lesson).length - 1) : 0;
      block = Math.min(Math.max(0, input.currentBlock ?? s.current_block + 1), maxBlock);
      status = 'active';
    } else if (input.action === 'pause') {
      if (s.status !== 'active') fail('invalid_transition', 'Only an active session can be paused.');
      status = 'paused';
    } else if (input.action === 'resume') {
      if (s.status !== 'paused') fail('invalid_transition', 'Only a paused session can be resumed.');
      status = 'active';
    } else if (input.action === 'complete') {
      if (!['active', 'paused'].includes(s.status)) fail('session_not_active', 'Only an active session can be completed.');
      if (!bothJoined) fail('session_not_active', 'Both spouses must accept before completing together.');
      status = 'completed';
      if (input.currentBlock !== undefined) {
        const lesson = await first<LessonRow>(c.env, 'SELECT * FROM academy_lessons WHERE id=?', s.lesson_id);
        block = Math.min(Math.max(0, input.currentBlock), lesson ? Math.max(0, lessonBlocks(lesson).length - 1) : 0);
      }
      takeaway = input.sharedTakeaway;
    } else if (input.action === 'leave') {
      if (!['invited', 'active', 'paused'].includes(s.status)) fail('invalid_transition', 'This session has already ended.');
      status = 'cancelled';
    }
    if (input.action === 'leave') {
      await run(c.env, 'UPDATE academy_shared_session_participants SET joined_at=NULL WHERE session_id=?', id);
    }
    const current = await first<{ shared_takeaway: string | null }>(c.env, 'SELECT shared_takeaway FROM academy_shared_sessions WHERE id=?', id);
    const nextTakeaway = takeaway === undefined ? (current?.shared_takeaway ?? null) : takeaway;
    await run(c.env, 'UPDATE academy_shared_sessions SET status=?,current_block=?,revision=revision+1,shared_takeaway=?,updated_at=? WHERE id=? AND couple_id=?',
      status, block, nextTakeaway, now, id, c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'academy.session.updated', userId, { sessionId: id, revision: s.revision + 1, currentBlock: block });
    if (status === 'completed') await track(c.env, 'academy_shared_completed', userId, c.get('coupleId'));
    return c.json(await sessionView(c.env, userId, id, c.get('coupleId')));
  });

  // ---- Journal (private by default) --------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/journal', summary: 'Your private learning journal entries', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ id: string; title: string; body: string; lesson_id: string | null; visibility: string; created_at: number; updated_at: number }>(c.env, 'SELECT * FROM academy_journal_entries WHERE user_id=? ORDER BY updated_at DESC LIMIT 200', c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, title: r.title, body: r.body, lessonId: r.lesson_id, visibility: r.visibility, mine: true, createdAt: r.created_at, updatedAt: r.updated_at })) });
  });

  register(app, { method: 'get', path: '/academy/journal/shared', summary: 'Entries your spouse explicitly shared with you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; title: string; body: string; lesson_id: string | null; visibility: string; created_at: number; updated_at: number; user_id: string }>(c.env,
      "SELECT * FROM academy_journal_entries WHERE couple_id=? AND visibility='shared' AND user_id<>? ORDER BY updated_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, title: r.title, body: r.body, lessonId: r.lesson_id, visibility: r.visibility, mine: false, createdAt: r.created_at, updatedAt: r.updated_at })) });
  });

  register(app, { method: 'post', path: '/academy/journal', summary: 'Create a private journal entry', auth: 'user', body: academyJournalSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyJournalSchema);
    if (input.lessonId) { const l = await publishedLesson(c.env, input.lessonId); await guardAdultPath(c.env, c.get('userId'), l.path_key); }
    const m = await membershipOf(c.env, c.get('userId'));
    const now = Date.now();
    const id = uid();
    await run(c.env, 'INSERT INTO academy_journal_entries (id,user_id,couple_id,title,body,lesson_id,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,\'private\',?,?)',
      id, c.get('userId'), m?.coupleId ?? null, input.title ?? '', input.body, input.lessonId ?? null, now, now);
    return c.json({ id, title: input.title ?? '', body: input.body, lessonId: input.lessonId ?? null, visibility: 'private', mine: true, createdAt: now, updatedAt: now }, 201);
  });

  register(app, { method: 'patch', path: '/academy/journal/:id', summary: 'Edit your journal entry or explicitly share/unshare it', auth: 'user', body: academyJournalUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyJournalUpdateSchema);
    const id = c.req.param('id')!;
    const existing = await first<{ user_id: string; couple_id: string | null; title: string; body: string; visibility: string }>(c.env, 'SELECT * FROM academy_journal_entries WHERE id=? AND user_id=?', id, c.get('userId'));
    if (!existing) throw notFound();
    const m = await membershipOf(c.env, c.get('userId'));
    const currentCoupleId = m?.coupleId ?? null;
    // A share from a previous relationship never carries over to a new spouse. Editing an old
    // shared entry after re-pairing resets it to private unless the owner explicitly re-shares it.
    const staleShare = existing.visibility === 'shared' && existing.couple_id !== currentCoupleId;
    const visibility = input.visibility ?? (staleShare ? 'private' : existing.visibility);
    if (visibility === 'shared' && !currentCoupleId) throw new ApiError(409, 'not_paired', 'Join a couple space before sharing a journal entry.');
    const sharedCoupleId = visibility === 'shared' ? currentCoupleId : null;
    await run(c.env, 'UPDATE academy_journal_entries SET title=?,body=?,visibility=?,couple_id=?,updated_at=? WHERE id=? AND user_id=?',
      input.title ?? existing.title, input.body ?? existing.body, visibility, sharedCoupleId, Date.now(), id, c.get('userId'));
    const newlyShared = visibility === 'shared' && currentCoupleId !== null && (existing.visibility !== 'shared' || existing.couple_id !== currentCoupleId);
    if (newlyShared) {
      await publish(c.env, currentCoupleId!, 'academy.journal.shared', c.get('userId'), { entryId: id });
    }
    const row = await first<{ id: string; title: string; body: string; lesson_id: string | null; visibility: string; created_at: number; updated_at: number }>(c.env, 'SELECT * FROM academy_journal_entries WHERE id=?', id);
    return c.json({ id: row!.id, title: row!.title, body: row!.body, lessonId: row!.lesson_id, visibility: row!.visibility, mine: true, createdAt: row!.created_at, updatedAt: row!.updated_at });
  });

  register(app, { method: 'delete', path: '/academy/journal/:id', summary: 'Delete your journal entry', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM academy_journal_entries WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/academy/journal/export', summary: 'Export your own journal entries (JSON or text)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ format: z.enum(['json', 'text']).default('json') }), c.req.query());
    const rows = await all<{ id: string; title: string; body: string; created_at: number }>(c.env, 'SELECT id,title,body,created_at FROM academy_journal_entries WHERE user_id=? ORDER BY created_at', c.get('userId'));
    if (q.format === 'text') return c.json({ format: 'text', content: rows.map((r) => `${new Date(r.created_at).toISOString()} ${r.title}\n${r.body}`).join('\n\n'), count: rows.length });
    return c.json({ format: 'json', entries: rows, count: rows.length });
  });

  // ---- Bookmarks -----------------------------------------------------------------------------------------------------------
  register(app, { method: 'post', path: '/academy/bookmarks', summary: 'Toggle a lesson bookmark (owner only)', auth: 'user', body: z.object({ lessonId: z.string().min(1).max(120) }) }, requireUser, async (c) => {
    const input = await readBody(c, z.object({ lessonId: z.string().min(1).max(120) }));
    const lesson = await publishedLesson(c.env, input.lessonId);
    await guardAdultPath(c.env, c.get('userId'), lesson.path_key);
    const existing = await first<{ lesson_id: string }>(c.env, 'SELECT lesson_id FROM academy_bookmarks WHERE user_id=? AND lesson_id=?', c.get('userId'), lesson.id);
    if (existing) {
      await run(c.env, 'DELETE FROM academy_bookmarks WHERE user_id=? AND lesson_id=?', c.get('userId'), lesson.id);
      await run(c.env, 'UPDATE academy_lesson_progress SET saved=0,updated_at=? WHERE user_id=? AND lesson_id=?', Date.now(), c.get('userId'), lesson.id);
      return c.json({ saved: false });
    }
    await run(c.env, 'INSERT OR IGNORE INTO academy_bookmarks (user_id,lesson_id,created_at) VALUES (?,?,?)', c.get('userId'), lesson.id, Date.now());
    await run(c.env, `INSERT INTO academy_lesson_progress (id,user_id,lesson_id,saved,updated_at) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id,lesson_id) DO UPDATE SET saved=1,updated_at=excluded.updated_at`, uid(), c.get('userId'), lesson.id, 1, Date.now());
    return c.json({ saved: true }, 201);
  });

  // ---- Worksheets ------------------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/worksheets', summary: 'Published worksheets with your response state', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; summary: string; fields: string }>(c.env, "SELECT * FROM academy_worksheets WHERE status='published' ORDER BY title");
    const m = await membershipOf(c.env, c.get('userId'));
    const currentCoupleId = m?.coupleId ?? null;
    const items = [];
    for (const r of rows) {
      const resp = await first<{ answers: string; visibility: string; couple_id: string | null; updated_at: number }>(c.env, 'SELECT answers,visibility,couple_id,updated_at FROM academy_worksheet_responses WHERE user_id=? AND worksheet_key=?', c.get('userId'), r.key);
      // Shares belong to the couple they were made in — never auto-present to a new spouse.
      const visibility = resp && resp.visibility === 'shared' && resp.couple_id === currentCoupleId ? 'shared' : 'private';
      items.push({ key: r.key, title: r.title, summary: r.summary, fields: safeJson(r.fields, []), response: resp ? { answers: safeJson(resp.answers, {}), visibility, updatedAt: resp.updated_at } : null });
    }
    return c.json({ items });
  });

  register(app, { method: 'get', path: '/academy/worksheets/shared', summary: 'Worksheet responses your spouse explicitly shared (current couple only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ worksheet_key: string; answers: string; updated_at: number; title: string; summary: string; fields: string }>(c.env,
      `SELECT r.worksheet_key, r.answers, r.updated_at, w.title, w.summary, w.fields
       FROM academy_worksheet_responses r JOIN academy_worksheets w ON w.key=r.worksheet_key
       WHERE r.couple_id=? AND r.user_id<>? AND r.visibility='shared' AND w.status='published' ORDER BY r.updated_at DESC`,
      c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({
      key: r.worksheet_key, title: r.title, summary: r.summary, fields: safeJson(r.fields, []),
      answers: safeJson(r.answers, {}), updatedAt: r.updated_at, mine: false,
    })) });
  });

  register(app, { method: 'put', path: '/academy/worksheets/:key/response', summary: 'Save your worksheet response (private unless explicitly shared)', auth: 'user', body: academyWorksheetResponseSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyWorksheetResponseSchema);
    const key = c.req.param('key')!;
    const sheet = await first<{ key: string }>(c.env, "SELECT key FROM academy_worksheets WHERE key=? AND status='published'", key);
    if (!sheet) throw notFound();
    const m = await membershipOf(c.env, c.get('userId'));
    const visibility = input.visibility ?? 'private';
    if (visibility === 'shared' && !m?.coupleId) throw new ApiError(409, 'not_paired', 'Join a couple space before sharing a worksheet.');
    const sharedCoupleId = visibility === 'shared' ? m!.coupleId : null;
    const now = Date.now();
    await run(c.env,
      `INSERT INTO academy_worksheet_responses (id,user_id,couple_id,worksheet_key,answers,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id,worksheet_key) DO UPDATE SET answers=excluded.answers, visibility=excluded.visibility, couple_id=excluded.couple_id, updated_at=excluded.updated_at`,
      uid(), c.get('userId'), sharedCoupleId, key, JSON.stringify(input.answers), visibility, now, now);
    return c.json({ worksheetKey: key, visibility, updatedAt: now });
  });

  // ---- Preferences, downloads, safety, adult ----------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/preferences', summary: 'Your Academy learning preferences', auth: 'user' }, requireUser, async (c) => c.json(await prefsOf(c.env, c.get('userId'))));

  register(app, { method: 'put', path: '/academy/preferences', summary: 'Update interests, life stage, formats and daily categories; optionally reset personalization', auth: 'user', body: academyPreferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyPreferencesSchema);
    const now = Date.now();
    if (input.resetPersonalization) {
      await run(c.env, `INSERT INTO academy_preferences (user_id,interests,life_stage,preferred_minutes,preferred_formats,personalization_enabled,daily_categories,preferred_schedule,preferred_mode,adult_confirmed,updated_at)
        VALUES (?, '[]', NULL, NULL, '[]', 1, '[]', 'any', 'either', 0, ?)
        ON CONFLICT(user_id) DO UPDATE SET interests='[]', life_stage=NULL, preferred_minutes=NULL, preferred_formats='[]', daily_categories='[]',
          preferred_schedule='any', preferred_mode='either', updated_at=excluded.updated_at`,
        c.get('userId'), now);
      return c.json(await prefsOf(c.env, c.get('userId')));
    }
    const current = await prefsOf(c.env, c.get('userId'));
    const adult = input.adultConfirmed === undefined ? current.adultConfirmed : input.adultConfirmed;
    await run(c.env,
      `INSERT INTO academy_preferences (user_id,interests,life_stage,preferred_minutes,preferred_formats,personalization_enabled,daily_categories,preferred_schedule,preferred_mode,adult_confirmed,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET interests=excluded.interests, life_stage=excluded.life_stage, preferred_minutes=excluded.preferred_minutes,
         preferred_formats=excluded.preferred_formats, personalization_enabled=excluded.personalization_enabled,
         daily_categories=excluded.daily_categories, preferred_schedule=excluded.preferred_schedule, preferred_mode=excluded.preferred_mode,
         adult_confirmed=excluded.adult_confirmed, updated_at=excluded.updated_at`,
      c.get('userId'),
      JSON.stringify(input.interests ?? current.interests),
      input.lifeStage === undefined ? current.lifeStage : input.lifeStage,
      input.preferredMinutes === undefined ? current.preferredMinutes : input.preferredMinutes,
      JSON.stringify(input.preferredFormats ?? current.preferredFormats),
      input.personalizationEnabled === undefined ? (current.personalizationEnabled ? 1 : 0) : input.personalizationEnabled ? 1 : 0,
      JSON.stringify(input.dailyCategories ?? current.dailyCategories),
      input.preferredSchedule ?? current.preferredSchedule,
      input.preferredMode ?? current.preferredMode,
      adult ? 1 : 0, now);
    return c.json(await prefsOf(c.env, c.get('userId')));
  });

  register(app, { method: 'post', path: '/academy/adult-confirm', summary: 'Confirm adult status for adult education paths (self-declared, one-time)', auth: 'user' }, requireUser, async (c) => {
    await run(c.env, `INSERT INTO academy_preferences (user_id,adult_confirmed,updated_at) VALUES (?,1,?)
      ON CONFLICT(user_id) DO UPDATE SET adult_confirmed=1, updated_at=excluded.updated_at`, c.get('userId'), Date.now());
    return c.json({ adultConfirmed: true });
  });

  register(app, { method: 'get', path: '/academy/downloads', summary: 'Your offline download registrations', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ id: string; content_type: string; content_id: string; version: number; downloaded_at: number; status: string }>(c.env, "SELECT * FROM academy_downloads WHERE user_id=? AND status='downloaded' ORDER BY downloaded_at DESC", c.get('userId'));
    return c.json({ items: rows });
  });

  register(app, { method: 'post', path: '/academy/downloads', summary: 'Register an offline download (metadata only; validates published content)', auth: 'user', body: academyDownloadSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyDownloadSchema);
    const userId = c.get('userId');
    if (input.contentType === 'lesson') {
      const lesson = await publishedLesson(c.env, input.contentId).catch(() => { throw new ApiError(422, 'unknown_content', 'That lesson is not published.'); });
      await guardAdultPath(c.env, userId, lesson.path_key);
    } else if (input.contentType === 'course') {
      const course = await publishedCourse(c.env, input.contentId).catch(() => { throw new ApiError(422, 'unknown_content', 'That course is not published.'); });
      await guardAdultPath(c.env, userId, course.path_key);
    } else if (input.contentType === 'worksheet') {
      const sheet = await first<{ key: string }>(c.env, "SELECT key FROM academy_worksheets WHERE key=? AND status='published'", input.contentId);
      if (!sheet) throw new ApiError(422, 'unknown_content', 'That worksheet is not published.');
    } else {
      throw new ApiError(422, 'download_unavailable', 'Audio, video and standalone article downloads are not available yet.');
    }
    const now = Date.now();
    await run(c.env,
      `INSERT INTO academy_downloads (id,user_id,content_type,content_id,version,downloaded_at,status) VALUES (?,?,?,?,?,?,'downloaded')
       ON CONFLICT(user_id,content_type,content_id) DO UPDATE SET version=excluded.version, downloaded_at=excluded.downloaded_at, status='downloaded'`,
      uid(), c.get('userId'), input.contentType, input.contentId, input.version ?? 1, now);
    return c.json({ contentType: input.contentType, contentId: input.contentId, downloadedAt: now }, 201);
  });

  register(app, { method: 'post', path: '/academy/downloads/remove', summary: 'Remove an offline download registration', auth: 'user' }, requireUser, async (c) => {
    const input = await readBody(c, z.object({ contentType: z.string().min(1).max(40), contentId: z.string().min(1).max(120) }));
    await run(c.env, "UPDATE academy_downloads SET status='removed' WHERE user_id=? AND content_type=? AND content_id=?", c.get('userId'), input.contentType, input.contentId);
    return c.json({ removed: true });
  });

  register(app, { method: 'get', path: '/academy/safety-resources', summary: 'Discreet personal-safety resources (private; accessing this notifies nobody and is never tracked)', auth: 'user' }, requireUser, async (c) => {
    // Deliberately NOT tracked: safety browsing must never enter analytics (spec §29, §54).
    return c.json({
      notice: 'You do not need to complete any course to use these resources. Viewing this page does not notify your spouse and does not appear in shared progress, widgets or recaps. NOOR Together cannot guarantee confidentiality on a monitored device — use a safe device or trusted professional where possible.',
      immediateDanger: 'If you are in immediate danger, contact your local emergency services or go to a safe public place. Verify the correct local number for where you are.',
      resources: [
        { kind: 'Local emergency services', detail: 'For immediate danger or injury. Verify the number for your country or city.' },
        { kind: 'Trusted person', detail: 'A family member, friend, teacher or faith leader you trust and can reach safely.' },
        { kind: 'Qualified professional', detail: 'A doctor, counsellor or domestic-abuse support service in your area. Ask a local library, clinic or official directory for verified contacts.' },
        { kind: 'Legal information', detail: 'Local legal-aid services can explain protective options. NOOR Together does not provide legal advice.' },
        { kind: 'Digital safety', detail: 'Consider using a device your spouse cannot access. Clearing browser history is your choice; the app never obliges you to do so.' },
      ],
      note: 'Regional hotlines are deliberately not hard-coded: numbers change and wrong numbers endanger people. Before any regional directory is published here it must be verified for that region.',
    });
  });
}

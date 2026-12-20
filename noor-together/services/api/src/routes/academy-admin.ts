/** Academy Studio admin (Phase 10, §46–48): catalog counts, draft lesson creation,
 *  block validation, review workflow with publication gates, and corrections as new
 *  versions. Private user rows (journal, reflections, answers) are never accessible. */
import { SKILLS, storyBranchReport, validateAcademyCatalog, validateLessonBlocks, validateStoryGraph, type LessonBlock, type StoryDefinition, type StoryNode } from '@noor-together/academy';
import { academyAdminCorrectSchema, academyAdminLessonSchema, academyAdminReviewSchema, academyAdminStorySchema, academyAdminWorkshopValidateSchema, academyStoryValidateSchema } from '@noor-together/validation';
import { validateWorkshopForAdmin } from './academy-workshops';
import type { Hono, MiddlewareHandler } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { all, audit, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

export function adminAcademyRoutes(app: Hono<AppEnv>, permit: (permission: string) => MiddlewareHandler<AppEnv>) {
  const read = permit('content.read');
  const manage = permit('catalog.manage');
  const reviewPermit = permit('content.review');

  register(app, { method: 'get', path: '/admin/academy/overview', summary: 'Academy catalog counts and review queue only (never private learning rows)', auth: 'admin' }, requireUser, read, async (c) => {
    const count = async (sql: string) => (await first<{ n: number }>(c.env, sql))?.n ?? 0;
    return c.json({
      paths: { total: await count('SELECT COUNT(*) AS n FROM academy_learning_paths'), published: await count("SELECT COUNT(*) AS n FROM academy_learning_paths WHERE status='published'") },
      courses: { published: await count("SELECT COUNT(*) AS n FROM academy_courses WHERE status='published'"), draft: await count("SELECT COUNT(*) AS n FROM academy_courses WHERE status='draft'") },
      lessons: { published: await count("SELECT COUNT(*) AS n FROM academy_lessons WHERE status='published'"), draft: await count("SELECT COUNT(*) AS n FROM academy_lessons WHERE status='draft'"), inReview: await count("SELECT COUNT(*) AS n FROM academy_lessons WHERE status='in_review'") },
      scenarios: await count('SELECT COUNT(*) AS n FROM academy_scenarios'),
      dailyLessons: await count('SELECT COUNT(*) AS n FROM academy_daily_lessons'),
      programs: await count('SELECT COUNT(*) AS n FROM academy_programs'),
      worksheets: await count('SELECT COUNT(*) AS n FROM academy_worksheets'),
      sources: await count('SELECT COUNT(*) AS n FROM academy_sources'),
      pendingReligiousReviews: await count("SELECT COUNT(*) AS n FROM academy_lessons WHERE status='published' AND religious_review='verification_pending'"),
      stories: await count('SELECT COUNT(*) AS n FROM academy_stories'),
      workshops: await count('SELECT COUNT(*) AS n FROM academy_workshops'),
      privacy: 'Academy Studio manages catalog content and review state only. Journals, reflections, assessment answers and downloads of individual users are never exposed.',
    });
  });

  register(app, { method: 'get', path: '/admin/academy/content-validation', summary: 'Run the machine-readable Academy catalog/source/narrative validation pipeline', auth: 'admin' }, requireUser, read, async (c) => {
    const report = validateAcademyCatalog();
    return c.json(report);
  });

  register(app, { method: 'get', path: '/admin/academy/lessons', summary: 'List academy lessons with review and publication state', auth: 'admin' }, requireUser, read, async (c) => {
    const rows = await all<{ id: string; course_id: string; slug: string; title: string; status: string; review_status: string; religious_review: string; professional_review: string; classification: string; version: number }>(c.env,
      'SELECT id,course_id,slug,title,status,review_status,religious_review,professional_review,classification,version FROM academy_lessons ORDER BY course_id,position LIMIT 500');
    return c.json({ items: rows });
  });

  register(app, { method: 'post', path: '/admin/academy/lessons', summary: 'Create a draft lesson with validated typed blocks', auth: 'admin', body: academyAdminLessonSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, academyAdminLessonSchema);
    const course = await first<{ id: string }>(c.env, 'SELECT id FROM academy_courses WHERE id=?', input.courseId);
    if (!course) throw notFound();
    const blocks = input.blocks as unknown as LessonBlock[];
    const validation = validateLessonBlocks(blocks);
    if (!validation.valid) throw new ApiError(422, 'invalid_blocks', 'Lesson blocks failed validation', validation.errors.map((message) => ({ path: 'blocks', message })));
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM academy_lessons WHERE course_id=? AND slug=?', input.courseId, input.slug);
    if (existing) throw new ApiError(409, 'duplicate_lesson', 'A lesson with this slug already exists in the course; use the correction endpoint to revise it.');
    for (const sid of input.sourceIds ?? []) {
      const src = await first<{ id: string }>(c.env, 'SELECT id FROM academy_sources WHERE id=?', sid);
      if (!src) throw new ApiError(422, 'unknown_source', `Unknown source ${sid}`);
    }
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO academy_lessons (id,course_id,module_id,slug,title,objective,minutes,illustration_key,blocks,source_ids,classification,review_status,religious_review,professional_review,status,version,position,created_at,updated_at)
       VALUES (?,?,NULL,?,?,?,?,?,?,?,?,'draft','verification_pending','verification_pending','draft',1,999,?,?)`,
      id, input.courseId, input.slug, input.title, input.objective ?? '', input.minutes ?? 5, input.illustrationKey ?? '',
      JSON.stringify(blocks), JSON.stringify(input.sourceIds ?? []), input.classification ?? 'editorial', now, now);
    for (const sid of input.sourceIds ?? []) {
      await run(c.env, 'INSERT OR IGNORE INTO academy_content_source_links (content_type,content_id,source_id) VALUES (\'lesson\',?,?)', id, sid);
    }
    await audit(c.env, c.get('userId'), 'academy.lesson.create', 'academy_lesson', id).run();
    return c.json({ id, slug: input.slug, status: 'draft' }, 201);
  });

  register(app, { method: 'post', path: '/admin/academy/lessons/:id/review', summary: 'Record an editorial, religious or professional review decision', auth: 'admin', body: academyAdminReviewSchema }, requireUser, reviewPermit, async (c) => {
    const input = await readBody(c, academyAdminReviewSchema);
    const id = c.req.param('id')!;
    const lesson = await first<{ classification: string }>(c.env, 'SELECT classification FROM academy_lessons WHERE id=?', id);
    if (!lesson) throw notFound();
    await run(c.env, 'INSERT INTO academy_content_reviews (id,content_type,content_id,review_type,status,reviewer_id,note,created_at) VALUES (?, \'lesson\', ?, ?, ?, ?, ?, ?)', uid(), id, input.reviewType, input.status, c.get('userId'), input.note ?? null, Date.now());
    if (input.status === 'approved') {
      const column = input.reviewType === 'religious' ? 'religious_review' : input.reviewType === 'professional' ? 'professional_review' : 'review_status';
      const value = input.reviewType === 'religious' ? 'scholarly_approved' : input.reviewType === 'professional' ? 'professionally_reviewed' : 'editorial_approved';
      await run(c.env, `UPDATE academy_lessons SET ${column}=?, status='in_review', updated_at=? WHERE id=?`, value, Date.now(), id);
    } else if (input.status === 'changes_requested') {
      await run(c.env, "UPDATE academy_lessons SET status='correction_required', updated_at=? WHERE id=?", Date.now(), id);
    }
    await audit(c.env, c.get('userId'), 'academy.lesson.review', 'academy_lesson', id).run();
    return c.json({ id, reviewType: input.reviewType, status: input.status });
  });

  register(app, { method: 'post', path: '/admin/academy/lessons/:id/publish', summary: 'Publish a lesson only when every required review for its classification is approved', auth: 'admin' }, requireUser, manage, async (c) => {
    const id = c.req.param('id')!;
    const lesson = await first<{ classification: string; review_status: string; religious_review: string; professional_review: string; source_ids: string }>(c.env, 'SELECT classification,review_status,religious_review,professional_review,source_ids FROM academy_lessons WHERE id=?', id);
    if (!lesson) throw notFound();
    const blockers: string[] = [];
    if (lesson.review_status !== 'editorial_approved' && lesson.review_status !== 'scholarly_approved' && lesson.review_status !== 'professionally_reviewed') blockers.push('editorial review is not approved');
    if (lesson.classification === 'religious' && lesson.religious_review !== 'scholarly_approved') blockers.push('religious classification requires scholarly approval');
    if (lesson.classification === 'professional' && lesson.professional_review !== 'professionally_reviewed') blockers.push('professional classification requires professional review');
    const sources = (() => { try { return JSON.parse(lesson.source_ids) as string[]; } catch { return []; } })();
    if (lesson.classification === 'religious' && sources.length === 0) blockers.push('religious content requires at least one registered source');
    if (blockers.length) throw new ApiError(422, 'publication_blocked', 'This lesson cannot be published yet', blockers.map((message) => ({ path: 'review', message })));
    await run(c.env, "UPDATE academy_lessons SET status='published', updated_at=? WHERE id=?", Date.now(), id);
    await audit(c.env, c.get('userId'), 'academy.lesson.publish', 'academy_lesson', id).run();
    return c.json({ id, status: 'published' });
  });

  register(app, { method: 'post', path: '/admin/academy/lessons/:id/correct', summary: 'Publish a correction as a new version with a recorded reason (history preserved)', auth: 'admin', body: academyAdminCorrectSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, academyAdminCorrectSchema);
    const id = c.req.param('id')!;
    const lesson = await first<{ blocks: string; title: string; version: number; status: string }>(c.env, 'SELECT blocks,title,version,status FROM academy_lessons WHERE id=?', id);
    if (!lesson) throw notFound();
    if (input.blocks) {
      const validation = validateLessonBlocks(input.blocks as unknown as LessonBlock[]);
      if (!validation.valid) throw new ApiError(422, 'invalid_blocks', 'Corrected blocks failed validation', validation.errors.map((message) => ({ path: 'blocks', message })));
    }
    await run(c.env, 'UPDATE academy_lessons SET title=?,blocks=?,version=version+1,status=\'correction_required\',review_status=\'draft\',updated_at=? WHERE id=?',
      input.title ?? lesson.title, input.blocks ? JSON.stringify(input.blocks) : lesson.blocks, Date.now(), id);
    await run(c.env, 'INSERT INTO academy_content_reviews (id,content_type,content_id,review_type,status,reviewer_id,note,created_at) VALUES (?, \'lesson\', ?, \'editorial\', \'changes_requested\', ?, ?, ?)',
      uid(), id, c.get('userId'), `Correction v${lesson.version + 1}: ${input.reason}`, Date.now());
    await audit(c.env, c.get('userId'), 'academy.lesson.correct', 'academy_lesson', id).run();
    return c.json({ id, version: lesson.version + 1, status: 'correction_required', reason: input.reason });
  });

  // ---- Phase 10.1 immersive: narrative graph validation + gated story publish -------------------------------------------
  const storyRegistries = async (env: Env) => ({
    characterKeys: (await all<{ key: string }>(env, 'SELECT key FROM academy_characters')).map((r) => r.key),
    environmentKeys: (await all<{ key: string }>(env, 'SELECT key FROM academy_environments')).map((r) => r.key),
    sourceIds: (await all<{ id: string }>(env, 'SELECT id FROM academy_sources')).map((r) => r.id),
    skillKeys: SKILLS.map((s) => s.key),
  });

  // ---- Phase 10.2 Studio: story authoring, review records, branch coverage, sources, workshops -----
  const storedStoryDef = (row: {
    key: string; kind: string; title: string; synopsis: string; objectives: string; duration_minutes: number;
    cover_key: string; environment_key: string; character_keys: string; chapters: string; definition: string;
    start_node_id: string; source_ids: string; skill_keys: string; status: string; review_status: string;
  }, overrides: Partial<StoryDefinition> = {}): StoryDefinition => ({
    key: row.key, kind: row.kind as 'story' | 'simulation', title: row.title, synopsis: row.synopsis,
    objectives: (() => { try { return JSON.parse(row.objectives) as string[]; } catch { return []; } })(),
    durationMinutes: row.duration_minutes, coverKey: row.cover_key, environmentKey: row.environment_key,
    characterKeys: (() => { try { return JSON.parse(row.character_keys) as string[]; } catch { return []; } })(),
    chapters: (() => { try { return JSON.parse(row.chapters) as StoryDefinition['chapters']; } catch { return []; } })(),
    nodes: (() => { try { return JSON.parse(row.definition) as StoryNode[]; } catch { return []; } })(),
    startNodeId: row.start_node_id,
    sourceIds: (() => { try { return JSON.parse(row.source_ids) as string[]; } catch { return []; } })(),
    skillKeys: (() => { try { return JSON.parse(row.skill_keys) as string[]; } catch { return []; } })(),
    status: row.status as StoryDefinition['status'], reviewStatus: row.review_status,
    ...overrides,
  });

  register(app, { method: 'get', path: '/admin/academy/stories', summary: 'List stories and simulations with review/publication state (never learner progress)', auth: 'admin' }, requireUser, read, async (c) => {
    const rows = await all<{ key: string; kind: string; category: string | null; title: string; status: string; review_status: string; version: number; duration_minutes: number; cover_key: string; updated_at: number }>(c.env,
      'SELECT key,kind,category,title,status,review_status,version,duration_minutes,cover_key,updated_at FROM academy_stories ORDER BY kind, title');
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/admin/academy/stories/:key', summary: 'Story/simulation detail with graph validation, branch coverage and review history', auth: 'admin' }, requireUser, read, async (c) => {
    const key = c.req.param('key')!;
    const row = await first<Parameters<typeof storedStoryDef>[0] & { version: number; category: string | null; updated_at: number }>(c.env, 'SELECT * FROM academy_stories WHERE key=?', key);
    if (!row) throw notFound();
    const def = storedStoryDef(row);
    const registries = await storyRegistries(c.env);
    const validation = validateStoryGraph(def, registries);
    const coverage = storyBranchReport(def, registries);
    const reviews = await all(c.env, 'SELECT id,review_type,status,reviewer_id,note,created_at FROM academy_immersive_reviews WHERE content_type=? AND content_id=? ORDER BY created_at DESC LIMIT 50', row.kind, key);
    return c.json({
      story: {
        key: row.key, kind: row.kind, category: row.category, title: row.title, synopsis: row.synopsis,
        objectives: def.objectives, durationMinutes: row.duration_minutes, coverKey: row.cover_key,
        environmentKey: row.environment_key, characterKeys: def.characterKeys, chapters: def.chapters,
        nodes: def.nodes, startNodeId: row.start_node_id, sourceIds: def.sourceIds, skillKeys: def.skillKeys,
        status: row.status, reviewStatus: row.review_status, version: row.version, updatedAt: row.updated_at,
      },
      validation, coverage, reviews,
    });
  });

  register(app, { method: 'post', path: '/admin/academy/stories', summary: 'Create a draft story/simulation after server-side graph validation', auth: 'admin', body: academyAdminStorySchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, academyAdminStorySchema);
    const raw = input.definition as unknown as Partial<StoryDefinition>;
    if (!raw || typeof raw !== 'object' || typeof raw.key !== 'string' || !/^[a-z0-9-]{2,80}$/.test(raw.key)) {
      throw new ApiError(422, 'invalid_definition', 'Story definition needs a lowercase key (letters, digits, hyphens).');
    }
    const existing = await first<{ key: string }>(c.env, 'SELECT key FROM academy_stories WHERE key=?', raw.key);
    if (existing) throw new ApiError(409, 'duplicate_story', 'A story with this key already exists.');
    const draft = { ...raw, status: 'draft', reviewStatus: 'draft' } as StoryDefinition;
    const registries = await storyRegistries(c.env);
    const validation = validateStoryGraph(draft, registries);
    if (!validation.valid) throw new ApiError(422, 'invalid_definition', 'Story graph failed validation', validation.errors.map((message) => ({ path: 'definition', message })));
    if (!Array.isArray(draft.nodes) || !draft.nodes.length) throw new ApiError(422, 'invalid_definition', 'Story needs nodes.');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO academy_stories (key,kind,category,title,synopsis,objectives,duration_minutes,cover_key,environment_key,character_keys,chapters,definition,start_node_id,source_ids,skill_keys,status,review_status,version,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft','draft',1,?,?)`,
      draft.key, draft.kind, draft.category ?? null, draft.title, draft.synopsis, JSON.stringify(draft.objectives),
      draft.durationMinutes, draft.coverKey, draft.environmentKey, JSON.stringify(draft.characterKeys), JSON.stringify(draft.chapters),
      JSON.stringify(draft.nodes), draft.startNodeId, JSON.stringify(draft.sourceIds), JSON.stringify(draft.skillKeys), now, now);
    await audit(c.env, c.get('userId'), 'academy.story.create', 'academy_story', draft.key).run();
    return c.json({ key: draft.key, status: 'draft', version: 1, warnings: validation.warnings }, 201);
  });

  register(app, { method: 'post', path: '/admin/academy/stories/:key/review', summary: 'Record a review decision on a story/simulation', auth: 'admin', body: academyAdminReviewSchema }, requireUser, reviewPermit, async (c) => {
    const input = await readBody(c, academyAdminReviewSchema);
    const key = c.req.param('key')!;
    const row = await first<{ kind: string; status: string }>(c.env, 'SELECT kind,status FROM academy_stories WHERE key=?', key);
    if (!row) throw notFound();
    await run(c.env, 'INSERT INTO academy_immersive_reviews (id,content_type,content_id,review_type,status,reviewer_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)',
      uid(), row.kind, key, input.reviewType, input.status, c.get('userId'), input.note ?? null, Date.now());
    let reviewStatus = 'draft';
    if (input.status === 'approved') {
      reviewStatus = input.reviewType === 'religious' ? 'scholarly_approved' : input.reviewType === 'professional' ? 'professionally_reviewed' : 'editorial_approved';
      await run(c.env, 'UPDATE academy_stories SET review_status=?, updated_at=? WHERE key=?', reviewStatus, Date.now(), key);
    } else if (input.status === 'changes_requested') {
      reviewStatus = 'correction_required';
      await run(c.env, "UPDATE academy_stories SET status='draft', review_status=?, updated_at=? WHERE key=?", reviewStatus, Date.now(), key);
    } else {
      reviewStatus = 'rejected';
      await run(c.env, 'UPDATE academy_stories SET review_status=?, updated_at=? WHERE key=?', reviewStatus, Date.now(), key);
    }
    await audit(c.env, c.get('userId'), 'academy.story.review', 'academy_story', key).run();
    return c.json({ key, reviewType: input.reviewType, status: input.status, reviewStatus });
  });

  register(app, { method: 'get', path: '/admin/academy/sources', summary: 'Registered Academy source registry (no private user data)', auth: 'admin' }, requireUser, read, async (c) => {
    const rows = await all(c.env, 'SELECT id,type,title,reference,detail,review_status,last_verified FROM academy_sources ORDER BY type,title');
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/admin/academy/reviews', summary: 'Recent Academy review decisions (content metadata only)', auth: 'admin' }, requireUser, read, async (c) => {
    const lessonReviews = await all(c.env, 'SELECT id,content_type,content_id,review_type,status,reviewer_id,note,created_at FROM academy_content_reviews ORDER BY created_at DESC LIMIT 50');
    const immersiveReviews = await all(c.env, 'SELECT id,content_type,content_id,review_type,status,reviewer_id,note,created_at FROM academy_immersive_reviews ORDER BY created_at DESC LIMIT 50');
    const items = [...lessonReviews, ...immersiveReviews].sort((a, b) => (b as { created_at: number }).created_at - (a as { created_at: number }).created_at).slice(0, 75);
    return c.json({ items });
  });

  register(app, { method: 'get', path: '/admin/academy/workshops', summary: 'Workshop definitions with review status for Academy Studio', auth: 'admin' }, requireUser, read, async (c) => {
    const rows = await all<{
      key: string; title: string; synopsis: string; objectives: string; duration_minutes: number; cover_key: string;
      environment_key: string; character_keys: string; steps: string; source_ids: string; action_label: string | null;
      action_route: string | null; status: string; review_status: string; version: number; updated_at: number;
    }>(c.env, 'SELECT * FROM academy_workshops ORDER BY status,title');
    const parse = <T>(raw: string, fallback: T): T => { try { return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } };
    return c.json({ items: rows.map((r) => ({
      key: r.key, title: r.title, synopsis: r.synopsis, objectives: parse(r.objectives, []),
      durationMinutes: r.duration_minutes, coverKey: r.cover_key, environmentKey: r.environment_key,
      characterKeys: parse(r.character_keys, []), steps: parse(r.steps, []), sourceIds: parse(r.source_ids, []),
      action: r.action_label && r.action_route ? { label: r.action_label, route: r.action_route } : null,
      status: r.status, reviewStatus: r.review_status, version: r.version, updatedAt: r.updated_at,
    })) });
  });

  register(app, { method: 'post', path: '/admin/academy/workshops/validate', summary: 'Validate a workshop definition before publication', auth: 'admin', body: academyAdminWorkshopValidateSchema }, requireUser, read, async (c) => {
    const input = await readBody(c, academyAdminWorkshopValidateSchema);
    const result = await validateWorkshopForAdmin(c.env, input.definition);
    await audit(c.env, c.get('userId'), 'academy.workshop.validate', 'academy_workshop', String(result.key ?? 'unknown')).run();
    return c.json(result);
  });

  register(app, { method: 'post', path: '/admin/academy/stories/validate', summary: 'Validate an immersive story/simulation graph before publication', auth: 'admin', body: academyStoryValidateSchema }, requireUser, read, async (c) => {
    const input = await readBody(c, academyStoryValidateSchema);
    const def = input.definition as unknown as StoryDefinition;
    if (!def || !Array.isArray(def.nodes)) throw new ApiError(422, 'invalid_definition', 'Definition must be a story object with a nodes array.');
    const validation = validateStoryGraph(def, await storyRegistries(c.env));
    await audit(c.env, c.get('userId'), 'academy.story.validate', 'academy_story', String(def.key ?? 'unknown')).run();
    return c.json({ key: def.key ?? null, valid: validation.valid, errors: validation.errors, warnings: validation.warnings });
  });

  register(app, { method: 'post', path: '/admin/academy/stories/:key/publish', summary: 'Publish a story only when its graph validates and review is approved', auth: 'admin' }, requireUser, manage, async (c) => {
    const key = c.req.param('key')!;
    const row = await first<{ definition: string; status: string; review_status: string; environment_key: string; character_keys: string; chapters: string; start_node_id: string; source_ids: string; skill_keys: string; kind: string; title: string; synopsis: string; objectives: string; duration_minutes: number; cover_key: string }>(c.env, 'SELECT * FROM academy_stories WHERE key=?', key);
    if (!row) throw notFound();
    const def = {
      key, kind: row.kind, title: row.title, synopsis: row.synopsis, objectives: (() => { try { return JSON.parse(row.objectives); } catch { return []; } })(),
      durationMinutes: row.duration_minutes, coverKey: row.cover_key, environmentKey: row.environment_key,
      characterKeys: (() => { try { return JSON.parse(row.character_keys); } catch { return []; } })(),
      chapters: (() => { try { return JSON.parse(row.chapters); } catch { return []; } })(),
      nodes: (() => { try { return JSON.parse(row.definition); } catch { return []; } })(),
      startNodeId: row.start_node_id, sourceIds: (() => { try { return JSON.parse(row.source_ids); } catch { return []; } })(),
      skillKeys: (() => { try { return JSON.parse(row.skill_keys); } catch { return []; } })(),
      status: 'published' as const, reviewStatus: row.review_status,
    } as unknown as StoryDefinition;
    const validation = validateStoryGraph(def, await storyRegistries(c.env));
    if (!validation.valid) throw new ApiError(422, 'publication_blocked', 'Story graph validation failed', validation.errors.map((message) => ({ path: 'definition', message })));
    await run(c.env, "UPDATE academy_stories SET status='published', updated_at=? WHERE key=?", Date.now(), key);
    await audit(c.env, c.get('userId'), 'academy.story.publish', 'academy_story', key).run();
    return c.json({ key, status: 'published', warnings: validation.warnings });
  });
}

/** Content management for Phase 4. Admin roles never see private couple answers, moods, letters or messages. */
import { activityTypes, connectionModes, sensibilities, stages } from '@noor-together/validation';
import type { Hono, MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { all, audit, first, run, stmt, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

const key = z.string().trim().min(1).max(80).regex(/^[a-z0-9][a-z0-9-_]*$/);
const title = z.string().trim().min(1).max(160);
const shortText = z.string().trim().max(600);

const questionInput = z.object({
  id: z.string().trim().min(2).max(64).regex(/^[a-z0-9][a-z0-9-_]*$/),
  text: z.string().trim().min(8).max(600),
  category: z.string().trim().min(1).max(40),
  subcategory: z.string().trim().max(60).optional(),
  emotionalDepth: z.number().int().min(1).max(5).optional(),
  estimatedSeconds: z.number().int().min(15).max(600).optional(),
  stages: z.array(z.enum(stages)).optional(),
  sensitivity: z.enum(sensibilities).optional(),
  language: z.string().max(10).optional(),
  premium: z.boolean().optional(),
  illustration: z.string().max(80).nullable().optional(),
  followUp: z.string().trim().max(400).nullable().optional(),
  activityType: z.enum(activityTypes).optional(),
  interactionType: z.enum(['text', 'choice', 'photo', 'drawing', 'voice', 'check']).optional(),
  choiceOptions: z.array(z.string().max(120)).max(8).nullable().optional(),
  modes: z.array(z.enum(connectionModes)).max(6).optional(),
  completionRules: z.object({ mode: z.string().max(30), requireText: z.boolean().optional() }).nullable().optional(),
});
const questionPatch = questionInput.partial().omit({ id: true });
const reviewInput = z.object({ status: z.enum(['approved', 'changes_requested', 'rejected']), notes: z.string().max(2000).default(''), publish: z.boolean().default(false) });
const importInput = z.object({ format: z.enum(['json', 'csv']), content: z.string().min(2).max(900_000), submitForReview: z.boolean().default(true) });

function parseCsv(content: string): Record<string, string>[] {
  const lines = content.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return [];
  const split = (line: string) => {
    const cells: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i]!;
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') quoted = false;
        else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    return cells.map((c) => c.trim());
  };
  const header = split(lines[0]!).map((h) => h.trim());
  return lines.slice(1).map((line) => Object.fromEntries(split(line).map((v, i) => [header[i] ?? `col${i}`, v])));
}

function normalizeImportRow(row: Record<string, unknown>): unknown {
  if (typeof row.text !== 'string') return row;
  const stagesVal = typeof row.stages === 'string' ? row.stages.split(/[|;,]/).map((s) => s.trim()).filter(Boolean) : row.stages;
  const toInt = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v);
  const toBool = (v: unknown) => (typeof v === 'string' ? v === 'true' || v === '1' : v);
  return {
    id: row.id, text: row.text, category: row.category, subcategory: typeof row.subcategory === 'string' && row.subcategory ? row.subcategory : undefined,
    emotionalDepth: toInt(row.emotionalDepth ?? row.emotional_depth), estimatedSeconds: toInt(row.estimatedSeconds ?? row.estimated_seconds),
    stages: stagesVal && (stagesVal as string[]).length ? stagesVal : undefined,
    sensitivity: typeof row.sensitivity === 'string' && row.sensitivity ? row.sensitivity : undefined,
    language: typeof row.language === 'string' && row.language ? row.language : undefined,
    premium: toBool(row.premium), illustration: row.illustration || undefined, followUp: row.followUp || row.follow_up || undefined,
    activityType: row.activityType || row.activity_type || undefined,
    interactionType: row.interactionType || row.interaction_type || undefined,
    choiceOptions: typeof (row.choiceOptions ?? row.choice_options) === 'string' && (row.choiceOptions ?? row.choice_options) ? String(row.choiceOptions ?? row.choice_options).split('|') : undefined,
    modes: typeof (row.modes ?? row.modes) === 'string' && row.modes ? String(row.modes).split('|') : undefined,
  };
}

export function adminContentRoutes(app: Hono<AppEnv>, permit: (permission: string) => MiddlewareHandler<AppEnv>) {
  const canEdit = permit('content.edit');
  const canReview = permit('content.review');
  const canCatalog = permit('catalog.manage');

  // Questions ---------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/questions/detailed', summary: 'Question library with review metadata', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional(), category: z.string().max(40).optional(), search: z.string().trim().max(80).optional(), limit: z.coerce.number().int().min(1).max(50).default(25), cursor: z.coerce.number().int().min(0).default(0) }), c.req.query());
    const where: string[] = ['1=1'];
    const args: unknown[] = [];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    if (q.category) { where.push('category_key=?'); args.push(q.category); }
    if (q.search) { where.push('(text LIKE ? OR id LIKE ?)'); args.push(`%${q.search}%`, `%${q.search}%`); }
    const items = await all(c.env,
      `SELECT id, category_key, text, subcategory, emotional_depth, estimated_seconds, stages, sensitivity, language, premium, status, review_status, version, illustration, follow_up, created_at, updated_at
       FROM questions WHERE ${where.join(' AND ')} ORDER BY updated_at DESC, id LIMIT ? OFFSET ?`, ...args, q.limit, q.cursor);
    return c.json({ items, nextCursor: items.length === q.limit ? String(q.cursor + q.limit) : null });
  });

  register(app, { method: 'post', path: '/admin/questions', summary: 'Create a draft question', auth: 'admin', body: questionInput }, requireUser, canEdit, async (c) => {
    const input = await readBody(c, questionInput);
    if (!(await first(c.env, 'SELECT 1 AS ok FROM question_categories WHERE key=?', input.category))) throw new ApiError(400, 'validation_failed', 'Unsupported category');
    if (await first(c.env, 'SELECT 1 AS ok FROM questions WHERE id=?', input.id)) throw new ApiError(409, 'duplicate', 'A question with this id already exists');
    const dup = await first<{ id: string }>(c.env, 'SELECT id FROM questions WHERE lower(text)=lower(?)', input.text);
    if (dup) throw new ApiError(409, 'duplicate', `This text already exists as ${dup.id}`);
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env,
        `INSERT INTO questions (id,category_key,text,subcategory,emotional_depth,estimated_seconds,stages,sensitivity,language,premium,illustration,follow_up,activity_type,interaction_type,choice_options,modes,completion_rules,status,review_status,version,created_at,updated_at,updated_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft','pending',1,?,?,?)`,
        input.id, input.category, input.text, input.subcategory ?? 'general', input.emotionalDepth ?? 2, input.estimatedSeconds ?? 90, JSON.stringify(input.stages ?? ['newlywed', 'established', 'parents', 'long_distance']), input.sensitivity ?? 'general', input.language ?? 'en', input.premium ? 1 : 0, input.illustration ?? null, input.followUp ?? null,
        input.activityType ?? 'open_question', input.interactionType ?? 'text', input.choiceOptions ? JSON.stringify(input.choiceOptions) : null, JSON.stringify(input.modes ?? ['quick', 'meaningful', 'deep']), input.completionRules ? JSON.stringify(input.completionRules) : null, now, now, c.get('userId')),
      audit(c.env, c.get('userId'), 'question.create', 'question', input.id),
    ]);
    return c.json({ id: input.id }, 201);
  });

  register(app, { method: 'patch', path: '/admin/questions/:id', summary: 'Edit a question (published edits return to review)', auth: 'admin', body: questionPatch }, requireUser, canEdit, async (c) => {
    const input = await readBody(c, questionPatch);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown> & { version: number; status: string }>(c.env, 'SELECT * FROM questions WHERE id=?', id);
    if (!row) throw notFound();
    if (input.category && !(await first(c.env, 'SELECT 1 AS ok FROM question_categories WHERE key=?', input.category))) throw new ApiError(400, 'validation_failed', 'Unsupported category');
    if (input.text) {
      const dup = await first<{ id: string }>(c.env, 'SELECT id FROM questions WHERE lower(text)=lower(?) AND id<>?', input.text, id);
      if (dup) throw new ApiError(409, 'duplicate', `This text already exists as ${dup.id}`);
    }
    const next = {
      category_key: input.category ?? row.category_key, text: input.text ?? row.text, subcategory: input.subcategory ?? row.subcategory,
      emotional_depth: input.emotionalDepth ?? row.emotional_depth, estimated_seconds: input.estimatedSeconds ?? row.estimated_seconds,
      stages: input.stages ? JSON.stringify(input.stages) : row.stages, sensitivity: input.sensitivity ?? row.sensitivity,
      language: input.language ?? row.language, premium: input.premium !== undefined ? (input.premium ? 1 : 0) : row.premium,
      illustration: input.illustration !== undefined ? input.illustration : row.illustration, follow_up: input.followUp !== undefined ? input.followUp : row.follow_up,
    };
    const needsReview = row.status === 'published';
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, `INSERT OR IGNORE INTO question_versions (id,question_id,version,snapshot,changed_by,created_at) VALUES (?,?,?,?,?,?)`,
        uid(), id, row.version, JSON.stringify(row), c.get('userId'), now),
      stmt(c.env,
        `UPDATE questions SET category_key=?, text=?, subcategory=?, emotional_depth=?, estimated_seconds=?, stages=?, sensitivity=?, language=?, premium=?, illustration=?, follow_up=?,
           version=version+1, status=?, review_status=?, updated_at=?, updated_by=? WHERE id=?`,
        next.category_key, next.text, next.subcategory, next.emotional_depth, next.estimated_seconds, next.stages, next.sensitivity, next.language, next.premium, next.illustration, next.follow_up,
        needsReview ? 'in_review' : row.status, needsReview ? 'pending' : row.review_status, now, c.get('userId'), id),
      audit(c.env, c.get('userId'), 'question.update', 'question', id),
    ]);
    return c.json({ id, version: row.version + 1, status: needsReview ? 'in_review' : row.status });
  });

  register(app, { method: 'post', path: '/admin/questions/:id/submit', summary: 'Submit a draft for review', auth: 'admin' }, requireUser, canEdit, async (c) => {
    const id = c.req.param('id')!;
    const res = await run(c.env, "UPDATE questions SET status='in_review', review_status='pending', updated_at=?, updated_by=? WHERE id=? AND status='draft'", Date.now(), c.get('userId'), id);
    if (!res.meta.changes) throw notFound();
    await audit(c.env, c.get('userId'), 'question.submit', 'question', id).run();
    return c.json({ id, status: 'in_review' });
  });

  register(app, { method: 'post', path: '/admin/questions/:id/review', summary: 'Review workflow with explicit publication', auth: 'admin', body: reviewInput }, requireUser, canReview, async (c) => {
    const input = await readBody(c, reviewInput);
    const id = c.req.param('id')!;
    const q = await first<{ status: string; sensitivity: string; version: number }>(c.env, 'SELECT status,sensitivity,version FROM questions WHERE id=?', id);
    if (!q) throw notFound();
    const now = Date.now();
    let nextStatus = q.status;
    if (input.status === 'rejected') nextStatus = 'retired';
    else if (input.status === 'changes_requested') nextStatus = 'in_review';
    else if (input.status === 'approved') {
      // Sensitive and religious questions require an explicit publish decision after review.
      const needsExplicit = q.sensitivity === 'sensitive' || q.sensitivity === 'religious';
      if (input.publish && (!needsExplicit || input.publish)) nextStatus = 'published';
      else nextStatus = q.status === 'published' ? 'published' : 'in_review';
      if (q.sensitivity === 'religious' && input.publish && input.notes.trim().length < 3) {
        throw new ApiError(400, 'review_notes_required', 'Religious content needs reviewed source notes before publication');
      }
    }
    await c.env.DB.batch([
      stmt(c.env, 'UPDATE questions SET review_status=?, review_notes=?, status=?, reviewed_at=?, reviewed_by=?, updated_at=?, updated_by=? WHERE id=?',
        input.status, input.notes, nextStatus, now, c.get('userId'), now, c.get('userId'), id),
      stmt(c.env, "INSERT OR IGNORE INTO question_versions (id,question_id,version,snapshot,changed_by,created_at) SELECT ?,?,?,json_object('review',?, 'status', ?, 'notes', ?),?,?", uid(), id, q.version, input.status, nextStatus, input.notes, c.get('userId'), now),
      audit(c.env, c.get('userId'), `question.review.${input.status}${nextStatus === 'published' ? '.published' : ''}`, 'question', id),
    ]);
    return c.json({ id, reviewStatus: input.status, status: nextStatus });
  });

  register(app, { method: 'get', path: '/admin/questions/:id/versions', summary: 'Question version history', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const id = c.req.param('id')!;
    if (!(await first(c.env, 'SELECT 1 AS ok FROM questions WHERE id=?', id))) throw notFound();
    const rows = await all<{ id: string; version: number; snapshot: string; changed_by: string | null; created_at: number }>(c.env,
      'SELECT id,version,snapshot,changed_by,created_at FROM question_versions WHERE question_id=? ORDER BY version DESC, created_at DESC', id);
    return c.json({ items: rows.map((r) => ({ ...r, snapshot: JSON.parse(r.snapshot) })) });
  });

  register(app, { method: 'post', path: '/admin/questions/import', summary: 'Bulk import questions (JSON or CSV) with validation and duplicate detection', auth: 'admin', body: importInput }, requireUser, canEdit, bodyLimit({ maxSize: 1024 * 1024, onError: () => { throw new ApiError(413, 'payload_too_large', 'Import file is too large'); } }), async (c) => {
    const input = await readBody(c, importInput);
    let rows: unknown[];
    try {
      rows = input.format === 'json' ? (() => { const parsed = JSON.parse(input.content) as unknown; return Array.isArray(parsed) ? parsed : ((parsed as { questions?: unknown[] }).questions ?? []); })() : parseCsv(input.content);
    } catch {
      throw new ApiError(400, 'validation_failed', 'Import content could not be parsed');
    }
    if (!Array.isArray(rows) || !rows.length) throw new ApiError(400, 'validation_failed', 'No questions found in the import');
    if (rows.length > 2000) throw new ApiError(400, 'validation_failed', 'Import at most 2000 questions at a time');
    const categories = new Set((await all<{ key: string }>(c.env, 'SELECT key FROM question_categories')).map((r) => r.key));
    const existingIds = new Set((await all<{ id: string }>(c.env, 'SELECT id FROM questions')).map((r) => r.id));
    const existingTexts = new Set((await all<{ t: string }>(c.env, 'SELECT lower(text) AS t FROM questions')).map((r) => r.t));
    const errors: { row: number; id?: string; error: string }[] = [];
    const duplicates: string[] = [];
    const accepted: z.infer<typeof questionInput>[] = [];
    const seenIds = new Set<string>();
    const seenTexts = new Set<string>();
    rows.forEach((raw, i) => {
      const parsed = questionInput.safeParse(normalizeImportRow(raw as Record<string, unknown>));
      if (!parsed.success) { errors.push({ row: i + 1, id: (raw as { id?: string })?.id, error: parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') }); return; }
      const q = parsed.data;
      if (!categories.has(q.category)) { errors.push({ row: i + 1, id: q.id, error: `Unsupported category: ${q.category}` }); return; }
      const norm = q.text.toLowerCase();
      if (existingIds.has(q.id) || existingTexts.has(norm) || seenIds.has(q.id) || seenTexts.has(norm)) { duplicates.push(q.id); return; }
      seenIds.add(q.id); seenTexts.add(norm);
      accepted.push(q);
    });
    const now = Date.now();
    const statements = accepted.flatMap((q) => [
      stmt(c.env,
        `INSERT INTO questions (id,category_key,text,subcategory,emotional_depth,estimated_seconds,stages,sensitivity,language,premium,illustration,follow_up,activity_type,interaction_type,choice_options,modes,completion_rules,status,review_status,version,created_at,updated_at,updated_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)`,
        q.id, q.category, q.text, q.subcategory ?? 'general', q.emotionalDepth ?? 2, q.estimatedSeconds ?? 90, JSON.stringify(q.stages ?? ['newlywed', 'established', 'parents', 'long_distance']), q.sensitivity ?? 'general', q.language ?? 'en', q.premium ? 1 : 0, q.illustration ?? null, q.followUp ?? null,
        q.activityType ?? 'open_question', q.interactionType ?? 'text', q.choiceOptions ? JSON.stringify(q.choiceOptions) : null, JSON.stringify(q.modes ?? ['quick', 'meaningful', 'deep']), q.completionRules ? JSON.stringify(q.completionRules) : null,
        input.submitForReview ? 'in_review' : 'draft', 'pending', now, now, c.get('userId')),
    ]);
    for (let i = 0; i < statements.length; i += 100) await c.env.DB.batch(statements.slice(i, i + 100));
    await audit(c.env, c.get('userId'), 'question.import', 'question_batch', `${accepted.length} imported, ${duplicates.length} duplicates, ${errors.length} errors`).run();
    return c.json({ imported: accepted.length, duplicates, errors });
  });

  register(app, { method: 'post', path: '/admin/questions/:id/translations', summary: 'Add or update a translation (pending review)', auth: 'admin', body: z.object({ language: z.string().min(2).max(10), text: z.string().trim().min(4).max(600) }) }, requireUser, canEdit, async (c) => {
    const id = c.req.param('id')!;
    const { language, text } = await readBody(c, z.object({ language: z.string().min(2).max(10), text: z.string().trim().min(4).max(600) }));
    if (!(await first(c.env, 'SELECT 1 AS ok FROM questions WHERE id=?', id))) throw notFound();
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, `INSERT INTO question_translations (question_id,language,text,version,review_status,created_at,updated_at) VALUES (?,?,?,1,'pending',?,?)
        ON CONFLICT (question_id,language) DO UPDATE SET text=excluded.text, version=question_translations.version+1, review_status='pending', updated_at=excluded.updated_at`, id, language, text, now, now),
      audit(c.env, c.get('userId'), 'question.translate', 'question', id),
    ]);
    return c.json({ questionId: id, language, reviewStatus: 'pending' });
  });

  register(app, { method: 'post', path: '/admin/translations/:questionId/:language/review', summary: 'Approve or reject a translation', auth: 'admin', body: z.object({ status: z.enum(['approved', 'rejected']) }) }, requireUser, canReview, async (c) => {
    const { status } = await readBody(c, z.object({ status: z.enum(['approved', 'rejected']) }));
    const res = await run(c.env, 'UPDATE question_translations SET review_status=?, reviewer_id=?, updated_at=? WHERE question_id=? AND language=?', status, c.get('userId'), Date.now(), c.req.param('questionId'), c.req.param('language'));
    if (!res.meta.changes) throw notFound();
    await audit(c.env, c.get('userId'), `translation.${status}`, 'question_translation', `${c.req.param('questionId')}:${c.req.param('language')}`).run();
    return c.body(null, 204);
  });

  // Question packs ----------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/question-packs', summary: 'Conversation packs with items', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const packs = await all<Record<string, unknown>>(c.env, 'SELECT * FROM question_packs ORDER BY position, key');
    const items = await all<{ pack_key: string; question_id: string; position: number }>(c.env, 'SELECT pack_key,question_id,position FROM question_pack_items ORDER BY pack_key, position');
    return c.json({ items: packs.map((p) => ({ ...p, items: items.filter((i) => i.pack_key === p.key) })) });
  });
  register(app, { method: 'put', path: '/admin/question-packs/:key', summary: 'Create or update a conversation pack', auth: 'admin', body: z.object({
    title, description: shortText.default(''), coverKey: key.nullable().optional(), categoryKey: z.string().max(40).nullable().optional(),
    premium: z.boolean().default(false), status: z.enum(['draft', 'in_review', 'published', 'retired']).default('draft'),
    reviewStatus: z.enum(['pending', 'approved', 'changes_requested', 'rejected']).default('pending'), position: z.number().int().min(0).max(999).default(0),
    questionIds: z.array(z.string().max(64)).max(100).optional(),
  }) }, requireUser, canEdit, async (c) => {
    const k = c.req.param('key')!;
    if (!/^[a-z0-9][a-z0-9-_]*$/.test(k)) throw new ApiError(400, 'validation_failed', 'Invalid pack key');
    const input = await readBody(c, z.object({
      title, description: shortText.default(''), coverKey: key.nullable().optional(), categoryKey: z.string().max(40).nullable().optional(),
      premium: z.boolean().default(false), status: z.enum(['draft', 'in_review', 'published', 'retired']).default('draft'),
      reviewStatus: z.enum(['pending', 'approved', 'changes_requested', 'rejected']).default('pending'), position: z.number().int().min(0).max(999).default(0),
      questionIds: z.array(z.string().max(64)).max(100).optional(),
    }));
    if (input.categoryKey && !(await first(c.env, 'SELECT 1 AS ok FROM question_categories WHERE key=?', input.categoryKey))) throw new ApiError(400, 'validation_failed', 'Unsupported category');
    if (input.questionIds?.length) {
      const found = await all<{ id: string }>(c.env, `SELECT id FROM questions WHERE id IN (${input.questionIds.map(() => '?').join(',')})`, ...input.questionIds);
      if (found.length !== new Set(input.questionIds).size) throw new ApiError(400, 'validation_failed', 'One or more questions do not exist');
    }
    const now = Date.now();
    const statements = [
      stmt(c.env, `INSERT INTO question_packs (key,title,description,cover_key,category_key,premium,status,review_status,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT (key) DO UPDATE SET title=excluded.title, description=excluded.description, cover_key=excluded.cover_key, category_key=excluded.category_key, premium=excluded.premium, status=excluded.status, review_status=excluded.review_status, position=excluded.position, updated_at=excluded.updated_at`,
        k, input.title, input.description, input.coverKey ?? null, input.categoryKey ?? null, input.premium ? 1 : 0, input.status, input.reviewStatus, input.position, now, now),
    ];
    if (input.questionIds) {
      statements.push(stmt(c.env, 'DELETE FROM question_pack_items WHERE pack_key=?', k));
      input.questionIds.forEach((qid, i) => statements.push(stmt(c.env, 'INSERT OR IGNORE INTO question_pack_items (pack_key,question_id,position) VALUES (?,?,?)', k, qid, i)));
    }
    statements.push(audit(c.env, c.get('userId'), 'pack.upsert', 'question_pack', k) as never);
    await c.env.DB.batch(statements);
    return c.json({ key: k });
  });

  // Simple catalog upserts --------------------------------------------------------------------------------------
  const catalog = <T extends z.ZodObject<z.ZodRawShape>>(table: string, keyCol: string, schema: T, columns: (keyof z.infer<T> & string)[], permission: MiddlewareHandler<AppEnv>) => {
    register(app, { method: 'get', path: `/admin/${table.replaceAll('_', '-')}`, summary: `List ${table}`, auth: 'admin' }, requireUser, permit('content.read'), async (c) =>
      c.json({ items: await all(c.env, `SELECT * FROM ${table} ORDER BY ${keyCol}`) }));
    register(app, { method: 'put', path: `/admin/${table.replaceAll('_', '-')}/:key`, summary: `Upsert ${table}`, auth: 'admin', body: schema }, requireUser, permission, async (c) => {
      const k = c.req.param('key')!;
      const input = await readBody(c, schema) as Record<string, unknown>;
      const values = columns.map((col) => {
        const v = input[col as string];
        return typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'object' && v !== null ? JSON.stringify(v) : v ?? null;
      });
      const dbCols = columns.map((col) => col.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`));
      const updates = dbCols.filter((col) => col !== keyCol).map((col) => `${col}=excluded.${col}`).join(', ');
      await c.env.DB.batch([
        stmt(c.env, `INSERT INTO ${table} (${[keyCol, ...dbCols].join(',')}) VALUES (${[keyCol, ...dbCols].map(() => '?').join(',')})
          ON CONFLICT (${keyCol}) DO UPDATE SET ${updates}`, k, ...values),
        audit(c.env, c.get('userId'), `${table}.upsert`, table, k),
      ]);
      return c.json({ key: k });
    });
  };

  catalog('mood_definitions', 'key', z.object({ name: title, illustration: shortText, hue: z.string().regex(/^#[0-9a-fA-F]{6}$/), position: z.number().int().min(0).max(99).default(0), active: z.boolean().default(true) }), ['name', 'illustration', 'hue', 'position', 'active'], canCatalog);
  catalog('mood_support_options', 'key', z.object({ label: title, description: shortText.default(''), position: z.number().int().min(0).max(99).default(0), active: z.boolean().default(true) }), ['label', 'description', 'position', 'active'], canCatalog);
  catalog('stationery_definitions', 'key', z.object({
    name: title, collection: title, background: z.string().max(40), accent: z.string().max(40), ink: z.string().max(40),
    fontKey: z.string().max(30).default('display'), envelopeKey: z.string().max(60).default('env-classic'), illustrationKey: z.string().max(60).nullable().optional(),
    animation: z.string().max(30).default('unfold'), premium: z.boolean().default(false), status: z.enum(['draft', 'published', 'retired']).default('draft'), position: z.number().int().min(0).max(999).default(0),
    textureKey: z.string().max(60).nullable().optional(), borderKey: z.string().max(60).nullable().optional(), floralKey: z.string().max(60).nullable().optional(),
    stickerKey: z.string().max(60).nullable().optional(), paperColor: z.string().max(20).nullable().optional(), envelopeStyle: z.string().max(60).nullable().optional(),
  }), ['name', 'collection', 'background', 'accent', 'ink', 'fontKey', 'envelopeKey', 'illustrationKey', 'animation', 'premium', 'status', 'position', 'textureKey', 'borderKey', 'floralKey', 'stickerKey', 'paperColor', 'envelopeStyle'], canCatalog);
  catalog('emotional_interaction_definitions', 'key', z.object({
    name: title, description: shortText.default(''), illustrationKey: z.string().max(80), accent: z.string().max(20), animation: z.string().max(30), category: z.string().max(40), homeObject: z.string().max(60).nullable().optional(), active: z.boolean().default(true), position: z.number().int().min(0).max(999).default(0),
  }), ['name', 'description', 'illustrationKey', 'accent', 'animation', 'category', 'homeObject', 'active', 'position'], canCatalog);
  catalog('appreciation_prompts', 'key', z.object({ category: z.string().max(40), text: title, position: z.number().int().min(0).max(999).default(0), active: z.boolean().default(true) }), ['category', 'text', 'position', 'active'], canCatalog);
  catalog('ritual_definitions', 'key', z.object({ title, description: shortText.default(''), period: z.enum(['morning', 'evening', 'weekly']), steps: z.array(z.object({ key: z.string().max(40), label: z.string().max(120), placeholder: z.string().max(160) })).max(12), icon: z.string().max(60).nullable().optional(), position: z.number().int().min(0).max(99).default(0), active: z.boolean().default(true) }), ['title', 'description', 'period', 'steps', 'icon', 'position', 'active'], canCatalog);
  catalog('preference_categories', 'key', z.object({ title, description: shortText.default(''), position: z.number().int().min(0).max(99).default(0) }), ['title', 'description', 'position'], canCatalog);
  catalog('relationship_preference_definitions', 'key', z.object({ categoryKey: z.string().max(40), title, description: shortText.default(''), prompt: shortText.nullable().optional(), position: z.number().int().min(0).max(99).default(0), active: z.boolean().default(true) }), ['categoryKey', 'title', 'description', 'prompt', 'position', 'active'], canCatalog);
  catalog('preference_questions', 'key', z.object({ categoryKey: z.string().max(40), text: title, options: z.array(z.string().max(120)).max(8), position: z.number().int().min(0).max(99).default(0), active: z.boolean().default(true) }), ['categoryKey', 'text', 'options', 'position', 'active'], canCatalog);
  catalog('notification_templates', 'category', z.object({ title: title, body: shortText }), ['title', 'body'], canCatalog);

  // Journeys ----------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/journeys', summary: 'Journeys with activities', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const journeys = await all<Record<string, unknown>>(c.env, 'SELECT * FROM journey_definitions ORDER BY position, key');
    const activities = await all<{ journey_key: string; id: string; day_number: number; title: string; activity: string; question: string | null; reflection_prompt: string | null; optional: number; position: number }>(c.env,
      'SELECT * FROM journey_activities ORDER BY journey_key, day_number');
    return c.json({ items: journeys.map((j) => ({ ...j, activities: activities.filter((a) => a.journey_key === j.key) })) });
  });
  register(app, { method: 'put', path: '/admin/journeys/:key', summary: 'Create or update a journey with activities', auth: 'admin', body: z.object({
    title, description: shortText.default(''), coverKey: z.string().max(80), durationDays: z.number().int().min(1).max(60), category: z.string().max(40).default('connection'),
    premium: z.boolean().default(false), status: z.enum(['draft', 'in_review', 'published', 'retired']).default('draft'),
    reviewStatus: z.enum(['pending', 'approved', 'changes_requested', 'rejected']).default('pending'),
    professionalReview: z.string().max(600).nullable().optional(), position: z.number().int().min(0).max(99).default(0),
    activities: z.array(z.object({ dayNumber: z.number().int().min(1).max(60), title: title, activity: z.string().trim().min(4).max(1200), question: z.string().trim().max(500).nullable().optional(), reflectionPrompt: z.string().trim().max(400).nullable().optional(), optional: z.boolean().default(false) })).min(1).max(60),
  }) }, requireUser, canEdit, async (c) => {
    const k = c.req.param('key')!;
    if (!/^[a-z0-9][a-z0-9-_]*$/.test(k)) throw new ApiError(400, 'validation_failed', 'Invalid journey key');
    const input = await readBody(c, z.object({
      title, description: shortText.default(''), coverKey: z.string().max(80), durationDays: z.number().int().min(1).max(60), category: z.string().max(40).default('connection'),
      premium: z.boolean().default(false), status: z.enum(['draft', 'in_review', 'published', 'retired']).default('draft'),
      reviewStatus: z.enum(['pending', 'approved', 'changes_requested', 'rejected']).default('pending'),
      professionalReview: z.string().max(600).nullable().optional(), position: z.number().int().min(0).max(99).default(0),
      activities: z.array(z.object({ dayNumber: z.number().int().min(1).max(60), title: title, activity: z.string().trim().min(4).max(1200), question: z.string().trim().max(500).nullable().optional(), reflectionPrompt: z.string().trim().max(400).nullable().optional(), optional: z.boolean().default(false) })).min(1).max(60),
    }));
    if (input.activities.some((a) => a.dayNumber > input.durationDays)) throw new ApiError(400, 'validation_failed', 'An activity is scheduled past the journey duration');
    if (new Set(input.activities.map((a) => a.dayNumber)).size !== input.activities.length) throw new ApiError(400, 'validation_failed', 'Only one activity per day');
    if (input.reviewStatus === 'approved' && !input.professionalReview?.trim()) throw new ApiError(400, 'validation_failed', 'Approved journeys need a review note (non-clinical disclaimer)');
    const now = Date.now();
    const statements = [
      stmt(c.env, `INSERT INTO journey_definitions (key,title,description,cover_key,duration_days,category,premium,status,review_status,professional_review,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT (key) DO UPDATE SET title=excluded.title, description=excluded.description, cover_key=excluded.cover_key, duration_days=excluded.duration_days, category=excluded.category, premium=excluded.premium, status=excluded.status, review_status=excluded.review_status, professional_review=excluded.professional_review, position=excluded.position, updated_at=excluded.updated_at`,
        k, input.title, input.description, input.coverKey, input.durationDays, input.category, input.premium ? 1 : 0, input.status, input.reviewStatus, input.professionalReview ?? null, input.position, now, now),
      stmt(c.env, 'DELETE FROM journey_activities WHERE journey_key=?', k),
      ...input.activities.map((a) => stmt(c.env, 'INSERT INTO journey_activities (id,journey_key,day_number,title,activity,question,reflection_prompt,optional,position) VALUES (?,?,?,?,?,?,?,?,?)',
        `ja-${k}-${String(a.dayNumber).padStart(2, '0')}`, k, a.dayNumber, a.title, a.activity, a.question ?? null, a.reflectionPrompt ?? null, a.optional ? 1 : 0, a.dayNumber)),
      audit(c.env, c.get('userId'), 'journey.upsert', 'journey', k),
    ];
    await c.env.DB.batch(statements);
    return c.json({ key: k });
  });

  // Illustrations registry and reports --------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/content/illustrations', summary: 'Content illustration usage registry', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const [categories, questions, stationery, interactions, journeys] = await Promise.all([
      all<{ key: string; illustration: string | null }>(c.env, 'SELECT key,illustration FROM question_categories'),
      all<{ key: string; n: number }>(c.env, "SELECT COALESCE(illustration,'none') AS illustration, COUNT(*) AS n FROM questions WHERE illustration IS NOT NULL GROUP BY illustration"),
      all<{ key: string }>(c.env, 'SELECT DISTINCT illustration_key AS key FROM stationery_definitions WHERE illustration_key IS NOT NULL'),
      all<{ key: string }>(c.env, 'SELECT DISTINCT illustration_key AS key FROM emotional_interaction_definitions'),
      all<{ key: string }>(c.env, 'SELECT DISTINCT cover_key AS key FROM journey_definitions'),
    ]);
    return c.json({ items: [
      ...categories.map((x) => ({ area: 'category', key: x.key, illustration: x.illustration ?? 'none' })),
      ...questions.map((x) => ({ area: 'question', key: `${x.n} questions`, illustration: x.key })),
      ...stationery.map((x) => ({ area: 'stationery', key: x.key, illustration: x.key })),
      ...interactions.map((x) => ({ area: 'interaction', key: x.key, illustration: x.key })),
      ...journeys.map((x) => ({ area: 'journey', key: x.key, illustration: x.key })),
    ] });
  });

  register(app, { method: 'get', path: '/admin/question-reports', summary: 'User question reports', auth: 'admin' }, requireUser, permit('support.manage'), async (c) => {
    const rows = await all(c.env, "SELECT r.id, r.question_id, r.reason, r.note, r.status, r.created_at, r.resolved_at FROM question_reports r ORDER BY r.created_at DESC LIMIT 100");
    return c.json({ items: rows });
  });
  register(app, { method: 'post', path: '/admin/question-reports/:id/resolve', summary: 'Resolve a question report', auth: 'admin', body: z.object({ action: z.enum(['dismiss', 'retire', 'edit']).default('dismiss'), note: z.string().max(500).default('') }) }, requireUser, permit('support.manage'), async (c) => {
    const { action, note } = await readBody(c, z.object({ action: z.enum(['dismiss', 'retire', 'edit']).default('dismiss'), note: z.string().max(500).default('') }));
    const id = c.req.param('id')!;
    const row = await first<{ question_id: string }>(c.env, 'SELECT question_id FROM question_reports WHERE id=?', id);
    if (!row) throw notFound();
    const now = Date.now();
    const statements = [
      stmt(c.env, 'UPDATE question_reports SET status=\'resolved\', resolution_note=?, resolved_at=? WHERE id=?', `${action}${note ? ': ' + note : ''}`, now, id),
      stmt(c.env, 'UPDATE content_reports SET status=\'resolved\' WHERE target_type=\'question\' AND target_id=?', row.question_id),
    ];
    if (action === 'retire') statements.push(stmt(c.env, "UPDATE questions SET status='retired', updated_at=? WHERE id=?", now, row.question_id));
    statements.push(audit(c.env, c.get('userId'), `question_report.${action}`, 'question_report', id) as never);
    await c.env.DB.batch(statements);
    return c.json({ resolved: true });
  });

  // Phase 4.1 content catalogs ---------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/date-ideas', summary: 'Date idea catalog', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const rows = await all(c.env, 'SELECT id,category,title,description,duration_minutes,cost_category,preparation,setting,long_distance,illustration_key,status,review_status,position FROM date_ideas ORDER BY position LIMIT 500');
    return c.json({ items: rows });
  });
  register(app, { method: 'put', path: '/admin/date-ideas/:id', summary: 'Create or update a date idea', auth: 'admin', body: z.object({
    category: z.string().min(1).max(40), title, description: shortText, durationMinutes: z.number().int().min(10).max(1440), costCategory: z.enum(['free', 'low', 'moderate']),
    preparation: shortText.default(''), setting: z.enum(['indoor', 'outdoor', 'either']).default('either'), longDistance: z.boolean().default(false), illustrationKey: z.string().max(80).nullable().optional(),
    position: z.number().int().min(0).max(9999).default(0), status: z.enum(['draft', 'in_review', 'published', 'retired']).default('draft'), reviewStatus: z.enum(['pending', 'approved', 'changes_requested', 'rejected']).default('pending'),
  }) }, requireUser, canEdit, async (c) => {
    const id = c.req.param('id')!;
    if (!/^[a-z0-9][a-z0-9-_]*$/.test(id)) throw new ApiError(400, 'validation_failed', 'Invalid id');
    const i = await readBody(c, z.object({
      category: z.string().min(1).max(40), title, description: shortText, durationMinutes: z.number().int().min(10).max(1440), costCategory: z.enum(['free', 'low', 'moderate']),
      preparation: shortText.default(''), setting: z.enum(['indoor', 'outdoor', 'either']).default('either'), longDistance: z.boolean().default(false), illustrationKey: z.string().max(80).nullable().optional(),
      position: z.number().int().min(0).max(9999).default(0), status: z.enum(['draft', 'in_review', 'published', 'retired']).default('draft'), reviewStatus: z.enum(['pending', 'approved', 'changes_requested', 'rejected']).default('pending'),
    }));
    const dup = await first<{ id: string }>(c.env, 'SELECT id FROM date_ideas WHERE lower(title)=lower(?) AND id<>?', i.title, id);
    if (dup) throw new ApiError(409, 'duplicate', `This title already exists as ${dup.id}`);
    if (i.status === 'published' && i.reviewStatus !== 'approved') throw new ApiError(400, 'review_required', 'Review approval is required before publishing');
    await c.env.DB.batch([
      stmt(c.env, `INSERT INTO date_ideas (id,category,title,description,duration_minutes,cost_category,preparation,setting,long_distance,illustration_key,position,status,review_status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT (id) DO UPDATE SET category=excluded.category, title=excluded.title, description=excluded.description, duration_minutes=excluded.duration_minutes, cost_category=excluded.cost_category, preparation=excluded.preparation, setting=excluded.setting, long_distance=excluded.long_distance, illustration_key=excluded.illustration_key, position=excluded.position, status=excluded.status, review_status=excluded.review_status, updated_at=excluded.updated_at`,
        id, i.category, i.title, i.description, i.durationMinutes, i.costCategory, i.preparation, i.setting, i.longDistance ? 1 : 0, i.illustrationKey ?? null, i.position, i.status, i.reviewStatus, Date.now(), Date.now()),
      audit(c.env, c.get('userId'), 'date_idea.upsert', 'date_idea', id),
    ]);
    return c.json({ id });
  });
  register(app, { method: 'get', path: '/admin/postcard-templates', summary: 'Postcard templates', auth: 'admin' }, requireUser, permit('content.read'), async (c) =>
    c.json({ items: await all(c.env, 'SELECT * FROM postcard_templates ORDER BY position') }));
  register(app, { method: 'put', path: '/admin/postcard-templates/:key', summary: 'Create or update a postcard template', auth: 'admin', body: z.object({
    name: title, collection: title, description: shortText.default(''), background: z.string().max(30), accent: z.string().max(30), ink: z.string().max(30),
    artworkKey: z.string().max(80), stampKey: z.string().max(60).default('stamp-sun'), position: z.number().int().min(0).max(999).default(0), active: z.boolean().default(true),
  }) }, requireUser, canCatalog, async (c) => {
    const k = c.req.param('key')!;
    if (!/^[a-z0-9][a-z0-9-_]*$/.test(k)) throw new ApiError(400, 'validation_failed', 'Invalid key');
    const i = await readBody(c, z.object({
      name: title, collection: title, description: shortText.default(''), background: z.string().max(30), accent: z.string().max(30), ink: z.string().max(30),
      artworkKey: z.string().max(80), stampKey: z.string().max(60).default('stamp-sun'), position: z.number().int().min(0).max(999).default(0), active: z.boolean().default(true),
    }));
    await c.env.DB.batch([
      stmt(c.env, `INSERT INTO postcard_templates (key,name,collection,description,background,accent,ink,artwork_key,stamp_key,position,active) VALUES (?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT (key) DO UPDATE SET name=excluded.name, collection=excluded.collection, description=excluded.description, background=excluded.background, accent=excluded.accent, ink=excluded.ink, artwork_key=excluded.artwork_key, stamp_key=excluded.stamp_key, position=excluded.position, active=excluded.active`,
        k, i.name, i.collection, i.description, i.background, i.accent, i.ink, i.artworkKey, i.stampKey, i.position, i.active ? 1 : 0),
      audit(c.env, c.get('userId'), 'postcard_template.upsert', 'postcard_template', k),
    ]);
    return c.json({ key: k });
  });
  register(app, { method: 'get', path: '/admin/open-when-templates', summary: 'Open When templates', auth: 'admin' }, requireUser, permit('content.read'), async (c) =>
    c.json({ items: await all(c.env, 'SELECT * FROM open_when_templates ORDER BY position') }));
  register(app, { method: 'put', path: '/admin/open-when-templates/:key', summary: 'Create or update an Open When template', auth: 'admin', body: z.object({
    condition: title, title, description: shortText.default(''), iconKey: z.string().max(60).nullable().optional(), position: z.number().int().min(0).max(999).default(0), active: z.boolean().default(true),
  }) }, requireUser, canCatalog, async (c) => {
    const k = c.req.param('key')!;
    if (!/^[a-z0-9][a-z0-9-_]*$/.test(k)) throw new ApiError(400, 'validation_failed', 'Invalid key');
    const i = await readBody(c, z.object({
      condition: title, title, description: shortText.default(''), iconKey: z.string().max(60).nullable().optional(), position: z.number().int().min(0).max(999).default(0), active: z.boolean().default(true),
    }));
    await c.env.DB.batch([
      stmt(c.env, `INSERT INTO open_when_templates (key,condition,title,description,icon_key,position,active) VALUES (?,?,?,?,?,?,?)
        ON CONFLICT (key) DO UPDATE SET condition=excluded.condition, title=excluded.title, description=excluded.description, icon_key=excluded.icon_key, position=excluded.position, active=excluded.active`,
        k, i.condition, i.title, i.description, i.iconKey ?? null, i.position, i.active ? 1 : 0),
      audit(c.env, c.get('userId'), 'open_when_template.upsert', 'open_when_template', k),
    ]);
    return c.json({ key: k });
  });
  catalog('follow_up_prompts', 'key', z.object({ category: z.string().max(40).default('general'), text: title, position: z.number().int().min(0).max(999).default(0), active: z.boolean().default(true) }), ['category', 'text', 'position', 'active'], canCatalog);
  register(app, { method: 'get', path: '/admin/recommendation-rules', summary: 'Recommendation rule configuration', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const row = await first<{ value: string }>(c.env, "SELECT value FROM app_configuration WHERE key='recommendation_rules'");
    return c.json({ rules: row ? JSON.parse(row.value) : { diversityPenaltyPerRecent: 3, interestMatch: 6, stageMatch: 3, savedCategory: 2, skippedCategoryPenalty: 4, recentTypePenalty: 2, sensitivityGating: true, feedbackSignals: true } });
  });
  register(app, { method: 'put', path: '/admin/recommendation-rules', summary: 'Update recommendation rule configuration with validation', auth: 'admin', body: z.object({
    diversityPenaltyPerRecent: z.number().min(0).max(10), interestMatch: z.number().min(0).max(20), stageMatch: z.number().min(0).max(20),
    savedCategory: z.number().min(0).max(10), skippedCategoryPenalty: z.number().min(0).max(20), recentTypePenalty: z.number().min(0).max(10),
    sensitivityGating: z.boolean(), feedbackSignals: z.boolean(),
  }) }, requireUser, canCatalog, async (c) => {
    const input = await readBody(c, z.object({
      diversityPenaltyPerRecent: z.number().min(0).max(10), interestMatch: z.number().min(0).max(20), stageMatch: z.number().min(0).max(20),
      savedCategory: z.number().min(0).max(10), skippedCategoryPenalty: z.number().min(0).max(20), recentTypePenalty: z.number().min(0).max(10),
      sensitivityGating: z.boolean(), feedbackSignals: z.boolean(),
    }));
    await c.env.DB.batch([
      stmt(c.env, "INSERT INTO app_configuration (key,value,updated_at) VALUES ('recommendation_rules',?,?) ON CONFLICT (key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at", JSON.stringify(input), Date.now()),
      audit(c.env, c.get('userId'), 'recommendation_rules.update', 'configuration', 'recommendation_rules'),
    ]);
    return c.json({ rules: input });
  });

  register(app, { method: 'get', path: '/admin/content/summary', summary: 'Content counts for the dashboard', auth: 'admin' }, requireUser, permit('content.read'), async (c) =>
    c.json(await first(c.env, `SELECT
      (SELECT COUNT(*) FROM questions) AS questions,
      (SELECT COUNT(*) FROM questions WHERE status='published' AND review_status='approved') AS published,
      (SELECT COUNT(*) FROM questions WHERE status='in_review') AS in_review,
      (SELECT COUNT(*) FROM question_packs) AS packs,
      (SELECT COUNT(*) FROM journey_definitions) AS journeys,
      (SELECT COUNT(*) FROM mood_definitions) AS moods,
      (SELECT COUNT(*) FROM stationery_definitions) AS stationery,
      (SELECT COUNT(*) FROM emotional_interaction_definitions) AS interactions,
      (SELECT COUNT(*) FROM question_reports WHERE status='open') AS open_reports, (SELECT COUNT(*) FROM date_ideas) AS date_ideas, (SELECT COUNT(*) FROM postcard_templates) AS postcard_templates, (SELECT COUNT(*) FROM open_when_templates) AS open_when_templates, (SELECT COUNT(*) FROM follow_up_prompts) AS follow_up_prompts, (SELECT COUNT(*) FROM journey_keepsakes) AS keepsakes`)));
}

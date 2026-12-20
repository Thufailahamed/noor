/**
 * Our Deen administration: religious source registry, content workflow, version history and rollback,
 * correction handling, learning/activity publication, seasonal home assets and licensing metadata.
 *
 * Administrators never see private worship records, duas, reflections, fasting, prayer, charity or
 * Zakat data through these endpoints; every mutation is written to audit_logs.
 */
import { APPROVAL_KINDS, CONTENT_TYPES, REQUIRED_APPROVAL, WORKFLOW_STATUSES, canPublish, type ApprovalKind, type ContentType, type WorkflowStatus } from '@noor-together/deen';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { all, audit, first, run, stmt, uid } from '../lib/db';
import { safeJson, mapContentRow, mapSourceRow, type ContentJoinRow, type SourceRow } from '../lib/deen';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';
import { deenContentAdminSchema, deenContentStatusAdminSchema, deenDiscoveryAdminSchema, deenJourneyDayAdminSchema, deenLearningAdminSchema, deenReviewAdminSchema, deenSourceAdminSchema } from '@noor-together/validation';

const CONTENT_SELECT = 'SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id';
const sourceSnapshot = (row: Record<string, unknown>) => JSON.stringify({
  contentType: row.content_type, classification: row.classification, title: row.title, summary: row.summary, body: row.body,
  sourceId: row.source_id, sourceReference: row.source_reference, language: row.language, tags: row.tags, metadata: row.metadata,
  approvalKind: row.approval_kind, approvalNotes: row.approval_notes, scholarlyReview: row.scholarly_review, workflowStatus: row.workflow_status,
  reviewStatus: row.review_status, publicationStatus: row.publication_status, sensitivity: row.sensitivity,
});
const reviewStatusFor = (status: WorkflowStatus): 'pending' | 'approved' | 'changes_requested' | 'rejected' =>
  status === 'approved' || status === 'published' ? 'approved' : status === 'correction_required' ? 'changes_requested' : 'pending';

export function adminDeenRoutes(app: Hono<AppEnv>, permit: (permission: string) => MiddlewareHandler<AppEnv>) {
  register(app, { method: 'get', path: '/admin/deen/overview', summary: 'Our Deen content and review counters (no private couple data)', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const [byType, byWorkflow, sources, learning, activities, reports, editions, reciters, studio] = await Promise.all([
      all<{ content_type: string; n: number }>(c.env, 'SELECT content_type, COUNT(*) AS n FROM islamic_content GROUP BY content_type'),
      all<{ workflow_status: string; n: number }>(c.env, 'SELECT workflow_status, COUNT(*) AS n FROM islamic_content GROUP BY workflow_status'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM content_sources'),
      first<{ collections: number; lessons: number; published: number }>(c.env, "SELECT (SELECT COUNT(*) FROM deen_learning_collections) AS collections, (SELECT COUNT(*) FROM deen_learning_lessons) AS lessons, (SELECT COUNT(*) FROM deen_learning_lessons WHERE status='published') AS published"),
      first<{ total: number; published: number }>(c.env, "SELECT COUNT(*) AS total, SUM(CASE WHEN status='published' THEN 1 ELSE 0 END) AS published FROM deen_activity_definitions"),
      first<{ open: number }>(c.env, "SELECT COUNT(*) AS open FROM content_reports WHERE status='open'"),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM quran_translation_editions'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM quran_reciters'),
      first<{ journeyDays: number; discoveryCards: number; stationery: number; environments: number; sessionTemplates: number; reflectionCards: number; versions: number }>(c.env,
        `SELECT (SELECT COUNT(*) FROM deen_ramadan_journey_days) AS journeyDays, (SELECT COUNT(*) FROM deen_discovery_cards) AS discoveryCards,
         (SELECT COUNT(*) FROM deen_dua_letter_stationery) AS stationery, (SELECT COUNT(*) FROM deen_immersion_environments) AS environments,
         (SELECT COUNT(*) FROM deen_session_templates) AS sessionTemplates, (SELECT COUNT(*) FROM deen_reflection_cards) AS reflectionCards,
         (SELECT COUNT(*) FROM deen_studio_versions) AS versions`),
    ]);
    return c.json({
      contentByType: byType, contentByWorkflow: byWorkflow,
      sources: sources?.n ?? 0, learning: learning ?? { collections: 0, lessons: 0, published: 0 },
      activities: activities ?? { total: 0, published: 0 }, openReports: reports?.open ?? 0,
      translationEditions: editions?.n ?? 0, reciters: reciters?.n ?? 0, studio: studio ?? null,
      workflowStatuses: WORKFLOW_STATUSES, contentTypeTargets: CONTENT_TYPES, approvalKinds: APPROVAL_KINDS,
      notice: 'Counts only. Private prayer, fasting, dua, reflection, dhikr, charity and Zakat records are never exposed to administrators.',
    });
  });

  // ---- Source registry ------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/deen/sources', summary: 'Religious content source registry', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const { limit, cursor } = validate(z.object({ limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.coerce.number().int().min(0).default(0) }), c.req.query());
    const rows = await all<SourceRow>(c.env, 'SELECT * FROM content_sources ORDER BY id LIMIT ? OFFSET ?', limit, cursor);
    return c.json({ items: rows.map(mapSourceRow), nextCursor: rows.length === limit ? String(cursor + limit) : null });
  });

  register(app, { method: 'post', path: '/admin/deen/sources', summary: 'Register or update a content source with licence and verification status', auth: 'admin', body: deenSourceAdminSchema }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, deenSourceAdminSchema);
    const now = Date.now();
    await run(c.env,
      `INSERT INTO content_sources (id,title,reference,url,license,created_at,kind,author,publisher,edition,language,reference_format,license_url,verification_status,verified_by,verified_at,content_version,notes,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, reference=excluded.reference, url=excluded.url, license=excluded.license, kind=excluded.kind,
         author=excluded.author, publisher=excluded.publisher, edition=excluded.edition, language=excluded.language, reference_format=excluded.reference_format,
         license_url=excluded.license_url, verification_status=excluded.verification_status, verified_by=excluded.verified_by, content_version=excluded.content_version, notes=excluded.notes, updated_at=excluded.updated_at`,
      input.id, input.title, input.referenceFormat, input.url ?? null, input.license, now, input.kind, input.author ?? null, input.publisher ?? null,
      input.edition ?? null, input.language, input.referenceFormat, input.licenseUrl ?? null, input.verificationStatus, input.verifiedBy ?? null,
      input.verificationStatus === 'verified' ? new Date(now).toISOString().slice(0, 10) : null, input.contentVersion ?? null, input.notes ?? null, now);
    await audit(c.env, c.get('userId'), 'deen.source.upsert', 'content_source', input.id).run();
    const row = await first<SourceRow>(c.env, 'SELECT * FROM content_sources WHERE id=?', input.id);
    return c.json(mapSourceRow(row!), 201);
  });

  // ---- Content workflow -----------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/deen/content', summary: 'All Islamic content rows with workflow, source and approval metadata', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const q = validate(z.object({
      status: z.string().max(40).optional(), type: z.string().max(40).optional(), search: z.string().trim().max(80).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(30), cursor: z.coerce.number().int().min(0).default(0),
    }), c.req.query());
    const where: string[] = ['1=1'];
    const args: unknown[] = [];
    if (q.status) { where.push('i.workflow_status=?'); args.push(q.status); }
    if (q.type) { where.push('i.content_type=?'); args.push(q.type); }
    if (q.search) { where.push('(i.title LIKE ? OR i.id LIKE ?)'); args.push(`%${q.search}%`, `%${q.search}%`); }
    const rows = await all<ContentJoinRow & { source_verification: string | null; review_count: number }>(c.env,
      `SELECT i.*, s.title AS source_title, s.verification_status AS source_verification,
         (SELECT COUNT(*) FROM content_reviews r WHERE r.content_id=i.id) AS review_count
       FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${where.join(' AND ')} ORDER BY i.updated_at DESC, i.id LIMIT ? OFFSET ?`, ...args, q.limit, q.cursor);
    return c.json({
      items: rows.map((r) => ({ ...mapContentRow(r), sourceVerification: r.source_verification, reviewCount: r.review_count, requiredApproval: REQUIRED_APPROVAL[r.content_type as ContentType] ?? 'scholarly' })),
      nextCursor: rows.length === q.limit ? String(q.cursor + q.limit) : null,
      workflowStatuses: WORKFLOW_STATUSES, contentTypes: CONTENT_TYPES, approvalKinds: APPROVAL_KINDS,
    });
  });

  register(app, { method: 'post', path: '/admin/deen/content', summary: 'Create draft religious content linked to a registered source', auth: 'admin', body: deenContentAdminSchema }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, deenContentAdminSchema);
    if (!(CONTENT_TYPES as readonly string[]).includes(input.contentType)) throw new ApiError(400, 'validation_failed', 'Unknown content type');
    if (input.sourceId) {
      const source = await first(c.env, 'SELECT id FROM content_sources WHERE id=?', input.sourceId);
      if (!source) throw new ApiError(400, 'validation_failed', 'Source must be registered first');
    }
    const id = input.id ?? `admin:${uid()}`;
    if (await first(c.env, 'SELECT 1 AS ok FROM islamic_content WHERE id=?', id)) throw new ApiError(409, 'duplicate', 'Content id already exists');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO islamic_content (id,classification,title,body,language,translator,source_id,version,review_status,publication_status,created_at,updated_at,
        content_type,summary,workflow_status,approval_kind,approval_notes,source_reference,tags,sensitivity,scholarly_review,metadata,published_at)
       VALUES (?,?,?,?,?,NULL,?,1,'pending','draft',?,?,?,?,?,?,NULL,?,?,?,?,?,NULL)`,
      id, input.classification, input.title, input.body, input.language, input.sourceId ?? null, now, now, input.contentType, input.summary ?? null,
      input.sourceId ? 'source_verification_pending' : 'draft', null, input.sourceReference ?? null, JSON.stringify(input.tags ?? []), input.sensitivity, 'pending', JSON.stringify({ createdByAdmin: c.get('userId') }));
    await audit(c.env, c.get('userId'), 'deen.content.create', 'islamic_content', id).run();
    const row = await first<ContentJoinRow>(c.env, `${CONTENT_SELECT} WHERE i.id=?`, id);
    return c.json(mapContentRow(row!), 201);
  });

  register(app, { method: 'patch', path: '/admin/deen/content/:id', summary: 'Edit content as a new version (withdraws published content for re-review)', auth: 'admin', body: deenContentAdminSchema.partial().omit({ id: true }) }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, deenContentAdminSchema.partial().omit({ id: true }));
    const row = await first<ContentJoinRow>(c.env, `${CONTENT_SELECT} WHERE i.id=?`, c.req.param('id')!);
    if (!row) throw notFound();
    if (input.sourceId) {
      const source = await first(c.env, 'SELECT id FROM content_sources WHERE id=?', input.sourceId);
      if (!source) throw new ApiError(400, 'validation_failed', 'Source must be registered first');
    }
    const now = Date.now();
    const nextVersion = row.version + 1;
    await c.env.DB.batch([
      stmt(c.env, 'INSERT OR IGNORE INTO content_versions (id,content_id,version,snapshot,reason,created_by,created_at) VALUES (?,?,?,?,?,?,?)',
        uid(), row.id, row.version, sourceSnapshot(row as unknown as Record<string, unknown>), 'edit', c.get('userId'), now),
      stmt(c.env,
        `UPDATE islamic_content SET content_type=?, classification=?, title=?, summary=?, body=?, language=?, source_id=?, source_reference=?, tags=?, sensitivity=?,
           version=?, workflow_status='correction_required', publication_status='draft', published_at=NULL, updated_at=? WHERE id=?`,
        input.contentType ?? row.content_type, input.classification ?? row.classification, input.title ?? row.title, input.summary === undefined ? row.summary : input.summary,
        input.body ?? row.body, input.language ?? row.language, input.sourceId === undefined ? row.source_id : input.sourceId,
        input.sourceReference === undefined ? row.source_reference : input.sourceReference, input.tags ? JSON.stringify(input.tags) : row.tags,
        input.sensitivity ?? row.sensitivity, nextVersion, now, row.id),
      audit(c.env, c.get('userId'), 'deen.content.edit', 'islamic_content', row.id),
    ]);
    const fresh = await first<ContentJoinRow>(c.env, `${CONTENT_SELECT} WHERE i.id=?`, row.id);
    return c.json(mapContentRow(fresh!));
  });

  register(app, { method: 'post', path: '/admin/deen/content/:id/review', summary: 'Advance the content review workflow (source verify, approve, publish, corrections, archive)', auth: 'admin', body: deenReviewAdminSchema }, requireUser, permit('content.review'), async (c) => {
    const input = await readBody(c, deenReviewAdminSchema);
    const row = await first<ContentJoinRow & { source_verification: string | null }>(c.env, `SELECT i.*, s.title AS source_title, s.verification_status AS source_verification FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id WHERE i.id=?`, c.req.param('id')!);
    if (!row) throw notFound();
    const now = Date.now();
    const type = row.content_type as ContentType;
    const current = row.workflow_status as WorkflowStatus;
    const required = REQUIRED_APPROVAL[type] ?? 'scholarly';
    let workflow: WorkflowStatus = current;
    let approvalKind = (row.approval_kind as ApprovalKind | null) ?? null;
    let publication = row.publication_status;
    let publishedAt = row.published_at;
    let scholarlyReview = row.scholarly_review;

    if (input.action === 'verify_source') {
      if (!row.source_id) throw new ApiError(409, 'source_required', 'Register and link a source before verification');
      if (!['verified', 'cited'].includes(row.source_verification ?? 'pending')) throw new ApiError(409, 'source_not_verified', 'The linked source is not verified or cited');
      workflow = current === 'draft' || current === 'correction_required' || current === 'source_verification_pending' ? 'source_verified' : current;
      approvalKind = row.source_verification === 'verified' && (type === 'quran_text' || type === 'quran_translation') ? 'source_integrity' : (approvalKind ?? 'source_verification');
    } else if (input.action === 'approve') {
      if (current !== 'source_verified' && current !== 'religious_review_pending' && current !== 'editorial_review_pending' && current !== 'correction_required') throw new ApiError(409, 'invalid_state', 'Verify the source before approval');
      if (!row.source_id) throw new ApiError(409, 'source_required', 'A source is required before approval');
      const requested = input.approvalKind ?? approvalKind ?? (required === 'scholarly' ? 'scholarly' : required);
      if (required === 'scholarly' && requested !== 'scholarly') throw new ApiError(409, 'scholarly_review_required', 'This content type requires qualified scholarly approval before publication');
      if (required === 'source_integrity' && requested !== 'source_integrity') throw new ApiError(409, 'source_integrity_required', 'Quran text and translations require source integrity verification');
      if (type === 'quran_text' || type === 'quran_translation') {
        if (row.source_verification !== 'verified') throw new ApiError(409, 'source_not_verified', 'Quran text and translations require a verified source record');
      }
      approvalKind = requested;
      workflow = 'approved';
      scholarlyReview = requested === 'scholarly' ? 'approved' : 'pending';
    } else if (input.action === 'publish') {
      if (workflow !== 'approved' && current !== 'approved') throw new ApiError(409, 'invalid_state', 'Approve the content before publishing');
      const check = canPublish({
        contentType: type, workflowStatus: 'published', approvalKind, sourceId: row.source_id,
        hasCitationOrBody: Boolean(row.body || row.source_reference), correctionRequired: false,
      });
      if (!check.ok) throw new ApiError(409, check.reason, 'The publication gate rejected this content');
      workflow = 'published';
      publication = 'published';
      publishedAt = now;
    } else if (input.action === 'require_correction') {
      workflow = 'correction_required';
      publication = row.publication_status === 'published' ? 'withdrawn' : row.publication_status;
    } else if (input.action === 'archive') {
      workflow = 'archived';
      publication = 'withdrawn';
    } else if (input.action === 'reopen') {
      workflow = 'draft';
      publication = 'withdrawn';
    }
    if (workflow === current && publication === row.publication_status && input.action !== 'approve') {
      throw new ApiError(409, 'invalid_state', `Cannot ${input.action} from ${current}`);
    }
    const reviewStatus = reviewStatusFor(workflow);
    await c.env.DB.batch([
      stmt(c.env, 'UPDATE islamic_content SET workflow_status=?, review_status=?, publication_status=?, approval_kind=?, approval_notes=?, scholarly_review=?, published_at=?, updated_at=? WHERE id=?',
        workflow, reviewStatus, publication, approvalKind, input.notes || row.approval_notes || null, scholarlyReview, publishedAt, now, row.id),
      stmt(c.env, 'INSERT INTO content_reviews (id,content_id,content_version,reviewer_id,status,notes,created_at,reviewer_role,approval_kind) VALUES (?,?,?,?,?,?,?,?,?)',
        uid(), row.id, row.version, c.get('userId'), workflow === 'published' || workflow === 'approved' ? 'approved' : workflow === 'correction_required' ? 'changes_requested' : workflow === 'archived' ? 'rejected' : 'pending', input.notes, now, 'content_reviewer', approvalKind),
      audit(c.env, c.get('userId'), `deen.content.${input.action}`, 'islamic_content', row.id),
    ]);
    const fresh = await first<ContentJoinRow>(c.env, `${CONTENT_SELECT} WHERE i.id=?`, row.id);
    return c.json({ ...mapContentRow(fresh!), published: publication === 'published', scholarlyReview });
  });

  register(app, { method: 'get', path: '/admin/deen/content/:id/reviews', summary: 'Review history for a content item', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const rows = await all<{ id: string; content_version: number; reviewer_id: string | null; status: string; notes: string; reviewer_role: string | null; approval_kind: string | null; created_at: number }>(c.env,
      'SELECT id,content_version,reviewer_id,status,notes,reviewer_role,approval_kind,created_at FROM content_reviews WHERE content_id=? ORDER BY created_at DESC', c.req.param('id')!);
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/admin/deen/content/:id/versions', summary: 'Version history snapshots for rollback', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const rows = await all<{ id: string; version: number; reason: string; created_at: number; created_by: string | null }>(c.env,
      'SELECT id,version,reason,created_at,created_by FROM content_versions WHERE content_id=? ORDER BY version DESC', c.req.param('id')!);
    return c.json({ items: rows });
  });

  register(app, { method: 'post', path: '/admin/deen/content/:id/rollback', summary: 'Restore a previous version as a new draft for re-review', auth: 'admin', body: z.object({ version: z.number().int().positive() }) }, requireUser, permit('content.edit'), async (c) => {
    const { version } = await readBody(c, z.object({ version: z.number().int().positive() }));
    const row = await first<ContentJoinRow>(c.env, 'SELECT * FROM islamic_content WHERE id=?', c.req.param('id')!);
    if (!row) throw notFound();
    const snap = await first<{ snapshot: string }>(c.env, 'SELECT snapshot FROM content_versions WHERE content_id=? AND version=?', row.id, version);
    if (!snap) throw notFound();
    const s = safeJson<Record<string, unknown>>(snap.snapshot, {});
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, 'INSERT OR IGNORE INTO content_versions (id,content_id,version,snapshot,reason,created_by,created_at) VALUES (?,?,?,?,?,?,?)',
        uid(), row.id, row.version, sourceSnapshot(row as unknown as Record<string, unknown>), 'rollback', c.get('userId'), now),
      stmt(c.env,
        `UPDATE islamic_content SET content_type=?, classification=?, title=?, summary=?, body=?, source_id=?, source_reference=?, tags=?, sensitivity=?,
          approval_kind=NULL, version=?, workflow_status='source_verification_pending', review_status='pending', publication_status='draft', published_at=NULL, updated_at=? WHERE id=?`,
        s.contentType, s.classification, s.title, s.summary ?? null, s.body, s.sourceId ?? null, s.sourceReference ?? null, s.tags ?? '[]', s.sensitivity ?? 'religious',
        row.version + 1, now, row.id),
      audit(c.env, c.get('userId'), 'deen.content.rollback', 'islamic_content', row.id),
    ]);
    const fresh = await first<ContentJoinRow>(c.env, `${CONTENT_SELECT} WHERE i.id=?`, row.id);
    return c.json(mapContentRow(fresh!));
  });

  // ---- Reports and corrections ----------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/deen/reports', summary: 'Content reports awaiting review', auth: 'admin' }, requireUser, permit('support.manage'), async (c) => {
    const { limit, cursor } = validate(z.object({ limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.coerce.number().int().min(0).default(0) }), c.req.query());
    const rows = await all<{ id: string; reporter_id: string | null; target_type: string; target_id: string; reason: string; note: string | null; status: string; created_at: number; resolved_at: number | null; resolution_note: string | null }>(c.env,
      'SELECT * FROM content_reports ORDER BY created_at DESC LIMIT ? OFFSET ?', limit, cursor);
    return c.json({ items: rows, nextCursor: rows.length === limit ? String(cursor + limit) : null });
  });

  register(app, { method: 'post', path: '/admin/deen/reports/:id/resolve', summary: 'Resolve a content report and optionally withdraw the content', auth: 'admin', body: z.object({ action: z.enum(['dismiss', 'withdraw']), note: z.string().trim().max(800).default('') }) }, requireUser, permit('support.manage'), async (c) => {
    const input = await readBody(c, z.object({ action: z.enum(['dismiss', 'withdraw']), note: z.string().trim().max(800).default('') }));
    const report = await first<{ id: string; target_type: string; target_id: string }>(c.env, 'SELECT id,target_type,target_id FROM content_reports WHERE id=?', c.req.param('id')!);
    if (!report) throw notFound();
    const now = Date.now();
    const batch = [
      stmt(c.env, "UPDATE content_reports SET status='resolved', resolved_at=?, resolution_note=? WHERE id=?", now, `${input.action}: ${input.note}`.trim(), report.id),
      audit(c.env, c.get('userId'), `deen.report.${input.action}`, 'content_report', report.id),
    ];
    if (input.action === 'withdraw' && report.target_type === 'islamic_content') {
      batch.push(stmt(c.env, "UPDATE islamic_content SET workflow_status='correction_required', publication_status='withdrawn', review_status='changes_requested', updated_at=? WHERE id=?", now, report.target_id));
    }
    await c.env.DB.batch(batch);
    return c.body(null, 204);
  });

  // ---- Learning and activities administration -------------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/deen/learning', summary: 'Learning collections and lessons with review status', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const collections = await all<{ id: string; key: string; title: string; category: string; status: string; review_status: string; lessons: number }>(c.env,
      'SELECT c.id,c.key,c.title,c.category,c.status,c.review_status,(SELECT COUNT(*) FROM deen_learning_lessons l WHERE l.collection_id=c.id) AS lessons FROM deen_learning_collections c ORDER BY c.position');
    const lessons = await all<{ id: string; collection_key: string; position: number; title: string; classification: string; status: string; review_status: string }>(c.env,
      'SELECT l.id,c.key AS collection_key,l.position,l.title,l.classification,l.status,l.review_status FROM deen_learning_lessons l JOIN deen_learning_collections c ON c.id=l.collection_id ORDER BY c.position,l.position LIMIT 200');
    return c.json({ collections, lessons });
  });

  register(app, { method: 'post', path: '/admin/deen/learning/lessons', summary: 'Create a draft learning lesson linked to a collection', auth: 'admin', body: deenLearningAdminSchema }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, deenLearningAdminSchema);
    const now = Date.now();
    let col = await first<{ id: string }>(c.env, 'SELECT id FROM deen_learning_collections WHERE key=?', input.collectionKey);
    const batch = [];
    if (!col) {
      const cid = `lc:${input.collectionKey}`;
      batch.push(stmt(c.env, "INSERT INTO deen_learning_collections (id,key,title,description,category,cover,position,status,review_status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'draft','pending',?,?)",
        cid, input.collectionKey, input.collectionKey.replace(/[-_]/g, ' '), '', 'marriage', 'deen', 99, now, now));
      col = { id: cid };
    }
    const lessonId = `ll:${uid()}`;
    batch.push(stmt(c.env,
      "INSERT INTO deen_learning_lessons (id,collection_id,position,title,summary,body,classification,citations,source_ids,estimated_minutes,status,review_status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,4,'draft','pending',?,?)",
      lessonId, col.id, input.position, input.title, input.summary, input.body, input.classification, JSON.stringify(input.citations), JSON.stringify(['noor-editorial']), now, now));
    batch.push(audit(c.env, c.get('userId'), 'deen.learning.create', 'deen_learning_lesson', lessonId));
    await c.env.DB.batch(batch);
    return c.json({ id: lessonId, collectionId: col.id, status: 'draft', reviewStatus: 'pending' }, 201);
  });

  register(app, { method: 'post', path: '/admin/deen/learning/lessons/:id/review', summary: 'Approve/publish, unpublish or reject a learning lesson', auth: 'admin', body: z.object({ action: z.enum(['publish', 'unpublish', 'reject']), notes: z.string().trim().max(1200).default(''), qualifiedReview: z.boolean().default(false) }) }, requireUser, permit('content.review'), async (c) => {
    const input = await readBody(c, z.object({ action: z.enum(['publish', 'unpublish', 'reject']), notes: z.string().trim().max(1200).default(''), qualifiedReview: z.boolean().default(false) }));
    const row = await first<{ id: string; collection_id: string; classification: string }>(c.env, 'SELECT id,collection_id,classification FROM deen_learning_lessons WHERE id=?', c.req.param('id')!);
    if (!row) throw notFound();
    if (input.action === 'publish' && row.classification === 'scholarly' && !input.qualifiedReview) {
      throw new ApiError(409, 'scholarly_review_required', 'Scholarly-classified lessons require explicit qualified review before publication');
    }
    const now = Date.now();
    const status = input.action === 'publish' ? 'published' : 'draft';
    const review = input.action === 'reject' ? 'rejected' : input.action === 'publish' ? (row.classification === 'scholarly' ? 'scholarly_approved' : 'editorial_approved') : 'pending';
    await c.env.DB.batch([
      stmt(c.env, 'UPDATE deen_learning_lessons SET status=?, review_status=?, updated_at=? WHERE id=?', status, review, now, row.id),
      stmt(c.env, "UPDATE deen_learning_collections SET status='published', updated_at=? WHERE id=? AND status='draft' AND EXISTS (SELECT 1 FROM deen_learning_lessons l WHERE l.collection_id=? AND l.status='published')", now, row.collection_id, row.collection_id),
      audit(c.env, c.get('userId'), `deen.learning.${input.action}`, 'deen_learning_lesson', row.id),
    ]);
    return c.json({ id: row.id, status, reviewStatus: review });
  });

  register(app, { method: 'get', path: '/admin/deen/activities', summary: 'Activity definitions including draft Sunnah-labelled items', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const rows = await all(c.env, 'SELECT * FROM deen_activity_definitions ORDER BY position');
    return c.json({ items: rows });
  });

  register(app, { method: 'post', path: '/admin/deen/activities/:key/review', summary: 'Publish, unpublish or reject an activity (Sunnah requires explicit qualified review)', auth: 'admin', body: z.object({ action: z.enum(['publish', 'unpublish', 'reject']), notes: z.string().trim().max(1200).default(''), qualifiedReview: z.boolean().default(false) }) }, requireUser, permit('content.review'), async (c) => {
    const input = await readBody(c, z.object({ action: z.enum(['publish', 'unpublish', 'reject']), notes: z.string().trim().max(1200).default(''), qualifiedReview: z.boolean().default(false) }));
    const row = await first<{ key: string; classification: string; source: string | null }>(c.env, 'SELECT key,classification,source FROM deen_activity_definitions WHERE key=?', c.req.param('key')!);
    if (!row) throw notFound();
    if (input.action === 'publish' && row.classification === 'sunnah') {
      if (!row.source || /pending/i.test(row.source) || !input.qualifiedReview) throw new ApiError(409, 'scholarly_review_required', 'Sunnah-labelled activities require a verified citation and explicit qualified review before publication');
    }
    if (input.action === 'publish' && !row.source && row.classification === 'sunnah') throw new ApiError(409, 'source_required', 'A verified source is required');
    const status = input.action === 'publish' ? 'published' : input.action === 'reject' ? 'archived' : 'draft';
    const review = input.action === 'publish' ? (row.classification === 'sunnah' ? 'scholarly_approved' : 'editorial_approved') : input.action === 'reject' ? 'rejected' : 'pending';
    await run(c.env, 'UPDATE deen_activity_definitions SET status=?, review_status=? WHERE key=?', status, review, row.key);
    await audit(c.env, c.get('userId'), `deen.activity.${input.action}`, 'deen_activity_definition', row.key).run();
    return c.json({ key: row.key, status, reviewStatus: review });
  });

  // ---- Quran editions, reciters and licensing metadata ----------------------------------------------------------
  register(app, { method: 'get', path: '/admin/deen/quran', summary: 'Quran editions, checksums, licensing and reciter metadata', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const editions = await all<{ key: string; title: string; language: string; language_name: string; version: string; sha256: string; bytes: number; license: string; source_url: string | null; status: string }>(c.env,
      'SELECT key,title,language,language_name,version,sha256,bytes,license,source_url,status FROM quran_translation_editions ORDER BY key');
    const reciters = await all<{ id: number; name: string; style: string | null; license: string; source_url: string | null; status: string }>(c.env,
      'SELECT id,name,style,license,source_url,status FROM quran_reciters ORDER BY position,id');
    const meta = await all<{ key: string; value: string }>(c.env, "SELECT key,value FROM quran_metadata WHERE key IN ('uthmani_sha256','metadata_sha256','tanzil_version','surah_count','ayah_count')");
    const counts = await first<{ surahs: number; ayahs: number; translations: number }>(c.env, 'SELECT (SELECT COUNT(*) FROM quran_surahs) AS surahs, (SELECT COUNT(*) FROM quran_ayahs) AS ayahs, (SELECT COUNT(*) FROM quran_ayah_translations) AS translations');
    return c.json({ editions, reciters, metadata: Object.fromEntries(meta.map((m) => [m.key, m.value])), counts, audioNotice: 'Audio playback requires Quran Foundation credentials; metadata only is stored here.' });
  });

  register(app, { method: 'patch', path: '/admin/deen/quran/editions/:key', summary: 'Change translation edition publication status', auth: 'admin', body: z.object({ status: z.enum(['draft', 'published', 'archived']) }) }, requireUser, permit('catalog.manage'), async (c) => {
    const { status } = await readBody(c, z.object({ status: z.enum(['draft', 'published', 'archived']) }));
    const res = await run(c.env, 'UPDATE quran_translation_editions SET status=? WHERE key=?', status, c.req.param('key')!);
    if (!res.meta.changes) throw notFound();
    await audit(c.env, c.get('userId'), 'deen.quran.edition_status', 'quran_translation_edition', c.req.param('key')!).run();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/admin/deen/quran/reciters', summary: 'Register a licensed reciter', auth: 'admin', body: z.object({ id: z.number().int().positive(), name: z.string().trim().min(1).max(120), style: z.string().trim().max(60).nullable().optional(), license: z.string().trim().min(1).max(240), sourceUrl: z.string().url().max(300).nullable().optional(), providerId: z.string().trim().min(1).max(60), status: z.enum(['draft', 'published', 'unavailable', 'archived']).default('draft') }) }, requireUser, permit('catalog.manage'), async (c) => {
    const input = await readBody(c, z.object({ id: z.number().int().positive(), name: z.string().trim().min(1).max(120), style: z.string().trim().max(60).nullable().optional(), license: z.string().trim().min(1).max(240), sourceUrl: z.string().url().max(300).nullable().optional(), providerId: z.string().trim().min(1).max(60), status: z.enum(['draft', 'published', 'unavailable', 'archived']).default('draft') }));
    await run(c.env, 'INSERT INTO quran_reciters (id,name,style,license,source_url,provider_id,status) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, style=excluded.style, license=excluded.license, source_url=excluded.source_url, provider_id=excluded.provider_id, status=excluded.status',
      input.id, input.name, input.style ?? null, input.license, input.sourceUrl ?? null, input.providerId, input.status);
    await audit(c.env, c.get('userId'), 'deen.quran.reciter', 'quran_reciter', String(input.id)).run();
    return c.json({ id: input.id, status: input.status }, 201);
  });

  // ---- Seasonal home assets and artwork registry ----------------------------------------------------------------
  register(app, { method: 'get', path: '/admin/deen/home', summary: 'Seasonal home themes, decorations and artwork usage', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const themes = await all(c.env, 'SELECT * FROM home_seasonal_themes ORDER BY position');
    const items = await all(c.env, 'SELECT * FROM home_seasonal_items ORDER BY theme_key, position');
    return c.json({
      themes, items,
      artwork: {
        status: 'Original vector illustrations and existing NOOR Together artwork bundles are used. No AI-generated Arabic calligraphy is used as verified religious text. Seasonal decorative assets are catalogued in home_seasonal_items. Missing production artwork is documented in ISLAMIC_ARTWORK_GUIDE.md.',
        source: 'noor-artwork',
      },
    });
  });

  register(app, { method: 'patch', path: '/admin/deen/home/themes/:key', summary: 'Publish or retire a seasonal home theme', auth: 'admin', body: z.object({ status: z.enum(['draft', 'published', 'archived']) }) }, requireUser, permit('catalog.manage'), async (c) => {
    const { status } = await readBody(c, z.object({ status: z.enum(['draft', 'published', 'archived']) }));
    const res = await run(c.env, 'UPDATE home_seasonal_themes SET status=? WHERE key=?', status, c.req.param('key')!);
    if (!res.meta.changes) throw notFound();
    await audit(c.env, c.get('userId'), 'deen.home.theme_status', 'home_seasonal_theme', c.req.param('key')!).run();
    return c.body(null, 204);
  });

  // ---- Phase 6.1 Islamic Content Studio -------------------------------------------------------------------------
  async function saveStudioVersion(env: Env, entityType: string, entityKey: string, snapshot: unknown, userId: string, reason = 'edit') {
    const max = await first<{ version: number | null }>(env, 'SELECT MAX(version) AS version FROM deen_studio_versions WHERE entity_type=? AND entity_key=?', entityType, entityKey);
    const version = (max?.version ?? 0) + 1;
    await run(env, 'INSERT INTO deen_studio_versions (id,entity_type,entity_key,version,snapshot,reason,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)',
      uid(), entityType, entityKey, version, JSON.stringify(snapshot), reason, userId, Date.now());
    return version;
  }
  register(app, { method: 'get', path: '/admin/deen/studio/registries', summary: 'Content studio registries: journey, discovery, stationery, environments, reflection cards and session templates (never private user records)', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const [journey, discovery, stationery, reflectionCards, sessionTemplates, immersion] = await Promise.all([
      all(c.env, 'SELECT * FROM deen_ramadan_journey_days ORDER BY ramadan_day'),
      all(c.env, 'SELECT id,category,kind,title,summary,status,review_status,position,updated_at FROM deen_discovery_cards ORDER BY position,id'),
      all(c.env, 'SELECT * FROM deen_dua_letter_stationery ORDER BY position,key'),
      all(c.env, 'SELECT id,title,surah,ayah_from,ayah_to,translation_key,context_note,prompt,style_key,status,review_status,position FROM deen_reflection_cards ORDER BY position,id'),
      all(c.env, "SELECT key,title,description,session_kind,duration_minutes,steps,season,review_status,status,position FROM deen_session_templates ORDER BY position,key"),
      all(c.env, "SELECT key,name,description,art_key,ambient,status,position FROM deen_immersion_environments ORDER BY position,key"),
    ]);
    return c.json({
      journey, discovery, stationery, environments: immersion, reflectionCards, sessionTemplates,
      notice: 'Administrators can manage published religious/editorial content and decorative metadata here. Private worship journals, Dua Letters, Dua Garden markers, Spiritual Journey entries and personal duas are never exposed.',
    });
  });

  register(app, { method: 'get', path: '/admin/deen/journey', summary: 'All Ramadan Journey days with review and publication status', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const items = await all(c.env, 'SELECT * FROM deen_ramadan_journey_days ORDER BY ramadan_day');
    return c.json({ items });
  });

  register(app, { method: 'put', path: '/admin/deen/journey/:day', summary: 'Create or edit a Ramadan Journey day (review gate applies before publication)', auth: 'admin', body: deenJourneyDayAdminSchema }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, deenJourneyDayAdminSchema);
    const day = Number(c.req.param('day'));
    if (day !== input.ramadanDay || day < 1 || day > 30) throw new ApiError(400, 'validation_failed', 'Day must match the path and be 1–30');
    if (input.quranTo < input.quranFrom) throw new ApiError(400, 'validation_failed', 'quranTo must be at least quranFrom');
    const surah = await first<{ ayah_count: number }>(c.env, 'SELECT ayah_count FROM quran_surahs WHERE number=?', input.quranSurah);
    if (!surah || input.quranFrom < 1 || input.quranTo > surah.ayah_count) throw new ApiError(400, 'validation_failed', 'Quran reference is outside the verified surah');
    if (input.duaContentId) {
      const id = input.duaContentId.startsWith('dua:') ? input.duaContentId : `dua:${input.duaContentId}`;
      const dua = await first(c.env, "SELECT 1 AS ok FROM islamic_content WHERE id=? AND content_type IN ('dua','dhikr') AND publication_status='published'", id);
      if (!dua) throw new ApiError(400, 'validation_failed', 'Sourced dua must be a published, cited supplication');
    }
    const existing = await first<{ slug: string; content_status: string; review_status: string }>(c.env, 'SELECT slug,content_status,review_status FROM deen_ramadan_journey_days WHERE ramadan_day=?', day);
    const now = Date.now();
    const contentStatus = input.contentStatus ?? existing?.content_status ?? 'draft';
    const reviewStatus = input.reviewStatus ?? existing?.review_status ?? 'draft';
    if (contentStatus === 'published' && !['editorial_approved', 'scholarly_approved'].includes(reviewStatus)) {
      throw new ApiError(409, 'review_required', 'A journey day requires editorial or qualified scholarly approval before publication');
    }
    const duaId = input.duaContentId ? (input.duaContentId.startsWith('dua:') ? input.duaContentId : `dua:${input.duaContentId}`) : null;
    await run(c.env,
      `INSERT INTO deen_ramadan_journey_days (ramadan_day,slug,title,theme,environment_key,quran_surah,quran_from,quran_to,dua_content_id,reflection_title,reflection_body,reflection_attribution,activity_title,activity_body,journal_prompt,review_status,content_status,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'Original NOOR editorial reflection — not a tafsir or religious ruling.',?,?,?,?,?,?)
       ON CONFLICT(ramadan_day) DO UPDATE SET title=excluded.title, theme=excluded.theme, environment_key=excluded.environment_key, quran_surah=excluded.quran_surah,
         quran_from=excluded.quran_from, quran_to=excluded.quran_to, dua_content_id=excluded.dua_content_id, reflection_title=excluded.reflection_title,
         reflection_body=excluded.reflection_body, activity_title=excluded.activity_title, activity_body=excluded.activity_body, journal_prompt=excluded.journal_prompt,
         review_status=excluded.review_status, content_status=excluded.content_status, updated_at=excluded.updated_at`,
      day, existing?.slug ?? `journey-${day}`, input.title, input.theme, input.environmentKey, input.quranSurah, input.quranFrom, input.quranTo, duaId,
      input.reflectionTitle, input.reflectionBody, input.activityTitle, input.activityBody, input.journalPrompt, reviewStatus, contentStatus, now);
    const fresh = await first(c.env, 'SELECT * FROM deen_ramadan_journey_days WHERE ramadan_day=?', day);
    const version = await saveStudioVersion(c.env, 'ramadan_journey_day', String(day), fresh, c.get('userId'));
    await audit(c.env, c.get('userId'), 'deen.studio.journey.save', 'deen_ramadan_journey_day', String(day)).run();
    return c.json({ item: fresh, version });
  });

  register(app, { method: 'get', path: '/admin/deen/journey/:day/versions', summary: 'Version history for a Ramadan Journey day', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const rows = await all<{ id: string; version: number; reason: string; created_by: string | null; created_at: number; snapshot: string }>(c.env,
      "SELECT id,version,reason,created_by,created_at,snapshot FROM deen_studio_versions WHERE entity_type='ramadan_journey_day' AND entity_key=? ORDER BY version DESC", c.req.param('day')!);
    return c.json({ items: rows.map((r) => ({ ...r, snapshot: safeJson<Record<string, unknown>>(r.snapshot, {}) })) });
  });

  register(app, { method: 'post', path: '/admin/deen/journey/:day/rollback', summary: 'Restore a previous Ramadan Journey day version as a draft for re-review', auth: 'admin', body: z.object({ version: z.number().int().positive() }) }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, z.object({ version: z.number().int().positive() }));
    const day = c.req.param('day')!;
    const snap = await first<{ snapshot: string }>(c.env, "SELECT snapshot FROM deen_studio_versions WHERE entity_type='ramadan_journey_day' AND entity_key=? AND version=?", day, input.version);
    if (!snap) throw notFound();
    const s = safeJson<Record<string, unknown>>(snap.snapshot, {});
    const now = Date.now();
    await run(c.env,
      `UPDATE deen_ramadan_journey_days SET title=?, theme=?, environment_key=?, quran_surah=?, quran_from=?, quran_to=?, dua_content_id=?, reflection_title=?, reflection_body=?,
       activity_title=?, activity_body=?, journal_prompt=?, review_status='draft', content_status='draft', updated_at=? WHERE ramadan_day=?`,
      (s.title as string) ?? '', (s.theme as string) ?? '', (s.environment_key as string) ?? 'crescent-courtyard', Number(s.quran_surah) || 1,
      Number(s.quran_from) || 1, Number(s.quran_to) || 1, (s.dua_content_id as string | null) ?? null, (s.reflection_title as string) ?? '',
      (s.reflection_body as string) ?? '', (s.activity_title as string) ?? '', (s.activity_body as string) ?? '', (s.journal_prompt as string) ?? '', now, Number(day));
    const fresh = await first(c.env, 'SELECT * FROM deen_ramadan_journey_days WHERE ramadan_day=?', Number(day));
    await saveStudioVersion(c.env, 'ramadan_journey_day', day, fresh, c.get('userId'), `rollback:v${input.version}`);
    await audit(c.env, c.get('userId'), 'deen.studio.journey.rollback', 'deen_ramadan_journey_day', day).run();
    return c.json({ item: fresh, restoredFrom: input.version, status: 'draft', reviewStatus: 'draft' });
  });

  register(app, { method: 'get', path: '/admin/deen/discovery', summary: 'All Islamic Discovery cards with review metadata', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const items = await all(c.env, 'SELECT * FROM deen_discovery_cards ORDER BY position,id');
    return c.json({ items });
  });

  register(app, { method: 'put', path: '/admin/deen/discovery/:id', summary: 'Create or edit an Islamic Discovery card with source note and review gate', auth: 'admin', body: deenDiscoveryAdminSchema }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, deenDiscoveryAdminSchema);
    const id = c.req.param('id')!;
    if (id !== input.id) throw new ApiError(400, 'validation_failed', 'Card id must match the path');
    const existing = await first<{ status: string; review_status: string; position: number; created_at: number }>(c.env, 'SELECT status,review_status,position,created_at FROM deen_discovery_cards WHERE id=?', id);
    const status = input.status ?? existing?.status ?? 'draft';
    const reviewStatus = input.reviewStatus ?? existing?.review_status ?? 'draft';
    if (status === 'published' && !['editorial_approved', 'scholarly_approved'].includes(reviewStatus)) {
      throw new ApiError(409, 'review_required', 'A discovery card requires editorial or qualified scholarly approval before publication');
    }
    const now = Date.now();
    const position = existing?.position ?? ((await first<{ max: number | null }>(c.env, 'SELECT MAX(position) AS max FROM deen_discovery_cards'))?.max ?? -1) + 1;
    const payload = JSON.stringify(input.payload);
    await run(c.env,
      `INSERT INTO deen_discovery_cards (id,category,kind,title,summary,body,payload,art_key,source_note,review_status,status,position,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET category=excluded.category, kind=excluded.kind, title=excluded.title, summary=excluded.summary, body=excluded.body,
         payload=excluded.payload, art_key=excluded.art_key, source_note=excluded.source_note, review_status=excluded.review_status, status=excluded.status, updated_at=excluded.updated_at`,
      id, input.category, input.kind, input.title, input.summary, input.body, payload, input.artKey, input.sourceNote, reviewStatus, status, position, existing?.created_at ?? now, now);
    if (status === 'published' && input.category === 'marriage_family' && reviewStatus === 'editorial_approved' && !existing) {
      // Editorial marriage/family content is permitted only when clearly labelled not a ruling; source note is required by schema.
      await audit(c.env, c.get('userId'), 'deen.studio.discovery.editorial_publish', 'deen_discovery_card', id).run();
    }
    const fresh = await first(c.env, 'SELECT * FROM deen_discovery_cards WHERE id=?', id);
    const version = await saveStudioVersion(c.env, 'discovery_card', id, fresh, c.get('userId'));
    await audit(c.env, c.get('userId'), 'deen.studio.discovery.save', 'deen_discovery_card', id).run();
    return c.json({ item: fresh, version });
  });

  register(app, { method: 'get', path: '/admin/deen/discovery/:id/versions', summary: 'Version history for an Islamic Discovery card', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const rows = await all<{ id: string; version: number; reason: string; created_by: string | null; created_at: number; snapshot: string }>(c.env,
      "SELECT id,version,reason,created_by,created_at,snapshot FROM deen_studio_versions WHERE entity_type='discovery_card' AND entity_key=? ORDER BY version DESC", c.req.param('id')!);
    return c.json({ items: rows.map((r) => ({ ...r, snapshot: safeJson<Record<string, unknown>>(r.snapshot, {}) })) });
  });

  register(app, { method: 'post', path: '/admin/deen/discovery/:id/rollback', summary: 'Restore a previous Discovery card version as a draft for re-review', auth: 'admin', body: z.object({ version: z.number().int().positive() }) }, requireUser, permit('content.edit'), async (c) => {
    const input = await readBody(c, z.object({ version: z.number().int().positive() }));
    const id = c.req.param('id')!;
    const snap = await first<{ snapshot: string }>(c.env, "SELECT snapshot FROM deen_studio_versions WHERE entity_type='discovery_card' AND entity_key=? AND version=?", id, input.version);
    if (!snap) throw notFound();
    const s = safeJson<Record<string, unknown>>(snap.snapshot, {});
    await run(c.env,
      "UPDATE deen_discovery_cards SET category=?, kind=?, title=?, summary=?, body=?, payload=?, art_key=?, source_note=?, review_status='draft', status='draft', updated_at=? WHERE id=?",
      (s.category as string) ?? 'quran', (s.kind as string) ?? 'card', (s.title as string) ?? '', (s.summary as string) ?? '', (s.body as string) ?? '',
      (s.payload as string) ?? '{}', (s.art_key as string) ?? 'arch', (s.source_note as string) ?? 'Source note requires review.', Date.now(), id);
    const fresh = await first(c.env, 'SELECT * FROM deen_discovery_cards WHERE id=?', id);
    await saveStudioVersion(c.env, 'discovery_card', id, fresh, c.get('userId'), `rollback:v${input.version}`);
    await audit(c.env, c.get('userId'), 'deen.studio.discovery.rollback', 'deen_discovery_card', id).run();
    return c.json({ item: fresh, restoredFrom: input.version, status: 'draft', reviewStatus: 'draft' });
  });

  register(app, { method: 'patch', path: '/admin/deen/studio/reflection-cards/:id', summary: 'Edit or review a Quran reflection card (verified Quran text itself is never editable)', auth: 'admin', body: z.object({ status: z.enum(['draft', 'published', 'archived']).optional(), reviewStatus: z.enum(['draft', 'editorial_approved', 'scholarly_approved', 'correction_required']).optional(), contextNote: z.string().trim().min(1).max(800).optional(), prompt: z.string().trim().max(300).nullable().optional(), note: z.string().trim().max(800).default('') }) }, requireUser, permit('content.review'), async (c) => {
    const input = await readBody(c, z.object({ status: z.enum(['draft', 'published', 'archived']).optional(), reviewStatus: z.enum(['draft', 'editorial_approved', 'scholarly_approved', 'correction_required']).optional(), contextNote: z.string().trim().min(1).max(800).optional(), prompt: z.string().trim().max(300).nullable().optional(), note: z.string().trim().max(800).default('') }));
    const row = await first<{ id: string; status: string; review_status: string; context_note: string; prompt: string | null }>(c.env, 'SELECT id,status,review_status,context_note,prompt FROM deen_reflection_cards WHERE id=?', c.req.param('id')!);
    if (!row) throw notFound();
    const status = input.status ?? row.status;
    const reviewStatus = input.reviewStatus ?? row.review_status;
    if (status === 'published' && !['editorial_approved', 'scholarly_approved'].includes(reviewStatus)) throw new ApiError(409, 'review_required', 'Reflection card requires editorial or scholarly approval before publication');
    await run(c.env, 'UPDATE deen_reflection_cards SET context_note=?, prompt=?, status=?, review_status=?, updated_at=? WHERE id=?',
      input.contextNote ?? row.context_note, input.prompt === undefined ? row.prompt : input.prompt, status, reviewStatus, Date.now(), row.id);
    const fresh = await first(c.env, 'SELECT * FROM deen_reflection_cards WHERE id=?', row.id);
    await saveStudioVersion(c.env, 'reflection_card', row.id, fresh, c.get('userId'));
    await audit(c.env, c.get('userId'), 'deen.studio.reflection_card.update', 'deen_reflection_card', row.id).run();
    return c.json({ item: fresh });
  });

  register(app, { method: 'patch', path: '/admin/deen/studio/stationery/:key', summary: 'Publish, draft or archive a Dua Letter stationery design', auth: 'admin', body: deenContentStatusAdminSchema }, requireUser, permit('catalog.manage'), async (c) => {
    const input = await readBody(c, deenContentStatusAdminSchema);
    const status = input.status ?? 'draft';
    const res = await run(c.env, 'UPDATE deen_dua_letter_stationery SET status=? WHERE key=?', status, c.req.param('key')!);
    if (!res.meta.changes) throw notFound();
    await audit(c.env, c.get('userId'), 'deen.studio.stationery.status', 'deen_dua_letter_stationery', c.req.param('key')!).run();
    return c.json({ key: c.req.param('key'), status });
  });

  register(app, { method: 'patch', path: '/admin/deen/studio/environments/:key', summary: 'Publish, draft or archive a Quran Immersion environment', auth: 'admin', body: deenContentStatusAdminSchema }, requireUser, permit('catalog.manage'), async (c) => {
    const input = await readBody(c, deenContentStatusAdminSchema);
    const status = input.status ?? 'draft';
    const res = await run(c.env, 'UPDATE deen_immersion_environments SET status=? WHERE key=?', status, c.req.param('key')!);
    if (!res.meta.changes) throw notFound();
    await audit(c.env, c.get('userId'), 'deen.studio.environment.status', 'deen_immersion_environment', c.req.param('key')!).run();
    return c.json({ key: c.req.param('key'), status });
  });

  register(app, { method: 'patch', path: '/admin/deen/studio/session-templates/:key', summary: 'Review or publish a Ramadan Together session template', auth: 'admin', body: deenContentStatusAdminSchema }, requireUser, permit('content.review'), async (c) => {
    const input = await readBody(c, deenContentStatusAdminSchema);
    const row = await first<{ key: string; status: string; review_status: string }>(c.env, 'SELECT key,status,review_status FROM deen_session_templates WHERE key=?', c.req.param('key')!);
    if (!row) throw notFound();
    const status = input.status ?? row.status;
    const review = input.reviewStatus ?? row.review_status;
    if (status === 'published' && !['editorial_approved', 'scholarly_approved'].includes(review)) throw new ApiError(409, 'review_required', 'Session template requires approval before publication');
    await run(c.env, 'UPDATE deen_session_templates SET status=?, review_status=? WHERE key=?', status, review, row.key);
    await audit(c.env, c.get('userId'), 'deen.studio.session_template.status', 'deen_session_template', row.key).run();
    return c.json({ key: row.key, status, reviewStatus: review });
  });
}

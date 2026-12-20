/** Important documents, family organizer, Decision Together and Weekly/Monthly Life Review. */
import {
  lifeDecisionCreateSchema, lifeDecisionCriterionSchema, lifeDecisionFinalizeSchema, lifeDecisionOptionSchema, lifeDecisionRespondSchema,
  lifeDecisionUpdateSchema, lifeFamilyContactSchema, lifeFamilyGiftSchema, lifeFamilyOccasionSchema, lifeFamilyPlanItemSchema, lifeFamilyPlanSchema,
  lifeFamilyVisitSchema, lifeReviewCompleteSchema, lifeReviewCreateSchema, lifeReviewItemSchema, lifeReviewItemUpdateSchema, lifeReviewUpdateSchema,
  lifeVaultDocumentCreateSchema, lifeVaultDocumentUpdateSchema, lifeVaultShareSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { addActivity, ensureDefaultShoppingList, parseJson, todayFor } from '../lib/life';
import { dayRangeUtc, visibleEventsForUser } from '../lib/life-calendar';
import { register } from '../lib/router';
import { addDaysIso } from '@noor-together/life';

const HIGH_RISK_DOC_CATEGORIES = new Set(['travel_document', 'marriage_certificate', 'property']);
const VAULT_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

async function loadDocument(env: Env, id: string, coupleId: string, userId: string) {
  const row = await first<Record<string, unknown>>(env, "SELECT * FROM vault_documents WHERE id=? AND couple_id=? AND deleted_at IS NULL AND status<>'deleted'", id, coupleId);
  if (!row || (row.visibility === 'private' && row.owner_id !== userId)) throw notFound();
  return row;
}

function documentDto(row: Record<string, unknown>, userId: string) {
  return {
    id: row.id, title: row.title, category: row.category, description: row.description, mediaId: row.media_id,
    fileName: row.file_name, mime: row.mime, sizeBytes: row.size_bytes, expiresOn: row.expires_on,
    renewalReminderEnabled: Boolean(row.renewal_reminder_enabled), renewalReminderDays: row.renewal_reminder_days,
    visibility: row.visibility, status: row.status, mine: row.owner_id === userId, version: row.version,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

interface DecisionRow {
  id: string; couple_id: string; title: string; description: string | null; category: string; status: string; voting_mode: string;
  final_option_id: string | null; final_notes: string | null; created_by: string | null; decided_at: number | null;
  deleted_at: number | null; created_at: number; updated_at: number; version: number;
}

async function loadDecision(env: Env, id: string, coupleId: string) {
  const row = await first<DecisionRow>(env, 'SELECT * FROM shared_decisions WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row) throw notFound();
  return row;
}

async function decisionDto(env: Env, decision: DecisionRow, userId: string, partnerId: string | null) {
  const members = await all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active'", decision.couple_id);
  const memberIds = members.map((m) => m.user_id);
  const [options, criteria, responses, comments] = await Promise.all([
    all<Record<string, unknown>>(env, 'SELECT * FROM decision_options WHERE decision_id=? ORDER BY position, created_at', decision.id),
    all<Record<string, unknown>>(env, 'SELECT * FROM decision_criteria WHERE decision_id=? ORDER BY position, created_at', decision.id),
    all<{ id: string; user_id: string; option_id: string | null; scores: string; preference_note: string | null }>(env, 'SELECT id,user_id,option_id,scores,preference_note FROM decision_responses WHERE decision_id=?', decision.id),
    all<{ id: string; author_id: string; body: string; created_at: number }>(env, 'SELECT id,author_id,body,created_at FROM decision_comments WHERE decision_id=? ORDER BY created_at LIMIT 200', decision.id),
  ]);
  const mine = responses.find((r) => r.user_id === userId) ?? null;
  const bothResponded = memberIds.length > 0 && memberIds.every((id) => responses.some((r) => r.user_id === id));
  const revealed = decision.status === 'revealed' || decision.status === 'decided' || decision.status === 'archived' || decision.voting_mode === 'open' || bothResponded;
  const visibleResponses = revealed ? responses : responses.filter((r) => r.user_id === userId);
  // Weighted comparison matrix is only shown after responses are revealed (never to expose private voting early).
  let weightedScores: Record<string, number> | null = null;
  if (revealed && criteria.length && options.length && responses.length) {
    weightedScores = {};
    for (const opt of options) {
      let total = 0;
      for (const criterion of criteria) {
        const key = String(criterion.id);
        const weight = Number(criterion.weight ?? 1);
        const values = responses.map((r) => parseJson<Record<string, number>>(r.scores, {})[key]).filter((v): v is number => typeof v === 'number');
        if (values.length) total += (values.reduce((a, b) => a + b, 0) / values.length) * weight;
      }
      weightedScores[String(opt.id)] = Math.round(total * 100) / 100;
    }
  }
  return {
    id: decision.id, title: decision.title, description: decision.description, category: decision.category, status: decision.status,
    votingMode: decision.voting_mode, finalOptionId: decision.final_option_id, finalNotes: decision.final_notes,
    options: options.map((o) => ({ id: o.id, title: o.title, description: o.description, link: o.link, photoMediaId: o.photo_media_id, estimatedCostMinor: o.estimated_cost_minor, currency: o.currency, advantages: o.advantages, disadvantages: o.disadvantages, position: o.position })),
    criteria: criteria.map((c) => ({ id: c.id, name: c.name, weight: c.weight, position: c.position })),
    responses: visibleResponses.map((r) => ({ userId: r.user_id, optionId: r.option_id, scores: parseJson<Record<string, number>>(r.scores, {}), preferenceNote: r.preference_note, revealed })),
    myResponse: mine ? { optionId: mine.option_id, scores: parseJson<Record<string, number>>(mine.scores, {}), preferenceNote: mine.preference_note } : null,
    bothResponded, weightedScores,
    partnerResponded: Boolean(partnerId && responses.some((r) => r.user_id === partnerId && r.user_id !== userId)),
    comments: comments.map((c) => ({ id: c.id, authorId: c.author_id, body: c.body, createdAt: c.created_at })),
    version: decision.version, createdAt: decision.created_at, updatedAt: decision.updated_at,
  };
}

async function reviewSummary(env: Env, coupleId: string, userId: string, partnerId: string | null, periodStart: string, periodEnd: string, kind: 'weekly' | 'monthly') {
  const { date: today } = await todayFor(env, userId);
  void today;
  const startRange = dayRangeUtc(periodStart, 'UTC');
  const endDay = addDaysIso(periodEnd, 1);
  const endRange = dayRangeUtc(endDay, 'UTC');
  const events = await visibleEventsForUser(env, coupleId, userId, partnerId, startRange.from, endRange.from);
  const sharedEvents = events.filter((e) => !e.masked && e.visibility === 'shared').slice(0, 30).map((e) => ({ id: e.id, title: e.title, startAt: e.occurrenceStart ?? e.startAt, allDay: e.allDay, category: e.category }));
  const responsibilities = await all<{ title: string; category: string; next_due_date: string | null }>(env, "SELECT title,category,next_due_date FROM household_responsibilities WHERE couple_id=? AND deleted_at IS NULL AND status='active' ORDER BY COALESCE(next_due_date,'9999-12-31') LIMIT 30", coupleId);
  const meals = await all<{ day: string; meal: string; title: string; servings: number }>(env, "SELECT day,meal,title,servings FROM meal_plan_entries WHERE couple_id=? AND day>=? AND day<=? AND visibility='shared' ORDER BY day, meal LIMIT 60", coupleId, periodStart, periodEnd);
  const list = await ensureDefaultShoppingList(env, coupleId);
  const shopping = await all<{ name: string; category: string; quantity: number | null; unit: string | null }>(env, 'SELECT name,category,quantity,unit FROM shopping_list_items WHERE list_id=? AND couple_id=? AND checked=0 AND deleted_at IS NULL ORDER BY category, position LIMIT 40', list.id, coupleId);
  const budgets = await all<{ name: string; period_start: string; period_end: string; currency: string }>(env, "SELECT name,period_start,period_end,currency FROM budgets WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' ORDER BY period_start DESC LIMIT 10", coupleId);
  const bills = await all<{ title: string; amount_minor: number; currency: string; next_due_date: string }>(env, "SELECT title,amount_minor,currency,next_due_date FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active' AND next_due_date<=? ORDER BY next_due_date LIMIT 20", coupleId, addDaysIso(periodEnd, 14));
  const goals = await all<{ id: string; title: string; horizon: string; progress: number; target_date: string | null }>(env, "SELECT id,title,horizon,progress,target_date FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND kind<>'savings' AND visibility='shared' AND status='active' ORDER BY sort_order LIMIT 20", coupleId);
  const dates = await all<{ id: string; title: string; status: string; planned_for: string | null }>(env, "SELECT cdi.id,di.title,cdi.status,cdi.planned_for FROM couple_date_ideas cdi JOIN date_ideas di ON di.id=cdi.idea_id WHERE cdi.couple_id=? AND cdi.status IN ('accepted','planned','suggested') ORDER BY COALESCE(cdi.planned_for,'9999-12-31') LIMIT 10", coupleId);
  let memories: Array<{ id: string; title: string; happenedOn: string }> = [];
  if (kind === 'monthly') {
    const rows = await all<{ id: string; title: string; happened_on: string }>(env, "SELECT id,title,happened_on FROM memories WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND visibility='shared' AND happened_on>=? AND happened_on<=? ORDER BY happened_on DESC LIMIT 8", coupleId, periodStart, periodEnd);
    memories = rows.map((r) => ({ id: r.id, title: r.title, happenedOn: r.happened_on }));
  }
  return {
    generatedAt: Date.now(), periodStart, periodEnd, kind,
    events: sharedEvents, responsibilities: responsibilities.map((r) => ({ title: r.title, category: r.category, nextDueDate: r.next_due_date })),
    meals: meals.map((m) => ({ day: m.day, meal: m.meal, title: m.title, servings: m.servings })),
    shopping: { listId: list.id, listName: list.name, items: shopping },
    sharedExpenses: { budgets, upcomingSharedBills: bills.map((b) => ({ title: b.title, amountMinor: b.amount_minor, currency: b.currency, nextDueDate: b.next_due_date })), notice: 'Only shared budgets and shared recurring bills are included. Private financial records are never shown.' },
    goals, dates, memories,
    privacy: 'Weekly and monthly summaries include only authorized shared records. Personal calendar events, private finances and private documents are excluded.',
  };
}

export function lifeCollabRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Important documents ------ */
  register(app, { method: 'get', path: '/life/documents', summary: 'Document metadata you own or that was explicitly shared with you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), q: z.string().max(100).optional() }), c.req.query());
    const where = ['couple_id=?', "deleted_at IS NULL", "status<>'deleted'", "(visibility='shared' OR owner_id=?)"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.q) { where.push('(title LIKE ? OR COALESCE(description,\'\') LIKE ? OR COALESCE(file_name,\'\') LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM vault_documents WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT 200`, ...args);
    return c.json({
      items: rows.map((r) => documentDto(r, c.get('userId'))),
      highRiskUploadDisabledFor: [...HIGH_RISK_DOC_CATEGORIES],
      notice: 'Metadata is private by default and searchable only by the fields you enter. High-risk identity document uploads are disabled; those categories can store metadata notes only.',
    });
  });

  register(app, { method: 'post', path: '/life/documents', summary: 'Create a private document record. Sharing requires a separate explicit action.', auth: 'couple', body: lifeVaultDocumentCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeVaultDocumentCreateSchema);
    const env = c.env; const userId = c.get('userId');
    if (input.mediaId) {
      if (HIGH_RISK_DOC_CATEGORIES.has(input.category)) throw new ApiError(400, 'high_risk_upload_disabled', 'File upload is disabled for high-risk identity documents in this build. You can still keep a private metadata note.');
      const media = await first<{ id: string; owner_id: string; mime: string; kind: string; bytes: number; status: string; original_name: string | null }>(env, 'SELECT id,owner_id,mime,kind,bytes,status,original_name FROM media_assets WHERE id=? AND couple_id=?', input.mediaId, c.get('coupleId'));
      if (!media || media.owner_id !== userId || media.status === 'deleted') throw new ApiError(400, 'invalid_media', 'That file is not your private media');
      if (!VAULT_MIMES.has(media.mime) || media.bytes > MAX_DOCUMENT_BYTES) throw new ApiError(400, 'document_type_not_allowed', 'The vault accepts PDF, JPEG, PNG or WebP up to 15 MB');
    }
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO vault_documents (id,couple_id,owner_id,title,category,description,media_id,file_name,mime,size_bytes,expires_on,renewal_reminder_enabled,renewal_reminder_days,visibility,status,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?)`,
      id, c.get('coupleId'), userId, input.title, input.category, input.description ?? null, input.mediaId ?? null,
      input.fileName ?? null, input.mime ?? null, input.sizeBytes ?? null, input.expiresOn ?? null,
      input.renewalReminderEnabled ? 1 : 0, input.renewalReminderDays ?? 30, input.visibility ?? 'private', userId, now, now);
    const row = await loadDocument(env, id, c.get('coupleId'), userId);
    return c.json(documentDto(row, userId), 201);
  });

  register(app, { method: 'get', path: '/life/documents/:id', summary: 'One authorized document record', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadDocument(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(documentDto(row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/life/documents/:id', summary: 'Edit metadata of your document (owner only)', auth: 'couple', body: lifeVaultDocumentUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeVaultDocumentUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadDocument(env, id, c.get('coupleId'), userId);
    if (row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit this document');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This document changed on another device');
    if (input.category && HIGH_RISK_DOC_CATEGORIES.has(input.category) && row.media_id) throw new ApiError(400, 'high_risk_upload_disabled', 'High-risk identity document uploads are disabled');
    await run(env, 'UPDATE vault_documents SET title=?, category=?, description=?, expires_on=?, renewal_reminder_enabled=?, renewal_reminder_days=?, visibility=?, updated_at=?, version=version+1 WHERE id=?',
      input.title ?? row.title, input.category ?? row.category, input.description !== undefined ? input.description : row.description,
      input.expiresOn !== undefined ? input.expiresOn : row.expires_on,
      input.renewalReminderEnabled === undefined ? row.renewal_reminder_enabled : input.renewalReminderEnabled ? 1 : 0,
      input.renewalReminderDays ?? row.renewal_reminder_days, input.visibility ?? row.visibility, Date.now(), id);
    if (input.visibility && input.visibility !== row.visibility) await logDocumentSharing(env, String(row.couple_id), id, userId, input.visibility === 'shared' ? 'shared' : 'revoked');
    if (input.visibility === 'shared' && row.visibility !== 'shared') await addActivity(env, { coupleId: c.get('coupleId'), recipientId: c.get('partnerId'), actorId: userId, kind: 'document_shared', title: 'A document was shared with you', route: '/future/documents', sourceType: 'vault_document', sourceId: id, notifyCategory: 'life_document' });
    if (input.visibility === 'shared' && row.visibility !== 'shared') await publish(env, c.get('coupleId'), 'document.shared', userId, { documentId: id });
    if (input.visibility === 'private' && row.visibility === 'shared') await publish(env, c.get('coupleId'), 'document.shared', userId, { documentId: id, revoked: true });
    const fresh = await loadDocument(env, id, c.get('coupleId'), userId);
    return c.json(documentDto(fresh, userId));
  });

  register(app, { method: 'put', path: '/life/documents/:id/share', summary: 'Explicitly share or revoke sharing of your document', auth: 'couple', body: lifeVaultShareSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeVaultShareSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadDocument(env, id, c.get('coupleId'), userId);
    if (row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can change sharing');
    const now = Date.now();
    await run(env, 'UPDATE vault_documents SET visibility=?, updated_at=?, version=version+1 WHERE id=?', input.visibility, now, id);
    await logDocumentSharing(env, c.get('coupleId'), id, userId, input.visibility === 'shared' ? 'shared' : 'revoked');
    if (input.visibility === 'shared') {
      await addActivity(env, { coupleId: c.get('coupleId'), recipientId: c.get('partnerId'), actorId: userId, kind: 'document_shared', title: 'A document was shared with you', route: '/future/documents', sourceType: 'vault_document', sourceId: id, notifyCategory: 'life_document' });
      await publish(env, c.get('coupleId'), 'document.shared', userId, { documentId: id });
    } else await publish(env, c.get('coupleId'), 'document.shared', userId, { documentId: id, revoked: true });
    return c.json({ documentId: id, visibility: input.visibility });
  });

  register(app, { method: 'get', path: '/life/documents/:id/file', summary: 'Download an authorized private document file from R2', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadDocument(env, id, c.get('coupleId'), userId);
    if (!row.media_id) throw new ApiError(404, 'no_file', 'This document has no attached file');
    const media = await first<{ r2_key: string; mime: string; bytes: number; owner_id: string; original_name: string | null; status: string }>(env, 'SELECT r2_key,mime,bytes,owner_id,original_name,status FROM media_assets WHERE id=? AND couple_id=?', row.media_id, c.get('coupleId'));
    if (!media || media.status === 'deleted' || media.owner_id !== row.owner_id) throw notFound();
    if (row.visibility === 'private' && row.owner_id !== userId) throw notFound();
    const object = await env.MEDIA.get(media.r2_key);
    if (!object) throw notFound();
    await logDocumentSharing(env, c.get('coupleId'), id, userId, 'downloaded');
    const filename = String(row.file_name ?? media.original_name ?? 'document').replace(/[^a-zA-Z0-9._ -]/g, '_');
    return new Response(object.body, { status: 200, headers: { 'content-type': media.mime, 'content-length': String(media.bytes), 'content-disposition': `attachment; filename="${filename}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
  });

  register(app, { method: 'delete', path: '/life/documents/:id', summary: 'Delete your document record (owner only; revokes shared access immediately)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadDocument(env, id, c.get('coupleId'), userId);
    if (row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can delete this document');
    const now = Date.now();
    await run(env, "UPDATE vault_documents SET status='deleted', deleted_at=?, visibility='private', updated_at=?, version=version+1 WHERE id=?", now, now, id);
    await logDocumentSharing(env, c.get('coupleId'), id, userId, 'deleted');
    await publish(env, c.get('coupleId'), 'document.shared', userId, { documentId: id, revoked: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Family organizer ------ */
  register(app, { method: 'get', path: '/life/family', summary: 'Family contacts, occasions, visits and gift ideas entered by you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const [contacts, occasions, visits, gifts, plans] = await Promise.all([
      all<Record<string, unknown>>(c.env, "SELECT * FROM family_contacts WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY name", c.get('coupleId'), userId),
      all<Record<string, unknown>>(c.env, "SELECT * FROM family_occasions WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR created_by=?) ORDER BY occasion_date", c.get('coupleId'), userId),
      all<Record<string, unknown>>(c.env, "SELECT * FROM family_visits WHERE couple_id=? ORDER BY COALESCE(planned_on,'9999-12-31') LIMIT 100", c.get('coupleId')),
      all<Record<string, unknown>>(c.env, "SELECT * FROM family_gift_ideas WHERE couple_id=? AND (visibility='shared' OR created_by=?) ORDER BY created_at DESC LIMIT 100", c.get('coupleId'), userId),
      all<Record<string, unknown>>(c.env, "SELECT * FROM family_plans WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 50", c.get('coupleId'), userId),
    ]);
    const plansWithItems = [];
    for (const p of plans) {
      const items = await all<{ id: string; title: string; done: number; position: number; notes: string | null }>(c.env, 'SELECT id,title,done,position,notes FROM family_plan_items WHERE plan_id=? ORDER BY position', p.id);
      plansWithItems.push({ id: p.id, templateKey: p.template_key, title: p.title, visibility: p.visibility, items: items.map((i) => ({ id: i.id, title: i.title, done: Boolean(i.done), position: i.position, notes: i.notes })), version: p.version, updatedAt: p.updated_at });
    }
    const templates = await all<{ key: string; title: string; description: string; items: string }>(c.env, "SELECT key,title,description,items FROM family_planning_templates WHERE status='published' ORDER BY position");
    return c.json({
      contacts: contacts.map((r) => ({ id: r.id, name: r.name, relationship: r.relationship, contactNote: r.contact_note, birthDate: r.birth_date, anniversaryDate: r.anniversary_date, notes: r.notes, visibility: r.visibility, version: r.version, updatedAt: r.updated_at })),
      occasions: occasions.map((r) => ({ id: r.id, contactId: r.contact_id, title: r.title, occasionType: r.occasion_type, occasionDate: r.occasion_date, yearly: Boolean(r.yearly), notes: r.notes, reminderEnabled: Boolean(r.reminder_enabled), visibility: r.visibility, version: r.version, updatedAt: r.updated_at })),
      visits: visits.map((r) => ({ id: r.id, contactId: r.contact_id, title: r.title, plannedOn: r.planned_on, locationLabel: r.location_label, notes: r.notes, status: r.status })),
      gifts: gifts.map((r) => ({ id: r.id, contactId: r.contact_id, occasionId: r.occasion_id, title: r.title, description: r.description, estimatedCostMinor: r.estimated_cost_minor, currency: r.currency, status: r.status, notes: r.notes })),
      plans: plansWithItems,
      planningTemplates: templates.map((t) => ({ key: t.key, title: t.title, description: t.description, items: parseJson<string[]>(t.items, []) })),
      notice: 'Family information is entered manually. Device contacts are never uploaded automatically and public family profiles do not exist.',
    });
  });

  register(app, { method: 'post', path: '/life/family/contacts', summary: 'Add a family contact manually', auth: 'couple', body: lifeFamilyContactSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyContactSchema);
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO family_contacts (id,couple_id,owner_id,name,relationship,contact_note,birth_date,anniversary_date,notes,visibility,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.name, input.relationship ?? null, input.contactNote ?? null, input.birthDate ?? null,
      input.anniversaryDate ?? null, input.notes ?? null, input.visibility ?? 'shared', c.get('userId'), now, now);
    await publish(c.env, c.get('coupleId'), 'family.updated', c.get('userId'), { contactId: id });
    return c.json({ id, name: input.name, relationship: input.relationship ?? null, contactNote: input.contactNote ?? null, birthDate: input.birthDate ?? null, anniversaryDate: input.anniversaryDate ?? null, notes: input.notes ?? null, visibility: input.visibility ?? 'shared', version: 1, updatedAt: now }, 201);
  });

  register(app, { method: 'patch', path: '/life/family/contacts/:id', summary: 'Edit a family contact', auth: 'couple', body: lifeFamilyContactSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyContactSchema.partial());
    const row = await first<Record<string, unknown>>(c.env, "SELECT * FROM family_contacts WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (row.visibility === 'private' && row.owner_id !== c.get('userId')) throw notFound();
    await run(c.env, 'UPDATE family_contacts SET name=?, relationship=?, contact_note=?, birth_date=?, anniversary_date=?, notes=?, visibility=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.relationship !== undefined ? input.relationship : row.relationship, input.contactNote !== undefined ? input.contactNote : row.contact_note,
      input.birthDate !== undefined ? input.birthDate : row.birth_date, input.anniversaryDate !== undefined ? input.anniversaryDate : row.anniversary_date,
      input.notes !== undefined ? input.notes : row.notes, input.visibility ?? row.visibility, Date.now(), c.req.param('id')!);
    await publish(c.env, c.get('coupleId'), 'family.updated', c.get('userId'), { contactId: c.req.param('id')! });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/family/occasions', summary: 'Add a family occasion or important date', auth: 'couple', body: lifeFamilyOccasionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyOccasionSchema);
    if (input.contactId) {
      const contact = await first<{ id: string }>(c.env, "SELECT id FROM family_contacts WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", input.contactId, c.get('coupleId'), c.get('userId'));
      if (!contact) throw new ApiError(400, 'validation_failed', 'That family contact is not available');
    }
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO family_occasions (id,couple_id,contact_id,title,occasion_type,occasion_date,yearly,notes,reminder_enabled,visibility,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), input.contactId ?? null, input.title, input.occasionType ?? 'other', input.occasionDate, input.yearly === false ? 0 : 1,
      input.notes ?? null, input.reminderEnabled ? 1 : 0, input.visibility ?? 'shared', c.get('userId'), now, now);
    if (input.reminderEnabled) {
      const timeZone = (await todayFor(c.env, c.get('userId'))).timeZone;
      const dueAt = Date.parse(`${input.occasionDate}T09:00:00Z`);
      await run(c.env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,recurrence,status,next_trigger_at,created_at,updated_at) VALUES (?,?,?,?,?,?,'family','family_occasion',?,'recurring',?,?,?,'active',?,?,?)`,
        uid(), c.get('coupleId'), c.get('userId'), c.get('userId'), `Family occasion: ${input.title.slice(0, 100)}`, 'A family date you chose to remember is coming up.', id, dueAt, timeZone,
        input.yearly === false ? null : JSON.stringify({ frequency: 'yearly', interval: 1 }), Math.max(Date.now(), dueAt), now, now);
    }
    await publish(c.env, c.get('coupleId'), 'family.updated', c.get('userId'), { occasionId: id });
    return c.json({ id, contactId: input.contactId ?? null, title: input.title, occasionType: input.occasionType ?? 'other', occasionDate: input.occasionDate, yearly: input.yearly !== false, notes: input.notes ?? null, reminderEnabled: Boolean(input.reminderEnabled), visibility: input.visibility ?? 'shared', version: 1, updatedAt: now }, 201);
  });

  register(app, { method: 'post', path: '/life/family/visits', summary: 'Plan a family visit', auth: 'couple', body: lifeFamilyVisitSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyVisitSchema);
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO family_visits (id,couple_id,contact_id,title,planned_on,location_label,notes,status,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), input.contactId ?? null, input.title, input.plannedOn ?? null, input.locationLabel ?? null, input.notes ?? null, input.status ?? 'planned', c.get('userId'), now, now);
    await publish(c.env, c.get('coupleId'), 'family.updated', c.get('userId'), { visitId: id });
    return c.json({ id, contactId: input.contactId ?? null, title: input.title, plannedOn: input.plannedOn ?? null, locationLabel: input.locationLabel ?? null, notes: input.notes ?? null, status: input.status ?? 'planned' }, 201);
  });

  register(app, { method: 'post', path: '/life/family/gifts', summary: 'Add a gift idea for a family member or occasion', auth: 'couple', body: lifeFamilyGiftSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyGiftSchema);
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO family_gift_ideas (id,couple_id,contact_id,occasion_id,title,description,estimated_cost_minor,currency,status,notes,visibility,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), input.contactId ?? null, input.occasionId ?? null, input.title, input.description ?? null,
      input.estimatedCostMinor ?? null, input.currency ?? null, input.status ?? 'idea', input.notes ?? null, input.visibility ?? 'shared', c.get('userId'), now, now);
    await publish(c.env, c.get('coupleId'), 'family.updated', c.get('userId'), { giftId: id });
    return c.json({ id, contactId: input.contactId ?? null, occasionId: input.occasionId ?? null, title: input.title, description: input.description ?? null, estimatedCostMinor: input.estimatedCostMinor ?? null, currency: input.currency ?? null, status: input.status ?? 'idea', notes: input.notes ?? null }, 201);
  });

  register(app, { method: 'patch', path: '/life/family/gifts/:id', summary: 'Update a gift idea status', auth: 'couple', body: lifeFamilyGiftSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyGiftSchema.partial());
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM family_gift_ideas WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE family_gift_ideas SET title=?, description=?, estimated_cost_minor=?, currency=?, status=?, notes=?, visibility=?, updated_at=? WHERE id=?',
      input.title ?? row.title, input.description !== undefined ? input.description : row.description,
      input.estimatedCostMinor !== undefined ? input.estimatedCostMinor : row.estimated_cost_minor, input.currency !== undefined ? input.currency : row.currency,
      input.status ?? row.status, input.notes !== undefined ? input.notes : row.notes, input.visibility ?? row.visibility, Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/family/plans', summary: 'Create a private-by-default family planning checklist from a template or custom steps', auth: 'couple', body: lifeFamilyPlanSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyPlanSchema);
    const env = c.env; const userId = c.get('userId');
    let items = input.items ?? [];
    if (input.templateKey) {
      const tpl = await first<{ title: string; items: string }>(env, "SELECT title,items FROM family_planning_templates WHERE key=? AND status='published'", input.templateKey);
      if (!tpl) throw new ApiError(400, 'validation_failed', 'Unknown family planning template');
      if (!items.length) items = parseJson<string[]>(tpl.items, []);
      if (!input.title.trim()) throw new ApiError(400, 'validation_failed', 'Give this plan a title');
    }
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT INTO family_plans (id,couple_id,owner_id,template_key,title,visibility,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), userId, input.templateKey ?? null, input.title, input.visibility ?? 'private', userId, now, now);
    for (const [i, title] of items.entries()) {
      await run(env, 'INSERT INTO family_plan_items (id,plan_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), id, c.get('coupleId'), title, i, now, now);
    }
    if ((input.visibility ?? 'private') === 'shared') await publish(env, c.get('coupleId'), 'family.updated', userId, { planId: id });
    const planItems = await all<{ id: string; title: string; done: number; position: number }>(env, 'SELECT id,title,done,position FROM family_plan_items WHERE plan_id=? ORDER BY position', id);
    return c.json({ id, templateKey: input.templateKey ?? null, title: input.title, visibility: input.visibility ?? 'private', items: planItems.map((i) => ({ id: i.id, title: i.title, done: Boolean(i.done), position: i.position, notes: null })), version: 1, updatedAt: now }, 201);
  });

  register(app, { method: 'patch', path: '/life/family/plans/:id', summary: 'Rename, share or archive a family plan', auth: 'couple', body: z.object({ title: z.string().trim().min(1).max(160).optional(), visibility: z.enum(['private', 'shared']).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ title: z.string().trim().min(1).max(160).optional(), visibility: z.enum(['private', 'shared']).optional() }));
    const row = await first<Record<string, unknown>>(c.env, "SELECT * FROM family_plans WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId') && input.visibility === 'private') throw new ApiError(403, 'forbidden', 'Only the owner can make a shared plan private');
    await run(c.env, 'UPDATE family_plans SET title=?, visibility=?, updated_at=?, version=version+1 WHERE id=?', input.title ?? row.title, input.visibility ?? row.visibility, Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'patch', path: '/life/family/plan-items/:id', summary: 'Update or complete a family plan checklist item', auth: 'couple', body: lifeFamilyPlanItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeFamilyPlanItemSchema);
    const item = await first<Record<string, unknown>>(c.env, 'SELECT * FROM family_plan_items WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!item) throw notFound();
    const plan = await first<Record<string, unknown>>(c.env, "SELECT * FROM family_plans WHERE id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", item.plan_id, c.get('userId'));
    if (!plan) throw notFound();
    await run(c.env, 'UPDATE family_plan_items SET title=?, done=?, notes=?, position=?, updated_at=? WHERE id=?',
      input.title ?? item.title, input.done === undefined ? item.done : input.done ? 1 : 0, input.notes !== undefined ? input.notes : item.notes,
      input.position ?? item.position, Date.now(), c.req.param('id')!);
    if (plan.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'family.updated', c.get('userId'), { planId: String(plan.id) });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Decision Together ------ */
  register(app, { method: 'get', path: '/life/decisions', summary: 'Collaborative decisions with options, criteria, private voting, mutual reveal and history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL']; const args: unknown[] = [c.get('coupleId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const rows = await all<DecisionRow>(c.env, `SELECT * FROM shared_decisions WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT 100`, ...args);
    return c.json({ items: await Promise.all(rows.map((r) => decisionDto(c.env, r, c.get('userId'), c.get('partnerId')))) });
  });

  register(app, { method: 'post', path: '/life/decisions', summary: 'Start a shared decision with options and optional weighted criteria. Nothing is decided automatically.', auth: 'couple', body: lifeDecisionCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDecisionCreateSchema);
    const env = c.env; const userId = c.get('userId');
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT INTO shared_decisions (id,couple_id,title,description,category,status,voting_mode,created_by,created_at,updated_at) VALUES (?,?,?,?,?,\'open\',?,?,?,?)',
      id, c.get('coupleId'), input.title, input.description ?? null, input.category ?? 'general', input.votingMode ?? 'open', userId, now, now);
    for (const [i, opt] of (input.options ?? []).entries()) {
      if (opt.photoMediaId) {
        const media = await first<{ owner_id: string }>(env, 'SELECT owner_id FROM media_assets WHERE id=? AND couple_id=?', opt.photoMediaId, c.get('coupleId'));
        if (!media || media.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'That photo is not yours');
      }
      await run(env, 'INSERT INTO decision_options (id,decision_id,couple_id,title,description,link,photo_media_id,estimated_cost_minor,currency,advantages,disadvantages,position,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        uid(), id, c.get('coupleId'), opt.title, opt.description ?? null, opt.link ?? null, opt.photoMediaId ?? null,
        opt.estimatedCostMinor ?? null, opt.currency ?? null, opt.advantages ?? null, opt.disadvantages ?? null, i, userId, now, now);
    }
    for (const [i, crit] of (input.criteria ?? []).entries()) {
      await run(env, 'INSERT INTO decision_criteria (id,decision_id,couple_id,name,weight,position,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), id, c.get('coupleId'), crit.name, crit.weight ?? 1, i, userId, now);
    }
    if (c.get('partnerId')) await addActivity(env, { coupleId: c.get('coupleId'), recipientId: c.get('partnerId'), actorId: userId, kind: 'shared_decision_requested', title: `Shared decision: ${input.title.slice(0, 100)}`, route: '/future/decisions', sourceType: 'shared_decision', sourceId: id, notifyCategory: 'life_decision', publishType: 'decision.created' });
    else await publish(env, c.get('coupleId'), 'decision.created', userId, { decisionId: id });
    const decision = await loadDecision(env, id, c.get('coupleId'));
    return c.json(await decisionDto(env, decision, userId, c.get('partnerId')), 201);
  });

  register(app, { method: 'get', path: '/life/decisions/:id', summary: 'One decision. Private votes remain hidden from your spouse until mutual reveal.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const decision = await loadDecision(c.env, c.req.param('id')!, c.get('coupleId'));
    return c.json(await decisionDto(c.env, decision, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'patch', path: '/life/decisions/:id', summary: 'Edit decision details or archive it', auth: 'couple', body: lifeDecisionUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDecisionUpdateSchema);
    const decision = await loadDecision(c.env, c.req.param('id')!, c.get('coupleId'));
    if (input.baseVersion !== undefined && input.baseVersion !== decision.version) throw new ApiError(409, 'version_conflict', 'This decision changed on another device');
    await run(c.env, 'UPDATE shared_decisions SET title=?, description=?, category=?, status=?, updated_at=?, version=version+1 WHERE id=?',
      input.title ?? decision.title, input.description !== undefined ? input.description : decision.description, input.category !== undefined ? input.category : decision.category,
      input.status ?? decision.status, Date.now(), decision.id);
    if (decision.status === 'open' || input.status) await publish(c.env, c.get('coupleId'), 'decision.responded', c.get('userId'), { decisionId: decision.id });
    const fresh = await loadDecision(c.env, decision.id, c.get('coupleId'));
    return c.json(await decisionDto(c.env, fresh, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'post', path: '/life/decisions/:id/options', summary: 'Add an option to a decision', auth: 'couple', body: lifeDecisionOptionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDecisionOptionSchema);
    const env = c.env; const decision = await loadDecision(env, c.req.param('id')!, c.get('coupleId'));
    if (input.photoMediaId) {
      const media = await first<{ owner_id: string }>(env, 'SELECT owner_id FROM media_assets WHERE id=? AND couple_id=?', input.photoMediaId, c.get('coupleId'));
      if (!media || media.owner_id !== c.get('userId')) throw new ApiError(400, 'invalid_media', 'That photo is not yours');
    }
    const id = uid(); const now = Date.now();
    const position = input.position ?? (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM decision_options WHERE decision_id=?', decision.id))?.n ?? 0;
    await run(env, 'INSERT INTO decision_options (id,decision_id,couple_id,title,description,link,photo_media_id,estimated_cost_minor,currency,advantages,disadvantages,position,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, decision.id, c.get('coupleId'), input.title, input.description ?? null, input.link ?? null, input.photoMediaId ?? null,
      input.estimatedCostMinor ?? null, input.currency ?? null, input.advantages ?? null, input.disadvantages ?? null, position, c.get('userId'), now, now);
    await run(env, 'UPDATE shared_decisions SET updated_at=?, version=version+1 WHERE id=?', now, decision.id);
    await publish(env, c.get('coupleId'), 'decision.responded', c.get('userId'), { decisionId: decision.id });
    return c.json({ id, title: input.title, description: input.description ?? null, link: input.link ?? null, photoMediaId: input.photoMediaId ?? null, estimatedCostMinor: input.estimatedCostMinor ?? null, currency: input.currency ?? null, advantages: input.advantages ?? null, disadvantages: input.disadvantages ?? null, position }, 201);
  });

  register(app, { method: 'post', path: '/life/decisions/:id/criteria', summary: 'Add a weighted decision criterion', auth: 'couple', body: lifeDecisionCriterionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDecisionCriterionSchema);
    const decision = await loadDecision(c.env, c.req.param('id')!, c.get('coupleId'));
    const id = uid();
    const position = input.position ?? (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM decision_criteria WHERE decision_id=?', decision.id))?.n ?? 0;
    await run(c.env, 'INSERT INTO decision_criteria (id,decision_id,couple_id,name,weight,position,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)', id, decision.id, c.get('coupleId'), input.name, input.weight ?? 1, position, c.get('userId'), Date.now());
    return c.json({ id, name: input.name, weight: input.weight ?? 1, position }, 201);
  });

  register(app, { method: 'post', path: '/life/decisions/:id/respond', summary: 'Save your preference and optional scores. Private voting stays hidden until both respond or reveal.', auth: 'couple', body: lifeDecisionRespondSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDecisionRespondSchema);
    const env = c.env; const userId = c.get('userId'); const decision = await loadDecision(env, c.req.param('id')!, c.get('coupleId'));
    if (decision.status === 'decided' || decision.status === 'archived') throw new ApiError(409, 'decision_closed', 'This decision is already closed');
    if (input.optionId) {
      const opt = await first<{ id: string }>(env, 'SELECT id FROM decision_options WHERE id=? AND decision_id=?', input.optionId, decision.id);
      if (!opt) throw new ApiError(400, 'validation_failed', 'That option is not part of this decision');
    }
    const criteria = await all<{ id: string }>(env, 'SELECT id FROM decision_criteria WHERE decision_id=?', decision.id);
    for (const key of Object.keys(input.scores ?? {})) {
      if (!criteria.some((c) => c.id === key)) throw new ApiError(400, 'validation_failed', 'Scores must match this decision\'s criteria');
    }
    const now = Date.now();
    await run(env, `INSERT INTO decision_responses (id,decision_id,couple_id,user_id,option_id,scores,preference_note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(decision_id,user_id) DO UPDATE SET option_id=excluded.option_id, scores=excluded.scores, preference_note=excluded.preference_note, updated_at=excluded.updated_at`,
      uid(), decision.id, c.get('coupleId'), userId, input.optionId ?? null, JSON.stringify(input.scores ?? {}), input.preferenceNote ?? null, now, now);
    const memberIds = (await all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active'", decision.couple_id)).map((m) => m.user_id);
    const responses = await all<{ user_id: string }>(env, 'SELECT user_id FROM decision_responses WHERE decision_id=?', decision.id);
    const allResponded = memberIds.length > 0 && memberIds.every((id) => responses.some((r) => r.user_id === id));
    let nextStatus = decision.status;
    // Mutual reveal happens automatically once every active spouse has responded.
    if (decision.status === 'open' && allResponded) {
      nextStatus = 'revealed';
      await run(env, "UPDATE shared_decisions SET status='revealed', updated_at=?, version=version+1 WHERE id=?", now, decision.id);
    } else {
      await run(env, 'UPDATE shared_decisions SET updated_at=?, version=version+1 WHERE id=?', now, decision.id);
    }
    await publish(env, c.get('coupleId'), 'decision.responded', userId, { decisionId: decision.id, status: nextStatus });
    const fresh = await loadDecision(env, decision.id, c.get('coupleId'));
    return c.json(await decisionDto(env, fresh, userId, c.get('partnerId')));
  });

  register(app, { method: 'post', path: '/life/decisions/:id/finalize', summary: 'Record the couple\'s final choice. The app never decides for you.', auth: 'couple', body: lifeDecisionFinalizeSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDecisionFinalizeSchema);
    const env = c.env; const userId = c.get('userId'); const decision = await loadDecision(env, c.req.param('id')!, c.get('coupleId'));
    const opt = await first<{ id: string }>(env, 'SELECT id FROM decision_options WHERE id=? AND decision_id=?', input.optionId, decision.id);
    if (!opt) throw new ApiError(400, 'validation_failed', 'That option is not part of this decision');
    const now = Date.now();
    await run(env, "UPDATE shared_decisions SET status='decided', final_option_id=?, final_notes=?, decided_at=?, updated_at=?, version=version+1 WHERE id=?", input.optionId, input.notes ?? null, now, now, decision.id);
    await publish(env, c.get('coupleId'), 'decision.responded', userId, { decisionId: decision.id, decided: true });
    return c.json(await decisionDto(env, await loadDecision(env, decision.id, c.get('coupleId')), userId, c.get('partnerId')));
  });

  register(app, { method: 'post', path: '/life/decisions/:id/comments', summary: 'Add a discussion comment to a decision', auth: 'couple', body: z.object({ body: z.string().trim().min(1).max(2000) }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ body: z.string().trim().min(1).max(2000) }));
    const decision = await loadDecision(c.env, c.req.param('id')!, c.get('coupleId'));
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO decision_comments (id,decision_id,couple_id,author_id,body,created_at) VALUES (?,?,?,?,?,?)', id, decision.id, c.get('coupleId'), c.get('userId'), input.body, now);
    return c.json({ id, authorId: c.get('userId'), body: input.body, createdAt: now }, 201);
  });

  /* ---------------------------------------------------------------- Weekly & Monthly Life Review ------ */
  register(app, { method: 'get', path: '/life/reviews', summary: 'Weekly and monthly life review sessions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ kind: z.enum(['weekly', 'monthly']).optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }), c.req.query());
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM life_review_sessions WHERE couple_id=? ${q.kind ? 'AND kind=?' : ''} ORDER BY period_start DESC LIMIT ?`, ...(q.kind ? [c.get('coupleId'), q.kind, q.limit] : [c.get('coupleId'), q.limit]));
    const items = [];
    for (const s of rows) items.push(await reviewDto(c.env, s));
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/life/reviews', summary: 'Start a weekly or monthly review; integrates optionally with Together Time', auth: 'couple', body: lifeReviewCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReviewCreateSchema);
    const env = c.env; const userId = c.get('userId'); const kind = input.kind ?? 'weekly';
    const { date: today } = await todayFor(env, userId);
    let periodStart: string; let periodEnd: string;
    if (input.periodStart) {
      periodStart = input.periodStart;
      if (kind === 'monthly') {
        const [y, m] = periodStart.split('-').map(Number) as [number, number];
        periodEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      } else periodEnd = addDaysIso(periodStart, 6);
    } else if (kind === 'monthly') {
      periodStart = `${today.slice(0, 7)}-01`;
      periodEnd = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).toISOString().slice(0, 10);
    } else {
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
      periodStart = addDaysIso(today, -((dow + 6) % 7));
      periodEnd = addDaysIso(periodStart, 6);
    }
    const existing = await first<{ id: string }>(env, 'SELECT id FROM life_review_sessions WHERE couple_id=? AND kind=? AND period_start=? AND status<>\'cancelled\'', c.get('coupleId'), kind, periodStart);
    if (existing) {
      const row = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=?', existing.id);
      return c.json(await reviewDto(env, row!));
    }
    const id = uid(); const now = Date.now();
    const summary = await reviewSummary(env, c.get('coupleId'), userId, c.get('partnerId'), periodStart, periodEnd, kind);
    await run(env, `INSERT INTO life_review_sessions (id,couple_id,kind,period_start,period_end,status,started_by,current_section,together_session_id,summary,notes,created_by,created_at,updated_at,version)
      VALUES (?,?,?,?,?,'in_progress',?,'events',?,?,?,?,?,?,1)`,
      id, c.get('coupleId'), kind, periodStart, periodEnd, userId, input.togetherSessionId ?? null, JSON.stringify(summary), input.notes ?? null, userId, now, now);
    await addActivity(env, { coupleId: c.get('coupleId'), recipientId: c.get('partnerId'), actorId: userId, kind: 'weekly_review_invitation', title: kind === 'weekly' ? 'Weekly Life Review invitation' : 'Monthly Life Review invitation', route: '/future/review', sourceType: 'life_review_session', sourceId: id, notifyCategory: 'life_review', publishType: 'review.session.updated' });
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=?', id);
    return c.json(await reviewDto(env, row!), 201);
  });

  register(app, { method: 'get', path: '/life/reviews/:id', summary: 'One review session with authorized shared summary and items', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_review_sessions WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    return c.json(await reviewDto(c.env, row));
  });

  register(app, { method: 'patch', path: '/life/reviews/:id', summary: 'Update review progress, notes, current section or refresh shared summary', auth: 'couple', body: lifeReviewUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReviewUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This review changed on another device');
    const summary = input.summary ?? parseJson<Record<string, unknown>>(row.summary as string, {});
    await run(env, 'UPDATE life_review_sessions SET status=?, current_section=?, notes=?, summary=?, updated_at=?, version=version+1 WHERE id=?',
      input.status ?? row.status, input.currentSection !== undefined ? input.currentSection : row.current_section,
      input.notes !== undefined ? input.notes : row.notes, JSON.stringify(summary), Date.now(), String(row.id));
    await publish(env, c.get('coupleId'), 'review.session.updated', userId, { sessionId: String(row.id) });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=?', row.id);
    return c.json(await reviewDto(env, fresh!));
  });

  register(app, { method: 'post', path: '/life/reviews/:id/refresh-summary', summary: 'Rebuild the summary from currently authorized shared information only', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const row = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const summary = await reviewSummary(env, c.get('coupleId'), userId, c.get('partnerId'), String(row.period_start), String(row.period_end), row.kind === 'monthly' ? 'monthly' : 'weekly');
    await run(env, 'UPDATE life_review_sessions SET summary=?, updated_at=?, version=version+1 WHERE id=?', JSON.stringify(summary), Date.now(), String(row.id));
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=?', row.id);
    return c.json(await reviewDto(env, fresh!));
  });

  register(app, { method: 'post', path: '/life/reviews/:id/items', summary: 'Add a note or decision item to a review section', auth: 'couple', body: lifeReviewItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReviewItemSchema);
    const env = c.env; const userId = c.get('userId'); const row = await first<{ id: string }>(env, 'SELECT id FROM life_review_sessions WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const id = uid(); const now = Date.now();
    const position = input.position ?? (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM life_review_items WHERE session_id=? AND section_key=?', row.id, input.sectionKey))?.n ?? 0;
    await run(env, 'INSERT INTO life_review_items (id,session_id,couple_id,section_key,title,body,decision,included_shared,done,position,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, row.id, c.get('coupleId'), input.sectionKey, input.title, input.body ?? null, input.decision ?? null, input.includedShared === false ? 0 : 1, input.done ? 1 : 0, position, userId, now, now);
    await publish(env, c.get('coupleId'), 'review.session.updated', userId, { sessionId: row.id });
    return c.json({ id, sectionKey: input.sectionKey, title: input.title, body: input.body ?? null, decision: input.decision ?? null, includedShared: input.includedShared !== false, done: Boolean(input.done), position }, 201);
  });

  register(app, { method: 'patch', path: '/life/reviews/:id/items/:itemId', summary: 'Update a review item or its shared inclusion', auth: 'couple', body: lifeReviewItemUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReviewItemUpdateSchema);
    const env = c.env; const row = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_items WHERE id=? AND session_id=? AND couple_id=?', c.req.param('itemId')!, c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    await run(env, 'UPDATE life_review_items SET section_key=?, title=?, body=?, decision=?, included_shared=?, done=?, position=?, updated_by=?, updated_at=? WHERE id=?',
      input.sectionKey ?? row.section_key, input.title ?? row.title, input.body !== undefined ? input.body : row.body,
      input.decision !== undefined ? input.decision : row.decision, input.includedShared === undefined ? row.included_shared : input.includedShared ? 1 : 0,
      input.done === undefined ? row.done : input.done ? 1 : 0, input.position ?? row.position, c.get('userId'), Date.now(), c.req.param('itemId')!);
    await publish(env, c.get('coupleId'), 'review.session.updated', c.get('userId'), { sessionId: c.req.param('id')! });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/reviews/:id/complete', summary: 'Complete a review session and save its authorized shared summary', auth: 'couple', body: lifeReviewCompleteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReviewCompleteSchema);
    const env = c.env; const userId = c.get('userId'); const row = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const now = Date.now();
    const summary = await reviewSummary(env, c.get('coupleId'), userId, c.get('partnerId'), String(row.period_start), String(row.period_end), row.kind === 'monthly' ? 'monthly' : 'weekly');
    const items = await all<{ section_key: string; title: string; body: string | null; decision: string | null; included_shared: number }>(env, 'SELECT section_key,title,body,decision,included_shared FROM life_review_items WHERE session_id=? AND included_shared=1 ORDER BY position', String(row.id));
    await run(env, "UPDATE life_review_sessions SET status='completed', current_section=NULL, notes=?, summary=?, updated_at=?, completed_at=?, version=version+1 WHERE id=?",
      input.notes !== undefined ? input.notes : row.notes, JSON.stringify({ ...summary, items: items.map((i) => ({ sectionKey: i.section_key, title: i.title, body: i.body, decision: i.decision })) }), now, now, String(row.id));
    await publish(env, c.get('coupleId'), 'review.session.updated', userId, { sessionId: String(row.id), completed: true });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM life_review_sessions WHERE id=?', row.id);
    return c.json(await reviewDto(env, fresh!));
  });
}

async function reviewDto(env: Env, row: Record<string, unknown>) {
  const items = await all<{ id: string; section_key: string; title: string; body: string | null; decision: string | null; included_shared: number; done: number; position: number }>(env, 'SELECT id,section_key,title,body,decision,included_shared,done,position FROM life_review_items WHERE session_id=? ORDER BY section_key, position, created_at', row.id);
  return {
    id: row.id, kind: row.kind, periodStart: row.period_start, periodEnd: row.period_end, status: row.status,
    currentSection: row.current_section, notes: row.notes, summary: parseJson<Record<string, unknown>>(row.summary as string, {}),
    items: items.map((i) => ({ id: i.id, sectionKey: i.section_key, title: i.title, body: i.body, decision: i.decision, includedShared: Boolean(i.included_shared), done: Boolean(i.done), position: i.position })),
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
  };
}

async function logDocumentSharing(env: Env, coupleId: string, documentId: string, actorId: string, action: 'shared' | 'revoked' | 'downloaded' | 'deleted') {
  await run(env, 'INSERT INTO vault_document_sharing_events (id,document_id,couple_id,actor_id,action,created_at) VALUES (?,?,?,?,?,?)', uid(), documentId, coupleId, actorId, action, Date.now());
}

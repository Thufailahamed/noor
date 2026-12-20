/** Our Life content studio (admin): templates, artwork metadata and taxonomy. Aggregate counts only — never private couple records. */
import { lifeAdminAssetSchema, lifeAdminRollbackSchema, lifeAdminStatusSchema, lifeAdminTemplateSchema } from '@noor-together/validation';
import { automationActions, automationTriggers, validateAutomationRule, defaultExecutionPolicy, planningTemplateCategories } from '@noor-together/life';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { all, audit, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

async function snapshot(env: Env, resourceType: string, resourceId: string, version: number, data: unknown, userId: string, note?: string) {
  await run(env, 'INSERT INTO life_admin_versions (id,resource_type,resource_id,version,snapshot,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)',
    uid(), resourceType, resourceId, version, JSON.stringify(data), note ?? null, userId, Date.now());
}

export function adminLifeRoutes(app: Hono<AppEnv>, permit: (permission: string) => MiddlewareHandler<AppEnv>) {
  const read = permit('content.read');
  const manage = permit('catalog.manage');
  const overviewRead: MiddlewareHandler<AppEnv> = async (c, next) => {
    const row = await first(c.env, "SELECT 1 AS ok FROM admin_users a JOIN admin_permissions p ON p.role_key=a.role_key WHERE a.user_id=? AND p.permission IN ('overview.read','content.read') LIMIT 1", c.get('userId'));
    if (!row) throw new ApiError(403, 'forbidden', 'You do not have access to this');
    await next();
  };

  register(app, { method: 'get', path: '/admin/life/overview', summary: 'Our Life catalog counts and aggregate adoption only (never private household, financial or document records)', auth: 'admin' }, requireUser, overviewRead, async (c) => {
    const [artwork, templates, categories, dictionary, familyTemplates, packingTemplates, dateCollections, automationCount, planningCount, projectTemplateCount, celebrationTemplateCount, calculatorCount, ingredientCount] = await Promise.all([
      all<{ category: string; n: number }>(c.env, "SELECT category,COUNT(*) AS n FROM life_artwork_assets WHERE status='published' GROUP BY category ORDER BY category"),
      all<{ category: string; n: number }>(c.env, "SELECT category,COUNT(*) AS n FROM life_templates WHERE status='published' GROUP BY category ORDER BY category"),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM shopping_categories'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM product_dictionary'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM family_planning_templates'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM packing_templates'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM life_date_collections'),
      first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM automation_templates WHERE status='published'"),
      first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM planning_templates WHERE status='published'"),
      first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM project_templates WHERE status='published'"),
      first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM celebration_templates WHERE status='published'"),
      first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM financial_calculator_definitions WHERE status='published'"),
      first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM ingredient_dictionary WHERE status='published'"),
    ]);
    const versions = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM life_admin_versions');
    const auditCount = await first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'life.%'");
    const phase8Categories = new Set(['household','shopping','food','finance','savings','dream','travel','date','family','maintenance','room','weekly_review']);
    const oldArtwork = artwork.filter((r) => phase8Categories.has(r.category));
    const newArtwork = artwork.filter((r) => !phase8Categories.has(r.category));
    return c.json({
      artwork: Object.fromEntries(oldArtwork.map((r) => [r.category, r.n])), artworkTotal: oldArtwork.reduce((a, r) => a + r.n, 0),
      intelligentArtwork: Object.fromEntries(newArtwork.map((r) => [r.category, r.n])), intelligentArtworkTotal: newArtwork.reduce((a, r) => a + r.n, 0),
      templates: Object.fromEntries(templates.map((r) => [r.category, r.n])), templatesTotal: templates.reduce((a, r) => a + r.n, 0),
      automationTemplatesTotal: automationCount?.n ?? 0, planningTemplatesTotal: planningCount?.n ?? 0,
      projectTemplatesTotal: projectTemplateCount?.n ?? 0, celebrationTemplatesTotal: celebrationTemplateCount?.n ?? 0,
      financialCalculatorsTotal: calculatorCount?.n ?? 0, ingredientDictionaryTotal: ingredientCount?.n ?? 0,
      triggersTotal: automationTriggers.length, actionsTotal: automationActions.length,
      shoppingCategories: categories?.n ?? 0, productDictionary: dictionary?.n ?? 0,
      familyPlanningTemplates: familyTemplates?.n ?? 0, packingTemplates: packingTemplates?.n ?? 0, dateCollections: dateCollections?.n ?? 0,
      templateVersions: versions?.n ?? 0, lifeAuditEvents: auditCount?.n ?? 0,
      privacy: 'Administrators manage original templates, artwork metadata and taxonomy only. Private calendars, transactions, documents, family notes, decisions and goal details are never exposed here.',
      intelligentLifePrivacy: 'Automation templates, trigger/action registries, planning/project/celebration templates, ingredient dictionary, calculator definitions and aggregate counts only. Private household automations and financial information are never accessible to administrators.',
    });
  });

  /* ---------------------------------------------------------------- Templates ------ */
  register(app, { method: 'get', path: '/admin/life/templates', summary: 'List original Our Life templates with provenance and version', auth: 'admin' }, requireUser, read, async (c) => {
    const q = validate(z.object({ category: z.string().max(60).optional(), status: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(200).default(100), cursor: z.coerce.number().int().min(0).default(0) }), c.req.query());
    const where: string[] = ['1=1']; const args: unknown[] = [];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const items = await all<Record<string, unknown>>(c.env, `SELECT key,category,title,description,status,version,provenance,license,updated_at FROM life_templates WHERE ${where.join(' AND ')} ORDER BY category,key LIMIT ? OFFSET ?`, ...args, q.limit, q.cursor);
    return c.json({ items, nextCursor: items.length === q.limit ? String(q.cursor + q.limit) : null });
  });

  register(app, { method: 'get', path: '/admin/life/templates/:key', summary: 'One template with payload and version history', auth: 'admin' }, requireUser, read, async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_templates WHERE key=?', c.req.param('key'));
    if (!row) throw notFound();
    const versions = await all<{ version: number; note: string | null; created_at: number; created_by: string | null }>(c.env, 'SELECT version,note,created_at,created_by FROM life_admin_versions WHERE resource_type=? AND resource_id=? ORDER BY version DESC LIMIT 30', 'template', c.req.param('key'));
    return c.json({ ...row, payload: row.payload ? JSON.parse(String(row.payload)) : {}, versions });
  });

  register(app, { method: 'post', path: '/admin/life/templates', summary: 'Create or update a template with version snapshot and provenance', auth: 'admin', body: lifeAdminTemplateSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, lifeAdminTemplateSchema);
    if (input.status === 'published' && (!input.provenance.trim() || !input.license.trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    const existing = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_templates WHERE key=?', input.key);
    const version = (existing ? Number(existing.version) : 0) + 1;
    if (existing) await snapshot(c.env, 'template', input.key, Number(existing.version), existing, c.get('userId'), 'Before update');
    const now = Date.now();
    await run(c.env, `INSERT INTO life_templates (key,category,title,description,payload,status,version,provenance,license,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET category=excluded.category, title=excluded.title, description=excluded.description, payload=excluded.payload, status=excluded.status, version=excluded.version, provenance=excluded.provenance, license=excluded.license, updated_at=excluded.updated_at`,
      input.key, input.category, input.title, input.description, JSON.stringify(input.payload ?? {}), input.status ?? 'draft', version, input.provenance, input.license, existing ? Number(existing.created_at) : now, now);
    await snapshot(c.env, 'template', input.key, version, { ...input, version }, c.get('userId'), 'Saved in Our Life studio');
    await audit(c.env, c.get('userId'), 'life.template.save', 'life_template', input.key).run();
    return c.json({ key: input.key, version, status: input.status ?? 'draft' }, 201);
  });

  register(app, { method: 'post', path: '/admin/life/templates/:key/status', summary: 'Publish, archive or return a template to draft with validation', auth: 'admin', body: lifeAdminStatusSchema }, requireUser, manage, async (c) => {
    const { status, note } = await readBody(c, lifeAdminStatusSchema);
    const key = c.req.param('key')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_templates WHERE key=?', key);
    if (!row) throw notFound();
    if (status === 'published' && (!String(row.provenance).trim() || !String(row.license).trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    await snapshot(c.env, 'template', key, Number(row.version), row, c.get('userId'), note || `Status ${status}`);
    const nextVersion = Number(row.version) + 1;
    await run(c.env, 'UPDATE life_templates SET status=?, version=?, updated_at=? WHERE key=?', status, nextVersion, Date.now(), key);
    await audit(c.env, c.get('userId'), `life.template.${status}`, 'life_template', key).run();
    return c.json({ key, status, version: nextVersion });
  });

  register(app, { method: 'post', path: '/admin/life/templates/:key/rollback', summary: 'Rollback a template to a stored version (creates a new draft version)', auth: 'admin', body: lifeAdminRollbackSchema }, requireUser, manage, async (c) => {
    const { version } = await readBody(c, lifeAdminRollbackSchema);
    const key = c.req.param('key')!;
    const stored = await first<{ snapshot: string }>(c.env, 'SELECT snapshot FROM life_admin_versions WHERE resource_type=? AND resource_id=? AND version=?', 'template', key, version);
    if (!stored) throw notFound();
    const target = JSON.parse(stored.snapshot) as Record<string, unknown>;
    const current = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_templates WHERE key=?', key);
    if (!current) throw notFound();
    await snapshot(c.env, 'template', key, Number(current.version), current, c.get('userId'), `Rollback target v${version}`);
    const nextVersion = Number(current.version) + 1;
    const payload = target.payload ? (typeof target.payload === 'string' ? target.payload : JSON.stringify(target.payload)) : String(current.payload);
    await run(c.env, 'UPDATE life_templates SET category=COALESCE(?,category), title=COALESCE(?,title), description=COALESCE(?,description), payload=?, status=?, version=?, provenance=COALESCE(?,provenance), license=COALESCE(?,license), updated_at=? WHERE key=?',
      (target.category as string | undefined) ?? null, (target.title as string | undefined) ?? null, (target.description as string | undefined) ?? null,
      payload, 'draft', nextVersion, (target.provenance as string | undefined) ?? null, (target.license as string | undefined) ?? null, Date.now(), key);
    await audit(c.env, c.get('userId'), 'life.template.rollback', 'life_template', key).run();
    return c.json({ key, restoredFrom: version, version: nextVersion, status: 'draft' });
  });

  /* ---------------------------------------------------------------- Artwork metadata ------ */
  register(app, { method: 'get', path: '/admin/life/artwork', summary: 'List original Our Life artwork metadata and licensing records', auth: 'admin' }, requireUser, read, async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), status: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(500).default(300) }), c.req.query());
    const where: string[] = ['1=1']; const args: unknown[] = [];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const items = await all(c.env, `SELECT id,category,slug,name,art_key,status,provenance,license,position,updated_at FROM life_artwork_assets WHERE ${where.join(' AND ')} ORDER BY position LIMIT ?`, ...args, q.limit);
    const counts = await all<{ category: string; status: string; n: number }>(c.env, 'SELECT category,status,COUNT(*) AS n FROM life_artwork_assets GROUP BY category,status ORDER BY category,status');
    return c.json({ items, counts });
  });

  register(app, { method: 'post', path: '/admin/life/artwork', summary: 'Create or update original artwork metadata with provenance and licence', auth: 'admin', body: lifeAdminAssetSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, lifeAdminAssetSchema);
    const existing = await first<{ id: string; status: string }>(c.env, 'SELECT id,status FROM life_artwork_assets WHERE id=?', input.id);
    if (input.status === 'published' && (!input.provenance.trim() || !input.license.trim())) throw new ApiError(400, 'validation_failed', 'Original artwork needs provenance and licence before publishing');
    const now = Date.now();
    await run(c.env, `INSERT INTO life_artwork_assets (id,category,slug,name,art_key,status,provenance,license,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET category=excluded.category, slug=excluded.slug, name=excluded.name, art_key=excluded.art_key, provenance=excluded.provenance, license=excluded.license, updated_at=excluded.updated_at`,
      input.id, input.category, input.slug, input.name, input.artKey, input.status ?? 'draft', input.provenance, input.license,
      (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM life_artwork_assets'))?.n ?? 0, now, now);
    await audit(c.env, c.get('userId'), 'life.artwork.save', 'life_artwork', input.id).run();
    return c.json({ id: input.id, status: input.status ?? existing?.status ?? 'draft' }, 201);
  });

  register(app, { method: 'post', path: '/admin/life/artwork/:id/status', summary: 'Publish or archive artwork metadata after validating provenance', auth: 'admin', body: z.object({ status: z.enum(['draft', 'published', 'archived']) }) }, requireUser, manage, async (c) => {
    const { status } = await readBody(c, z.object({ status: z.enum(['draft', 'published', 'archived']) }));
    const id = c.req.param('id')!;
    const row = await first<{ provenance: string; license: string }>(c.env, 'SELECT provenance,license FROM life_artwork_assets WHERE id=?', id);
    if (!row) throw notFound();
    if (status === 'published' && (!row.provenance.trim() || !row.license.trim())) throw new ApiError(400, 'validation_failed', 'Original artwork needs provenance and licence before publishing');
    await run(c.env, 'UPDATE life_artwork_assets SET status=?, updated_at=? WHERE id=?', status, Date.now(), id);
    await audit(c.env, c.get('userId'), `life.artwork.${status}`, 'life_artwork', id).run();
    return c.json({ id, status });
  });

  /* ---------------------------------------------------------------- Taxonomy & settings ------ */
  register(app, { method: 'get', path: '/admin/life/taxonomy', summary: 'Shopping categories, product dictionary, household and expense category templates', auth: 'admin' }, requireUser, read, async (c) => {
    const [shopping, dictionary, household, expense, settings] = await Promise.all([
      all(c.env, 'SELECT key,label,color,icon,position FROM shopping_categories ORDER BY position'),
      all(c.env, 'SELECT id,term,category,position FROM product_dictionary ORDER BY position LIMIT 500'),
      all(c.env, 'SELECT id,couple_id,key,label,position FROM life_household_categories ORDER BY position LIMIT 200'),
      all(c.env, 'SELECT id,couple_id,key,label,icon,color,position,archived FROM expense_categories ORDER BY position LIMIT 300'),
      all(c.env, 'SELECT key,value,updated_at FROM life_admin_settings ORDER BY key'),
    ]);
    return c.json({ shoppingCategories: shopping, productDictionary: dictionary, householdCategories: household, expenseCategories: expense, settings: settings.map((s) => ({ key: (s as { key: string }).key, value: JSON.parse(String((s as { value: string }).value)), updatedAt: (s as { updated_at: number }).updated_at })) });
  });

  register(app, { method: 'post', path: '/admin/life/product-dictionary', summary: 'Add or update a deterministic product dictionary term', auth: 'admin', body: z.object({ term: z.string().trim().min(1).max(80), category: z.string().trim().min(1).max(40) }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, z.object({ term: z.string().trim().min(1).max(80), category: z.string().trim().min(1).max(40) }));
    const category = await first<{ key: string }>(c.env, 'SELECT key FROM shopping_categories WHERE key=?', input.category);
    if (!category) throw new ApiError(400, 'validation_failed', 'Unknown shopping category');
    const id = `admin:${input.term.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const position = (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM product_dictionary'))?.n ?? 0;
    await run(c.env, 'INSERT INTO product_dictionary (id,term,category,position) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET term=excluded.term, category=excluded.category, position=excluded.position', id, input.term.trim().toLowerCase(), input.category, position);
    await audit(c.env, c.get('userId'), 'life.dictionary.save', 'product_dictionary', id).run();
    return c.json({ id, term: input.term.trim().toLowerCase(), category: input.category }, 201);
  });

  /* ---------------------------------------------------------------- Phase 8.1 Intelligent Life studio ------ */
  register(app, { method: 'get', path: '/admin/life/registry', summary: 'Automation trigger and action registry, execution policy defaults and planning template categories (read-only definitions)', auth: 'admin' }, requireUser, overviewRead, async (c) => {
    return c.json({ triggers: automationTriggers, actions: automationActions, defaultExecutionPolicy, planningTemplateCategories, notice: 'Definitions are validated in code. Administrators can manage templates and catalogs; private couple automations are never visible.' });
  });

  register(app, { method: 'post', path: '/admin/life/automation/validate', summary: 'Validate an automation rule definition against the registry using synthetic owner context', auth: 'admin', body: z.object({ trigger: z.object({ type: z.string().max(80), config: z.record(z.string(), z.unknown()).optional() }), conditions: z.unknown().optional(), actions: z.array(z.object({ type: z.string().max(80), config: z.record(z.string(), z.unknown()).optional(), requiresConfirmation: z.boolean().optional() })).max(8), executionPolicy: z.record(z.string(), z.unknown()).optional(), scope: z.enum(['personal', 'shared']).optional(), timeZone: z.string().max(64).optional() }) }, requireUser, read, async (c) => {
    const input = await readBody(c, z.object({ trigger: z.object({ type: z.string().max(80), config: z.record(z.string(), z.unknown()).optional() }), conditions: z.unknown().optional(), actions: z.array(z.object({ type: z.string().max(80), config: z.record(z.string(), z.unknown()).optional(), requiresConfirmation: z.boolean().optional() })).max(8), executionPolicy: z.record(z.string(), z.unknown()).optional(), scope: z.enum(['personal', 'shared']).optional(), timeZone: z.string().max(64).optional() }));
    const validation = validateAutomationRule({
      trigger: { type: input.trigger.type, config: input.trigger.config ?? {} }, conditions: (input.conditions ?? null) as never,
      actions: input.actions as never, executionPolicy: { ...defaultExecutionPolicy, ...(input.executionPolicy ?? {}) } as never,
      timeZone: input.timeZone ?? 'UTC', scope: input.scope ?? 'personal',
    });
    return c.json({ validation, simulated: true, realActionsPerformed: 0 });
  });

  register(app, { method: 'get', path: '/admin/life/automation-templates', summary: 'List automation templates with version, status and provenance for the admin studio', auth: 'admin' }, requireUser, read, async (c) => {
    const q = validate(z.object({ category: z.string().max(60).optional(), status: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }), c.req.query());
    const where: string[] = ['1=1']; const args: unknown[] = [];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const items = await all<Record<string, unknown>>(c.env, `SELECT key,category,title,description,scope_suggestion,trigger_type,trigger_config,conditions,actions,execution_policy,art_key,status,version,provenance,license,updated_at FROM automation_templates WHERE ${where.join(' AND ')} ORDER BY category,key LIMIT ?`, ...args, q.limit);
    return c.json({ items: items.map((r) => ({ ...r, trigger_config: r.trigger_config ? JSON.parse(String(r.trigger_config)) : {}, conditions: r.conditions ? JSON.parse(String(r.conditions)) : null, actions: r.actions ? JSON.parse(String(r.actions)) : [], execution_policy: r.execution_policy ? JSON.parse(String(r.execution_policy)) : {} })) });
  });

  register(app, { method: 'post', path: '/admin/life/automation-templates', summary: 'Create or update an automation template draft with synthetic-safe definition validation, snapshot and audit', auth: 'admin', body: z.object({ key: z.string().trim().min(1).max(100).regex(/^[a-z0-9:_-]+$/), category: z.string().trim().min(1).max(60), title: z.string().trim().min(1).max(160), description: z.string().trim().max(2000), scopeSuggestion: z.enum(['personal', 'shared']).optional(), triggerType: z.string().trim().min(1).max(80), triggerConfig: z.record(z.string(), z.unknown()).optional(), conditions: z.unknown().optional(), actions: z.array(z.record(z.string(), z.unknown())).min(1).max(8), executionPolicy: z.record(z.string(), z.unknown()).optional(), artKey: z.string().trim().min(1).max(100), status: z.enum(['draft', 'in_review', 'published', 'archived']).optional(), provenance: z.string().trim().min(1).max(300), license: z.string().trim().min(1).max(300) }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, z.object({ key: z.string().trim().min(1).max(100).regex(/^[a-z0-9:_-]+$/), category: z.string().trim().min(1).max(60), title: z.string().trim().min(1).max(160), description: z.string().trim().max(2000), scopeSuggestion: z.enum(['personal', 'shared']).optional(), triggerType: z.string().trim().min(1).max(80), triggerConfig: z.record(z.string(), z.unknown()).optional(), conditions: z.unknown().optional(), actions: z.array(z.record(z.string(), z.unknown())).min(1).max(8), executionPolicy: z.record(z.string(), z.unknown()).optional(), artKey: z.string().trim().min(1).max(100), status: z.enum(['draft', 'in_review', 'published', 'archived']).optional(), provenance: z.string().trim().min(1).max(300), license: z.string().trim().min(1).max(300) }));
    const validation = validateAutomationRule({ trigger: { type: input.triggerType, config: input.triggerConfig ?? {} }, conditions: (input.conditions ?? null) as never, actions: input.actions as never, executionPolicy: { ...defaultExecutionPolicy, ...(input.executionPolicy ?? {}) } as never, timeZone: 'UTC', scope: input.scopeSuggestion ?? 'shared' });
    if (!validation.valid) throw new ApiError(400, 'validation_failed', validation.errors.join('; '));
    if (input.status === 'published' && (!input.provenance.trim() || !input.license.trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    const existing = await first<Record<string, unknown>>(c.env, 'SELECT * FROM automation_templates WHERE key=?', input.key);
    const version = (existing ? Number(existing.version) : 0) + 1;
    if (existing) await snapshot(c.env, 'automation_template', input.key, Number(existing.version), existing, c.get('userId'), 'Before update');
    const now = Date.now();
    await run(c.env, `INSERT INTO automation_templates (key,category,title,description,scope_suggestion,trigger_type,trigger_config,conditions,actions,execution_policy,art_key,status,version,provenance,license,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET category=excluded.category,title=excluded.title,description=excluded.description,scope_suggestion=excluded.scope_suggestion,trigger_type=excluded.trigger_type,trigger_config=excluded.trigger_config,conditions=excluded.conditions,actions=excluded.actions,execution_policy=excluded.execution_policy,art_key=excluded.art_key,status=excluded.status,version=excluded.version,provenance=excluded.provenance,license=excluded.license,updated_at=excluded.updated_at`,
      input.key, input.category, input.title, input.description, input.scopeSuggestion ?? 'shared', input.triggerType, JSON.stringify(input.triggerConfig ?? {}), input.conditions === undefined ? null : JSON.stringify(input.conditions), JSON.stringify(input.actions), JSON.stringify({ ...defaultExecutionPolicy, ...(input.executionPolicy ?? {}) }), input.artKey, input.status ?? 'draft', version, input.provenance, input.license, existing ? Number(existing.created_at) : now, now);
    await audit(c.env, c.get('userId'), 'life.automation_template.save', 'automation_template', input.key).run();
    return c.json({ key: input.key, version, status: input.status ?? 'draft', validation }, 201);
  });

  register(app, { method: 'post', path: '/admin/life/automation-templates/:key/status', summary: 'Publish, review, draft or archive an automation template with validation', auth: 'admin', body: lifeAdminStatusSchema }, requireUser, manage, async (c) => {
    const { status, note } = await readBody(c, lifeAdminStatusSchema);
    const key = c.req.param('key')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM automation_templates WHERE key=?', key);
    if (!row) throw notFound();
    if (status === 'published' && (!String(row.provenance).trim() || !String(row.license).trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    await snapshot(c.env, 'automation_template', key, Number(row.version), row, c.get('userId'), note || `Status ${status}`);
    const nextVersion = Number(row.version) + 1;
    await run(c.env, 'UPDATE automation_templates SET status=?, version=?, updated_at=? WHERE key=?', status, nextVersion, Date.now(), key);
    await audit(c.env, c.get('userId'), `life.automation_template.${status}`, 'automation_template', key).run();
    return c.json({ key, status, version: nextVersion });
  });

  register(app, { method: 'get', path: '/admin/life/planning-templates', summary: 'List planning templates with category, status and version', auth: 'admin' }, requireUser, read, async (c) => {
    const q = validate(z.object({ category: z.string().max(60).optional(), status: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(100).default(60) }), c.req.query());
    const where: string[] = ['1=1']; const args: unknown[] = [];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const items = await all<Record<string, unknown>>(c.env, `SELECT key,category,title,description,duration_days,cover_art_key,version,status,religious_guidance_review_required,provenance,license,updated_at FROM planning_templates WHERE ${where.join(' AND ')} ORDER BY category,key LIMIT ?`, ...args, q.limit);
    return c.json({ items });
  });

  register(app, { method: 'get', path: '/admin/life/planning-templates/:key', summary: 'One planning template with payload, modules and version history', auth: 'admin' }, requireUser, read, async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM planning_templates WHERE key=?', c.req.param('key')!);
    if (!row) throw notFound();
    const versions = await all<{ version: number; note: string | null; created_at: number; created_by: string | null }>(c.env, 'SELECT version,note,created_at,created_by FROM planning_template_versions WHERE template_key=? ORDER BY version DESC LIMIT 30', c.req.param('key')!);
    return c.json({ ...row, payload: row.payload ? JSON.parse(String(row.payload)) : {}, modules: row.modules ? JSON.parse(String(row.modules)) : {}, versions });
  });

  register(app, { method: 'post', path: '/admin/life/planning-templates', summary: 'Create or update a planning template with version history, validation and audit', auth: 'admin', body: z.object({ key: z.string().trim().min(1).max(100).regex(/^[a-z0-9:_-]+$/), category: z.string().trim().min(1).max(60), title: z.string().trim().min(1).max(160), description: z.string().trim().max(2000), durationDays: z.number().int().min(1).max(365).optional(), coverArtKey: z.string().trim().max(100).optional(), payload: z.record(z.string(), z.unknown()).optional(), modules: z.record(z.string(), z.unknown()), status: z.enum(['draft', 'in_review', 'published', 'archived']).optional(), religiousGuidanceReviewRequired: z.boolean().optional(), provenance: z.string().trim().min(1).max(300), license: z.string().trim().min(1).max(300) }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, z.object({ key: z.string().trim().min(1).max(100).regex(/^[a-z0-9:_-]+$/), category: z.string().trim().min(1).max(60), title: z.string().trim().min(1).max(160), description: z.string().trim().max(2000), durationDays: z.number().int().min(1).max(365).optional(), coverArtKey: z.string().trim().max(100).optional(), payload: z.record(z.string(), z.unknown()).optional(), modules: z.record(z.string(), z.unknown()), status: z.enum(['draft', 'in_review', 'published', 'archived']).optional(), religiousGuidanceReviewRequired: z.boolean().optional(), provenance: z.string().trim().min(1).max(300), license: z.string().trim().min(1).max(300) }));
    if (!(planningTemplateCategories as readonly string[]).includes(input.category)) throw new ApiError(400, 'validation_failed', 'Unknown planning template category');
    if (input.status === 'published' && (!input.provenance.trim() || !input.license.trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    const modules = input.modules as Record<string, unknown>;
    if (!Array.isArray(modules.tasks) || !Array.isArray(modules.milestones)) throw new ApiError(400, 'validation_failed', 'Modules must include tasks and milestones arrays');
    if (Array.isArray(modules.automationRuleKeys)) for (const key of modules.automationRuleKeys) {
      const tpl = await first<{ key: string }>(c.env, 'SELECT key FROM automation_templates WHERE key=?', String(key));
      if (!tpl) throw new ApiError(400, 'validation_failed', `Unknown automation template reference: ${String(key)}`);
    }
    const existing = await first<Record<string, unknown>>(c.env, 'SELECT * FROM planning_templates WHERE key=?', input.key);
    const version = (existing ? Number(existing.version) : 0) + 1;
    if (existing) await snapshot(c.env, 'planning_template', input.key, Number(existing.version), existing, c.get('userId'), 'Before update');
    const now = Date.now();
    await run(c.env, `INSERT INTO planning_templates (key,category,title,description,duration_days,cover_art_key,payload,modules,version,status,religious_guidance_review_required,provenance,license,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET category=excluded.category,title=excluded.title,description=excluded.description,duration_days=excluded.duration_days,cover_art_key=excluded.cover_art_key,payload=excluded.payload,modules=excluded.modules,version=excluded.version,status=excluded.status,religious_guidance_review_required=excluded.religious_guidance_review_required,provenance=excluded.provenance,license=excluded.license,updated_at=excluded.updated_at`,
      input.key, input.category, input.title, input.description, input.durationDays ?? 30, input.coverArtKey ?? null, JSON.stringify(input.payload ?? {}), JSON.stringify(modules), version, input.status ?? 'draft', input.religiousGuidanceReviewRequired ? 1 : 0, input.provenance, input.license, existing ? Number(existing.created_at) : now, now);
    await run(c.env, 'INSERT OR REPLACE INTO planning_template_versions (id,template_key,version,payload,modules,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), input.key, version, JSON.stringify(input.payload ?? {}), JSON.stringify(modules), 'Saved in admin studio', c.get('userId'), now);
    await audit(c.env, c.get('userId'), 'life.planning_template.save', 'planning_template', input.key).run();
    return c.json({ key: input.key, version, status: input.status ?? 'draft' }, 201);
  });

  register(app, { method: 'post', path: '/admin/life/planning-templates/:key/status', summary: 'Publish, review, draft or archive a planning template', auth: 'admin', body: lifeAdminStatusSchema }, requireUser, manage, async (c) => {
    const { status, note } = await readBody(c, lifeAdminStatusSchema);
    const key = c.req.param('key')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM planning_templates WHERE key=?', key);
    if (!row) throw notFound();
    if (status === 'published' && (!String(row.provenance).trim() || !String(row.license).trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    await snapshot(c.env, 'planning_template', key, Number(row.version), row, c.get('userId'), note || `Status ${status}`);
    const nextVersion = Number(row.version) + 1;
    await run(c.env, 'UPDATE planning_templates SET status=?, version=?, updated_at=? WHERE key=?', status, nextVersion, Date.now(), key);
    await run(c.env, 'INSERT OR REPLACE INTO planning_template_versions (id,template_key,version,payload,modules,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), key, nextVersion, String(row.payload), String(row.modules), note || `Status ${status}`, c.get('userId'), Date.now());
    await audit(c.env, c.get('userId'), `life.planning_template.${status}`, 'planning_template', key).run();
    return c.json({ key, status, version: nextVersion });
  });

  register(app, { method: 'post', path: '/admin/life/planning-templates/:key/rollback', summary: 'Rollback a planning template to a stored version as a new draft', auth: 'admin', body: lifeAdminRollbackSchema }, requireUser, manage, async (c) => {
    const { version } = await readBody(c, lifeAdminRollbackSchema);
    const key = c.req.param('key')!;
    const target = await first<{ payload: string; modules: string }>(c.env, 'SELECT payload,modules FROM planning_template_versions WHERE template_key=? AND version=?', key, version);
    if (!target) throw notFound();
    const current = await first<Record<string, unknown>>(c.env, 'SELECT * FROM planning_templates WHERE key=?', key);
    if (!current) throw notFound();
    await snapshot(c.env, 'planning_template', key, Number(current.version), current, c.get('userId'), `Rollback target v${version}`);
    const nextVersion = Number(current.version) + 1;
    await run(c.env, "UPDATE planning_templates SET payload=?, modules=?, status='draft', version=?, updated_at=? WHERE key=?", target.payload, target.modules, nextVersion, Date.now(), key);
    await run(c.env, 'INSERT OR REPLACE INTO planning_template_versions (id,template_key,version,payload,modules,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), key, nextVersion, target.payload, target.modules, `Rolled back from v${version}`, c.get('userId'), Date.now());
    await audit(c.env, c.get('userId'), 'life.planning_template.rollback', 'planning_template', key).run();
    return c.json({ key, restoredFrom: version, version: nextVersion, status: 'draft' });
  });

  register(app, { method: 'get', path: '/admin/life/ingredients', summary: 'Ingredient dictionary and conversion metadata', auth: 'admin' }, requireUser, read, async (c) => {
    const [ingredients, conversions] = await Promise.all([
      all(c.env, 'SELECT * FROM ingredient_dictionary ORDER BY name LIMIT 500'),
      all(c.env, 'SELECT * FROM ingredient_unit_conversions ORDER BY dimension,from_unit LIMIT 300'),
    ]);
    return c.json({ ingredients, conversions });
  });

  register(app, { method: 'post', path: '/admin/life/ingredients', summary: 'Add or update an ingredient dictionary entry with provenance', auth: 'admin', body: z.object({ name: z.string().trim().min(1).max(100), category: z.string().trim().min(1).max(40), defaultUnit: z.string().trim().max(30).optional(), densityGPerMl: z.number().positive().max(20).nullable().optional(), aliases: z.array(z.string().trim().max(60)).max(20).optional(), notes: z.string().trim().max(500).optional() }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, z.object({ name: z.string().trim().min(1).max(100), category: z.string().trim().min(1).max(40), defaultUnit: z.string().trim().max(30).optional(), densityGPerMl: z.number().positive().max(20).nullable().optional(), aliases: z.array(z.string().trim().max(60)).max(20).optional(), notes: z.string().trim().max(500).optional() }));
    const id = `ing:${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; const now = Date.now();
    await run(c.env, `INSERT INTO ingredient_dictionary (id,name,normalized_name,category,default_unit,density_g_per_ml,aliases,notes,status,provenance,license,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,'published','Admin-curated original entry','NOOR Together original work license v1',?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, normalized_name=excluded.normalized_name, category=excluded.category, default_unit=excluded.default_unit, density_g_per_ml=excluded.density_g_per_ml, aliases=excluded.aliases, notes=excluded.notes, updated_at=excluded.updated_at`,
      id, input.name, input.name.toLowerCase(), input.category, input.defaultUnit ?? null, input.densityGPerMl ?? null, JSON.stringify(input.aliases ?? []), input.notes ?? null, now, now);
    await audit(c.env, c.get('userId'), 'life.ingredient.save', 'ingredient_dictionary', id).run();
    return c.json({ id, name: input.name, updated: true }, 201);
  });

  register(app, { method: 'get', path: '/admin/life/calculators', summary: 'Financial calculator definitions and input schemas', auth: 'admin' }, requireUser, read, async (c) => {
    return c.json({ items: await all(c.env, 'SELECT * FROM financial_calculator_definitions ORDER BY key LIMIT 100') });
  });

  register(app, { method: 'put', path: '/admin/life/calculators/:key', summary: 'Update a calculator definition title, description, input schema or status', auth: 'admin', body: z.object({ title: z.string().trim().min(1).max(160).optional(), description: z.string().trim().max(1000).optional(), inputSchema: z.record(z.string(), z.unknown()).optional(), status: z.enum(['draft', 'published', 'archived']).optional() }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, z.object({ title: z.string().trim().min(1).max(160).optional(), description: z.string().trim().max(1000).optional(), inputSchema: z.record(z.string(), z.unknown()).optional(), status: z.enum(['draft', 'published', 'archived']).optional() }));
    const key = c.req.param('key')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM financial_calculator_definitions WHERE key=?', key);
    if (!row) throw notFound();
    await snapshot(c.env, 'calculator_definition', key, Number(row.version), row, c.get('userId'), 'Before update');
    await run(c.env, 'UPDATE financial_calculator_definitions SET title=?, description=?, input_schema=?, status=?, version=version+1, updated_at=? WHERE key=?',
      input.title ?? row.title, input.description ?? row.description, input.inputSchema ? JSON.stringify(input.inputSchema) : row.input_schema, input.status ?? row.status, Date.now(), key);
    await audit(c.env, c.get('userId'), 'life.calculator_definition.save', 'calculator_definition', key).run();
    return c.json({ key, updated: true });
  });

  register(app, { method: 'get', path: '/admin/life/routine-templates', summary: 'Household Autopilot routine templates with automation template references', auth: 'admin' }, requireUser, read, async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM household_routine_templates ORDER BY area,key LIMIT 200');
    return c.json({ items: rows.map((r) => ({ ...r, items: r.items ? JSON.parse(String(r.items)) : [], automation_template_keys: r.automation_template_keys ? JSON.parse(String(r.automation_template_keys)) : [] })) });
  });

  register(app, { method: 'get', path: '/admin/life/project-templates', summary: 'Life project templates for catalog administration (no private projects)', auth: 'admin' }, requireUser, read, async (c) => {
    return c.json({ items: await all(c.env, 'SELECT key,category,title,description,cover_art_key,version,status,provenance,license,updated_at FROM project_templates ORDER BY category,key LIMIT 100') });
  });

  register(app, { method: 'get', path: '/admin/life/celebration-templates', summary: 'Celebration templates for catalog administration (no private celebrations)', auth: 'admin' }, requireUser, read, async (c) => {
    return c.json({ items: await all(c.env, 'SELECT key,type,title,description,cover_art_key,version,status,provenance,license,updated_at FROM celebration_templates ORDER BY key LIMIT 100') });
  });

  register(app, { method: 'put', path: '/admin/life/settings/:key', summary: 'Update a content studio setting (drafts, publishing, localization, seasonal config)', auth: 'admin', body: z.object({ value: z.unknown() }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, z.object({ value: z.unknown() }));
    const key = c.req.param('key')!;
    if (!/^[a-z0-9_.-]{1,80}$/.test(key)) throw new ApiError(400, 'validation_failed', 'Invalid setting key');
    const now = Date.now();
    const existing = await first<{ value: string }>(c.env, 'SELECT value FROM life_admin_settings WHERE key=?', key);
    if (existing) await snapshot(c.env, 'setting', key, 1, existing.value, c.get('userId'), 'Before update');
    await run(c.env, 'INSERT INTO life_admin_settings (key,value,updated_by,updated_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at', key, JSON.stringify(input.value), c.get('userId'), now);
    await audit(c.env, c.get('userId'), 'life.setting.save', 'life_setting', key).run();
    return c.json({ key, updatedAt: now });
  });
}

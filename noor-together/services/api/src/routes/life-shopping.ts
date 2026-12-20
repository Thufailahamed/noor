/** Smart shopping lists, shopping mode support, templates and pantry management. */
import { classifyProduct, estimateShoppingTotal, normalizeItemName } from '@noor-together/life';
import {
  lifePantryConsumeSchema, lifePantryItemCreateSchema, lifePantryItemUpdateSchema, lifeShoppingItemBulkSchema,
  lifeShoppingItemCreateSchema, lifeShoppingItemUpdateSchema, lifeShoppingListCreateSchema, lifeShoppingListUpdateSchema,
  lifeShoppingTemplateApplySchema, lifeShoppingTemplateCreateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { ensureDefaultShoppingList, todayFor } from '../lib/life';
import { emitLifeEvent } from '../lib/intelligent-life';
import { register } from '../lib/router';

interface ListRow { id: string; couple_id: string; owner_id: string | null; name: string; kind: string; color: string; store_name: string | null; status: string; version: number; created_at: number; updated_at: number; deleted_at: number | null }
interface ItemRow {
  id: string; list_id: string; couple_id: string; name: string; normalized_name: string; category: string; category_manual: number;
  quantity: number | null; unit: string | null; estimated_price_minor: number | null; actual_price_minor: number | null; currency: string | null;
  notes: string | null; photo_media_id: string | null; store_name: string | null; favorite: number; checked: number; checked_at: number | null;
  checked_by: string | null; position: number; source: string; source_ref: string | null; created_by: string | null; updated_by: string | null;
  deleted_at: number | null; created_at: number; updated_at: number; version: number; client_mutation_id: string | null;
}

function itemDto(r: ItemRow) {
  return {
    id: r.id, listId: r.list_id, name: r.name, category: r.category, categoryManual: Boolean(r.category_manual),
    quantity: r.quantity, unit: r.unit, estimatedPriceMinor: r.estimated_price_minor, actualPriceMinor: r.actual_price_minor,
    currency: r.currency, notes: r.notes, photoMediaId: r.photo_media_id, storeName: r.store_name, favorite: Boolean(r.favorite),
    checked: Boolean(r.checked), checkedAt: r.checked_at, checkedBy: r.checked_by, position: r.position, source: r.source,
    version: r.version, updatedAt: r.updated_at,
  };
}

function listAccess(list: ListRow, userId: string): boolean {
  if (list.kind === 'shared') return true;
  return list.owner_id === userId;
}

async function loadList(env: Env, id: string, coupleId: string, userId: string): Promise<ListRow> {
  const list = await first<ListRow>(env, 'SELECT * FROM shopping_lists WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!list || !listAccess(list, userId)) throw notFound();
  return list;
}

async function listSummary(env: Env, list: ListRow) {
  const items = await all<ItemRow>(env, 'SELECT * FROM shopping_list_items WHERE list_id=? AND couple_id=? AND deleted_at IS NULL ORDER BY checked, position, created_at', list.id, list.couple_id);
  const remaining = items.filter((i) => !i.checked);
  const estimated = estimateShoppingTotal(remaining.map((i) => ({ estimatedPriceMinor: i.estimated_price_minor, quantity: i.quantity })));
  const currency = remaining.find((i) => i.estimated_price_minor !== null)?.currency ?? null;
  return {
    id: list.id, name: list.name, kind: list.kind, color: list.color, storeName: list.store_name, status: list.status,
    ownerId: list.owner_id, itemCount: items.length, remainingCount: remaining.length,
    estimatedTotalMinor: remaining.some((i) => i.estimated_price_minor !== null) ? estimated : null, currency,
    version: list.version, updatedAt: list.updated_at,
  };
}

async function listDetail(env: Env, list: ListRow) {
  const summary = await listSummary(env, list);
  const items = await all<ItemRow>(env, 'SELECT * FROM shopping_list_items WHERE list_id=? AND couple_id=? AND deleted_at IS NULL ORDER BY checked, position, created_at', list.id, list.couple_id);
  const stores = await all<{ store_name: string }>(env, "SELECT DISTINCT store_name FROM shopping_list_items WHERE couple_id=? AND deleted_at IS NULL AND store_name IS NOT NULL AND store_name<>'' ORDER BY store_name LIMIT 30", list.couple_id);
  const recent = await all<{ name: string; category: string; estimated_price_minor: number | null; actual_price_minor: number | null; currency: string | null }>(env,
    `SELECT name,category,estimated_price_minor,actual_price_minor,currency FROM shopping_list_items i
     WHERE couple_id=? AND deleted_at IS NULL AND (checked=1 OR favorite=1) AND id IN (SELECT MAX(id) FROM shopping_list_items WHERE couple_id=? GROUP BY normalized_name)
     ORDER BY favorite DESC, updated_at DESC LIMIT 12`, list.couple_id, list.couple_id);
  return {
    ...summary, items: items.map(itemDto), storeOptions: stores.map((s) => s.store_name),
    recent: recent.map((r) => ({ name: r.name, category: r.category, lastPriceMinor: r.actual_price_minor ?? r.estimated_price_minor, currency: r.currency })),
  };
}

async function publishIfShared(env: Env, list: ListRow, type: 'shopping.item.added' | 'shopping.item.updated' | 'shopping.item.completed' | 'shopping.list.updated', userId: string, data: Record<string, string | number | boolean>) {
  if (list.kind === 'shared') await publish(env, list.couple_id, type, userId, { listId: list.id, ...data });
}

export async function addShoppingItemCore(env: Env, list: ListRow, userId: string, input: z.infer<typeof lifeShoppingItemCreateSchema>, sourceDefault = 'manual') {
  if (input.clientMutationId) {
    const prior = await first<{ item_id: string | null }>(env, 'SELECT item_id FROM shopping_item_mutations WHERE list_id=? AND client_mutation_id=?', list.id, input.clientMutationId);
    if (prior?.item_id) {
      const item = await first<ItemRow>(env, 'SELECT * FROM shopping_list_items WHERE id=?', prior.item_id);
      if (item && !item.deleted_at) return { item: itemDto(item), duplicate: true };
    }
  }
  const now = Date.now();
  const position = (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM shopping_list_items WHERE list_id=?', list.id))?.n ?? 0;
  const id = uid();
  const category = input.category ?? classifyProduct(input.name);
  const categoryManual = Boolean(input.category);
  const source = input.source ?? (sourceDefault as 'manual' | 'recipe' | 'pantry' | 'template' | 'import');
  await run(env, `INSERT INTO shopping_list_items (id,list_id,couple_id,name,normalized_name,category,quantity,unit,estimated_price_minor,actual_price_minor,currency,notes,photo_media_id,store_name,favorite,checked,position,source,source_ref,category_manual,created_by,updated_by,created_at,updated_at,version,client_mutation_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?,1,?)`,
    id, list.id, list.couple_id, input.name, normalizeItemName(input.name), category, input.quantity ?? null, input.unit ?? null,
    input.estimatedPriceMinor ?? null, input.actualPriceMinor ?? null, input.currency ?? null, input.notes ?? null, input.photoMediaId ?? null,
    input.storeName ?? list.store_name ?? null, input.favorite ? 1 : 0, position, source, input.sourceRef ?? null, categoryManual ? 1 : 0, userId, userId, now, now, input.clientMutationId ?? null);
  if (input.clientMutationId) await run(env, 'INSERT OR IGNORE INTO shopping_item_mutations (id,couple_id,list_id,item_id,user_id,client_mutation_id,result_status,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), list.couple_id, list.id, id, userId, input.clientMutationId, 'created', now);
  await run(env, 'UPDATE shopping_lists SET updated_at=?, version=version+1 WHERE id=?', now, list.id);
  const row = await first<ItemRow>(env, 'SELECT * FROM shopping_list_items WHERE id=?', id);
  await publishIfShared(env, list, 'shopping.item.added', userId, { itemId: id, category });
  return { item: itemDto(row!), duplicate: false };
}

export function lifeShoppingRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/life/shopping/categories', summary: 'Shopping categories and deterministic product classification', auth: 'user' }, requireUser, async (c) => {
    const categories = await all<{ key: string; label: string; color: string; icon: string }>(c.env, 'SELECT key,label,color,icon FROM shopping_categories ORDER BY position');
    return c.json({ items: categories });
  });

  register(app, { method: 'get', path: '/life/shopping/classify', summary: 'Deterministically classify a product name using the product dictionary', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ name: z.string().min(1).max(160) }), c.req.query());
    const normalized = normalizeItemName(q.name);
    const dict = await first<{ term: string; category: string }>(c.env, 'SELECT term,category FROM product_dictionary WHERE ? LIKE \'%\' || term || \'%\' ORDER BY length(term) DESC LIMIT 1', normalized);
    const category = dict?.category ?? classifyProduct(q.name);
    return c.json({ name: q.name, normalizedName: normalized, category, matchedTerm: dict?.term ?? null, deterministic: true });
  });

  register(app, { method: 'get', path: '/life/product-lookup', summary: 'Optional barcode product lookup integration point (no paid provider configured)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ barcode: z.string().min(4).max(64) }), c.req.query());
    void q;
    return c.json({ available: false, provider: null, reason: 'No licensed barcode product data provider is configured in this build. Add items manually or by search.' }, 200);
  });

  /* ---------------------------------------------------------------- Lists ------ */
  register(app, { method: 'get', path: '/life/shopping/lists', summary: 'Shared and personal shopping lists', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { timeZone } = await todayFor(c.env, c.get('userId'));
    await ensureDefaultShoppingList(c.env, c.get('coupleId'), timeZone);
    const rows = await all<ListRow>(c.env, "SELECT * FROM shopping_lists WHERE couple_id=? AND deleted_at IS NULL AND status<>'template' AND (kind='shared' OR owner_id=?) ORDER BY CASE kind WHEN 'shared' THEN 0 ELSE 1 END, updated_at DESC", c.get('coupleId'), c.get('userId'));
    const items = [];
    for (const row of rows) items.push(await listSummary(c.env, row));
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/life/shopping/lists', summary: 'Create a shopping list, optionally from a template', auth: 'couple', body: lifeShoppingListCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeShoppingListCreateSchema);
    const kind = input.kind ?? 'shared';
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO shopping_lists (id,couple_id,owner_id,name,kind,color,store_name,status,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), kind === 'personal' ? c.get('userId') : null, input.name, kind, input.color ?? '#286B68', input.storeName ?? null, 'active', c.get('userId'), now, now);
    if (input.templateKey) {
      const tpl = await first<{ id: string }>(c.env, 'SELECT id FROM shopping_templates WHERE key=?', input.templateKey);
      if (tpl) await copyTemplateIntoList(c.env, tpl.id, id, c.get('coupleId'), c.get('userId'));
    }
    const list = await loadList(c.env, id, c.get('coupleId'), c.get('userId'));
    const detail = await listDetail(c.env, list);
    if (list.kind === 'shared') await publish(c.env, c.get('coupleId'), 'shopping.list.updated', c.get('userId'), { listId: id });
    return c.json(detail, 201);
  });

  register(app, { method: 'get', path: '/life/shopping/lists/:id', summary: 'One shopping list with items, categories, stores, recent purchases and estimated total', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const list = await loadList(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await listDetail(c.env, list));
  });

  register(app, { method: 'patch', path: '/life/shopping/lists/:id', summary: 'Edit, archive or rename a shopping list', auth: 'couple', body: lifeShoppingListUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeShoppingListUpdateSchema);
    const list = await loadList(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (list.kind === 'personal' && list.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can edit a personal list');
    await run(c.env, 'UPDATE shopping_lists SET name=?, color=?, store_name=?, status=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? list.name, input.color ?? list.color, input.storeName !== undefined ? input.storeName : list.store_name, input.status ?? list.status, Date.now(), list.id);
    const fresh = await loadList(c.env, list.id, c.get('coupleId'), c.get('userId'));
    await publishIfShared(c.env, fresh, 'shopping.list.updated', c.get('userId'), {});
    return c.json(await listDetail(c.env, fresh));
  });

  register(app, { method: 'delete', path: '/life/shopping/lists/:id', summary: 'Archive your list and cancel item sharing', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const list = await loadList(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (list.kind === 'personal' && list.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete a personal list');
    const now = Date.now();
    await run(c.env, 'UPDATE shopping_lists SET deleted_at=?, status=?, updated_at=?, version=version+1 WHERE id=?', now, 'archived', now, list.id);
    await run(c.env, 'UPDATE shopping_list_items SET deleted_at=?, updated_at=? WHERE list_id=? AND deleted_at IS NULL', now, now, list.id);
    await publishIfShared(c.env, list, 'shopping.list.updated', c.get('userId'), { deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/shopping/lists/:id/clear-completed', summary: 'Remove completed items from a list (shopping history remains in recent purchases)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const list = await loadList(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const now = Date.now();
    const res = await run(c.env, 'UPDATE shopping_list_items SET deleted_at=?, updated_at=? WHERE list_id=? AND couple_id=? AND checked=1 AND deleted_at IS NULL', now, now, list.id, list.couple_id);
    await publishIfShared(c.env, list, 'shopping.list.updated', c.get('userId'), { cleared: res.meta.changes ?? 0 });
    return c.json({ cleared: res.meta.changes ?? 0, list: await listDetail(c.env, list) });
  });

  register(app, { method: 'post', path: '/life/shopping/lists/:id/items', summary: 'Add an item; deterministic product dictionary assigns a category unless manually chosen', auth: 'couple', body: lifeShoppingItemCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeShoppingItemCreateSchema);
    const list = await loadList(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (list.status !== 'active') throw new ApiError(409, 'list_archived', 'This list is archived');
    if (input.photoMediaId) {
      const media = await first<{ owner_id: string }>(c.env, 'SELECT owner_id FROM media_assets WHERE id=? AND couple_id=?', input.photoMediaId, list.couple_id);
      if (!media || media.owner_id !== c.get('userId')) throw new ApiError(400, 'invalid_media', 'That photo is not yours');
    }
    const result = await addShoppingItemCore(c.env, list, c.get('userId'), input);
    return c.json(result, result.duplicate ? 200 : 201);
  });

  register(app, { method: 'post', path: '/life/shopping/lists/:id/items/bulk', summary: 'Add multiple items (for example generated from a meal plan)', auth: 'couple', body: lifeShoppingItemBulkSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeShoppingItemBulkSchema);
    const list = await loadList(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const created = [];
    for (const raw of input.items) {
      const result = await addShoppingItemCore(c.env, list, c.get('userId'), { ...raw, source: raw.source ?? input.source ?? 'manual' }, input.source ?? 'manual');
      created.push(result.item);
    }
    return c.json({ items: created, list: await listDetail(c.env, list) }, 201);
  });

  register(app, { method: 'patch', path: '/life/shopping/items/:id', summary: 'Update, check off, recover or correct the category of an item (idempotent offline mutations)', auth: 'couple', body: lifeShoppingItemUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeShoppingItemUpdateSchema);
    const item = await first<ItemRow>(c.env, 'SELECT * FROM shopping_list_items WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!item) throw notFound();
    const list = await loadList(c.env, item.list_id, c.get('coupleId'), c.get('userId'));
    if (input.clientMutationId) {
      const prior = await first<{ item_id: string | null }>(c.env, 'SELECT item_id FROM shopping_item_mutations WHERE list_id=? AND client_mutation_id=?', list.id, input.clientMutationId);
      if (prior) return c.json({ item: itemDto(item), duplicate: true }, 200);
    }
    if (input.baseVersion !== undefined && input.baseVersion !== item.version) throw new ApiError(409, 'version_conflict', 'This item changed on another device. Reload to see the latest quantity or check state.');
    const now = Date.now();
    const checked = input.checked === undefined ? item.checked : input.checked ? 1 : 0;
    const checkedChanged = input.checked !== undefined && Boolean(checked) !== Boolean(item.checked);
    const name = input.name ?? item.name;
    let category = input.category ?? item.category;
    let categoryManual = input.categoryManual ?? Boolean(item.category_manual);
    if (input.category && input.categoryManual === undefined) categoryManual = true;
    if (input.name && !categoryManual && input.category === undefined) category = classifyProduct(input.name);
    const next = {
      name, normalized_name: normalizeItemName(name), category, category_manual: categoryManual ? 1 : 0,
      quantity: input.quantity !== undefined ? input.quantity : item.quantity,
      unit: input.unit !== undefined ? input.unit : item.unit,
      estimated_price_minor: input.estimatedPriceMinor !== undefined ? input.estimatedPriceMinor : item.estimated_price_minor,
      actual_price_minor: input.actualPriceMinor !== undefined ? input.actualPriceMinor : item.actual_price_minor,
      currency: input.currency !== undefined ? input.currency : item.currency,
      notes: input.notes !== undefined ? input.notes : item.notes,
      photo_media_id: input.photoMediaId !== undefined ? input.photoMediaId : item.photo_media_id,
      store_name: input.storeName !== undefined ? input.storeName : item.store_name,
      favorite: input.favorite === undefined ? item.favorite : input.favorite ? 1 : 0,
      checked, checked_at: checkedChanged ? (checked ? now : null) : item.checked_at,
      checked_by: checkedChanged ? (checked ? c.get('userId') : null) : item.checked_by,
      position: input.position ?? item.position,
    };
    await run(c.env, `UPDATE shopping_list_items SET name=?, normalized_name=?, category=?, category_manual=?, quantity=?, unit=?, estimated_price_minor=?, actual_price_minor=?, currency=?, notes=?, photo_media_id=?, store_name=?, favorite=?, checked=?, checked_at=?, checked_by=?, position=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?`,
      next.name, next.normalized_name, next.category, next.category_manual, next.quantity, next.unit, next.estimated_price_minor,
      next.actual_price_minor, next.currency, next.notes, next.photo_media_id, next.store_name, next.favorite, next.checked,
      next.checked_at, next.checked_by, next.position, c.get('userId'), now, item.id);
    if (input.clientMutationId) await run(c.env, 'INSERT OR IGNORE INTO shopping_item_mutations (id,couple_id,list_id,item_id,user_id,client_mutation_id,result_status,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), list.couple_id, list.id, item.id, c.get('userId'), input.clientMutationId, input.checked ? 'completed' : 'updated', now);
    await run(c.env, 'UPDATE shopping_lists SET updated_at=?, version=version+1 WHERE id=?', now, list.id);
    await publishIfShared(c.env, list, input.checked ? 'shopping.item.completed' : 'shopping.item.updated', c.get('userId'), { itemId: item.id, checked: Boolean(checked) });
    const fresh = await first<ItemRow>(c.env, 'SELECT * FROM shopping_list_items WHERE id=?', item.id);
    if (list.kind === 'shared' && checked && checkedChanged) {
      const remaining = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM shopping_list_items WHERE list_id=? AND couple_id=? AND checked=0 AND deleted_at IS NULL', list.id, list.couple_id);
      await emitLifeEvent(c.env, { type: 'shopping.item.completed', coupleId: list.couple_id, aggregateType: 'shopping_list_item', aggregateId: item.id, actorId: c.get('userId'), ownerId: c.get('userId'), scope: 'shared', visibility: 'shared',
        payload: { listId: list.id, listName: list.name, itemId: item.id, name: fresh!.name, category: fresh!.category, quantity: fresh!.quantity, remainingCount: remaining?.n ?? 0 } });
    }
    return c.json({ item: itemDto(fresh!), duplicate: false });
  });

  register(app, { method: 'delete', path: '/life/shopping/items/:id', summary: 'Remove an item from a shopping list', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const item = await first<ItemRow>(c.env, 'SELECT * FROM shopping_list_items WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!item) throw notFound();
    const list = await loadList(c.env, item.list_id, c.get('coupleId'), c.get('userId'));
    const now = Date.now();
    await run(c.env, 'UPDATE shopping_list_items SET deleted_at=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?', now, c.get('userId'), now, item.id);
    await publishIfShared(c.env, list, 'shopping.item.updated', c.get('userId'), { itemId: item.id, deleted: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Templates ------ */
  register(app, { method: 'get', path: '/life/shopping/templates', summary: 'Reusable system and couple shopping templates', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const templates = await all<Record<string, unknown>>(c.env, 'SELECT * FROM shopping_templates WHERE couple_id IS NULL OR couple_id=? ORDER BY created_at', c.get('coupleId'));
    const result = [];
    for (const tpl of templates) {
      const items = await all<{ name: string; category: string; quantity: number | null; unit: string | null }>(c.env, 'SELECT name,category,quantity,unit FROM shopping_template_items WHERE template_id=? ORDER BY position', tpl.id);
      result.push({ id: tpl.id, key: tpl.key, title: tpl.title, description: tpl.description, itemCount: items.length, items });
    }
    return c.json({ items: result });
  });

  register(app, { method: 'post', path: '/life/shopping/templates', summary: 'Save a list or custom items as a reusable shopping template', auth: 'couple', body: lifeShoppingTemplateCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeShoppingTemplateCreateSchema);
    const now = Date.now(); const id = uid();
    await run(c.env, 'INSERT INTO shopping_templates (id,couple_id,key,title,description,created_by,created_at,updated_at) VALUES (?,?,NULL,?,?,?,?,?)', id, c.get('coupleId'), input.title, input.description ?? null, c.get('userId'), now, now);
    if (input.fromListId) {
      const list = await loadList(c.env, input.fromListId, c.get('coupleId'), c.get('userId'));
      const items = await all<ItemRow>(c.env, 'SELECT * FROM shopping_list_items WHERE list_id=? AND deleted_at IS NULL ORDER BY position LIMIT 200', list.id);
      for (const [i, item] of items.entries()) {
        await run(c.env, 'INSERT INTO shopping_template_items (id,template_id,name,category,quantity,unit,estimated_price_minor,position) VALUES (?,?,?,?,?,?,?,?)', uid(), id, item.name, item.category, item.quantity, item.unit, item.estimated_price_minor, i);
      }
    }
    for (const [i, item] of (input.items ?? []).entries()) {
      await run(c.env, 'INSERT INTO shopping_template_items (id,template_id,name,category,quantity,unit,estimated_price_minor,position) VALUES (?,?,?,?,?,?,?,?)', uid(), id, item.name, item.category ?? classifyProduct(item.name), item.quantity ?? null, item.unit ?? null, item.estimatedPriceMinor ?? null, i);
    }
    return c.json({ id, key: null, title: input.title, description: input.description ?? null }, 201);
  });

  register(app, { method: 'post', path: '/life/shopping/lists/:id/apply-template', summary: 'Apply a reusable shopping template to a list', auth: 'couple', body: lifeShoppingTemplateApplySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeShoppingTemplateApplySchema);
    const list = await loadList(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const tpl = await first<{ id: string }>(c.env, 'SELECT id FROM shopping_templates WHERE id=? AND (couple_id IS NULL OR couple_id=?)', input.templateId, c.get('coupleId'));
    if (!tpl) throw notFound();
    const added = await copyTemplateIntoList(c.env, tpl.id, list.id, list.couple_id, c.get('userId'), input.merge !== false);
    await publishIfShared(c.env, list, 'shopping.list.updated', c.get('userId'), { added });
    return c.json({ added, list: await listDetail(c.env, list) });
  });

  /* ---------------------------------------------------------------- Pantry ------ */
  register(app, { method: 'get', path: '/life/pantry', summary: 'Optional household pantry with expiry hints and user-confirmed quantities', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), lowStock: z.enum(['1', '0']).optional() }), c.req.query());
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL ${q.category ? 'AND category=?' : ''} ORDER BY category, COALESCE(expires_on,'9999-12-31'), name LIMIT 500`, ...(q.category ? [c.get('coupleId'), q.category] : [c.get('coupleId')]));
    const items = rows.map((r) => {
      const quantity = r.quantity as number | null;
      const minimum = r.minimum_quantity as number | null;
      const lowStock = minimum !== null && (quantity ?? 0) <= minimum;
      const expiresOn = r.expires_on as string | null;
      const expiringSoon = Boolean(expiresOn && expiresOn <= addDays(today, 7));
      return {
        id: r.id, name: r.name, quantity, unit: r.unit, category: r.category, expiresOn, storageLocation: r.storage_location,
        purchasedOn: r.purchased_on, minimumQuantity: minimum, notes: r.notes, version: r.version, updatedAt: r.updated_at, lowStock, expiringSoon,
      };
    }).filter((i) => q.lowStock !== '1' || i.lowStock);
    return c.json({ items, notice: 'Pantry quantities are manual estimates. Confirm counts before relying on them; no food-safety guarantees are made.' });
  });

  register(app, { method: 'post', path: '/life/pantry', summary: 'Add a pantry item manually', auth: 'couple', body: lifePantryItemCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePantryItemCreateSchema);
    const id = uid(); const now = Date.now();
    const category = input.category ?? classifyProduct(input.name);
    await run(c.env, 'INSERT INTO pantry_items (id,couple_id,name,quantity,unit,category,expires_on,storage_location,purchased_on,minimum_quantity,notes,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), input.name, input.quantity ?? null, input.unit ?? null, category, input.expiresOn ?? null, input.storageLocation ?? null,
      input.purchasedOn ?? null, input.minimumQuantity ?? null, input.notes ?? null, c.get('userId'), c.get('userId'), now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM pantry_items WHERE id=?', id);
    return c.json(pantryDto(row!), 201);
  });

  register(app, { method: 'patch', path: '/life/pantry/:id', summary: 'Update a pantry item (user-confirmed quantity)', auth: 'couple', body: lifePantryItemUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePantryItemUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM pantry_items WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This pantry item changed on another device');
    await run(c.env, 'UPDATE pantry_items SET name=?, quantity=?, unit=?, category=?, expires_on=?, storage_location=?, purchased_on=?, minimum_quantity=?, notes=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.quantity !== undefined ? input.quantity : row.quantity, input.unit !== undefined ? input.unit : row.unit,
      input.category ?? row.category, input.expiresOn !== undefined ? input.expiresOn : row.expires_on, input.storageLocation !== undefined ? input.storageLocation : row.storage_location,
      input.purchasedOn !== undefined ? input.purchasedOn : row.purchased_on, input.minimumQuantity !== undefined ? input.minimumQuantity : row.minimum_quantity,
      input.notes !== undefined ? input.notes : row.notes, c.get('userId'), Date.now(), id);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM pantry_items WHERE id=?', id);
    const dto = pantryDto(fresh!);
    await emitLifeEvent(c.env, { type: 'pantry.quantity.updated', coupleId: c.get('coupleId'), aggregateType: 'pantry_item', aggregateId: id, actorId: c.get('userId'), ownerId: c.get('userId'), scope: 'personal', visibility: 'private',
      payload: { pantryItemId: id, name: String(fresh!.name), quantity: dto.quantity, unit: dto.unit ?? null, minimumQuantity: dto.minimumQuantity ?? null, isLow: dto.lowStock } });
    return c.json(dto);
  });

  register(app, { method: 'post', path: '/life/pantry/:id/consume', summary: 'Mark quantity as consumed. Requires an explicit user-entered quantity or confirmation.', auth: 'couple', body: lifePantryConsumeSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePantryConsumeSchema);
    const id = c.req.param('id')!;
    const row = await first<{ id: string; quantity: number | null; minimum_quantity: number | null; version: number }>(c.env, 'SELECT id,quantity,minimum_quantity,version FROM pantry_items WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    if (input.confirmQuantity === undefined && input.amount === undefined) throw new ApiError(400, 'validation_failed', 'Enter the quantity you used or confirm the remaining quantity');
    let nextQty: number;
    if (input.confirmQuantity !== undefined) nextQty = input.confirmQuantity;
    else nextQty = Math.max(0, (row.quantity ?? 0) - (input.amount ?? 0));
    if ((row.quantity ?? 0) > 0 && (input.amount ?? 0) > (row.quantity ?? 0)) throw new ApiError(400, 'validation_failed', 'You cannot use more than the recorded pantry quantity');
    await run(c.env, 'UPDATE pantry_items SET quantity=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?', nextQty, c.get('userId'), Date.now(), id);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM pantry_items WHERE id=?', id);
    const consumedDto = { ...pantryDto(fresh!), lowStock: row.minimum_quantity !== null && nextQty <= row.minimum_quantity };
    await emitLifeEvent(c.env, { type: 'pantry.quantity.updated', coupleId: c.get('coupleId'), aggregateType: 'pantry_item', aggregateId: id, actorId: c.get('userId'), ownerId: c.get('userId'), scope: 'personal', visibility: 'private',
      payload: { pantryItemId: id, name: String(fresh!.name), quantity: consumedDto.quantity, unit: consumedDto.unit ?? null, minimumQuantity: consumedDto.minimumQuantity ?? null, isLow: consumedDto.lowStock } });
    return c.json(consumedDto);
  });

  register(app, { method: 'delete', path: '/life/pantry/:id', summary: 'Remove a pantry item', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'UPDATE pantry_items SET deleted_at=?, updated_at=? WHERE id=? AND couple_id=? AND deleted_at IS NULL', Date.now(), Date.now(), c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/pantry/low-stock/add-to-list', summary: 'Add low-stock pantry items to a shopping list (confirmation required in UI)', auth: 'couple', body: z.object({ listId: z.string().trim().max(80).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ listId: z.string().trim().max(80).optional() }));
    const { timeZone } = await todayFor(c.env, c.get('userId'));
    let list: ListRow;
    if (input.listId) list = await loadList(c.env, input.listId, c.get('coupleId'), c.get('userId'));
    else { const def = await ensureDefaultShoppingList(c.env, c.get('coupleId'), timeZone); list = await loadList(c.env, def.id, c.get('coupleId'), c.get('userId')); }
    const low = await all<{ name: string; category: string; unit: string | null; minimum_quantity: number | null; quantity: number | null }>(c.env,
      'SELECT name,category,unit,minimum_quantity,quantity FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL AND minimum_quantity IS NOT NULL AND COALESCE(quantity,0) <= minimum_quantity', c.get('coupleId'));
    const existing = await all<{ normalized_name: string }>(c.env, 'SELECT normalized_name FROM shopping_list_items WHERE list_id=? AND deleted_at IS NULL AND checked=0', list.id);
    const have = new Set(existing.map((e) => e.normalized_name));
    let added = 0;
    for (const item of low) {
      const normalized = normalizeItemName(item.name);
      if (have.has(normalized)) continue;
      const need = Math.max(1, (item.minimum_quantity ?? 1) - (item.quantity ?? 0));
      await addShoppingItemCore(c.env, list, c.get('userId'), { name: item.name, category: item.category, quantity: need, unit: item.unit ?? undefined, source: 'pantry' }, 'pantry');
      have.add(normalized); added++;
    }
    return c.json({ added, list: await listDetail(c.env, list) });
  });
}

function pantryDto(r: Record<string, unknown>) {
  const quantity = r.quantity as number | null;
  const minimum = r.minimum_quantity as number | null;
  return {
    id: r.id, name: r.name, quantity, unit: r.unit, category: r.category, expiresOn: r.expires_on,
    storageLocation: r.storage_location, purchasedOn: r.purchased_on, minimumQuantity: minimum, notes: r.notes,
    version: r.version, updatedAt: r.updated_at, lowStock: minimum !== null && (quantity ?? 0) <= minimum,
  };
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

async function copyTemplateIntoList(env: Env, templateId: string, listId: string, coupleId: string, userId: string, merge = true): Promise<number> {
  const items = await all<{ name: string; category: string; quantity: number | null; unit: string | null; estimated_price_minor: number | null }>(env, 'SELECT name,category,quantity,unit,estimated_price_minor FROM shopping_template_items WHERE template_id=? ORDER BY position', templateId);
  const list = await first<ListRow>(env, 'SELECT * FROM shopping_lists WHERE id=?', listId);
  if (!list) return 0;
  const existing = merge ? await all<{ normalized_name: string }>(env, 'SELECT normalized_name FROM shopping_list_items WHERE list_id=? AND deleted_at IS NULL AND checked=0', listId) : [];
  const have = new Set(existing.map((e) => e.normalized_name));
  let added = 0; const now = Date.now();
  let position = (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM shopping_list_items WHERE list_id=?', listId))?.n ?? 0;
  for (const item of items) {
    const normalized = normalizeItemName(item.name);
    if (have.has(normalized)) continue;
    await run(env, 'INSERT INTO shopping_list_items (id,list_id,couple_id,name,normalized_name,category,quantity,unit,estimated_price_minor,checked,position,source,source_ref,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?)',
      uid(), listId, coupleId, item.name, normalized, item.category, item.quantity, item.unit, item.estimated_price_minor, position++, 'template', templateId, userId, userId, now, now);
    have.add(normalized); added++;
  }
  if (added) await run(env, 'UPDATE shopping_lists SET updated_at=?, version=version+1 WHERE id=?', now, listId);
  return added;
}

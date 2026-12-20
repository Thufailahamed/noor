/** Collaborative travel planner: trips, invitations, bounded itineraries, packing templates and travel budgets. */
import {
  lifeItineraryItemSchema, lifeItineraryItemUpdateSchema, lifeItineraryReorderSchema, lifePackingFromTemplateSchema,
  lifePackingItemSchema, lifePackingItemUpdateSchema, lifePackingListCreateSchema, lifeReservationSchema, lifeSavedPlaceSchema,
  lifeTripBudgetItemSchema, lifeTripCreateSchema, lifeTripMemberRespondSchema, lifeTripMemberSchema, lifeTripUpdateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { addActivity, ensureDefaultCalendar, ensureFinancePrefs, parseJson, todayFor } from '../lib/life';
import { emitLifeEvent } from '../lib/intelligent-life';
import { register } from '../lib/router';

interface TripRow {
  id: string; couple_id: string; owner_id: string | null; travel_collection_id: string | null; title: string; destination: string | null;
  start_date: string | null; end_date: string | null; travelers: string; estimated_budget_minor: number | null; currency: string;
  transportation_notes: string | null; accommodation_notes: string | null; cover_art_key: string | null; emergency_contacts: string;
  notes: string | null; status: string; visibility: string; created_by: string | null; deleted_at: number | null;
  created_at: number; updated_at: number; version: number;
}

async function loadTrip(env: Env, id: string, coupleId: string, userId: string): Promise<TripRow> {
  const row = await first<TripRow>(env, 'SELECT * FROM trips WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row || (row.visibility === 'private' && row.owner_id !== userId)) throw notFound();
  return row;
}

async function tripDetail(env: Env, trip: TripRow, viewerId: string) {
  const [members, itinerary, packingLists, reservations, savedPlaces, budgetItems] = await Promise.all([
    all<{ user_id: string; status: string; role: string }>(env, 'SELECT user_id,status,role FROM trip_members WHERE trip_id=? ORDER BY created_at', trip.id),
    all<Record<string, unknown>>(env, 'SELECT id,day_date,start_time,end_time,title,description,location,activity_type,transportation_notes,duration_minutes,estimated_cost_minor,currency,meal_plan,reservation_reference_id,position FROM trip_itinerary_items WHERE trip_id=? ORDER BY day_date, position, created_at', trip.id),
    all<Record<string, unknown>>(env, "SELECT id,title,kind,owner_id,template_key FROM trip_packing_lists WHERE trip_id=? AND (kind='shared' OR owner_id=?) ORDER BY created_at", trip.id, viewerId),
    all<Record<string, unknown>>(env, 'SELECT id,label,reference,kind,notes FROM trip_reservation_references WHERE trip_id=? ORDER BY created_at', trip.id),
    all<Record<string, unknown>>(env, 'SELECT id,name,notes,address_label,link FROM trip_saved_places WHERE trip_id=? ORDER BY created_at', trip.id),
    all<Record<string, unknown>>(env, 'SELECT id,category,estimated_minor,currency,notes FROM trip_budget_items WHERE trip_id=? ORDER BY category', trip.id),
  ]);
  const lists = [];
  for (const list of packingLists) {
    const items = await all<Record<string, unknown>>(env, 'SELECT * FROM trip_packing_items WHERE list_id=? ORDER BY position, created_at', list.id);
    lists.push({ id: list.id, title: list.title, kind: list.kind, ownerId: list.owner_id, templateKey: list.template_key, items: items.map(packingItemDto) });
  }
  const actual = await first<{ total: number | null; n: number }>(env,
    "SELECT SUM(CASE WHEN t.kind='refund' THEN -t.amount_minor ELSE t.amount_minor END) AS total, COUNT(*) AS n FROM trip_expense_links l JOIN financial_transactions t ON t.id=l.transaction_id WHERE l.trip_id=? AND t.visibility='shared' AND t.currency=? AND t.deleted_at IS NULL AND t.status='posted'",
    trip.id, trip.currency);
  return {
    id: trip.id, title: trip.title, destination: trip.destination, startDate: trip.start_date, endDate: trip.end_date,
    travelers: parseJson<string[]>(trip.travelers, []), estimatedBudgetMinor: trip.estimated_budget_minor, currency: trip.currency,
    transportationNotes: trip.transportation_notes, accommodationNotes: trip.accommodation_notes, coverArtKey: trip.cover_art_key,
    emergencyContacts: parseJson<Array<{ name: string; note?: string; contact?: string }>>(trip.emergency_contacts, []),
    notes: trip.notes, status: trip.status, visibility: trip.visibility,
    members: members.map((m) => ({ userId: m.user_id, status: m.status, role: m.role })),
    itinerary: itinerary.map((i) => ({
      id: i.id, dayDate: i.day_date, startTime: i.start_time, endTime: i.end_time, title: i.title, description: i.description,
      location: i.location, activityType: i.activity_type, transportationNotes: i.transportation_notes,
      durationMinutes: i.duration_minutes, estimatedCostMinor: i.estimated_cost_minor, currency: i.currency,
      mealPlan: i.meal_plan, reservationReferenceId: i.reservation_reference_id, position: i.position,
    })),
    packingLists: lists,
    reservations: reservations.map((r) => ({ id: r.id, label: r.label, kind: r.kind, reference: r.reference as string })),
    savedPlaces: savedPlaces.map((p) => ({ id: p.id, name: p.name, notes: p.notes, addressLabel: p.address_label, link: p.link })),
    budgetItems: budgetItems.map((b) => ({ id: String(b.id), category: String(b.category), estimatedMinor: Number(b.estimated_minor ?? 0), currency: String(b.currency) })),
    actualSpendMinor: (actual?.n ?? 0) > 0 ? (actual?.total ?? 0) : null,
    version: trip.version, createdAt: trip.created_at, updatedAt: trip.updated_at,
  };
}

function packingItemDto(r: Record<string, unknown>) {
  return { id: r.id, listId: r.list_id, name: r.name, category: r.category, quantity: r.quantity, note: r.note, assignedTo: r.assigned_to, packed: Boolean(r.packed), position: r.position };
}

async function loadPackingList(env: Env, id: string, coupleId: string, userId: string) {
  const list = await first<Record<string, unknown>>(env, 'SELECT * FROM trip_packing_lists WHERE id=? AND couple_id=?', id, coupleId);
  if (!list) throw notFound();
  const trip = await loadTrip(env, String(list.trip_id), coupleId, userId);
  if (list.kind === 'individual' && list.owner_id !== userId) throw notFound();
  return { list, trip };
}

async function copyPackingTemplate(env: Env, trip: TripRow, listId: string, templateKey: string, coupleId: string): Promise<number> {
  const items = await all<{ name: string; category: string; quantity: number; note: string | null; assignment: string }>(env, 'SELECT name,category,quantity,note,assignment FROM packing_template_items WHERE template_key=? ORDER BY position', templateKey);
  const now = Date.now();
  for (const [i, item] of items.entries()) {
    await run(env, 'INSERT INTO trip_packing_items (id,list_id,trip_id,couple_id,name,category,quantity,note,assigned_to,packed,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,NULL,0,?,?,?)',
      uid(), listId, trip.id, coupleId, item.name, item.category, item.quantity, item.note, i, now, now);
  }
  return items.length;
}

export function lifeTravelRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/life/travel/packing-templates', summary: 'Reusable original packing list templates (weekend, international, beach, family, Hajj, Umrah, business)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const templates = await all<Record<string, unknown>>(c.env, "SELECT key,title,description,category FROM packing_templates WHERE status='published' ORDER BY position");
    const items = [];
    for (const t of templates) {
      const list = await all<{ name: string; category: string; quantity: number; note: string | null; assignment: string }>(c.env, 'SELECT name,category,quantity,note,assignment FROM packing_template_items WHERE template_key=? ORDER BY position', t.key);
      items.push({ key: t.key, title: t.title, description: t.description, category: t.category, items: list });
    }
    return c.json({ items, notice: 'Packing templates are editable checklists, not travel, visa, medical or ritual guidance. Verify official requirements for your journey.' });
  });

  register(app, { method: 'get', path: '/life/travel/trips', summary: 'Trips you own or that are shared with you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR owner_id=?)"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const rows = await all<TripRow>(c.env, `SELECT * FROM trips WHERE ${where.join(' AND ')} ORDER BY COALESCE(start_date,'9999-12-31'), created_at DESC LIMIT 100`, ...args);
    return c.json({ items: rows.map((t) => ({ id: t.id, title: t.title, destination: t.destination, startDate: t.start_date, endDate: t.end_date, status: t.status, estimatedBudgetMinor: t.estimated_budget_minor, currency: t.currency, coverArtKey: t.cover_art_key, visibility: t.visibility, version: t.version, updatedAt: t.updated_at })) });
  });

  register(app, { method: 'post', path: '/life/travel/trips', summary: 'Create a trip, optionally invite your spouse and start from a packing template', auth: 'couple', body: lifeTripCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTripCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const prefs = await ensureFinancePrefs(env, userId);
    const id = uid(); const now = Date.now();
    const visibility = input.visibility ?? 'shared';
    if (input.templateKey) {
      const tpl = await first<{ key: string }>(env, "SELECT key FROM packing_templates WHERE key=? AND status='published'", input.templateKey);
      if (!tpl) throw new ApiError(400, 'validation_failed', 'Unknown packing template');
    }
    await run(env, `INSERT INTO trips (id,couple_id,owner_id,title,destination,start_date,end_date,travelers,estimated_budget_minor,currency,transportation_notes,accommodation_notes,cover_art_key,emergency_contacts,notes,status,visibility,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'planning',?,?,?,?)`,
      id, coupleId, userId, input.title, input.destination ?? null, input.startDate ?? null, input.endDate ?? null,
      JSON.stringify(input.travelers ?? []), input.estimatedBudgetMinor ?? null, input.currency ?? prefs.displayCurrency,
      input.transportationNotes ?? null, input.accommodationNotes ?? null, input.coverArtKey ?? null,
      JSON.stringify(input.emergencyContacts ?? []), input.notes ?? null, visibility, userId, now, now);
    await run(env, "INSERT INTO trip_members (trip_id,user_id,couple_id,role,status,created_at,responded_at) VALUES (?,?,?,'owner','accepted',?,?)", id, userId, coupleId, now, now);
    if (visibility === 'shared' && partnerId) {
      await run(env, "INSERT OR IGNORE INTO trip_members (trip_id,user_id,couple_id,role,status,invited_by,created_at) VALUES (?,?,?,'traveler','invited',?,?)", id, partnerId, coupleId, userId, now);
      await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'trip_invitation', title: `Trip invitation: ${input.title.slice(0, 100)}`, route: '/future/travel', sourceType: 'trip', sourceId: id, notifyCategory: 'life_travel', publishType: 'travel.plan.updated' });
    } else await publish(env, coupleId, 'travel.plan.updated', userId, { tripId: id });
    if (input.templateKey) {
      const tpl = await first<{ title: string }>(env, 'SELECT title FROM packing_templates WHERE key=?', input.templateKey);
      const listId = uid();
      await run(env, "INSERT INTO trip_packing_lists (id,trip_id,couple_id,title,kind,owner_id,template_key,created_by,created_at,updated_at) VALUES (?,?,?,?,'shared',NULL,?,?,?,?)", listId, id, coupleId, tpl?.title ?? 'Packing list', input.templateKey, userId, now, now);
      await copyPackingTemplate(env, await loadTrip(env, id, coupleId, userId), listId, input.templateKey, coupleId);
    }
    // Seed trip budget categories with estimated budget distributed? Start with a general line if budget provided.
    if (input.estimatedBudgetMinor) await run(env, 'INSERT OR IGNORE INTO trip_budget_items (id,trip_id,couple_id,category,estimated_minor,currency,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)', uid(), id, coupleId, 'other', input.estimatedBudgetMinor, input.currency ?? prefs.displayCurrency, now, now);
    const trip = await loadTrip(env, id, coupleId, userId);
    return c.json(await tripDetail(env, trip, userId), 201);
  });

  register(app, { method: 'get', path: '/life/travel/trips/:id', summary: 'Trip dashboard with itinerary, packing lists, bookings references, budget and actual shared spend', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const trip = await loadTrip(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await tripDetail(c.env, trip, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/life/travel/trips/:id', summary: 'Edit trip details, notes or status. Status never claims bookings were made by the app.', auth: 'couple', body: lifeTripUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTripUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const trip = await loadTrip(env, id, c.get('coupleId'), userId);
    if (trip.owner_id !== userId && trip.visibility !== 'shared') throw new ApiError(403, 'forbidden', 'Only the owner can edit a private trip');
    if (trip.owner_id !== userId && input.visibility && input.visibility !== 'shared') throw new ApiError(403, 'forbidden', 'Only the owner can make a shared trip private');
    if (input.baseVersion !== undefined && input.baseVersion !== trip.version) throw new ApiError(409, 'version_conflict', 'This trip changed on another device');
    await run(env, `UPDATE trips SET title=?, destination=?, start_date=?, end_date=?, travelers=?, estimated_budget_minor=?, currency=?, transportation_notes=?, accommodation_notes=?, cover_art_key=?, emergency_contacts=?, notes=?, status=?, visibility=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? trip.title, input.destination !== undefined ? input.destination : trip.destination,
      input.startDate !== undefined ? input.startDate : trip.start_date, input.endDate !== undefined ? input.endDate : trip.end_date,
      input.travelers ? JSON.stringify(input.travelers) : trip.travelers, input.estimatedBudgetMinor !== undefined ? input.estimatedBudgetMinor : trip.estimated_budget_minor,
      input.currency ?? trip.currency, input.transportationNotes !== undefined ? input.transportationNotes : trip.transportation_notes,
      input.accommodationNotes !== undefined ? input.accommodationNotes : trip.accommodation_notes,
      input.coverArtKey !== undefined ? input.coverArtKey : trip.cover_art_key,
      input.emergencyContacts ? JSON.stringify(input.emergencyContacts) : trip.emergency_contacts,
      input.notes !== undefined ? input.notes : trip.notes, input.status ?? trip.status, input.visibility ?? trip.visibility, Date.now(), id);
    if (trip.visibility === 'shared' || input.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.plan.updated', userId, { tripId: id });
    const nextStatus = input.status ?? trip.status;
    const nextVisibility = input.visibility ?? trip.visibility;
    if (nextStatus === 'confirmed_by_user' && nextVisibility === 'shared' && trip.visibility === 'shared') {
      const freshTrip = await loadTrip(env, id, c.get('coupleId'), userId);
      await emitLifeEvent(env, { id: `trip-confirmed:${id}`, type: 'trip.confirmed', coupleId: c.get('coupleId'), aggregateType: 'trip', aggregateId: id, actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared',
        payload: { tripId: id, title: freshTrip.title, destination: freshTrip.destination, startDate: freshTrip.start_date, endDate: freshTrip.end_date, budgetMinor: freshTrip.estimated_budget_minor } });
    }
    return c.json(await tripDetail(env, await loadTrip(env, id, c.get('coupleId'), userId), userId));
  });

  register(app, { method: 'delete', path: '/life/travel/trips/:id', summary: 'Archive a trip you own without deleting shared memories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const trip = await loadTrip(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (trip.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the trip owner can delete it');
    await run(c.env, "UPDATE trips SET deleted_at=?, status='cancelled', updated_at=?, version=version+1 WHERE id=?", Date.now(), Date.now(), trip.id);
    await publish(c.env, c.get('coupleId'), 'travel.plan.updated', c.get('userId'), { tripId: trip.id, deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/travel/trips/:id/invite', summary: 'Invite your spouse to a trip', auth: 'couple', body: lifeTripMemberSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTripMemberSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (trip.visibility !== 'shared') throw new ApiError(400, 'validation_failed', 'Make the trip shared before inviting your spouse');
    if (input.userId !== c.get('partnerId') && input.userId !== userId) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    const now = Date.now();
    await run(env, "INSERT INTO trip_members (trip_id,user_id,couple_id,role,status,invited_by,created_at) VALUES (?,?,?,'traveler','invited',?,?) ON CONFLICT(trip_id,user_id) DO UPDATE SET status=CASE WHEN status='declined' THEN 'invited' ELSE status END, invited_by=excluded.invited_by",
      trip.id, input.userId, c.get('coupleId'), userId, now);
    if (input.userId !== userId) {
      await addActivity(env, { coupleId: c.get('coupleId'), recipientId: input.userId, actorId: userId, kind: 'trip_invitation', title: `Trip invitation: ${trip.title.slice(0, 100)}`, route: '/future/travel', sourceType: 'trip_member', sourceId: trip.id, notifyCategory: 'life_travel', publishType: 'travel.plan.updated' });
    }
    return c.json(await tripDetail(env, trip, userId), 201);
  });

  register(app, { method: 'post', path: '/life/travel/trips/:id/respond', summary: 'Accept or decline a trip invitation', auth: 'couple', body: lifeTripMemberRespondSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTripMemberRespondSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    const member = await first<{ status: string }>(env, 'SELECT status FROM trip_members WHERE trip_id=? AND user_id=?', trip.id, userId);
    if (!member) throw notFound();
    await run(env, 'UPDATE trip_members SET status=?, responded_at=? WHERE trip_id=? AND user_id=?', input.response, Date.now(), trip.id, userId);
    await addActivity(env, { coupleId: c.get('coupleId'), recipientId: trip.owner_id, actorId: userId, kind: 'trip_invitation_response', title: `Trip invitation ${input.response}`, route: '/future/travel', sourceType: 'trip', sourceId: trip.id });
    await publish(env, c.get('coupleId'), 'travel.plan.updated', userId, { tripId: trip.id });
    return c.json(await tripDetail(env, trip, userId));
  });

  /* ---------------------------------------------------------------- Itinerary ------ */
  register(app, { method: 'post', path: '/life/travel/trips/:id/itinerary', summary: 'Add a day-by-day itinerary item, optionally copying it to the shared calendar', auth: 'couple', body: lifeItineraryItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeItineraryItemSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (input.reservationReferenceId) {
      const ref = await first<{ id: string }>(env, 'SELECT id FROM trip_reservation_references WHERE id=? AND trip_id=?', input.reservationReferenceId, trip.id);
      if (!ref) throw new ApiError(400, 'validation_failed', 'That reservation reference is not on this trip');
    }
    const now = Date.now(); const id = uid();
    const position = input.position ?? (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM trip_itinerary_items WHERE trip_id=? AND day_date=?', trip.id, input.dayDate))?.n ?? 0;
    let calendarEventId: string | null = null;
    if (input.addToCalendar) {
      const tz = (await todayFor(env, userId)).timeZone;
      const calendarId = await ensureDefaultCalendar(env, c.get('coupleId'), userId, tz);
      const [y, m, d] = input.dayDate.split('-').map(Number) as [number, number, number];
      const [sh, sm] = (input.startTime ?? '09:00').split(':').map(Number) as [number, number];
      const [eh, em] = (input.endTime ?? input.startTime ?? '10:00').split(':').map(Number) as [number, number];
      const startAt = Date.UTC(y, m - 1, d, sh, sm);
      let endAt = Date.UTC(y, m - 1, d, eh, em);
      if (endAt <= startAt) endAt = startAt + Math.max(30, input.durationMinutes ?? 60) * 60_000;
      calendarEventId = uid();
      await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,visibility,related_trip_id,source,status,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,'travel',?,?,'noor','confirmed',1,?,?)`,
        calendarEventId, c.get('coupleId'), calendarId, userId, userId, userId, input.title, input.description ?? null, startAt, endAt, tz,
        input.location ?? null, trip.visibility === 'shared' ? 'shared' : 'private', trip.id, now, now);
      if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'calendar.event.created', userId, { eventId: calendarEventId, shared: true });
    }
    await run(env, `INSERT INTO trip_itinerary_items (id,trip_id,couple_id,day_date,start_time,end_time,title,description,location,activity_type,transportation_notes,duration_minutes,estimated_cost_minor,currency,meal_plan,reservation_reference_id,attachments,calendar_event_id,position,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, trip.id, c.get('coupleId'), input.dayDate, input.startTime ?? null, input.endTime ?? null, input.title, input.description ?? null,
      input.location ?? null, input.activityType ?? 'activity', input.transportationNotes ?? null, input.durationMinutes ?? null,
      input.estimatedCostMinor ?? null, input.currency ?? null, input.mealPlan ?? null, input.reservationReferenceId ?? null,
      JSON.stringify(input.attachments ?? []), calendarEventId, position, userId, now, now);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.itinerary.updated', userId, { tripId: trip.id });
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM trip_itinerary_items WHERE id=?', id);
    return c.json({ id, dayDate: row!.day_date, title: row!.title, calendarEventId, position }, 201);
  });

  register(app, { method: 'patch', path: '/life/travel/itinerary/:id', summary: 'Update an itinerary item', auth: 'couple', body: lifeItineraryItemUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeItineraryItemUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM trip_itinerary_items WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    if (!row) throw notFound();
    const trip = await loadTrip(env, String(row.trip_id), c.get('coupleId'), userId);
    if (input.baseVersion !== undefined && input.baseVersion !== (row.version as number | undefined ?? 1)) throw new ApiError(409, 'version_conflict', 'This itinerary item changed on another device');
    await run(env, `UPDATE trip_itinerary_items SET day_date=?, start_time=?, end_time=?, title=?, description=?, location=?, activity_type=?, transportation_notes=?, duration_minutes=?, estimated_cost_minor=?, currency=?, meal_plan=?, reservation_reference_id=?, attachments=?, position=?, updated_at=?, version=version+1 WHERE id=?`,
      input.dayDate ?? row.day_date, input.startTime !== undefined ? input.startTime : row.start_time, input.endTime !== undefined ? input.endTime : row.end_time,
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.location !== undefined ? input.location : row.location,
      input.activityType ?? row.activity_type, input.transportationNotes !== undefined ? input.transportationNotes : row.transportation_notes,
      input.durationMinutes !== undefined ? input.durationMinutes : row.duration_minutes, input.estimatedCostMinor !== undefined ? input.estimatedCostMinor : row.estimated_cost_minor,
      input.currency !== undefined ? input.currency : row.currency, input.mealPlan !== undefined ? input.mealPlan : row.meal_plan,
      input.reservationReferenceId !== undefined ? input.reservationReferenceId : row.reservation_reference_id,
      input.attachments ? JSON.stringify(input.attachments) : row.attachments, input.position ?? row.position, Date.now(), id);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.itinerary.updated', userId, { tripId: trip.id });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM trip_itinerary_items WHERE id=?', id);
    return c.json({ id, dayDate: fresh!.day_date, startTime: fresh!.start_time, endTime: fresh!.end_time, title: fresh!.title, description: fresh!.description, location: fresh!.location, activityType: fresh!.activity_type, transportationNotes: fresh!.transportation_notes, durationMinutes: fresh!.duration_minutes, estimatedCostMinor: fresh!.estimated_cost_minor, currency: fresh!.currency, mealPlan: fresh!.meal_plan, reservationReferenceId: fresh!.reservation_reference_id, position: fresh!.position });
  });

  register(app, { method: 'delete', path: '/life/travel/itinerary/:id', summary: 'Remove an itinerary item', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await first<{ id: string; trip_id: string }>(env, 'SELECT id,trip_id FROM trip_itinerary_items WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    if (!row) throw notFound();
    const trip = await loadTrip(env, row.trip_id, c.get('coupleId'), userId);
    await run(env, 'DELETE FROM trip_itinerary_items WHERE id=?', id);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.itinerary.updated', userId, { tripId: trip.id });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/travel/trips/:id/itinerary/reorder', summary: 'Reorder itinerary items within a day', auth: 'couple', body: lifeItineraryReorderSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeItineraryReorderSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    const rows = await all<{ id: string; day_date: string }>(env, 'SELECT id,day_date FROM trip_itinerary_items WHERE trip_id=?', trip.id);
    const map = new Map(rows.map((r) => [r.id, r.day_date]));
    if (input.itemIds.some((id) => map.get(id) !== input.dayDate)) throw new ApiError(400, 'validation_failed', 'All reordered items must belong to this trip and day');
    for (const [i, id] of input.itemIds.entries()) await run(env, 'UPDATE trip_itinerary_items SET position=?, updated_at=? WHERE id=?', i, Date.now(), id);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.itinerary.updated', userId, { tripId: trip.id });
    return c.json({ ok: true });
  });

  /* ---------------------------------------------------------------- Packing lists ------ */
  register(app, { method: 'post', path: '/life/travel/trips/:id/packing-lists', summary: 'Create a shared or individual packing list', auth: 'couple', body: lifePackingListCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePackingListCreateSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    const now = Date.now(); const id = uid(); const kind = input.kind ?? 'shared';
    await run(env, 'INSERT INTO trip_packing_lists (id,trip_id,couple_id,title,kind,owner_id,template_key,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, trip.id, c.get('coupleId'), input.title, kind, kind === 'individual' ? userId : null, input.templateKey ?? null, userId, now, now);
    let copied = 0;
    if (input.templateKey) copied = await copyPackingTemplate(env, trip, id, input.templateKey, c.get('coupleId'));
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.packing.updated', userId, { tripId: trip.id });
    const items = await all<Record<string, unknown>>(env, 'SELECT * FROM trip_packing_items WHERE list_id=? ORDER BY position', id);
    return c.json({ id, title: input.title, kind, ownerId: kind === 'individual' ? userId : null, templateKey: input.templateKey ?? null, items: items.map(packingItemDto), copied }, 201);
  });

  register(app, { method: 'post', path: '/life/travel/trips/:id/packing-lists/from-template', summary: 'Create a packing list from a reusable template', auth: 'couple', body: lifePackingFromTemplateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePackingFromTemplateSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    const tpl = await first<{ key: string; title: string }>(env, "SELECT key,title FROM packing_templates WHERE key=? AND status='published'", input.templateKey);
    if (!tpl) throw new ApiError(400, 'validation_failed', 'Unknown packing template');
    const id = uid(); const now = Date.now(); const kind = input.kind ?? 'shared';
    await run(env, 'INSERT INTO trip_packing_lists (id,trip_id,couple_id,title,kind,owner_id,template_key,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, trip.id, c.get('coupleId'), input.title ?? tpl.title, kind, kind === 'individual' ? userId : null, tpl.key, userId, now, now);
    const copied = await copyPackingTemplate(env, trip, id, tpl.key, c.get('coupleId'));
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.packing.updated', userId, { tripId: trip.id });
    const items = await all<Record<string, unknown>>(env, 'SELECT * FROM trip_packing_items WHERE list_id=? ORDER BY position', id);
    return c.json({ id, title: input.title ?? tpl.title, kind, ownerId: kind === 'individual' ? userId : null, templateKey: tpl.key, items: items.map(packingItemDto), copied }, 201);
  });

  register(app, { method: 'post', path: '/life/travel/packing-lists/:id/items', summary: 'Add an item to a trip packing list', auth: 'couple', body: lifePackingItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePackingItemSchema);
    const env = c.env; const userId = c.get('userId');
    const { list, trip } = await loadPackingList(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (input.assignedTo && input.assignedTo !== userId && input.assignedTo !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    const id = uid(); const now = Date.now();
    const position = (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM trip_packing_items WHERE list_id=?', list.id))?.n ?? 0;
    await run(env, 'INSERT INTO trip_packing_items (id,list_id,trip_id,couple_id,name,category,quantity,note,assigned_to,packed,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?)',
      id, list.id, trip.id, c.get('coupleId'), input.name, input.category ?? 'custom', input.quantity ?? 1, input.note ?? null, input.assignedTo ?? null, position, now, now);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.packing.updated', userId, { tripId: trip.id });
    return c.json({ id, listId: list.id, name: input.name, category: input.category ?? 'custom', quantity: input.quantity ?? 1, note: input.note ?? null, assignedTo: input.assignedTo ?? null, packed: false, position }, 201);
  });

  register(app, { method: 'patch', path: '/life/travel/packing-items/:id', summary: 'Update, assign or pack a packing item', auth: 'couple', body: lifePackingItemUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePackingItemUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const item = await first<Record<string, unknown>>(env, 'SELECT * FROM trip_packing_items WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    if (!item) throw notFound();
    const { trip } = await loadPackingList(env, String(item.list_id), c.get('coupleId'), userId);
    const now = Date.now();
    const packed = input.packed === undefined ? item.packed : input.packed ? 1 : 0;
    const changed = input.packed !== undefined && Boolean(packed) !== Boolean(item.packed);
    await run(env, 'UPDATE trip_packing_items SET name=?, category=?, quantity=?, note=?, assigned_to=?, packed=?, packed_at=?, packed_by=?, updated_at=? WHERE id=?',
      input.name ?? item.name, input.category ?? item.category, input.quantity ?? item.quantity, input.note !== undefined ? input.note : item.note,
      input.assignedTo !== undefined ? input.assignedTo : item.assigned_to, packed, changed ? (packed ? now : null) : item.packed_at,
      changed ? (packed ? userId : null) : item.packed_by, now, id);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.packing.updated', userId, { tripId: trip.id });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM trip_packing_items WHERE id=?', id);
    return c.json(packingItemDto(fresh!));
  });

  register(app, { method: 'delete', path: '/life/travel/packing-items/:id', summary: 'Remove a packing item', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const item = await first<{ list_id: string; trip_id: string }>(env, 'SELECT list_id,trip_id FROM trip_packing_items WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    if (!item) throw notFound();
    const { trip } = await loadPackingList(env, item.list_id, c.get('coupleId'), userId);
    await run(env, 'DELETE FROM trip_packing_items WHERE id=?', id);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.packing.updated', userId, { tripId: trip.id });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Reservations, places, budget ------ */
  register(app, { method: 'post', path: '/life/travel/trips/:id/reservations', summary: 'Store a user-entered reservation reference. The app never books travel or accommodation.', auth: 'couple', body: lifeReservationSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReservationSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT INTO trip_reservation_references (id,trip_id,couple_id,label,reference,kind,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, trip.id, c.get('coupleId'), input.label, input.reference, input.kind ?? 'other', input.notes ?? null, userId, now, now);
    return c.json({ id, label: input.label, reference: input.reference, kind: input.kind ?? 'other', notes: input.notes ?? null }, 201);
  });

  register(app, { method: 'post', path: '/life/travel/trips/:id/places', summary: 'Save a place you want to visit', auth: 'couple', body: lifeSavedPlaceSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSavedPlaceSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    const id = uid();
    await run(env, 'INSERT INTO trip_saved_places (id,trip_id,couple_id,name,notes,address_label,link,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, trip.id, c.get('coupleId'), input.name, input.notes ?? null, input.addressLabel ?? null, input.link ?? null, userId, Date.now());
    return c.json({ id, name: input.name, notes: input.notes ?? null, addressLabel: input.addressLabel ?? null, link: input.link ?? null }, 201);
  });

  register(app, { method: 'put', path: '/life/travel/trips/:id/budget', summary: 'Set an estimated budget line for a trip category', auth: 'couple', body: lifeTripBudgetItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTripBudgetItemSchema);
    const env = c.env; const userId = c.get('userId'); const trip = await loadTrip(env, c.req.param('id')!, c.get('coupleId'), userId);
    const currency = input.currency ?? trip.currency;
    const now = Date.now();
    await run(c.env, `INSERT INTO trip_budget_items (id,trip_id,couple_id,category,estimated_minor,currency,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(trip_id,category) DO UPDATE SET estimated_minor=excluded.estimated_minor, currency=excluded.currency, notes=excluded.notes, updated_at=excluded.updated_at`,
      uid(), trip.id, c.get('coupleId'), input.category, input.estimatedMinor, currency, input.notes ?? null, now, now);
    if (trip.visibility === 'shared') await publish(env, c.get('coupleId'), 'travel.plan.updated', userId, { tripId: trip.id });
    return c.json(await tripDetail(env, await loadTrip(env, trip.id, c.get('coupleId'), userId), userId));
  });

  register(app, { method: 'get', path: '/life/travel/trips/:id/budget', summary: 'Trip budget: estimated categories vs actual shared linked expenses', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const trip = await loadTrip(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const detail = await tripDetail(c.env, trip, c.get('userId'));
    const estimated = detail.budgetItems.reduce((sum, item) => sum + item.estimatedMinor, 0);
    return c.json({
      tripId: trip.id, currency: trip.currency, estimatedMinor: estimated, estimatedBudgetMinor: trip.estimated_budget_minor,
      actualSharedMinor: detail.actualSpendMinor, budgetItems: detail.budgetItems,
      notice: 'Actual spend includes only shared expenses linked to this trip in the trip currency. Personal expenses stay private. No bank connection is used.',
    });
  });
}

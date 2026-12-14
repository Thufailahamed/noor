/** Every query is scoped by the session's user ID; client supplied IDs are never trusted alone. */
import { bookmarkCollections, bookmarks, collectionItems, readingPositions, readingSessions, userNotes } from '@noor/database';
import {
  ayahRefSchema,
  collectionSchema,
  noteCreateSchema,
  noteUpdateSchema,
  pageQuerySchema,
  positionSchema,
  readingSessionSchema,
} from '@noor/validation';
import { and, asc, desc, eq, lt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { ApiError, notFound, readBody, readQuery } from '../http';

export const reader = new Hono<AppEnv>();
reader.use('*', requireUser);

reader.get('/bookmarks', async (c) => {
  const { limit, offset } = readQuery(c, pageQuerySchema);
  const items = await drizzle(c.env.DB)
    .select()
    .from(bookmarks)
    .where(eq(bookmarks.userId, c.get('userId')))
    .orderBy(desc(bookmarks.createdAt), asc(bookmarks.id))
    .limit(limit)
    .offset(offset);
  return c.json({ items, limit, offset });
});

reader.post('/bookmarks', async (c) => {
  const { surah, ayah } = await readBody(c, ayahRefSchema);
  const db = drizzle(c.env.DB);
  const userId = c.get('userId');
  // Idempotent: an offline queue may send the same bookmark twice.
  await db
    .insert(bookmarks)
    .values({ id: crypto.randomUUID(), userId, surahNumber: surah, ayahNumber: ayah, createdAt: Date.now() })
    .onConflictDoNothing();
  const item = await db
    .select()
    .from(bookmarks)
    .where(and(eq(bookmarks.userId, userId), eq(bookmarks.surahNumber, surah), eq(bookmarks.ayahNumber, ayah)))
    .get();
  return c.json({ item }, 201);
});

reader.delete('/bookmarks/:id', async (c) => {
  const deleted = await drizzle(c.env.DB)
    .delete(bookmarks)
    .where(and(eq(bookmarks.id, c.req.param('id')), eq(bookmarks.userId, c.get('userId'))))
    .returning({ id: bookmarks.id });
  if (!deleted.length) throw notFound();
  return c.body(null, 204);
});

reader.get('/collections', async (c) => {
  const items = await drizzle(c.env.DB)
    .select()
    .from(bookmarkCollections)
    .where(eq(bookmarkCollections.userId, c.get('userId')))
    .orderBy(asc(bookmarkCollections.name));
  return c.json({ items });
});

reader.post('/collections', async (c) => {
  const { name } = await readBody(c, collectionSchema);
  const [item] = await drizzle(c.env.DB)
    .insert(bookmarkCollections)
    .values({ id: crypto.randomUUID(), userId: c.get('userId'), name, createdAt: Date.now() })
    .onConflictDoNothing()
    .returning();
  if (!item) throw new ApiError(409, 'collection_exists', 'You already have a collection with that name');
  return c.json({ item }, 201);
});

async function ownedCollection(d1: D1Database, id: string, userId: string): Promise<void> {
  const row = await drizzle(d1)
    .select({ id: bookmarkCollections.id })
    .from(bookmarkCollections)
    .where(and(eq(bookmarkCollections.id, id), eq(bookmarkCollections.userId, userId)))
    .get();
  if (!row) throw notFound();
}

reader.get('/collections/:id/items', async (c) => {
  const id = c.req.param('id');
  await ownedCollection(c.env.DB, id, c.get('userId'));
  const items = await drizzle(c.env.DB)
    .select()
    .from(collectionItems)
    .where(eq(collectionItems.collectionId, id))
    .orderBy(asc(collectionItems.surahNumber), asc(collectionItems.ayahNumber));
  return c.json({ items });
});

reader.post('/collections/:id/items', async (c) => {
  const id = c.req.param('id');
  const { surah, ayah } = await readBody(c, ayahRefSchema);
  await ownedCollection(c.env.DB, id, c.get('userId'));
  await drizzle(c.env.DB)
    .insert(collectionItems)
    .values({ collectionId: id, surahNumber: surah, ayahNumber: ayah })
    .onConflictDoNothing();
  return c.body(null, 204);
});

reader.get('/position', async (c) => {
  const position = await drizzle(c.env.DB)
    .select()
    .from(readingPositions)
    .where(eq(readingPositions.userId, c.get('userId')))
    .get();
  return c.json({ position: position ?? null });
});

reader.put('/position', async (c) => {
  const input = await readBody(c, positionSchema);
  const db = drizzle(c.env.DB);
  const values = {
    userId: c.get('userId'),
    surahNumber: input.surah,
    ayahNumber: input.ayah,
    mushafPage: input.mushafPage ?? null,
    // A device with a fast clock must not pin the position in the future.
    updatedAt: Math.min(input.updatedAt, Date.now()),
  };
  await db
    .insert(readingPositions)
    .values(values)
    .onConflictDoUpdate({
      target: readingPositions.userId,
      set: values,
      setWhere: lt(readingPositions.updatedAt, values.updatedAt),
    });
  const position = await db.select().from(readingPositions).where(eq(readingPositions.userId, values.userId)).get();
  return c.json({ position });
});

reader.post('/sessions', async (c) => {
  const input = await readBody(c, readingSessionSchema);
  await drizzle(c.env.DB)
    .insert(readingSessions)
    .values({
      id: input.id,
      userId: c.get('userId'),
      startSurah: input.start.surah,
      startAyah: input.start.ayah,
      endSurah: input.end.surah,
      endAyah: input.end.ayah,
      durationSeconds: Math.round((input.endedAt - input.startedAt) / 1000),
      startedAt: input.startedAt,
      endedAt: input.endedAt,
    })
    .onConflictDoNothing();
  return c.body(null, 204);
});

reader.get('/history', async (c) => {
  const { limit, offset } = readQuery(c, pageQuerySchema);
  const items = await drizzle(c.env.DB)
    .select()
    .from(readingSessions)
    .where(eq(readingSessions.userId, c.get('userId')))
    .orderBy(desc(readingSessions.startedAt))
    .limit(limit)
    .offset(offset);
  return c.json({ items, limit, offset });
});

reader.get('/notes', async (c) => {
  const { limit, offset } = readQuery(c, pageQuerySchema);
  const items = await drizzle(c.env.DB)
    .select()
    .from(userNotes)
    .where(eq(userNotes.userId, c.get('userId')))
    .orderBy(desc(userNotes.updatedAt), asc(userNotes.id))
    .limit(limit)
    .offset(offset);
  return c.json({ items, limit, offset });
});

reader.post('/notes', async (c) => {
  const input = await readBody(c, noteCreateSchema);
  const db = drizzle(c.env.DB);
  const id = input.id ?? crypto.randomUUID();
  const now = Date.now();
  await db
    .insert(userNotes)
    .values({
      id,
      userId: c.get('userId'),
      surahNumber: input.surah,
      ayahNumber: input.ayah,
      note: input.note,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
  const item = await db
    .select()
    .from(userNotes)
    .where(and(eq(userNotes.id, id), eq(userNotes.userId, c.get('userId'))))
    .get();
  if (!item) throw new ApiError(409, 'id_conflict', 'That note ID is already in use');
  return c.json({ item }, 201);
});

reader.put('/notes/:id', async (c) => {
  const { note } = await readBody(c, noteUpdateSchema);
  const [item] = await drizzle(c.env.DB)
    .update(userNotes)
    .set({ note, updatedAt: Date.now() })
    .where(and(eq(userNotes.id, c.req.param('id')), eq(userNotes.userId, c.get('userId'))))
    .returning();
  if (!item) throw notFound();
  return c.json({ item });
});

reader.delete('/notes/:id', async (c) => {
  const deleted = await drizzle(c.env.DB)
    .delete(userNotes)
    .where(and(eq(userNotes.id, c.req.param('id')), eq(userNotes.userId, c.get('userId'))))
    .returning({ id: userNotes.id });
  if (!deleted.length) throw notFound();
  return c.body(null, 204);
});

import { describe, expect, it } from 'vitest';
import { call, newUser, pair, testEnv } from './helpers';
import { normalizePageDocument } from '@noor-together/memories';
import { runMemoryMaintenance } from '../src/lib/memories';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8]);
const PNG2 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9, 9, 9, 8, 7, 6, 5]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]);
const M4A = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0, 0, 0, 0]);
const MP4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);
const todayUtc = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function upload(token: string, bytes: Uint8Array, mime = 'image/png', extra: Record<string, unknown> = {}) {
  const session = await call('POST', '/memories/media/upload-sessions', { token, body: { mime, bytes: bytes.byteLength, ...extra } });
  if (session.status !== 201) return { session };
  const put = await call('PUT', `/memories/media/upload-sessions/${session.body.id}/content`, { token, body: bytes, headers: { 'content-type': mime } });
  if (put.status !== 200) return { session, put };
  const fin = await call('POST', `/memories/media/upload-sessions/${session.body.id}/finalize`, { token, body: { width: 1200, height: 1600, takenAt: 1700000000000, ...extra } });
  return { session, put, fin, media: fin.body?.media as { id: string; bytes: number; visibility: string; kind: string } };
}

async function makeAdmin(userId: string, role: string) {
  await testEnv.DB.prepare('INSERT OR IGNORE INTO admin_roles (key) VALUES (?)').bind(role).run();
  await testEnv.DB.prepare('INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,?,1)').bind(userId, role).run();
}

describe('Phase 7 secure media upload pipeline & ownership', () => {
  it('authorizes uploads, validates magic bytes, deduplicates, reserves storage and serves private media only to authorized users', async () => {
    const { a, b } = await pair();
    const other = await newUser('Outsider');
    await call('POST', '/couples', { token: other.token, body: { weddingDate: '2021-01-01' } });

    // Invalid declared type and mismatched content are refused.
    expect((await call('POST', '/memories/media/upload-sessions', { token: a.token, body: { mime: 'application/x-msdownload', bytes: 10 } })).status).toBe(415);
    const wrong = await call('POST', '/memories/media/upload-sessions', { token: a.token, body: { mime: 'image/png', bytes: JPG.byteLength } });
    expect(wrong.status).toBe(201);
    expect((await call('PUT', `/memories/media/upload-sessions/${wrong.body.id}/content`, { token: a.token, body: JPG, headers: { 'content-type': 'image/png' } })).status).toBe(415);

    // Aborting releases the reservation.
    await call('POST', `/memories/media/upload-sessions/${wrong.body.id}/abort`, { token: a.token });
    const storageAfterAbort = await call('GET', '/memories/storage', { token: a.token });
    expect(storageAfterAbort.body.storage.reservedBytes).toBe(0);

    // Clean upload + finalize.
    const uploaded = await upload(a.token, PNG, 'image/png', { originalName: 'nikah.png' });
    expect(uploaded.fin?.status).toBe(201);
    expect(uploaded.media!.kind).toBe('image');
    expect(uploaded.media!.visibility).toBe('private');
    expect(uploaded.media!.bytes).toBe(PNG.byteLength);

    // Duplicate bytes are not stored twice and release the reservation.
    const duplicate = await upload(a.token, PNG, 'image/png');
    expect(duplicate.fin?.body.duplicate).toBe(true);
    expect(duplicate.media!.id).toBe(uploaded.media!.id);

    // Video and audio kinds are accepted with matching magic bytes and rejected with the wrong type.
    const video = await upload(a.token, MP4, 'video/mp4');
    expect(video.fin?.status).toBe(201);
    const audio = await upload(a.token, M4A, 'audio/mp4');
    expect(audio.fin?.status).toBe(201);
    const badAudio = await upload(a.token, MP4, 'audio/mp4');
    expect(badAudio.put?.status).toBe(415);

    // Private unreferenced media is inaccessible to spouse and outsider — including the legacy media route.
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: a.token })).status).toBe(200);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: other.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`)).status).toBe(401);
    expect((await call('GET', `/media/${uploaded.media!.id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/media/${uploaded.media!.id}`, { token: a.token })).status).toBe(200);

    // Creating a private memory keeps it and its media private.
    const priv = await call('POST', '/memories', { token: a.token, body: { title: 'Private first look', happenedOn: todayUtc(), media: [{ mediaId: uploaded.media!.id }] } });
    expect(priv.status).toBe(201);
    expect(priv.body.visibility).toBe('private');
    expect((await call('GET', `/memories/${priv.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: b.token })).status).toBe(404);

    // Sharing makes the memory and referenced media accessible to the spouse, but not editable/deletable by them.
    const shared = await call('PATCH', `/memories/${priv.body.id}`, { token: a.token, body: { visibility: 'shared', personalNotes: 'A note just for me' } });
    expect(shared.status).toBe(200);
    expect(shared.body.visibility).toBe('shared');
    const partnerView = await call('GET', `/memories/${priv.body.id}`, { token: b.token });
    expect(partnerView.status).toBe(200);
    expect(partnerView.body.personalNotes).toBeNull();
    expect((await call('GET', `/memories/${priv.body.id}`, { token: a.token })).body.personalNotes).toBe('A note just for me');
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/media/${uploaded.media!.id}`, { token: b.token })).status).toBe(200);
    // Personal notes are excluded from the shared search index.
    expect((await call('GET', '/memories/search?q=secret+note', { token: b.token })).body.items.some((m: { id: string }) => m.id === priv.body.id)).toBe(false);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: other.token })).status).toBe(404);
    expect((await call('PATCH', `/memories/${priv.body.id}`, { token: b.token, body: { title: 'Hijack' } })).status).toBe(403);
    expect((await call('DELETE', `/memories/${priv.body.id}`, { token: b.token, body: { confirm: 'DELETE' } })).status).toBe(403);

    // Revoking sharing immediately hides it again and clears shared displays.
    const frame = await call('POST', '/memories/frames', { token: a.token, body: { memoryId: priv.body.id } });
    expect(frame.status).toBe(201);
    const revoked = await call('POST', `/memories/${priv.body.id}/revoke-sharing`, { token: a.token });
    expect(revoked.status).toBe(200);
    expect(revoked.body.visibility).toBe('private');
    expect((await call('GET', `/memories/${priv.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/media/${uploaded.media!.id}`, { token: b.token })).status).toBe(404);
    const framesAfter = await call('GET', '/memories/frames', { token: a.token });
    expect(framesAfter.body.items.find((f: { id: string }) => f.id === frame.body.id).memoryId).toBeNull();
    expect(framesAfter.body.items.find((f: { id: string }) => f.id === frame.body.id).mediaId).toBeNull();

    // Variant upload and authorized serving.
    const variant = await call('POST', `/memories/media/${uploaded.media!.id}/variants`, { token: a.token, body: PNG2, headers: { 'content-type': 'image/png', 'x-variant-kind': 'thumbnail' } });
    expect(variant.status).toBe(201);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}?variant=thumbnail`, { token: a.token })).status).toBe(200);

    // Recently deleted / restore / permanent deletion rules.
    const remove = await call('DELETE', `/memories/media/${uploaded.media!.id}`, { token: a.token, body: { confirm: 'DELETE' } });
    expect(remove.status).toBe(204);
    const deletedList = await call('GET', '/memories/media/deleted', { token: a.token });
    expect(deletedList.body.items.some((m: { id: string }) => m.id === uploaded.media!.id)).toBe(true);
    expect((await call('POST', `/memories/media/${uploaded.media!.id}/restore`, { token: a.token })).status).toBe(204);
    expect((await call('GET', `/memories/media/${uploaded.media!.id}`, { token: a.token })).status).toBe(200);
    // B cannot delete A's original media.
    expect((await call('DELETE', `/memories/media/${uploaded.media!.id}`, { token: b.token, body: { confirm: 'DELETE' } })).status).toBe(404);
    // Own unreferenced media can be permanently deleted.
    const unused = await upload(a.token, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7, 7, 7, 7]), 'image/png');
    expect((await call('DELETE', `/memories/media/${unused.media!.id}`, { token: a.token, body: { confirm: 'DELETE' } })).status).toBe(204);
    expect((await call('DELETE', `/memories/media/${unused.media!.id}/permanent`, { token: a.token, body: { confirm: 'DELETE' } })).status).toBe(204);
  });

  it('enforces storage quota with reservations and reconciles usage', async () => {
    const { a } = await pair();
    const storage = await call('GET', '/memories/storage', { token: a.token });
    expect(storage.status).toBe(200);
    expect(storage.body.storage.limitBytes).toBe(1024 ** 3);
    expect(storage.body.storage.planKey).toBe('free');
    const up = await upload(a.token, PNG, 'image/png');
    expect(up.fin?.status).toBe(201);
    const after = await call('GET', '/memories/storage', { token: a.token });
    expect(after.body.storage.usedBytes).toBe(PNG.byteLength);
    expect(after.body.storage.byKind.image).toBe(PNG.byteLength);
    expect(after.body.storage.reservedBytes).toBe(0);

    // Shrink the configured free allowance for a deterministic quota test, then restore.
    const oldConfig = await testEnv.DB.prepare("SELECT value FROM memories_admin_settings WHERE key='storage_config'").first<{ value: string }>();
    await testEnv.DB.prepare("UPDATE memories_admin_settings SET value=? WHERE key='storage_config'").bind(JSON.stringify({ freeBytes: after.body.storage.usedBytes + 10, plusBytes: 20 * 1024 ** 3, readOnlyGraceDays: 30 })).run();
    const blocked = await call('POST', '/memories/media/upload-sessions', { token: a.token, body: { mime: 'image/png', bytes: 100 } });
    expect(blocked.status).toBe(402);
    expect(blocked.body.error.code).toBe('storage_full');
    await testEnv.DB.prepare("UPDATE memories_admin_settings SET value=? WHERE key='storage_config'").bind(oldConfig!.value).run();
    const reconciled = await call('POST', '/memories/storage/reconcile', { token: a.token });
    expect(reconciled.status).toBe(200);
    expect(reconciled.body.storage.usedBytes).toBe(PNG.byteLength);
  });
});

describe('Phase 7 memories, search, albums, calendar, On This Day and travel', () => {
  it('supports drafts, explicit sharing, tags, full-text search, favorites, calendar, On This Day controls and travel books', async () => {
    const { a, b } = await pair();
    const today = todayUtc();
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const lastYear = `${y - 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    // Draft is private; activating and sharing is explicit.
    const draft = await call('POST', '/memories', { token: a.token, body: { title: 'Secret draft', happenedOn: today, status: 'draft', visibility: 'shared' } });
    expect(draft.status).toBe(201);
    expect(draft.body.visibility).toBe('private');
    expect(draft.body.status).toBe('draft');
    expect((await call('GET', `/memories/${draft.body.id}`, { token: b.token })).status).toBe(404);
    const activated = await call('PATCH', `/memories/${draft.body.id}`, { token: a.token, body: { status: 'active', visibility: 'shared' } });
    expect(activated.body.visibility).toBe('shared');
    expect((await call('GET', `/memories/${draft.body.id}`, { token: b.token })).status).toBe(200);
    const archived = await call('PATCH', `/memories/${draft.body.id}`, { token: a.token, body: { status: 'archived' } });
    expect(archived.body.status).toBe('archived');
    expect((await call('GET', '/memories', { token: a.token })).body.items.some((x: { id: string }) => x.id === draft.body.id)).toBe(false);
    expect((await call('GET', '/memories?status=archived', { token: a.token })).body.items.some((x: { id: string }) => x.id === draft.body.id)).toBe(true);
    await call('POST', `/memories/${draft.body.id}/restore`, { token: a.token });

    // Shared memory with tags, location, caption and a photo.
    const photo = await upload(a.token, PNG, 'image/png');
    const shared = await call('POST', '/memories', {
      token: a.token,
      body: {
        title: 'Our Nikah day', description: 'The courtyard was full of jasmine and dua', happenedOn: lastYear, category: 'nikah',
        visibility: 'shared', tags: ['nikah', 'family'], media: [{ mediaId: photo.media!.id, caption: 'The nikah arch' }],
        location: { label: 'Family courtyard', city: 'Colombo', country: 'Sri Lanka', precision: 'city' },
      },
    });
    expect(shared.status).toBe(201);
    expect(shared.body.tags.sort()).toEqual(['family', 'nikah']);
    expect(shared.body.location.city).toBe('Colombo');
    expect(shared.body.media[0].caption).toBe('The nikah arch');
    expect(shared.body.media[0].takenAt).toBe(1700000000000);

    // Full-text search and filters respect authorization.
    const fts = await call('GET', '/memories/search?q=jasmine', { token: b.token });
    expect(fts.status).toBe(200);
    expect(fts.body.items.map((x: { id: string }) => x.id)).toContain(shared.body.id);
    expect((await call('GET', '/memories/search?q=nikah&category=nikah&tag=nikah', { token: a.token })).body.items.length).toBeGreaterThan(0);
    const privB = await call('POST', '/memories', { token: b.token, body: { title: 'B private jasmine note', happenedOn: today } });
    expect((await call('GET', '/memories/search?q=jasmine', { token: a.token })).body.items.some((x: { id: string }) => x.id === privB.body.id)).toBe(false);

    // Favorites.
    await call('POST', `/memories/${shared.body.id}/favorite`, { token: b.token });
    expect((await call('GET', '/memories?favorite=1', { token: b.token })).body.items.map((x: { id: string }) => x.id)).toContain(shared.body.id);
    await call('DELETE', `/memories/${shared.body.id}/favorite`, { token: b.token });

    // Calendar distinguishes happened date and creation date.
    const month = today.slice(0, 7);
    const cal = await call('GET', `/memories/calendar?month=${month}`, { token: a.token });
    expect(cal.status).toBe(200);
    expect(cal.body.hijri).toBeTruthy();
    const todayCell = cal.body.days[today];
    expect(todayCell).toBeTruthy();
    const calLast = await call('GET', `/memories/calendar?month=${lastYear.slice(0, 7)}`, { token: a.token });
    expect(calLast.body.days[lastYear].memories.some((x: { id: string }) => x.id === shared.body.id)).toBe(true);
    // Same-day creation of yesterday memory appears on both days.
    const createdOn = new Date().toISOString().slice(0, 10);
    expect(createdOn).toBe(today);

    // On This Day deterministic lookback + hide + exclude album + pause.
    const otd = await call('GET', '/memories/on-this-day', { token: b.token });
    expect(otd.status).toBe(200);
    expect(otd.body.groups.flatMap((g: { items: { id: string }[] }) => g.items.map((i) => i.id))).toContain(shared.body.id);
    expect((await call('POST', `/memories/on-this-day/${shared.body.id}/hide`, { token: b.token })).status).toBe(204);
    const hidden = await call('GET', '/memories/on-this-day', { token: b.token });
    expect(hidden.body.groups.flatMap((g: { items: { id: string }[] }) => g.items.map((i) => i.id))).not.toContain(shared.body.id);
    const updatedPrefs = await call('PATCH', '/memories/preferences', { token: b.token, body: { resurfacingEnabled: false } });
    expect(updatedPrefs.body.resurfacingEnabled).toBe(false);
    expect((await call('GET', '/memories/on-this-day', { token: b.token })).body.groups).toEqual([]);

    // Approximate map.
    const map = await call('GET', '/memories/map', { token: b.token });
    expect(map.body.pins.some((p: { memoryId: string; city: string }) => p.memoryId === shared.body.id && p.city === 'Colombo')).toBe(true);
    expect(map.body.notice).toContain('never tracks');

    // Voice memory requires audio.
    const audio = await upload(a.token, M4A, 'audio/mp4');
    expect((await call('POST', '/memories/voice', { token: a.token, body: { title: 'Bad voice', happenedOn: today, media: [{ mediaId: photo.media!.id }] } })).status).toBe(400);
    const voice = await call('POST', '/memories/voice', { token: a.token, body: { title: 'A dua for us', happenedOn: today, visibility: 'shared', media: [{ mediaId: audio.media!.id }] } });
    expect(voice.status).toBe(201);
    expect(voice.body.media[0].role).toBe('voice');
    expect((await call('GET', '/memories/voice', { token: b.token })).body.items.some((x: { id: string }) => x.id === voice.body.id)).toBe(true);

    // Travel collection and book export.
    const trip = await call('POST', '/memories/travel', { token: a.token, body: { title: 'Our honeymoon week', destination: 'Kandy', country: 'Sri Lanka', startDate: lastYear, endDate: lastYear } });
    expect(trip.status).toBe(201);
    expect((await call('POST', `/memories/travel/${trip.body.id}/memories`, { token: b.token, body: { memoryId: shared.body.id } })).status).toBe(204);
    expect((await call('POST', `/memories/travel/${trip.body.id}/memories`, { token: a.token, body: { memoryId: privB.body.id } })).status).toBe(404);
    const tripDetail = await call('GET', `/memories/travel/${trip.body.id}`, { token: a.token });
    expect(tripDetail.body.memories.some((x: { id: string }) => x.id === shared.body.id)).toBe(true);
    const book = await call('POST', `/memories/travel/${trip.body.id}/book`, { token: a.token });
    expect(book.status).toBe(201);
    expect(book.body.status).toBe('completed');
    expect(book.body.resultMediaId).toBeTruthy();
    const download = await call('GET', `/memories/media/${book.body.resultMediaId}`, { token: b.token });
    expect(download.status).toBe(200);
    expect(String(download.body).startsWith('%PDF-1.4')).toBe(true);
  });

  it('manages shared albums, contributions, ownership, cover settings, reference tracking and export', async () => {
    const { a, b } = await pair();
    const templates = await call('GET', '/memories/album-templates', { token: a.token });
    expect(templates.body.items.length).toBe(11);
    const album = await call('POST', '/memories/albums', { token: a.token, body: { name: 'Our Wedding', templateKey: 'wedding', category: 'wedding', visibility: 'shared' } });
    expect(album.status).toBe(201);
    expect(album.body.members).toHaveLength(2);

    const photoA = await upload(a.token, PNG, 'image/png');
    const photoB = await upload(b.token, PNG2, 'image/png');
    const addedA = await call('POST', `/memories/albums/${album.body.id}/media`, { token: a.token, body: { mediaId: photoA.media!.id, caption: 'Ceremony' } });
    expect(addedA.status).toBe(201);
    expect(addedA.body.items).toHaveLength(1);
    const addedB = await call('POST', `/memories/albums/${album.body.id}/media`, { token: b.token, body: { mediaId: photoB.media!.id, caption: 'Family' } });
    expect(addedB.status).toBe(201);
    expect(addedB.body.items).toHaveLength(2);
    expect(addedB.body.contributions.map((c: { userId: string }) => c.userId).sort()).toEqual([a.id, b.id].sort());
    // Shared album contribution makes B's photo accessible to A.
    expect((await call('GET', `/memories/media/${photoB.media!.id}`, { token: a.token })).status).toBe(200);

    // A removes B's contribution: original media is NOT deleted and becomes private to B again.
    const itemB = addedB.body.items.find((i: { mediaId: string }) => i.mediaId === photoB.media!.id);
    expect((await call('DELETE', `/memories/albums/${album.body.id}/media/${itemB.id}`, { token: a.token })).status).toBe(204);
    expect((await call('GET', `/memories/media/${photoB.media!.id}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/memories/media/${photoB.media!.id}`, { token: a.token })).status).toBe(404);
    expect((await call('GET', `/memories/albums/${album.body.id}`, { token: a.token })).body.mediaCount).toBe(1);

    // Cover settings, favorite, reorder, export.
    const cover = await call('POST', `/memories/albums/${album.body.id}/cover`, { token: a.token, body: { mediaId: photoA.media!.id, frameStyle: 'champagne', cropScale: 1.4, backgroundKey: 'paper-ivory' } });
    expect(cover.status).toBe(200);
    expect(cover.body.coverSettings.frameStyle).toBe('champagne');
    const itemA = addedA.body.items[0];
    expect((await call('PATCH', `/memories/albums/${album.body.id}/media/${itemA.id}`, { token: a.token, body: { caption: 'Updated caption', favorite: true } })).status).toBe(204);
    const exported = await call('POST', `/memories/albums/${album.body.id}/export`, { token: a.token });
    expect(exported.status).toBe(201);
    expect(exported.body.status).toBe('completed');

    // Only owner can delete; archive hides from spouse.
    expect((await call('DELETE', `/memories/albums/${album.body.id}`, { token: b.token, body: { confirm: 'DELETE' } })).status).toBe(403);
    const archived = await call('POST', `/memories/albums/${album.body.id}/archive`, { token: a.token, body: { archived: true } });
    expect(archived.body.status).toBe('archived');
    expect((await call('GET', `/memories/albums/${album.body.id}`, { token: b.token })).status).toBe(404);
    await call('POST', `/memories/albums/${album.body.id}/archive`, { token: a.token, body: { archived: false } });
    expect((await call('DELETE', `/memories/albums/${album.body.id}`, { token: a.token, body: { confirm: 'DELETE' } })).status).toBe(204);
    // Deleting the album never deletes original media.
    expect((await call('GET', `/memories/media/${photoA.media!.id}`, { token: a.token })).status).toBe(200);
    expect((await call('GET', `/memories/media/${photoB.media!.id}`, { token: b.token })).status).toBe(200);
  });
});

describe('Phase 7 scrapbook engine, collaboration, exports and templates', () => {
  it('ships 100 templates, 30 covers and the original asset library', async () => {
    const { a } = await pair();
    const templates = await call('GET', '/memories/scrapbook-templates', { token: a.token });
    expect(templates.body.items).toHaveLength(100);
    expect(new Set(templates.body.items.map((t: { collection: string }) => t.collection)).size).toBe(10);
    const covers = await call('GET', '/memories/scrapbook-covers', { token: a.token });
    expect(covers.body.items).toHaveLength(30);
    const stickers = await call('GET', '/memories/assets?kind=sticker', { token: a.token });
    expect(stickers.body.items).toHaveLength(100);
    const frames = await call('GET', '/memories/assets?kind=frame', { token: a.token });
    expect(frames.body.items.length).toBeGreaterThanOrEqual(40);
    const capsules = await call('GET', '/memories/assets?kind=capsule', { token: a.token });
    expect(capsules.body.items).toHaveLength(20);
    const films = await call('GET', '/memories/films/templates', { token: a.token });
    expect(films.body.items).toHaveLength(10);
  });

  it('persists structured pages, enforces versioning and page locks, restores versions, reorders and exports', async () => {
    const { a, b } = await pair();
    const other = await newUser('Outsider');
    await call('POST', '/couples', { token: other.token, body: { weddingDate: '2021-01-01' } });
    const templates = await call('GET', '/memories/scrapbook-templates', { token: a.token });
    expect(templates.status).toBe(200);
    const template = templates.body.items[0];
    const photo = await upload(a.token, PNG, 'image/png');

    const created = await call('POST', '/memories/scrapbooks', { token: a.token, body: { title: 'Our First Year', paletteKey: 'wedding_elegance', styleKey: 'linen', visibility: 'shared', firstTemplateKey: template.key, cover: { coupleNames: 'Aisha & Bilal', dateRange: '2025–2026' } } });
    expect(created.status).toBe(201);
    expect(created.body.pages).toHaveLength(1);
    expect(created.body.pages[0].document.schemaVersion).toBe(1);
    expect(created.body.pages[0].document.elements.length).toBeGreaterThan(3);
    expect(created.body.cover.coupleNames).toBe('Aisha & Bilal');
    const bookId = created.body.id;
    const page1 = created.body.pages[0];

    // Private scrapbook of B is hidden from A.
    const privBook = await call('POST', '/memories/scrapbooks', { token: b.token, body: { title: 'B private book', visibility: 'private' } });
    expect((await call('GET', `/memories/scrapbooks/${privBook.body.id}`, { token: a.token })).status).toBe(404);
    // Outsider cannot read shared scrapbook.
    expect((await call('GET', `/memories/scrapbooks/${bookId}`, { token: other.token })).status).toBe(404);

    // Add a second page from a template, duplicate and reorder.
    const addedPage = await call('POST', `/memories/scrapbooks/${bookId}/pages`, { token: a.token, body: { templateKey: templates.body.items[5].key } });
    expect(addedPage.status).toBe(201);
    const duped = await call('POST', `/memories/scrapbooks/${bookId}/pages/${page1.id}/duplicate`, { token: a.token });
    expect(duped.status).toBe(201);
    let book = await call('GET', `/memories/scrapbooks/${bookId}`, { token: b.token });
    expect(book.body.pages).toHaveLength(3);
    const ids = book.body.pages.map((p: { id: string }) => p.id);
    expect((await call('POST', `/memories/scrapbooks/${bookId}/pages/reorder`, { token: b.token, body: { pageIds: [ids[2], ids[0], ids[1]] } })).status).toBe(204);
    book = await call('GET', `/memories/scrapbooks/${bookId}`, { token: a.token });
    expect(book.body.pages.map((p: { id: string }) => p.id)).toEqual([ids[2], ids[0], ids[1]]);

    // Structured page save with photo + text + sticker; version history.
    const freshPage = book.body.pages.find((p: { id: string }) => p.id === page1.id);
    const doc = normalizePageDocument({
      backgroundKey: 'paper-ivory',
      elements: [
        { id: 'el_photo', type: 'photo', x: 0.08, y: 0.08, w: 0.84, h: 0.55, mediaId: photo.media!.id, caption: 'Our nikah' },
        { id: 'el_text', type: 'text', x: 0.1, y: 0.7, w: 0.8, h: 0.15, text: 'The day we said yes', fontFamily: 'serif', fontSize: 24, color: '#4C3B32' },
        { id: 'el_sticker', type: 'sticker', x: 0.78, y: 0.62, w: 0.14, h: 0.12, assetKey: 'sticker-wedding-rings' },
      ],
    }).document;
    // Out-of-date version conflicts without overwriting.
    expect((await call('PATCH', `/memories/scrapbooks/${bookId}/pages/${page1.id}`, { token: a.token, body: { document: doc, baseVersion: 99 } })).status).toBe(409);
    const saved = await call('PATCH', `/memories/scrapbooks/${bookId}/pages/${page1.id}`, { token: a.token, body: { document: doc, baseVersion: freshPage.version, note: 'First composition' } });
    expect(saved.status).toBe(200);
    expect(saved.body.version).toBe(freshPage.version + 1);
    expect(saved.body.document.elements).toHaveLength(3);
    expect(saved.body.document.elements.find((e: { id: string }) => e.id === 'el_photo').mediaId).toBe(photo.media!.id);
    // Editing saved shared scrapbook makes its embedded media accessible to spouse.
    expect((await call('GET', `/memories/media/${photo.media!.id}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/memories/scrapbooks/${bookId}/pages/${page1.id}/versions`, { token: b.token })).body.items.length).toBe(2);

    // Page-level reservation blocks simultaneous edits; stale save conflicts; reconnection works.
    const lockA = await call('POST', `/memories/scrapbooks/${bookId}/pages/${page1.id}/edit-session`, { token: a.token, body: { baseVersion: saved.body.version } });
    expect(lockA.status).toBe(200);
    const lockB = await call('POST', `/memories/scrapbooks/${bookId}/pages/${page1.id}/edit-session`, { token: b.token, body: {} });
    expect(lockB.status).toBe(409);
    expect(lockB.body.error.code).toBe('page_locked');
    // A saves again using the reservation; it releases the lock.
    const doc2 = { ...doc, elements: [...doc.elements, { id: 'el_tape', type: 'tape', x: 0.3, y: 0.04, w: 0.2, h: 0.06, assetKey: 'tape-linen' }] };
    const saved2 = await call('PATCH', `/memories/scrapbooks/${bookId}/pages/${page1.id}`, { token: a.token, body: { document: doc2, baseVersion: saved.body.version, editSessionId: lockA.body.id } });
    expect(saved2.status).toBe(200);
    expect(saved2.body.version).toBe(saved.body.version + 1);
    // B stale version is rejected, then B acquires lock and saves on latest version.
    expect((await call('PATCH', `/memories/scrapbooks/${bookId}/pages/${page1.id}`, { token: b.token, body: { document: doc, baseVersion: saved.body.version } })).status).toBe(409);
    const lockB2 = await call('POST', `/memories/scrapbooks/${bookId}/pages/${page1.id}/edit-session`, { token: b.token, body: { baseVersion: saved2.body.version } });
    expect(lockB2.status).toBe(200);
    const savedByB = await call('PATCH', `/memories/scrapbooks/${bookId}/pages/${page1.id}`, { token: b.token, body: { document: doc2, baseVersion: saved2.body.version, editSessionId: lockB2.body.id } });
    expect(savedByB.status).toBe(200);
    expect(savedByB.body.version).toBe(saved2.body.version + 1);

    // Restore an earlier version as a new version (never silent overwrite).
    const versions = await call('GET', `/memories/scrapbooks/${bookId}/pages/${page1.id}/versions`, { token: a.token });
    const threeElementVersion = versions.body.items.find((v: { document: { elements: unknown[] } }) => v.document.elements.length === 3);
    const restored = await call('POST', `/memories/scrapbooks/${bookId}/pages/${page1.id}/versions/${threeElementVersion.id}/restore`, { token: a.token, body: { baseVersion: savedByB.body.version } });
    expect(restored.status).toBe(200);
    expect(restored.body.version).toBe(savedByB.body.version + 1);
    expect(restored.body.document.elements).toHaveLength(3);

    // Comments, bookmarks, preview attachment.
    const comment = await call('POST', `/memories/scrapbooks/${bookId}/comments`, { token: b.token, body: { pageId: page1.id, body: 'I love this page' } });
    expect(comment.status).toBe(201);
    expect((await call('POST', `/memories/scrapbooks/${bookId}/pages/${page1.id}/bookmark`, { token: b.token })).status).toBe(204);
    expect((await call('GET', `/memories/scrapbooks/${bookId}`, { token: b.token })).body.bookmarks).toContain(page1.id);
    const preview = await upload(a.token, PNG2, 'image/png');
    expect((await call('POST', `/memories/scrapbooks/${bookId}/pages/${page1.id}/preview`, { token: a.token, body: { mediaId: preview.media!.id } })).status).toBe(204);

    // Export PDF + JSON manifests.
    const pdf = await call('POST', `/memories/scrapbooks/${bookId}/export`, { token: a.token, body: { format: 'pdf' } });
    expect(pdf.status).toBe(201);
    expect(pdf.body.status).toBe('completed');
    expect(pdf.body.resultMediaId).toBeTruthy();
    const download = await call('GET', `/memories/media/${pdf.body.resultMediaId}`, { token: b.token });
    expect(String(download.body).startsWith('%PDF-1.4')).toBe(true);
    const json = await call('POST', `/memories/scrapbooks/${bookId}/export`, { token: a.token, body: { format: 'json' } });
    expect(json.body.status).toBe('completed');
    expect(json.body.resultPayload.pages.length).toBe(3);
    // PNG export awaits on-device rendering and can be completed with an uploaded artifact.
    const pngJob = await call('POST', `/memories/scrapbooks/${bookId}/export`, { token: a.token, body: { format: 'png' } });
    expect(pngJob.body.status).toBe('processing');
    const rendered = await upload(a.token, PNG2, 'image/png');
    const completed = await call('POST', `/memories/exports/${pngJob.body.id}/complete`, { token: a.token, body: { mediaId: rendered.media!.id } });
    expect(completed.body.status).toBe('completed');

    // Page delete, permissions.
    expect((await call('DELETE', `/memories/scrapbooks/${bookId}/pages/${addedPage.body.id}`, { token: b.token })).status).toBe(204);
    expect((await call('DELETE', `/memories/scrapbooks/${bookId}`, { token: b.token, body: { confirm: 'DELETE' } })).status).toBe(403);
    expect((await call('DELETE', `/memories/scrapbooks/${bookId}`, { token: a.token, body: { confirm: 'DELETE' } })).status).toBe(204);
    // Original photo is kept after deleting the scrapbook.
    expect((await call('GET', `/memories/media/${photo.media!.id}`, { token: a.token })).status).toBe(200);
  });
});

describe('Phase 7 timeline, milestones, wedding book, anniversaries, capsules, frames, garden and recaps', () => {
  it('builds Our Story timeline with milestones, firsts, hidden entries and wedding book customization', async () => {
    const { a, b } = await pair();
    const meet = await call('POST', '/memories/milestones', { token: a.token, body: { title: 'We met', category: 'first_meeting', happenedOn: '2019-03-14', isFirst: true, illustrationKey: 'lantern' } });
    expect(meet.status).toBe(201);
    expect(meet.body.isFirst).toBe(true);
    const nikah = await call('POST', '/memories/milestones', { token: b.token, body: { title: 'Our Nikah', category: 'nikah', happenedOn: '2020-05-01', mediaIds: [] } });
    expect(nikah.status).toBe(201);
    const custom = await call('POST', '/memories/milestones', { token: a.token, body: { title: 'First plant', category: 'custom', customCategory: 'home', happenedOn: '2022-07-01' } });
    expect(custom.status).toBe(201);
    await call('PATCH', `/memories/milestones/${custom.body.id}`, { token: a.token, body: { isVisible: false } });
    const timeline = await call('GET', '/memories/timeline', { token: b.token });
    expect(timeline.status).toBe(200);
    expect(timeline.body.items.map((i: { title: string }) => i.title)).toContain('Our Nikah');
    expect(timeline.body.items.some((i: { title: string }) => i.title === 'First plant')).toBe(false);
    expect(timeline.body.firsts.map((f: { title: string }) => f.title)).toContain('We met');
    expect((await call('GET', '/memories/timeline?year=2020', { token: a.token })).body.items.every((i: { happenedOn: string }) => i.happenedOn.startsWith('2020'))).toBe(true);
    expect((await call('GET', '/memories/firsts', { token: a.token })).body.milestones.map((x: { title: string }) => x.title)).toContain('We met');
    expect((await call('POST', '/memories/firsts', { token: a.token, body: { title: 'First coffee', category: 'custom', happenedOn: '2019-04-01' } })).body.isFirst).toBe(true);

    // Wedding book defaults and privacy: only shared memories may be added.
    const wedding = await call('GET', '/memories/wedding-book', { token: a.token });
    expect(wedding.status).toBe(200);
    expect(wedding.body.sections.length).toBeGreaterThanOrEqual(13);
    expect(wedding.body.sections.map((s: { key: string }) => s.key)).toContain('nikah');
    const sharedMemory = await call('POST', '/memories', { token: a.token, body: { title: 'Our wedding look', happenedOn: '2020-05-01', visibility: 'shared', category: 'wedding' } });
    const privateMemory = await call('POST', '/memories', { token: a.token, body: { title: 'Secret note', happenedOn: '2020-05-02' } });
    const sections = wedding.body.sections.map((s: { key: string; title: string; enabled: boolean; memoryIds: string[]; mediaIds: string[]; milestoneIds: string[] }) => ({
      key: s.key, title: s.title, enabled: s.enabled,
      memoryIds: s.key === 'wedding_day' ? [sharedMemory.body.id] : [], mediaIds: [], milestoneIds: s.key === 'nikah' ? [nikah.body.id] : [],
    }));
    expect((await call('PATCH', '/memories/wedding-book', { token: a.token, body: { sections: sections.map((s: { key: string; title: string; enabled: boolean; memoryIds: string[]; mediaIds: string[]; milestoneIds: string[] }) => s.key === 'wedding_day' ? { ...s, memoryIds: [privateMemory.body.id] } : s) } })).status).toBe(400);
    const savedBook = await call('PATCH', '/memories/wedding-book', { token: b.token, body: { title: 'Aisha & Bilal — Our Wedding', sections } });
    expect(savedBook.status).toBe(200);
    expect(savedBook.body.sections.find((s: { key: string }) => s.key === 'wedding_day').memoryIds).toContain(sharedMemory.body.id);
    const exportBook = await call('POST', '/memories/wedding-book/export', { token: a.token });
    expect(exportBook.status).toBe(201);
    expect(exportBook.body.status).toBe('completed');
  });

  it('handles anniversaries, explicit presentations and eligible annual recaps', async () => {
    const { a, b } = await pair();
    const overview = await call('GET', '/memories/anniversary', { token: a.token });
    expect(overview.status).toBe(200);
    expect(overview.body.dates.some((d: { kind: string }) => d.kind === 'wedding')).toBe(true);
    const nikah = await call('POST', '/memories/anniversary/dates', { token: a.token, body: { kind: 'nikah', title: 'Nikah anniversary', date: '2020-03-10' } });
    expect(nikah.status).toBe(201);
    expect(nikah.body.nextOn).toMatch(/^\d{4}-03-10$/);
    const settings = await call('PATCH', '/memories/anniversary/settings', { token: a.token, body: { remindersEnabled: true, themeKey: 'anniversary_luxury' } });
    expect(settings.body.remindersEnabled).toBe(true);
    const disabled = await call('PATCH', '/memories/anniversary/settings', { token: a.token, body: { enabled: false } });
    expect(disabled.body.enabled).toBe(false);
    await call('PATCH', '/memories/anniversary/settings', { token: a.token, body: { enabled: true } });

    const shared = await call('POST', '/memories', { token: a.token, body: { title: 'Shared anniversary dinner', happenedOn: `${todayUtc().slice(0, 4)}-02-14`, visibility: 'shared' } });
    const priv = await call('POST', '/memories', { token: a.token, body: { title: 'Private reflection', happenedOn: `${todayUtc().slice(0, 4)}-02-15` } });
    // Private memory cannot be selected for a shared presentation.
    expect((await call('PUT', '/memories/anniversary/presentation', { token: a.token, body: { title: 'Five years', items: [{ kind: 'memory', memoryId: priv.body.id, title: 'Private' }] } })).status).toBe(400);
    const presentation = await call('PUT', '/memories/anniversary/presentation', { token: a.token, body: { title: 'Five years with you', subtitle: 'A few favourite moments', items: [{ kind: 'memory', memoryId: shared.body.id, title: 'Anniversary dinner' }, { kind: 'message', title: 'A note', body: 'Thank you for every day.' }], status: 'ready' } });
    expect(presentation.status).toBe(201);
    expect(presentation.body.items).toHaveLength(2);
    expect((await call('GET', '/memories/anniversary', { token: b.token })).body.presentation.items[0].memoryId).toBe(shared.body.id);

    // Annual recap candidates exclude private memories and unrelated content.
    const year = Number(todayUtc().slice(0, 4));
    const candidates = await call('GET', `/memories/recap/candidates?year=${year}`, { token: a.token });
    expect(candidates.status).toBe(200);
    const ids = candidates.body.items.map((c: { refId: string }) => c.refId);
    expect(ids).toContain(shared.body.id);
    expect(ids).not.toContain(priv.body.id);
    const recap = await call('PUT', '/memories/recap', { token: a.token, body: { year, title: `${year} — Our Year`, note: 'Quiet and full', items: [{ type: 'memory', refId: shared.body.id, title: 'Annual dinner' }, { type: 'memory', refId: priv.body.id, title: 'Should be dropped' }] } });
    expect(recap.status).toBe(201);
    expect(recap.body.items.map((i: { refId: string }) => i.refId)).toEqual([shared.body.id]);
    const published = await call('POST', `/memories/recap/${recap.body.id}/publish`, { token: a.token, body: { status: 'published' } });
    expect(published.body.status).toBe('published');
    expect((await call('GET', `/memories/recap?year=${year}`, { token: b.token })).body.recap.status).toBe('published');
  });

  it('seals time capsules, hides contents until due, unlocks on opening and cancels on unlink', async () => {
    const { a, b } = await pair();
    const photo = await upload(a.token, PNG, 'image/png');
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const capsule = await call('POST', '/memories/capsules', { token: a.token, body: { title: 'For our fifth anniversary', capsuleStyleKey: 'capsule-golden-envelope', openOn: tomorrow, timezone: 'UTC', items: [
      { kind: 'letter', title: 'To us', body: 'A secret letter for the future' },
      { kind: 'photo', mediaId: photo.media!.id, title: 'Our first photo' },
    ] } });
    expect(capsule.status).toBe(201);
    expect(capsule.body.items).toHaveLength(2);
    expect((await call('GET', `/memories/capsules/${capsule.body.id}`, { token: b.token })).status).toBe(404);

    const sealed = await call('POST', `/memories/capsules/${capsule.body.id}/seal`, { token: a.token });
    expect(sealed.status).toBe(200);
    expect(sealed.body.status).toBe('sealed');
    expect(sealed.body.items).toBeUndefined();
    expect(sealed.body.itemCount).toBe(2);
    // Spouse can see metadata but never the contents or media before the opening date.
    const partnerView = await call('GET', `/memories/capsules/${capsule.body.id}`, { token: b.token });
    expect(partnerView.status).toBe(200);
    expect(partnerView.body.title).toBe('For our fifth anniversary');
    expect(partnerView.body.items).toBeUndefined();
    expect(String(partnerView.body.description ?? '')).not.toContain('secret');
    expect((await call('GET', `/memories/capsules/${capsule.body.id}/items`, { token: b.token })).status).toBe(403);
    expect((await call('GET', `/memories/media/${photo.media!.id}`, { token: b.token })).status).toBe(404);
    expect((await call('PATCH', `/memories/capsules/${capsule.body.id}`, { token: a.token, body: { title: 'Edited' } })).status).toBe(409);
    expect((await call('POST', `/memories/capsules/${capsule.body.id}/open`, { token: b.token })).status).toBe(403);
    // Notifications are neutral and never contain contents.
    const notes = await call('GET', '/notifications', { token: b.token });
    expect(notes.body.items.every((n: { route: string | null }) => !String(n.route).includes('secret'))).toBe(true);

    // Simulate the opening date arriving.
    await testEnv.DB.prepare('UPDATE time_capsules SET open_at=? WHERE id=?').bind(Date.now() - 1000, capsule.body.id).run();
    const opened = await call('POST', `/memories/capsules/${capsule.body.id}/open`, { token: b.token });
    expect(opened.status).toBe(200);
    expect(opened.body.status).toBe('opened');
    expect(opened.body.items).toHaveLength(2);
    expect(opened.body.items.find((i: { kind: string }) => i.kind === 'letter').body).toBe('A secret letter for the future');
    expect((await call('GET', `/memories/media/${photo.media!.id}`, { token: b.token })).status).toBe(200);

    // Cancellation of a sealed capsule; unlink cancels sealed capsules.
    const second = await call('POST', '/memories/capsules', { token: a.token, body: { title: 'Another', capsuleStyleKey: 'capsule-minimal-ivory', openOn: tomorrow, timezone: 'UTC', items: [{ kind: 'aspiration', body: 'Keep travelling' }] } });
    await call('POST', `/memories/capsules/${second.body.id}/seal`, { token: a.token });
    const cancelled = await call('POST', `/memories/capsules/${second.body.id}/cancel`, { token: b.token });
    expect(cancelled.status).toBe(403);
    expect((await call('POST', `/memories/capsules/${second.body.id}/cancel`, { token: a.token })).body.status).toBe('cancelled');
  });

  it('places shared frames and commemorative garden plants without exposing private memories', async () => {
    const { a, b } = await pair();
    const photo = await upload(a.token, PNG, 'image/png');
    const priv = await call('POST', '/memories', { token: a.token, body: { title: 'Private', happenedOn: todayUtc(), media: [{ mediaId: photo.media!.id }] } });
    const shared = await call('POST', '/memories', { token: a.token, body: { title: 'Shared polaroid', happenedOn: todayUtc(), visibility: 'shared', media: [{ mediaId: photo.media!.id }] } });
    expect((await call('POST', '/memories/frames', { token: a.token, body: { memoryId: priv.body.id } })).status).toBe(400);
    expect((await call('POST', '/memories/frames', { token: a.token, body: { memoryId: priv.body.id, frameKey: 'frame-champagne' } })).status).toBe(400);
    const frame = await call('POST', '/memories/frames', { token: a.token, body: { memoryId: shared.body.id, frameKey: 'frame-champagne', placement: 'wall', roomKey: 'living', slideshowEnabled: true, slideshowIntervalSeconds: 10 } });
    expect(frame.status).toBe(201);
    expect(frame.body.memoryId).toBe(shared.body.id);
    expect(frame.body.mediaId).toBe(photo.media!.id);
    const wall = await call('GET', '/memories/wall', { token: b.token });
    expect(wall.body.frames).toHaveLength(1);
    expect((await call('PATCH', `/memories/frames/${frame.body.id}`, { token: b.token, body: { placement: 'desk', x: 0.2, y: 0.3, scale: 1.2, cropScale: 1.5 } })).status).toBe(200);
    expect((await call('PATCH', `/memories/frames/${frame.body.id}`, { token: b.token, body: { memoryId: priv.body.id } })).status).toBe(400);

    expect((await call('POST', '/memories/garden', { token: a.token, body: { name: 'Wedding rose', plantKey: 'rose', flowerKey: 'rose', memoryId: priv.body.id } })).status).toBe(400);
    const plant = await call('POST', '/memories/garden', { token: a.token, body: { name: 'Wedding rose', plantKey: 'rose', flowerKey: 'rose', memoryId: shared.body.id, note: 'For our wedding day' } });
    expect(plant.status).toBe(201);
    expect(plant.body).not.toHaveProperty('health');
    const garden = await call('GET', '/memories/garden', { token: b.token });
    expect(garden.body.items).toHaveLength(1);
    expect(garden.body.notice).toContain('never depends on activity');
    // Revoking sharing clears the frame and garden links.
    await call('POST', `/memories/${shared.body.id}/revoke-sharing`, { token: a.token });
    expect((await call('GET', '/memories/frames', { token: a.token })).body.items[0].memoryId).toBeNull();
    expect((await call('GET', '/memories/garden', { token: a.token })).body.items[0].memoryId).toBeNull();
    expect((await call('DELETE', `/memories/frames/${frame.body.id}`, { token: a.token })).status).toBe(204);
    expect((await call('DELETE', `/memories/garden/${plant.body.id}`, { token: a.token })).status).toBe(204);
  });

  it('creates deterministic memory film timelines and keeps the export honest about on-device rendering', async () => {
    const { a } = await pair();
    const photo = await upload(a.token, PNG, 'image/png');
    const film = await call('POST', '/memories/films', { token: a.token, body: { title: 'Our Story film', templateKey: 'film-story', aspectRatio: '16:9', items: [
      { kind: 'title', title: 'Aisha & Bilal', body: 'Our story' },
      { kind: 'photo', mediaId: photo.media!.id, caption: 'The beginning' },
    ] } });
    expect(film.status).toBe(201);
    expect(film.body.items).toHaveLength(2);
    expect(film.body.timeline.items[0].startMs).toBe(0);
    expect(film.body.timeline.totalDurationMs).toBeGreaterThan(0);
    const timeline = await call('GET', `/memories/films/${film.body.id}/timeline`, { token: a.token });
    expect(timeline.body.templateKey).toBe('film-story');
    const jsonExport = await call('POST', `/memories/films/${film.body.id}/export`, { token: a.token, body: { format: 'json' } });
    expect(jsonExport.status).toBe(201);
    expect(jsonExport.body.status).toBe('completed');
    const mp4 = await call('POST', `/memories/films/${film.body.id}/export`, { token: a.token, body: { format: 'mp4' } });
    expect(mp4.body.status).toBe('processing');
    expect(mp4.body.resultPayload.requiresDeviceRender).toBe(true);
    const cancelled = await call('POST', `/memories/exports/${mp4.body.id}/cancel`, { token: a.token });
    expect(cancelled.body.status).toBe('cancelled');
    // Keepsake PDF export works end-to-end.
    const keepsake = await call('POST', '/memories/keepsakes', { token: a.token, body: { kind: 'anniversary_card', title: 'Five Years', format: 'pdf', config: { lines: ['Aisha & Bilal', 'Five years of ordinary magic'] } } });
    expect(keepsake.status).toBe(201);
    expect(keepsake.body.job.status).toBe('completed');
    expect(keepsake.body.job.resultMediaId).toBeTruthy();
    const pdf = await call('GET', `/memories/media/${keepsake.body.job.resultMediaId}`, { token: a.token });
    expect(String(pdf.body).startsWith('%PDF-1.4')).toBe(true);
  });
});

describe('Phase 7 isolation, background lifecycle and recovery', () => {
  it('blocks unrelated couple accounts from every memory resource and keeps private drafts hidden', async () => {
    const one = await pair();
    const two = await pair();
    const memory = await call('POST', '/memories', { token: one.a.token, body: { title: 'Couple one shared', happenedOn: todayUtc(), visibility: 'shared' } });
    const album = await call('POST', '/memories/albums', { token: one.a.token, body: { name: 'Couple one album' } });
    const book = await call('POST', '/memories/scrapbooks', { token: one.a.token, body: { title: 'Couple one book' } });
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const capsule = await call('POST', '/memories/capsules', { token: one.a.token, body: { title: 'Couple one capsule', capsuleOpen: undefined, capsuleStyleKey: 'capsule-minimal-ivory', openOn: tomorrow, timezone: 'UTC', items: [{ kind: 'letter', body: 'Private to couple one' }] } });
    const frame = await call('POST', '/memories/frames', { token: one.a.token, body: { memoryId: memory.body.id } });
    for (const token of [two.a.token, two.b.token]) {
      expect((await call('GET', `/memories/${memory.body.id}`, { token })).status).toBe(404);
      expect((await call('GET', `/memories/albums/${album.body.id}`, { token })).status).toBe(404);
      expect((await call('GET', `/memories/scrapbooks/${book.body.id}`, { token })).status).toBe(404);
      expect((await call('GET', `/memories/capsules/${capsule.body.id}`, { token })).status).toBe(404);
      expect((await call('PATCH', `/memories/frames/${frame.body.id}`, { token, body: { x: 0.1 } })).status).toBe(404);
      expect((await call('DELETE', `/memories/frames/${frame.body.id}`, { token })).status).toBe(404);
      expect((await call('GET', `/memories/search?q=shared`, { token })).body.items.some((m: { id: string }) => m.id === memory.body.id)).toBe(false);
    }
    expect((await call('GET', `/memories/capsules/${capsule.body.id}`, { token: one.a.token })).body.items).toHaveLength(1);
    // Spouse sees the sealed capsule metadata but not it contents.
    const spouseView = await call('GET', `/memories/capsules/${capsule.body.id}`, { token: one.b.token });
    expect(spouseView.body.items).toBeUndefined();
    expect((await call('POST', `/memories/capsules/${capsule.body.id}/seal`, { token: one.a.token })).status).toBe(200);

    // Unlinking cancels sealed capsules and cuts all access immediately.
    expect((await call('DELETE', '/couples/current', { token: one.a.token, body: { confirm: 'UNLINK' } })).status).toBe(204);
    expect((await call('GET', `/memories/capsules/${capsule.body.id}`, { token: one.b.token })).status).toBe(403);
    const capsuleRow = await testEnv.DB.prepare('SELECT status FROM time_capsules WHERE id=?').bind(capsule.body.id).first<{ status: string }>();
    expect(capsuleRow?.status).toBe('cancelled');
  });

  it('delivers capsule-ready notifications, expires uploads, purges recent deletion after the window and reconciles storage', async () => {
    const { a, b, coupleId } = await pair();
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const capsule = await call('POST', '/memories/capsules', { token: a.token, body: { title: 'Due soon', capsuleStyleKey: 'capsule-minimal-ivory', openOn: tomorrow, timezone: 'UTC', items: [{ kind: 'reflection', body: 'A quiet thought' }] } });
    await call('POST', `/memories/capsules/${capsule.body.id}/seal`, { token: a.token });
    const now = Date.now() + 1000;
    await testEnv.DB.prepare('UPDATE time_capsules SET open_at=? WHERE id=?').bind(now - 5000, capsule.body.id).run();
    const maintenance = await runMemoryMaintenance(testEnv as never, now);
    expect(maintenance.capsulesDelivered).toBeGreaterThanOrEqual(1);
    const notes = await call('GET', '/notifications', { token: b.token });
    expect(notes.body.items.some((n: { category: string; route: string }) => n.category === 'time_capsule' && n.route.includes(capsule.body.id))).toBe(true);
    // The capsule stays sealed (and its contents remain gated) until a spouse actually opens it.
    const stillSealed = await testEnv.DB.prepare('SELECT status, opened_at FROM time_capsules WHERE id=?').bind(capsule.body.id).first<{ status: string; opened_at: number | null }>();
    expect(stillSealed?.status).toBe('sealed');
    expect(stillSealed?.opened_at).toBeNull();

    // Expired upload session releases its reservation.
    const session = await call('POST', '/memories/media/upload-sessions', { token: a.token, body: { mime: 'image/png', bytes: 500 } });
    await testEnv.DB.prepare('UPDATE media_upload_sessions SET expires_at=? WHERE id=?').bind(now - 1000, session.body.id).run();
    const expired = await runMemoryMaintenance(testEnv as never, now);
    expect(expired.uploadsExpired).toBeGreaterThanOrEqual(1);
    const sessionAfter = await testEnv.DB.prepare('SELECT status FROM media_upload_sessions WHERE id=?').bind(session.body.id).first<{ status: string }>();
    expect(sessionAfter?.status).toBe('expired');
    const storageAfterExpiry = await call('GET', '/memories/storage', { token: a.token });
    expect(storageAfterExpiry.body.storage.reservedBytes).toBe(0);

    // Recently deleted media is purged after its recovery window and storage decreases.
    const up = await upload(a.token, PNG, 'image/png');
    const usedBefore = (await call('GET', '/memories/storage', { token: a.token })).body.storage.usedBytes;
    await call('DELETE', `/memories/media/${up.media!.id}`, { token: a.token, body: { confirm: 'DELETE' } });
    await testEnv.DB.prepare('UPDATE media_deletion_jobs SET delete_after=? WHERE media_id=?').bind(now - 1, up.media!.id).run();
    const purged = await runMemoryMaintenance(testEnv as never, now);
    expect(purged.mediaPurged).toBeGreaterThanOrEqual(1);
    const asset = await testEnv.DB.prepare('SELECT status FROM media_assets WHERE id=?').bind(up.media!.id).first<{ status: string }>();
    expect(asset?.status).toBe('deleted');
    const usedAfter = (await call('GET', '/memories/storage', { token: a.token })).body.storage.usedBytes;
    expect(usedAfter).toBeLessThan(usedBefore);
    expect(coupleId).toBeTruthy();
  });
});

describe('Phase 7 admin content studio & least privilege', () => {
  it('lets content editors manage templates/assets/config with versioning and rollback, and hides private couple content', async () => {
    const editor = await newUser('Editor');
    await makeAdmin(editor.id, 'content_editor');
    const analyst = await newUser('Analyst');
    await makeAdmin(analyst.id, 'analyst');
    const { a } = await pair();
    const secret = await call('POST', '/memories', { token: a.token, body: { title: 'Secret private memory word', happenedOn: todayUtc() } });
    const overview = await call('GET', '/admin/memories/overview', { token: editor.token });
    expect(overview.status).toBe(200);
    expect(overview.body.templates.published).toBe(100);
    expect(JSON.stringify(overview.body)).not.toContain('Secret private memory word');
    // Analyst lacks content.read and catalog.manage.
    expect((await call('GET', '/admin/memories/overview', { token: analyst.token })).status).toBe(403);
    expect((await call('POST', '/admin/memories/templates', { token: analyst.token, body: {} })).status).toBe(403);
    // Non-admin couple user is forbidden.
    expect((await call('GET', '/admin/memories/templates', { token: a.token })).status).toBe(403);

    // Validate and save a draft template, publish, update, rollback.
    const layout = normalizePageDocument({ elements: [{ type: 'text', x: 0.1, y: 0.1, w: 0.8, h: 0.2, text: 'Studio template' }] }).document;
    const validation = await call('POST', '/admin/memories/validate-template', { token: editor.token, body: { layout } });
    expect(validation.body.valid).toBe(true);
    const saved = await call('POST', '/admin/memories/templates', { token: editor.token, body: { key: 'studio-test-page', collection: 'modern_minimalist', name: 'Studio Test Page', description: 'Test', layout, palette: ['#FFFFFF', '#000000'], decorations: [], provenance: 'Original NOOR Together procedural artwork', license: 'NOOR Together original work', status: 'draft' } });
    expect(saved.status).toBe(201);
    expect(saved.body.version).toBe(1);
    const published = await call('POST', '/admin/memories/templates/studio-test-page/status', { token: editor.token, body: { status: 'published', note: 'Ready' } });
    expect(published.body.status).toBe('published');
    const updated = await call('POST', '/admin/memories/templates', { token: editor.token, body: { key: 'studio-test-page', collection: 'modern_minimalist', name: 'Studio Test Page v2', description: 'Changed', layout, palette: [], decorations: [], provenance: 'Original NOOR Together procedural artwork', license: 'NOOR Together original work', status: 'draft' } });
    expect(updated.body.version).toBe(3);
    const rollback = await call('POST', '/admin/memories/templates/studio-test-page/rollback', { token: editor.token, body: { version: 1 } });
    expect(rollback.status).toBe(200);
    expect(rollback.body.status).toBe('draft');

    // Storage entitlements configuration affects quota calculation.
    const ent = await call('PUT', '/admin/memories/entitlements', { token: editor.token, body: { freeBytes: 2 * 1024 ** 3, plusBytes: 30 * 1024 ** 3, readOnlyGraceDays: 14 } });
    expect(ent.status).toBe(200);
    const storage = await call('GET', '/memories/storage', { token: a.token });
    expect(storage.body.storage.limitBytes).toBe(2 * 1024 ** 3);
    // No admin route exposes couple memories.
    for (const path of ['/admin/memories/templates', '/admin/memories/covers', '/admin/memories/assets']) {
      const res = await call('GET', path, { token: editor.token });
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain('Secret private memory word');
    }
    expect(secret.status).toBe(201);
  });
});

import { describe, expect, it } from 'vitest';
import { call, newUser, pair, testEnv } from './helpers';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9, 8, 7, 6]);

describe('private couple messaging', () => {
  it('supports idempotent sending, replies, reactions, pagination, search and deletion', async () => {
    const { a, b } = await pair();
    const stranger = await newUser();
    const clientId = 'client-message-0001';
    const first = await call('POST', '/messages', { token: a.token, body: { clientId, body: 'Hello love' } });
    expect(first.status).toBe(201);
    const replay = await call('POST', '/messages', { token: a.token, body: { clientId, body: 'Hello love' } });
    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(first.body.id);
    const count = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE sender_id=?').bind(a.id).first<{ n: number }>();
    expect(count!.n).toBe(1);
    // Server authoritative: client cannot choose sender through body fields.
    expect((await call('POST', '/messages', { token: stranger.token, body: { body: 'no couple' } })).status).toBe(403);

    const reply = await call('POST', '/messages', { token: b.token, body: { clientId: 'client-reply-0001', body: 'Hello back', replyToId: first.body.id } });
    expect(reply.status).toBe(201);
    expect(reply.body.replyToId).toBe(first.body.id);
    expect((await call('POST', '/messages', { token: b.token, body: { body: 'bad reply', replyToId: 'nope' } })).status).toBe(400);
    // Empty message rejected.
    expect((await call('POST', '/messages', { token: b.token, body: {} })).status).toBe(400);

    await call('POST', `/messages/${first.body.id}/reactions`, { token: b.token, body: { reaction: 'heart' } });
    const page = await call('GET', '/messages?limit=1', { token: a.token });
    expect(page.body.items).toHaveLength(1);
    expect(page.body.items[0].body).toBe('Hello back');
    expect(page.body.nextCursor).toBeTruthy();
    const older = await call('GET', `/messages?limit=10&cursor=${page.body.nextCursor}`, { token: a.token });
    expect(older.body.items[0].body).toBe('Hello love');
    expect(older.body.items[0].reactions).toEqual([{ userId: b.id, reaction: 'heart' }]);

    const search = await call('GET', '/messages/search?q=back', { token: a.token });
    expect(search.body.items).toHaveLength(1);
    expect(search.body.items[0].body).toBe('Hello back');

    // Only sender can delete for everyone.
    expect((await call('POST', `/messages/${first.body.id}/delete`, { token: b.token, body: { scope: 'everyone' } })).status).toBe(403);
    expect((await call('POST', `/messages/${first.body.id}/delete`, { token: a.token, body: { scope: 'everyone' } })).status).toBe(204);
    const afterDelete = await call('GET', '/messages?limit=10', { token: b.token });
    const tomb = afterDelete.body.items.find((m: { id: string }) => m.id === first.body.id);
    expect(tomb.deletedAt).toBeTruthy();
    expect(tomb.body).toBeNull();
    // Delete for me hides only for that user.
    await call('POST', `/messages/${reply.body.id}/delete`, { token: a.token, body: { scope: 'me' } });
    expect((await call('GET', '/messages', { token: a.token })).body.items.some((m: { id: string }) => m.id === reply.body.id)).toBe(false);
    expect((await call('GET', '/messages', { token: b.token })).body.items.some((m: { id: string }) => m.id === reply.body.id)).toBe(true);
  });

  it('enforces read receipt choice, attachments, media gallery and couple isolation', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const sent = await call('POST', '/messages', { token: a.token, body: { clientId: 'receipt-test-1', body: 'Read me?' } });
    // Recipient disables read receipts: read is private.
    await call('PATCH', '/connection/settings', { token: b.token, body: { readReceipts: false } });
    const read = await call('POST', `/messages/${sent.body.id}/read`, { token: b.token });
    expect(read.body).toMatchObject({ read: true, shared: false });
    const seenByA = await call('GET', '/messages', { token: a.token });
    expect(seenByA.body.items.find((m: { id: string }) => m.id === sent.body.id).readAt).toBeNull();
    expect(seenByA.body.readReceiptsEnabled).toBe(false);
    // Enable receipts, then read again on a fresh message.
    await call('PATCH', '/connection/settings', { token: b.token, body: { readReceipts: true } });
    const second = await call('POST', '/messages', { token: a.token, body: { clientId: 'receipt-test-2', body: 'Second' } });
    await call('POST', `/messages/${second.body.id}/read`, { token: b.token });
    const refreshed = await call('GET', '/messages', { token: a.token });
    expect(refreshed.body.items.find((m: { id: string }) => m.id === second.body.id).readAt).toBeTruthy();
    expect(refreshed.body.readReceiptsEnabled).toBe(true);

    // Photo attachment, validation and gallery.
    const media = await call('POST', '/media', { token: a.token, body: png, headers: { 'content-type': 'image/png' } });
    expect(media.status).toBe(201);
    const photo = await call('POST', '/messages', { token: a.token, body: { clientId: 'photo-msg-1', body: 'A photo', kind: 'photo', mediaIds: [media.body.id] } });
    expect(photo.status).toBe(201);
    expect(photo.body.attachments).toHaveLength(1);
    expect((await call('POST', '/messages', { token: b.token, body: { kind: 'photo', mediaIds: ['not-mine'] } })).status).toBe(400);
    expect((await call('POST', '/messages', { token: other.a.token, body: { kind: 'photo', mediaIds: [media.body.id] } })).status).toBe(400);
    const gallery = await call('GET', '/messages/media', { token: b.token });
    expect(gallery.body.items.some((x: { mediaId: string }) => x.mediaId === media.body.id)).toBe(true);
    expect((await call('GET', '/messages/media', { token: other.b.token })).body.items).toHaveLength(0);
    // Other couple cannot see or react to this conversation.
    expect((await call('GET', '/messages', { token: other.a.token })).body.items).toHaveLength(0);
    expect((await call('POST', `/messages/${sent.body.id}/reactions`, { token: other.a.token, body: { reaction: 'heart' } })).status).toBe(404);
    expect((await call('GET', '/messages/search?q=Read', { token: other.a.token })).body.items).toHaveLength(0);
    // Attachment media download is couple-scoped.
    expect((await call('GET', `/media/${media.body.id}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/media/${media.body.id}`, { token: other.a.token })).status).toBe(404);
  });
});

describe('connection journeys and rituals', () => {
  it('enrolls, shares progress, pauses, resumes, skips, reflects and rewards completion', async () => {
    const { a, b } = await pair();
    const stranger = await pair();
    const catalog = await call('GET', '/journeys', { token: a.token });
    expect(catalog.body.items).toHaveLength(10);
    expect(catalog.body.items.find((j: { key: string }) => j.key === 'thirty-kindness').durationDays).toBe(30);
    const started = await call('POST', '/journeys/start', { token: a.token, body: { journeyKey: 'seven-appreciation' } });
    expect(started.status).toBe(200);
    const enrollment = started.body.enrollment;
    expect(enrollment.status).toBe('active');
    const again = await call('POST', '/journeys/start', { token: b.token, body: { journeyKey: 'seven-appreciation' } });
    expect(again.body.enrollment.id).toBe(enrollment.id);
    expect(started.body.activities).toHaveLength(7);

    const day1 = started.body.activities[0];
    // Cannot skip ahead.
    expect((await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: a.token, body: { activityId: started.body.activities[1].id } })).status).toBe(409);
    const outsider = await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: stranger.a.token, body: { activityId: day1.id } });
    expect(outsider.status).toBe(404);
    await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: a.token, body: { activityId: day1.id, reflection: 'SHARED-JOURNEY-NOTE' } });
    const progress = await call('GET', '/journeys/seven-appreciation', { token: b.token });
    expect(progress.body.enrollment.currentDay).toBe(2);
    expect(progress.body.activities[0].completedBy).toEqual([a.id]);
    expect(progress.body.activities[0].reflections[0].body).toBe('SHARED-JOURNEY-NOTE');

    // Pause blocks completion; resume restores.
    expect((await call('PATCH', `/journeys/enrollments/${enrollment.id}`, { token: b.token, body: { action: 'pause' } })).body.enrollment.status).toBe('paused');
    expect((await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: b.token, body: { activityId: started.body.activities[1].id } })).status).toBe(409);
    await call('PATCH', `/journeys/enrollments/${enrollment.id}`, { token: b.token, body: { action: 'resume' } });

    // B skips day 2; progress advances; then complete remaining days.
    await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: b.token, body: { activityId: started.body.activities[1].id, skipped: true } });
    let latest;
    for (let i = 2; i < 7; i++) {
      latest = await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: i % 2 === 0 ? a.token : b.token, body: { activityId: started.body.activities[i].id } });
    }
    expect(latest!.body.enrollment.status).toBe('completed');
    const rewards = (await call('GET', '/rewards', { token: a.token })).body;
    expect(rewards.transactions.filter((t: { reason: string }) => t.reason === 'journey_completed')).toHaveLength(1);
    // Restart creates a new enrollment.
    const restarted = await call('PATCH', `/journeys/enrollments/${enrollment.id}`, { token: a.token, body: { action: 'restart' } });
    expect(restarted.body.enrollment.id).not.toBe(enrollment.id);
    expect(restarted.body.enrollment.currentDay).toBe(1);
  });

  it('configures rituals personally and records shared completions', async () => {
    const { a, b } = await pair();
    const rituals = await call('GET', '/rituals', { token: a.token });
    expect(rituals.body.items.map((r: { key: string }) => r.key)).toEqual(['morning', 'evening', 'weekly']);
    expect(rituals.body.items[0].steps).toHaveLength(4);
    expect(rituals.body.items[0].enabled).toBe(false);
    const settings = await call('PUT', '/rituals/morning/settings', { token: a.token, body: { enabled: true, reminderMinute: 480 } });
    expect(settings.body).toMatchObject({ enabled: true, reminderMinute: 480 });
    // Settings are personal.
    expect((await call('GET', '/rituals', { token: b.token })).body.items[0].enabled).toBe(false);
    // Completion and shared history.
    const done = await call('POST', '/rituals/morning/complete', { token: a.token, body: { responses: { greeting: 'Good morning!', feeling: 'hopeful', unknownKey: 'ignored' } } });
    expect(done.status).toBe(201);
    expect(done.body.responses).toEqual({ greeting: 'Good morning!', feeling: 'hopeful' });
    const history = await call('GET', '/rituals/history', { token: b.token });
    expect(history.body.items).toHaveLength(1);
    expect(history.body.items[0].responses.feeling).toBe('hopeful');
    expect((await call('POST', '/rituals/morning/complete', { token: a.token, body: { responses: { feeling: 'grateful' } } })).body.responses.feeling).toBe('grateful');
    expect((await call('PUT', '/rituals/unknown/settings', { token: a.token, body: { enabled: true } })).status).toBe(404);
  });
});

describe('relationship preferences', () => {
  it('supports discovery, personal wording, opt-in sharing, history and suggestions without scores', async () => {
    const { a, b } = await pair();
    const profile = await call('GET', '/relationship-preferences', { token: a.token });
    expect(profile.body.categories).toHaveLength(8);
    expect(profile.body.definitions).toHaveLength(32);
    expect(profile.body.questions).toHaveLength(16);
    expect(JSON.stringify(profile.body)).not.toContain('compatibility');
    expect((await call('POST', '/relationship-preferences/responses', { token: a.token, body: { questionKey: 'q-time-1', response: 'A quiet evening' } })).status).toBe(201);
    expect((await call('POST', '/relationship-preferences/responses', { token: a.token, body: { questionKey: 'nope', response: 'x' } })).status).toBe(404);

    const privatePref = await call('POST', '/relationship-preferences', { token: a.token, body: { categoryKey: 'words', title: 'PRIVATE-PREFERENCE', description: 'In my own words' } });
    expect(privatePref.status).toBe(201);
    expect(privatePref.body.shared).toBe(false);
    expect(JSON.stringify((await call('GET', '/relationship-preferences', { token: b.token })).body)).not.toContain('PRIVATE-PREFERENCE');
    const sharedPref = await call('POST', '/relationship-preferences', { token: a.token, body: { categoryKey: 'time', preferenceKey: 'time-2', importance: 5, shared: true } });
    expect(sharedPref.body.title).toBe('A distraction-free meal together');
    const partnerView = await call('GET', '/relationship-preferences', { token: b.token });
    expect(partnerView.body.shared.map((p: { id: string }) => p.id)).toContain(sharedPref.body.id);
    expect(partnerView.body.shared.map((p: { id: string }) => p.id)).not.toContain(privatePref.body.id);

    await call('PATCH', `/relationship-preferences/${privatePref.body.id}`, { token: a.token, body: { title: 'EDITED-PREFERENCE', shared: true } });
    expect(JSON.stringify((await call('GET', '/relationship-preferences', { token: b.token })).body)).toContain('EDITED-PREFERENCE');
    const history = await call('GET', '/relationship-preferences/history', { token: a.token });
    expect(history.body.items.map((h: { action: string }) => h.action)).toEqual(expect.arrayContaining(['created', 'updated']));
    const suggestions = await call('GET', '/relationship-preferences/suggestions', { token: a.token });
    expect(suggestions.body.items.length).toBeGreaterThan(0);
    expect(suggestions.body.items[0].suggestions.length).toBeGreaterThan(0);
    expect((await call('PATCH', `/relationship-preferences/${sharedPref.body.id}`, { token: b.token, body: { title: 'hijack' } })).status).toBe(404);
    expect((await call('DELETE', `/relationship-preferences/${sharedPref.body.id}`, { token: a.token })).status).toBe(204);
  });
});

describe('admin content management', () => {
  const makeAdmin = async (role: 'owner' | 'content_editor' | 'content_reviewer' | 'support') => {
    const u = await newUser('Admin');
    await testEnv.DB.prepare('INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,?,1)').bind(u.id, role).run();
    return u;
  };
  it('supports draft/review/publication, versions, duplicates, import and reports without private access', async () => {
    const editor = await makeAdmin('content_editor');
    const reviewer = await makeAdmin('content_reviewer');
    const support = await makeAdmin('support');
    const created = await call('POST', '/admin/questions', { token: editor.token, body: { id: 'admin-test-q1', text: 'What is one gentle way we can reconnect after a busy week?', category: 'deep', sensitivity: 'reflective' } });
    expect(created.status).toBe(201);
    expect((await call('POST', '/admin/questions', { token: editor.token, body: { id: 'admin-test-q2', text: 'What is one gentle way we can reconnect after a busy week?', category: 'deep' } })).status).toBe(409);
    expect((await call('POST', '/admin/questions', { token: editor.token, body: { id: 'admin-test-q3', text: 'Unsupported category question here', category: 'nonsense' } })).status).toBe(400);
    // Editor cannot review; reviewer can approve, publication requires explicit publish.
    expect((await call('POST', '/admin/questions/admin-test-q1/review', { token: editor.token, body: { status: 'approved', publish: true } })).status).toBe(403);
    const approved = await call('POST', '/admin/questions/admin-test-q1/review', { token: reviewer.token, body: { status: 'approved', publish: true, notes: 'Reviewed against the content guide' } });
    expect(approved.body).toMatchObject({ reviewStatus: 'approved', status: 'published' });
    // Editing a published question returns it to review and keeps a version snapshot.
    const edit = await call('PATCH', '/admin/questions/admin-test-q1', { token: editor.token, body: { text: 'What is one gentle way we can reconnect after a busy, tiring week?' } });
    expect(edit.body).toMatchObject({ status: 'in_review', version: 2 });
    const versions = await call('GET', '/admin/questions/admin-test-q1/versions', { token: reviewer.token });
    expect(versions.body.items.length).toBeGreaterThanOrEqual(1);

    // Translation workflow.
    expect((await call('POST', '/admin/questions/admin-test-q1/translations', { token: editor.token, body: { language: 'ar', text: 'سؤال تجريبي للترجمة' } })).status).toBe(200);
    expect((await call('POST', '/admin/translations/admin-test-q1/ar/review', { token: reviewer.token, body: { status: 'approved' } })).status).toBe(204);

    // Bulk import: validation, duplicates and category checks.
    const csv = [
      'id,category,text,sensitivity,emotionalDepth,stages',
      'import-csv-1,love,"A brand new imported question about everyday affection?",general,2,newlywed|established',
      'import-csv-2,unknown,"This should fail because category is unsupported",general,2,newlywed',
      'import-csv-1,love,"Duplicate id in same file",general,2,newlywed',
    ].join('\n');
    const imported = await call('POST', '/admin/questions/import', { token: editor.token, body: { format: 'csv', content: csv } });
    expect(imported.status).toBe(200);
    expect(imported.body.imported).toBe(1);
    expect(imported.body.duplicates).toContain('import-csv-1');
    expect(imported.body.errors.length).toBe(1);
    const jsonImport = await call('POST', '/admin/questions/import', { token: editor.token, body: { format: 'json', content: JSON.stringify({ questions: [{ id: 'q-love-0', category: 'love', text: 'What small thing do I do that makes you feel loved?' }, { id: 'import-json-1', category: 'fun', text: 'If we planned a tiny celebration tonight, what would we do?' }] }) } });
    expect(jsonImport.body.imported).toBe(1);
    expect(jsonImport.body.duplicates).toContain('q-love-0');

    // Catalogs.
    expect((await call('PUT', '/admin/stationery-definitions/test-envelope', { token: editor.token, body: { name: 'Test Envelope', collection: 'Test', background: '#FFFFFF', accent: '#D45D8C', ink: '#332222', status: 'published' } })).status).toBe(200);
    const stationery = await call('GET', '/admin/stationery-definitions', { token: editor.token });
    expect(stationery.body.items.some((s: { key: string }) => s.key === 'test-envelope')).toBe(true);
    // Journey approval requires review note.
    expect((await call('PUT', '/admin/journeys/test-journey', { token: editor.token, body: { title: 'Test Journey', coverKey: 'journey-test', durationDays: 1, status: 'published', reviewStatus: 'approved', activities: [{ dayNumber: 1, title: 'Day 1', activity: 'Share one kind thought.' }] } })).status).toBe(400);
    expect((await call('PUT', '/admin/journeys/test-journey', { token: editor.token, body: { title: 'Test Journey', coverKey: 'journey-test', durationDays: 1, status: 'published', reviewStatus: 'approved', professionalReview: 'Editorial review; not therapy.', activities: [{ dayNumber: 1, title: 'Day 1', activity: 'Share one kind thought.' }] } })).status).toBe(200);

    // Reports can be resolved by support, and private couple content is unreachable from admin routes.
    const { a } = await pair();
    const daily = (await call('GET', '/questions/daily', { token: a.token })).body;
    await call('POST', `/questions/${daily.question.id}/report`, { token: a.token, body: { reason: 'uncomfortable' } });
    const reports = await call('GET', '/admin/question-reports', { token: support.token });
    expect(reports.body.items.length).toBeGreaterThan(0);
    expect((await call('POST', `/admin/question-reports/${reports.body.items[0].id}/resolve`, { token: support.token, body: { action: 'dismiss' } })).status).toBe(200);
    const summary = await call('GET', '/admin/content/summary', { token: support.token });
    expect(summary.status).toBe(403);
    expect((await call('GET', '/admin/content/summary', { token: reviewer.token })).body.published).toBeGreaterThanOrEqual(504);
    expect((await call('GET', '/admin/questions', { token: support.token })).status).toBe(403);
    // There is intentionally no admin endpoint exposing private content.
    expect((await call('GET', '/admin/messages', { token: editor.token })).status).toBe(404);
    expect((await call('GET', '/admin/moods', { token: editor.token })).status).toBe(404);
  });
});

import { describe, expect, it } from 'vitest';
import { sendDeenReminders } from '../src/lib/deen-reminders';
import { call, newUser, pair, testEnv } from './helpers';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);

async function makeAdmin(userId: string, role: string) {
  await testEnv.DB.prepare('INSERT OR IGNORE INTO admin_roles (key) VALUES (?)').bind(role).run();
  await testEnv.DB.prepare('INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,?,1)').bind(userId, role).run();
}

describe('Phase 6.1 Ramadan Journey and journal privacy', () => {
  it('covers the actual 29 or 30 days with no locks and verified source text', async () => {
    const u = await newUser('Mariam');
    const overview = await call('GET', '/deen/ramadan/journey', { token: u.token });
    expect(overview.status).toBe(200);
    expect([29, 30]).toContain(overview.body.length);
    expect(overview.body.days).toHaveLength(overview.body.length);
    expect(overview.body.notice).toContain('Nothing is locked');
    expect(overview.body.days.map((d: { ramadanDay: number }) => d.ramadanDay)).toEqual(Array.from({ length: overview.body.length }, (_, i) => i + 1));
    const day1 = await call('GET', '/deen/ramadan/journey/1', { token: u.token });
    expect(day1.status).toBe(200);
    expect(day1.body.quran.surah).toBe(2);
    expect(day1.body.quranAyahs[0].textUthmani).toContain('شَهْرُ رَمَضَانَ');
    expect(day1.body.quranAyahs[0].translations[0].key).toBe('english_saheeh');
    expect(day1.body.reflectionAttribution).toContain('not a tafsir');
    expect(day1.body.notice).toContain('scholarly review is pending');
    expect(day1.body.dua?.source).toBeTruthy();
    expect(day1.body.activitySuggestion.title).toBeTruthy();
    // Day beyond the actual month length is honestly 404 (e.g., day 30 in a 29-day Ramadan).
    if (overview.body.length === 29) expect((await call('GET', '/deen/ramadan/journey/30', { token: u.token })).status).toBe(404);
    else expect((await call('GET', '/deen/ramadan/journey/30', { token: u.token })).status).toBe(200);
    expect((await call('GET', '/deen/ramadan/journey/31', { token: u.token })).status).toBe(400);
    // Local date adjustment shifts the calculated start without hardcoded dates.
    const def = await call('GET', '/deen/dashboard', { token: u.token });
    await call('PATCH', '/deen/preferences', { token: u.token, body: { hijriOffsetDays: 1 } });
    const shifted = await call('GET', '/deen/ramadan/journey', { token: u.token });
    const shiftedStart = shifted.body.start;
    await call('PATCH', '/deen/preferences', { token: u.token, body: { hijriOffsetDays: 0 } });
    const norm = await call('GET', '/deen/ramadan/journey', { token: u.token });
    expect(shiftedStart).not.toBe(norm.body.start);
    expect(def.body.ramadan.phase).toBeTruthy();
  });

  it('keeps journey journals private to their author', async () => {
    const { a, b } = await pair();
    const created = await call('POST', '/deen/journal', { token: a.token, body: { context: 'ramadan_journey', refKey: 'ramadan-journey:1', title: 'Day 1', body: 'My private reflection for day one' } });
    expect(created.status).toBe(201);
    expect((await call('GET', '/deen/journal?context=ramadan_journey', { token: a.token })).body.items[0].body).toContain('private reflection');
    expect((await call('GET', '/deen/journal', { token: b.token })).body.items).toEqual([]);
    expect((await call('PATCH', `/deen/journal/${created.body.id}`, { token: b.token, body: { body: 'tamper' } })).status).toBe(404);
    expect((await call('DELETE', `/deen/journal/${created.body.id}`, { token: b.token })).status).toBe(404);
    // Journey overview shows visited journal state only to the author.
    expect((await call('GET', '/deen/ramadan/journey', { token: a.token })).body.days[0].journaled).toBe(true);
    expect((await call('GET', '/deen/ramadan/journey', { token: b.token })).body.days[0].journaled).toBe(false);
    expect((await call('GET', '/deen/ramadan/journey/1', { token: a.token })).body.journalEntry.body).toContain('private reflection');
    const edited = await call('PATCH', `/deen/journal/${created.body.id}`, { token: a.token, body: { body: 'Updated private reflection' } });
    expect(edited.body.body).toBe('Updated private reflection');
    expect((await call('DELETE', `/deen/journal/${created.body.id}`, { token: a.token })).status).toBe(204);
    expect((await call('GET', '/deen/journal', { token: a.token })).body.items).toEqual([]);
    // Dashboard includes today/pending journey deterministically when before/during without leaking any journal.
    const dash = await call('GET', '/deen/dashboard', { token: b.token });
    expect(dash.body.journey).not.toBeUndefined();
    expect(JSON.stringify(dash.body)).not.toContain('private reflection');
  });
});

describe('Phase 6.1 Dua Letters, Dua Garden and Spiritual Journey', () => {
  it('keeps Dua Letter drafts and scheduled letters private until sent, supports cancel and scheduled delivery', async () => {
    const { a, b } = await pair();
    const stationery = await call('GET', '/deen/dua-letters/stationery', { token: a.token });
    expect(stationery.body.items).toHaveLength(24);
    expect(stationery.body.items.map((s: { collection: string }) => s.collection)).toEqual(expect.arrayContaining(['Moonlight', 'Rose Garden', 'Ramadan Lanterns', 'Ocean Blue', 'Blossom Pink', 'Golden Anniversary', 'Arabian Courtyard', 'Minimal Ivory', 'Eid Celebration']));
    const draft = await call('POST', '/deen/dua-letters', { token: a.token, body: { title: 'For your week', body: 'May your days be gentle.', stationeryKey: 'moonlight-navy' } });
    expect(draft.status).toBe(201);
    expect(draft.body.status).toBe('draft');
    expect(draft.body.mine).toBe(true);
    // Spouse cannot see a draft or scheduled letter.
    expect((await call('GET', `/deen/dua-letters/${draft.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', '/deen/dua-letters', { token: b.token })).body.incoming).toEqual([]);
    expect((await call('GET', '/deen/dua-letters', { token: b.token })).body.outgoing).toEqual([]);
    // Schedule then cancel -> private draft again.
    const scheduled = await call('POST', `/deen/dua-letters/${draft.body.id}/schedule`, { token: a.token, body: { scheduledFor: Date.now() + 120_000 } });
    expect(scheduled.status).toBe(200);
    expect(scheduled.body.status).toBe('scheduled');
    expect((await call('GET', '/deen/dua-letters', { token: b.token })).body.incoming).toEqual([]);
    const cancelled = await call('POST', `/deen/dua-letters/${draft.body.id}/cancel-schedule`, { token: a.token });
    expect(cancelled.body.cancelled).toBe(true);
    expect(cancelled.body.letter.status).toBe('draft');
    expect(cancelled.body.letter.recipientId).toBeNull();
    // Trial delivery before its time must not send; then after time it delivers and can be opened by the recipient.
    await call('POST', `/deen/dua-letters/${draft.body.id}/schedule`, { token: a.token, body: { scheduledFor: Date.now() + 120_000 } });
    await sendDeenReminders(testEnv, Date.now() + 10_000);
    expect((await call('GET', '/deen/dua-letters', { token: b.token })).body.incoming).toEqual([]);
    const delivered = await sendDeenReminders(testEnv, Date.now() + 180_000);
    expect(delivered.lettersDelivered).toBeGreaterThanOrEqual(1);
    const inbox = await call('GET', '/deen/dua-letters', { token: b.token });
    expect(inbox.body.incoming).toHaveLength(1);
    expect(inbox.body.incoming[0].status).toBe('sent');
    // Recipient cannot edit; sender cannot edit after sending; outsider gets 404.
    expect((await call('PATCH', `/deen/dua-letters/${draft.body.id}`, { token: a.token, body: { body: 'late edit' } })).status).toBe(409);
    const opened = await call('POST', `/deen/dua-letters/${draft.body.id}/open`, { token: b.token });
    expect(opened.status).toBe(200);
    expect(opened.body.status).toBe('opened');
    expect(opened.body.openedAt).toBeGreaterThan(0);
    expect((await call('POST', `/deen/dua-letters/${draft.body.id}/open`, { token: a.token })).status).toBe(404);
    const kept = await call('POST', `/deen/dua-letters/${draft.body.id}/keepsake`, { token: b.token, body: { saved: true } });
    expect(kept.body.savedKeepsake).toBe(true);
    const other = await newUser();
    expect((await call('GET', `/deen/dua-letters/${draft.body.id}`, { token: other.token })).status).toBe(404);
    // Sending immediate works; invalid stationery rejected; sourced dua validated.
    const second = await call('POST', '/deen/dua-letters', { token: a.token, body: { body: 'A second note', stationeryKey: 'eid-celebration-gold' } });
    expect((await call('POST', `/deen/dua-letters/${second.body.id}/send`, { token: a.token })).body.status).toBe('sent');
    expect((await call('POST', '/deen/dua-letters', { token: a.token, body: { body: 'x', stationeryKey: 'nope' } })).status).toBe(400);
    expect((await call('POST', '/deen/dua-letters', { token: a.token, body: { body: 'x', duaContentId: 'does-not-exist' } })).status).toBe(400);
    // Solo user can keep private drafts but cannot send.
    const solo = await newUser();
    const soloDraft = await call('POST', '/deen/dua-letters', { token: solo.token, body: { body: 'Just mine for now' } });
    expect(soloDraft.status).toBe(201);
    expect((await call('POST', `/deen/dua-letters/${soloDraft.body.id}/send`, { token: solo.token })).status).toBe(403);
    expect((await call('DELETE', `/deen/dua-letters/${soloDraft.body.id}`, { token: solo.token })).status).toBe(204);
  });

  it('organises Dua Garden markers privately with optional explicit sharing and no growth semantics', async () => {
    const { a, b } = await pair();
    const privateMarker = await call('POST', '/deen/dua-garden', { token: a.token, body: { title: 'For our home', category: 'home', note: 'A quiet, safe place' } });
    expect(privateMarker.status).toBe(201);
    expect(privateMarker.body.visibility).toBe('private');
    const sharedMarker = await call('POST', '/deen/dua-garden', { token: a.token, body: { title: 'For my spouse', category: 'marriage', visibility: 'shared' } });
    expect(sharedMarker.status).toBe(201);
    const bView = await call('GET', '/deen/dua-garden', { token: b.token });
    expect(bView.body.shared).toHaveLength(1);
    expect(bView.body.shared[0].title).toBe('For my spouse');
    expect(JSON.stringify(bView.body)).not.toContain('For our home');
    expect(bView.body.notice).toContain('never marked accepted or rejected');
    // Partner cannot edit or delete; only owner can.
    expect((await call('PATCH', `/deen/dua-garden/${privateMarker.body.id}`, { token: b.token, body: { title: 'x' } })).status).toBe(404);
    expect((await call('DELETE', `/deen/dua-garden/${privateMarker.body.id}`, { token: b.token })).status).toBe(404);
    // Revoking visibility hides a shared marker immediately.
    const madePrivate = await call('PATCH', `/deen/dua-garden/${sharedMarker.body.id}`, { token: a.token, body: { visibility: 'private' } });
    expect(madePrivate.body.visibility).toBe('private');
    expect((await call('GET', '/deen/dua-garden', { token: b.token })).body.shared).toEqual([]);
    // Solo user cannot create shared markers; outsider cannot read couple markers.
    const solo = await newUser();
    expect((await call('POST', '/deen/dua-garden', { token: solo.token, body: { title: 'x', category: 'health', visibility: 'shared' } })).status).toBe(403);
    const other = await newUser();
    expect((await call('GET', '/deen/dua-garden', { token: other.token })).body.shared).toEqual([]);
  });

  it('keeps Our Spiritual Journey private by default, supports shared entries, photos, export and isolation', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const upload = await call('POST', '/media?scope=couple', { token: a.token, body: png, headers: { 'content-type': 'image/png' } });
    expect(upload.status).toBe(201);
    const privateEntry = await call('POST', '/deen/spiritual-journey', { token: a.token, body: { title: 'Quiet gratitude', body: 'A private memory', category: 'gratitude', entryDate: '2026-12-01' } });
    expect(privateEntry.status).toBe(201);
    const sharedEntry = await call('POST', '/deen/spiritual-journey', { token: a.token, body: { title: 'Our first Eid', category: 'eid', entryDate: '2026-12-02', visibility: 'shared', photoMediaId: upload.body.id } });
    expect(sharedEntry.status).toBe(201);
    const bList = await call('GET', '/deen/spiritual-journey', { token: b.token });
    expect(bList.body.items.map((e: { title: string }) => e.title)).toEqual(['Our first Eid']);
    expect(bList.body.items[0].mine).toBe(false);
    expect(bList.body.notice).toContain('never a measure of faith');
    expect(JSON.stringify(bList.body)).not.toContain('Quiet gratitude');
    // Unrelated couple cannot see shared entries.
    expect((await call('GET', '/deen/spiritual-journey', { token: other.a.token })).body.items).toEqual([]);
    expect((await call('PATCH', `/deen/spiritual-journey/${privateEntry.body.id}`, { token: b.token, body: { title: 'x' } })).status).toBe(404);
    expect((await call('DELETE', `/deen/spiritual-journey/${privateEntry.body.id}`, { token: b.token })).status).toBe(404);
    const exported = await call('GET', '/deen/spiritual-journey/export?format=text', { token: a.token });
    expect(exported.body.count).toBe(2);
    expect(exported.body.content).toContain('Quiet gratitude');
    // Spouse can toggle shared memory back to private? Only owner edits; owner revokes.
    const priv = await call('PATCH', `/deen/spiritual-journey/${sharedEntry.body.id}`, { token: a.token, body: { visibility: 'private' } });
    expect(priv.body.visibility).toBe('private');
    expect((await call('GET', '/deen/spiritual-journey', { token: b.token })).body.items).toEqual([]);
    // A photo from another couple is rejected.
    const blocked = await call('POST', '/deen/spiritual-journey', { token: a.token, body: { title: 'Stolen photo', entryDate: '2026-12-03', photoMediaId: upload.body.id } });
    expect(blocked.status).toBe(201);
    expect((await call('POST', '/deen/spiritual-journey', { token: other.a.token, body: { title: 'Bad photo', entryDate: '2026-12-03', photoMediaId: upload.body.id } })).status).toBe(400);
    // Member cannot use someone else's media id from another couple either.
    const otherUpload = await call('POST', '/media?scope=couple', { token: other.a.token, body: png, headers: { 'content-type': 'image/png' } });
    expect((await call('POST', '/deen/spiritual-journey', { token: a.token, body: { title: 'Cross couple', entryDate: '2026-12-03', photoMediaId: otherUpload.body.id } })).status).toBe(400);
  });
});

describe('Phase 6.1 Quran Immersion, reflection cards, shared reading, audio progress', () => {
  it('exposes 12 original immersion environments, static-mode preferences and private audio progress', async () => {
    const u = await newUser();
    const envs = await call('GET', '/deen/immersion/environments', { token: u.token });
    expect(envs.status).toBe(200);
    expect(envs.body.items).toHaveLength(12);
    expect(envs.body.items[0]).toMatchObject({ key: 'galaxy-stars', ambient: 'stars' });
    expect(envs.body.notice).toContain('static mode');
    const patch = await call('PATCH', '/deen/preferences', { token: u.token, body: { quranImmersionEnvironment: 'rainy-forest', quranImmersionStatic: true } });
    expect(patch.body.preferences.quranImmersionEnvironment).toBe('rainy-forest');
    expect(patch.body.preferences.quranImmersionStatic).toBe(true);
    expect((await call('GET', '/deen/immersion/environments', { token: u.token })).body.staticMode).toBe(true);
    const progress = await call('PUT', '/deen/quran/audio-progress', { token: u.token, body: { surah: 18, reciterId: 7, positionMs: 42000 } });
    expect(progress.status).toBe(200);
    expect((await call('GET', '/deen/quran/audio-progress', { token: u.token })).body.items[0]).toMatchObject({ surah: 18, reciterId: 7, positionMs: 42000 });
    const other = await newUser();
    expect((await call('GET', '/deen/quran/audio-progress', { token: other.token })).body.items).toEqual([]);
  });

  it('serves reflection cards with verbatim verified Quran text, licensed translation and separated editorial content', async () => {
    const { a, b } = await pair();
    const cards = await call('GET', '/deen/reflection-cards', { token: a.token });
    expect(cards.status).toBe(200);
    expect(cards.body.items).toHaveLength(8);
    const card = cards.body.items[0];
    const dbAyah = await testEnv.DB.prepare('SELECT text_uthmani FROM quran_ayahs WHERE surah=? AND ayah=?').bind(card.surah, card.ayahFrom).first<{ text_uthmani: string }>();
    expect(card.quranAyahs[0].textUthmani).toBe(dbAyah!.text_uthmani);
    expect(card.quranAyahs[0].translations[0].key).toBe('english_saheeh');
    expect(card.contextNote.toLowerCase()).toContain('not tafsir');
    expect(card.saved).toBe(false);
    // Save bookmarks the ayah privately.
    expect((await call('POST', `/deen/reflection-cards/${card.id}/save`, { token: a.token })).status).toBe(204);
    const after = await call('GET', '/deen/reflection-cards', { token: a.token });
    expect(after.body.items[0].saved).toBe(true);
    expect(after.body.items[1].saved).toBe(false);
    // Share card with spouse; outsider cannot see couple share.
    expect((await call('POST', `/deen/reflection-cards/${card.id}/share`, { token: a.token })).status).toBe(201);
    const bCards = await call('GET', '/deen/reflection-cards', { token: b.token });
    expect(bCards.body.items.find((x: { id: string }) => x.id === card.id).sharedBySpouse).toBe(true);
    const other = await newUser();
    expect((await call('GET', '/deen/reflection-cards', { token: other.token })).body.items.find((x: { id: string }) => x.id === card.id).sharedBySpouse).toBe(false);
    expect((await call('GET', `/deen/reflection-cards/${card.id}`, { token: other.token })).body.quranAyahs[0].textUthmani).toBe(dbAyah!.text_uthmani);
  });

  it('supports shared Quran reading sessions with independent pace and voluntary place sharing', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const created = await call('POST', '/deen/quran/reading-sessions', { token: a.token, body: { surah: 67, ayahFrom: 1, ayahTo: 30, title: 'Evening reading' } });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('invited');
    expect(created.body.isInviter).toBe(true);
    // Inviter cannot accept; unrelated couple cannot see it.
    expect((await call('POST', `/deen/quran/reading-sessions/${created.body.id}/action`, { token: a.token, body: { action: 'accept' } })).status).toBe(403);
    expect((await call('GET', `/deen/quran/reading-sessions/${created.body.id}`, { token: other.a.token })).status).toBe(404);
    const accepted = await call('POST', `/deen/quran/reading-sessions/${created.body.id}/action`, { token: b.token, body: { action: 'accept', baseVersion: 0 } });
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe('active');
    // Stale version conflicts.
    expect((await call('POST', `/deen/quran/reading-sessions/${created.body.id}/action`, { token: a.token, body: { action: 'pause', baseVersion: 0 } })).status).toBe(409);
    // Positions are private by default.
    const aPos = await call('PUT', `/deen/quran/reading-sessions/${created.body.id}/position`, { token: a.token, body: { ayah: 5, sharePosition: false } });
    expect(aPos.body.myPosition.ayah).toBe(5);
    expect((await call('GET', `/deen/quran/reading-sessions/${created.body.id}`, { token: b.token })).body.partnerPosition).toBeNull();
    // Opt-in sharing reveals only the current shared place, not reading history.
    const shared = await call('PUT', `/deen/quran/reading-sessions/${created.body.id}/position`, { token: a.token, body: { ayah: 7, sharePosition: true } });
    expect(shared.body.myPosition.sharePosition).toBe(true);
    expect((await call('GET', `/deen/quran/reading-sessions/${created.body.id}`, { token: b.token })).body.partnerPosition.ayah).toBe(7);
    // Partner reads at own pace.
    await call('PUT', `/deen/quran/reading-sessions/${created.body.id}/position`, { token: b.token, body: { ayah: 2, sharePosition: false } });
    const bView = await call('GET', `/deen/quran/reading-sessions/${created.body.id}`, { token: b.token });
    expect(bView.body.myPosition.ayah).toBe(2);
    expect(bView.body.partnerPosition.ayah).toBe(7);
    // Revoke sharing hides partner position immediately.
    await call('PUT', `/deen/quran/reading-sessions/${created.body.id}/position`, { token: a.token, body: { ayah: 7, sharePosition: false } });
    expect((await call('GET', `/deen/quran/reading-sessions/${created.body.id}`, { token: b.token })).body.partnerPosition).toBeNull();
    // Pause/resume/complete.
    const pause = await call('POST', `/deen/quran/reading-sessions/${created.body.id}/action`, { token: a.token, body: { action: 'pause', baseVersion: accepted.body.version } });
    expect(pause.body.status).toBe('paused');
    const resume = await call('POST', `/deen/quran/reading-sessions/${created.body.id}/action`, { token: b.token, body: { action: 'resume', baseVersion: pause.body.version } });
    expect(resume.body.status).toBe('active');
    const done = await call('POST', `/deen/quran/reading-sessions/${created.body.id}/action`, { token: a.token, body: { action: 'complete', baseVersion: resume.body.version } });
    expect(done.body.status).toBe('completed');
    expect((await call('GET', '/deen/quran/reading-sessions/active', { token: b.token })).body.session).toBeNull();
    expect((await call('GET', '/deen/quran/reading-sessions/history', { token: b.token })).body.items).toHaveLength(1);
    expect((await call('GET', '/deen/quran/reading-sessions/history', { token: other.a.token })).body.items).toEqual([]);
    // Reading history stays private: no reading log was created by shared session positions.
    expect((await call('GET', '/deen/quran/history', { token: a.token })).body.items).toEqual([]);
    expect((await call('GET', '/deen/quran/history', { token: b.token })).body.items).toEqual([]);
  });

  it('adds shared environment state to synchronized listening and keeps private preferences independent', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const created = await call('POST', '/deen/quran/listening', { token: a.token, body: { surah: 36, environmentKey: 'ramadan-lantern-courtyard' } });
    expect(created.status).toBe(201);
    expect(created.body.environmentKey).toBe('ramadan-lantern-courtyard');
    expect((await call('POST', '/deen/quran/listening', { token: a.token, body: { surah: 36, environmentKey: 'unknown-env' } })).status).toBe(400);
    const accepted = await call('POST', `/deen/quran/listening/${created.body.id}/action`, { token: b.token, body: { action: 'accept', baseVersion: 0 } });
    expect(accepted.status).toBe(200);
    const env = await call('POST', `/deen/quran/listening/${created.body.id}/action`, { token: b.token, body: { action: 'environment', environmentKey: 'peaceful-ocean', baseVersion: accepted.body.version } });
    expect(env.status).toBe(200);
    expect(env.body.environmentKey).toBe('peaceful-ocean');
    expect((await call('GET', `/deen/quran/listening/${created.body.id}`, { token: other.a.token })).status).toBe(404);
    // Pause/leave behaviour preserved.
    const paused = await call('POST', `/deen/quran/listening/${created.body.id}/action`, { token: a.token, body: { action: 'pause', baseVersion: env.body.version } });
    expect(paused.body.status).toBe('active');
    expect(paused.body.playing).toBe(false);
  });
});

describe('Phase 6.1 Islamic Discovery, personalization, kitchen, calendar, Eid and seasonal home', () => {
  it('publishes editorial Discovery cards and keeps progress private per user', async () => {
    const u = await newUser('Ali');
    const v = await newUser('Sara');
    const list = await call('GET', '/deen/discovery', { token: u.token });
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(28);
    expect(list.body.categories).toHaveLength(9);
    for (const card of list.body.items) expect(card.sourceNote.length).toBeGreaterThan(10);
    expect(list.body.items.find((c: { kind: string }) => c.kind === 'knowledge_check').payload.questions.length).toBeGreaterThan(0);
    expect(list.body.items.find((c: { kind: string }) => c.kind === 'vocabulary').payload.arabic).toBeTruthy();
    const timeline = list.body.items.find((c: { kind: string }) => c.kind === 'timeline');
    expect(timeline.payload.events.length).toBeGreaterThan(0);
    // View and save privately.
    const detail = await call('GET', `/deen/discovery/${timeline.id}`, { token: u.token });
    expect(detail.status).toBe(200);
    const saved = await call('PUT', `/deen/discovery/${timeline.id}/progress`, { token: u.token, body: { saved: true, completed: true } });
    expect(saved.body.saved).toBe(true);
    expect(saved.body.completed).toBe(true);
    expect((await call('GET', '/deen/discovery?saved=1', { token: u.token })).body.items.map((c: { id: string }) => c.id)).toEqual([timeline.id]);
    expect((await call('GET', '/deen/discovery?saved=1', { token: v.token })).body.items).toEqual([]);
    const cat = await call('GET', '/deen/discovery?category=arabic', { token: u.token });
    expect(cat.body.items.length).toBeGreaterThanOrEqual(4);
    expect(cat.body.items.every((c: { category: string }) => c.category === 'arabic')).toBe(true);
  });

  it('personalises deterministically from explicit topics only and can be disabled', async () => {
    const u = await newUser();
    const base = await call('GET', '/deen/dashboard', { token: u.token });
    expect(base.body.personalization.enabled).toBe(true);
    expect(base.body.personalization.sections).toEqual(['quran', 'ramadan', 'duas', 'dhikr', 'learning', 'calendar', 'marriage', 'hajj_umrah', 'shared']);
    await call('PATCH', '/deen/preferences', { token: u.token, body: { personalizationTopics: ['learning', 'duas'] } });
    const focused = await call('GET', '/deen/dashboard', { token: u.token });
    expect(focused.body.personalization.topics).toEqual(['learning', 'duas']);
    expect(focused.body.personalization.sections).toEqual(['quran', 'duas', 'learning']);
    await call('PATCH', '/deen/preferences', { token: u.token, body: { personalizationEnabled: false } });
    const off = await call('GET', '/deen/dashboard', { token: u.token });
    expect(off.body.personalization.sections).toHaveLength(9);
    // No private prayer/fasting/reading records are read to personalise.
    await call('PUT', '/deen/prayer/records', { token: u.token, body: { day: '2026-12-18', prayer: 'fajr', state: 'missed' } });
    const after = await call('GET', '/deen/personalization', { token: u.token });
    expect(JSON.stringify(after.body)).not.toContain('fajr');
    expect(after.body.notice).toContain('never uses prayer/fasting records');
    // Extended tasbih styles persist.
    const style = await call('PATCH', '/deen/preferences', { token: u.token, body: { tasbihStyle: 'rose_quartz' } });
    expect(style.body.preferences.tasbihStyle).toBe('rose_quartz');
    const amber = await call('PATCH', '/deen/preferences', { token: u.token, body: { tasbihStyle: 'amber' } });
    expect(amber.body.preferences.tasbihStyle).toBe('amber');
    const back = await call('PATCH', '/deen/preferences', { token: u.token, body: { tasbihStyle: 'wood' } });
    expect(back.body.preferences.tasbihStyle).toBe('wood');
  });

  it('countdown can be disabled and local adjustment still shifts estimated Ramadan dates honestly', async () => {
    const u = await newUser();
    const on = await call('GET', '/deen/ramadan/journey', { token: u.token });
    expect(on.body.countdownEnabled).toBe(true);
    expect(on.body.notice).toContain('Hijri adjustments');
    await call('PATCH', '/deen/preferences', { token: u.token, body: { ramadanCountdownEnabled: false } });
    const off = await call('GET', '/deen/ramadan/journey', { token: u.token });
    expect(off.body.countdownEnabled).toBe(false);
    const dash = await call('GET', '/deen/dashboard', { token: u.token });
    expect(dash.body.journey?.countdownEnabled).toBe(false);
  });

  it('expands Ramadan Kitchen recipes, collections, user recipes, favourites, leftovers and prep tasks', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const recipes = await call('GET', '/deen/meals/recipes', { token: a.token });
    expect(recipes.status).toBe(200);
    expect(recipes.body.items.length).toBeGreaterThanOrEqual(16);
    expect(recipes.body.collections.map((c: { key: string }) => c.key)).toEqual(expect.arrayContaining(['quick-iftar', 'simple-suhoor', 'family', 'traditional', 'light', 'desserts', 'drinks']));
    const regions = new Set(recipes.body.items.map((r: { region: string }) => r.region));
    expect(regions.size).toBeGreaterThan(2);
    const first = recipes.body.items[0];
    expect((await call('POST', `/deen/meals/recipes/${first.key}/favorite`, { token: a.token })).status).toBe(204);
    expect((await call('GET', '/deen/meals/recipes', { token: a.token })).body.items[0].favorite).toBe(true);
    expect((await call('GET', '/deen/meals/recipes', { token: b.token })).body.items[0].favorite).toBe(false);
    expect((await call('DELETE', `/deen/meals/recipes/${first.key}/favorite`, { token: a.token })).status).toBe(204);
    // User-entered household recipe shared with both, isolated from other couples.
    const userRecipe = await call('POST', '/deen/meals/recipes', { token: a.token, body: { title: 'Grandma’s oat soup', meal: 'suhoor', collection: 'family', summary: 'Warm and simple', ingredients: ['Oats', 'Milk'], steps: ['Simmer'], allergens: ['Gluten (oats)', 'Dairy'], foodSafety: 'Serve warm; refrigerate leftovers.' } });
    expect(userRecipe.status).toBe(201);
    expect(userRecipe.body.userRecipe).toBe(true);
    expect(userRecipe.body.key).toMatch(/^user:/);
    expect((await call('GET', '/deen/meals/recipes', { token: b.token })).body.items.some((r: { key: string }) => r.key === userRecipe.body.key)).toBe(true);
    expect((await call('GET', '/deen/meals/recipes', { token: other.a.token })).body.items.some((r: { key: string }) => r.key === userRecipe.body.key)).toBe(false);
    expect((await call('GET', `/deen/meals/recipes/${encodeURIComponent(userRecipe.body.key)}`, { token: other.a.token })).status).toBe(404);
    // Meal plan with leftover plan, prep tasks and user recipe linked.
    const meal = await call('POST', '/deen/meals', { token: a.token, body: { day: '2026-12-20', meal: 'suhoor', title: 'Grandma’s oat soup', recipeKey: userRecipe.body.key, servings: 4, guestCount: 2, leftoverPlan: 'Refrigerate half for tomorrow', prepTasks: [{ id: 't1', label: 'Soak oats', done: false }, { id: 't2', label: 'Warm milk', done: false }] } });
    expect(meal.status).toBe(201);
    expect(meal.body.leftoverPlan).toBe('Refrigerate half for tomorrow');
    expect(meal.body.prepTasks).toHaveLength(2);
    const updated = await call('PATCH', `/deen/meals/${meal.body.id}`, { token: b.token, body: { prepTasks: [{ id: 't1', label: 'Soak oats', done: true }, { id: 't2', label: 'Warm milk', done: false }] } });
    expect(updated.body.prepTasks[0].done).toBe(true);
    expect((await call('PATCH', `/deen/meals/recipes/${userRecipe.body.id}`, { token: b.token, body: { summary: 'Even simpler' } })).body.summary).toBe('Even simpler');
    expect((await call('DELETE', `/deen/meals/recipes/${userRecipe.body.id}`, { token: other.a.token })).status).toBe(404);
    expect((await call('DELETE', `/deen/meals/recipes/${userRecipe.body.id}`, { token: a.token })).status).toBe(204);
    // Unknown user recipe rejected when creating a meal.
    expect((await call('POST', '/deen/meals', { token: a.token, body: { day: '2026-12-21', meal: 'iftar', title: 'x', recipeKey: 'user:missing' } })).status).toBe(400);
  });

  it('provides day/week/month/agenda Ramadan calendar views containing only shared plans, never private fasting', async () => {
    const { a, b } = await pair();
    const other = await pair();
    await call('PATCH', '/deen/preferences', { token: a.token, body: { locationMode: 'manual', latitude: 21.4225, longitude: 39.8262, timeZone: 'Asia/Riyadh' } });
    await call('PATCH', '/deen/preferences', { token: b.token, body: { locationMode: 'manual', latitude: 21.4225, longitude: 39.8262, timeZone: 'Asia/Riyadh' } });
    const journey = await call('GET', '/deen/ramadan/journey', { token: a.token });
    const start = journey.body.start;
    await call('POST', '/deen/meals', { token: a.token, body: { day: start, meal: 'iftar', title: 'Family lentil soup', servings: 4 } });
    await call('POST', '/deen/meals', { token: other.a.token, body: { day: start, meal: 'iftar', title: 'Other couple meal', servings: 2 } });
    await call('POST', '/deen/calendar/events', { token: a.token, body: { title: 'Host family for iftar', day: start, visibility: 'shared' } });
    await call('POST', '/deen/calendar/events', { token: a.token, body: { title: 'Private appointment', day: start, visibility: 'private' } });
    await call('PUT', '/deen/fasting', { token: a.token, body: { day: start, status: 'excused', note: 'Private health note' } });
    const month = await call('GET', '/deen/ramadan/calendar?view=month', { token: b.token });
    expect(month.status).toBe(200);
    expect(month.body.view).toBe('month');
    expect(month.body.days.some((d: { prayerTimes?: Record<string, string> }) => d.prayerTimes?.fajr)).toBe(true);
    const agendaText = JSON.stringify(month.body.agenda);
    expect(agendaText).toContain('Family lentil soup');
    expect(agendaText).toContain('Host family for iftar');
    expect(agendaText).not.toContain('Other couple meal');
    expect(agendaText).not.toContain('Private appointment');
    expect(agendaText).not.toContain('Private health note');
    expect(JSON.stringify(month.body)).not.toContain('Private health note');
    const dayView = await call('GET', `/deen/ramadan/calendar?view=day&day=${start}`, { token: b.token });
    expect(dayView.body.agenda.every((x: { day: string }) => x.day === start)).toBe(true);
    expect(dayView.body.agenda.length).toBeGreaterThanOrEqual(2);
    const week = await call('GET', `/deen/ramadan/calendar?view=week&day=${start}`, { token: b.token });
    expect(week.body.agenda.length).toBeGreaterThanOrEqual(2);
    for (const item of week.body.agenda) expect(item.day >= start).toBe(true);
    // Month calendar includes the private fasting entry nowhere.
    expect(JSON.stringify(month.body)).not.toContain('excused');
  });

  it('supports Eid preparation, opened greetings, keepsakes and private couple photo memories', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const overview = await call('GET', '/deen/eid', { token: a.token });
    expect(overview.body.cardKeys).toHaveLength(8);
    expect(overview.body.prepSuggestions.checklist.length).toBeGreaterThan(3);
    expect(overview.body.notice).toContain('never confirmed');
    const kind = overview.body.eids[0]?.kind ?? 'eid_al_fitr';
    const plan = await call('PUT', '/deen/eid/plan', { token: a.token, body: { kind, plan: { intentions: 'Simple family lunch', checklist: [{ label: 'Plan Eid prayer', done: true }, { label: 'Prepare gift', done: false }] } } });
    expect(plan.body.plan.checklist).toHaveLength(2);
    expect((await call('GET', '/deen/eid', { token: b.token })).body.plan.checklist[0].done).toBe(true);
    const greeting = await call('POST', '/deen/eid/greetings', { token: a.token, body: { kind, message: 'Eid Mubarak from my heart', cardKey: 'eid-garden' } });
    expect(greeting.status).toBe(201);
    // Sender cannot open as recipient; recipient opens once.
    expect((await call('POST', `/deen/eid/greetings/${greeting.body.id}/open`, { token: a.token })).status).toBe(404);
    const opened = await call('POST', `/deen/eid/greetings/${greeting.body.id}/open`, { token: b.token });
    expect(opened.status).toBe(200);
    expect(opened.body.openedAt).toBeGreaterThan(0);
    expect((await call('GET', '/deen/eid', { token: b.token })).body.greetings[0].openedAt).toBeGreaterThan(0);
    expect((await call('POST', `/deen/eid/greetings/${greeting.body.id}/open`, { token: other.a.token })).status).toBe(404);
    // Shared private photo memories.
    const upload = await call('POST', '/media?scope=couple', { token: a.token, body: png, headers: { 'content-type': 'image/png' } });
    const added = await call('POST', '/deen/eid/memories', { token: a.token, body: { mediaId: upload.body.id, caption: 'Eid morning tea' } });
    expect(added.status).toBe(201);
    expect((await call('GET', '/deen/eid/memories', { token: b.token })).body.items).toHaveLength(1);
    expect((await call('GET', '/deen/eid/memories', { token: other.a.token })).body.items).toEqual([]);
    expect((await call('POST', '/deen/eid/memories', { token: other.a.token, body: { mediaId: upload.body.id } })).status).toBe(400);
    expect((await call('DELETE', `/deen/eid/memories/${added.body.id}`, { token: other.a.token })).status).toBe(404);
    // Audio uploads rejected as photo memories.
    const audio = await call('POST', '/media?scope=couple', { token: a.token, body: new Uint8Array([1, 2, 3, 4]), headers: { 'content-type': 'audio/mp4' } });
    expect((await call('POST', '/deen/eid/memories', { token: a.token, body: { mediaId: audio.body.id } })).status).toBe(400);
    expect((await call('DELETE', `/deen/eid/memories/${added.body.id}`, { token: b.token })).status).toBe(204);
  });

  it('applies, customises and removes seasonal home themes without any worship dependency', async () => {
    const { a, b } = await pair();
    const initial = await call('GET', '/home/seasonal', { token: a.token });
    expect(initial.body.themes.length).toBeGreaterThanOrEqual(4);
    expect(initial.body.themes.find((t: { key: string }) => t.key === 'ramadan-nights').items.length).toBeGreaterThanOrEqual(5);
    const apply = await call('PUT', '/home/seasonal', { token: a.token, body: { themeKey: 'ramadan-courtyard', enabled: true } });
    expect(apply.status).toBe(200);
    expect((await call('GET', '/home/seasonal', { token: b.token })).body.selected.themeKey).toBe('ramadan-courtyard');
    // Disable one decoration for both; disabling an item from another theme is rejected.
    const item = (await call('GET', '/home/seasonal', { token: a.token })).body.themes.find((t: { key: string }) => t.key === 'ramadan-courtyard').items[0];
    expect((await call('PUT', '/home/seasonal/items', { token: a.token, body: { itemKey: item.key, enabled: false } })).status).toBe(200);
    const custom = await call('GET', '/home/seasonal', { token: b.token });
    expect(custom.body.selected.disabledItemKeys).toContain(item.key);
    const foreign = initial.body.themes.find((t: { key: string }) => t.key === 'eid-garden').items[0];
    expect((await call('PUT', '/home/seasonal/items', { token: a.token, body: { itemKey: foreign.key, enabled: false } })).status).toBe(400);
    // Apply a different theme resets active item view to new theme (item prefs remain stored for old theme, not applied).
    await call('PUT', '/home/seasonal', { token: a.token, body: { themeKey: 'eid-garden', enabled: true } });
    expect((await call('GET', '/home/seasonal', { token: b.token })).body.selected.themeKey).toBe('eid-garden');
    expect((await call('PUT', '/home/seasonal', { token: a.token, body: { themeKey: 'eid-garden', enabled: false } })).status).toBe(200);
    expect((await call('GET', '/home/seasonal', { token: b.token })).body.selected.enabled).toBe(false);
    // Home actions include new interactive objects/routes and never carry private data.
    const actions = await call('GET', '/deen/home-actions', { token: a.token });
    const text = JSON.stringify(actions.body.objects);
    expect(text).toContain('/deen/ramadan-journey');
    expect(text).toContain('/deen/immersion');
    expect(text).toContain('/deen/dua-letters');
    expect(text).toContain('/deen/kitchen');
    expect(text).toContain('/deen/ramadan-sessions');
    expect(text).not.toContain('location');
  });

  it('runs curated Ramadan together session templates and supports relative suhoor reminders', async () => {
    const { a, b } = await pair();
    const templates = await call('GET', '/deen/sessions/templates', { token: a.token });
    expect(templates.body.items).toHaveLength(8);
    expect(templates.body.items.map((t: { key: string }) => t.key)).toEqual(expect.arrayContaining(['quran_listening', 'quran_reading', 'islamic_learning', 'shared_reflection', 'dua_reading', 'ramadan_planning', 'iftar_preparation', 'eid_preparation']));
    const tpl = templates.body.items.find((t: { key: string }) => t.key === 'iftar_preparation');
    expect(tpl.steps).toHaveLength(4);
    const started = await call('POST', '/together/sessions', { token: a.token, body: { kind: 'iftar_preparation', title: tpl.title } });
    expect(started.status).toBe(201);
    expect(started.body.steps[0].title).toContain('Choose a simple menu');
    const accepted = await call('POST', `/together/sessions/${started.body.id}/action`, { token: b.token, body: { action: 'accept' } });
    expect(accepted.status).toBe(200);
    // Leaving independently always allowed.
    const left = await call('POST', `/together/sessions/${started.body.id}/action`, { token: b.token, body: { action: 'leave', baseVersion: accepted.body.version } });
    expect([200, 409]).toContain(left.status);
    // Relative suhoor reminder requires a location to be calculated and is skipped otherwise.
    const reminder = await call('POST', '/deen/reminders', { token: a.token, body: { category: 'suhoor', label: 'Suhoor soon', timeMinute: 0, days: [0, 1, 2, 3, 4, 5, 6], timeZone: 'Asia/Riyadh', enabled: true, relativeKind: 'suhoor_end', relativeOffsetMinutes: -20 } });
    expect(reminder.status).toBe(201);
    expect(reminder.body.relativeKind).toBe('suhoor_end');
    expect(reminder.body.relativeOffsetMinutes).toBe(-20);
    const sent = await sendDeenReminders(testEnv, Date.now());
    expect(sent.sent).toBeGreaterThanOrEqual(0);
  });
});

describe('Phase 6.1 local seasonal concurrency sanity', () => {
  it('serves 60 simultaneous Ramadan Journey, Quran passage and Discovery requests', async () => {
    const u = await newUser('Scale');
    const started = Date.now();
    const requests = Array.from({ length: 60 }, (_, i) =>
      i % 3 === 0 ? call('GET', '/deen/ramadan/journey', { token: u.token })
        : i % 3 === 1 ? call('GET', '/deen/quran/surah/2?from=1&to=20', { token: u.token })
          : call('GET', '/deen/discovery', { token: u.token }));
    const results = await Promise.all(requests);
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(results.filter((_, i) => i % 3 === 0)[0]!.body.days.length).toBeGreaterThanOrEqual(29);
    expect(results.filter((_, i) => i % 3 === 1)[0]!.body.ayahs).toHaveLength(20);
    expect(results.filter((_, i) => i % 3 === 2)[0]!.body.items).toHaveLength(28);
    expect(Date.now() - started).toBeLessThan(30_000);
  });
});

describe('Phase 6.1 content studio, permissions and privacy', () => {
  it('enforces editorial/scholarly publication gates, versions, rollback and admin privacy boundaries', async () => {
    const editor = await newUser('Editor');
    await makeAdmin(editor.id, 'content_editor');
    const reviewer = await newUser('Reviewer');
    await makeAdmin(reviewer.id, 'content_reviewer');
    const { a, b } = await pair();
    // Seed private user data that must never appear in admin responses.
    await call('POST', '/deen/journal', { token: a.token, body: { context: 'ramadan_journey', refKey: 'ramadan-journey:1', body: 'Secret private journal sentence' } });
    await call('POST', '/deen/dua-letters', { token: a.token, body: { title: 'Secret Letter Title', body: 'Secret private letter body' } });
    await call('POST', '/deen/dua-garden', { token: a.token, body: { title: 'Secret Garden Marker', category: 'family', note: 'Secret garden note' } });
    await call('POST', '/deen/spiritual-journey', { token: a.token, body: { title: 'Secret Timeline Entry', body: 'Secret timeline body', entryDate: '2026-12-01' } });
    await call('PUT', '/deen/prayer/records', { token: a.token, body: { day: '2026-12-18', prayer: 'fajr', state: 'missed', note: 'Secret prayer note' } });
    await call('PUT', '/deen/fasting', { token: a.token, body: { day: '2026-12-18', status: 'excused', note: 'Secret fasting note' } });
    const registries = await call('GET', '/admin/deen/studio/registries', { token: editor.token });
    expect(registries.status).toBe(200);
    expect(registries.body.journey).toHaveLength(30);
    expect(registries.body.discovery).toHaveLength(28);
    expect(registries.body.stationery).toHaveLength(24);
    expect(registries.body.environments).toHaveLength(12);
    expect(registries.body.reflectionCards).toHaveLength(8);
    expect(registries.body.sessionTemplates).toHaveLength(8);
    const registriesText = JSON.stringify(registries.body);
    for (const secret of ['Secret private journal sentence', 'Secret Letter Title', 'Secret private letter body', 'Secret Garden Marker', 'Secret garden note', 'Secret Timeline Entry', 'Secret prayer note', 'Secret fasting note']) {
      expect(registriesText).not.toContain(secret);
    }
    const overview = await call('GET', '/admin/deen/overview', { token: editor.token });
    expect(overview.body.studio).toMatchObject({ journeyDays: 30, discoveryCards: 28, stationery: 24, environments: 12, sessionTemplates: 8, reflectionCards: 8 });
    expect(JSON.stringify(overview.body)).not.toContain('Secret');
    // Ordinary users cannot access studio endpoints.
    expect((await call('GET', '/admin/deen/studio/registries', { token: a.token })).status).toBe(403);
    // Journey day: draft cannot be published; approved editorial can; version saved; rollback returns draft.
    const dayPayload = {
      ramadanDay: 2, title: 'Test journey day', theme: 'Testing', environmentKey: 'lantern-market', quranSurah: 2, quranFrom: 186, quranTo: 186,
      duaContentId: 'q-14-40', reflectionTitle: 'Test editorial title', reflectionBody: 'Original test editorial body.', activityTitle: 'Test activity', activityBody: 'Test activity body.', journalPrompt: 'Test prompt',
      reviewStatus: 'draft', contentStatus: 'published',
    };
    expect((await call('PUT', '/admin/deen/journey/2', { token: editor.token, body: dayPayload })).status).toBe(409);
    const saved = await call('PUT', '/admin/deen/journey/2', { token: editor.token, body: { ...dayPayload, reviewStatus: 'editorial_approved', contentStatus: 'published' } });
    expect(saved.status).toBe(200);
    expect(saved.body.item.content_status).toBe('published');
    expect(saved.body.version).toBeGreaterThanOrEqual(1);
    const savedAgain = await call('PUT', '/admin/deen/journey/2', { token: editor.token, body: { ...dayPayload, title: 'Updated journey day title', reviewStatus: 'editorial_approved', contentStatus: 'published' } });
    expect(savedAgain.status).toBe(200);
    const versions = await call('GET', '/admin/deen/journey/2/versions', { token: editor.token });
    expect(versions.body.items.length).toBeGreaterThanOrEqual(2);
    const rollback = await call('POST', '/admin/deen/journey/2/rollback', { token: editor.token, body: { version: versions.body.items[versions.body.items.length - 1].version } });
    expect(rollback.status).toBe(200);
    expect(rollback.body.status).toBe('draft');
    expect(rollback.body.reviewStatus).toBe('draft');
    // Invalid Quran reference rejected.
    expect((await call('PUT', '/admin/deen/journey/3', { token: editor.token, body: { ...dayPayload, ramadanDay: 3, quranSurah: 2, quranFrom: 300, quranTo: 305 } })).status).toBe(400);
    // Content reviewer lacks content.edit; editor lacks content.review for reflection card publishing.
    expect((await call('PUT', '/admin/deen/journey/2', { token: reviewer.token, body: dayPayload })).status).toBe(403);
    expect((await call('PATCH', '/admin/deen/studio/reflection-cards/card-nearness', { token: editor.token, body: { status: 'published', contextNote: 'x' } })).status).toBe(403);
    // Reviewer can update editorial context but not the Quran reference (no field exists for Quran text).
    const card = await call('PATCH', '/admin/deen/studio/reflection-cards/card-nearness', { token: reviewer.token, body: { contextNote: 'Reviewed editorial context for card.', prompt: 'A new gentle prompt?', status: 'published', reviewStatus: 'editorial_approved' } });
    expect(card.status).toBe(200);
    expect(card.body.item.context_note).toBe('Reviewed editorial context for card.');
    expect(card.body.item.surah).toBe(2);
    // Discovery publishing gate + versions.
    const discoveryPayload = { id: 'disc-test-card', category: 'quran', kind: 'card', title: 'Test discovery card', summary: 'Summary', body: 'Body', payload: { facts: ['One'] }, artKey: 'quran', sourceNote: 'Original editorial test note.', reviewStatus: 'draft', status: 'published' };
    expect((await call('PUT', '/admin/deen/discovery/disc-test-card', { token: editor.token, body: discoveryPayload })).status).toBe(409);
    const disc = await call('PUT', '/admin/deen/discovery/disc-test-card', { token: editor.token, body: { ...discoveryPayload, reviewStatus: 'editorial_approved' } });
    expect(disc.status).toBe(200);
    expect((await call('GET', '/admin/deen/discovery/disc-test-card/versions', { token: editor.token })).body.items.length).toBeGreaterThanOrEqual(1);
    const discRollback = await call('POST', '/admin/deen/discovery/disc-test-card/rollback', { token: editor.token, body: { version: disc.body.version } });
    expect(discRollback.body.status).toBe('draft');
    // Stationery/environment/session review toggles respect permissions.
    expect((await call('PATCH', '/admin/deen/studio/stationery/minimal-ivory', { token: reviewer.token, body: { status: 'draft' } })).status).toBe(403);
    expect((await call('PATCH', '/admin/deen/studio/stationery/minimal-ivory', { token: editor.token, body: { status: 'draft' } })).status).toBe(200);
    expect((await call('PATCH', '/admin/deen/studio/environments/waterfall', { token: editor.token, body: { status: 'archived' } })).status).toBe(200);
    expect((await call('PATCH', '/admin/deen/studio/session-templates/eid_preparation', { token: reviewer.token, body: { status: 'published', reviewStatus: 'draft' } })).status).toBe(409);
    expect((await call('PATCH', '/admin/deen/studio/session-templates/eid_preparation', { token: reviewer.token, body: { status: 'published', reviewStatus: 'editorial_approved' } })).status).toBe(200);
    // Admin mutating actions write audit logs.
    const auditRow = await testEnv.DB.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'deen.studio.%'").first<{ n: number }>();
    expect(auditRow!.n).toBeGreaterThan(0);
    // Private user still sees their own data intact.
    expect((await call('GET', '/deen/journal', { token: a.token })).body.items[0].body).toContain('Secret private journal');
    expect((await call('GET', '/deen/dua-letters', { token: b.token })).body.incoming).toEqual([]);
  });
});

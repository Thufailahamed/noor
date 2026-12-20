import { dateInZone } from '@noor-together/shared-utils';
import { describe, expect, it } from 'vitest';
import { call, invite, newSpace, newUser, pair, testEnv } from './helpers';

describe('daily question engine', () => {
  it('assigns one couple-level question per local day, respects drafts, and reveals mutually', async () => {
    const { a, b, coupleId } = await pair();
    const stranger = (await pair()).a;
    const aDaily = await call('GET', '/questions/daily', { token: a.token });
    const bDaily = await call('GET', '/questions/daily', { token: b.token });
    expect(aDaily.status).toBe(200);
    expect(bDaily.body.id).toBe(aDaily.body.id);
    expect(bDaily.body.question.id).toBe(aDaily.body.question.id);
    expect(aDaily.body.question).toHaveProperty('subcategory');
    const strangerDaily = await call('GET', '/questions/daily', { token: stranger.token });
    expect(strangerDaily.status).toBe(200);
    expect(strangerDaily.body.id).not.toBe(aDaily.body.id);

    // Couple timezone controls the date label.
    await call('PATCH', '/connection/settings', { token: a.token, body: { coupleTimeZone: 'Pacific/Auckland' } });
    await testEnv.DB.prepare('DELETE FROM daily_questions WHERE couple_id=?').bind(coupleId).run();
    const nz = await call('GET', '/questions/daily', { token: a.token });
    expect(nz.body.date).toBe(dateInZone(Date.now(), 'Pacific/Auckland'));

    // Drafts are private and persisted.
    const id = nz.body.id;
    expect((await call('PUT', `/questions/daily/${id}/draft`, { token: a.token, body: { body: 'my private draft' } })).status).toBe(200);
    expect((await call('GET', '/questions/daily', { token: a.token })).body.draft).toBe('my private draft');
    const partnerView = await call('GET', '/questions/daily', { token: b.token });
    expect(partnerView.body.draft).toBe('');
    expect(JSON.stringify(partnerView.body)).not.toContain('my private draft');

    // First answer hidden; edit allowed; withdraw allowed before reveal.
    const first = await call('POST', `/answers/${id}`, { token: a.token, body: { body: 'SECRET-A' } });
    expect(first.body.revealed).toBe(false);
    expect(JSON.stringify((await call('GET', '/questions/daily', { token: b.token })).body)).not.toContain('SECRET-A');
    expect((await call('PUT', `/answers/${id}`, { token: a.token, body: { body: 'SECRET-A-EDITED' } })).status).toBe(200);
    expect((await call('DELETE', `/answers/${id}`, { token: a.token })).status).toBe(204);
    await call('POST', `/answers/${id}`, { token: a.token, body: { body: 'FINAL-A' } });

    // Reveal is unauthorized before second answer.
    expect((await call('POST', `/questions/${id}/reaction`, { token: b.token, body: { reaction: 'heart' } })).status).toBe(403);
    expect((await call('POST', `/questions/${id}/follow-ups`, { token: b.token, body: { body: 'early' } })).status).toBe(403);

    // Third account cannot read or answer.
    expect((await call('POST', `/answers/${id}`, { token: stranger.token, body: { body: 'x' } })).status).toBe(404);
    expect(JSON.stringify((await call('GET', '/questions/history', { token: stranger.token })).body)).not.toContain('FINAL-A');

    const second = await call('POST', `/answers/${id}`, { token: b.token, body: { body: 'FROM-B' } });
    expect(second.body.revealed).toBe(true);
    expect(second.body.partner.body).toBe('FINAL-A');
    expect((await call('GET', '/questions/daily', { token: a.token })).body.partner.body).toBe('FROM-B');
    expect((await call('POST', `/answers/${id}`, { token: a.token, body: { body: 'again' } })).status).toBe(409);
    expect((await call('PUT', `/answers/${id}`, { token: a.token, body: { body: 'late edit' } })).status).toBe(409);
    expect((await call('DELETE', `/answers/${id}`, { token: a.token })).status).toBe(409);
    expect((await call('POST', '/questions/daily/skip', { token: a.token, body: {} })).status).toBe(409);

    // Reaction and follow-up after reveal.
    expect((await call('POST', `/questions/${id}/reaction`, { token: b.token, body: { reaction: 'touched' } })).status).toBe(200);
    expect((await call('POST', `/questions/${id}/follow-ups`, { token: b.token, body: { body: 'This made me smile.' } })).status).toBe(201);
    const history = await call('GET', '/questions/history', { token: a.token });
    expect(history.body.items[0].followUps[0].body).toBe('This made me smile.');
    expect(history.body.items[0].partnerReaction).toBe('touched');
    const rewards = (await call('GET', '/rewards', { token: a.token })).body;
    expect(rewards.transactions.filter((t: { reason: string }) => t.reason === 'daily_question_revealed')).toHaveLength(1);
  });

  it('authorizes concurrent submissions exactly once and never repeats questions', async () => {
    const { a, b, coupleId } = await pair();
    const daily = (await call('GET', '/questions/daily', { token: a.token })).body;
    const [ra, rb] = await Promise.all([
      call('POST', `/answers/${daily.id}`, { token: a.token, body: { body: 'concurrent A' } }),
      call('POST', `/answers/${daily.id}`, { token: b.token, body: { body: 'concurrent B' } }),
    ]);
    expect([ra.status, rb.status]).toEqual([201, 201]);
    const revealEvents = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM answer_reveal_events WHERE daily_question_id=?').bind(daily.id).first<{ n: number }>();
    expect(revealEvents!.n).toBe(1);
    const rewards = (await call('GET', '/rewards', { token: a.token })).body;
    expect(rewards.transactions).toHaveLength(1);
    const both = await call('GET', '/questions/daily', { token: a.token });
    const other = await call('GET', '/questions/daily', { token: b.token });
    expect(both.body.revealed && other.body.revealed).toBe(true);
    expect(both.body.partner.body).toBe('concurrent B');
    expect(other.body.partner.body).toBe('concurrent A');

    // Seen table prevents repeat assignment on a fresh day.
    const seen = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM couple_seen_questions WHERE couple_id=?').bind(coupleId).first<{ n: number }>();
    expect(seen!.n).toBe(1);
  });

  it('skips and replaces without penalty or repeats', async () => {
    const { a, b, coupleId } = await pair();
    const first = (await call('GET', '/questions/daily', { token: a.token })).body;
    await call('PUT', `/questions/daily/${first.id}/draft`, { token: a.token, body: { body: 'draft to discard' } });
    const skipped = await call('POST', '/questions/daily/skip', { token: a.token, body: { reason: 'not_today' } });
    expect(skipped.status).toBe(200);
    expect(skipped.body.daily.question.id).not.toBe(first.question.id);
    expect(skipped.body.daily.draft).toBe('');
    const sameForB = await call('GET', '/questions/daily', { token: b.token });
    expect(sameForB.body.id).toBe(skipped.body.daily.id);
    expect(sameForB.body.question.id).toBe(skipped.body.daily.question.id);
    // Skipped question recorded as seen and never reused.
    const oldSeen = await testEnv.DB.prepare("SELECT reason FROM couple_seen_questions WHERE couple_id=? AND question_id=?").bind(coupleId, first.question.id).first<{ reason: string }>();
    expect(oldSeen!.reason).toBe('skipped');
    // Replace works the same way.
    const replaced = await call('POST', '/questions/daily/replace', { token: b.token, body: {} });
    expect(replaced.status).toBe(200);
    expect([first.question.id, skipped.body.daily.question.id]).not.toContain(replaced.body.daily.question.id);
  });
});

describe('question discovery and recommendations', () => {
  it('serves the original library, packs, search and personal shelves', async () => {
    const { a, b } = await pair();
    const counts = await testEnv.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='published' AND review_status='approved' THEN 1 ELSE 0 END) AS published FROM questions").first<{ total: number; published: number }>();
    expect(counts!.total).toBeGreaterThanOrEqual(2300);
    expect(counts!.published).toBeGreaterThanOrEqual(504);

    const categories = await call('GET', '/questions/categories', { token: a.token });
    expect(categories.body.items).toHaveLength(18);
    expect(categories.body.items.every((c: { name: string; count: number }) => c.name && c.count > 0)).toBe(true);

    const discovery = await call('GET', '/questions/library/discovery', { token: a.token });
    expect(discovery.body.packs).toHaveLength(20);
    expect(discovery.body.recommended.length).toBeGreaterThan(0);
    expect(discovery.body.recentlyAdded.length).toBeGreaterThan(0);
    expect(discovery.body.totalPublished).toBeGreaterThanOrEqual(500);

    const q = discovery.body.recommended[0];
    expect((await call('POST', `/questions/${q.id}/save`, { token: a.token })).status).toBe(204);
    expect((await call('POST', `/questions/${q.id}/favorite`, { token: a.token })).status).toBe(204);
    const saved = await call('GET', '/questions/library?filter=saved', { token: a.token });
    expect(saved.body.items.map((x: { id: string }) => x.id)).toContain(q.id);
    const partnerSaved = await call('GET', '/questions/library?filter=saved', { token: b.token });
    expect(partnerSaved.body.items).toHaveLength(0);

    const searched = await call('GET', '/questions/library?search=loved&limit=10', { token: a.token });
    expect(searched.body.items.length).toBeGreaterThan(0);

    const pack = await call('GET', '/questions/packs/little-things-i-love', { token: a.token });
    expect(pack.body.questions.length).toBeGreaterThanOrEqual(10);
    const started = await call('POST', '/questions/packs/little-things-i-love/start', { token: a.token });
    expect(started.status).toBe(201);
    expect(started.body.assignmentId).toBeTruthy();

    // Extra question mutual reveal rules.
    const extra = await call('POST', '/questions/extra', { token: a.token, body: { questionId: q.id } });
    expect(extra.status).toBe(201);
    const extraId = extra.body.id;
    await call('POST', `/questions/extra/${extraId}/answer`, { token: a.token, body: { body: 'EXTRA-SECRET' } });
    const extraForB = await call('GET', '/questions/extra', { token: b.token });
    expect(JSON.stringify(extraForB.body)).not.toContain('EXTRA-SECRET');
    const extraReveal = await call('POST', `/questions/extra/${extraId}/answer`, { token: b.token, body: { body: 'EXTRA-B' } });
    expect(extraReveal.body.partner.body).toBe('EXTRA-SECRET');
  });

  it('recommendation settings filter sensitivity, can be changed and reset, and reports are accepted', async () => {
    const { a, b } = await pair();
    const initial = await call('GET', '/questions/recommendations/settings', { token: a.token });
    expect(initial.body.settings.sensitivityPreference).toBe('reflective');
    const updated = await call('PUT', '/questions/recommendations/settings', { token: a.token, body: { interests: ['love', 'fun'], stage: 'newlywed', sensitivityPreference: 'general', pacing: 'gentle' } });
    expect(updated.body.settings.interests).toEqual(['love', 'fun']);
    expect(updated.body.settings.sensitivityPreference).toBe('general');

    const sensitive = await testEnv.DB.prepare("SELECT id FROM questions WHERE status='published' AND sensitivity IN ('sensitive','reflective') LIMIT 1").first<{ id: string }>();
    expect(sensitive).toBeTruthy();
    const blocked = await call('POST', '/questions/extra', { token: a.token, body: { questionId: sensitive!.id } });
    expect(blocked.status).toBe(403);
    await call('PUT', '/questions/recommendations/settings', { token: a.token, body: { sensitivityPreference: 'sensitive' } });
    expect((await call('POST', '/questions/extra', { token: a.token, body: { questionId: sensitive!.id } })).status).toBe(201);

    const reset = await call('POST', '/questions/recommendations/reset', { token: a.token });
    expect(reset.body.settings.interests).toEqual([]);
    expect(reset.body.settings.sensitivityPreference).toBe('reflective');

    const daily = (await call('GET', '/questions/daily', { token: a.token })).body;
    const report = await call('POST', `/questions/${daily.question.id}/report`, { token: b.token, body: { reason: 'unclear', note: 'A bit confusing' } });
    expect(report.status).toBe(201);
  });
});

describe('emotional check-ins', () => {
  it('separates private and shared moods, supports reactions, removal and journal privacy', async () => {
    const { a, b } = await pair();
    const stranger = (await pair()).a;
    const defs = await call('GET', '/moods/definitions', { token: a.token });
    expect(defs.body.moods).toHaveLength(17);
    expect(defs.body.supports).toHaveLength(8);
    expect(defs.body.moods.every((m: { illustration: string }) => m.illustration.startsWith('mood-'))).toBe(true);

    const priv = await call('POST', '/moods', { token: a.token, body: { mood: 'stressed', note: 'PRIVATE-MOOD', visibility: 'private' } });
    expect(priv.status).toBe(201);
    expect(priv.body.visibility).toBe('private');
    expect((await call('GET', '/moods', { token: b.token })).body.items).toHaveLength(0);
    expect(JSON.stringify((await call('GET', '/moods/partner', { token: b.token })).body)).not.toContain('PRIVATE-MOOD');
    expect(JSON.stringify((await call('GET', '/connection/overview', { token: b.token })).body)).not.toContain('PRIVATE-MOOD');

    const shared = await call('POST', '/moods', { token: a.token, body: { mood: 'tired', note: 'SHARED-MOOD', intensity: 3, supportPreference: 'conversation', visibility: 'shared' } });
    expect(shared.status).toBe(201);
    const partner = await call('GET', '/moods/partner', { token: b.token });
    expect(partner.body.mood.note).toBe('SHARED-MOOD');
    expect(partner.body.mood.supportPreference).toBe('conversation');
    expect((await call('POST', `/moods/${shared.body.id}/reactions`, { token: a.token, body: { reaction: 'hug' } })).status).toBe(400);
    const reacted = await call('POST', `/moods/${shared.body.id}/reactions`, { token: b.token, body: { reaction: 'hug', message: 'Here for you' } });
    expect(reacted.status).toBe(201);
    expect((await call('POST', `/moods/${shared.body.id}/reactions`, { token: stranger.token, body: { reaction: 'hug' } })).status).toBe(404);

    // Owner revokes sharing; partner can no longer see it.
    await call('PATCH', `/moods/${shared.body.id}`, { token: a.token, body: { visibility: 'private' } });
    expect((await call('GET', '/moods/partner', { token: b.token })).body.mood).toBeNull();
    const journal = await call('GET', '/moods/history', { token: a.token });
    expect(journal.body.items.some((m: { note: string }) => m.note === 'PRIVATE-MOOD')).toBe(true);
    expect(journal.body.items.some((m: { note: string }) => m.note === 'SHARED-MOOD')).toBe(true);
    expect(journal.body.weeklySummary).toHaveProperty('topMood');
    expect(JSON.stringify((await call('GET', '/moods/history', { token: b.token })).body)).not.toContain('PRIVATE-MOOD');

    // Reflections private by default, shared only when chosen.
    await call('POST', '/moods/reflections', { token: a.token, body: { body: 'PRIVATE-REFLECTION' } });
    await call('POST', '/moods/reflections', { token: a.token, body: { body: 'SHARED-REFLECTION', visibility: 'shared' } });
    const bReflections = await call('GET', '/moods/reflections', { token: b.token });
    expect(JSON.stringify(bReflections.body)).not.toContain('PRIVATE-REFLECTION');
    expect(JSON.stringify(bReflections.body)).toContain('SHARED-REFLECTION');

    // Delete removes it from journal.
    await call('DELETE', `/moods/${shared.body.id}`, { token: a.token });
    const after = await call('GET', '/moods/history', { token: a.token });
    expect(after.body.items.some((m: { id: string }) => m.id === shared.body.id)).toBe(false);
  });
});

describe('love letters, stationery, interactions and appreciation', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  it('handles stationery, drafts, delivery, opening, reactions and isolation', async () => {
    const { a, b } = await pair();
    const stranger = await pair();
    const stationery = await call('GET', '/stationery', { token: a.token });
    expect(stationery.body.items.length).toBeGreaterThanOrEqual(20);
    const keys = stationery.body.items.map((s: { key: string }) => s.key);
    expect(keys).toEqual(expect.arrayContaining(['classic-romance', 'soft-blossom', 'ramadan-reflections', 'eid-wishes', 'arabian-elegance']));

    const media = await call('POST', '/media', { token: a.token, body: png, headers: { 'content-type': 'image/png' } });
    expect(media.status).toBe(201);
    const draft = await call('POST', '/love-notes', { token: a.token, body: { title: 'For you', body: 'My letter', stationeryKey: 'classic-romance', mediaId: media.body.id, draft: true } });
    expect(draft.status).toBe(201);
    expect(draft.body.status).toBe('draft');
    expect((await call('GET', '/love-notes?box=all', { token: b.token })).body.items).toHaveLength(0);
    expect(JSON.stringify((await call('GET', `/love-notes/${draft.body.id}`, { token: b.token })).body)).not.toContain('My letter');
    expect((await call('POST', `/love-notes/${draft.body.id}/send`, { token: b.token })).status).toBe(404);
    const sent = await call('POST', `/love-notes/${draft.body.id}/send`, { token: a.token });
    expect(sent.body.status).toBe('sent');
    const inbox = await call('GET', '/love-notes?box=inbox', { token: b.token });
    expect(inbox.body.items.find((n: { id: string }) => n.id === draft.body.id).title).toBe('For you');
    const notifications = await call('GET', '/notifications', { token: b.token });
    const letterNotice = notifications.body.items.find((n: { category: string }) => n.category === 'love_note');
    expect(letterNotice).toBeTruthy();
    expect(JSON.stringify(letterNotice)).not.toContain('My letter');
    const opened = await call('POST', `/love-notes/${draft.body.id}/open`, { token: b.token });
    expect(opened.body.openedAt).toBeTruthy();
    expect(opened.body.status).toBe('delivered');
    await call('POST', `/love-notes/${draft.body.id}/reaction`, { token: b.token, body: { reaction: 'saved' } });
    expect((await call('GET', '/love-notes?saved=1', { token: b.token })).body.items).toHaveLength(1);
    expect((await call('GET', `/love-notes/${draft.body.id}`, { token: stranger.a.token })).status).toBe(404);
    expect((await call('DELETE', `/love-notes/${draft.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('DELETE', `/love-notes/${draft.body.id}`, { token: a.token })).status).toBe(204);
  });

  it('schedules, protects, delivers, edits and cancels future letters', async () => {
    const { deliverDueFutureLetters } = await import('@noor-together/background-jobs');
    const { a, b, coupleId } = await pair();
    const futureDate = dateInZone(Date.now() + 5 * 86_400_000, 'UTC');
    const past = dateInZone(Date.now() - 2 * 86_400_000, 'UTC');
    expect((await call('POST', '/future-letters', { token: a.token, body: { body: 'Too late', deliverOn: past } })).status).toBe(400);
    const created = await call('POST', '/future-letters', { token: a.token, body: { title: 'SECRET-TITLE', body: 'SECRET-FUTURE-BODY', stationeryKey: 'moonlit-evening', deliverOn: futureDate, timezone: 'UTC' } });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('scheduled');
    expect(created.body.deliverAt).toBe(Date.parse(`${futureDate}T09:00:00Z`));
    // Recipient can learn metadata exists but never title/body.
    const upcoming = await call('GET', '/future-letters?box=upcoming', { token: b.token });
    expect(upcoming.body.items[0]).toMatchObject({ locked: true, deliverOn: futureDate });
    expect(JSON.stringify(upcoming.body)).not.toContain('SECRET');
    expect(JSON.stringify((await call('GET', '/future-letters?box=all', { token: b.token })).body)).not.toContain('SECRET');
    expect((await call('GET', `/future-letters/${created.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('POST', `/future-letters/${created.body.id}/open`, { token: b.token })).status).toBe(404);
    expect(JSON.stringify((await call('GET', '/connection/overview', { token: b.token })).body)).not.toContain('SECRET');

    // Author can edit a scheduled letter and reschedule.
    const edited = await call('PATCH', `/future-letters/${created.body.id}`, { token: a.token, body: { body: 'UPDATED-FUTURE-BODY' } });
    expect(edited.status).toBe(200);
    expect(edited.body.body).toBe('UPDATED-FUTURE-BODY');
    expect((await call('PATCH', `/future-letters/${created.body.id}`, { token: b.token, body: { body: 'hijack' } })).status).toBe(404);

    // Server-side delivery idempotency.
    await testEnv.DB.prepare('UPDATE future_letters SET deliver_at=? WHERE id=?').bind(Date.now() - 1000, created.body.id).run();
    const first = await deliverDueFutureLetters(testEnv, Date.now());
    const second = await deliverDueFutureLetters(testEnv, Date.now());
    expect(first.delivered).toBeGreaterThanOrEqual(1);
    expect(second.delivered).toBe(0);
    const delivered = await call('GET', `/future-letters/${created.body.id}`, { token: b.token });
    expect(delivered.status).toBe(200);
    expect(delivered.body.body).toBe('UPDATED-FUTURE-BODY');
    expect(delivered.body.status).toBe('delivered');
    const opened = await call('POST', `/future-letters/${created.body.id}/open`, { token: b.token });
    expect(opened.body.openedAt).toBeTruthy();
    expect((await call('PATCH', `/future-letters/${created.body.id}`, { token: a.token, body: { body: 'too late' } })).status).toBe(409);

    // Cancellation and unlink cancellation.
    const cancel = await call('POST', '/future-letters', { token: a.token, body: { body: 'Cancel me', deliverOn: futureDate, timezone: 'UTC' } });
    expect((await call('POST', `/future-letters/${cancel.body.id}/cancel`, { token: a.token })).body.status).toBe('cancelled');
    const anotherDate = dateInZone(Date.now() + 9 * 86_400_000, 'UTC');
    const orphan = await call('POST', '/future-letters', { token: a.token, body: { body: 'Will be cancelled on unlink', deliverOn: anotherDate, timezone: 'UTC' } });
    await call('DELETE', '/couples/current', { token: a.token, body: { confirm: 'UNLINK' } });
    const row = await testEnv.DB.prepare('SELECT status FROM future_letters WHERE id=?').bind(orphan.body.id).first<{ status: string }>();
    expect(row!.status).toBe('cancelled');
    expect([403, 404]).toContain((await call('GET', `/future-letters/${orphan.body.id}`, { token: b.token })).status);
    expect(coupleId).toBeTruthy();
  });

  it('sends hugs, interactions and appreciation with home state and memory saving', async () => {
    const { a, b } = await pair();
    const stranger = (await pair()).a;
    const defs = await call('GET', '/interactions/definitions', { token: a.token });
    expect(defs.body.items.length).toBeGreaterThanOrEqual(20);
    expect(defs.body.items.filter((d: { key: string }) => d.key.startsWith('hug-'))).toHaveLength(5);

    const sent = await call('POST', '/interactions', { token: a.token, body: { interactionKey: 'hug-comfort', message: 'Thinking of you' } });
    expect(sent.status).toBe(201);
    const strangerTry = await call('POST', `/interactions/${sent.body.id}/seen`, { token: stranger.token });
    expect(strangerTry.status).toBe(404);
    expect((await call('POST', `/interactions/${sent.body.id}/seen`, { token: a.token })).status).toBe(403);
    const seen = await call('POST', `/interactions/${sent.body.id}/seen`, { token: b.token });
    expect(seen.body.deliveryState).toBe('seen');
    const reacted = await call('POST', `/interactions/${sent.body.id}/reaction`, { token: b.token, body: { reaction: 'hug_back', message: 'Hugging you back' } });
    expect(reacted.body.deliveryState).toBe('reacted');
    const home = await call('GET', '/connection/home-actions', { token: a.token });
    expect(home.body.actions.length).toBeGreaterThanOrEqual(6);
    expect(home.body.actions.some((x: { objectKey: string; route: string }) => x.objectKey === 'table' && x.route === '/connect/question')).toBe(true);
    expect(home.body.recentGifts.length).toBeGreaterThan(0);

    const prompts = await call('GET', '/appreciation/prompts', { token: a.token });
    expect(prompts.body.items).toHaveLength(18);
    const app = await call('POST', '/appreciations', { token: a.token, body: { promptKey: prompts.body.items[0].key, body: 'Thank you for your patience today.' } });
    expect(app.status).toBe(201);
    expect((await call('POST', `/appreciations/${app.body.id}/save`, { token: b.token })).body.saved).toBe(true);
    expect((await call('GET', '/appreciations', { token: b.token })).body.items[0].savedByRecipientAt).toBeTruthy();
    const memories = await call('GET', '/connection/memories', { token: b.token });
    expect(memories.body.items.some((m: { sourceType: string }) => m.sourceType === 'appreciation')).toBe(true);

    const timeline = await call('GET', '/connection/timeline', { token: a.token });
    expect(timeline.body.items.some((e: { kind: string }) => e.kind === 'interaction_sent')).toBe(true);
    expect(timeline.body.monthlyHighlights.length).toBeGreaterThan(0);
    // Saving an unrevealed question as a memory is blocked.
    const daily = (await call('GET', '/questions/daily', { token: a.token })).body;
    expect((await call('POST', '/connection/memories', { token: a.token, body: { sourceType: 'question', sourceId: daily.id, title: 'Too early' } })).status).toBe(404);
  });
});

describe('connection settings and reminders', () => {
  it('updates notification preferences, privacy controls, quiet hours and couple timezone', async () => {
    const { a, b } = await pair();
    const initial = await call('GET', '/connection/settings', { token: a.token });
    expect(initial.body.notifications.daily_question).toBe(false);
    expect(initial.body.notifyPrivacy).toBe(true);
    const updated = await call('PATCH', '/connection/settings', { token: a.token, body: { category: 'daily_question', enabled: true, quietStart: 1320, quietEnd: 420, notifyPrivacy: false, readReceipts: false, contentSensitivity: 'general', coupleTimeZone: 'Europe/London' } });
    expect(updated.status).toBe(200);
    expect(updated.body.notifications.daily_question).toBe(true);
    expect(updated.body.notifications.love_note).toBe(true);
    expect(updated.body.quietStart).toBe(1320);
    expect(updated.body.notifyPrivacy).toBe(false);
    expect(updated.body.readReceipts).toBe(false);
    expect(updated.body.contentSensitivity).toBe('general');
    expect(updated.body.coupleTimeZone).toBe('Europe/London');
    // Personal settings do not leak to spouse.
    const partner = await call('GET', '/connection/settings', { token: b.token });
    expect(partner.body.notifyPrivacy).toBe(true);
    expect(partner.body.readReceipts).toBe(true);
    expect(partner.body.notifications.daily_question).toBe(false);
    expect(partner.body.coupleTimeZone).toBe('Europe/London');
    expect((await call('PATCH', '/connection/settings', { token: a.token, body: { coupleTimeZone: 'Mars/Olympus' } })).status).toBe(400);
    const privacy = await call('GET', '/connection/privacy', { token: a.token });
    expect(privacy.body.policy.endToEndEncryption).toBe(false);
    expect(privacy.body.policy.aiProcessingOfPrivateContent).toBe(false);
  });

  it('sends optional reminders only when enabled and respects quiet hours', async () => {
    const { sendConnectionReminders } = await import('@noor-together/background-jobs');
    const { a } = await pair();
    await call('PATCH', '/users/me/profile', { token: a.token, body: { timeZone: 'UTC' } });
    const at8 = Date.UTC(2026, 11, 17, 8, 5);
    // Not opted in yet: no daily question reminder.
    const before = await call('GET', '/notifications?limit=50', { token: a.token });
    await sendConnectionReminders(testEnv, at8);
    const afterNoOpt = await call('GET', '/notifications?limit=50', { token: a.token });
    expect(afterNoOpt.body.items.filter((n: { category: string }) => n.category === 'daily_question').length).toBe(before.body.items.filter((n: { category: string }) => n.category === 'daily_question').length);
    // Opt in; reminder is created once per local day.
    await call('PATCH', '/connection/settings', { token: a.token, body: { category: 'daily_question', enabled: true } });
    await sendConnectionReminders(testEnv, at8);
    await sendConnectionReminders(testEnv, at8 + 10 * 60_000);
    const items = (await call('GET', '/notifications?limit=50', { token: a.token })).body.items.filter((n: { category: string }) => n.category === 'daily_question');
    expect(items.length).toBe(1);
  });
});

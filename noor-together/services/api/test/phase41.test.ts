import { describe, expect, it } from 'vitest';
import { call, newUser, pair, testEnv } from './helpers';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
const audio = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

describe('Phase 4.1 daily activity engine', () => {
  it('supports connection modes, activity metadata, choice/photo/drawing/voice answers and feedback', async () => {
    const { a, b, coupleId } = await pair();
    const modes = await call('GET', '/questions/modes', { token: a.token });
    expect(modes.body.items.map((m: { key: string }) => m.key)).toEqual(['quick', 'meaningful', 'deep', 'playful', 'long_distance', 'faith']);
    await call('PUT', '/questions/recommendations/settings', { token: a.token, body: { dailyMode: 'playful', revealStyle: 'bloom', preferredDuration: 'short', activityMix: ['open_question', 'multiple_choice'] } });
    const d = await call('GET', '/questions/daily', { token: a.token });
    expect(d.body.mode).toBe('playful');
    expect(d.body.question).toHaveProperty('activityType');
    expect(Array.isArray(d.body.question.modes)).toBe(true);
    const prompts = await call('GET', '/questions/follow-up-prompts', { token: a.token });
    expect(prompts.body.items.length).toBeGreaterThanOrEqual(10);

    // Feedback signals are stored and reset.
    const fb = await call('POST', '/questions/recommendations/feedback', { token: a.token, body: { targetType: 'category', targetId: 'fun', signal: 'less' } });
    expect(fb.status).toBe(200);
    const hide = await call('POST', '/questions/recommendations/feedback', { token: a.token, body: { targetType: 'category', targetId: 'fun', signal: 'hide' } });
    expect(hide.status).toBe(200);
    const settings = await call('GET', '/questions/recommendations/settings', { token: a.token });
    expect(settings.body.settings.avoidCategories).toContain('fun');
    expect(settings.body.settings.revealStyle).toBe('bloom');
    await call('POST', '/questions/recommendations/reset', { token: a.token });
    expect((await call('GET', '/questions/recommendations/settings', { token: a.token })).body.settings.avoidCategories).toEqual([]);

    // Multiple-choice answer validation and mutual reveal of structured responses.
    const choiceQ = await testEnv.DB.prepare("SELECT id FROM questions WHERE status='published' AND activity_type='multiple_choice' AND sensitivity='general' LIMIT 1").first<{ id: string }>();
    await testEnv.DB.prepare('UPDATE daily_questions SET question_id=? WHERE couple_id=?').bind(choiceQ!.id, coupleId).run();
    const choiceDaily = await call('GET', '/questions/daily', { token: a.token });
    expect(choiceDaily.body.question.activityType).toBe('multiple_choice');
    expect(choiceDaily.body.question.choiceOptions.length).toBeGreaterThan(1);
    expect((await call('POST', `/answers/${choiceDaily.body.id}`, { token: a.token, body: { choice: 'Not an option' } })).status).toBe(400);
    const choiceText = choiceDaily.body.question.choiceOptions[0];
    const first = await call('POST', `/answers/${choiceDaily.body.id}`, { token: a.token, body: { choice: choiceText } });
    expect(first.status).toBe(201);
    expect(first.body.mine.body).toBe(choiceText);
    expect(first.body.myExtra.choice).toBe(choiceText);
    const hidden = await call('GET', '/questions/daily', { token: b.token });
    expect(hidden.body.mine).toBeNull();
    expect(hidden.body.revealed).toBe(false);
    expect(hidden.body.partnerExtra).toBeNull();
    const second = await call('POST', `/answers/${choiceDaily.body.id}`, { token: b.token, body: { choice: choiceDaily.body.question.choiceOptions[1] } });
    expect(second.body.revealed).toBe(true);
    expect(second.body.partnerExtra.choice).toBe(choiceText);

    // Photo prompt requires a media attachment (or a text fallback when empty is allowed? we test attachment path).
    const photoQ = await testEnv.DB.prepare("SELECT id FROM questions WHERE status='published' AND activity_type='photo_prompt' AND sensitivity='general' LIMIT 1").first<{ id: string }>();
    await testEnv.DB.prepare('UPDATE daily_questions SET question_id=?, revealed_at=NULL WHERE couple_id=?').bind(photoQ!.id, coupleId).run();
    await testEnv.DB.prepare('DELETE FROM question_answers WHERE daily_question_id IN (SELECT id FROM daily_questions WHERE couple_id=?)').bind(coupleId).run();
    const photoDaily = (await call('GET', '/questions/daily', { token: a.token })).body;
    expect((await call('POST', `/answers/${photoDaily.id}`, { token: a.token, body: {} })).status).toBe(400);
    const media = await call('POST', '/media', { token: a.token, body: png, headers: { 'content-type': 'image/png' } });
    const photoAnswer = await call('POST', `/answers/${photoDaily.id}`, { token: a.token, body: { mediaId: media.body.id, body: 'A small moment from today' } });
    expect(photoAnswer.status).toBe(201);
    expect(photoAnswer.body.myExtra.mediaId).toBe(media.body.id);
    // Partner cannot see partnerExtra before reveal.
    const photoHidden = await call('GET', '/questions/daily', { token: b.token });
    expect(JSON.stringify(photoHidden.body)).not.toContain(media.body.id);
    const photoReveal = await call('POST', `/answers/${photoDaily.id}`, { token: b.token, body: { body: 'text fallback is allowed for photo prompts' } });
    expect(photoReveal.body.revealed).toBe(true);
    expect(photoReveal.body.partnerExtra.mediaId).toBe(media.body.id);

    // Drawing and voice activity answers.
    const drawing = await call('POST', '/drawings', { token: a.token, body: { title: 'A small heart', strokes: [{ color: '#C45A86', width: 4, points: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }] }], background: 'cream', width: 320, height: 420 } });
    expect(drawing.status).toBe(201);
    const drawQ = await testEnv.DB.prepare("SELECT id FROM questions WHERE status='published' AND activity_type='creative_challenge' AND sensitivity='general' LIMIT 1").first<{ id: string }>();
    await testEnv.DB.prepare('UPDATE daily_questions SET question_id=?, revealed_at=NULL WHERE couple_id=?').bind(drawQ!.id, coupleId).run();
    await testEnv.DB.prepare('DELETE FROM question_answers WHERE daily_question_id IN (SELECT id FROM daily_questions WHERE couple_id=?)').bind(coupleId).run();
    const drawDaily = (await call('GET', '/questions/daily', { token: a.token })).body;
    const drawAns = await call('POST', `/answers/${drawDaily.id}`, { token: a.token, body: { drawingId: drawing.body.id } });
    expect(drawAns.status).toBe(201);
    expect(drawAns.body.myExtra.drawingId).toBe(drawing.body.id);

    const audioUpload = await call('POST', '/media', { token: a.token, body: audio, headers: { 'content-type': 'audio/mp4' } });
    expect(audioUpload.status).toBe(201);
    const voiceQ = await testEnv.DB.prepare("SELECT id FROM questions WHERE status='published' AND activity_type='voice_reflection' AND sensitivity='general' LIMIT 1").first<{ id: string }>();
    await testEnv.DB.prepare('UPDATE daily_questions SET question_id=?, revealed_at=NULL WHERE couple_id=?').bind(voiceQ!.id, coupleId).run();
    await testEnv.DB.prepare('DELETE FROM question_answers WHERE daily_question_id IN (SELECT id FROM daily_questions WHERE couple_id=?)').bind(coupleId).run();
    const voiceDaily = (await call('GET', '/questions/daily', { token: a.token })).body;
    expect((await call('POST', `/answers/${voiceDaily.id}`, { token: a.token, body: {} })).status).toBe(400);
    const voiceAns = await call('POST', `/answers/${voiceDaily.id}`, { token: a.token, body: { mediaId: audioUpload.body.id } });
    expect(voiceAns.status).toBe(201);
  });

  it('expands emotional check-ins with what happened, support notes and the new support options', async () => {
    const { a, b } = await pair();
    const defs = await call('GET', '/moods/definitions', { token: a.token });
    expect(defs.body.moods).toHaveLength(17);
    expect(defs.body.supports.map((s: { key: string }) => s.key)).toEqual(['listen_to_me', 'encourage_me', 'help_solve', 'quiet_time', 'kind_message', 'spend_time', 'virtual_hug', 'explain_own_words']);
    const created = await call('POST', '/moods', { token: a.token, body: { mood: 'frustrated', note: 'A busy morning', whatHappened: 'Traffic and a hard meeting', intensity: 4, supportPreference: 'explain_own_words', supportNote: 'Let me vent first, then help me plan.', visibility: 'shared' } });
    expect(created.status).toBe(201);
    expect(created.body.whatHappened).toBe('Traffic and a hard meeting');
    expect(created.body.supportNote).toContain('vent');
    const partner = await call('GET', '/moods/partner', { token: b.token });
    expect(partner.body.mood.mood).toBe('frustrated');
    expect(partner.body.mood.supportPreference).toBe('explain_own_words');
    await call('PATCH', `/moods/${created.body.id}`, { token: a.token, body: { whatHappened: 'Updated context', supportPreference: 'listen_to_me' } });
    expect((await call('GET', '/moods/partner', { token: b.token })).body.mood.whatHappened).toBe('Updated context');
  });
});

describe('Phase 4.1 letter studio, drawings, voice letters, postcards and Open When letters', () => {
  it('provides 20+ stationery templates with favorites and customization persistence', async () => {
    const { a, b } = await pair();
    const stationery = await call('GET', '/stationery', { token: a.token });
    expect(stationery.body.items.length).toBeGreaterThanOrEqual(20);
    const first = stationery.body.items[0];
    expect(first).toHaveProperty('textureKey');
    expect((await call('POST', `/stationery/${first.key}/favorite`, { token: a.token })).status).toBe(204);
    expect((await call('GET', '/stationery', { token: a.token })).body.items.find((s: { key: string }) => s.key === first.key).favorite).toBe(true);
    expect((await call('GET', '/stationery', { token: b.token })).body.items.find((s: { key: string }) => s.key === first.key).favorite).toBe(false);
    const note = await call('POST', '/love-notes', { token: a.token, body: { title: 'Studio letter', body: 'A customized letter', stationeryKey: first.key, signature: 'With love', customizations: { fontKey: 'display', stickerKey: 'wax-seal', floralKey: 'rose-sprig', paperColor: '#FFF9F3' } } });
    expect(note.status).toBe(201);
    expect(note.body.signature).toBe('With love');
    expect(note.body.customizations.stickerKey).toBe('wax-seal');
    await call('DELETE', `/stationery/${first.key}/favorite`, { token: a.token });
  });

  it('persists drawing drafts privately, sends them and isolates from other couples', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const strokes = [{ color: '#405FE0', width: 5, points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }] }, { color: '#D45D8C', width: 3, points: [{ x: 0.2, y: 0.3 }], erase: true }];
    const draft = await call('POST', '/drawings', { token: a.token, body: { title: 'Doodle', strokes, background: 'cream', width: 320, height: 420 } });
    expect(draft.status).toBe(201);
    expect(draft.body.strokes).toHaveLength(2);
    expect((await call('GET', `/drawings/${draft.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('PATCH', `/drawings/${draft.body.id}`, { token: a.token, body: { strokes: strokes.slice(0, 1), title: 'Updated doodle' } })).status).toBe(200);
    expect((await call('POST', `/drawings/${draft.body.id}/send`, { token: a.token })).body.status).toBe('sent');
    expect((await call('GET', `/drawings/${draft.body.id}`, { token: b.token })).status).toBe(200);
    await call('POST', `/drawings/${draft.body.id}/open`, { token: b.token });
    const inbox = await call('GET', '/inbox?type=drawing', { token: b.token });
    expect(inbox.body.items.some((i: { sourceId: string }) => i.sourceId === draft.body.id)).toBe(true);
    expect((await call('GET', `/drawings/${draft.body.id}`, { token: other.b.token })).status).toBe(404);
    expect((await call('DELETE', `/drawings/${draft.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('POST', `/drawings/${draft.body.id}/open`, { token: other.b.token })).status).toBe(404);
  });

  it('handles voice letters with private audio, waveform metadata, open/save and authorization', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const audioUpload = await call('POST', '/media', { token: a.token, body: audio, headers: { 'content-type': 'audio/mp4' } });
    const imageUpload = await call('POST', '/media', { token: a.token, body: png, headers: { 'content-type': 'image/png' } });
    expect((await call('POST', '/voice-letters', { token: a.token, body: { mediaId: imageUpload.body.id, title: 'Bad', durationMs: 5000, waveform: [10, 20] } })).status).toBe(415);
    const draft = await call('POST', '/voice-letters', { token: a.token, body: { mediaId: audioUpload.body.id, title: 'For you', coverKey: 'voice-cover-2', durationMs: 5000, waveform: [10, 40, 80, 30], draft: true } });
    expect(draft.status).toBe(201);
    expect(draft.body.status).toBe('draft');
    expect((await call('GET', '/voice-letters?box=received', { token: b.token })).body.items).toHaveLength(0);
    expect((await call('GET', `/voice-letters/${draft.body.id}`, { token: b.token })).status).toBe(404);
    const sent = await call('POST', `/voice-letters/${draft.body.id}/send`, { token: a.token });
    expect(sent.body.status).toBe('sent');
    const received = await call('GET', `/voice-letters/${draft.body.id}`, { token: b.token });
    expect(received.body.waveform).toEqual([10, 40, 80, 30]);
    const opened = await call('POST', `/voice-letters/${draft.body.id}/open`, { token: b.token });
    expect(opened.body.openedAt).toBeTruthy();
    expect((await call('POST', `/voice-letters/${draft.body.id}/save`, { token: b.token })).body.saved).toBe(true);
    expect((await call('GET', `/voice-letters/${draft.body.id}`, { token: other.a.token })).status).toBe(404);
    expect((await call('GET', `/media/${audioUpload.body.id}`, { token: other.a.token })).status).toBe(404);
    expect((await call('GET', `/media/${audioUpload.body.id}`, { token: b.token })).status).toBe(200);
  });

  it('sends illustrated postcards with manual labels and saves them in the collection', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const templates = await call('GET', '/postcard-templates', { token: a.token });
    expect(templates.body.items).toHaveLength(16);
    expect((await call('POST', '/postcards', { token: a.token, body: { templateKey: 'missing-template', message: 'Hi' } })).status).toBe(400);
    const media = await call('POST', '/media', { token: a.token, body: png, headers: { 'content-type': 'image/png' } });
    const sent = await call('POST', '/postcards', { token: a.token, body: { templateKey: 'far-away-sky', title: 'From the coast', message: 'Thinking of you by the sea.', mediaId: media.body.id, locationLabel: 'By the sea', dateLabel: 'A quiet Saturday' } });
    expect(sent.status).toBe(201);
    expect(sent.body.locationLabel).toBe('By the sea');
    const list = await call('GET', '/postcards?box=received', { token: b.token });
    expect(list.body.items).toHaveLength(1);
    expect((await call('GET', `/postcards/${sent.body.id}`, { token: other.a.token })).status).toBe(404);
    const opened = await call('POST', `/postcards/${sent.body.id}/open`, { token: b.token });
    expect(opened.body.openedAt).toBeTruthy();
    expect((await call('POST', `/postcards/${sent.body.id}/save`, { token: b.token })).body.saved).toBe(true);
    expect((await call('GET', '/postcards?box=received', { token: b.token })).body.items[0].savedAt).toBeTruthy();
  });

  it('protects Open When letters until the recipient chooses to open them and honors date restrictions', async () => {
    const { a, b } = await pair();
    const other = await pair();
    expect((await call('GET', '/open-when-templates', { token: a.token })).body.items).toHaveLength(8);
    const future = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const created = await call('POST', '/open-when-letters', { token: a.token, body: { conditionKey: 'miss-me', title: 'For a quiet evening', body: 'SECRET-OPEN-WHEN-BODY', availableFrom: future } });
    expect(created.status).toBe(201);
    expect(created.body.body).toBe('SECRET-OPEN-WHEN-BODY');
    const recipientList = await call('GET', '/open-when-letters', { token: b.token });
    expect(recipientList.body.items[0].locked).toBe(true);
    expect(JSON.stringify(recipientList.body)).not.toContain('SECRET-OPEN-WHEN-BODY');
    expect((await call('GET', `/open-when-letters/${created.body.id}`, { token: b.token })).status).toBe(403);
    const early = await call('POST', `/open-when-letters/${created.body.id}/open`, { token: b.token, body: {} });
    expect(early.status).toBe(403);
    expect(early.body.error.code).toBe('locked_until');
    expect((await call('GET', `/open-when-letters/${created.body.id}`, { token: other.b.token })).status).toBe(404);

    const openNow = await call('POST', '/open-when-letters', { token: a.token, body: { conditionKey: 'need-a-smile', body: 'A little smile for you' } });
    expect(openNow.status).toBe(400);
    const openNow2 = await call('POST', '/open-when-letters', { token: a.token, body: { conditionKey: 'need-smile', body: 'A little smile for you' } });
    expect(openNow2.status).toBe(201);
    const recipientItem = (await call('GET', '/open-when-letters', { token: b.token })).body.items.find((i: { id: string }) => i.id === openNow2.body.id);
    expect(recipientItem.body).toBeUndefined();
    expect((await call('POST', `/open-when-letters/${openNow2.body.id}/open`, { token: b.token, body: {} })).body.body).toBe('A little smile for you');
    expect((await call('PATCH', `/open-when-letters/${openNow2.body.id}`, { token: a.token, body: { body: 'too late' } })).status).toBe(409);
  });
});

describe('Phase 4.1 long-distance mode, Together Time, date ideas and custom rituals', () => {
  it('manages long-distance mode with local times, reunion countdown and consensual availability', async () => {
    const { a, b } = await pair();
    await call('PATCH', '/users/me/profile', { token: a.token, body: { timeZone: 'Asia/Colombo' } });
    await call('PATCH', '/users/me/profile', { token: b.token, body: { timeZone: 'America/New_York' } });
    const initial = await call('GET', '/long-distance', { token: a.token });
    expect(initial.body.enabled).toBe(false);
    expect(initial.body.myTimeZone).toBe('Asia/Colombo');
    expect(initial.body.partnerTimeZone).toBe('America/New_York');
    expect(initial.body.myLocalTime).toMatch(/^\d{2}:\d{2}$/);
    const reunion = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    const updated = await call('PATCH', '/long-distance', { token: a.token, body: { enabled: true, reunionDate: reunion, shareAvailability: true, slots: ['Evenings after 8', 'Weekend mornings'] } });
    expect(updated.body.enabled).toBe(true);
    expect(updated.body.reunionDays).toBeGreaterThanOrEqual(9);
    expect(updated.body.myAvailability.slots).toHaveLength(2);
    // Partner availability stays hidden until the partner explicitly shares it.
    const partnerView = await call('GET', '/long-distance', { token: b.token });
    expect(partnerView.body.partnerAvailability.slots).toEqual(['Evenings after 8', 'Weekend mornings']);
    expect((await call('GET', '/long-distance', { token: a.token })).body.partnerAvailability).toBeNull();
    await call('PATCH', '/long-distance', { token: b.token, body: { shareAvailability: true, slots: ['After work'] } });
    expect((await call('GET', '/long-distance', { token: a.token })).body.partnerAvailability.slots).toEqual(['After work']);
    const disabled = await call('PATCH', '/long-distance', { token: b.token, body: { enabled: false } });
    expect(disabled.body.enabled).toBe(false);
  });

  it('synchronizes Together Time sessions with optimistic versions and couple isolation', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const invite = await call('POST', '/together/sessions', { token: a.token, body: { kind: 'daily_question' } });
    expect(invite.status).toBe(201);
    expect(invite.body.status).toBe('invited');
    expect(invite.body.steps.length).toBeGreaterThanOrEqual(3);
    const reused = await call('POST', '/together/sessions', { token: b.token, body: { kind: 'quiet_moment' } });
    expect(reused.body.id).toBe(invite.body.id);
    expect(reused.body.reused).toBe(true);
    expect((await call('POST', `/together/sessions/${invite.body.id}/action`, { token: b.token, body: { action: 'advance' } })).status).toBe(409);
    expect((await call('POST', `/together/sessions/${invite.body.id}/action`, { token: a.token, body: { action: 'accept' } })).status).toBe(403);
    expect((await call('GET', `/together/sessions/${invite.body.id}`, { token: other.a.token })).status).toBe(404);
    const accepted = await call('POST', `/together/sessions/${invite.body.id}/action`, { token: b.token, body: { action: 'accept' } });
    expect(accepted.body.status).toBe('active');
    const v = accepted.body.version;
    const advanced = await call('POST', `/together/sessions/${invite.body.id}/action`, { token: a.token, body: { action: 'advance', baseVersion: v, response: 'A first thought' } });
    expect(advanced.body.currentStep).toBe(1);
    expect(advanced.body.version).toBe(v + 1);
    expect(advanced.body.responses?.[0]?.response).toBe('A first thought');
    expect((await call('POST', `/together/sessions/${invite.body.id}/action`, { token: b.token, body: { action: 'advance', baseVersion: v } })).status).toBe(409);
    const done = await call('POST', `/together/sessions/${invite.body.id}/action`, { token: b.token, body: { action: 'complete', baseVersion: v + 1 } });
    expect(done.body.status).toBe('completed');
    expect(done.body.completedAt).toBeTruthy();
    expect((await call('GET', '/together/sessions/active', { token: a.token })).body.session).toBeNull();
    const restarted = await call('POST', `/together/sessions/${invite.body.id}/action`, { token: a.token, body: { action: 'restart' } });
    expect(restarted.status).toBe(201);
    expect(restarted.body.id).not.toBe(invite.body.id);
    const left = await call('POST', `/together/sessions/${restarted.body.id}/action`, { token: b.token, body: { action: 'decline' } });
    expect(left.body.status).toBe('declined');
  });

  it('discovers 165 date ideas and manages shared plan states without third-couple leakage', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const catalog = await call('GET', '/date-ideas', { token: a.token });
    expect(catalog.body.ideas).toHaveLength(165);
    expect(catalog.body.categories).toHaveLength(11);
    expect((await call('GET', '/date-ideas?category=cooking', { token: a.token })).body.ideas).toHaveLength(15);
    const longDistance = await call('GET', '/date-ideas?longDistance=1', { token: a.token });
    expect(longDistance.body.ideas.length).toBeGreaterThanOrEqual(15);
    expect(longDistance.body.ideas.every((i: { longDistance: boolean }) => i.longDistance)).toBe(true);
    const idea = catalog.body.ideas[0];
    expect((await call('POST', `/date-ideas/${idea.id}/action`, { token: a.token, body: { action: 'save' } })).body.status).toBe('saved');
    expect((await call('POST', `/date-ideas/${idea.id}/action`, { token: a.token, body: { action: 'suggest', note: 'This looks fun' } })).body.status).toBe('suggested');
    expect((await call('POST', `/date-ideas/${idea.id}/action`, { token: a.token, body: { action: 'accept' } })).status).toBe(400);
    const notifications = await call('GET', '/notifications', { token: b.token });
    expect(notifications.body.items.some((n: { category: string }) => n.category === 'date_idea')).toBe(true);
    expect((await call('POST', `/date-ideas/${idea.id}/action`, { token: b.token, body: { action: 'accept' } })).body.status).toBe('accepted');
    const planDate = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    expect((await call('POST', `/date-ideas/${idea.id}/action`, { token: a.token, body: { action: 'plan', plannedFor: planDate } })).body).toMatchObject({ status: 'planned', plannedFor: planDate });
    expect((await call('POST', `/date-ideas/${idea.id}/action`, { token: b.token, body: { action: 'complete' } })).body.status).toBe('completed');
    expect((await call('GET', '/date-ideas', { token: other.a.token })).body.mine).toHaveLength(0);
    expect((await call('POST', `/date-ideas/${idea.id}/action`, { token: a.token, body: { action: 'reset' } })).body.status).toBeNull();
  });

  it('supports custom couple rituals and journey private reflections with completion keepsakes', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const created = await call('POST', '/rituals/custom', { token: a.token, body: { name: 'Friday tea check-in', period: 'weekly', scheduleNote: 'Every Friday evening', steps: [{ key: 's1', label: 'Share a highlight', placeholder: 'Best part of the week' }, { key: 's2', label: 'One gratitude', placeholder: 'I am grateful for…' }] } });
    expect(created.status).toBe(201);
    expect(created.body.custom).toBe(true);
    const key = created.body.key;
    expect((await call('GET', '/rituals', { token: b.token })).body.items.some((r: { key: string; custom: boolean }) => r.key === key && r.custom)).toBe(true);
    expect((await call('GET', '/rituals', { token: other.a.token })).body.items.some((r: { key: string }) => r.key === key)).toBe(false);
    expect((await call('POST', `/rituals/${key}/complete`, { token: other.a.token, body: { responses: { s1: 'x' } } })).status).toBe(404);
    expect((await call('POST', `/rituals/${key}/complete`, { token: b.token, body: { responses: { s1: 'A calm walk', s2: 'Tea together' } } })).status).toBe(201);
    expect((await call('PATCH', `/rituals/custom/${key}`, { token: a.token, body: { name: 'Friday tea & talk', active: false } })).status).toBe(200);
    expect((await call('PATCH', `/rituals/custom/${key}`, { token: other.a.token, body: { name: 'hijack' } })).status).toBe(404);
    expect((await call('DELETE', `/rituals/custom/${key}`, { token: other.a.token })).status).toBe(404);
    expect((await call('DELETE', `/rituals/custom/${key}`, { token: a.token })).status).toBe(204);

    // Journey private reflections and completion keepsake.
    const started = await call('POST', '/journeys/start', { token: a.token, body: { journeyKey: 'seven-quality-time' } });
    const enrollment = started.body.enrollment;
    const day1 = started.body.activities[0];
    await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: a.token, body: { activityId: day1.id, reflection: 'SHARED-NOTE', privateReflection: 'PRIVATE-JOURNEY-NOTE' } });
    const forB = await call('GET', '/journeys/seven-quality-time', { token: b.token });
    expect(JSON.stringify(forB.body)).not.toContain('PRIVATE-JOURNEY-NOTE');
    expect(forB.body.activities[0].reflections[0].body).toBe('SHARED-NOTE');
    const forA = await call('GET', '/journeys/seven-quality-time', { token: a.token });
    expect(forA.body.activities[0].privateReflection).toBe('PRIVATE-JOURNEY-NOTE');
    let latest = forA;
    for (let i = 1; i < 7; i++) latest = await call('POST', `/journeys/enrollments/${enrollment.id}/complete`, { token: i % 2 ? a.token : b.token, body: { activityId: started.body.activities[i].id } });
    expect(latest.body.enrollment.status).toBe('completed');
    expect(latest.body.keepsake).toBeTruthy();
    expect((await call('GET', '/journeys/keepsakes', { token: b.token })).body.items.some((k: { enrollmentId: string }) => k.enrollmentId === enrollment.id)).toBe(true);
    expect((await call('GET', '/journeys/keepsakes', { token: other.a.token })).body.items).toHaveLength(0);
  });
});

describe('Phase 4.1 pinned appreciation wall, messaging subtypes, inbox and monthly recap', () => {
  it('pins appreciation notes to the private home wall and exposes them only to the couple', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const app = await call('POST', '/appreciations', { token: a.token, body: { body: 'Thank you for the quiet support today' } });
    expect((await call('POST', `/appreciations/${app.body.id}/pin`, { token: b.token, body: { pinned: true } })).body.pinned).toBe(true);
    const home = await call('GET', '/connection/home-actions', { token: a.token });
    expect(home.body.featuredAppreciations[0].body).toBe('Thank you for the quiet support today');
    expect(home.body.actions.some((x: { actionKey: string }) => x.actionKey === 'appreciations')).toBe(true);
    expect((await call('GET', '/connection/home-actions', { token: other.a.token })).body.featuredAppreciations).toHaveLength(0);
    await call('POST', `/appreciations/${app.body.id}/pin`, { token: a.token, body: { pinned: false } });
    expect((await call('GET', '/connection/home-actions', { token: a.token })).body.featuredAppreciations).toHaveLength(0);
    expect((await call('GET', '/appreciations', { token: a.token })).body.items[0].pinnedAt).toBeNull();
  });

  it('supports special message subtypes, validates references and rate limits flooding', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const postcard = await call('POST', '/postcards', { token: a.token, body: { templateKey: 'just-because-heart', message: 'A little hello' } });
    const msg = await call('POST', '/messages', { token: a.token, body: { subtype: 'postcard', referenceId: postcard.body.id, body: 'Look at this postcard' } });
    expect(msg.status).toBe(201);
    expect(msg.body.subtype).toBe('postcard');
    expect(msg.body.referenceId).toBe(postcard.body.id);
    expect(msg.body.kind).toBe('photo');
    const page = await call('GET', '/messages', { token: b.token });
    expect(page.body.items.find((m: { id: string }) => m.id === msg.body.id).subtype).toBe('postcard');
    expect((await call('POST', '/messages', { token: a.token, body: { subtype: 'postcard', referenceId: 'not-real' } })).status).toBe(400);
    expect((await call('POST', '/messages', { token: other.a.token, body: { subtype: 'postcard', referenceId: postcard.body.id } })).status).toBe(400);
    // Flooding rate limit.
    let limited = false;
    for (let i = 0; i < 61; i++) {
      const res = await call('POST', '/messages', { token: a.token, body: { clientId: `flood-${i}-${a.id.slice(0, 6)}`, body: `msg ${i}` } });
      if (res.status === 429) { limited = true; break; }
    }
    expect(limited).toBe(true);
  });

  it('unifies the emotional interaction inbox with filters, counts, archive and save actions', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const note = await call('POST', '/love-notes', { token: a.token, body: { title: 'Hello', body: 'A letter for your inbox' } });
    const interaction = await call('POST', '/interactions', { token: a.token, body: { interactionKey: 'just-because', message: 'Thinking of you' } });
    const postcard = await call('POST', '/postcards', { token: a.token, body: { templateKey: 'thinking-sun', message: 'A small hello' } });
    const appreciation = await call('POST', '/appreciations', { token: a.token, body: { body: 'Appreciated your help' } });
    const inbox = await call('GET', '/inbox', { token: b.token });
    expect(inbox.body.total).toBeGreaterThanOrEqual(4);
    expect(inbox.body.items.map((i: { type: string }) => i.type)).toEqual(expect.arrayContaining(['love_note', 'interaction', 'postcard', 'appreciation']));
    expect(inbox.body.unread).toBeGreaterThanOrEqual(4);
    expect((await call('GET', '/inbox?type=postcard', { token: b.token })).body.items).toHaveLength(1);
    expect(inbox.body.items.find((i: { type: string }) => i.type === 'love_note').route).toContain('/connect/received-letter');
    expect((await call('GET', '/inbox', { token: other.a.token })).body.items).toHaveLength(0);
    const archive = await call('POST', `/inbox/postcard/${postcard.body.id}/action`, { token: b.token, body: { action: 'archive' } });
    expect(archive.body.archived).toBe(true);
    expect((await call('GET', '/inbox', { token: b.token })).body.items.some((i: { type: string; sourceId: string }) => i.type === 'postcard' && i.sourceId === postcard.body.id)).toBe(false);
    expect((await call('GET', '/inbox?archived=1', { token: b.token })).body.items).toHaveLength(1);
    await call('POST', `/inbox/postcard/${postcard.body.id}/action`, { token: b.token, body: { action: 'save' } });
    expect((await call('GET', '/inbox?saved=1&archived=1', { token: b.token })).body.items).toHaveLength(1);
    await call('POST', `/inbox/postcard/${postcard.body.id}/action`, { token: b.token, body: { action: 'unarchive' } });
    expect((await call('GET', '/inbox', { token: b.token })).body.items.some((i: { type: string; sourceId: string }) => i.type === 'postcard' && i.sourceId === postcard.body.id)).toBe(true);
    // Opened states update naturally.
    await call('POST', `/interactions/${interaction.body.id}/seen`, { token: b.token });
    await call('POST', `/postcards/${postcard.body.id}/open`, { token: b.token });
    await call('POST', `/love-notes/${note.body.id}/open`, { token: b.token });
    const refreshed = await call('GET', '/inbox', { token: b.token });
    expect(refreshed.body.items.find((i: { type: string }) => i.type === 'postcard').opened).toBe(true);
    expect(appreciation.status).toBe(201);
    void interaction;
  });

  it('builds a user-selected monthly recap without exposing private reflections or unrevealed answers', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const month = new Date().toISOString().slice(0, 7);
    await call('POST', '/moods/reflections', { token: a.token, body: { body: 'PRIVATE-RECAP-TEST-REFLECTION', visibility: 'private' } });
    const daily = (await call('GET', '/questions/daily', { token: a.token })).body;
    await call('POST', `/answers/${daily.id}`, { token: a.token, body: { body: 'A private answer still hidden' } });
    await call('POST', `/answers/${daily.id}`, { token: b.token, body: { body: 'Our revealed answer' } });
    await call('POST', '/connection/memories', { token: a.token, body: { sourceType: 'question', sourceId: daily.id, title: 'Our question memory' } });
    await call('POST', '/appreciations', { token: a.token, body: { body: 'Thank you for today' } });
    const candidates = await call('GET', `/connection/recap/candidates?month=${month}`, { token: a.token });
    expect(candidates.body.items.length).toBeGreaterThan(0);
    expect(JSON.stringify(candidates.body)).not.toContain('PRIVATE-RECAP-TEST-REFLECTION');
    const types = candidates.body.items.map((i: { type: string }) => i.type);
    expect(types).toContain('question');
    expect(types).toContain('memory');
    expect((await call('GET', `/connection/recap?month=${month}`, { token: other.a.token })).body.recap).toBeNull();
    const chosen = candidates.body.items.slice(0, 2).map((i: { type: string; id: string; title: string; subtitle: string | null }) => ({ type: i.type, id: i.id, title: i.title, subtitle: i.subtitle }));
    const saved = await call('PUT', '/connection/recap', { token: a.token, body: { month, title: 'Our beautiful month', note: 'A few moments we chose to keep.', items: chosen } });
    expect(saved.status).toBe(201);
    expect(saved.body.items).toHaveLength(2);
    const fetched = await call('GET', `/connection/recap?month=${month}`, { token: b.token });
    expect(fetched.body.recap.title).toBe('Our beautiful month');
    expect((await call('GET', '/connection/recaps', { token: b.token })).body.items).toHaveLength(1);
    expect((await call('GET', '/connection/recap?month=' + month, { token: other.a.token })).body.recap).toBeNull();
    const overview = await call('GET', '/connection/overview', { token: b.token });
    expect(overview.body).toHaveProperty('inboxUnread');
  });
});

describe('Phase 4.1 admin content tools', () => {
  const makeAdmin = async (role: 'owner' | 'content_editor' | 'content_reviewer' | 'support') => {
    const u = await newUser('Admin');
    await testEnv.DB.prepare('INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,?,1)').bind(u.id, role).run();
    return u;
  };
  it('manages date ideas, postcard templates, Open When templates, follow-up prompts and recommendation rules with audit', async () => {
    const editor = await makeAdmin('content_editor');
    const created = await call('PUT', '/admin/date-ideas/test-idea-1', { token: editor.token, body: { category: 'budget', title: 'A test date idea under budget', description: 'A practical idea for testing admin validation and duplicates.', durationMinutes: 45, costCategory: 'free', status: 'published', reviewStatus: 'approved' } });
    expect(created.status).toBe(200);
    expect((await call('PUT', '/admin/date-ideas/test-idea-2', { token: editor.token, body: { category: 'budget', title: 'A test date idea under budget', description: 'Duplicate title should fail validation cleanly.', durationMinutes: 30, costCategory: 'free' } })).status).toBe(409);
    expect((await call('PUT', '/admin/date-ideas/test-idea-3', { token: editor.token, body: { category: 'budget', title: 'Unreviewed published idea', description: 'Should not be allowed to publish while pending review.', durationMinutes: 30, costCategory: 'free', status: 'published', reviewStatus: 'pending' } })).status).toBe(400);
    expect((await call('PUT', '/admin/postcard-templates/test-postcard', { token: editor.token, body: { name: 'Test Postcard', collection: 'Test', background: '#FFFFFF', accent: '#D45D8C', ink: '#332222', artworkKey: 'postcard-test' } })).status).toBe(200);
    expect((await call('PUT', '/admin/open-when-templates/test-open-when', { token: editor.token, body: { condition: 'Open when testing', title: 'Open when testing', description: 'Template used by tests' } })).status).toBe(200);
    expect((await call('PUT', '/admin/follow-up-prompts/fu-test', { token: editor.token, body: { category: 'curious', text: 'What would you like to ask next?' } })).status).toBe(200);
    const rules = await call('GET', '/admin/recommendation-rules', { token: editor.token });
    expect(rules.body.rules.interestMatch).toBe(6);
    const putRules = await call('PUT', '/admin/recommendation-rules', { token: editor.token, body: { ...rules.body.rules, diversityPenaltyPerRecent: 4 } });
    expect(putRules.body.rules.diversityPenaltyPerRecent).toBe(4);
    const summary = await call('GET', '/admin/content/summary', { token: editor.token });
    expect(summary.body.date_ideas).toBeGreaterThanOrEqual(165);
    expect(summary.body.postcard_templates).toBeGreaterThanOrEqual(16);
    // Admin cannot browse private inboxes or drawings.
    expect((await call('GET', '/admin/inbox', { token: editor.token })).status).toBe(404);
    expect((await call('GET', '/admin/drawings', { token: editor.token })).status).toBe(404);
  });
});

import { describe, expect, it } from 'vitest';
import { call, invite, newSpace, newUser, pair, testEnv } from './helpers';

async function pairUsers(a: { token: string }, b: { token: string }) {
  const coupleId = await newSpace(a);
  const inv = await invite(a);
  const joined = await call('POST', '/invitations/join', { token: b.token, body: { code: inv.code } });
  expect(joined.status).toBe(202);
  const accepted = await call('POST', `/invitations/${inv.id}/accept`, { token: a.token });
  expect(accepted.status).toBe(200);
  return coupleId;
}

async function unlink(user: { token: string }) {
  const res = await call('DELETE', '/couples/current', { token: user.token, body: { confirm: 'UNLINK' } });
  expect(res.status).toBe(204);
}

async function firstLesson(token: string, key = 'foundations-of-a-muslim-marriage') {
  const res = await call('GET', `/academy/courses/${key}`, { token });
  expect(res.status).toBe(200);
  return res.body.course.modules[0].lessons[0].id as string;
}

describe('Phase 10.2 privacy regressions: re-pairing never silently re-shares', () => {
  it('a shared journal entry stays private after unlinking and re-pairing until explicitly shared again', async () => {
    const { a, b } = await pair();
    const c = await newUser('NewSpouse');
    const entry = await call('POST', '/academy/journal', { token: a.token, body: { title: 'Old season', body: 'Shared with the first spouse only.' } });
    expect((await call('PATCH', `/academy/journal/${entry.body.id}`, { token: a.token, body: { visibility: 'shared' } })).status).toBe(200);
    expect((await call('GET', '/academy/journal/shared', { token: b.token })).body.items).toHaveLength(1);

    await unlink(b);
    await pairUsers(a, c);

    // Editing the old entry after re-pairing must not attach it to the new couple.
    const edited = await call('PATCH', `/academy/journal/${entry.body.id}`, { token: a.token, body: { title: 'Still old season' } });
    expect(edited.status).toBe(200);
    expect(edited.body.visibility).toBe('private');
    const newSpouse = await call('GET', '/academy/journal/shared', { token: c.token });
    expect(newSpouse.body.items).toEqual([]);
    expect(JSON.stringify(newSpouse.body)).not.toContain('first spouse only');

    // A fresh explicit share works and is reversible.
    const reshared = await call('PATCH', `/academy/journal/${entry.body.id}`, { token: a.token, body: { visibility: 'shared' } });
    expect(reshared.body.visibility).toBe('shared');
    const visible = await call('GET', '/academy/journal/shared', { token: c.token });
    expect(visible.body.items).toHaveLength(1);
    expect(visible.body.items[0].body).toContain('first spouse only');
  });

  it('a shared worksheet stays private across unlink and re-pair until explicitly shared again', async () => {
    const { a, b } = await pair();
    const c = await newUser('NewSpouse');
    await call('PUT', '/academy/worksheets/shared-values/response', { token: a.token, body: { answers: { values: 'old-couple-values' }, visibility: 'shared' } });
    await unlink(b);
    await pairUsers(a, c);

    const before = await call('GET', '/academy/worksheets', { token: c.token });
    const sheet = before.body.items.find((x: { key: string }) => x.key === 'shared-values');
    expect(sheet.response).toBeNull();
    expect(JSON.stringify(before.body)).not.toContain('old-couple-values');
    expect(before.body.items.every((x: { response: unknown }) => x.response === null)).toBe(true);

    // Owner-side read also reports it private, not shared, after the couple changed.
    const owner = await call('GET', '/academy/worksheets', { token: a.token });
    expect(owner.body.items.find((x: { key: string }) => x.key === 'shared-values').response.visibility).toBe('private');

    await call('PUT', '/academy/worksheets/shared-values/response', { token: a.token, body: { answers: { values: 'new-couple-values' }, visibility: 'shared' } });
    const after = await call('GET', '/academy/worksheets/shared', { token: c.token });
    expect(after.status).toBe(200);
    expect(after.body.items.find((x: { key: string }) => x.key === 'shared-values').answers.values).toBe('new-couple-values');
    // Revoking returns it to invisible immediately.
    await call('PUT', '/academy/worksheets/shared-values/response', { token: a.token, body: { answers: { values: 'new-couple-values' }, visibility: 'private' } });
    expect((await call('GET', '/academy/worksheets/shared', { token: c.token })).body.items).toEqual([]);
  });
});

describe('Phase 10.2 Learn Together state machine', () => {
  it('never fabricates acceptance and enforces roles and revisions', async () => {
    const { a, b } = await pair();
    const lessonId = await firstLesson(a.token);
    const created = await call('POST', '/academy/shared-sessions', { token: a.token, body: { lessonId } });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.id;

    // Host cannot accept on behalf of the guest.
    expect((await call('POST', `/academy/shared-sessions/${id}/action`, { token: a.token, body: { action: 'accept', baseRevision: 1 } })).status).toBe(403);
    // Nobody can advance or complete before the guest accepts.
    expect((await call('POST', `/academy/shared-sessions/${id}/action`, { token: a.token, body: { action: 'advance', baseRevision: 1, currentBlock: 1 } })).status).toBe(409);
    expect((await call('POST', `/academy/shared-sessions/${id}/action`, { token: b.token, body: { action: 'complete', baseRevision: 1 } })).status).toBe(409);

    // Mutations require a baseRevision.
    expect((await call('POST', `/academy/shared-sessions/${id}/action`, { token: b.token, body: { action: 'accept' } })).status).toBe(400);

    const accepted = await call('POST', `/academy/shared-sessions/${id}/action`, { token: b.token, body: { action: 'accept', baseRevision: 1 } });
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe('active');
    expect(accepted.body.revision).toBe(2);
    expect(accepted.body.participants.every((p: { joined: boolean }) => p.joined)).toBe(true);

    // Duplicate accept is idempotent and does not bump the revision.
    const duplicate = await call('POST', `/academy/shared-sessions/${id}/action`, { token: b.token, body: { action: 'accept', baseRevision: 2 } });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.revision).toBe(2);

    const advanced = await call('POST', `/academy/shared-sessions/${id}/action`, { token: a.token, body: { action: 'advance', baseRevision: 2, currentBlock: 3 } });
    expect(advanced.status).toBe(200);
    expect(advanced.body.currentBlock).toBe(3);
    expect(advanced.body.revision).toBe(3);
    // Stale revision after advance is rejected.
    expect((await call('POST', `/academy/shared-sessions/${id}/action`, { token: b.token, body: { action: 'complete', baseRevision: 2 } })).status).toBe(409);
    // Completing without a baseRevision is rejected.
    expect((await call('POST', `/academy/shared-sessions/${id}/action`, { token: b.token, body: { action: 'complete' } })).status).toBe(400);
    const done = await call('POST', `/academy/shared-sessions/${id}/action`, { token: b.token, body: { action: 'complete', baseRevision: 3, sharedTakeaway: 'Gentle arrival.' } });
    expect(done.status).toBe(200);
    expect(done.body.status).toBe('completed');
    // Actions after completion are refused.
    expect((await call('POST', `/academy/shared-sessions/${id}/action`, { token: a.token, body: { action: 'resume', baseRevision: 4 } })).status).toBe(409);
  });

  it('leaving ends the shared session gracefully and expiry is enforced', async () => {
    const { a, b } = await pair();
    const lessonId = await firstLesson(a.token);
    const first = await call('POST', '/academy/shared-sessions', { token: a.token, body: { lessonId } });
    const accept = await call('POST', `/academy/shared-sessions/${first.body.id}/action`, { token: b.token, body: { action: 'accept', baseRevision: 1 } });
    const left = await call('POST', `/academy/shared-sessions/${first.body.id}/action`, { token: b.token, body: { action: 'leave', baseRevision: accept.body.revision } });
    expect(left.status).toBe(200);
    expect(left.body.status).toBe('cancelled');
    expect(left.body.participants.some((p: { joined: boolean }) => p.joined)).toBe(false);
    expect((await call('POST', `/academy/shared-sessions/${first.body.id}/action`, { token: a.token, body: { action: 'advance', baseRevision: left.body.revision, currentBlock: 1 } })).status).toBe(409);

    const second = await call('POST', '/academy/shared-sessions', { token: a.token, body: { lessonId } });
    await testEnv.DB.prepare('UPDATE academy_shared_sessions SET expires_at=? WHERE id=?').bind(Date.now() - 1000, second.body.id).run();
    const view = await call('GET', `/academy/shared-sessions/${second.body.id}`, { token: a.token });
    expect(view.status).toBe(200);
    expect(view.body.expired).toBe(true);
    expect((await call('POST', `/academy/shared-sessions/${second.body.id}/action`, { token: b.token, body: { action: 'accept', baseRevision: 1 } })).status).toBe(410);
  });
});

describe('Phase 10.2 story checkpoint integrity', () => {
  it('derives checkpoints by replaying choices and rejects forged finishes', async () => {
    const { a, b } = await pair();
    const forged = await call('PUT', '/academy/stories/the-unspoken-expectation/progress', {
      token: a.token,
      body: { nodeId: 'end', variables: {}, history: ['end'], completedChapters: ['ch1', 'ch2'], takenChoices: ['assume'], finished: true },
    });
    expect(forged.status).toBe(422);

    const partial = await call('PUT', '/academy/stories/the-unspoken-expectation/progress', {
      token: a.token,
      body: { nodeId: 'b-assume', variables: { forged: true }, history: [], completedChapters: ['ch2'], takenChoices: ['assume'], finished: false },
    });
    expect(partial.status, JSON.stringify(partial.body)).toBe(200);
    expect(partial.body.finished).toBe(false);
    const detail = await call('GET', '/academy/stories/the-unspoken-expectation', { token: a.token });
    expect(detail.body.story.progress.nodeId).toBe('b-assume');
    expect(detail.body.story.progress.variables).toEqual({ assumed: true });
    expect(detail.body.story.progress.history).toEqual(['s1', 'd1', 'dec1', 'b-assume']);
    expect(detail.body.story.progress.completedChapters).toEqual([]);

    const complete = await call('PUT', '/academy/stories/the-unspoken-expectation/progress', {
      token: a.token,
      body: { nodeId: 'end', variables: {}, history: [], completedChapters: [], takenChoices: ['ask', 'assign'], finished: true },
    });
    expect(complete.status).toBe(200);
    expect(complete.body.finished).toBe(true);
    const finished = await call('GET', '/academy/stories/the-unspoken-expectation', { token: a.token });
    expect(finished.body.story.progress.completedChapters).toEqual(['ch1', 'ch2']);
    expect(finished.body.story.progress.variables).toEqual({ assumed: false, mapped: true });
    expect((await call('GET', '/academy/stories/the-unspoken-expectation', { token: b.token })).body.story.progress).toBeNull();

    // Starting node with extra choices is invalid.
    expect((await call('PUT', '/academy/stories/the-unspoken-expectation/progress', {
      token: a.token, body: { nodeId: 's1', variables: {}, history: ['s1'], completedChapters: [], takenChoices: ['ask'], finished: false },
    })).status).toBe(422);
  });
});

describe('Phase 10.2 Our Shared Vision Workshop', () => {
  const response = (token: string, runId: string, stepKey: string, body: string, visibility: 'private' | 'shared') =>
    call('PUT', `/academy/workshops/runs/${runId}/responses/${stepKey}`, { token, body: { body, visibility } });

  it('lists only published workshops and requires a couple space to start', async () => {
    const solo = await newUser();
    const list = await call('GET', '/academy/workshops', { token: solo.token });
    expect(list.status).toBe(200);
    expect(list.body.items.map((w: { key: string }) => w.key)).toEqual(['our-shared-vision']);
    expect(list.body.notice).toContain('not counselling');
    const detail = await call('GET', '/academy/workshops/our-shared-vision', { token: solo.token });
    expect(detail.body.workshop.steps.length).toBeGreaterThan(5);
    expect((await call('GET', '/academy/workshops/money-conversation-reset', { token: solo.token })).status).toBe(404);
    expect((await call('POST', '/academy/workshops/our-shared-vision/start', { token: solo.token })).status).toBe(403);
  });

  it('keeps private preparation private, synchronizes explicit shares, and supports completion', async () => {
    const { a, b } = await pair();
    const stranger = await newUser();
    const started = await call('POST', '/academy/workshops/our-shared-vision/start', { token: a.token, body: {} });
    expect(started.status).toBe(201);
    const run = started.body;
    expect(run.status).toBe('invited');
    expect(run.participants.find((p: { role: string }) => p.role === 'guest').joined).toBe(false);
    // Second open run is refused.
    expect((await call('POST', '/academy/workshops/our-shared-vision/start', { token: a.token, body: {} })).status).toBe(409);

    // Host cannot accept on behalf of spouse; revision required.
    expect((await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: a.token, body: { action: 'accept', baseRevision: 1 } })).status).toBe(403);
    expect((await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: b.token, body: { action: 'accept' } })).status).toBe(400);
    const accepted = await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: b.token, body: { action: 'accept', baseRevision: 1 } });
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe('active');
    expect(accepted.body.revision).toBe(2);

    // Private prep cannot be shared and stays invisible to spouse.
    expect((await response(a.token, run.id, 'my-values', 'private values text', 'shared')).status).toBe(422);
    expect((await response(a.token, run.id, 'my-values', 'private values text', 'private')).status).toBe(200);
    const bView = await call('GET', `/academy/workshops/runs/${run.id}`, { token: b.token });
    expect(JSON.stringify(bView.body)).not.toContain('private values text');

    // Explicit share is visible; unsharing revokes immediately.
    expect((await response(a.token, run.id, 'one-value-shared', 'shared value: gentleness', 'shared')).status).toBe(200);
    const bShared = await call('GET', `/academy/workshops/runs/${run.id}`, { token: b.token });
    expect(bShared.body.partnerShared.some((r: { stepKey: string; body: string }) => r.stepKey === 'one-value-shared' && r.body.includes('gentleness'))).toBe(true);
    expect(bShared.body.ownResponses).toEqual([]);
    expect(JSON.stringify(bShared.body)).not.toContain('private values text');

    // Partner's own private prep never appears for the host.
    await response(b.token, run.id, 'home-picture', 'spouse private home notes', 'private');
    const aView = await call('GET', `/academy/workshops/runs/${run.id}`, { token: a.token });
    expect(JSON.stringify(aView.body)).not.toContain('spouse private home notes');
    expect(aView.body.ownResponses.find((r: { stepKey: string }) => r.stepKey === 'one-value-shared').body).toContain('gentleness');

    expect((await response(a.token, run.id, 'one-value-shared', 'shared value: gentleness', 'private')).status).toBe(200);
    expect((await call('GET', `/academy/workshops/runs/${run.id}`, { token: b.token })).body.partnerShared).toEqual([]);

    // Revisions gate shared advancement; stale revisions conflict.
    const advanced = await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: a.token, body: { action: 'advance', baseRevision: 2 } });
    expect(advanced.status).toBe(200);
    expect(advanced.body.currentStep).toBe(1);
    expect(advanced.body.revision).toBe(3);
    expect((await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: b.token, body: { action: 'advance', baseRevision: 2 } })).status).toBe(409);

    const paused = await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: b.token, body: { action: 'pause', baseRevision: 3 } });
    expect(paused.body.status).toBe('paused');
    const resumed = await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: a.token, body: { action: 'resume', baseRevision: 4 } });
    expect(resumed.body.status).toBe('active');

    // Completion is per participant; run completes only when both sides finish.
    const bDone = await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: b.token, body: { action: 'complete', baseRevision: 5 } });
    expect(bDone.body.status).toBe('active');
    expect(bDone.body.myCompleted).toBe(true);
    expect(bDone.body.partnerCompleted).toBe(false);
    const aDone = await call('POST', `/academy/workshops/runs/${run.id}/action`, { token: a.token, body: { action: 'complete', baseRevision: 6 } });
    expect(aDone.body.status).toBe('completed');
    expect(aDone.body.participants.every((p: { completed: boolean }) => p.completed)).toBe(true);

    // Stranger cannot read or mutate the run.
    expect((await call('GET', `/academy/workshops/runs/${run.id}`, { token: stranger.token })).status).toBe(404);
  });

  it('isolates another couple, supports leaving, and cancels runs on unlink', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const started = await call('POST', '/academy/workshops/our-shared-vision/start', { token: a.token, body: {} });
    const runId = started.body.id;
    expect((await call('GET', `/academy/workshops/runs/${runId}`, { token: other.a.token })).status).toBe(404);
    expect((await call('POST', `/academy/workshops/runs/${runId}/action`, { token: other.a.token, body: { action: 'accept', baseRevision: 1 } })).status).toBe(404);

    const accept = await call('POST', `/academy/workshops/runs/${runId}/action`, { token: b.token, body: { action: 'accept', baseRevision: 1 } });
    const leave = await call('POST', `/academy/workshops/runs/${runId}/action`, { token: b.token, body: { action: 'leave', baseRevision: accept.body.revision } });
    expect(leave.status).toBe(200);
    expect(leave.body.status).toBe('cancelled');
    expect(leave.body.participants.find((p: { role: string }) => p.role === 'guest').joined).toBe(false);

    const second = await call('POST', '/academy/workshops/our-shared-vision/start', { token: a.token, body: {} });
    await unlink(b);
    const row = await testEnv.DB.prepare('SELECT status FROM academy_workshop_runs WHERE id=?').bind(second.body.id).first<{ status: string }>();
    expect(row?.status).toBe('cancelled');
    expect((await call('GET', `/academy/workshops/runs/${second.body.id}`, { token: a.token })).status).not.toBe(200);
  });
});

describe('Phase 10.2 downloads and onboarding preferences', () => {
  it('validates download registrations against published content', async () => {
    const u = await newUser();
    const lessonId = await firstLesson(u.token);
    expect((await call('POST', '/academy/downloads', { token: u.token, body: { contentType: 'lesson', contentId: lessonId } })).status).toBe(201);
    expect((await call('POST', '/academy/downloads', { token: u.token, body: { contentType: 'lesson', contentId: 'not-a-real-lesson' } })).status).toBe(422);
    expect((await call('POST', '/academy/downloads', { token: u.token, body: { contentType: 'course', contentId: lessonId } })).status).toBe(422);
    expect((await call('POST', '/academy/downloads', { token: u.token, body: { contentType: 'course', contentId: 'foundations-of-a-muslim-marriage' } })).status).toBe(201);
  });

  it('persists optional onboarding schedule and learning mode preferences', async () => {
    const u = await newUser();
    const before = await call('GET', '/academy/preferences', { token: u.token });
    expect(before.body.preferredSchedule).toBe('any');
    expect(before.body.preferredMode).toBe('either');
    const saved = await call('PUT', '/academy/preferences', { token: u.token, body: {
      interests: ['communication'], lifeStage: 'newlywed', preferredMinutes: 10,
      preferredFormats: ['lessons', 'practice'], preferredSchedule: 'evening', preferredMode: 'shared', dailyCategories: ['communication'],
      personalizationEnabled: true,
    } });
    expect(saved.status).toBe(200);
    expect(saved.body.preferredSchedule).toBe('evening');
    expect(saved.body.preferredMode).toBe('shared');
    const reset = await call('PUT', '/academy/preferences', { token: u.token, body: { resetPersonalization: true } });
    expect(reset.body.preferredSchedule).toBe('any');
    expect(reset.body.preferredMode).toBe('either');
    expect((await call('PUT', '/academy/preferences', { token: u.token, body: { preferredSchedule: 'midnight' } })).status).toBe(400);
  });
});

describe('Phase 10.3 complete curriculum verification', () => {
  it('every published course, module, lesson, knowledge check and draft gate works end-to-end', async () => {
    const u = await newUser();
    const paths = await call('GET', '/academy/paths', { token: u.token });
    expect(paths.body.items).toHaveLength(20);
    for (const path of paths.body.items) {
      if (path.status === 'published') expect(path.courseCount, path.key).toBeGreaterThanOrEqual(1);
      else expect(path.courseCount, path.key).toBe(0);
    }
    const courses = await call('GET', '/academy/courses', { token: u.token });
    expect(courses.body.items).toHaveLength(15);
    let lessonTotal = 0;
    for (const course of courses.body.items) {
      const detail = await call('GET', `/academy/courses/${course.id}`, { token: u.token });
      expect(detail.status, course.id).toBe(200);
      const lessons = detail.body.course.modules.flatMap((m: { lessons: { id: string; title: string; objective: string }[] }) => m.lessons);
      expect(lessons.length, course.id).toBe(course.lessonCount);
      for (const m of detail.body.course.modules) expect(m.lessons.length).toBeGreaterThanOrEqual(3);
      for (const lesson of lessons) {
        lessonTotal += 1;
        expect(lesson.title.length).toBeGreaterThan(2);
        expect(lesson.objective.length).toBeGreaterThan(8);
        const l = await call('GET', `/academy/lessons/${lesson.id}`, { token: u.token });
        expect(l.status, lesson.id).toBe(200);
        expect(l.body.lesson.blocks.length).toBeGreaterThan(6);
        expect(l.body.lesson.blocks.some((b: { kind: string }) => b.kind === 'multiple_choice')).toBe(true);
        expect(l.body.lesson.blocks.some((b: { kind: string }) => b.kind === 'true_false')).toBe(true);
        expect(l.body.lesson.blocks.some((b: { kind: string }) => b.kind === 'reflection_private')).toBe(true);
        expect(l.body.lesson.blocks.some((b: { kind: string }) => b.kind === 'practical_activity')).toBe(true);
        expect(l.body.lesson.sources.length).toBeGreaterThan(0);
      }
      // Enrollment and knowledge-check grading work for every published course.
      expect((await call('POST', `/academy/courses/${course.id}/enroll`, { token: u.token, body: {} })).status).toBe(201);
      const first = lessons[0]!;
      const firstDetail = await call('GET', `/academy/lessons/${first.id}`, { token: u.token });
      const mcq = firstDetail.body.lesson.blocks.find((b: { kind: string }) => b.kind === 'multiple_choice');
      const tf = firstDetail.body.lesson.blocks.find((b: { kind: string }) => b.kind === 'true_false');
      const kind = await call('POST', `/academy/lessons/${first.id}/check`, { token: u.token, body: { answers: [
        { blockId: mcq.id, kind: 'multiple_choice', selectedIndex: mcq.answerIndex },
        { blockId: tf.id, kind: 'true_false', value: tf.answer },
      ] } });
      expect(kind.status, first.id).toBe(200);
      expect(kind.body.results.every((r: { correct: boolean }) => r.correct)).toBe(true);
    }
    expect(lessonTotal).toBe(130);
    // Materials are servable through their endpoints.
    expect((await call('GET', '/academy/scenarios', { token: u.token })).body.items).toHaveLength(26);
    expect((await call('GET', '/academy/worksheets', { token: u.token })).body.items).toHaveLength(23);
    const programs = await call('GET', '/academy/programs', { token: u.token });
    expect(programs.body.items).toHaveLength(18);
    expect(programs.body.items.filter((p: { status: string }) => p.status === 'published')).toHaveLength(13);
    expect((await call('GET', '/academy/library', { token: u.token })).body.lessons).toHaveLength(130);
    const daily = await call('GET', '/academy/daily', { token: u.token });
    expect(daily.body.lesson.title).toBeTruthy();
    const draftCourses = await newUser();
    expect((await call('GET', '/academy/courses/islamic-rights-and-responsibilities', { token: draftCourses.token })).status).toBe(404);
  });
});

describe('Phase 10.2 Academy Studio story creation and coverage', () => {
  const makeAdmin = async (userId: string) => {
    await testEnv.DB.prepare("INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,'owner',1)").bind(userId).run();
  };

  it('creates a draft story, validates coverage, requires review, publishes, and never exposes private rows', async () => {
    const admin = await newUser('Admin');
    await makeAdmin(admin.id);
    const learner = await newUser();
    await call('POST', '/academy/journal', { token: learner.token, body: { body: 'admin-story-privacy-secret' } });

    const source = await call('GET', '/academy/stories/the-unspoken-expectation', { token: learner.token });
    const s = source.body.story;
    const def = {
      key: 'admin-mastery-story', kind: 'story', title: 'Admin Mastery Story', synopsis: 'A short authored test story.',
      objectives: ['Validate and publish safely'], durationMinutes: 5, coverKey: 'academy/story/admin-mastery-story',
      environmentKey: s.environmentKey, characterKeys: s.characterKeys,
      chapters: s.chapters, nodes: s.nodes.map((n: { id: string; choices?: { id: string; nextNodeId: string | null }[] }) => ({
        ...n, ...(n.choices ? { choices: n.choices.map((c) => ({ ...c, nextNodeId: c.nextNodeId })) } : {}),
      })),
      startNodeId: s.startNodeId, sourceIds: s.sourceIds, skillKeys: s.skillKeys,
      status: 'draft', reviewStatus: 'draft',
    };
    const broken = structuredClone(def);
    (broken.nodes.find((n: { id: string }) => n.id === 'dec1') as { choices: { nextNodeId: string }[] }).choices[0]!.nextNodeId = 'missing-target';
    expect((await call('POST', '/admin/academy/stories', { token: admin.token, body: { definition: broken } })).status).toBe(422);

    const created = await call('POST', '/admin/academy/stories', { token: admin.token, body: { definition: def } });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.status).toBe('draft');

    const detail = await call('GET', '/admin/academy/stories/admin-mastery-story', { token: admin.token });
    expect(detail.status).toBe(200);
    expect(detail.body.coverage.valid).toBe(true);
    expect(detail.body.coverage.reachableChoices).toBe(detail.body.coverage.totalChoices);
    expect(JSON.stringify(detail.body)).not.toContain('admin-story-privacy-secret');

    const list = await call('GET', '/admin/academy/stories', { token: admin.token });
    expect(list.body.items.some((x: { key: string }) => x.key === 'admin-mastery-story')).toBe(true);
    expect(JSON.stringify(list.body)).not.toContain('admin-story-privacy-secret');

    expect((await call('POST', '/admin/academy/stories/admin-mastery-story/publish', { token: admin.token })).status).toBe(422);
    expect((await call('POST', '/admin/academy/stories/admin-mastery-story/review', { token: admin.token, body: { reviewType: 'editorial', status: 'approved', note: 'Checked.' } })).status).toBe(200);
    const published = await call('POST', '/admin/academy/stories/admin-mastery-story/publish', { token: admin.token });
    expect(published.status).toBe(200);
    expect((await call('GET', '/academy/stories/admin-mastery-story', { token: learner.token })).status).toBe(200);
    // Non-admin cannot use the new endpoints.
    expect((await call('GET', '/admin/academy/stories', { token: learner.token })).status).toBe(403);
  });

  it('exposes the catalog validation report to admins only', async () => {
    const admin = await newUser('Admin');
    await makeAdmin(admin.id);
    const learner = await newUser();
    const report = await call('GET', '/admin/academy/content-validation', { token: admin.token });
    expect(report.status).toBe(200);
    expect(report.body.valid).toBe(true);
    expect(report.body.counts.courses).toBe(20);
    expect(report.body.counts.publishedCourses).toBe(15);
    expect(report.body.counts.draftCourses).toBe(5);
    expect(report.body.counts.lessons).toBe(130);
    expect(report.body.counts.authoredLessons).toBe(170);
    expect(report.body.counts.scenarios).toBe(26);
    expect(report.body.counts.dailyLessons).toBe(40);
    expect(report.body.counts.programs).toBe(18);
    expect(report.body.counts.worksheets).toBe(23);
    expect(report.body.counts.workshops).toBe(2);
    expect((await call('GET', '/admin/academy/content-validation', { token: learner.token })).status).toBe(403);
  });

  it('returns a real enrollment id so enrolled programs open directly', async () => {
    const u = await newUser();
    const before = await call('GET', '/academy/programs', { token: u.token });
    expect(before.body.items.find((p: { key: string }) => p.key === '14-days-conversations').enrollmentId).toBeNull();
    const enrolled = await call('POST', '/academy/programs/14-days-conversations/enroll', { token: u.token, body: {} });
    expect(enrolled.status).toBe(201);
    const after = await call('GET', '/academy/programs', { token: u.token });
    expect(after.body.items.find((p: { key: string }) => p.key === '14-days-conversations').enrollmentId).toBe(enrolled.body.id);
  });

  it('validates workshop definitions in Studio', async () => {
    const admin = await newUser('Admin');
    await makeAdmin(admin.id);
    const list = await call('GET', '/admin/academy/workshops', { token: admin.token });
    expect(list.status).toBe(200);
    expect(list.body.items.some((w: { key: string }) => w.key === 'our-shared-vision')).toBe(true);
    const valid = await call('POST', '/admin/academy/workshops/validate', { token: admin.token, body: { definition: list.body.items.find((w: { key: string }) => w.key === 'our-shared-vision') } });
    expect(valid.status).toBe(200);
    expect(valid.body.valid).toBe(true);
  });
});

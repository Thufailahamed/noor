import { describe, expect, it } from 'vitest';
import { call, newUser, pair, testEnv } from './helpers';

const COURSE = 'foundations-of-a-muslim-marriage';
async function courseLessons(token: string, key = COURSE) {
  const res = await call('GET', `/academy/courses/${key}`, { token });
  expect(res.status).toBe(200);
  return res.body.course.modules.flatMap((m: { lessons: { id: string }[] }) => m.lessons) as { id: string }[];
}
async function lessonDetail(token: string, id: string) {
  const res = await call('GET', `/academy/lessons/${id}`, { token });
  expect(res.status).toBe(200);
  return res.body.lesson;
}
const makeAdmin = async (userId: string) => {
  await testEnv.DB.prepare("INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,'owner',1)").bind(userId).run();
};

describe('Academy catalog and dashboard', () => {
  it('lists 20 authored paths and 15 published courses with 130 lessons; review-gated drafts stay hidden', async () => {
    const u = await newUser();
    const paths = await call('GET', '/academy/paths', { token: u.token });
    expect(paths.status).toBe(200);
    expect(paths.body.items).toHaveLength(20);
    const safety = paths.body.items.find((p: { key: string }) => p.key === 'safety');
    expect(safety.status).toBe('draft');
    expect(safety.courseCount).toBe(0);
    expect(paths.body.items.filter((p: { status: string }) => p.status === 'published')).toHaveLength(15);
    const preparing = paths.body.items.find((p: { key: string }) => p.key === 'preparing');
    expect(preparing.status).toBe('published');
    expect(preparing.courseCount).toBe(1);

    const courses = await call('GET', '/academy/courses', { token: u.token });
    expect(courses.body.items).toHaveLength(15);
    const totalLessons = courses.body.items.reduce((sum: number, c: { lessonCount: number }) => sum + c.lessonCount, 0);
    expect(totalLessons).toBe(130);
    expect(courses.body.items.filter((c: { lessonCount: number }) => c.lessonCount === 10)).toHaveLength(5);
    expect(courses.body.items.filter((c: { lessonCount: number }) => c.lessonCount === 8)).toHaveLength(10);
    // Review-gated sensitive/religious courses are authored in D1 but hidden from learners.
    expect((await call('GET', '/academy/courses/islamic-rights-and-responsibilities', { token: u.token })).status).toBe(404);
    expect((await call('GET', '/academy/courses/marital-intimacy-and-wellbeing', { token: u.token })).status).toBe(404);

    const dash = await call('GET', '/academy', { token: u.token });
    expect(dash.status).toBe(200);
    expect(dash.body.todaysLesson.title).toBeTruthy();
    expect(dash.body.recommendedCourses).toEqual([]);
    expect(dash.body.notice).toContain('not rulings');
  });

  it('unpublished content is not reachable by guessing ids', async () => {
    const u = await newUser();
    expect((await call('GET', '/academy/lessons/lesson-safety-does-not-exist', { token: u.token })).status).toBe(404);
    expect((await call('GET', '/academy/courses/intimacy-wellbeing-course', { token: u.token })).status).toBe(404);
    expect((await call('GET', '/academy/courses/healthy-relationships-and-personal-safety', { token: u.token })).status).toBe(404);
    expect((await call('GET', '/academy/courses', {})).status).toBe(401);
  });
});

describe('Journey 1 — individual learning with private reflection', () => {
  it('enrolls, completes lessons, keeps reflections private from spouse and third users', async () => {
    const { a, b } = await pair();
    const enroll = await call('POST', `/academy/courses/${COURSE}/enroll`, { token: a.token, body: {} });
    expect(enroll.status).toBe(201);

    const lessons = await courseLessons(a.token);
    expect(lessons).toHaveLength(10);
    const first = lessons[0]!.id;
    const detail = await lessonDetail(a.token, first);
    expect(detail.blocks.length).toBeGreaterThan(5);
    expect(detail.sources.length).toBeGreaterThan(0);

    const saved = await call('PUT', `/academy/lessons/${first}/progress`, { token: a.token, body: { saved: true, position: 2, reflection: 'My private reflection about intention.' } });
    expect(saved.status).toBe(200);

    // Spouse sees neither the reflection nor the saved flag on the same lesson.
    const spouseView = await lessonDetail(b.token, first);
    expect(spouseView.reflection).toBeNull();
    expect(spouseView.saved).toBe(false);
    const spouseDash = await call('GET', '/academy', { token: b.token });
    expect(spouseDash.body.savedLessons).toEqual([]);
    expect(JSON.stringify(spouseDash.body)).not.toContain('My private reflection');

    // An unrelated third user cannot read the owner's progress either.
    const third = await newUser('Third');
    expect((await lessonDetail(third.token, first)).reflection).toBeNull();

    // Owner still sees their own reflection (resume across devices = same account).
    expect((await lessonDetail(a.token, first)).reflection).toContain('private reflection');

    const done = await call('PUT', `/academy/lessons/${first}/progress`, { token: a.token, body: { completed: true } });
    expect(done.body.completedAt).toBeTruthy();
  });

  it('knowledge checks grade lesson ideas only and explain answers', async () => {
    const u = await newUser();
    const lessons = await courseLessons(u.token);
    const detail = await lessonDetail(u.token, lessons[0]!.id);
    const mcq = detail.blocks.find((b: { kind: string }) => b.kind === 'multiple_choice');
    const tf = detail.blocks.find((b: { kind: string }) => b.kind === 'true_false');
    const res = await call('POST', `/academy/lessons/${lessons[0]!.id}/check`, {
      token: u.token,
      body: { answers: [
        { blockId: mcq.id, kind: 'multiple_choice', selectedIndex: mcq.answerIndex },
        { blockId: tf.id, kind: 'true_false', value: !tf.answer },
      ] },
    });
    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.results.map((r: { blockId: string }) => [r.blockId, r]));
    expect(byId[mcq.id].correct).toBe(true);
    expect(byId[tf.id].correct).toBe(false);
    expect(byId[tf.id].explanation.length).toBeGreaterThan(5);
    expect(res.body.notice).toContain('never score your marriage');
  });
});

describe('Journey 10 — assessment and certificate', () => {
  it('refuses early certificates, then issues exactly one after completion', async () => {
    const u = await newUser();
    expect((await call('POST', `/academy/courses/${COURSE}/certificate`, { token: u.token, body: {} })).status).toBe(403);

    const lessons = await courseLessons(u.token);
    const answers: Record<string, number> = {};
    for (const l of lessons) {
      const detail = await lessonDetail(u.token, l.id);
      for (const b of detail.blocks) if (b.kind === 'multiple_choice') answers[b.id] = b.answerIndex;
      await call('PUT', `/academy/lessons/${l.id}/progress`, { token: u.token, body: { completed: true } });
    }
    const assessment = await call('POST', `/academy/courses/${COURSE}/assessment`, { token: u.token, body: { answers } });
    expect(assessment.body.passed).toBe(true);
    expect(assessment.body.percent).toBe(100);

    const cert = await call('POST', `/academy/courses/${COURSE}/certificate`, { token: u.token, body: { participantName: 'Test Learner' } });
    expect(cert.status).toBe(201);
    expect(cert.body.identifier).toMatch(/^NOOR-ACAD-/);
    const again = await call('POST', `/academy/courses/${COURSE}/certificate`, { token: u.token, body: {} });
    expect(again.body.alreadyIssued).toBe(true);

    const other = await newUser();
    expect((await call('GET', `/academy/certificates/${cert.body.id}/export`, { token: other.token })).status).toBe(404);
    const text = await call('GET', `/academy/certificates/${cert.body.id}/export?format=text`, { token: u.token });
    expect(text.body.content).toContain('NOOR-ACAD-');
    expect(text.body.content).toContain('not an accredited qualification');
  });
});

describe('Journey 3 — interactive scenario', () => {
  it('branches with explanations and never presents one universal answer', async () => {
    const u = await newUser();
    const list = await call('GET', '/academy/scenarios', { token: u.token });
    expect(list.body.items).toHaveLength(26);
    const detail = await call('GET', '/academy/scenarios/stressed-homecoming', { token: u.token });
    expect(detail.body.scenario.nodes[0].choices).toHaveLength(2);

    const bad = await call('POST', '/academy/scenarios/stressed-homecoming/respond', { token: u.token, body: { nodeId: 'n1', choiceId: 'nope' } });
    expect(bad.status).toBe(404);

    const step = await call('POST', '/academy/scenarios/stressed-homecoming/respond', { token: u.token, body: { nodeId: 'n1', choiceId: 'a' } });
    expect(step.status).toBe(200);
    expect(step.body.nextNodeId).toBe('n2');
    expect(step.body.explanation.length).toBeGreaterThan(10);
    expect(step.body.perspective).toBeTruthy();
  });
});

describe('Journey 2 — Learn Together', () => {
  it('syncs block position with server revisions and keeps private answers out', async () => {
    const { a, b, coupleId } = await pair();
    const lessons = await courseLessons(a.token);
    const created = await call('POST', '/academy/shared-sessions', { token: a.token, body: { lessonId: lessons[0]!.id } });
    expect(created.status).toBe(201);
    const sessionId = created.body.id;
    expect(created.body.status).toBe('invited');
    expect(JSON.stringify(created.body)).not.toContain('reflection');

    const third = await newUser();
    expect((await call('GET', `/academy/shared-sessions/${sessionId}`, { token: third.token })).status).not.toBe(200);

    const accepted = await call('POST', `/academy/shared-sessions/${sessionId}/action`, { token: b.token, body: { action: 'accept', baseRevision: 1 } });
    expect(accepted.body.status).toBe('active');
    const revision = accepted.body.revision;

    const stale = await call('POST', `/academy/shared-sessions/${sessionId}/action`, { token: b.token, body: { action: 'advance', baseRevision: revision - 1, currentBlock: 3 } });
    expect(stale.status).toBe(409);

    const advanced = await call('POST', `/academy/shared-sessions/${sessionId}/action`, { token: a.token, body: { action: 'advance', baseRevision: revision, currentBlock: 3 } });
    expect(advanced.body.currentBlock).toBe(3);

    const done = await call('POST', `/academy/shared-sessions/${sessionId}/action`, { token: b.token, body: { action: 'complete', baseRevision: advanced.body.revision, sharedTakeaway: 'We will greet each other gently at the door.' } });
    expect(done.body.status).toBe('completed');
    expect(done.body.sharedTakeaway).toContain('gently');
    expect(coupleId).toBeTruthy();
  });
});

describe('Journey 5 — guided program', () => {
  it('enrolls, completes and skips days, pauses and resumes without penalty', async () => {
    const u = await newUser();
    const enroll = await call('POST', '/academy/programs/14-days-conversations/enroll', { token: u.token, body: {} });
    expect(enroll.status).toBe(201);
    const id = enroll.body.id;

    const today = await call('GET', `/academy/programs/enrollments/${id}`, { token: u.token });
    expect(today.body.totalDays).toBe(14);
    expect(today.body.today.kind).toBe('lesson');

    const completed = await call('POST', `/academy/programs/enrollments/${id}/action`, { token: u.token, body: { action: 'complete_day' } });
    expect(completed.body.currentDay).toBe(1);
    expect(completed.body.completedDays).toEqual([0]);

    const skipped = await call('POST', `/academy/programs/enrollments/${id}/action`, { token: u.token, body: { action: 'skip_day' } });
    expect(skipped.body.currentDay).toBe(2);
    expect(skipped.body.skippedDays).toEqual([1]);

    const paused = await call('POST', `/academy/programs/enrollments/${id}/action`, { token: u.token, body: { action: 'pause' } });
    expect(paused.body.status).toBe('paused');
    expect(paused.body.currentDay).toBe(2);
    const resumed = await call('POST', `/academy/programs/enrollments/${id}/action`, { token: u.token, body: { action: 'resume' } });
    expect(resumed.body.status).toBe('active');

    const other = await newUser();
    expect((await call('GET', `/academy/programs/enrollments/${id}`, { token: other.token })).status).toBe(404);
  });
});

describe('Journal privacy (Journey 8 pattern)', () => {
  it('keeps entries private until the owner explicitly shares one', async () => {
    const { a, b } = await pair();
    const created = await call('POST', '/academy/journal', { token: a.token, body: { title: 'Evening note', body: 'A thought only I should see.' } });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const spouseList = await call('GET', '/academy/journal', { token: b.token });
    expect(JSON.stringify(spouseList.body)).not.toContain('A thought only I should see.');
    const sharedBefore = await call('GET', '/academy/journal/shared', { token: b.token });
    expect(sharedBefore.body.items).toEqual([]);

    // Spouse cannot edit or delete the owner's entry.
    expect((await call('PATCH', `/academy/journal/${id}`, { token: b.token, body: { body: 'tamper' } })).status).toBe(404);
    expect((await call('DELETE', `/academy/journal/${id}`, { token: b.token })).status).toBe(404);

    const shared = await call('PATCH', `/academy/journal/${id}`, { token: a.token, body: { visibility: 'shared' } });
    expect(shared.body.visibility).toBe('shared');
    const sharedAfter = await call('GET', '/academy/journal/shared', { token: b.token });
    expect(sharedAfter.body.items).toHaveLength(1);
    expect(sharedAfter.body.items[0].body).toContain('A thought only I should see.');

    const unshared = await call('PATCH', `/academy/journal/${id}`, { token: a.token, body: { visibility: 'private' } });
    expect(unshared.body.visibility).toBe('private');
    expect((await call('GET', '/academy/journal/shared', { token: b.token })).body.items).toEqual([]);

    const exportRes = await call('GET', '/academy/journal/export?format=text', { token: a.token });
    expect(exportRes.body.content).toContain('A thought only I should see.');
  });

  it('safety resources are private and excluded from analytics events', async () => {
    const u = await newUser();
    const before = (await testEnv.DB.prepare("SELECT COUNT(*) AS n FROM product_events WHERE name='academy_safety_resources_viewed'").first<{ n: number }>())?.n ?? 0;
    const res = await call('GET', '/academy/safety-resources', { token: u.token });
    expect(res.status).toBe(200);
    expect(res.body.resources.length).toBeGreaterThan(3);
    expect(res.body.notice).toContain('does not notify your spouse');
    const after = (await testEnv.DB.prepare("SELECT COUNT(*) AS n FROM product_events WHERE name='academy_safety_resources_viewed'").first<{ n: number }>())?.n ?? 0;
    expect(after).toBe(before);
  });
});

describe('Preferences, recommendations, search, worksheets, downloads', () => {
  it('deterministic recommendations follow explicit interests only', async () => {
    const u = await newUser();
    const put = await call('PUT', '/academy/preferences', { token: u.token, body: { interests: ['financial-harmony'], lifeStage: 'newlywed', dailyCategories: ['financial-harmony'] } });
    expect(put.status).toBe(200);
    const dash = await call('GET', '/academy', { token: u.token });
    expect(dash.body.recommendedCourses.some((c: { id: string }) => c.id === 'financial-harmony')).toBe(true);
    expect(dash.body.todaysLesson.category).toBe('financial-harmony');

    await call('PUT', '/academy/preferences', { token: u.token, body: { personalizationEnabled: false } });
    const off = await call('GET', '/academy', { token: u.token });
    expect(off.body.recommendedCourses).toEqual([]);

    await call('PUT', '/academy/preferences', { token: u.token, body: { resetPersonalization: true } });
    const reset = await call('GET', '/academy/preferences', { token: u.token });
    expect(reset.body.interests).toEqual([]);
    expect(reset.body.lifeStage).toBeNull();
  });

  it('search finds published lessons and never private journal content', async () => {
    const u = await newUser();
    await call('POST', '/academy/journal', { token: u.token, body: { body: 'uniquewordletabbanana in my journal' } });
    const found = await call('GET', '/academy/search?q=compassion', { token: u.token });
    expect(found.body.courses.length).toBeGreaterThan(0);
    const journalSearch = await call('GET', '/academy/search?q=uniquewordletabbanana', { token: u.token });
    expect(JSON.stringify(journalSearch.body)).not.toContain('uniquewordletabbanana');
  });

  it('worksheets save privately; downloads register metadata', async () => {
    const { a, b } = await pair();
    const list = await call('GET', '/academy/worksheets', { token: a.token });
    expect(list.body.items).toHaveLength(23);

    const save = await call('PUT', '/academy/worksheets/shared-values/response', { token: a.token, body: { answers: { values: 'mercy, honesty' }, visibility: 'private' } });
    expect(save.status).toBe(200);
    const spouseSheets = await call('GET', '/academy/worksheets', { token: b.token });
    const sheet = spouseSheets.body.items.find((s: { key: string }) => s.key === 'shared-values');
    expect(sheet.response).toBeNull();

    const dl = await call('POST', '/academy/downloads', { token: a.token, body: { contentType: 'lesson', contentId: 'lesson-foundations-of-a-muslim-marriage-purpose-of-marriage', version: 1 } });
    expect(dl.status).toBe(201);
    const downloads = await call('GET', '/academy/downloads', { token: a.token });
    expect(downloads.body.items).toHaveLength(1);
  });
});

describe('Academy Studio admin gate (Journey 7 pattern)', () => {
  it('blocks publication without review, allows it after approval, and never exposes private rows', async () => {
    const admin = await newUser('Admin');
    await makeAdmin(admin.id);
    const u = await newUser();
    await call('POST', '/academy/journal', { token: u.token, body: { body: 'admin must never see this journal text' } });

    const overview = await call('GET', '/admin/academy/overview', { token: admin.token });
    expect(overview.status).toBe(200);
    expect(overview.body.lessons.published).toBe(130);
    expect(overview.body.lessons.draft).toBe(40);
    expect(JSON.stringify(overview.body)).not.toContain('admin must never see');

    const blocks = [
      { id: 'r1', kind: 'illustrated_reading', title: 'Draft lesson', body: 'Some original teaching text for this draft lesson.', illustrationKey: 'academy/draft/x', altText: 'Illustration for draft lesson' },
      { id: 'm1', kind: 'multiple_choice', prompt: 'Question?', options: ['A', 'B'], answerIndex: 0, explanation: 'Because A.' },
      { id: 's1', kind: 'summary', title: 'Remember', points: ['One point'] },
    ];
    const created = await call('POST', '/admin/academy/lessons', { token: admin.token, body: { courseId: COURSE, slug: 'admin-draft-lesson', title: 'Admin Draft Lesson', blocks, sourceIds: ['src-original-editorial'] } });
    expect(created.status).toBe(201);
    const lessonId = created.body.id;

    // Not visible to learners while draft.
    expect((await call('GET', `/academy/lessons/${lessonId}`, { token: u.token })).status).toBe(404);

    const blocked = await call('POST', `/admin/academy/lessons/${lessonId}/publish`, { token: admin.token });
    expect(blocked.status).toBe(422);

    const reviewed = await call('POST', `/admin/academy/lessons/${lessonId}/review`, { token: admin.token, body: { reviewType: 'editorial', status: 'approved', note: 'Checked.' } });
    expect(reviewed.status).toBe(200);

    const published = await call('POST', `/admin/academy/lessons/${lessonId}/publish`, { token: admin.token });
    expect(published.status).toBe(200);
    expect((await call('GET', `/academy/lessons/${lessonId}`, { token: u.token })).status).toBe(200);

    // Invalid blocks are rejected at creation.
    const invalid = await call('POST', '/admin/academy/lessons', { token: admin.token, body: { courseId: COURSE, slug: 'admin-bad-lesson', title: 'Bad', blocks: [{ id: 'x', kind: 'multiple_choice', prompt: 'q', options: ['only'], answerIndex: 9, explanation: '' }] } });
    expect(invalid.status).toBe(422);

    // Non-admin cannot use the studio.
    expect((await call('GET', '/admin/academy/overview', { token: u.token })).status).toBe(403);
  });
});

describe('Unlinking ends shared learning', () => {
  it('cancels shared sessions when the couple unlinks', async () => {
    const { a, b } = await pair();
    const lessons = await courseLessons(a.token);
    const created = await call('POST', '/academy/shared-sessions', { token: a.token, body: { lessonId: lessons[0]!.id } });
    await call('POST', `/academy/shared-sessions/${created.body.id}/action`, { token: b.token, body: { action: 'accept', baseRevision: 1 } });

    expect((await call('DELETE', '/couples/current', { token: b.token, body: { confirm: 'UNLINK' } })).status).toBe(204);
    const row = await testEnv.DB.prepare('SELECT status FROM academy_shared_sessions WHERE id=?').bind(created.body.id).first<{ status: string }>();
    expect(row?.status).toBe('cancelled');
    expect((await call('GET', `/academy/shared-sessions/${created.body.id}`, { token: a.token })).status).not.toBe(200);
  });
});

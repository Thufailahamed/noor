import { describe, expect, it } from 'vitest';
import { call, newUser, pair, testEnv } from './helpers';

const configure = (token: string, body: Record<string, unknown>) =>
  call('POST', '/widgets/configurations', { token, body: { platform: 'ios', size: 'systemMedium', themeKey: 'azure-blue', ...body } });
const credential = async (token: string, platform: 'ios' | 'android' = 'ios') =>
  (await call('POST', '/widgets/credentials', { token, body: { platform } })).body.token as string;
const widget = (cred: string) => ({ headers: { authorization: `Widget ${cred}` } });
const snapshots = async (auth: { token?: string; headers?: Record<string, string> }) => call('GET', '/widgets/snapshots', auth);
const key = () => crypto.randomUUID().replaceAll('-', '');
const action = (configurationId: string, kind: string, ref: string, extra: Record<string, unknown> = {}) =>
  ({ kind, configurationId, ref, idempotencyKey: key(), createdAt: Date.now(), ...extra });

async function adoptPet(a: { token: string }, b: { token: string }) {
  const send = (token: string, revision: number, action: unknown) => call('POST', '/world', { token, body: { revision, requestId: crypto.randomUUID(), action } });
  expect((await send(a.token, 0, { kind: 'propose', name: 'Misty', nature: 'Calm' })).status).toBe(200);
  expect((await send(b.token, 1, { kind: 'confirm' })).status).toBe(200);
}

describe('widget catalog and configurations', () => {
  it('lists the registry honestly and validates sizes, themes and versions', async () => {
    const u = await newUser();
    const catalog = await call('GET', '/widgets/catalog', { token: u.token });
    expect(catalog.status).toBe(200);
    expect(catalog.body.definitions.filter((d: { status: string }) => d.status === 'native')).toHaveLength(7);
    expect(catalog.body.themes.find((t: { key: string }) => t.key === 'rose-garden').locked).toBe(true);

    expect((await configure(u.token, { kind: 'our-pet', name: 'Pet', size: 'accessoryInline' })).status).toBe(400);
    expect((await configure(u.token, { kind: 'our-pet', name: 'Pet', platform: 'android', size: 'systemSmall' })).status).toBe(400);
    expect((await configure(u.token, { kind: 'our-pet', name: 'Pet', themeKey: 'neon' })).status).toBe(400);
    const one = await configure(u.token, { kind: 'together-since', name: 'Wedding', size: 'systemSmall' });
    const two = await configure(u.token, { kind: 'together-since', name: 'Nikah', size: 'accessoryInline', options: { caption: 'Alhamdulillah' } });
    expect([one.status, two.status]).toEqual([201, 201]);
    const id = one.body.configuration.id;
    expect((await call('PATCH', `/widgets/configurations/${id}`, { token: u.token, body: { baseVersion: 1, name: 'Ours' } })).body.configuration.version).toBe(2);
    expect((await call('PATCH', `/widgets/configurations/${id}`, { token: u.token, body: { baseVersion: 1, name: 'Stale' } })).status).toBe(409);
    const other = await newUser();
    expect((await call('PATCH', `/widgets/configurations/${id}`, { token: other.token, body: { baseVersion: 2, name: 'Mine' } })).status).toBe(404);
    expect((await call('DELETE', `/widgets/configurations/${id}`, { token: other.token })).status).toBe(404);
    expect((await call('GET', '/widgets/configurations', { token: u.token })).body.items).toHaveLength(2);
    expect((await call('DELETE', `/widgets/configurations/${id}`, { token: u.token })).status).toBe(204);
    expect((await call('GET', '/widgets/configurations', { token: u.token })).body.items).toHaveLength(1);
  });
});

describe('widget credentials', () => {
  it('only reach widget endpoints and die with logout and unlink', async () => {
    const { a, b } = await pair();
    await configure(a.token, { kind: 'together-since', name: 'Us', size: 'systemSmall' });
    const cred = await credential(a.token);
    expect(cred).toMatch(/^nwt_/);
    expect(JSON.stringify(await testEnv.DB.prepare('SELECT * FROM widget_credentials').all())).not.toContain(cred);
    const res = await snapshots(widget(cred));
    expect(res.status).toBe(200);
    expect(res.body.snapshots[0]).toMatchObject({ widgetKind: 'together-since', state: 'ready', data: { together: { since: '2020-05-01' } } });
    expect(JSON.stringify(res.body)).not.toContain(a.token);
    // The widget credential is not a session.
    expect((await call('GET', '/users/me', widget(cred))).status).toBe(401);
    expect((await call('GET', '/world', { token: cred })).status).toBe(401);
    // Internal one-minute sessions are removed after use.
    const leftovers = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions WHERE user_id=? AND refresh_expires_at=created_at').bind(a.id).first<{ n: number }>();
    expect(leftovers!.n).toBe(0);

    // Unlinking invalidates the credential at once.
    expect((await call('DELETE', '/couples/current', { token: b.token, body: { confirm: 'UNLINK' } })).status).toBe(204);
    expect((await snapshots(widget(cred))).status).toBe(401);

    // Logout-all invalidates a fresh credential too.
    const again = await credential(a.token);
    expect((await snapshots(widget(again))).status).toBe(200);
    await call('POST', '/auth/logout-all', { token: a.token });
    expect((await snapshots(widget(again))).status).toBe(401);
  });
});

describe('Our Pet widget (vertical slice 1)', () => {
  it('shows the shared pet to both spouses and applies care once per idempotency key', async () => {
    const { a, b } = await pair();
    const ca = (await configure(a.token, { kind: 'our-pet', name: 'Misty', options: { petActions: ['feed', 'play'] } })).body.configuration.id;
    const cb = (await configure(b.token, { kind: 'our-pet', name: 'Misty', platform: 'android', size: '4x2' })).body.configuration.id;
    expect((await snapshots({ token: a.token })).body.snapshots[0]).toMatchObject({ state: 'empty' });
    await adoptPet(a, b);

    const sa = (await snapshots({ token: a.token })).body.snapshots[0];
    expect(sa).toMatchObject({ state: 'ready', data: { kind: 'our-pet', pet: { name: 'Misty', species: 'snow' } } });
    expect(sa.actions.map((x: { params: { care: string } }) => x.params.care)).toEqual(['feed', 'play']);
    const sb = (await snapshots({ token: b.token })).body.snapshots.find((s: { configurationId: string }) => s.configurationId === cb);
    expect(sb.data.pet.name).toBe('Misty');

    const cred = await credential(b.token, 'android');
    const play = action(cb, 'pet.care', 'world', { params: { care: 'play' }, expectedRevision: 2 });
    const first = await call('POST', '/widgets/actions', { ...widget(cred), body: play });
    expect(first.body).toMatchObject({ status: 'succeeded', replayed: false });
    const replay = await call('POST', '/widgets/actions', { ...widget(cred), body: play });
    expect(replay.body).toMatchObject({ status: 'succeeded', replayed: true });
    const world = (await call('GET', '/world', { token: a.token })).body;
    expect(world.log.filter((l: { kind: string }) => l.kind === 'play')).toHaveLength(1);
    expect(world.today.play).toHaveLength(1);
    // Stale expected revision still lands: the engine re-reads the authoritative revision once.
    const feed = await call('POST', '/widgets/actions', { token: a.token, body: action(ca, 'pet.care', 'world', { params: { care: 'feed' }, expectedRevision: 0 }) });
    expect(feed.body.status).toBe('succeeded');
    // Same key, different action: refused rather than reinterpreted.
    expect((await call('POST', '/widgets/actions', { ...widget(cred), body: { ...play, kind: 'task.complete', ref: 'x' } })).status).toBe(409);
    // Unsupported care and another person's configuration are rejected.
    expect((await call('POST', '/widgets/actions', { token: a.token, body: action(ca, 'pet.care', 'world', { params: { care: 'brush' } }) })).body.status).toBe('rejected');
    expect((await call('POST', '/widgets/actions', { token: a.token, body: action(cb, 'pet.care', 'world', { params: { care: 'feed' } }) })).body.status).toBe('rejected');
    // Old offline actions expire instead of replaying.
    expect((await call('POST', '/widgets/actions', { token: a.token, body: action(ca, 'pet.care', 'world', { params: { care: 'feed' }, createdAt: Date.now() - 2 * 86_400_000 }) })).body.status).toBe('expired');
    expect((await call('GET', `/widgets/actions/${play.idempotencyKey}`, widget(cred))).body.status).toBe('succeeded');
  });
});

describe('Love Notes and Love Canvas (vertical slice 2)', () => {
  it('hides content until the recipient opts in and drops it again on revocation', async () => {
    const { a, b } = await pair();
    const notesCfg = (await configure(b.token, { kind: 'love-notes', name: 'Notes', size: 'systemLarge' })).body.configuration.id;
    const lockCfg = (await configure(b.token, { kind: 'love-notes', name: 'Lock', size: 'systemSmall' })).body.configuration.id;
    const canvasCfg = (await configure(b.token, { kind: 'love-canvas', name: 'Canvas' })).body.configuration.id;
    expect((await snapshots({ token: b.token })).body.snapshots.find((s: { configurationId: string }) => s.configurationId === notesCfg).state).toBe('empty');

    await call('POST', '/love-notes', { token: a.token, body: { title: 'Morning', body: 'You make every ordinary day feel like a gift.' } });
    const strokes = [{ color: '#C45A86', width: 4, points: Array.from({ length: 300 }, (_, i) => ({ x: (i % 100) / 100, y: ((i * 7) % 100) / 100 })) }];
    const drawing = await call('POST', '/drawings', { token: a.token, body: { title: 'Heart', strokes, background: 'cream', width: 320, height: 420 } });
    await call('POST', `/drawings/${drawing.body.id}/send`, { token: a.token });

    const find = (list: { configurationId: string }[], id: string) => list.find((s) => s.configurationId === id) as never as Record<string, any>;
    let list = (await snapshots({ token: b.token })).body.snapshots;
    expect(find(list, notesCfg)).toMatchObject({ state: 'ready', privacy: 'neutral', data: { note: { excerpt: null, title: null, from: null } } });
    expect(JSON.stringify(list)).not.toContain('ordinary day');
    expect(find(list, canvasCfg)).toMatchObject({ privacy: 'neutral', data: { drawing: { strokes: [] } } });
    expect(find(list, notesCfg).actions).toEqual([]);

    // Spouse A cannot turn on B's display: privacy is per person.
    await call('PUT', '/widgets/privacy', { token: a.token, body: { showLoveNotes: true, showDrawings: true } });
    expect(JSON.stringify((await snapshots({ token: b.token })).body)).not.toContain('ordinary day');

    expect((await call('PUT', '/widgets/privacy', { token: b.token, body: { showLoveNotes: true, showDrawings: true, showSpouseName: true } })).status).toBe(200);
    list = (await snapshots({ token: b.token })).body.snapshots;
    expect(find(list, notesCfg)).toMatchObject({ privacy: 'visible', data: { note: { title: 'Morning', from: 'Aisha' } } });
    expect(find(list, notesCfg).data.note.excerpt).toContain('ordinary day');
    expect(find(list, notesCfg).link).toMatch(/^noortogether:\/\/w\/connect\/received-letter\?id=/);
    const canvas = find(list, canvasCfg);
    expect(canvas.privacy).toBe('visible');
    expect(canvas.data.drawing.strokes[0].p.length).toBeLessThanOrEqual(96);
    expect(canvas.data.drawing.aspect).toBeCloseTo(0.762, 2);
    expect(canvas.link).toContain(`id=${drawing.body.id}`);
    expect(find(list, lockCfg).privacy).toBe('visible');

    // React from the widget, through the existing love-note reaction route.
    const react = await call('POST', '/widgets/actions', { token: b.token, body: action(notesCfg, 'note.react', find(list, notesCfg).data.note.id, { params: { reaction: 'heart' } }) });
    expect(react.body.status).toBe('succeeded');

    // The author never sees their own note in their love-notes widget.
    const aCfg = (await configure(a.token, { kind: 'love-notes', name: 'Notes' })).body.configuration.id;
    expect(find((await snapshots({ token: a.token })).body.snapshots, aCfg).state).toBe('empty');

    // Revocation applies at the server immediately.
    await call('PUT', '/widgets/privacy', { token: b.token, body: { showLoveNotes: false } });
    list = (await snapshots({ token: b.token })).body.snapshots;
    expect(find(list, notesCfg).privacy).toBe('neutral');
    expect(JSON.stringify(find(list, notesCfg))).not.toContain('ordinary day');
  });
});

describe('Prayer Times widget (vertical slice 3)', () => {
  it('needs a location, then ships three days of calculated times', async () => {
    const u = await newUser();
    const id = (await configure(u.token, { kind: 'prayer-times', name: 'Salah', size: 'accessoryRectangular' })).body.configuration.id;
    expect((await snapshots({ token: u.token })).body.snapshots[0].state).toBe('needs_setup');
    await call('PATCH', '/deen/prayer/settings', { token: u.token, body: { locationMode: 'manual', latitude: 21.4225, longitude: 39.8262, timeZone: 'Asia/Riyadh', method: 'UmmAlQura', madhab: 'shafi', locationLabel: 'Makkah' } });
    const s = (await snapshots({ token: u.token })).body.snapshots[0];
    expect(s).toMatchObject({ configurationId: id, state: 'ready', privacy: 'visible', data: { prayer: { timeZone: 'Asia/Riyadh', method: 'UmmAlQura' } } });
    expect(s.data.prayer.days).toHaveLength(3);
    for (const day of s.data.prayer.days) {
      expect(day.times.map((t: { name: string }) => t.name)).toEqual(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']);
      const ats = day.times.map((t: { at: string }) => Date.parse(t.at));
      expect([...ats].sort((x, y) => x - y)).toEqual(ats);
    }
    expect(s.expiresAt - s.generatedAt).toBe(3 * 86_400_000);
    // Private prayer records never appear in the snapshot.
    expect(JSON.stringify(s)).not.toMatch(/record|journal|prayed/i);
  });
});

describe('Our Tasks widget (vertical slice 4)', () => {
  it('completes shared tasks once, handles conflicts and keeps personal tasks private', async () => {
    const { a, b } = await pair();
    const today = new Date().toISOString().slice(0, 10);
    const mk = (token: string, title: string, extra: Record<string, unknown> = {}) =>
      call('POST', '/life/tasks', { token, body: { title, dueDate: today, scope: 'shared', visibility: 'shared', ...extra } });
    const dishes = (await mk(a.token, 'Wash the dishes')).body.task;
    await mk(a.token, 'Buy flowers', { scope: 'personal', visibility: 'private' });
    const cfg = (await configure(b.token, { kind: 'our-tasks', name: 'Home', platform: 'android', size: '4x4', options: { includePersonalTasks: true } })).body.configuration.id;
    const snap = (await snapshots({ token: b.token })).body.snapshots[0];
    expect(snap.state).toBe('ready');
    expect(snap.data.tasks.items.map((t: { title: string }) => t.title)).toEqual(['Wash the dishes']);
    const act = snap.actions[0];
    expect(act).toMatchObject({ kind: 'task.complete', ref: dishes.id, expectedRevision: dishes.version });

    const cred = await credential(b.token, 'android');
    const body = action(cfg, 'task.complete', act.ref, { expectedRevision: act.expectedRevision });
    // Two taps racing on the same key, and a third tap from a second key.
    const [x, y] = await Promise.all([call('POST', '/widgets/actions', { ...widget(cred), body }), call('POST', '/widgets/actions', { ...widget(cred), body })]);
    expect([x.body.status, y.body.status]).toContain('succeeded');
    const again = await call('POST', '/widgets/actions', { ...widget(cred), body: action(cfg, 'task.complete', act.ref, { expectedRevision: act.expectedRevision }) });
    expect(again.body).toMatchObject({ status: 'succeeded', message: 'Already done' });
    const history = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM task_completion_history WHERE task_id=?').bind(dishes.id).first<{ n: number }>();
    expect(history!.n).toBe(1);
    expect((await call('GET', `/life/tasks/${dishes.id}`, { token: a.token })).body.task.status).toBe('done');

    // A concurrent edit by the spouse yields an honest conflict, not a silent overwrite.
    const laundry = (await mk(a.token, 'Fold laundry')).body.task;
    await call('PATCH', `/life/tasks/${laundry.id}`, { token: a.token, body: { title: 'Fold laundry tonight', baseVersion: laundry.version } });
    const stale = await call('POST', '/widgets/actions', { ...widget(cred), body: action(cfg, 'task.complete', laundry.id, { expectedRevision: laundry.version }) });
    expect(stale.body.status).toBe('conflict');

    // Someone else's private task cannot be completed through a widget.
    const mine = (await mk(a.token, 'Private errand', { scope: 'personal', visibility: 'private' })).body.task;
    expect((await call('POST', '/widgets/actions', { ...widget(cred), body: action(cfg, 'task.complete', mine.id) })).body.status).toBe('rejected');
    expect((await call('GET', `/life/tasks/${mine.id}`, { token: a.token })).body.task.status).not.toBe('done');
  });
});

describe('Thinking of You and pairing states', () => {
  it('sends gestures through the existing interaction system and needs a spouse', async () => {
    const solo = await newUser();
    await call('POST', '/couples', { token: solo.token, body: { weddingDate: '2021-01-01' } });
    await configure(solo.token, { kind: 'thinking-of-you', name: 'Hug', size: 'systemSmall' });
    expect((await snapshots({ token: solo.token })).body.snapshots[0].state).toBe('needs_pairing');

    const { a, b } = await pair();
    const cfg = (await configure(a.token, { kind: 'thinking-of-you', name: 'Hug', size: 'systemSmall', options: { gestureKeys: ['hug-comfort', 'flower'] } })).body.configuration.id;
    const s = (await snapshots({ token: a.token })).body.snapshots[0];
    expect(s.actions.map((x: { ref: string }) => x.ref)).toEqual(['hug-comfort', 'flower']);
    const sent = await call('POST', '/widgets/actions', { token: a.token, body: action(cfg, 'affection.send', 'flower') });
    expect(sent.body.status).toBe('succeeded');
    const inbox = (await call('GET', '/interactions', { token: b.token })).body.items;
    expect(inbox[0]).toMatchObject({ interactionKey: 'flower', senderId: a.id });
    const bCfg = (await configure(b.token, { kind: 'thinking-of-you', name: 'Hug', size: 'systemSmall' })).body.configuration.id;
    const bs = (await snapshots({ token: b.token })).body.snapshots.find((x: { configurationId: string }) => x.configurationId === bCfg);
    expect(bs.data.affection.lastReceived.label).toBeTruthy();
  });
});

describe('rollout flags', () => {
  it('turns a widget off without exposing content to admins', async () => {
    const u = await newUser();
    await testEnv.DB.prepare("INSERT INTO widget_feature_flags (kind,enabled,platforms,updated_at) VALUES ('together-since',0,'[\"ios\",\"android\"]',0)").run();
    await call('POST', '/couples', { token: u.token, body: { weddingDate: '2021-01-01' } });
    await configure(u.token, { kind: 'together-since', name: 'Us', size: 'systemSmall' });
    expect((await snapshots({ token: u.token })).body.snapshots[0]).toMatchObject({ state: 'unavailable', data: null });
    expect((await call('GET', '/admin/widgets/flags', { token: u.token })).status).toBe(403);
    await testEnv.DB.prepare("DELETE FROM widget_feature_flags WHERE kind='together-since'").run();

    const owner = await newUser('Owner');
    await testEnv.DB.prepare("INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,'owner',1)").bind(owner.id).run();
    expect((await call('PUT', '/admin/widgets/flags/our-pet', { token: owner.token, body: { enabled: false, platforms: ['android'] } })).status).toBe(200);
    const list = (await call('GET', '/admin/widgets/flags', { token: owner.token })).body;
    expect(list.items).toHaveLength(25);
    expect(list.items.find((i: { kind: string }) => i.kind === 'our-pet')).toMatchObject({ enabled: 0, platforms: 'android' });
    expect(list.items.find((i: { kind: string }) => i.kind === 'prayer-times')).toMatchObject({ enabled: 1, status: 'native' });
    expect(JSON.stringify(list)).not.toMatch(/snapshot|excerpt|strokes/);
    expect((await call('PUT', '/admin/widgets/flags/not-a-widget', { token: owner.token, body: { enabled: false, platforms: [] } })).status).toBe(404);
    await testEnv.DB.prepare("DELETE FROM widget_feature_flags WHERE kind='our-pet'").run();
  });
});

import { describe, expect, it } from 'vitest';
import { sendDeenReminders } from '../src/lib/deen-reminders';
import { call, newUser, pair, testEnv } from './helpers';

const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('Our Deen dashboard and privacy', () => {
  it('returns a personalised dashboard with calculated Hijri date, daily items and privacy notices', async () => {
    const u = await newUser('Yusuf');
    const res = await call('GET', '/deen/dashboard', { token: u.token });
    expect(res.status).toBe(200);
    expect(res.body.greeting.name).toBe('Yusuf');
    expect(res.body.hijri.formatted).toMatch(/AH$/);
    expect(res.body.notices.join(' ')).toContain('never judges');
    expect(res.body.dailyReflection?.title).toBeTruthy();
    expect(res.body.dailyDua?.source).toBeTruthy();
    expect(res.body.nextPrayer).toBeNull();
    expect((await call('GET', '/deen/dashboard')).status).toBe(401);
  });

  it('never exposes private deen preferences or location to the spouse', async () => {
    const { a, b } = await pair();
    const patch = await call('PATCH', '/deen/preferences', {
      token: a.token,
      body: { locationMode: 'manual', latitude: 21.4225, longitude: 39.8262, locationLabel: 'Home', timeZone: 'Asia/Riyadh', madhab: 'hanafi' },
    });
    expect(patch.status).toBe(200);
    expect(patch.body.preferences.locationLabel).toBe('Home');
    const meB = JSON.stringify((await call('GET', '/users/me', { token: b.token })).body);
    expect(meB).not.toContain('21.4225');
    expect(meB).not.toContain('Home');
    expect(meB).not.toContain('hanafi');
    const deenB = (await call('GET', '/deen/preferences', { token: b.token })).body.preferences;
    expect(deenB.locationMode).toBe('none');
    expect(deenB.latitude).toBeNull();
  });
});

describe('Quran reader, integrity and personal progress', () => {
  it('serves all 114 surahs, 6236 ayahs and byte-verified text from D1', async () => {
    const u = await newUser();
    const surahs = await call('GET', '/deen/quran/surahs', { token: u.token });
    expect(surahs.status).toBe(200);
    expect(surahs.body.items).toHaveLength(114);
    expect(surahs.body.source.attribution).toContain('Tanzil');
    const counts = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM quran_ayahs').first<{ n: number }>();
    expect(counts!.n).toBe(6236);
    const search = await call('GET', '/deen/quran/surahs?search=baqara', { token: u.token });
    expect(search.body.items[0].number).toBe(2);
    const surah = await call('GET', '/deen/quran/surah/2?from=255&to=255', { token: u.token });
    expect(surah.status).toBe(200);
    expect(surah.body.surah.nameSimple).toBe('Al-Baqara');
    expect(surah.body.ayahs[0].ayah).toBe(255);
    expect(surah.body.ayahs[0].textUthmani).toBe("ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُۥ مَا فِى ٱلسَّمَـٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۗ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَىْءٍ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا ۚ وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ");
    expect(surah.body.ayahs[0].translations[0].key).toBe('english_saheeh');
    expect(surah.body.ayahs[0].translations[0].footnotes.length).toBeGreaterThan(0);
  });

  it('supports juz, mushaf pages, search, translation choice and reference jumps', async () => {
    const u = await newUser();
    const juz = await call('GET', '/deen/quran/juz/30?translation=none', { token: u.token });
    expect(juz.status).toBe(200);
    expect(juz.body.count).toBe(564);
    expect(juz.body.ayahs[0].translations).toEqual([]);
    const page = await call('GET', '/deen/quran/page/604', { token: u.token });
    expect(page.status).toBe(200);
    expect(page.body.page).toBe(604);
    expect(page.body.ayahs.length).toBeGreaterThan(5);
    expect(page.body.spread).toEqual([603, 604]);
    const jump = await call('GET', '/deen/quran/search?q=2:255', { token: u.token });
    expect(jump.body.hits[0]).toMatchObject({ surah: 2, ayah: 255 });
    expect(jump.body.hits[0].translation.length).toBeGreaterThan(40);
    expect(jump.body.hits[0].translation.toLowerCase()).toMatch(/deity|all/);
    const text = await call('GET', '/deen/quran/search?q=mercy', { token: u.token });
    expect(text.body.hits.length).toBeGreaterThan(0);
    expect(text.body.hits[0].translation.toLowerCase()).toContain('mercy');
    const pageJump = await call('GET', '/deen/quran/search?q=page%2042', { token: u.token });
    expect(pageJump.body.jump).toEqual({ kind: 'page', number: 42 });
    const editions = await call('GET', '/deen/quran/translations', { token: u.token });
    expect(editions.body.items.map((e: { key: string }) => e.key)).toEqual(expect.arrayContaining(['english_saheeh', 'english_rwwad']));
    expect(editions.body.items[0].sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await call('GET', '/deen/quran/surah/999', { token: u.token })).status).toBe(400);
    expect((await call('GET', '/deen/quran/ayah/1/8', { token: u.token })).status).toBe(404);
    expect((await call('GET', '/deen/quran/surah/2?translation=unknown', { token: u.token })).status).toBe(400);
  });

  it('keeps bookmarks, position, reading log and reading plans private to each user', async () => {
    const { a, b } = await pair();
    const bookmark = await call('POST', '/deen/quran/bookmarks', { token: a.token, body: { surah: 18, ayah: 10, label: 'My bookmark' } });
    expect(bookmark.status).toBe(201);
    expect((await call('GET', '/deen/quran/bookmarks', { token: b.token })).body.items).toEqual([]);
    expect((await call('GET', '/deen/quran/bookmarks', { token: a.token })).body.items[0].label).toBe('My bookmark');
    expect((await call('DELETE', `/deen/quran/bookmarks/${bookmark.body.bookmark.id}`, { token: b.token })).status).toBe(404);
    expect((await call('DELETE', `/deen/quran/bookmarks/${bookmark.body.bookmark.id}`, { token: a.token })).status).toBe(204);
    const position = await call('PUT', '/deen/quran/position', { token: a.token, body: { surah: 2, ayah: 255 } });
    expect(position.body.position.page).toBe(42);
    expect((await call('GET', '/deen/quran/position', { token: b.token })).body.position).toBeNull();
    const read = await call('POST', '/deen/quran/read', { token: a.token, body: { surah: 2, ayahFrom: 1, ayahTo: 5, mode: 'reading', seconds: 90 } });
    expect(read.status).toBe(201);
    expect(read.body.position.ayah).toBe(5);
    expect((await call('GET', '/deen/quran/history', { token: b.token })).body.items).toEqual([]);
    const progress = (await call('GET', '/deen/quran/progress', { token: a.token })).body;
    expect(progress.totalAyahs).toBe(5);
    expect(progress.notice).toContain('not scored');
    const start = day(0), end = day(6);
    const plan = await call('POST', '/deen/quran/plans', { token: a.token, body: { title: 'Al-Baqarah week', kind: 'surah', params: { surah: 2 }, startDay: start, endDay: end } });
    expect(plan.status).toBe(201);
    expect(plan.body.schedule.totalAyahs).toBe(286);
    expect(plan.body.schedule.dailyTargetAyahs).toBe(41);
    const adjusted = await call('PATCH', `/deen/quran/plans/${plan.body.id}`, { token: a.token, body: { endDay: day(13) } });
    expect(adjusted.status).toBe(200);
    expect(adjusted.body.schedule.dailyTargetAyahs).toBe(21);
    expect(adjusted.body.schedule.totalDays).toBe(14);
    expect((await call('GET', `/deen/quran/plans/${plan.body.id}`, { token: b.token })).status).toBe(404);
    expect((await call('DELETE', `/deen/quran/plans/${plan.body.id}`, { token: b.token })).status).toBe(404);
  });

  it('reports audio availability honestly when Quran Foundation credentials are not configured', async () => {
    const u = await newUser();
    const reciters = await call('GET', '/deen/quran/reciters', { token: u.token });
    expect(reciters.status).toBe(200);
    expect(reciters.body.available).toBe(false);
    expect(reciters.body.reason).toBe('audio_not_configured');
    const audio = await call('GET', '/deen/quran/audio/1', { token: u.token });
    expect(audio.status).toBe(200);
    expect(audio.body.available).toBe(false);
    expect(audio.body.url).toBeNull();
    expect(audio.body.notice).toContain('QF_CLIENT_ID');
  });
});

describe('Shared Quran goals and synchronized listening', () => {
  it('runs a voluntary shared goal lifecycle with aggregate progress and no individual khatm claim', async () => {
    const { a, b, coupleId } = await pair();
    const before = (await call('GET', '/rewards', { token: a.token })).body;
    expect(before.xp).toBe(0);
    const created = await call('POST', '/deen/quran/goals', {
      token: a.token,
      body: { title: 'Read Juz 30 together', kind: 'reading', target: 564, unit: 'ayah', plan: { mode: 'juz', juz: 30 }, startDay: day(0), endDay: day(30) },
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('invited');
    expect(created.body.isInviter).toBe(true);
    const goalId = created.body.id;
    // Partner must explicitly accept.
    expect((await call('POST', `/deen/quran/goals/${goalId}/progress`, { token: b.token, body: { amount: 10 } })).status).toBe(409);
    const accepted = await call('POST', `/deen/quran/goals/${goalId}/action`, { token: b.token, body: { action: 'accept' } });
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe('active');
    await call('POST', `/deen/quran/goals/${goalId}/progress`, { token: a.token, body: { amount: 20 } });
    const second = await call('POST', `/deen/quran/goals/${goalId}/progress`, { token: b.token, body: { amount: 15 } });
    expect(second.status).toBe(200);
    expect(second.body.progress).toMatchObject({ total: 35, target: 564, percent: 6 });
    expect(second.body.progress.byUser[a.id]).toBe(20);
    expect(second.body.progress.byUser[b.id]).toBe(15);
    expect(second.body.individualKhatm).toBe(false);
    expect(second.body.completionLabel).toContain('not a religious measure');
    const paused = await call('POST', `/deen/quran/goals/${goalId}/action`, { token: a.token, body: { action: 'pause' } });
    expect(paused.body.status).toBe('paused');
    const resumed = await call('POST', `/deen/quran/goals/${goalId}/action`, { token: b.token, body: { action: 'resume' } });
    expect(resumed.body.status).toBe('active');
    const adjusted = await call('POST', `/deen/quran/goals/${goalId}/action`, { token: a.token, body: { action: 'adjust', target: 600, endDay: day(40) } });
    expect(adjusted.body.target).toBe(600);
    const completed = await call('POST', `/deen/quran/goals/${goalId}/action`, { token: b.token, body: { action: 'complete' } });
    expect(completed.body.status).toBe('completed');
    // Goals never mint virtual currency based on verses.
    const after = (await call('GET', '/rewards', { token: a.token })).body;
    expect(after).toEqual(before);
    const other = await pair();
    expect((await call('GET', `/deen/quran/goals/${goalId}`, { token: other.a.token })).status).toBe(404);
    expect((await call('POST', `/deen/quran/goals/${goalId}/action`, { token: other.b.token, body: { action: 'complete' } })).status).toBe(404);
    const row = await testEnv.DB.prepare('SELECT couple_id FROM quran_goals WHERE id=?').bind(goalId).first<{ couple_id: string }>();
    expect(row!.couple_id).toBe(coupleId);
  });

  it('synchronizes listening session commands with optimistic versions and connects across drift', async () => {
    const { a, b } = await pair();
    const invite = await call('POST', '/deen/quran/listening', { token: a.token, body: { surah: 67, fromAyah: 1, title: 'Evening listening' } });
    expect(invite.status).toBe(201);
    expect(invite.body.status).toBe('invited');
    expect(invite.body.playing).toBe(false);
    const id = invite.body.id as string;
    // Not started automatically.
    const accepted = await call('POST', `/deen/quran/listening/${id}/action`, { token: b.token, body: { action: 'accept', baseVersion: 0 } });
    expect(accepted.status).toBe(200);
    expect(accepted.body.status).toBe('active');
    expect(accepted.body.playing).toBe(false);
    const playing = await call('POST', `/deen/quran/listening/${id}/action`, { token: a.token, body: { action: 'play', baseVersion: 1 } });
    expect(playing.body.playing).toBe(true);
    expect(playing.body.version).toBe(2);
    await new Promise((r) => setTimeout(r, 40));
    const paused = await call('POST', `/deen/quran/listening/${id}/action`, { token: b.token, body: { action: 'pause', baseVersion: 2 } });
    expect(paused.status).toBe(200);
    expect(paused.body.playing).toBe(false);
    expect(paused.body.positionMs).toBeGreaterThan(0);
    expect(paused.body.serverTime).toBeGreaterThan(0);
    const stale = await call('POST', `/deen/quran/listening/${id}/action`, { token: a.token, body: { action: 'seek', ayah: 5, baseVersion: 2 } });
    expect(stale.status).toBe(409);
    const seek = await call('POST', `/deen/quran/listening/${id}/action`, { token: a.token, body: { action: 'seek', ayah: 5, baseVersion: 3 } });
    expect(seek.body.currentAyah).toBe(5);
    const left = await call('POST', `/deen/quran/listening/${id}/action`, { token: b.token, body: { action: 'leave', baseVersion: 4 } });
    expect(left.body.status).toBe('paused');
    const active = await call('GET', '/deen/quran/listening/active', { token: a.token });
    expect(active.body.session.id).toBe(id);
    const reconnected = await call('GET', `/deen/quran/listening/${id}`, { token: b.token });
    expect(reconnected.body.reconnect).toBe(true);
    expect(reconnected.body.currentAyah).toBe(5);
    expect(reconnected.body.positionMs).toBeGreaterThanOrEqual(0);
    const completed = await call('POST', `/deen/quran/listening/${id}/action`, { token: a.token, body: { action: 'complete', baseVersion: 5 } });
    expect(completed.body.status).toBe('completed');
    const other = await pair();
    expect((await call('GET', `/deen/quran/listening/${id}`, { token: other.a.token })).status).toBe(404);
    expect((await call('POST', `/deen/quran/listening/${id}/action`, { token: other.a.token, body: { action: 'play' } })).status).toBe(404);
    const byBad = await call('POST', `/deen/quran/listening/${id}/action`, { token: b.token, body: { action: 'accept' } });
    expect(byBad.status).toBe(409);
  });
});

describe('Quran reflection journal', () => {
  it('keeps reflections private until explicitly shared and revokes discussion on unshare', async () => {
    const { a, b } = await pair();
    const create = await call('POST', '/deen/quran/reflections', {
      token: a.token, body: { surah: 94, ayah: 5, body: 'PRIVATE-REFLECTION', tags: ['hope'], visibility: 'private' },
    });
    expect(create.status).toBe(201);
    const id = create.body.id as string;
    expect((await call('GET', `/deen/quran/reflections/${id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', '/deen/quran/reflections', { token: b.token })).body.items).toEqual([]);
    const shared = await call('PATCH', `/deen/quran/reflections/${id}`, { token: a.token, body: { visibility: 'shared' } });
    expect(shared.body.visibility).toBe('shared');
    expect((await call('GET', `/deen/quran/reflections/${id}`, { token: b.token })).status).toBe(200);
    const comment = await call('POST', `/deen/quran/reflections/${id}/comments`, { token: b.token, body: { body: 'That verse stays with me too.' } });
    expect(comment.status).toBe(201);
    const other = await newUser();
    expect((await call('GET', `/deen/quran/reflections/${id}`, { token: other.token })).status).toBe(404);
    expect((await call('POST', `/deen/quran/reflections/${id}/comments`, { token: other.token, body: { body: 'x' } })).status).toBe(404);
    await call('PATCH', `/deen/quran/reflections/${id}`, { token: a.token, body: { visibility: 'private' } });
    expect((await call('GET', `/deen/quran/reflections/${id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/deen/quran/reflections/${id}/comments`, { token: b.token })).status).toBe(404);
    expect((await call('DELETE', `/deen/quran/reflections/${id}`, { token: a.token })).status).toBe(204);
    expect((await call('GET', `/deen/quran/reflections/${id}`, { token: a.token })).status).toBe(404);
  });
});

describe('Salah companion, prayer journal privacy and Qibla', () => {
  it('calculates prayer times against trusted reference fixtures and respects madhab preferences', async () => {
    const u = await newUser();
    const set = await call('PATCH', '/deen/prayer/settings', {
      token: u.token,
      body: { locationMode: 'manual', latitude: 21.4225, longitude: 39.8262, timeZone: 'Asia/Riyadh', method: 'UmmAlQura', madhab: 'shafi', locationLabel: 'Makkah' },
    });
    expect(set.status).toBe(200);
    const times = await call('GET', '/deen/prayer/times?day=2026-03-01', { token: u.token });
    expect(times.status).toBe(200);
    expect(times.body.ramadan).toBe(true);
    // Reference: Aladhan API v1 timings (method 4 Umm al-Qura), Makkah, 2026-03-01, local Asia/Riyadh; ±3 minutes tolerance.
    expect(times.body.formatted.fajr).toMatch(/^5:2[2-8] AM$/);
    expect(times.body.formatted.sunrise).toMatch(/^6:(38|39|4[0-4]) AM$/);
    expect(times.body.formatted.dhuhr).toMatch(/^12:(3[0-6]) PM$/);
    expect(times.body.formatted.asr).toMatch(/^3:5[2-8] PM$/);
    expect(times.body.formatted.maghrib).toMatch(/^6:2[2-8] PM$/);
    expect(times.body.formatted.isha).toMatch(/^8:2[2-8] PM$/);
    expect(times.body.notice).toContain('local mosque');
    expect(times.body.hijri.formatted).toBe('12 Ramadan 1447 AH');
    // ISNA + Hanafi in New York with daylight-saving time.
    await call('PATCH', '/deen/prayer/settings', {
      token: u.token, body: { latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York', method: 'NorthAmerica', madhab: 'hanafi', locationLabel: 'New York' },
    });
    const ny = await call('GET', '/deen/prayer/times?day=2026-07-15', { token: u.token });
    expect(ny.body.formatted.fajr).toMatch(/^4:0[0-6] AM$/);
    expect(ny.body.formatted.dhuhr).toMatch(/^1:0[0-5] PM$/);
    expect(ny.body.formatted.asr).toMatch(/^6:(09|1[0-5]) PM$/);
    expect(ny.body.formatted.maghrib).toMatch(/^8:2[3-9] PM$/);
    // Hanafi Asr is later than Shafi'i.
    await call('PATCH', '/deen/prayer/settings', { token: u.token, body: { madhab: 'shafi' } });
    const shafi = await call('GET', '/deen/prayer/times?day=2026-07-15', { token: u.token });
    expect(Date.parse(ny.body.times.asr)).toBeGreaterThan(Date.parse(shafi.body.times.asr));
    const month = await call('GET', '/deen/prayer/month?month=2026-07', { token: u.token });
    expect(month.body.days).toHaveLength(31);
    // High latitude resolves times rather than failing.
    await call('PATCH', '/deen/prayer/settings', { token: u.token, body: { latitude: 69.6492, longitude: 18.9553, timeZone: 'Europe/Oslo', method: 'MuslimWorldLeague', highLatitude: 'auto' } });
    const polar = await call('GET', '/deen/prayer/times?day=2026-06-21', { token: u.token });
    expect(polar.status).toBe(200);
    expect(Number.isNaN(Date.parse(polar.body.times.fajr))).toBe(false);
    expect(Number.isNaN(Date.parse(polar.body.times.isha))).toBe(false);
  });

  it('requires a location and never exposes location to the spouse', async () => {
    const { a, b } = await pair();
    expect((await call('GET', '/deen/prayer/times', { token: a.token })).status).toBe(400);
    expect((await call('GET', '/deen/prayer/times', { token: a.token })).body.error.code).toBe('location_required');
    await call('PATCH', '/deen/preferences', { token: a.token, body: { locationMode: 'manual', latitude: 51.5074, longitude: -0.1278, timeZone: 'Europe/London', method: 'MoonsightingCommittee' } });
    const qibla = await call('GET', '/deen/prayer/qibla', { token: a.token });
    expect(qibla.status).toBe(200);
    expect(qibla.body.available).toBe(true);
    expect(qibla.body.bearing).toBeGreaterThan(115);
    expect(qibla.body.bearing).toBeLessThan(122);
    expect(qibla.body.limitations).toContain('magnetometer');
    expect(qibla.body.calibration.length).toBeGreaterThan(2);
    const spouseQibla = await call('GET', '/deen/prayer/qibla', { token: b.token });
    expect(spouseQibla.body.available).toBe(false);
    expect(JSON.stringify(spouseQibla.body)).not.toContain('51.5074');
  });

  it('keeps prayer records private by default and supports edit, clear and neutral reminders', async () => {
    const { a, b } = await pair();
    const today = day(0);
    const saved = await call('PUT', '/deen/prayer/records', { token: a.token, body: { day: today, prayer: 'fajr', state: 'missed', note: 'PRIVATE-NOTE' } });
    expect(saved.status).toBe(201);
    expect(saved.body.state).toBe('missed');
    const bList = await call('GET', '/deen/prayer/records', { token: b.token });
    expect(JSON.stringify(bList.body)).not.toContain('PRIVATE-NOTE');
    expect(bList.body.items).toEqual([]);
    const aList = await call('GET', '/deen/prayer/records', { token: a.token });
    expect(aList.body.items[0].note).toBe('PRIVATE-NOTE');
    expect(aList.body.privacy).toContain('never sent to your spouse');
    expect(JSON.stringify((await call('GET', '/privacy/export', { token: b.token })).body)).not.toContain('PRIVATE-NOTE');
    // An unrelated account cannot delete it.
    const stranger = await newUser();
    expect((await call('DELETE', `/deen/prayer/records/${saved.body.id}`, { token: stranger.token })).status).toBe(404);
    const edited = await call('PUT', '/deen/prayer/records', { token: a.token, body: { day: today, prayer: 'fajr', state: 'qada', note: null } });
    expect(edited.body.state).toBe('qada');
    expect(edited.body.note).toBeNull();
    // Voluntary shared prayer reminder sends a neutral notification to the spouse, once.
    const notificationsBefore = (await call('GET', '/notifications', { token: b.token })).body.items.length;
    const first = await call('POST', '/deen/prayer/remind', { token: a.token, body: { prayer: 'maghrib', kind: 'approaching' } });
    expect(first.status).toBe(200);
    expect(first.body.sent).toBe(true);
    expect(first.body.message).toContain('approaching');
    const second = await call('POST', '/deen/prayer/remind', { token: a.token, body: { prayer: 'maghrib', kind: 'approaching' } });
    expect(second.body.sent).toBe(false);
    const notificationsAfter = (await call('GET', '/notifications', { token: b.token })).body.items;
    expect(notificationsAfter.length).toBe(notificationsBefore + 1);
    expect(notificationsAfter[0].category).toBe('salah');
    // A private missed record does not create any extra notification for the spouse.
    await call('PUT', '/deen/prayer/records', { token: a.token, body: { day: today, prayer: 'asr', state: 'missed' } });
    expect((await call('GET', '/notifications', { token: b.token })).body.items.length).toBe(notificationsAfter.length);
    // Configure and mute shared reminder schedule.
    const schedule = await call('PUT', '/deen/prayer/reminders', { token: a.token, body: { prayer: 'fajr', minutesBefore: 20, enabled: true } });
    expect(schedule.status).toBe(200);
    const list = await call('GET', '/deen/prayer/reminders', { token: b.token });
    expect(list.body.items[0]).toMatchObject({ prayer: 'fajr', minutesBefore: 20, enabled: true });
    await call('PUT', '/deen/prayer/reminders', { token: b.token, body: { prayer: 'fajr', minutesBefore: 20, enabled: false } });
    expect((await call('GET', '/deen/prayer/reminders', { token: a.token })).body.items[0].enabled).toBe(false);
    expect((await call('DELETE', '/deen/prayer/records', { token: a.token, body: { confirm: 'WRONG' } })).status).toBe(400);
    expect((await call('DELETE', '/deen/prayer/records', { token: a.token, body: { confirm: 'CLEAR' } })).status).toBe(204);
    expect((await call('GET', '/deen/prayer/records', { token: a.token })).body.items).toEqual([]);
  });
});

describe('Dua library, Dua for My Spouse, journal and Dhikr', () => {
  it('publishes sourced duas with citations and keeps personal duas private by default', async () => {
    const { a, b } = await newUser().then(async (u) => ({ a: u, b: await newUser() }));
    const catalog = await call('GET', '/deen/duas/catalog', { token: a.token });
    expect(catalog.status).toBe(200);
    expect(catalog.body.total).toBeGreaterThan(80);
    const spouse = await call('GET', '/deen/duas/catalog?spouse=1', { token: a.token });
    expect(spouse.body.items.length).toBeGreaterThan(15);
    const quranic = catalog.body.items.find((d: { kind: string }) => d.kind === 'quranic');
    expect(quranic.quran.length).toBeGreaterThan(0);
    expect(quranic.arabic).toBeNull();
    const item = catalog.body.items.find((d: { kind: string; categories: string[] }) => d.kind === 'transmitted' && d.categories.includes('morning'));
    expect(item.source.length).toBeGreaterThan(4);
    expect(item.review.scholarlyReview).toBe('pending');
    const detail = await call('GET', `/deen/duas/catalog/${item.id}`, { token: a.token });
    expect(detail.body.source.verificationStatus).toBe('cited');
    const favorite = await call('POST', `/deen/duas/catalog/${item.id}/favorite`, { token: a.token });
    expect(favorite.status).toBe(204);
    expect((await call('GET', '/deen/duas/favorites', { token: a.token })).body.items[0].favorite).toBe(true);
    // Dua for My Spouse: private by default.
    const personal = await call('POST', '/deen/duas', {
      token: a.token, body: { kind: 'spouse', title: 'For you', body: 'May your day be gentle.', category: 'marriage', forSpouse: true, visibility: 'private', reflection: 'MY-JOURNAL' },
    });
    expect(personal.status).toBe(201);
    const id = personal.body.id as string;
    await call('POST', '/couples', { token: a.token, body: { weddingDate: null } }).catch(() => undefined);
    expect((await call('GET', `/deen/duas/${id}`, { token: b.token })).status).toBe(404);
    expect(JSON.stringify((await call('GET', '/deen/duas', { token: b.token })).body)).not.toContain('MY-JOURNAL');
    // Sharing requires a couple and is explicit.
    const shared = await call('POST', `/deen/duas/${id}/share`, { token: a.token, body: { visibility: 'shared', sendNotification: true } });
    expect(shared.status).toBe(403);
  });

  it('runs the shared Dua journal with explicit visibility, sharing, export and revocation', async () => {
    const { a, b } = await pair();
    const privateDua = await call('POST', '/deen/duas', { token: a.token, body: { kind: 'spouse', title: 'Private', body: 'PRIVATE-DUA-BODY', category: 'marriage', forSpouse: true } });
    expect(privateDua.body.visibility).toBe('private');
    expect((await call('GET', '/deen/duas', { token: b.token })).body.items).toEqual([]);
    const sharedDua = await call('POST', '/deen/duas', { token: a.token, body: { kind: 'spouse', title: 'Shared', body: 'SHARED-DUA-BODY', category: 'marriage', forSpouse: true, visibility: 'shared' } });
    expect(sharedDua.status).toBe(201);
    const bList = (await call('GET', '/deen/duas', { token: b.token })).body.items;
    expect(bList).toHaveLength(1);
    expect(bList[0]).toMatchObject({ body: 'SHARED-DUA-BODY', mine: false });
    // Spouse cannot edit or delete it.
    expect((await call('PATCH', `/deen/duas/${sharedDua.body.id}`, { token: b.token, body: { body: 'hijacked' } })).status).toBe(404);
    // Card style and export.
    const card = await call('POST', `/deen/duas/${sharedDua.body.id}/card`, { token: a.token, body: { cardKey: 'warm-cream-floral' } });
    expect(card.status).toBe(200);
    expect(card.body.card.template).toBe('warm-cream-floral');
    const exported = await call('GET', '/deen/duas/export?format=json', { token: a.token });
    expect(exported.body.items).toHaveLength(2);
    expect((await call('GET', '/deen/duas/export?format=text', { token: a.token })).body.content).toContain('PRIVATE-DUA-BODY');
    // Sharing permission revocation makes the shared dua private again.
    const sharing = await call('GET', '/deen/sharing', { token: a.token });
    expect(sharing.body.scopes.find((s: { key: string }) => s.key === 'duas').enabled).toBe(true);
    const revoked = await call('PUT', '/deen/sharing', { token: a.token, body: { scope: 'duas', enabled: false } });
    expect(revoked.status).toBe(200);
    expect((await call('GET', '/deen/duas', { token: b.token })).body.items).toEqual([]);
    expect((await call('GET', `/deen/duas/${sharedDua.body.id}`, { token: b.token })).status).toBe(404);
    // Private journal remains available to its owner.
    expect((await call('GET', '/deen/duas', { token: a.token })).body.items).toHaveLength(2);
    expect((await call('DELETE', `/deen/duas/${privateDua.body.id}`, { token: a.token })).status).toBe(204);
  });

  it('supports private Dhikr sessions with sourced vs personal targets and no rewards', async () => {
    const { a, b } = await pair();
    const catalog = await call('GET', '/deen/dhikr/catalog', { token: a.token });
    expect(catalog.status).toBe(200);
    expect(catalog.body.items.length).toBeGreaterThan(20);
    expect(catalog.body.styles).toContain('emerald');
    const daily = await call('GET', '/deen/dhikr/daily?category=morning', { token: a.token });
    expect(daily.body.items.length).toBeGreaterThan(0);
    const before = (await call('GET', '/rewards', { token: a.token })).body;
    const session = await call('POST', '/deen/dhikr/sessions', { token: a.token, body: { label: 'SubhanAllah', target: 33, origin: 'personal', style: 'emerald', count: 0 } });
    expect(session.status).toBe(201);
    expect(session.body.origin).toBe('personal');
    const saved = await call('PATCH', `/deen/dhikr/sessions/${session.body.id}`, { token: a.token, body: { count: 33, completed: true, style: 'pearl' } });
    expect(saved.body.count).toBe(33);
    expect(saved.body.completedAt).toBeTruthy();
    expect(saved.body.style).toBe('pearl');
    expect((await call('GET', '/deen/dhikr/sessions', { token: b.token })).body.items).toEqual([]);
    expect((await call('PATCH', `/deen/dhikr/sessions/${session.body.id}`, { token: b.token, body: { count: 99 } })).status).toBe(404);
    const stats = (await call('GET', '/deen/dhikr/stats', { token: a.token })).body;
    expect(stats.totalCount).toBe(33);
    expect(stats.notice).toContain('never earn virtual currency');
    expect((await call('GET', '/rewards', { token: a.token })).body).toEqual(before);
  });
});

describe('Ramadan Together, fasting privacy and meal planning', () => {
  it('computes Ramadan context, suhoor/iftar calendar and last ten nights without hardcoded dates', async () => {
    const u = await newUser();
    await call('PATCH', '/deen/preferences', { token: u.token, body: { locationMode: 'manual', latitude: 21.4225, longitude: 39.8262, timeZone: 'Asia/Riyadh', method: 'UmmAlQura', hijriMethod: 'umm_al_qura' } });
    const cal = await call('GET', '/deen/ramadan/calendar?year=1447', { token: u.token });
    expect(cal.status).toBe(200);
    expect(cal.body.start).toBe('2026-02-18');
    expect(cal.body.days.length).toBeGreaterThanOrEqual(29);
    expect(cal.body.days[0].formatted.fajr).toMatch(/5:/);
    expect(cal.body.days[0].formatted.maghrib).toMatch(/6:/);
    expect(cal.body.notice).toContain('moon sighting');
    const dash = await call('GET', '/deen/ramadan/dashboard', { token: u.token });
    expect(dash.status).toBe(200);
    expect(dash.body.dailyReflection?.title).toBeTruthy();
    expect(dash.body.timings.available).toBe(true);
    expect(dash.body.timings.formatted.suhoorEnds).toBeTruthy();
    expect(dash.body.timings.formatted.iftar).toBeTruthy();
    expect(dash.body.reviewNotice).toContain('qualified scholarly review');
    const plan = await call('PUT', '/deen/ramadan/plan', { token: u.token, body: { plan: { quranJuz: 1, charity: 'weekly', iftarHosting: 'family' } } });
    expect(plan.status).toBe(200);
    expect((await call('GET', '/deen/ramadan/plan', { token: u.token })).body.plan.quranJuz).toBe(1);
    const lastTen = await call('GET', '/deen/ramadan/last-ten', { token: u.token });
    expect(lastTen.body.nights.length).toBeGreaterThanOrEqual(9);
    expect(lastTen.body.nights[0].night).toBe(21);
    expect(lastTen.body.notice).toContain('not dated');
    const saved = await call('PUT', '/deen/ramadan/last-ten/plan', { token: u.token, body: { plan: { qiyam: ['27'] } } });
    expect(saved.status).toBe(200);
    // Offset shifts the calculated dates for local moon sighting.
    await call('PATCH', '/deen/preferences', { token: u.token, body: { hijriOffsetDays: 1 } });
    const shifted = await call('GET', '/deen/ramadan/calendar?year=1447', { token: u.token });
    expect(shifted.body.days[0].day).not.toBe(cal.body.days[0].day);
    const eid = await call('GET', '/deen/eid', { token: u.token });
    expect(eid.body.eids[0].name).toMatch(/Eid al-/);
    expect(eid.body.cardKeys.length).toBeGreaterThan(4);
  });

  it('keeps fasting records private by default and only exposes explicitly shared entries', async () => {
    const { a, b } = await pair();
    const today = day(0);
    const rec = await call('PUT', '/deen/fasting', { token: a.token, body: { day: today, kind: 'ramadan', status: 'missed', note: 'PRIVATE-HEALTH-INFO' } });
    expect(rec.status).toBe(200);
    expect(rec.body.visibility).toBe('private');
    const bDefault = await call('GET', '/deen/fasting', { token: b.token });
    expect(JSON.stringify(bDefault.body)).not.toContain('PRIVATE-HEALTH-INFO');
    const bSharedRequest = await call('GET', '/deen/fasting?includeShared=1', { token: b.token });
    expect(JSON.stringify(bSharedRequest.body)).not.toContain('PRIVATE-HEALTH-INFO');
    expect(bSharedRequest.body.shared).toEqual([]);
    expect((await call('GET', '/deen/fasting', { token: a.token })).body.items[0].status).toBe('missed');
    // Explicit sharing exposes only the chosen entry.
    const share = await call('PATCH', `/deen/fasting/${rec.body.id}`, { token: a.token, body: { visibility: 'shared', status: 'fasted', note: null } });
    expect(share.body.visibility).toBe('shared');
    const bShared = await call('GET', '/deen/fasting?includeShared=1', { token: b.token });
    expect(bShared.body.shared).toHaveLength(1);
    expect(bShared.body.shared[0]).toMatchObject({ status: 'fasted', mine: false });
    expect(JSON.stringify(bShared.body)).not.toContain('PRIVATE-HEALTH-INFO');
    const alcohol = await newUser();
    expect((await call('DELETE', `/deen/fasting/${rec.body.id}`, { token: alcohol.token })).status).toBe(404);
    const summary = await call('GET', '/deen/fasting/summary', { token: a.token });
    expect(summary.body.counts.ramadan_fasted).toBe(1);
    expect(summary.body.notice).toContain('never shown as failure');
    expect((await call('DELETE', `/deen/fasting/${rec.body.id}`, { token: a.token })).status).toBe(204);
  });

  it('supports shared meal planning, grocery list, recipes and produces no religious rewards', async () => {
    const { a, b } = await pair();
    const recipes = await call('GET', '/deen/meals/recipes', { token: a.token });
    expect(recipes.body.items.length).toBeGreaterThanOrEqual(6);
    expect(recipes.body.items[0].allergens.length).toBeGreaterThan(0);
    expect(recipes.body.items[0].foodSafety.length).toBeGreaterThan(10);
    const meal = await call('POST', '/deen/meals', { token: a.token, body: { day: day(0), meal: 'iftar', title: 'Lentil soup', recipeKey: 'lentil-soup', servings: 2, assignedTo: a.id, guestCount: 2 } });
    expect(meal.status).toBe(201);
    const byB = await call('GET', '/deen/meals', { token: b.token });
    expect(byB.body.items[0]).toMatchObject({ title: 'Lentil soup', assignedTo: a.id, guestCount: 2 });
    const edited = await call('PATCH', `/deen/meals/${meal.body.id}`, { token: b.token, body: { assignedTo: b.id, servings: 4 } });
    expect(edited.body.servings).toBe(4);
    const grocery = await call('POST', '/deen/meals/groceries', { token: a.token, body: { label: 'Red lentils', quantity: '1 kg' } });
    expect(grocery.status).toBe(201);
    const checked = await call('PATCH', `/deen/meals/groceries/${grocery.body.id}`, { token: b.token, body: { checked: true } });
    expect(checked.body.checked).toBe(true);
    const other = await pair();
    expect((await call('POST', '/deen/meals', { token: other.a.token, body: { day: day(0), meal: 'suhoor', title: 'Oats' } })).body.title).toBe('Oats');
    expect((await call('GET', '/deen/meals', { token: other.a.token })).body.items).toHaveLength(1);
    await call('DELETE', `/deen/meals/${meal.body.id}`, { token: b.token });
    expect((await call('GET', '/deen/meals', { token: a.token })).body.items).toEqual([]);
    // Shared Ramadan plan is couple-scoped and editable by both.
    const shared = await call('PUT', '/deen/ramadan/shared-plan', { token: a.token, body: { plan: { iftarDays: [1, 3] } } });
    expect(shared.status).toBe(200);
    const seenByB = await call('GET', '/deen/ramadan/shared-plan', { token: b.token });
    expect(seenByB.body.plan.iftarDays).toEqual([1, 3]);
    expect((await call('GET', '/deen/ramadan/shared-plan', { token: other.a.token })).body.plan).toEqual({});
  });
});

describe('Islamic calendar, learning, activities, pilgrimage, charity and Zakat planning', () => {
  it('calculates the Islamic calendar with occasions and private/shared personal events', async () => {
    const { a, b } = await pair();
    const calendar = await call('GET', '/deen/calendar?month=2026-03', { token: a.token });
    expect(calendar.status).toBe(200);
    expect(calendar.body.days).toHaveLength(31);
    expect(calendar.body.hijriToday.monthName).toBeTruthy();
    expect(calendar.body.upcoming.some((u: { name: string }) => /Ramadan|Eid/.test(u.name))).toBe(true);
    expect(calendar.body.notice).toContain('moon sighting');
    const add = await call('POST', '/deen/calendar/events', { token: a.token, body: { title: 'Family iftar', hijriMonth: 9, hijriDay: 10, visibility: 'private', note: 'PRIVATE' } });
    expect(add.status).toBe(201);
    expect((await call('GET', '/deen/calendar/events', { token: b.token })).body.items).toEqual([]);
    const shared = await call('POST', '/deen/calendar/events', { token: a.token, body: { title: 'Quran study', day: '2026-12-20', visibility: 'shared' } });
    expect(shared.status).toBe(201);
    expect((await call('GET', '/deen/calendar/events', { token: b.token })).body.items).toHaveLength(1);
  });

  it('serves learning collections with private progress and published editorial-only activities', async () => {
    const { a, b } = await pair();
    const learning = await call('GET', '/deen/learning', { token: a.token });
    expect(learning.status).toBe(200);
    expect(learning.body.items.length).toBe(10);
    const col = await call('GET', '/deen/learning/mercy', { token: a.token });
    expect(col.body.lessons.length).toBeGreaterThanOrEqual(2);
    const lesson = col.body.lessons[0];
    const saved = await call('PUT', `/deen/learning/lessons/${lesson.id}/progress`, { token: a.token, body: { saved: true, completed: true, reflection: 'PRIVATE-LESSON-REFLECTION' } });
    expect(saved.status).toBe(200);
    expect(saved.body.lesson.completedAt).toBeTruthy();
    expect(JSON.stringify((await call('GET', '/deen/learning/mercy', { token: b.token })).body)).not.toContain('PRIVATE-LESSON-REFLECTION');
    expect((await call('GET', '/deen/learning', { token: a.token })).body.items[0].completedCount + (await call('GET', '/deen/learning', { token: a.token })).body.items[1].completedCount).toBeGreaterThan(0);
    const activities = await call('GET', '/deen/activities', { token: a.token });
    expect(activities.body.items.length).toBeGreaterThan(10);
    expect(activities.body.items.some((x: { classification: string }) => x.classification === 'sunnah')).toBe(false);
    expect(activities.body.notice).toContain('no religious merit score');
    const suggested = await call('POST', '/deen/activities/kind-note/action', { token: a.token, body: { action: 'suggest' } });
    expect(suggested.status).toBe(200);
    expect(suggested.body.statusForCouple).toBe('suggested');
    expect((await call('GET', '/deen/activities', { token: b.token })).body.items.find((x: { key: string }) => x.key === 'kind-note').statusForCouple).toBe('suggested');
    const completed = await call('POST', '/deen/activities/kind-note/action', { token: b.token, body: { action: 'complete', reflection: 'She loved it.' } });
    expect(completed.body.statusForCouple).toBe('completed');
  });

  it('supports Hajj/Umrah planning, private checklists, savings and charity privacy', async () => {
    const { a, b } = await pair();
    const plan = await call('POST', '/deen/pilgrimage/plans', { token: a.token, body: { kind: 'umrah', title: 'Our Umrah', targetDate: '2027-04-01', checklist: [{ id: 'c1', label: 'Passports', done: false, owner: 'mine' }, { id: 'c2', label: 'Book flights', done: false, owner: 'shared' }] } });
    expect(plan.status).toBe(201);
    const seenByB = await call('GET', '/deen/pilgrimage', { token: b.token });
    const p = seenByB.body.plans[0];
    expect(p.checklist.map((i: { id: string }) => i.id)).toEqual(['c2']);
    expect(p.checklist[0].owner).toBe('shared');
    // Partner adds a shared item; creator's private passport item survives merge.
    await call('PATCH', `/deen/pilgrimage/plans/${plan.body.id}`, { token: b.token, body: { checklist: [{ id: 'c2', label: 'Book flights', done: true, owner: 'shared' }, { id: 'c3', label: 'Vaccinations', done: false, owner: 'myself' as never }] } });
    const seenByA = (await call('GET', '/deen/pilgrimage', { token: a.token })).body.plans[0];
    expect(seenByA.checklist.length).toBeGreaterThanOrEqual(2);
    expect(seenByA.checklist.some((i: { id: string }) => i.id === 'c1')).toBe(true);
    expect((await call('GET', '/deen/pilgrimage', { token: a.token })).body.notice).toContain('qualified religious review');
    expect((await call('GET', '/deen/pilgrimage', { token: a.token })).body.resources[0].url).toContain('haj.gov.sa');
    // Savings with private contributions by default.
    const goal = await call('POST', '/deen/pilgrimage/savings', { token: a.token, body: { kind: 'umrah', title: 'Umrah fund', targetMinor: 500_000, currency: 'USD', targetDate: '2027-04-01' } });
    expect(goal.status).toBe(201);
    await call('POST', `/deen/pilgrimage/savings/${goal.body.id}/contributions`, { token: a.token, body: { amountMinor: 10_000, note: 'PRIVATE-AMOUNT' } });
    const bGoals = (await call('GET', '/deen/pilgrimage/savings', { token: b.token })).body.items;
    expect(bGoals[0].totalSharedMinor).toBe(0);
    expect(JSON.stringify(bGoals)).not.toContain('PRIVATE-AMOUNT');
    await call('POST', `/deen/pilgrimage/savings/${goal.body.id}/contributions`, { token: b.token, body: { amountMinor: 25_000, visibility: 'shared' } });
    const bAfter = (await call('GET', '/deen/pilgrimage/savings', { token: b.token })).body.items[0];
    expect(bAfter.totalSharedMinor).toBe(25_000);
    expect(bAfter.myContributionMinor).toBe(25_000);
    expect(bAfter.contributions.some((c: { note: string | null }) => c.note === 'PRIVATE-AMOUNT')).toBe(false);
    // Sadaqah Together.
    const intention = await call('POST', '/deen/charity/intentions', { token: a.token, body: { title: 'Sadaqah jar', category: 'sadaqah', currency: 'USD', targetMinor: 50_000, visibility: 'shared' } });
    expect(intention.status).toBe(201);
    const privateC = await call('POST', '/deen/charity/contributions', { token: a.token, body: { intentionId: intention.body.id, amountMinor: 5_000, currency: 'USD', note: 'PRIVATE-GIFT' } });
    expect(privateC.body.visibility).toBe('private');
    expect(JSON.stringify((await call('GET', '/deen/charity', { token: b.token })).body)).not.toContain('PRIVATE-GIFT');
    const sharedC = await call('POST', '/deen/charity/contributions', { token: a.token, body: { intentionId: intention.body.id, amountMinor: 4_000, currency: 'USD', visibility: 'shared' } });
    expect(sharedC.body.visibility).toBe('shared');
    const bCharity = (await call('GET', '/deen/charity', { token: b.token })).body;
    expect(bCharity.intentions[0].totalSharedMinor).toBe(4_000);
    expect(JSON.stringify(bCharity)).not.toContain('PRIVATE-GIFT');
    expect(bCharity.notice).toContain('No donations are processed');
    // Zakat planning foundation is private and clearly non-authoritative.
    const zakat = await call('POST', '/deen/zakat/plans', {
      token: a.token, body: { yearLabel: '1448', currency: 'USD', assets: [{ category: 'cash', label: 'Savings', valueMinor: 1_000_000 }], liabilities: [{ label: 'Debt', valueMinor: 200_000 }], assumptions: { nisabBasis: 'gold', goldPriceMinor: 7_500, ratePercent: 2.5, notes: 'User estimate' } },
    });
    expect(zakat.status).toBe(201);
    expect(zakat.body.estimateMinor).toBe(20_000);
    expect(zakat.body.notice).toContain('not a ruling');
    expect(zakat.body.notice).toContain('scholarly interpretation');
    expect((await call('GET', '/deen/zakat', { token: b.token })).body.items).toEqual([]);
    expect((await call('GET', '/deen/zakat?includeShared=1', { token: b.token })).body.shared).toEqual([]);
  });

  it('prepares private seasonal, reminder and offline metadata and shared Eid greetings', async () => {
    const { a, b } = await pair();
    const actions = await call('GET', '/deen/home-actions', { token: a.token });
    expect(actions.status).toBe(200);
    expect(actions.body.objects.length).toBeGreaterThan(0);
    const seasonal = await call('GET', '/home/seasonal', { token: a.token });
    expect(seasonal.body.themes.map((t: { key: string }) => t.key)).toEqual(expect.arrayContaining(['ramadan-nights', 'eid-celebration']));
    expect(seasonal.body.notice).toContain('never unlocked by prayers');
    const apply = await call('PUT', '/home/seasonal', { token: a.token, body: { themeKey: 'ramadan-nights', enabled: true } });
    expect(apply.status).toBe(200);
    expect((await call('GET', '/deen/home-actions', { token: b.token })).body.seasonal).toMatchObject({ themeKey: 'ramadan-nights', enabled: true });
    const off = await call('GET', '/deen/offline/manifest', { token: a.token });
    expect(off.body.version).toBe('deen-offline-v2');
    expect(off.body.quran.ayahCount).toBe(6236);
    expect(off.body.quran.textSha256).toMatch(/^[0-9a-f]{64}$/);
    // Eid greeting goes to spouse only.
    const greeting = await call('POST', '/deen/eid/greetings', { token: a.token, body: { kind: 'eid_al_fitr', message: 'Taqabbal Allahu minna wa minkum', cardKey: 'eid-lantern' } });
    expect(greeting.status).toBe(201);
    const eidB = await call('GET', '/deen/eid', { token: b.token });
    expect(eidB.body.greetings.some((g: { message: string }) => g.message.includes('Taqabbal'))).toBe(true);
    const before = (await call('GET', '/notifications', { token: b.token })).body.items.length;
    const stranger = await newUser();
    expect((await call('POST', '/deen/eid/greetings', { token: stranger.token, body: { kind: 'eid_al_fitr', message: 'hi', cardKey: 'eid-lantern' } })).status).toBe(403);
    expect((await call('GET', '/notifications', { token: b.token })).body.items.length).toBe(before);
  });
});

describe('Content review workflow, sources and administration boundaries', () => {
  it('enforces source and approval requirements before sensitive religious content is published', async () => {
    const u = await newUser('Admin');
    await testEnv.DB.prepare("INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?, 'owner', 1)").bind(u.id).run();
    // Public catalogue never exposes unreviewed or unpublished items.
    expect((await call('GET', '/deen/content/dua%3Aleave-home', { token: u.token })).status).toBe(200);
    const source = await call('POST', '/admin/deen/sources', { token: u.token, body: { id: 'test-source', kind: 'reference', title: 'Test reference', license: 'Link only', verificationStatus: 'cited', referenceFormat: 'citation' } });
    expect(source.status).toBe(201);
    const created = await call('POST', '/admin/deen/content', { token: u.token, body: { id: 'marriage-test', contentType: 'marriage_lesson', classification: 'scholarly', title: 'A sensitive marriage ruling draft', body: 'Draft text for review', sourceId: 'test-source', sourceReference: 'Test source 1:1' } });
    expect(created.status).toBe(201);
    expect(created.body.workflowStatus).toBe('source_verification_pending');
    expect((await call('GET', '/deen/content/marriage-test', { token: u.token })).status).toBe(404);
    expect((await call('POST', '/admin/deen/content/marriage-test/review', { token: u.token, body: { action: 'verify_source' } })).body.workflowStatus).toBe('source_verified');
    const editorialAttempt = await call('POST', '/admin/deen/content/marriage-test/review', { token: u.token, body: { action: 'approve', approvalKind: 'editorial', notes: 'not enough' } });
    expect(editorialAttempt.status).toBe(409);
    expect(editorialAttempt.body.error.code).toBe('scholarly_review_required');
    const approved = await call('POST', '/admin/deen/content/marriage-test/review', { token: u.token, body: { action: 'approve', approvalKind: 'scholarly', notes: 'Qualified reviewer approved in test' } });
    expect(approved.status).toBe(200);
    expect(approved.body.workflowStatus).toBe('approved');
    expect((await call('GET', '/deen/content/marriage-test', { token: u.token })).status).toBe(404);
    const published = await call('POST', '/admin/deen/content/marriage-test/review', { token: u.token, body: { action: 'publish' } });
    expect(published.status).toBe(200);
    expect(published.body.workflowStatus).toBe('published');
    expect((await call('GET', '/deen/content/marriage-test', { token: u.token })).status).toBe(200);
    // A correction withdraws the published item immediately.
    await call('POST', '/admin/deen/content/marriage-test/review', { token: u.token, body: { action: 'require_correction', notes: 'Fix citation' } });
    expect((await call('GET', '/deen/content/marriage-test', { token: u.token })).status).toBe(404);
    // Editing creates a new version snapshot; rollback produces a draft requiring fresh verification.
    await call('PATCH', '/admin/deen/content/marriage-test', { token: u.token, body: { body: 'Revised draft text' } });
    const versions = await call('GET', '/admin/deen/content/marriage-test/versions', { token: u.token });
    expect(versions.body.items.length).toBeGreaterThan(0);
    const rollback = await call('POST', '/admin/deen/content/marriage-test/rollback', { token: u.token, body: { version: versions.body.items[0].version } });
    expect(rollback.status).toBe(200);
    expect(rollback.body.workflowStatus).toBe('source_verification_pending');
    expect(rollback.body.body).toBe('Draft text for review');
    // Quran text cannot be published without source integrity.
    await call('POST', '/admin/deen/content', { token: u.token, body: { id: 'quran-test', contentType: 'quran_text', classification: 'quran', title: 'Test verse', body: 'test', sourceId: 'test-source' } });
    await call('POST', '/admin/deen/content/quran-test/review', { token: u.token, body: { action: 'verify_source' } });
    const quranApprove = await call('POST', '/admin/deen/content/quran-test/review', { token: u.token, body: { action: 'approve', approvalKind: 'editorial' } });
    expect(quranApprove.status).toBe(409);
  });

  it('blocks unapproved Sunnah labelling and restricts admin tools to permissions without private data', async () => {
    const { a, b } = await pair();
    await testEnv.DB.prepare("INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?, 'content_reviewer', 1)").bind(a.id).run();
    const activities = await call('GET', '/admin/deen/activities', { token: a.token });
    expect(activities.status).toBe(200);
    const pending = activities.body.items.find((x: { key: string }) => x.key === 'sunnah-smile');
    expect(pending.status).toBe('draft');
    const blocked = await call('POST', '/admin/deen/activities/sunnah-smile/review', { token: a.token, body: { action: 'publish', notes: 'looks okay' } });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('scholarly_review_required');
    // Admin endpoints expose counters and catalogue metadata only, never private dua text.
    await call('POST', '/deen/duas', { token: b.token, body: { body: 'ADMIN-MUST-NOT-SEE-THIS', category: 'marriage' } });
    const content = await call('GET', '/admin/deen/content', { token: a.token });
    expect(JSON.stringify(content.body)).not.toContain('ADMIN-MUST-NOT-SEE-THIS');
    const overview = await call('GET', '/admin/deen/overview', { token: a.token });
    expect(overview.status).toBe(200);
    expect(JSON.stringify(overview.body)).not.toContain('ADMIN-MUST-NOT-SEE-THIS');
    // Content reviewer lacks users.manage; ordinary users have no admin access.
    expect((await call('GET', '/admin/deen/sources', { token: b.token })).status).toBe(403);
    // Report and resolution:
    const report = await call('POST', '/deen/content/dua%3Aleave-home/report', { token: b.token, body: { reason: 'incorrect_reference', note: 'Check citation' } });
    expect(report.status).toBe(201);
    const reviewReports = await call('GET', '/admin/deen/reports', { token: a.token });
    expect(reviewReports.status).toBe(403); // content_reviewer lacks support.manage
    await testEnv.DB.prepare("INSERT INTO admin_permissions (role_key,permission) VALUES ('content_reviewer','support.manage')").run();
    const resolved = await call('POST', `/admin/deen/reports/${report.body.id}/resolve`, { token: a.token, body: { action: 'dismiss', note: 'Citation verified' } });
    expect(resolved.status).toBe(204);
  });

  it('dispatches scheduled reminders idempotently and only when enabled', async () => {
    const u = await newUser('Reminder');
    const created = await call('POST', '/deen/reminders', { token: u.token, body: { category: 'dua', label: 'Morning dua', timeMinute: 8 * 60 + 30, days: [0, 1, 2, 3, 4, 5, 6], timeZone: 'UTC', enabled: true } });
    expect(created.status).toBe(201);
    const at = Date.parse('2026-06-15T08:15:00Z'); // a Monday
    const before = (await call('GET', '/notifications', { token: u.token })).body.items.length;
    const first = await sendDeenReminders(testEnv, at);
    expect(first.sent).toBeGreaterThanOrEqual(1);
    const afterFirst = (await call('GET', '/notifications', { token: u.token })).body.items.length;
    expect(afterFirst).toBe(before + 1);
    const second = await sendDeenReminders(testEnv, at + 30 * 60_000);
    expect(second.sent).toBe(0);
    expect((await call('GET', '/notifications', { token: u.token })).body.items.length).toBe(afterFirst);
    // Disabling a category prevents notifications.
    await call('PUT', '/deen/notifications', { token: u.token, body: { preferences: { dua: false } } });
    const prefs = await call('GET', '/deen/notifications', { token: u.token });
    expect(prefs.body.categories.find((x: { key: string }) => x.key === 'dua').enabled).toBe(false);
    // Other user's notification list is unaffected.
    const other = await newUser();
    expect((await call('GET', '/notifications', { token: other.token })).body.items).toEqual([]);
  });
});

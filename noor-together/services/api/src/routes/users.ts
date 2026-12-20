import type { Me, Preferences, Profile } from '@noor-together/types';
import { consentSchema, preferencesSchema, profileSchema } from '@noor-together/validation';
import { isTimeZone } from '@noor-together/shared-utils';
import type { Hono } from 'hono';
import { z } from 'zod';
import { NO_PASSWORD } from '../auth/crypto';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { entitlementsFor } from '../lib/entitlements';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, readBody } from '../lib/http';
import { register } from '../lib/router';
import { coupleSummary } from './couples';

export async function profileOf(env: Env, userId: string): Promise<Profile & { onboardedAt: number | null }> {
  const r = await first<{ display_name: string | null; avatar_media_id: string | null; language: string; time_zone: string; birthday: string | null; onboarded_at: number | null }>(env,
    'SELECT * FROM user_profiles WHERE user_id=?', userId);
  return { displayName: r?.display_name ?? null, avatarMediaId: r?.avatar_media_id ?? null, language: r?.language ?? 'en', timeZone: r?.time_zone ?? 'UTC', birthday: r?.birthday ?? null, onboardedAt: r?.onboarded_at ?? null };
}

const preferenceColumns = {
  appearance: 'appearance', season: 'season', reduceMotion: 'reduce_motion', haptics: 'haptics', quietStart: 'quiet_start',
  quietEnd: 'quiet_end', showPreviews: 'show_previews', shareMood: 'share_mood', mutedCategories: 'muted_categories',
  role: 'role', palette: 'palette',
} as const satisfies Record<keyof Preferences, string>;

export async function preferencesOf(env: Env, userId: string): Promise<Preferences> {
  const r = (await first<Record<string, unknown>>(env, 'SELECT * FROM user_preferences WHERE user_id=?', userId))!;
  return {
    appearance: r.appearance as Preferences['appearance'], season: r.season as Preferences['season'],
    reduceMotion: Boolean(r.reduce_motion), haptics: Boolean(r.haptics),
    quietStart: r.quiet_start as number | null, quietEnd: r.quiet_end as number | null,
    showPreviews: Boolean(r.show_previews), shareMood: Boolean(r.share_mood),
    mutedCategories: JSON.parse(r.muted_categories as string) as string[],
    role: (r.role ?? null) as Preferences['role'], palette: (r.palette ?? 'auto') as Preferences['palette'],
  };
}

export function userRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/users/me', summary: 'Account, profile, preferences, couple and entitlements', auth: 'user' }, requireUser, async (c) => {
    const id = c.get('userId');
    const u = (await first<{ email: string; email_verified: number; password_hash: string; created_at: number }>(c.env, 'SELECT * FROM users WHERE id=?', id))!;
    const { onboardedAt, ...profile } = await profileOf(c.env, id);
    return c.json<Me>({
      user: { id, email: u.email, emailVerified: Boolean(u.email_verified), hasPassword: u.password_hash !== NO_PASSWORD, createdAt: u.created_at },
      profile, onboardedAt,
      preferences: await preferencesOf(c.env, id),
      couple: await coupleSummary(c.env, id),
      entitlements: await entitlementsFor(c.env, id),
    });
  });

  register(app, { method: 'patch', path: '/users/me/profile', summary: 'Update profile', auth: 'user', body: profileSchema }, requireUser, async (c) => {
    const input = await readBody(c, profileSchema);
    if (input.timeZone && !isTimeZone(input.timeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    const columns = { displayName: 'display_name', language: 'language', timeZone: 'time_zone', birthday: 'birthday' } as const;
    const set = (Object.keys(input) as (keyof typeof columns)[]).filter((k) => input[k] !== undefined);
    if (set.length) {
      await run(c.env, `UPDATE user_profiles SET ${set.map((k) => `${columns[k]}=?`).join(',')}, updated_at=? WHERE user_id=?`,
        ...set.map((k) => input[k]), Date.now(), c.get('userId'));
    }
    return c.json({ profile: await profileOf(c.env, c.get('userId')) });
  });

  register(app, { method: 'post', path: '/users/me/onboarding-complete', summary: 'Mark onboarding finished', auth: 'user' }, requireUser, async (c) => {
    const done = await run(c.env, 'UPDATE user_profiles SET onboarded_at=?1, updated_at=?1 WHERE user_id=?2 AND onboarded_at IS NULL', Date.now(), c.get('userId'));
    if (done.meta.changes) await track(c.env, 'onboarding_completed', c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'patch', path: '/settings/preferences', summary: 'Update preferences', auth: 'user', body: preferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, preferencesSchema);
    const keys = (Object.keys(input) as (keyof Preferences)[]).filter((k) => input[k] !== undefined);
    if (keys.length) {
      const value = (k: keyof Preferences) => {
        const v = input[k];
        return Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? Number(v) : v;
      };
      await run(c.env, `UPDATE user_preferences SET ${keys.map((k) => `${preferenceColumns[k]}=?`).join(',')}, updated_at=? WHERE user_id=?`,
        ...keys.map(value), Date.now(), c.get('userId'));
    }
    return c.json({ preferences: await preferencesOf(c.env, c.get('userId')) });
  });

  register(app, { method: 'get', path: '/settings/flags', summary: 'Feature flags', auth: 'public' }, async (c) => {
    const rows = await all<{ key: string; enabled: number }>(c.env, 'SELECT key,enabled FROM feature_flags');
    return c.json({ flags: Object.fromEntries(rows.map((r) => [r.key, Boolean(r.enabled)])) });
  });

  register(app, { method: 'post', path: '/privacy/consents', summary: 'Record a consent decision', auth: 'user', body: consentSchema }, requireUser, async (c) => {
    const input = await readBody(c, consentSchema);
    const statements = [stmt(c.env, 'INSERT INTO user_consents (id,user_id,kind,granted,version,created_at) VALUES (?,?,?,?,?,?)', uid(), c.get('userId'), input.kind, Number(input.granted), input.version, Date.now())];
    if (input.kind === 'ai') {
      statements.push(stmt(c.env, 'INSERT INTO ai_consents (user_id,granted,updated_at) VALUES (?,?,?) ON CONFLICT (user_id) DO UPDATE SET granted=excluded.granted, updated_at=excluded.updated_at', c.get('userId'), Number(input.granted), Date.now()));
    }
    await c.env.DB.batch(statements);
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/privacy/export', summary: 'Everything this account wrote', auth: 'user' }, requireUser, async (c) => {
    const id = c.get('userId');
    await run(c.env, 'INSERT INTO data_export_requests (id,user_id,created_at) VALUES (?,?,?)', uid(), id, Date.now());
    const own = (sql: string) => all(c.env, sql, id);
    // Only this person's own authored content, including from dissolved spaces. Never the spouse's.
    return c.json({
      exportedAt: Date.now(),
      account: await first(c.env, 'SELECT email,created_at FROM users WHERE id=?', id),
      profile: await profileOf(c.env, id),
      preferences: await preferencesOf(c.env, id),
      consents: await own('SELECT kind,granted,version,created_at FROM user_consents WHERE user_id=?'),
      answers: await own('SELECT q.text AS question,a.body,a.created_at FROM question_answers a JOIN daily_questions d ON d.id=a.daily_question_id JOIN questions q ON q.id=d.question_id WHERE a.user_id=?'),
      questionDrafts: await own('SELECT body,updated_at FROM question_drafts WHERE user_id=?'),
      extraAnswers: await own('SELECT a.body,a.created_at FROM question_assignment_answers a WHERE a.user_id=?'),
      savedQuestions: await own('SELECT question_id,created_at FROM saved_questions WHERE user_id=?'),
      favoriteQuestions: await own('SELECT question_id,created_at FROM question_favorites WHERE user_id=?'),
      moods: await own('SELECT mood,note,intensity,support_preference,visibility,created_at FROM mood_entries WHERE user_id=? AND deleted_at IS NULL'),
      reflections: await own('SELECT body,visibility,created_at,updated_at FROM emotional_reflections WHERE user_id=?'),
      connectionReflections: await own('SELECT source_type,source_id,body,visibility,created_at FROM connection_reflections WHERE user_id=?'),
      loveNotes: await own("SELECT title,body,stationery_key,status,created_at,opened_at FROM love_notes WHERE author_id=? AND deleted_at IS NULL"),
      receivedLetters: await all(c.env, "SELECT title,body,stationery_key,delivered_at,opened_at FROM love_notes WHERE couple_id IN (SELECT couple_id FROM couple_members WHERE user_id=?) AND author_id<>? AND status IN ('sent','delivered') AND deleted_at IS NULL", id, id),
      futureLetters: await own('SELECT title,body,deliver_on,status,created_at,delivered_at,opened_at FROM future_letters WHERE author_id=?'),
      appreciations: await own('SELECT prompt_key,body,card_key,created_at FROM appreciations WHERE author_id=?'),
      interactions: await own('SELECT interaction_key,message,delivery_state,reaction,created_at FROM emotional_interactions WHERE sender_id=?'),
      journeyCompletions: await own('SELECT a.title,a.day_number,c.reflection,c.skipped,c.completed_at FROM journey_activity_completions c JOIN journey_activities a ON a.id=c.activity_id WHERE c.user_id=?'),
      ritualCompletions: await own('SELECT ritual_key,local_date,responses,completed_at FROM ritual_completions WHERE user_id=?'),
      relationshipPreferences: await own('SELECT category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE user_id=?'),
      preferenceResponses: await own('SELECT question_key,response,updated_at FROM preference_discovery_responses WHERE user_id=?'),
      messagesSent: await own("SELECT kind,body,created_at,deleted_at FROM messages WHERE sender_id=? AND deleted_at IS NULL"),
      media: await own('SELECT id,mime,bytes,created_at FROM media_assets WHERE owner_id=?'),
    });
  });

  const eventSchema = z.object({ name: z.enum(['onboarding_started', 'subscription_screen_viewed', 'game_started', 'game_completed', 'home_customized', 'memory_created', 'connection_feature_opened', 'connection_notification_interacted', 'connection_journey_started', 'connection_question_opened', 'connection_letter_opened']) });
  register(app, { method: 'post', path: '/users/me/events', summary: 'Content-free product event', auth: 'user', body: eventSchema }, requireUser, async (c) => {
    const { name } = await readBody(c, eventSchema);
    const consent = await first<{ granted: number }>(c.env, "SELECT granted FROM user_consents WHERE user_id=? AND kind='analytics' ORDER BY created_at DESC, rowid DESC LIMIT 1", c.get('userId'));
    if (consent?.granted !== 0) await track(c.env, name, c.get('userId'));
    return c.body(null, 204);
  });
}

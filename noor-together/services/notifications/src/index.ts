/** In-app notifications plus optional push. Previews never contain relationship content. */
import { inQuietHours, minuteInZone } from '@noor-together/shared-utils';

export const categories = [
  'invitation', 'daily_question', 'partner_answer', 'love_note', 'mood', 'game_invite', 'game_turn', 'anniversary',
  'goal', 'calendar', 'memory', 'home', 'deen', 'subscription', 'account',
  'answers_ready', 'interaction', 'appreciation', 'future_letter', 'ritual', 'journey', 'message', 'connection',
  'together', 'postcard', 'voice_letter', 'open_when', 'date_idea', 'studio',
  // Our Deen reminders. Always content-free on the lock screen.
  'salah', 'quran', 'quran_session', 'dua', 'dhikr', 'ramadan', 'learning', 'hijri', 'charity', 'pilgrimage', 'eid',
  // Our Memories (Phase 7). Always neutral on lock screens by default.
  'new_memory', 'album_contribution', 'scrapbook_update', 'time_capsule', 'on_this_day', 'export_completed', 'shared_keepsake',
  // Our Life (Phase 8). Neutral previews; never amounts, titles, addresses or document names.
  'life_calendar', 'life_task', 'life_shopping', 'life_meal', 'life_finance', 'life_savings', 'life_travel',
  'life_date', 'life_review', 'life_maintenance', 'life_document', 'life_family', 'life_decision', 'life_reminder',
] as const;
export type Category = (typeof categories)[number];

/** Lock screen text. Deliberately generic and content-free. */
const preview: Record<Category, string> = {
  invitation: 'You have a pairing update', daily_question: "Today's question is ready", partner_answer: 'Something new to see',
  love_note: 'Something new to see', mood: 'Something new to see', game_invite: 'You have a game invitation',
  game_turn: 'It is your turn', anniversary: 'A date is coming up', goal: 'A shared goal changed',
  calendar: 'You have an upcoming event', memory: 'Something new to see', home: 'Your home has an update',
  deen: 'A gentle reminder', subscription: 'Your subscription changed', account: 'Your couple space changed',
  answers_ready: 'Both answers are ready', interaction: 'Something new to see', appreciation: 'Something new to see',
  future_letter: 'A letter is ready to open', ritual: 'A gentle ritual reminder', journey: 'A journey has an update',
  message: 'You have a new message', connection: 'Something new to see',
  together: 'Together Time', postcard: 'A postcard arrived', voice_letter: 'A voice letter arrived',
  open_when: 'A sealed letter is waiting', date_idea: 'A date idea was shared', studio: 'Something new to see',
  salah: 'A gentle prayer reminder', quran: 'A gentle reading reminder', quran_session: 'A shared listening invitation',
  dua: 'A gentle reminder', dhikr: 'A gentle reminder', ramadan: 'Ramadan Together', learning: 'A learning reminder', hijri: 'An upcoming date',
  charity: 'A shared plan was updated', pilgrimage: 'A planning reminder', eid: 'Eid Together',
  new_memory: 'Something new to see', album_contribution: 'An album has something new', scrapbook_update: 'A shared scrapbook changed',
  time_capsule: 'A time capsule is ready', on_this_day: 'A memory from this day', export_completed: 'Your keepsake is ready',
  shared_keepsake: 'A keepsake was shared with you',
  life_calendar: 'Your shared calendar changed', life_task: 'A shared task changed', life_shopping: 'A shared list was updated',
  life_meal: 'A meal plan was updated', life_finance: 'A shared financial plan was updated', life_savings: 'A savings goal was updated',
  life_travel: 'A trip plan was updated', life_date: 'A date plan was updated', life_review: 'A planning session is ready',
  life_maintenance: 'A home reminder is coming up', life_document: 'A shared document changed', life_family: 'A family plan was updated',
  life_decision: 'A shared decision is waiting', life_reminder: 'A gentle reminder',
};

/** Categories whose notification copy stays neutral unless the user opts in to previews. */
export const neutralOnly: readonly Category[] = ['love_note', 'mood', 'answers_ready', 'interaction', 'appreciation', 'future_letter', 'message', 'connection', 'partner_answer', 'memory', 'together', 'postcard', 'voice_letter', 'open_when', 'date_idea', 'studio', 'deen', 'salah', 'quran', 'quran_session', 'dua', 'dhikr', 'ramadan', 'learning', 'hijri', 'charity', 'pilgrimage', 'eid', 'new_memory', 'album_contribution', 'scrapbook_update', 'time_capsule', 'on_this_day', 'export_completed', 'shared_keepsake', 'anniversary',
  'life_calendar', 'life_task', 'life_shopping', 'life_meal', 'life_finance', 'life_savings', 'life_travel', 'life_date', 'life_review', 'life_maintenance', 'life_document', 'life_family', 'life_decision', 'life_reminder'];

export interface PushJob { notificationId: string }
export interface NotificationEnv {
  DB: D1Database;
  PUSH_QUEUE?: Queue<PushJob>;
  EXPO_PUSH_ENABLED?: string;
}

export async function notify(
  env: NotificationEnv,
  input: { userId: string; coupleId: string | null; category: Category; route?: string },
): Promise<string | null> {
  const [prefs, explicit] = await Promise.all([
    env.DB.prepare('SELECT muted_categories FROM user_preferences WHERE user_id=?').bind(input.userId).first<{ muted_categories: string }>(),
    env.DB.prepare('SELECT category, enabled FROM notification_preferences WHERE user_id=?').bind(input.userId).all<{ category: string; enabled: number }>(),
  ]);
  if (prefs && (JSON.parse(prefs.muted_categories) as string[]).includes(input.category)) return null;
  const decision = explicit.results?.find((r) => r.category === input.category);
  if (decision && !decision.enabled) return null;
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO notifications (id,user_id,couple_id,category,route,created_at) VALUES (?,?,?,?,?,?)')
    .bind(id, input.userId, input.coupleId, input.category, input.route ?? null, Date.now()).run();
  await env.PUSH_QUEUE?.send({ notificationId: id });
  return id;
}

/** Queue consumer step. Sends through Expo's push service, which forwards to APNs and FCM. */
export async function deliver(env: NotificationEnv, job: PushJob, now = Date.now()): Promise<void> {
  const row = await env.DB.prepare(
    `SELECT n.category, n.route, n.user_id, p.time_zone, pr.quiet_start, pr.quiet_end, pr.notify_privacy, pr.show_previews
     FROM notifications n JOIN user_profiles p ON p.user_id=n.user_id JOIN user_preferences pr ON pr.user_id=n.user_id
     WHERE n.id=?`,
  ).bind(job.notificationId).first<{ category: Category; route: string | null; user_id: string; time_zone: string; quiet_start: number | null; quiet_end: number | null; notify_privacy: number; show_previews: number }>();
  if (!row) return;
  const log = (status: 'sent' | 'skipped' | 'failed', detail: string) =>
    env.DB.prepare('INSERT INTO notification_delivery_logs (id,notification_id,status,detail,created_at) VALUES (?,?,?,?,?)')
      .bind(crypto.randomUUID(), job.notificationId, status, detail, now).run();

  const flag = await env.DB.prepare("SELECT enabled FROM feature_flags WHERE key='push.delivery'").first<{ enabled: number }>();
  if (env.EXPO_PUSH_ENABLED !== 'true' || !flag?.enabled) return void (await log('skipped', 'push_disabled'));
  if (inQuietHours(minuteInZone(now, row.time_zone), row.quiet_start, row.quiet_end)) return void (await log('skipped', 'quiet_hours'));

  const { results } = await env.DB.prepare('SELECT token FROM push_tokens WHERE user_id=?').bind(row.user_id).all<{ token: string }>();
  if (!results.length) return void (await log('skipped', 'no_device'));
  const template = await env.DB.prepare('SELECT title, body FROM notification_templates WHERE category=?').bind(row.category).first<{ title: string; body: string }>();
  // Neutral copy by default: lock-screen previews never contain shared content unless the user opted in.
  const neutral = row.notify_privacy === 1 || neutralOnly.includes(row.category);
  const body = neutral ? preview[row.category] : (template?.body ?? preview[row.category]);
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(results.map((r) => ({ to: r.token, title: neutral ? 'NOOR Together' : (template?.title ?? 'NOOR Together'), body, data: { route: row.route } }))),
  });
  await log(response.ok ? 'sent' : 'failed', `http_${response.status}`);
  if (!response.ok) throw new Error('push_failed');
}

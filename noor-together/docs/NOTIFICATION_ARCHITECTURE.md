# Notification Architecture

## Categories

Existing categories remain. Phase 4 adds: `answers_ready`, `interaction`, `appreciation`, `future_letter`, `ritual`, `journey`, `message`, `connection`. Notification center rows live in `notifications`; per-user opt-outs live in `notification_preferences` and also mirror into `user_preferences.muted_categories` for backwards compatibility.

## Privacy-first defaults

- Lock-screen/push copy is **neutral by default**: generic titles/bodies from `services/notifications` ("Something new to see", "A letter is ready to open", "You have a new message"). No answers, letter bodies, mood notes, message text, question text or names of sensitive content ever enter push payloads or notification rows.
- `user_preferences.notify_privacy` (default on) forces neutral copy even if a template is customized. `neutralOnly` categories (`love_note`, `mood`, `answers_ready`, `interaction`, `appreciation`, `future_letter`, `message`, `connection`, `partner_answer`, `memory`) remain neutral regardless.
- Templates live in `notification_templates` (admin-manageable) and are used only for opted-in, non-neutral categories when `notify_privacy` is off.
- Deep links use allow-listed in-app routes (e.g. `/connect/question`, `/connect/received-letter?note=…`, `/connect/rituals`, `/connect/chat`) validated by `safeRoute` before navigation.

## Delivery

- `notify()` checks muted categories + explicit preference rows, inserts an in-app notification and enqueues `{ notificationId }` to `PUSH_QUEUE`.
- Queue consumer `deliver()` checks: `push.delivery` feature flag, `EXPO_PUSH_ENABLED`, user's time zone quiet hours (`quiet_start`/`quiet_end`, default none), registered device tokens. Sends through Expo push service (APNs/FCM) when configured; delivery outcome logged in `notification_delivery_logs`. Unconfigured Expo push logs `skipped push_disabled` (no false claims).
- **Duplicate prevention:** scheduled reminders check for an existing notification of the same category since local morning window; notifications are generated once per action; `answer_revealed` dedupe key protects rewards not notifications; messages each create one notification.

## Scheduled reminders (opt-in, gentle, time-zone aware)

- Cron trigger `0 * * * *` runs `sendConnectionReminders(env, now)` in `services/background-jobs`.
- Reminders are **opt-in**: `daily_question` and `ritual` default to OFF. Only users with an explicit `notification_preferences.enabled = 1` row receive them.
- At 08:00 local time (`user_profiles.time_zone`): daily question reminder if enabled and not muted; `ritual` reminder if enabled, not muted, and an enabled ritual has `reminder_minute / 60 == 8`. One reminder per category per roughly 20h window.
- Future letters are delivered by `deliverDueFutureLetters` hourly (and in daily housekeeping), not by reminder logic. Delivery creates one notification for the recipient.
- No "streak expiring", "spouse ignoring you" or guilt-inducing notification copy exists anywhere.

## Grouping, quiet hours and controls

- Users control every Phase 4 category in Connect → Connection notifications and in general notification preferences (`GET/PATCH /connection/settings`, `muted_categories`).
- Quiet hours (start/end minutes after local midnight) apply to push delivery in `services/notifications`. They do not drop in-app records.
- Device management: `POST /notifications/devices`, `DELETE /notifications/devices` on sign-out; tokens move to the latest signed-in user on the device.
- `POST /notifications/:id/read` marks read and stores the content-free product event `notification_opened`; notification center list supports pagination and mark-all-read.

## Testing and limits

- API tests cover neutral notification creation and non-disclosure of letter/answer content, opt-in reminder creation once per day, and connection settings toggles.
- Real Expo push delivery is built but not verified against live Expo/APNs/FCM credentials in this environment.
- Grouping on the device (Android notification channels / iOS thread identifiers) is not yet configured natively; in-app grouping is by category.

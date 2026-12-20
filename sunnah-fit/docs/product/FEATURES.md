# Product features

Sunnah Fit combines personalized fitness coaching, AI calorie tracking, AI food recognition, halal meal planning, Ramadan fitness, Islamic fasting, prayer-aware scheduling, habit building and health analytics. Phase 1 delivers the foundation and working local flows; later phases deepen each feature.

## Status legend

- **Working (local):** functional end-to-end on device with local persistence.
- **Functional demo:** UI and local logic work, but the underlying service is explicitly a demonstration.
- **UI-only / preview:** polished initial screen or preview; controls navigate or explain upcoming status.
- **Pending integration:** interface and database/navigation foundation prepared; external service not connected.

## 1. Authentication & onboarding

- **Working (local):** demo account flow (offline-capable), email register/login via local API, session token in SecureStore, sign out, account deletion, forgot-password acknowledgement, polished sign-in/sign-up/forgot/reset/verify screens.
- **Pending integration:** Google/Apple OAuth (501), email verification/reset delivery (501), Better Auth replacement path.
- **Working (local):** 25-step onboarding (Welcome, Name, Age, Gender + calculation preference, Height ruler, Weight ruler, Goal cards, Target weight, Activity level, Experience, Equipment, Location, Frequency, Duration, Diet, Allergies, Cuisines, Budget, Fasting preferences, Prayer integration, Sleep schedule, Notification preferences, Units, Preparing plan animation, Summary). Progress saved after each step, skippable optional steps, conditional skip of target weight for non-weight goals, demo targets clearly labelled.

## 2. Home dashboard

- **Working (local):** profile avatar, greeting (`Assalamu Alaikum, Thufail`), date + optional sample Hijri date, notification badge, coach shortcut, weekly date strip with swipe/completion dots/jump-to-today, calorie ring (Skia) with remaining/consumed/target/separate activity calories, protein/carbs/fat bars, quick actions (Scan, Log meal, Add water, Start workout), expandable sample prayer card, today's workout with original illustration and start/details, hydration with +250 ml/custom sheet, AI coach preview, daily activity (steps/minutes/sleep/energy/weight), weekly overview bars + consistency, dashboard customization (hide/reorder/reset, persisted). All totals derived from records via `computeDashboard`.
- **Functional demo:** prayer schedule/countdown (sample), coach preview (demo), activity/sleep/weight seeded data.
- **Pending integration:** accurate prayer calculation, HealthKit/Health Connect activity data, real AI coach.

## 3. Nutrition

- **Working (local):** date selector, calorie summary, macro breakdown, meal timeline (breakfast/lunch/dinner/snacks; Suhoor/Iftar/snack in Ramadan mode), food search with category filters, serving & quantity selection, add to meal/date, delete entries, water tracking, recent foods, favourites (toggle persisted), meal history (30 days), 7-day nutrition report with charts, create custom food, meal planner preview, shopping list preview (local checkboxes).
- **Functional demo:** seeded food nutrition values (all marked demonstration estimates), AI meal suggestions (sample).
- **UI-only / preview:** create recipe, saved meals, full meal planner/grocery automation, personalised targets.
- **Pending integration:** verified nutrition database, barcode/label databases, real AI meal planning, recipes, grocery list persistence.

## 4. AI Food Scanner

- **Working (local):** full-screen camera with permission handling, framing guides, flash/torch, gallery upload, capture, close; modes Food/Barcode/Label/Text description; captured image preview; scanning animation; sample detected foods; portion multiplier; editable ingredients (remove); add missing food; confidence indicator; choose meal type; confirm to diary; retake.
- **Functional demo:** all analysis is clearly marked sample data (biryani + raita); no upload, no real recognition.
- **Pending integration:** `FoodRecognitionProvider` real implementation, barcode database, nutrition label OCR, image upload pipeline with privacy controls.

## 5. Fitness

- **Working (local):** weekly progress ring/streak, recommended workout, continue/resume active session or repeat last, 8 programs with details, 24-exercise library with search/muscle filters and details/instructions/tips, muscle group grid, duration/level/location/equipment filters, active workout player (exercise placeholder, sets, reps stepper, weight input, previous performance, complete set, timestamp rest timer with skip, pause/resume, skip exercise, replace exercise, finish confirmation, leave & resume), completion summary, workout history, saved workouts, custom workout builder, personal records.
- **Functional demo:** seeded program/exercise content, estimated calories burned, original motion-guide placeholders (no inaccurate demos).
- **Pending integration:** licensed exercise media, adaptive programming, HealthKit/Health Connect.

## 6. Ramadan & fasting

- **Working (local):** Ramadan mode toggle (deep emerald/gold theme, dashboard/nutrition adaptation, Suhoor/Iftar meal structure), Ramadan overview (day 12/30 sample, Hijri sample, fasting progress ring, countdown, eating window, daily nutrition, evening hydration, suggested gentle workout, sample prayer schedule, challenge progress), Suhoor and Iftar logging screens, meal planner preview, Ramadan workouts, sample 30-day calendar, fasting history, preferences (mode, preferred days, rest-day visibility, reminders), progress screen with Premium preview, private Eid summary; general fasting hub with today's check-in (fasted/rest day no penalty/excused), categories (Ramadan, Mon/Thu, white days, Shawwal, Arafah, Ashura, makeup, custom), history and preferences.
- **Functional demo:** all prayer/Hijri/fasting dates/times are sample data; calendar sample statuses.
- **Pending integration:** accurate prayer engine, moon-sighting adjustments, local reminders, advanced Ramadan programs.

## 7. AI Personal Coach

- **Working (local):** full-screen conversation, four selectable personalities (Zayd, Rayyan, Amina, Maryam) with original avatars, persisted conversation, six suggested questions (plus shopping list), text input, attachment control (upcoming explanation), voice placeholder (upcoming explanation), typing indicator, structured rich cards (meal recommendation, workout recommendation, nutrition summary, weekly report, suggested schedule, shopping list, confirmation request), action confirmation dialog for Suhoor logging, schedule preview confirmation, disclaimer.
- **Functional demo:** deterministic local demonstration provider; API mock provider mirrors structured responses with safety guardrails.
- **Pending integration:** real AI providers (server-side), streaming, tool execution, long-term memory, usage-based limits, safety review.

## 8. Progress & analytics

- **Working (local):** period selector 7d/30d/90d/1y/all; weight progress with line chart/tooltips/trend/goal; log weight screen with ruler/date/note and recent entries; nutrition consistency; calorie history; protein history; workout frequency + last 7 days bars; strength PR preview; hydration average; steps & sleep averages; weekly report; monthly report (PremiumGate preview); links to measurements/photos/compare/achievements; weight persistence.
- **Functional demo:** seeded 30-day weight, 7-day activity/sleep/hydration; sample comparison; monthly report sample.
- **UI-only / preview:** body measurements, progress photos (private by default, no upload), transformation comparison (sample data), monthly report gated preview.
- **Pending integration:** private encrypted progress photos, measurements logging, HealthKit/Health Connect.

## 9. Challenges & achievements

- **Working (local):** streak, daily missions with mark-complete persistence, weekly/monthly/Ramadan progress bars, achievement badges (unlocked/progress), activity history from completed workouts, healthy-use disclaimer.
- **Functional demo:** seeded challenge progress/achievements; no points for worship, no public rankings, no extreme diet/exercise incentives.

## 10. Profile, settings & subscription

- **Working (local):** profile with stats/achievements/membership (dev simulation labelled), edit profile (name, goal, age, height, avatar colour), settings quick theme/units, account (sign out, delete, password reset request, connected accounts upcoming explanation), fitness preferences, nutrition preferences (demo targets, diet, cuisines, allergies, meal schedule preview), Islamic preferences (Ramadan mode, prayer card visibility/integration, calculation method sample, location label, Hijri offset, fasting link), appearance (theme, units, languages with coming-soon explanation, sound/haptics/reduced motion), notifications (master permission request on toggle, reminder types), privacy (AI/analytics/health/photo prefs, permission explanations, JSON data export via Share sheet, account deletion), subscription management (current plan, upgrade, manage/restore unavailable messages), support (FAQ accordion, email support/feedback mailto placeholder, legal links).
- **Functional demo:** subscription plans/prices and simulated membership (dev only); support email placeholder.
- **Pending integration:** real account security flows, connected accounts, store subscription management/restore, email/push delivery, live support desk.

## 11. Admin dashboard & marketing website

- **Admin (working with demo data):** 19 routes, server-side signed session + RBAC (6 roles), overview metrics/charts, users, subscriptions, revenue, nutrition database, foods, recipes, exercises, workout programs, meal programs, Ramadan content, AI usage, AI expenses, challenges, notifications, support tickets, audit logs, settings/role matrix. All data demonstration; access denied in production without server session.
- **Website (working static):** 11 routes (home, features, nutrition, fitness, ramadan, pricing, about, contact, privacy, terms, health-disclaimer), responsive premium design, product previews, pricing, FAQ, contact form (prepares mailto; no backend), SEO metadata, sitemap, robots, OG image. No fabricated reviews/testimonials/ratings/download counts.

# Development setup

## Prerequisites

- Node.js 22+ (tested on Node 24.16)
- pnpm 11.21.0 (`corepack enable` or `npm i -g pnpm@11.21.0`)
- Git
- Optional: Xcode (iOS simulator/device), Android Studio (Android emulator/device), Maestro CLI (for the optional E2E smoke flow).

No paid API keys or cloud accounts are required for Phase 1. Everything runs locally with Wrangler's local D1/KV/R2/rate-limit emulation.

## 1. Install

```bash
cd sunnah-fit
pnpm install
```

## 2. Database (local D1)

```bash
pnpm db:migrate:local   # applies packages/database/migrations/0000_… and 0001_phase3_auth_personalization.sql to .wrangler/state
pnpm db:seed:local      # generates dynamic demo SQL + inserts into local D1
```

Reset at any time:

```bash
pnpm db:reset:local
```

Regenerate migrations after schema edits:

```bash
pnpm db:generate
```

## 3. Run applications

### API

```bash
pnpm dev:api
# http://localhost:8787/api/v1/health
```

Optional server secrets go in `apps/api/.dev.vars` (copy `.dev.vars.example`). Local defaults are in `apps/api/wrangler.jsonc`.

### Mobile

```bash
pnpm dev:mobile
# Expo dev server; press i (iOS simulator), a (Android emulator), or scan QR
```

- On first launch choose **Continue as guest** (recommended, local-first), sign in/up with email against the local API, or use **Continue with demo account** in development builds. Google/Apple buttons require credentials from `docs/development/GOOGLE_AUTH_SETUP.md` / `APPLE_AUTH_SETUP.md` and a native dev/release build.
- Email sign-in and account sync require the API running on `http://localhost:8787` (or set `EXPO_PUBLIC_API_URL`). Local email verification/password-reset codes are shown by the dev email provider in non-production builds.
- For native device builds (required for SecureStore/Apple/Face ID/camera/notifications):
  ```bash
  cd apps/mobile
  npx expo prebuild --platform ios --no-install
  cd ios && pod install && cd ..
  npx expo run:ios --device "iPhone 17 Pro" --configuration Release --no-bundler
  ```
  This exact path was executed successfully on an iPhone 17 Pro (iOS 26.5) simulator in Phase 1 (Release build embeds the JS bundle; use `pnpm dev:mobile` with a Debug/dev build for fast refresh). `ios/` and `android/` are generated and gitignored. For Android use `npx expo run:android` with an emulator/device; only the Android Hermes export bundle was verified in Phase 1.
- For a simulator without camera capture, use the scanner's **sample image** or gallery; camera capture needs a physical device.
- Bundle verification without a simulator: `pnpm build:mobile` (exports iOS + Android Hermes bundles to `apps/mobile/dist`).

### Mobile E2E smoke (optional)

With an iOS simulator booted and the app installed (see above), install Maestro CLI (`curl -Ls "https://get.maestro.mobile.dev" | bash`, version 2.14.0 was used) and run:

```bash
cd apps/mobile
maestro test .maestro/smoke.yaml
```

The flow clears app state, completes welcome → demo sign-in → 25-step onboarding → dashboard → adds 250 ml water → stops and relaunches the app to verify onboarding completion and hydration persist. See [TESTING.md](TESTING.md) for details and caveats.

### Admin dashboard

```bash
pnpm dev:admin
# http://localhost:3000
```

- Local development (`NODE_ENV !== production` and `ADMIN_DEMO_MODE !== 'false'`) automatically provides a demo `super_admin` server session so every page can be reviewed.
- To test the login screen locally, set `ADMIN_DEMO_MODE=false` and use password `ADMIN_DEMO_PASSWORD` (default `sunnahfit-admin`) at `/login`.
- Production requires `ADMIN_SESSION_SECRET` (32+ chars) and `ADMIN_DEMO_PASSWORD`, with `ADMIN_DEMO_MODE` unset/false; otherwise access is denied server-side.

### Marketing website

```bash
pnpm dev:website
# http://localhost:3001
```

## 4. Run together

```bash
pnpm dev    # API + admin + website via Turborepo (mobile started separately with pnpm dev:mobile)
```

## 5. Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

See [TESTING.md](TESTING.md) for the exact verification performed in this environment.

## 6. Brand assets

```bash
pnpm assets:generate   # regenerates PNG icons/splash/wordmark from SVG sources using sharp
```

Source SVGs live in `assets/branding/`. Generated mobile images go to `apps/mobile/assets/images/`; website/admin icons go to their `public/` folders.

## 7. Common troubleshooting

- **pnpm command not found / broken shim:** use `corepack enable` or `npx pnpm@11.21.0 <command>`.
- **D1 migration prompt:** Wrangler falls back to “yes” in non-interactive shells; for scripting set `CI=1` or pipe `yes`.
- **Metro cache after env/config change:** `cd apps/mobile && npx expo start -c`.
- **Expo Go native module mismatch:** create a development build (`npx expo run:ios|android`).
- **Admin login loop in dev:** `/login` redirects to `/` when a local demo session already exists; set `ADMIN_DEMO_MODE=false` to test login locally.
- **Port conflicts:** API 8787, admin 3000, website 3001, Expo 8081. Adjust commands or stop conflicting processes.
- **API tests failing to find seed file:** API `test` script regenerates `packages/database/seeds/local.generated.sql` first; run `pnpm --filter @sunnahfit/api test`.
- **Maestro CLI hangs at startup:** Maestro probes `flutter --version` for analytics; if Flutter is installed but slow/hanging, temporarily put a fast stub or remove Flutter from `PATH` for the Maestro command.
- **Maestro tap hits the tab bar instead of a scrolled element:** use `centerElement: true` in `scrollUntilVisible` so the target is not left underneath the fixed bottom tab bar.
- **iOS build after JS-only changes:** the Release simulator build embeds JS; rerun `npx expo run:ios ...` or use a Debug/dev build with Metro.

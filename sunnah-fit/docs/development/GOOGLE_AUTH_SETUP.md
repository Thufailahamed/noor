# Google Sign-In setup

Google sign-in is fully implemented in mobile (`expo-auth-session`) and API (`jose` JWKS verification + server-side code exchange) but **cannot be verified in this environment without your Google Cloud credentials**. When credentials are absent:

- Mobile shows a clear configuration message when the button is tapped.
- API returns `501 OAUTH_NOT_CONFIGURED` for `POST /api/v1/auth/oauth/google`.

Do not put client secrets in `EXPO_PUBLIC_*` variables or mobile code.

## 1. Google Cloud project

1. Open [Google Cloud Console](https://console.cloud.google.com/) → create/select a project (e.g. `sunnah-fit`).
2. Configure the **OAuth consent screen** (branding: Sunnah Fit, support email, privacy/terms URLs, scopes `openid`, `email`, `profile`). Add test users while the app is in testing.
3. Enable the Google Identity / OAuth APIs if prompted.

## 2. Create OAuth clients

Create three clients under **Credentials → Create credentials → OAuth client ID**:

### Web client (used by the API for authorization-code exchange and web preview)
- Application type: **Web application**
- Authorized JavaScript origins: local admin/web origins if needed
- Authorized redirect URIs: add the mobile redirect URI used by Expo:
  - Dev build / standalone: `com.synapx.sunnahfit:/oauthredirect`
- Copy values:
  - Client ID → `GOOGLE_CLIENT_ID` (server) and optionally `EXPO_PUBLIC_GOOGLE_CLIENT_ID`
  - Client secret → `GOOGLE_CLIENT_SECRET` (server only, `apps/api/.dev.vars` / Wrangler secret)

### iOS client
- Application type: **iOS**
- Bundle ID: `com.synapx.sunnahfit` (or your `APP_BUNDLE_IDENTIFIER`)
- Copy Client ID → `GOOGLE_IOS_CLIENT_ID` (server) and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (mobile build env).

### Android client
- Application type: **Android**
- Package name: `com.synapx.sunnahfit`
- SHA-1 fingerprint of your debug and release signing keys:
  - Debug: `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android`
  - Release: use your release keystore SHA-1.
- Copy Client ID → `GOOGLE_ANDROID_CLIENT_ID` (server) and `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` (mobile build env).

## 3. Environment variable placement

Server (`apps/api/.dev.vars` locally; Wrangler secrets in deployed environments):
```bash
GOOGLE_CLIENT_ID=<web client id>
GOOGLE_CLIENT_SECRET=<web client secret>
GOOGLE_IOS_CLIENT_ID=<ios client id>
GOOGLE_ANDROID_CLIENT_ID=<android client id>
GOOGLE_WEB_CLIENT_ID=<web client id>
AUTH_SECRET=<32+ byte random secret>
```

Mobile (`apps/mobile/.env` — public IDs only):
```bash
EXPO_PUBLIC_GOOGLE_CLIENT_ID=<web client id>
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<ios client id>
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=<android client id>
```

## 4. Native/dev build configuration

- Custom URL scheme `sunnahfit` is configured in `apps/mobile/app.config.ts` (`scheme: 'sunnahfit'`).
- If Google requires the native redirect scheme, configure `com.synapx.sunnahfit:/oauthredirect` as above and ensure the iOS URL scheme/Android intent filter from the Google client is present after `expo prebuild` (Expo AuthSession uses `com.synapx.sunnahfit:/oauthredirect` on installed dev builds).
- Rebuild the native dev/release app after adding env values: `npx expo prebuild --clean` then `npx expo run:ios` / `run:android` as needed.

## 5. Verification checklist

After configuring credentials and a dev build:

1. Tap **Continue with Google** on Sign in or Sign up.
2. Choose an account and confirm the chooser appears.
3. Cancel once and verify the previous auth state is restored (no error stuck).
4. Sign in: API verifies the ID token signature/issuer/audience, creates/links the account, creates a session and stores the token in SecureStore.
5. Sign in again: same account appears.
6. Try an email that already has a password account: API returns `ACCOUNT_EXISTS_REQUIRE_LINK` (409); sign in with email/password first then connect Google from Account settings (`POST /api/v1/auth/link/google`).
7. Delete all test accounts / revoke test access after verification.

## Security notes

- The API never trusts client-supplied email, name or user IDs; only the verified JWT claims are used.
- Email collisions are never silently linked.
- Tokens/codes are never logged. Client secret stays server-side only.
- This implementation has not been verified against live Google servers in this environment; that step requires your credentials and a physical/simulator dev build.

# Sign in with Apple setup

Apple sign-in is implemented on iOS (`expo-apple-authentication` + nonce hashing with `expo-crypto`) and verified server-side with Apple's JWKS (`jose`). It **cannot be verified in this environment without an Apple Developer account and a signed iOS build**. On non-iOS or misconfigured builds the app returns a friendly unavailable message; API returns `501 OAUTH_NOT_CONFIGURED` until configured.

## 1. Apple Developer prerequisites

1. Sign in to [Apple Developer](https://developer.apple.com/account/) with an active paid membership.
2. In **Certificates, Identifiers & Profiles → Identifiers → App IDs**:
   - Find/create App ID for bundle `com.synapx.sunnahfit` (or your `APP_BUNDLE_IDENTIFIER`).
   - Enable capability **Sign In with Apple**.
   - (If using a Services ID for web/other flows, create one configured with the same primary App ID and return URLs; native iOS uses the App ID/bundle audience.)
3. Note your **Team ID** (Membership details).

## 2. Expo native configuration

`apps/mobile/app.config.ts` already includes:
- `ios.bundleIdentifier = com.synapx.sunnahfit` (or `APP_BUNDLE_IDENTIFIER`)
- `ios.usesAppleSignIn: true`
- plugin `expo-apple-authentication`
- dependency `expo-apple-authentication` and `expo-crypto`

After installing dependencies, regenerate native project and build a dev/release build:
```bash
cd apps/mobile
npx expo prebuild --platform ios --clean
npx expo run:ios
```
The generated `ios/` project should show the **Sign in with Apple** capability/entitlement. Never commit generated native projects or signing assets.

## 3. Server environment variables

Set in `apps/api/.dev.vars` locally / Wrangler secrets in deployment:
```bash
APPLE_CLIENT_ID=com.synapx.sunnahfit        # iOS bundle ID (or Services ID if used)
APPLE_BUNDLE_ID=com.synapx.sunnahfit        # optional explicit bundle fallback
APPLE_TEAM_ID=<10-char team id>             # documented for future server-to-server token flows
APPLE_KEY_ID=<key id>                       # documented for future server-to-server flows
APPLE_PRIVATE_KEY=<p8 key>                  # documented; not used for identity token verification
AUTH_SECRET=<32+ byte random secret>
```
Only `APPLE_CLIENT_ID` / `APPLE_BUNDLE_ID` (audience) is required to verify native identity tokens. `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` are reserved for future server-side Apple token exchange and are not needed/used by the current JWKS verifier. Keep all secrets server-side.

## 4. How the flow works

1. Mobile checks `AppleAuthentication.isAvailableAsync()`.
2. Generates a random raw nonce; hashes it with SHA-256 hex.
3. Calls `AppleAuthentication.signInAsync({ requestedScopes: [FULL_NAME, EMAIL], nonce: hashedNonce })`.
4. Sends `{ identityToken, nonce: rawNonce, fullName, email }` to `POST /api/v1/auth/oauth/apple`.
5. API verifies JWT signature via `https://appleid.apple.com/auth/keys`, issuer `https://appleid.apple.com`, audience, and compares `sha256(rawNonce)` to the token `nonce` claim.
6. Apple may return name/email only on the first authorization. The API persists the provided name for a new account and accepts Apple private relay emails.
7. Existing email with another account returns `409 ACCOUNT_EXISTS_REQUIRE_LINK`; linking requires an authenticated session via `POST /api/v1/auth/link/apple`.

## 5. Required manual verification (needs your Apple account/device)

1. Build a signed iOS dev/release build with the capability enabled.
2. Tap **Continue with Apple**, complete Face ID/passcode, choose **Hide My Email** and verify sign-in succeeds with the relay email.
3. Sign out and sign in again: name is not returned by Apple again, account still resolves (no duplicate).
4. Cancel the sheet and verify cancellation restores prior state.
5. Test linking Apple to an existing email account from Account settings.
6. Test account deletion for an Apple-only account (requires recent session; reauthenticate if older than 15 minutes).

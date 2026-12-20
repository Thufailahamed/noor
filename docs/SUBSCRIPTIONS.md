# NOOR subscriptions

NOOR Premium includes ad-free use and up to 600 AI Study explanations per UTC calendar month. The free plan includes 10 explanations. Both the monthly and yearly subscriptions unlock the same benefits. The paywall uses the current offering and localized prices from the stores.

## 1. Configure the stores and RevenueCat

1. In App Store Connect, use bundle ID `app.alnoor.mobile`. Create a subscription group for NOOR Premium with one monthly and one yearly auto-renewable subscription. Example product IDs are `app.alnoor.mobile.premium.monthly` and `app.alnoor.mobile.premium.yearly`. Set pricing and availability, add the localized product metadata, and complete the paid apps agreement, tax, and banking setup. Confirm that **In-App Purchase** is enabled for the App ID and in the iOS target’s Signing & Capabilities tab. Expo prebuild sets the Xcode target capability. [Apple setup in RevenueCat](https://www.revenuecat.com/docs/platform-resources/apple-platform-resources)
2. In Play Console, use package `app.noor.muslim`. Create and activate monthly and yearly auto-renewing base plans. One subscription named `noor_premium` with base plans `monthly` and `yearly` works. Set each price and availability, and upload a signed AAB to an internal testing track. [Google Play setup in RevenueCat](https://www.revenuecat.com/docs/projects/connect-a-store)
3. Add both apps to one RevenueCat project. Upload the required Apple credentials and Google Play service account credentials. Set up App Store Server Notifications and Google Play Real-Time Developer Notifications to RevenueCat so renewals, refunds, and cancellations reach the Worker. [Store credentials](https://www.revenuecat.com/docs/projects/connect-a-store) · [Store notifications](https://www.revenuecat.com/docs/platform-resources/server-notifications)
4. Create the entitlement with identifier `noor_pro` and attach all NOOR Premium products. Create a **Current Offering** and put the monthly products into the standard Monthly package (`$rc_monthly`) and the yearly products into the standard Annual package (`$rc_annual`). Assign one product or base plan per platform in each package. [Entitlements](https://www.revenuecat.com/docs/getting-started/entitlements) · [Offerings](https://www.revenuecat.com/docs/offerings/overview)
5. Choose a restore policy. **Transfer if there are no active subscriptions** keeps active purchases with the original NOOR account and lets a customer with a lapsed subscription buy again under a new account. Leave **Track new purchases from server-to-server notifications** off when using this policy. Customers sign in to NOOR before purchasing. RevenueCat receives their stable NOOR account UUID. [Restore behavior](https://www.revenuecat.com/docs/projects/restore-behavior)

## 2. Configure and deploy the Worker

From `workers/api`, apply the D1 migration and seed the reference plans. Replace `staging` with `production` for the release environment. Create and configure the staging Cloudflare bindings first if they are still placeholders. See [Deployment](DEPLOYMENT.md).

```bash
pnpm exec wrangler d1 migrations apply DB --remote --env staging
pnpm exec wrangler d1 execute DB --remote --env staging --file ../../database/seeds/reference.sql
```

Set the four Worker variables below with `pnpm exec wrangler secret put NAME --env staging`, or put them in `workers/api/.dev.vars` for local testing.

| Variable | Value |
| --- | --- |
| `REVENUECAT_PROJECT_ID` | RevenueCat project ID, starting with `proj` |
| `REVENUECAT_API_KEY` | Server-side v2 secret key with `customer_information:subscriptions:read` |
| `REVENUECAT_PRODUCTS` | JSON object mapping each RevenueCat v2 product ID to `premium_month` or `premium_year` |
| `REVENUECAT_WEBHOOK_AUTH` | Full authorization header, such as `Bearer <a randomly generated secret>` |

Use the RevenueCat v2 product object's `id` as each map key. The v2 product list exposes this ID and the corresponding `store_identifier`. If querying the list directly, use a setup key with product read permission. Each Apple product and Google base plan has its own mapping. Example:

```json
{
  "prod_apple_month_example": "premium_month",
  "prod_apple_year_example": "premium_year",
  "prod_play_month_example": "premium_month",
  "prod_play_year_example": "premium_year"
}
```

[RevenueCat API keys](https://www.revenuecat.com/docs/projects/authentication) · [v2 product list](https://www.revenuecat.com/docs/api-v2/product)

From the repository root, run `pnpm deploy:staging` or `pnpm deploy:production`. In RevenueCat, add a webhook integration targeting the deployed Worker at `/api/v1/subscriptions/webhook`. Paste the exact `REVENUECAT_WEBHOOK_AUTH` value into the authorization header setting. Forward all subscription events. Use sandbox for staging and production events for production. Use **Send Test Event** and confirm HTTP 200, then verify a real sandbox purchase reaches the backend. [RevenueCat webhooks](https://www.revenuecat.com/docs/integrations/webhooks)

Enable AI Study in the Worker environment you use for billing tests so testers can exercise the paid allowance. Follow the existing [AI Study deployment steps](DEPLOYMENT.md#ai-study).

## 3. Configure and rebuild the app

Set these in `apps/quran/mobile/.env` for local builds and in the environment that builds your store binaries.

| Variable | Value |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | URL of the matching NOOR Worker |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat public SDK key for the iOS app |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | RevenueCat public SDK key for the Android app |
| `EXPO_PUBLIC_PRIVACY_URL` | Published HTTPS privacy policy that covers subscription processing |
| `EXPO_PUBLIC_BILLING_TERMS_URL` | Optional HTTPS link to your own Terms of Use. Defaults to platform terms |

Rebuild with `pnpm --filter @noor/mobile ios` or `pnpm --filter @noor/mobile android`. Open **Settings → NOOR Premium**. Use a native build for checkout testing. An Expo Go preview cannot complete store purchases.

For an initial debug-only test, use the RevenueCat Test Store SDK key and add its monthly and annual products to the same entitlement and packages. Add their v2 product IDs to the staging Worker map. TestFlight and Play internal testing builds use the platform SDK keys and store sandbox purchases. [Expo SDK setup](https://www.revenuecat.com/docs/getting-started/installation/expo) · [RevenueCat Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store)

If App Review needs to test purchase benefits using the production Worker, set `REVENUECAT_SANDBOX_REVIEW_USER_ID` to a dedicated NOOR review account UUID. Keep sandbox purchase access in RevenueCat enabled for that customer. If testing sandbox webhook delivery for that account, also point a sandbox webhook integration at the production Worker. The production Worker grants sandbox access only to that configured UUID and still requires an Apple or Google sandbox purchase. Provide the reviewer with the sign-in details and paywall path in App Review notes.

## 4. Test and submit

- Buy monthly and yearly in Apple Sandbox/TestFlight and the Google Play test track. Check the localized price and purchase period before confirming.
- Confirm NOOR Premium appears in Settings, inline and interstitial ads stop, and `GET /api/v1/subscriptions/entitlements` returns `ai_questions_monthly: 600` for the same account.
- Cancel the store purchase sheet, test a pending payment where supported, and confirm an uncompleted transaction does not unlock Premium.
- Reinstall and sign in to the same NOOR account. Test **Restore purchases** and **Manage subscription**. Sign in as a different NOOR user and confirm it does not inherit access.
- Open the account deletion screen and check that a subscriber can manage billing before deleting the NOOR account. [Apple account deletion guidance](https://developer.apple.com/go/?id=ar-ad-support)
- Cancel renewal and confirm access remains until expiration. Test an expiration and a refund and confirm the webhook updates the allowance.
- Submit the in-app subscriptions with the release builds. For the first iOS subscription, attach both products to the version submitted for review. Complete store privacy and data safety disclosures and include the current terms and privacy links in the storefront metadata. [RevenueCat launch checklist](https://www.revenuecat.com/docs/test-and-launch/launch-checklist)

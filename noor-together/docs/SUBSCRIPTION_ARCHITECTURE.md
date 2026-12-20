# Subscription architecture

## Model

NOOR Together Plus: `plus_month` $5.99, `plus_year` $39.99. One purchase covers both spouses while they are linked.

Entitlements: `home.premium`, `questions.library`, `games.all`, `widgets.premium`, `learning.programs`, `media.expanded`, `goals.advanced`, `recaps`, `ai.assistant`.

## Server decides

`services/api/src/lib/entitlements.ts` is the only place that grants access: active or grace subscriptions of the user or current spouse, plus manual grants. The client never asserts access. Unlinking, expiry and refunds apply on the next request.

## Webhook

`POST /api/v1/subscriptions/webhooks/revenuecat` checks the configured `Authorization` value, is idempotent by event id, ignores out-of-order older events, and ignores sandbox events in production.

## State of the work

Built and tested with simulated events: webhook, entitlement calculation, plans endpoint, paywall screens. **Not built:** the RevenueCat SDK in the app, purchase, restore, store products, a RevenueCat project. No purchase can be made today.

## To finish

1. Create App Store and Play subscription products and a RevenueCat project.
2. Set `REVENUECAT_WEBHOOK_AUTH` and `REVENUECAT_PRODUCTS` (JSON map of store product id to `plus_month`/`plus_year`).
3. Add the purchases SDK, identify users with the NOOR Together user id, implement purchase and restore.
4. Test in store sandboxes only.

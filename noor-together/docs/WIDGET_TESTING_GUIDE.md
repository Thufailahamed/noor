# Widget Testing Guide

```bash
pnpm --filter @noor-together/widgets test
```

```bash
pnpm --filter @noor-together/api test -- widgets
```

```bash
pnpm --filter @noor-together/mobile test
```

Manual: build a dev client (see EXPO_NATIVE_WIDGET_BUILD_GUIDE.md), sign in with a seeded test couple, save one design per
kind, add each widget, then check: privacy toggles flip neutral/visible after reopening the app; button taps on two devices;
airplane-mode tap then reconnect; sign-out clears widgets; unlink shows "Invite your spouse".

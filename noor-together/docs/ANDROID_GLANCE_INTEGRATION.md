# Android Glance Integration

- Code: `apps/mobile/modules/noor-widgets/android/src/main/java/app/noor/together/widgets/`
  - `NoorGlance.kt` — base `NoorWidget`, seven widgets and receivers, action callbacks, drawing bitmap renderer,
    `BoundaryWorker` (WorkManager) that redraws at the next prayer time or midnight.
  - `WidgetConfigureActivity.kt` — optional, reconfigurable design picker (`configuration_optional|reconfigurable`).
  - `WidgetStore.kt` — files under `filesDir/widgets/` (snapshots, pending actions, widget→design assignments).
    The credential is AES-GCM encrypted with an Android Keystore key before it is written to SharedPreferences.
  - `WidgetApi.kt` — snapshot refresh and action delivery with the `Authorization: Widget` scheme.
  - `NoorWidgetsModule.kt` — Expo module bridge (same JS API as iOS).
- Libraries: `glance-appwidget` 1.1.1, `work-runtime-ktx` 2.10.1, Kotlin Compose compiler plugin matching the app's Kotlin.
- Provider XML per kind in `res/xml/widget_<kind>.xml` (min/target cells, preview layout, `updatePeriodMillis=0`;
  refresh comes from the app, the worker and opening the widget).
- Art is copied to `res/drawable-nodpi` with `-` replaced by `_`.
- Rendering is responsive (`SizeMode.Exact`): buttons appear only when the widget is wide enough for 48dp targets.
- Glance cannot draw paths, so Love Canvas strokes are rasterised to a bitmap at 1.5× the widget width.

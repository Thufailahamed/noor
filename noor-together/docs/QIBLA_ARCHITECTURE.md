# Qibla architecture

- **Bearing and distance:** `adhan-js` (`Qibla` and great-circle distance) via `@noor/lifestyle`, wrapped in `packages/deen/src/qibla.ts`. Output includes bearing (0–360 clockwise from true north), rounded bearing, distance in km and limitations.
- **API:** `GET /api/v1/deen/prayer/qibla` uses the authenticated user's saved location preferences (or ephemeral `latitude`/`longitude` query parameters for manual calculation without saving). Response: `available`, `bearing`, `distanceKm`, guidance, limitations, calibration steps and a notice that exact location is never shared with the spouse. If no location is set it returns `available: false` with guidance instead of guessing.
- **Verified bearings** in unit tests: London 119°, New York 58.5°, Jakarta 295.2°, Cairo 136.1° (±1.5°).
- **Mobile:** `QiblaScreen` renders an original static compass dial SVG with the calculated needle rotation, numeric bearing, distance, guidance, calibration steps and explicit magnetic-interference limitations. A map/compass fallback is represented by the numeric bearing and dial.
- **Limitations:** this build does not include `expo-sensors` magnetometer integration; live device compass rotation and compass heading smoothing remain to be added. The screen states this honestly. Device sensors are affected by magnetic cases, metal and electronics; calibration guidance is shown.
- **Privacy:** location preferences are returned only to their owner and are excluded from couple DTOs, realtime events and notifications.

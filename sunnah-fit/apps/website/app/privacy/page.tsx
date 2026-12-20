import { LegalPage, legalMetadata } from '@/components/legal-page';

export const metadata = legalMetadata('Privacy policy', 'How Sunnah Fit Phase 1 treats health data, religious preferences, permissions, logs and local storage.');

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="Phase 1 foundation · Last updated December 2026"
      intro="Sunnah Fit treats health data, body measurements, religious preferences, location and photographs as sensitive information. This Phase 1 foundation explains how the product is designed to protect you. It requires legal review before public launch."
      sections={[
        {
          heading: 'Data stored on your device',
          paragraphs: [
            'In Phase 1 your profile, food diary, hydration, weight, workout history, fasting check-ins, onboarding answers and AI coach demonstration conversation are stored locally using Expo SQLite on your device.',
            'Session tokens are stored only in operating-system secure storage (Keychain / Keystore), never in ordinary asynchronous storage or SQLite.',
          ],
        },
        {
          heading: 'Data sent to the API',
          paragraphs: [
            'When you run the local Sunnah Fit API and choose email sign-in, the API stores the account, profile, onboarding progress, goals, preferences and logs you submit. Demo sessions are enabled only in local and test environments; production always rejects demo authentication.',
            'Every private API endpoint derives the user from an opaque, hashed session token and validates ownership of records. Client-supplied user identifiers are never trusted.',
          ],
        },
        {
          heading: 'Logging and sensitive data',
          paragraphs: [
            'Request logs contain only request id, HTTP method, path, status code and timing. Query strings, request bodies, tokens, health values, photographs and AI conversations are never logged.',
            'AI safety helpers redact emails, phone numbers, identifiers and sensitive health payload keys before any telemetry or future provider call.',
          ],
        },
        {
          heading: 'Permissions',
          paragraphs: [
            'Camera permission is requested only when you open the scanner. Notification permission is requested only when you explicitly turn notifications on. Location and health permissions are not requested in Phase 1.',
            'Photographs captured or selected in the scanner stay on your device in Phase 1 and are never uploaded to an external service.',
          ],
        },
        {
          heading: 'Your choices',
          paragraphs: [
            'You can export your local data as JSON, delete your local account and records, and control AI processing, analytics and health sync preferences in Settings.',
            'Deleting your local account removes the local profile, diary, hydration, weight, workout and fasting records from this device. Production deletion and export flows will also be validated against server-side ownership checks.',
          ],
        },
        {
          heading: 'Third parties and future integrations',
          paragraphs: [
            'No paid AI provider, analytics, crash reporting, push notification or billing service is connected in Phase 1. Interfaces are prepared for future integrations including Gemini or alternative AI providers, RevenueCat, Apple HealthKit, Android Health Connect, PostHog, Sentry, nutrition databases, prayer calculation, email delivery and push notifications.',
            'Any future integration will be disclosed, minimal and activated only with appropriate consent and environment isolation.',
          ],
        },
      ]}
    />
  );
}

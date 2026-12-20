import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';

interface LegalDoc {
  title: string;
  intro: string;
  sections: Array<{ heading: string; body: string }>;
}

const DOCS: Record<string, LegalDoc> = {
  privacy: {
    title: 'Privacy policy',
    intro:
      'Sunnah Fit treats health data, body measurements, religious preferences, location and photographs as sensitive information. This foundation describes how the product is designed to protect you. It requires legal review before public launch.',
    sections: [
      { heading: 'Data stored on your device', body: 'Your profile, food diary, hydration, weight, workout history, fasting check-ins and AI coach demonstration conversation are stored locally using Expo SQLite. Session tokens are kept in OS secure storage, never in ordinary asynchronous storage.' },
      { heading: 'Data sent to the API', body: 'When you run the local API and choose email sign-in, the API stores your account, profile, onboarding progress, goals, preferences and logs you send to it. Demo sessions are enabled only in local/test environments. Production rejects demo authentication.' },
      { heading: 'Sensitive data and logs', body: 'Request logs include request id, method, path, status and timing only. Health values, tokens, photographs, AI conversations and request bodies are not logged. AI safety helpers redact sensitive payloads before telemetry.' },
      { heading: 'Permissions', body: 'Camera permission is requested only when you open the scanner. Notification permission is requested only when you explicitly enable notifications. Location and health permissions are not requested yet.' },
      { heading: 'Your choices', body: 'You can export local data, delete your local account and data, and control AI processing and privacy preferences in Settings. Production deletion and export flows will be validated against server-side ownership checks.' },
      { heading: 'Third parties', body: 'No paid AI provider, analytics, crash reporting, push or billing service is connected yet. Interfaces are prepared for future integrations and will be disclosed before activation.' },
    ],
  },
  terms: {
    title: 'Terms of service',
    intro:
      'These foundation terms describe the demonstration product. They are not final legal terms and must be reviewed before a commercial launch.',
    sections: [
      { heading: 'Demonstration product', body: 'Sunnah Fit provides local demonstration data, sample nutrition estimates, sample prayer times and demonstration AI responses. These are illustrative and must not be relied on as verified nutrition records, religious rulings or medical advice.' },
      { heading: 'No medical advice', body: 'Sunnah Fit does not diagnose, treat or prevent any condition. Seek qualified professional advice for your personal health circumstances. Stop any activity that causes pain or dizziness.' },
      { heading: 'Subscriptions', body: 'Prices shown are demonstration prices. No purchases are processed, no payment is taken and no premium entitlement is granted by local state. Production purchases must use validated store products and server-verified entitlements.' },
      { heading: 'Acceptable use', body: 'Do not misuse the API, attempt to access another user’s data, or present demonstration outputs as verified medical, nutrition or religious guidance.' },
      { heading: 'Religious content', body: 'Prayer times, Hijri dates and fasting categories shown are sample information. Confirm dates and times with your local mosque or trusted authority. Sunnah Fit does not issue religious rulings.' },
    ],
  },
  health: {
    title: 'Health disclaimer',
    intro:
      'Sunnah Fit is a fitness, nutrition and wellness support tool, not a medical device or healthcare provider.',
    sections: [
      { heading: 'General information only', body: 'Workout suggestions, demonstration nutrition targets, calorie estimates and AI coach responses are general information. They are not personalised medical or dietetic advice.' },
      { heading: 'Consult a professional', body: 'Speak with a qualified healthcare professional before changing your exercise, fasting or eating habits, especially if you are pregnant, managing a health condition, taking medication or recovering from injury.' },
      { heading: 'Fasting', body: 'Fasting can carry health risks for some people. Speak with a qualified healthcare professional about your circumstances. Sunnah Fit does not provide religious rulings on exemptions and never penalises rest days.' },
      { heading: 'Eating and exercise', body: 'Sunnah Fit does not encourage extreme calorie restriction, purging, over-exercise or body shaming. Stop if you feel unwell and seek appropriate care.' },
      { heading: 'Estimates', body: 'Nutrition values, confidence scores, calories burned and progress trends are estimates. Always verify food labels and allergens directly.' },
    ],
  },
  about: {
    title: 'About Sunnah Fit',
    intro:
      'Sunnah Fit is an AI-powered fitness, nutrition, wellness and lifestyle platform designed for Muslims worldwide, built by SynapX.',
    sections: [
      { heading: 'Our intent', body: 'Build a premium, trustworthy product that helps people move well, eat well and live with purpose — respectful of Islamic values, private by default and inclusive of different bodies, schedules and starting points.' },
      { heading: 'What\'s included', body: 'A complete technical foundation: Expo mobile application, Cloudflare Workers API with D1 and Drizzle, admin dashboard, marketing website, shared domain packages and an original design system. Core local flows work end to end with clearly labelled demonstration data.' },
      { heading: 'What comes next', body: 'Later updates will connect real AI providers behind server-side abstractions, validated store billing, accurate prayer calculation, HealthKit and Health Connect, meal planning, recipe and grocery workflows, and richer analytics.' },
      { heading: 'How it is built', body: 'The mobile app never holds AI provider keys. Premium access is never granted from local state. Cloudflare server-only dependencies are kept out of mobile and browser bundles. All demonstration outputs are labelled.' },
      { heading: 'Contact', body: 'For support questions, use Settings → Support. Contact details shown there are placeholders until the production support inbox is configured.' },
    ],
  },
};

export default function LegalScreen() {
  const params = useLocalSearchParams<{ doc?: string }>();
  const { spacing } = useTheme();
  const doc = DOCS[params.doc ?? 'privacy'] ?? DOCS.privacy!;
  return (
    <AppScreen>
      <AppHeader back title={doc.title} subtitle="Foundation · Last updated December 2026" right={<Badge label="Draft" tone="demo" />} />
      <AppCard variant="feature" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="body" tone="secondary">
          {doc.intro}
        </AppText>
      </AppCard>
      <View style={{ gap: spacing[4], marginBottom: spacing[5] }}>
        {doc.sections.map((section) => (
          <View key={section.heading}>
            <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
              {section.heading}
            </AppText>
            <AppText variant="supporting" tone="secondary">
              {section.body}
            </AppText>
          </View>
        ))}
      </View>
      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary">
          This is a product foundation document. Production legal review is required before public launch.
        </AppText>
      </AppCard>
    </AppScreen>
  );
}

import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Info,
  Mail,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { mobileConfig } from '@/config';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppIcon } from '@/components/ui/AppIcon';
import { SettingsRow } from '@/components/navigation/SettingsRow';
import { SettingsSection } from '@/features/settings/SettingsSection';

const FAQS = [
  {
    q: 'Is the nutrition data verified?',
    a: 'No. current nutrition values are clearly labelled demonstration estimates unless a record is explicitly marked verified. Production verified records will come from reviewed food databases.',
  },
  {
    q: 'Does the AI coach give medical or religious advice?',
    a: 'No. Coach responses are local demonstrations. They are not medical advice and do not issue religious rulings. For personal health or worship questions, consult a qualified professional or scholar.',
  },
  {
    q: 'Will my data work offline?',
    a: 'Yes. Your local diary, hydration, weight, workouts, fasting check-ins, onboarding and preferences are stored in SQLite on this device. Pending operations are queued for future sync.',
  },
  {
    q: 'Why can’t I purchase Premium?',
    a: 'Store billing is not connected yet. No payment is taken and local state never grants production premium access. Plans are shown for preview.',
  },
  {
    q: 'Are prayer times and fasting dates accurate?',
    a: 'This phase shows clearly labelled sample prayer, Hijri and fasting times. Confirm dates and times with your local mosque or trusted authority.',
  },
  {
    q: 'How do I delete my data?',
    a: 'Open Settings → Privacy → Delete account, or Settings → Account. This removes local profile, diary, hydration, weight, workout and fasting records from this device.',
  },
];

export default function SupportSettingsScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const emailSupport = (subject: string) => {
    const url = `mailto:${mobileConfig.supportEmail}?subject=${encodeURIComponent(subject)}`;
    void Linking.openURL(url).catch(() => undefined);
  };

  return (
    <AppScreen>
      <AppHeader back title="Support" subtitle="Help, contact and legal information" />

      <AppCard variant="feature" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing[3] }}>
          <AppIcon icon={Mail} size={22} color={colors.primaryDark} />
        </View>
        <AppText variant="cardTitle">Contact support</AppText>
        <AppText variant="supporting" tone="secondary" style={{ marginTop: 4, marginBottom: spacing[4] }}>
          This phase uses a placeholder support address until the production inbox is configured. Email opens your default mail app.
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing[2] }}>
          <View style={{ flex: 1 }}>
            <AppButton label="Email support" size="sm" icon={Mail} onPress={() => emailSupport('Sunnah Fit support')} />
          </View>
          <View style={{ flex: 1 }}>
            <AppButton label="Send feedback" size="sm" icon={MessageSquare} variant="secondary" onPress={() => emailSupport('Sunnah Fit feedback')} />
          </View>
        </View>
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          {mobileConfig.supportEmail}
        </AppText>
      </AppCard>

      <AppText variant="section" style={{ marginBottom: spacing[3] }}>
        Frequently asked questions
      </AppText>
      <View style={{ gap: spacing[2], marginBottom: spacing[5] }}>
        {FAQS.map((item, index) => {
          const open = openIndex === index;
          return (
            <AppCard key={item.q} variant="default" padding={spacing[4]}>
              <PressableScale
                onPress={() => setOpenIndex(open ? null : index)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={item.q}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 32 }}
              >
                <AppText variant="body" weight="semibold" style={{ flex: 1 }}>
                  {item.q}
                </AppText>
                <AppIcon icon={open ? ChevronUp : ChevronDown} size={18} color={colors.textSecondary} />
              </PressableScale>
              {open ? (
                <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[2] }}>
                  {item.a}
                </AppText>
              ) : null}
            </AppCard>
          );
        })}
      </View>

      <SettingsSection title="Legal & about">
        <SettingsRow icon={FileText} label="Privacy policy" onPress={() => router.push('/legal/privacy')} />
        <SettingsRow icon={FileText} label="Terms of service" onPress={() => router.push('/legal/terms')} />
        <SettingsRow icon={ShieldCheck} label="Health disclaimer" onPress={() => router.push('/legal/health')} />
        <SettingsRow icon={Info} label="About Sunnah Fit" value="Version 0.1.0 · Preview" onPress={() => router.push('/legal/about')} />
      </SettingsSection>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary">
          Sunnah Fit is a local-first app by SynapX. Demonstration features are labelled throughout, and no paid external service is required to run or explore the app.
        </AppText>
      </AppCard>
    </AppScreen>
  );
}

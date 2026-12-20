import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { RELIGIOUS_DATES_DISCLAIMER, formatMinutes } from '@sunnahfit/shared';
import { summarizeFastingLogs } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { useDashboard, useFastingLogs, useWorkoutSessions, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { RamadanIllustration } from '@/components/illustrations/Illustrations';

export default function EidSummaryScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const today = todayISO();
  const { data: logs } = useFastingLogs();
  const { data: dashboard } = useDashboard(today);
  const { data: sessions } = useWorkoutSessions();
  const summary = summarizeFastingLogs(logs ?? []);
  const ramadanSessions = (sessions ?? []).filter((session) => session.status === 'completed' && session.workoutTitle.toLowerCase().includes('ramadan'));
  const hydrationAvg = dashboard
    ? Math.round(dashboard.weekly.reduce((sum, day) => sum + day.hydrationMl, 0) / Math.max(1, dashboard.weekly.length))
    : 0;

  return (
    <AppScreen>
      <AppHeader back title="Eid summary" subtitle="A private reflection on your month" />
      <AppCard variant="ramadan" padding={spacing[6]} style={{ marginBottom: spacing[4] }}>
        <RamadanIllustration height={140} />
        <View style={{ paddingTop: spacing[5], alignItems: 'center', gap: spacing[2] }}>
          <Badge label="Sample summary" tone="premium" />
          <AppText variant="title" color="#F7F4EA" align="center">
            Eid Mubarak
          </AppText>
          <AppText variant="supporting" color="#B9CEC4" align="center">
            May your efforts be accepted and your days be filled with peace. This summary is private to you — never shared or ranked.
          </AppText>
        </View>
      </AppCard>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3], marginBottom: spacing[4] }}>
        {[
          { label: 'Fasted check-ins', value: `${summary.fasted}` },
          { label: 'Rest days (no penalty)', value: `${summary.restDays}` },
          { label: 'Gentle workouts', value: `${ramadanSessions.length}` },
          { label: 'Avg hydration', value: `${(hydrationAvg / 1000).toFixed(2)} L` },
        ].map((item) => (
          <AppCard key={item.label} variant="default" padding={spacing[4]} style={{ width: '47.8%', flexGrow: 1 }}>
            <AppText variant="section">{item.value}</AppText>
            <AppText variant="caption" tone="secondary">
              {item.label}
            </AppText>
          </AppCard>
        ))}
      </View>

      <AppCard variant="default" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
          <Sparkles size={18} color="#A87B2A" />
          <AppText variant="cardTitle">A gentle note</AppText>
        </View>
        <AppText variant="supporting" tone="secondary">
          Consistency matters more than perfection. If some days were rest days, that is part of caring for your body and faith. Continue with balanced meals, hydration and movement that feels right for you.
        </AppText>
        {dashboard?.ramadanOverview ? (
          <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
            Sample remaining time noted: {formatMinutes(dashboard.ramadanOverview.remainingMinutes)}. {RELIGIOUS_DATES_DISCLAIMER}
          </AppText>
        ) : null}
      </AppCard>

      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        <AppButton label="Back to Ramadan hub" onPress={() => router.replace('/ramadan')} />
        <AppButton label="View progress" variant="secondary" onPress={() => router.replace('/progress')} />
      </View>
    </AppScreen>
  );
}

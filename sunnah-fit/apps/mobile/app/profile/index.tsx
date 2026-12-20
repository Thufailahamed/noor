import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Award,
  Bell,
  ChevronRight,
  Crown,
  Database,
  Dumbbell,
  Flame,
  Leaf,
  Moon,
  Pencil,
  Scale,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  Utensils,
} from 'lucide-react-native';
import {
  GOAL_OPTIONS,
  MEMBERSHIP_LABELS,
  formatDateMedium,
  formatWeight,
  roundTo,
} from '@sunnahfit/shared';
import {
  getDashboardConfiguration,
  getMissingProfileInformation,
  getProfileCompletionPercent,
} from '@sunnahfit/personalization';
import { useTheme } from '@/theme';
import { mobileConfig } from '@/config';
import { useAppStore } from '@/stores/useAppStore';
import { resolveUiTier, isPremiumTier } from '@/services/devTools';
import { usePersonalizationContext } from '@/hooks/usePersonalization';
import { useAchievements, useDashboard, useWeights, useWorkoutSessions, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppAvatar } from '@/components/ui/AppAvatar';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { AchievementCard } from '@/components/cards/AchievementCard';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { SettingsRow } from '@/components/navigation/SettingsRow';

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const today = todayISO();
  const profile = useAppStore((state) => state.profile);
  const auth = useAppStore((state) => state.auth);
  const goals = useAppStore((state) => state.goals);
  const preferences = useAppStore((state) => state.preferences);
  const simulatedTier = useAppStore((state) => state.simulatedMembership);
  const { data: dashboard } = useDashboard(today);
  const { data: sessions } = useWorkoutSessions();
  const { data: weights } = useWeights();
  const { data: achievements } = useAchievements();
  const personalization = usePersonalizationContext();
  const dashboardConfig = useMemo(() => getDashboardConfiguration(personalization), [personalization]);

  const tier = resolveUiTier('free', simulatedTier, mobileConfig.devToolsEnabled);
  const premium = isPremiumTier(tier);
  const goalLabel = goals.secondaryGoals?.length
    ? `${GOAL_OPTIONS.find((option) => option.value === goals.objective)?.label ?? 'General wellness'} · +${goals.secondaryGoals.length}`
    : GOAL_OPTIONS.find((option) => option.value === goals.objective)?.label ?? 'General wellness';
  const completedWorkouts = (sessions ?? []).filter((session) => session.status === 'completed').length;
  const unlocked = (achievements ?? []).filter((item) => item.progress.unlockedAt);
  const weightChange = useMemo(() => {
    const list = weights ?? [];
    if (list.length < 2) return null;
    return roundTo(list[list.length - 1]!.weightKg - list[0]!.weightKg, 1);
  }, [weights]);
  const completion = getProfileCompletionPercent(personalization);
  const missing = getMissingProfileInformation(personalization).filter((item) => !item.optional);
  const accountLabel =
    auth.mode === 'guest'
      ? 'Guest session · data on this device'
      : auth.isDemo
        ? 'Development demo account'
        : profile.email || 'Private account';

  const stats = [
    { label: 'Workouts', value: `${completedWorkouts}`, icon: Dumbbell },
    { label: 'Streak', value: `${dashboard?.streakDays ?? 0} d`, icon: Flame },
    ...(dashboardConfig.visibleSections.weightFocus
      ? [
          {
            label: 'Weight trend',
            value: weightChange == null ? '—' : `${weightChange > 0 ? '+' : ''}${formatWeight(Math.abs(weightChange), preferences.units)}`,
            icon: Scale,
          },
        ]
      : []),
    { label: 'Badges', value: `${unlocked.length} / ${achievements?.length ?? 8}`, icon: Award },
  ];

  return (
    <AppScreen scroll>
      <AppHeader
        back
        title="Profile"
        right={<Badge label={premium ? MEMBERSHIP_LABELS[tier] : 'Free'} tone={premium ? 'premium' : 'demo'} />}
      />

      <AppCard variant="default" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
          <AppAvatar
            name={profile.displayName}
            size={76}
            color={profile.avatarColor}
            imageUrl={profile.avatarLocalUri}
            ring
            accessibilityLabel="Your profile photograph"
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="section" weight="bold" style={{ fontSize: 22, lineHeight: 28 }} numberOfLines={1}>
              {profile.preferredName ?? profile.displayName}
            </AppText>
            <AppText variant="supporting" tone="secondary" numberOfLines={1} style={{ fontSize: 13 }}>
              {accountLabel}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] }}>
              <Badge label={MEMBERSHIP_LABELS[tier]} tone={premium ? 'premium' : 'primary'} icon={premium ? Sparkles : undefined} />
              <Badge label={goalLabel} tone="demo" icon={Target} />
              {profile.countryCode ? <Badge label={profile.countryCode} tone="primary" /> : null}
            </View>
          </View>
        </View>
        {premium && mobileConfig.devToolsEnabled ? (
          <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
            Membership shown is a development simulation. Local state never grants production premium access.
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[4] }}>
          <AppButton
            label="Edit profile"
            icon={Pencil}
            variant="secondary"
            size="sm"
            onPress={() => router.push('/profile/edit')}
            style={{ flex: 1 }}
          />
          <AppButton
            label="Settings"
            icon={Settings}
            variant="secondary"
            size="sm"
            onPress={() => router.push('/settings')}
            style={{ flex: 1 }}
          />
        </View>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
            Profile completion
          </AppText>
          <Badge label={`${completion}%`} tone={completion >= 80 ? 'primary' : 'demo'} />
        </View>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceSecondary, overflow: 'hidden' }}>
          <View style={{ width: `${Math.max(4, completion)}%`, height: '100%', backgroundColor: colors.primary, borderRadius: 4 }} />
        </View>
        <AppText variant="caption" tone="secondary" style={{ marginTop: spacing[3] }}>
          {completion >= 100
            ? 'Your personal profile is complete.'
            : missing.length > 0
              ? `Add: ${missing.map((item) => item.label).join(', ')}.`
              : 'Optional details can be added at any time.'}
        </AppText>
      </AppCard>

      <SectionHeader title="Personal statistics" subtitle="Calculated from your own records" style={{ marginBottom: spacing[3] }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing[5] }}>
        {stats.map((stat) => (
          <AppCard key={stat.label} variant="default" padding={14} style={{ width: '47.8%', flexGrow: 1 }}>
            <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={stat.icon} size={17} color={colors.primary} />
            </View>
            <AppText variant="section" weight="bold" tabular style={{ marginTop: spacing[2], fontSize: 22, lineHeight: 27 }}>
              {stat.value}
            </AppText>
            <AppText variant="caption" tone="secondary" style={{ marginTop: 1 }}>
              {stat.label}
            </AppText>
          </AppCard>
        ))}
      </View>

      <SectionHeader title="My preferences" subtitle="Everything personalizes your dashboard and plans" style={{ marginBottom: spacing[3] }} />
      <SettingsSection title="Personal information" icon={UserRound}>
        <SettingsRow icon={UserRound} label="Name, age, country & language" value={profile.preferredName ?? profile.displayName} onPress={() => router.push('/profile/edit')} />
        <SettingsRow
          icon={Scale}
          label="Measurement system"
          value={preferences.units === 'metric' ? 'Metric (kg · cm)' : 'Imperial (lb · ft)'}
          onPress={() => router.push('/settings/appearance')}
        />
      </SettingsSection>
      <SettingsSection title="Fitness profile" icon={Dumbbell}>
        <SettingsRow icon={Target} label="Goals, experience & activity" value={goalLabel} onPress={() => router.push('/settings/fitness')} />
        <SettingsRow
          icon={Dumbbell}
          label="Equipment & schedule"
          value={`${dashboardConfig.workoutAvailability.workoutsPerWeek}×/week · ${dashboardConfig.workoutAvailability.durationMinutes} min`}
          onPress={() => router.push('/settings/fitness')}
        />
        <SettingsRow
          icon={ShieldCheck}
          label="Personal constraints"
          value={personalization.profile.constraints.items.length > 0 ? `${personalization.profile.constraints.items.length} selected` : 'None'}
          onPress={() => router.push('/settings/fitness')}
        />
      </SettingsSection>
      <SettingsSection title="Nutrition profile" icon={Utensils}>
        <SettingsRow
          icon={Utensils}
          label="Dietary preferences & allergies"
          value={
            personalization.profile.nutrition.dietaryPreferences.length > 0
              ? personalization.profile.nutrition.dietaryPreferences.join(', ')
              : 'Halal'
          }
          onPress={() => router.push('/settings/nutrition')}
        />
        <SettingsRow
          icon={Leaf}
          label="Preferred cuisines"
          value={personalization.profile.cuisine.selected.length ? personalization.profile.cuisine.selected.slice(0, 2).join(', ') : 'Not set'}
          onPress={() => router.push('/settings/nutrition')}
        />
      </SettingsSection>
      <SettingsSection title="Islamic profile" icon={Moon}>
        <SettingsRow
          icon={Moon}
          label="Prayer, fasting & Ramadan"
          value={dashboardConfig.ramadanEnabled ? 'Ramadan mode on' : dashboardConfig.prayer.enabled ? 'Prayer preferences on' : 'Optional — off'}
          onPress={() => router.push('/settings/islamic')}
        />
      </SettingsSection>
      <SettingsSection title="Account & security" icon={ShieldCheck}>
        <SettingsRow
          icon={ShieldCheck}
          label="Account settings"
          value={auth.mode === 'guest' ? 'Create an account to sync' : auth.isDemo ? 'Demo session' : 'Email, password & identities'}
          onPress={() => router.push('/settings/account')}
        />
        <SettingsRow icon={Database} label="Active sessions" value={auth.mode === 'guest' ? 'This device only' : 'Manage devices'} onPress={() => router.push('/settings/sessions')} />
        <SettingsRow icon={Bell} label="Notifications" value={personalization.profile.notification.enabled ? 'Enabled' : 'Off'} onPress={() => router.push('/settings/notifications')} />
        <SettingsRow icon={ShieldCheck} label="Privacy & data" onPress={() => router.push('/settings/privacy')} />
      </SettingsSection>

      {unlocked.length > 0 ? (
        <>
          <SectionHeader
            title="Achievements"
            actionLabel="View all"
            onAction={() => router.push('/progress/achievements')}
            style={{ marginTop: spacing[5], marginBottom: spacing[3] }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing[5] }}>
            {unlocked.slice(0, 2).map((item) => (
              <AchievementCard key={item.achievement.id} achievement={item.achievement} progress={item.progress} />
            ))}
          </View>
        </>
      ) : null}

      <AppCard variant="default" padding={14} onPress={() => router.push('/subscription')} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.softGold, alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon icon={Crown} size={19} color={colors.gold} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
              Sunnah Fit Premium
            </AppText>
            <AppText variant="caption" tone="secondary" numberOfLines={1}>
              {premium ? 'Premium preview active · manage plans' : 'Plans, benefits and renewal information'}
            </AppText>
          </View>
          {!premium ? <Badge label="Preview" tone="lime" /> : null}
          <AppIcon icon={ChevronRight} size={18} color={colors.textMuted} />
        </View>
      </AppCard>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary" style={{ fontSize: 11.5, lineHeight: 17 }}>
          {auth.mode === 'guest'
            ? `Guest profile since ${formatDateMedium(profile.createdAt.slice(0, 10))}. Your data stays on this device until you create an account.`
            : `Profile since ${formatDateMedium(profile.createdAt.slice(0, 10))}. Health data, body measurements, religious preferences and photos are treated as sensitive and scoped to this account.`}
        </AppText>
      </AppCard>
    </AppScreen>
  );
}

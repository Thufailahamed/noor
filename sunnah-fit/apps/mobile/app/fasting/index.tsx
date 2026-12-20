import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  CalendarDays,
  Check,
  History,
  Moon,
  RotateCcw,
  Settings2,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react-native';
import {
  FASTING_TYPE_OPTIONS,
  RELIGIOUS_DATES_DISCLAIMER,
  formatDateLong,
  uuid,
  type FastingLog,
  type FastingStatus,
} from '@sunnahfit/shared';
import { FASTING_TYPE_DETAILS, getFastingStatusLabel } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useFastingLogs, useSaveFastingLog, todayISO } from '@/hooks/queries';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppIcon } from '@/components/ui/AppIcon';

const STATUS_OPTIONS: Array<{ value: FastingStatus; label: string; description: string; icon: typeof Check; tone: BadgeTone }> = [
  { value: 'fasted', label: 'Mark as fasted', description: 'A private check-in for today.', icon: Check, tone: 'success' },
  { value: 'not_fasted', label: 'Rest day — no penalty', description: 'No judgement, no lost streak, no negative messaging.', icon: RotateCcw, tone: 'demo' },
  { value: 'excused', label: 'Excused', description: 'Travel, illness or another valid reason — private to you.', icon: ShieldOff, tone: 'info' },
];

export default function FastingHubScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const today = todayISO();
  const profile = useAppStore((state) => state.profile);
  const { data: logs } = useFastingLogs();
  const saveLog = useSaveFastingLog();

  const todayLog = useMemo(() => (logs ?? []).find((log) => log.localDate === today), [logs, today]);
  const [status, setStatus] = useState<FastingStatus>(todayLog?.status ?? 'planned');

  const save = () => {
    const log: FastingLog = {
      id: todayLog?.id ?? uuid(),
      userId: profile.userId,
      localDate: today,
      timezone: profile.timezone,
      fastingType: todayLog?.fastingType ?? 'ramadan',
      status,
      suhoorLogged: todayLog?.suhoorLogged ?? false,
      iftarLogged: todayLog?.iftarLogged ?? false,
      note: todayLog?.note,
    };
    saveLog.mutate(log, {
      onSuccess: () => {
        haptics.success();
        toast.showToast('Fasting check-in saved', { variant: 'success' });
      },
      onError: () => {
        haptics.error();
        toast.showToast('Could not save your check-in. Please try again.', { variant: 'error' });
      },
    });
  };

  return (
    <AppScreen>
      <AppHeader back title="Fasting" subtitle="Private, flexible and judgement-free." right={<Badge label="Local demo" tone="demo" />} />

      <AppCard variant="ramadan" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#153A32', alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon icon={Moon} size={22} color="#DDB569" />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color="#DDB569" weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.7 }}>
              Today
            </AppText>
            <AppText variant="cardTitle" color="#F7F4EA">
              {formatDateLong(today)}
            </AppText>
          </View>
          <Badge label={getFastingStatusLabel(todayLog?.status ?? 'planned')} tone={todayLog?.status === 'fasted' ? 'success' : 'premium'} />
        </View>
        <AppText variant="supporting" color="#B9CEC4" style={{ marginTop: spacing[3] }}>
          Your check-in is stored locally and never ranked publicly. Non-fasting days are never penalised.
        </AppText>
      </AppCard>

      <SectionHeader title="Today’s check-in" style={{ marginBottom: spacing[3] }} />
      <View style={{ gap: spacing[2], marginBottom: spacing[4] }}>
        {STATUS_OPTIONS.map((option) => {
          const selected = status === option.value;
          return (
            <PressableScale
              key={option.value}
              onPress={() => {
                haptics.selection();
                setStatus(option.value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${option.label}. ${option.description}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing[3],
                padding: spacing[4],
                borderRadius: radii.lg,
                borderWidth: selected ? 2 : 1,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primarySoft : colors.surface,
              }}
            >
              <AppIcon icon={option.icon} size={20} color={selected ? colors.primaryDark : colors.textSecondary} />
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight="semibold">
                  {option.label}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {option.description}
                </AppText>
              </View>
              {selected ? <AppIcon icon={Check} size={18} color={colors.primaryDark} /> : null}
            </PressableScale>
          );
        })}
      </View>
      <AppButton
        label={todayLog ? 'Update today’s check-in' : 'Save today’s check-in'}
        onPress={save}
        loading={saveLog.isPending}
        style={{ marginBottom: spacing[5] }}
      />

      <View style={{ flexDirection: 'row', gap: spacing[3], marginBottom: spacing[5] }}>
        {[
          { label: 'Calendar', href: '/ramadan/calendar', icon: CalendarDays },
          { label: 'History', href: '/fasting/history', icon: History },
          { label: 'Preferences', href: '/fasting/preferences', icon: Settings2 },
        ].map((link) => (
          <PressableScale
            key={link.href}
            onPress={() => router.push(link.href as never)}
            accessibilityRole="button"
            accessibilityLabel={link.label}
            style={{
              flex: 1,
              minHeight: 80,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            }}
          >
            <AppIcon icon={link.icon} size={20} color={colors.primaryDark} />
            <AppText variant="label" weight="semibold">
              {link.label}
            </AppText>
          </PressableScale>
        ))}
      </View>

      <SectionHeader title="Fasting categories" subtitle="Prepared for future tracking · current check-ins are local demonstrations" style={{ marginBottom: spacing[3] }} />
      <View style={{ gap: spacing[2], marginBottom: spacing[5] }}>
        {FASTING_TYPE_DETAILS.map((item) => (
          <AppCard key={item.type} variant="default" padding={spacing[4]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight="semibold">
                  {item.title}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {item.description}
                </AppText>
                <AppText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                  {item.note}
                </AppText>
              </View>
              <Badge
                label={FASTING_TYPE_OPTIONS.find((option) => option.value === item.type)?.label === item.title ? 'Category' : 'Prepared'}
                tone="demo"
              />
            </View>
          </AppCard>
        ))}
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
          <AppIcon icon={ShieldCheck} size={19} color={colors.primaryDark} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            {RELIGIOUS_DATES_DISCLAIMER} Sunnah Fit does not issue religious rulings or create authoritative fatwas. For questions about exemptions or worship, consult a qualified local scholar. For health concerns around fasting, speak with a qualified healthcare professional.
          </AppText>
        </View>
      </AppCard>

      <AppButton label="Open Ramadan hub" variant="secondary" onPress={() => router.push('/ramadan')} style={{ marginBottom: spacing[6] }} />
    </AppScreen>
  );
}

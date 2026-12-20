import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Scale, Trash2 } from 'lucide-react-native';
import { formatDateMedium, formatWeight, formatWeightValue, kgToDisplayWeight, displayWeightToKg, type ISODate } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAddWeight, useWeights, todayISO } from '@/hooks/queries';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { DatePicker, TextInput, WeightRuler } from '@/components/forms';

export default function LogWeightScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const today = todayISO();
  const units = useAppStore((state) => state.preferences.units);
  const timezone = useAppStore((state) => state.profile.timezone);
  const { data: weights } = useWeights();
  const addWeight = useAddWeight();
  const [date, setDate] = useState<ISODate>(today);
  const [weightKg, setWeightKg] = useState(78.4);
  const [note, setNote] = useState('');

  useEffect(() => {
    const existing = (weights ?? []).find((log) => log.localDate === date);
    if (existing) {
      setWeightKg(existing.weightKg);
      setNote(existing.note ?? '');
    } else {
      const latest = weights?.[weights.length - 1];
      setWeightKg(latest?.weightKg ?? 75);
      setNote('');
    }
  }, [date, weights]);

  const recent = useMemo(() => [...(weights ?? [])].sort((a, b) => b.localDate.localeCompare(a.localDate)).slice(0, 6), [weights]);

  const save = () => {
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 400) {
      toast.showToast('Enter a weight between 25 and 400 kg.', { variant: 'error' });
      return;
    }
    addWeight.mutate(
      { weightKg: Math.round(weightKg * 10) / 10, localDate: date, note: note.trim() || undefined },
      {
        onSuccess: () => {
          haptics.success();
          toast.showToast('Weight saved', { variant: 'success' });
          router.back();
        },
        onError: (error) => {
          haptics.error();
          toast.showToast(error instanceof Error ? error.message : 'Could not save weight.', { variant: 'error' });
        },
      },
    );
  };

  return (
    <AppScreen
      scroll
      keyboardAvoiding
      footer={<AppButton label="Save weight" onPress={save} loading={addWeight.isPending} size="lg" />}
    >
      <AppHeader back title="Log weight" subtitle="Stored privately on this device. One entry per day." />
      <DatePicker label="Date" value={date} onChange={setDate} maxDate={today} />
      <AppCard variant="default" padding={spacing[5]} style={{ marginTop: spacing[4], marginBottom: spacing[4] }}>
        <WeightRuler valueKg={weightKg} onChange={setWeightKg} units={units} label="Your weight" />
        <AppText variant="caption" tone="secondary" align="center" style={{ marginTop: spacing[2] }}>
          {formatWeight(weightKg, units)} · stored as {weightKg.toFixed(1)} kg
        </AppText>
      </AppCard>
      <TextInput
        label="Note (optional)"
        placeholder="e.g. Morning weigh-in"
        value={note}
        onChangeText={setNote}
        maxLength={120}
        containerStyle={{ marginBottom: spacing[5] }}
      />
      <AppText variant="cardTitle" style={{ marginBottom: spacing[3] }}>
        Recent entries
      </AppText>
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        {recent.length === 0 ? (
          <AppText variant="supporting" tone="secondary">
            No weight entries yet.
          </AppText>
        ) : (
          recent.map((log, index) => (
            <View
              key={log.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing[3],
                paddingVertical: 10,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.border,
              }}
            >
              <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
                <Scale size={16} color={colors.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="supporting" weight="semibold">
                  {formatDateMedium(log.localDate)}
                </AppText>
                {log.note ? (
                  <AppText variant="caption" tone="secondary">
                    {log.note}
                  </AppText>
                ) : null}
              </View>
              <AppText variant="label" weight="bold">
                {formatWeight(log.weightKg, units)}
              </AppText>
            </View>
          ))
        )}
      </AppCard>
      <AppText variant="caption" tone="muted" style={{ marginBottom: spacing[4] }}>
        Demonstration trend data is not a medical assessment. Weight naturally fluctuates day to day.
      </AppText>
    </AppScreen>
  );
}

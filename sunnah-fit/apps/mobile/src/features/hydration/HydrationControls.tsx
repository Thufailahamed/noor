import React, { useState } from 'react';
import { View } from 'react-native';
import { Droplets, Plus } from 'lucide-react-native';
import { formatVolume, type ISODate } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAddHydration } from '@/hooks/queries';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Stepper } from '@/components/forms/Stepper';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { HydrationProgress } from '@/components/charts/HydrationProgress';

export interface HydrationControlsProps {
  date: ISODate;
  currentMl: number;
  targetMl: number;
  compact?: boolean;
}

/** Shared hydration UI: progress, +250 ml quick add and custom amount sheet. */
export function HydrationControls({ date, currentMl, targetMl, compact = false }: HydrationControlsProps) {
  const { spacing } = useTheme();
  const units = useAppStore((state) => state.preferences.units);
  const addHydration = useAddHydration();
  const toast = useToast();
  const haptics = useHaptics();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [customMl, setCustomMl] = useState(300);

  const add = (amountMl: number) => {
    addHydration.mutate(
      { amountMl, localDate: date },
      {
        onSuccess: () => {
          haptics.success();
          toast.showToast(`+${formatVolume(amountMl, units)} logged`, { variant: 'success' });
        },
        onError: (error) => {
          haptics.error();
          toast.showToast(error instanceof Error ? error.message : 'Could not log water. Try again.', { variant: 'error' });
        },
      },
    );
  };

  return (
    <View style={{ gap: spacing[4] }}>
      <HydrationProgress currentMl={currentMl} targetMl={targetMl} units={units} compact={compact} />
      <View style={{ flexDirection: 'row', gap: spacing[2] }}>
        <AppButton
          label="Add 250 ml"
          icon={Droplets}
          size="sm"
          loading={addHydration.isPending}
          onPress={() => add(250)}
          style={{ flex: 1 }}
          accessibilityLabel="Add 250 ml water"
        />
        <AppButton
          label="Custom"
          icon={Plus}
          size="sm"
          variant="outline"
          onPress={() => setSheetOpen(true)}
          style={{ flex: 1 }}
        />
      </View>
      <BottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Add water"
        subtitle="Choose an amount to log for this day."
        scroll={false}
        footer={
          <AppButton
            label={`Log ${formatVolume(customMl, units)}`}
            loading={addHydration.isPending}
            onPress={() => {
              add(customMl);
              setSheetOpen(false);
            }}
          />
        }
      >
        <View style={{ gap: spacing[4], paddingBottom: spacing[3] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing[2] }}>
            <AppIcon icon={Droplets} size={22} color="#42B8F5" />
            <AppText variant="title">{formatVolume(customMl, units)}</AppText>
          </View>
          <Stepper label="Amount" value={customMl} min={50} max={1500} step={50} onChange={setCustomMl} suffix="ml" />
          <View style={{ flexDirection: 'row', gap: spacing[2], justifyContent: 'center' }}>
            {[200, 300, 500, 750].map((preset) => (
              <AppButton
                key={preset}
                label={`${preset}`}
                variant={customMl === preset ? 'primary' : 'secondary'}
                size="sm"
                fullWidth={false}
                onPress={() => setCustomMl(preset)}
                accessibilityLabel={`${preset} millilitres`}
              />
            ))}
          </View>
        </View>
      </BottomSheet>
    </View>
  );
}

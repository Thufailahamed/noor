import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/theme';
import { repository } from '@/repositories';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { TextInput, NumberInput } from '@/components/forms';

export default function CreateCustomFoodScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [servingLabel, setServingLabel] = useState('1 serving');
  const [servingGrams, setServingGrams] = useState('150');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const grams = Number(servingGrams);
    const cals = Number(calories);
    const p = Number(protein || 0);
    const c = Number(carbs || 0);
    const f = Number(fat || 0);
    const fib = fiber.trim() ? Number(fiber) : undefined;
    if (!name.trim()) {
      setError('Enter a food name.');
      return;
    }
    if (!Number.isFinite(grams) || grams <= 0 || !Number.isFinite(cals) || cals < 0) {
      setError('Enter a valid serving size and calories.');
      return;
    }
    if ([p, c, f].some((value) => !Number.isFinite(value) || value < 0) || (fib !== undefined && (!Number.isFinite(fib) || fib < 0))) {
      setError('Macros must be zero or positive numbers.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await repository.addCustomFood({
        name: name.trim(),
        servingLabel: servingLabel.trim() || '1 serving',
        servingGrams: grams,
        calories: cals,
        proteinG: p,
        carbsG: c,
        fatG: f,
        fiberG: fib,
      });
      await queryClient.invalidateQueries({ queryKey: ['foods'] });
      haptics.success();
      toast.showToast(`${name.trim()} added to your custom foods`, { variant: 'success' });
      router.back();
    } catch {
      setError('Could not save this food. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen
      scroll
      keyboardAvoiding
      footer={<AppButton label="Save custom food" onPress={save} loading={saving} size="lg" />}
    >
      <AppHeader back title="Create custom food" subtitle="Values are stored locally and marked as estimated." />
      <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[4] }}>
        <TextInput label="Food name" placeholder="e.g. Homemade chicken soup" value={name} onChangeText={setName} required error={error && !name.trim() ? error : null} />
        <TextInput label="Serving label" placeholder="1 bowl" value={servingLabel} onChangeText={setServingLabel} required />
        <NumberInput label="Serving size" value={servingGrams} onChangeText={setServingGrams} suffix="g" required />
        <NumberInput label="Calories per serving" value={calories} onChangeText={setCalories} suffix="kcal" placeholder="e.g. 320" required />
        <View style={{ flexDirection: 'row', gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <NumberInput label="Protein" value={protein} onChangeText={setProtein} suffix="g" placeholder="0" />
          </View>
          <View style={{ flex: 1 }}>
            <NumberInput label="Carbs" value={carbs} onChangeText={setCarbs} suffix="g" placeholder="0" />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <NumberInput label="Fat" value={fat} onChangeText={setFat} suffix="g" placeholder="0" />
          </View>
          <View style={{ flex: 1 }}>
            <NumberInput label="Fiber (optional)" value={fiber} onChangeText={setFiber} suffix="g" placeholder="0" />
          </View>
        </View>
        {error ? (
          <AppText variant="supporting" color="#DC2626" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted">
          Custom foods are clearly marked as estimated. For allergies or medical nutrition decisions, always verify with the packaging or a qualified professional.
        </AppText>
      </AppCard>
    </AppScreen>
  );
}

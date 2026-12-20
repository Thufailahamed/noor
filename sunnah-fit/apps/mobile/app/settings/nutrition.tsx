import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ShieldCheck, Utensils } from 'lucide-react-native';
import {
  ALLERGY_OPTIONS,
  BUDGET_OPTIONS,
  COOKING_PREFERENCE_OPTIONS,
  CUISINE_OPTIONS,
  DEMO_NUTRITION_TARGETS,
  DIETARY_OPTIONS,
  DISLIKED_INGREDIENT_OPTIONS,
  type CookingPreference,
  type DietaryPreference,
  type FoodBudget,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { syncPreferencesSection } from '@/services/syncService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge, Chip } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { AlertDialog } from '@/components/feedback/Modals';
import { NumberInput, TextInput } from '@/components/forms';

export default function NutritionSettingsScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const onboarding = useAppStore((state) => state.onboarding);
  const updateOnboardingData = useAppStore((state) => state.updateOnboardingData);
  const data = onboarding.data;

  const initialDiet = data.dietaryPreferences ?? ['halal'];
  const initialCuisines = data.cuisines ?? [];
  const initialAllergies = data.allergies ?? [];
  const initialDisliked = data.dislikedIngredients ?? [];
  const initialCooking = data.cookingPreferences ?? [];
  const initialBudget = data.foodBudget;

  const [diet, setDiet] = useState<DietaryPreference[]>([...initialDiet]);
  const [cuisines, setCuisines] = useState<string[]>([...initialCuisines]);
  const [allergies, setAllergies] = useState<string[]>([...initialAllergies]);
  const [otherAllergies, setOtherAllergies] = useState(data.otherAllergies ?? '');
  const [disliked, setDisliked] = useState<string[]>([...initialDisliked]);
  const [cooking, setCooking] = useState<CookingPreference[]>([...initialCooking]);
  const [budget, setBudget] = useState<FoodBudget | undefined>(initialBudget);
  const [weeklyBudget, setWeeklyBudget] = useState(data.weeklyFoodBudget != null ? String(data.weeklyFoodBudget) : '');
  const [currency, setCurrency] = useState(data.budgetCurrency ?? 'USD');
  const [discardVisible, setDiscardVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const toggle = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const dirty = useMemo(
    () =>
      JSON.stringify(diet) !== JSON.stringify(initialDiet) ||
      JSON.stringify(cuisines) !== JSON.stringify(initialCuisines) ||
      JSON.stringify(allergies) !== JSON.stringify(initialAllergies) ||
      otherAllergies !== (data.otherAllergies ?? '') ||
      JSON.stringify(disliked) !== JSON.stringify(initialDisliked) ||
      JSON.stringify(cooking) !== JSON.stringify(initialCooking) ||
      budget !== initialBudget ||
      weeklyBudget !== (data.weeklyFoodBudget != null ? String(data.weeklyFoodBudget) : '') ||
      currency !== (data.budgetCurrency ?? 'USD'),
    [
      allergies,
      budget,
      cooking,
      cuisines,
      currency,
      data.budgetCurrency,
      data.otherAllergies,
      data.weeklyFoodBudget,
      diet,
      disliked,
      initialAllergies,
      initialBudget,
      initialCooking,
      initialCuisines,
      initialDiet,
      initialDisliked,
      otherAllergies,
      weeklyBudget,
    ],
  );

  const requestBack = () => {
    if (dirty) setDiscardVisible(true);
    else router.back();
  };

  const save = async () => {
    if (saving) return;
    const parsedBudget = weeklyBudget.trim() ? Number(weeklyBudget) : undefined;
    if (parsedBudget !== undefined && (!Number.isFinite(parsedBudget) || parsedBudget < 0)) {
      toast.showToast('Enter a valid budget amount or leave it blank.', { variant: 'error' });
      return;
    }
    if (currency && !/^[A-Za-z]{3}$/.test(currency)) {
      toast.showToast('Use a three-letter currency code such as USD, AED or LKR.', { variant: 'error' });
      return;
    }
    setSaving(true);
    const safeDiet = diet.length > 0 ? diet : (['halal'] as DietaryPreference[]);
    const hasProfessionalGuidance = (data.constraints ?? []).includes('professional_dietary_guidance');
    const avoidAutomatedTargets = (data.constraints ?? []).includes('avoid_automated_targets');
    updateOnboardingData({
      dietaryPreferences: safeDiet,
      cuisines,
      allergies,
      otherAllergies: otherAllergies.trim() || undefined,
      dislikedIngredients: disliked,
      cookingPreferences: cooking,
      foodBudget: budget,
      weeklyFoodBudget: parsedBudget,
      budgetCurrency: parsedBudget !== undefined ? currency.toUpperCase() : data.budgetCurrency,
      budgetPeriod: parsedBudget !== undefined ? 'week' : data.budgetPeriod,
    });
    await syncPreferencesSection('nutrition', {
      nutrition: {
        dietaryPreferences: safeDiet,
        foodBudget: budget,
        weeklyBudget: parsedBudget,
        budgetCurrency: parsedBudget !== undefined ? currency.toUpperCase() : undefined,
        budgetPeriod: parsedBudget !== undefined ? 'week' : undefined,
        cookingPreferences: cooking,
      },
      dietaryRestrictions: {
        allergies,
        otherAllergies: otherAllergies.trim() || undefined,
        dislikedIngredients: disliked,
        hasProfessionalGuidance,
        avoidAutomatedTargets,
      },
      cuisine: {
        selected: cuisines,
        cookingPreferences: cooking,
        foodBudget: budget,
      },
    });
    setSaving(false);
    haptics.success();
    toast.showToast('Nutrition preferences saved', { variant: 'success' });
    router.back();
  };

  return (
    <AppScreen
      scroll
      footer={<AppButton label="Save nutrition preferences" onPress={() => void save()} size="lg" loading={saving} />}
    >
      <AppHeader back onBack={requestBack} title="Nutrition preferences" subtitle="Diet, cuisines, allergies and budget" />

      <AppCard variant="feature" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] }}>
          <AppText variant="cardTitle" color={colors.onFeature}>Nutrition targets</AppText>
          <Badge label="Demonstration targets" tone="demo" />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
          {[
            { label: 'Calories', value: `${DEMO_NUTRITION_TARGETS.dailyCalorieTarget} kcal` },
            { label: 'Protein', value: `${DEMO_NUTRITION_TARGETS.proteinTargetG} g` },
            { label: 'Carbs', value: `${DEMO_NUTRITION_TARGETS.carbTargetG} g` },
            { label: 'Fat', value: `${DEMO_NUTRITION_TARGETS.fatTargetG} g` },
            { label: 'Water', value: '2.5 L' },
          ].map((item) => (
            <View key={item.label} style={{ width: '31%', flexGrow: 1, padding: spacing[3], borderRadius: radii.md, backgroundColor: 'rgba(255,255,255,0.09)' }}>
              <AppText variant="label" weight="bold" color={colors.onFeature}>
                {item.value}
              </AppText>
              <AppText variant="caption" color={colors.onFeatureMuted}>
                {item.label}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="caption" color={colors.onFeatureMuted} style={{ marginTop: spacing[3] }}>
          These are clearly labelled demonstration values, not a personalised prescription. Personalised targets with qualified review are planned for a future update.
        </AppText>
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Dietary preferences
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
        {DIETARY_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={diet.includes(option.value)}
            onPress={() => setDiet((current) => toggle(current, option.value))}
          />
        ))}
      </View>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Preferred cuisines
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
        {CUISINE_OPTIONS.map((cuisine) => (
          <Chip
            key={cuisine}
            label={cuisine}
            selected={cuisines.includes(cuisine)}
            onPress={() => setCuisines((current) => toggle(current, cuisine))}
          />
        ))}
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
          <AppIcon icon={ShieldCheck} size={18} color={colors.primaryDark} />
          <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
            Allergies & restrictions (sensitive)
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[3] }}>
          {ALLERGY_OPTIONS.map((allergy) => (
            <Chip
              key={allergy}
              label={allergy}
              selected={allergies.includes(allergy)}
              onPress={() => setAllergies((current) => toggle(current, allergy))}
            />
          ))}
        </View>
        {allergies.includes('Other') ? (
          <TextInput
            label="Other allergy or restriction"
            value={otherAllergies}
            onChangeText={setOtherAllergies}
            placeholder="Describe briefly"
            maxLength={280}
            hint="Stored privately with your account or guest profile."
          />
        ) : null}
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          Allergies are stored as structured planning constraints. AI-generated recipes can never be guaranteed allergen-free — always check labels and ingredients.
        </AppText>
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Ingredients you would rather avoid
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
        {DISLIKED_INGREDIENT_OPTIONS.map((ingredient) => (
          <Chip
            key={ingredient}
            label={ingredient}
            selected={disliked.includes(ingredient)}
            onPress={() => setDisliked((current) => toggle(current, ingredient))}
          />
        ))}
      </View>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Cooking routine
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
        {COOKING_PREFERENCE_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={cooking.includes(option.value)}
            onPress={() => setCooking((current) => toggle(current, option.value))}
          />
        ))}
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[3] }}>
          <AppIcon icon={Utensils} size={18} color={colors.primaryDark} />
          <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
            Food budget (optional)
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[3] }}>
          {BUDGET_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.value === 'balanced' ? 'Moderate' : option.label}
              selected={budget === option.value}
              onPress={() => setBudget((current) => (current === option.value ? undefined : option.value))}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <TextInput
              label="Currency"
              value={currency}
              onChangeText={(value) => setCurrency(value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3))}
              autoCapitalize="characters"
              maxLength={3}
              placeholder="USD"
            />
          </View>
          <View style={{ flex: 1.4 }}>
            <NumberInput
              label="Weekly amount"
              value={weeklyBudget}
              onChangeText={setWeeklyBudget}
              decimal={false}
              placeholder="Optional"
            />
          </View>
        </View>
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          Never inferred from nationality or location. Localised currency formatting is supported.
        </AppText>
      </AppCard>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary">
          Dietary preferences, allergies and cuisine choices are kept isolated to this account or guest profile and are never sent to advertising or analytics services.
        </AppText>
      </AppCard>

      <AlertDialog
        visible={discardVisible}
        title="Discard unsaved changes?"
        message="Your nutrition preferences have not been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => {
          setDiscardVisible(false);
          router.back();
        }}
        onCancel={() => setDiscardVisible(false)}
      />
    </AppScreen>
  );
}

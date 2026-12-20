import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import {
  Bell,
  Droplets,
  Heart,
  Plus,
  ScanLine,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import {
  ACHIEVEMENT_CATALOG,
  COACH_PERSONALITIES,
  EXERCISE_CATALOG,
  FOOD_CATALOG,
  SUBSCRIPTION_PLANS,
  WORKOUT_CATALOG,
  addDays,
  formatDateShort,
  toISODate,
  type ISODate,
} from '@sunnahfit/shared';
import { getSamplePrayerSchedule, getSampleRamadanPreferences } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { mobileConfig } from '@/config';
import { useAppStore } from '@/stores/useAppStore';
import { buildDemoDataset } from '@/mocks/fixtures';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import {
  AppAvatar,
  AppButton,
  AppCard,
  AppIcon,
  AppImage,
  AppText,
  Badge,
  Chip,
  Divider,
  FloatingActionButton,
  FoodPhoto,
  IconButton,
  PhotoHero,
  PressableScale,
  SectionHeader,
  StatusPill,
  WorkoutPhoto,
} from '@/components/ui';
import {
  Checkbox,
  DatePicker,
  HeightSelector,
  NumberInput,
  PasswordInput,
  RadioGroup,
  SearchInput,
  SegmentedControl,
  SelectInput,
  Slider,
  Stepper,
  TextInput,
  TimePicker,
  ToggleSwitch,
  UnitSelector,
  WeightRuler,
} from '@/components/forms';
import {
  AlertDialog,
  BottomSheet,
  ConfirmationModal,
  EmptyState,
  ErrorState,
  FullScreenLoader,
  LoadingSpinner,
  OfflineBanner,
  PermissionRequestCard,
  PremiumGate,
  SkeletonLoader,
  Snackbar,
  Toast,
} from '@/components/feedback';
import {
  ActivityHeatmap,
  AnimatedCalorieRing,
  AnimatedNumber,
  CircularProgressRing,
  GoalProgressCard,
  HydrationProgress,
  LineChart,
  MacroProgressBar,
  NutritionBreakdown,
  ProgressComparison,
  WeeklyBarChart,
  WorkoutWeekBars,
} from '@/components/charts';
import {
  AICoachCard,
  AchievementCard,
  DailySummaryCard,
  DateStrip,
  ExerciseCard,
  FastingCountdownCard,
  FoodItem,
  HydrationRow,
  MealCard,
  NutritionHeroCard,
  PrayerTimeCard,
  RamadanDayCard,
  RecommendationCard,
  StreakCard,
  SubscriptionCard,
  WorkoutCard,
  WorkoutHeroCard,
} from '@/components/cards';
import { QuantityStepper } from '@/components/nutrition';
import { RamadanHero } from '@/components/ramadan';
import { BrandMark, BrandWordmark } from '@/components/brand/BrandMark';
import { BrandHeader } from '@/components/navigation/BrandHeader';
import {
  CoachAvatar,
  NutritionIllustration,
  RamadanIllustration,
  ScannerIllustration,
  WelcomeHeroIllustration,
  WorkoutIllustration,
} from '@/components/illustrations/Illustrations';
import { useToast } from '@/providers/ToastProvider';
import { ScanningPulse } from '@/components/animations';

const TODAY = toISODate(new Date());

function ShowcaseSection({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ marginBottom: spacing[6] }}>
      <SectionHeader title={title} subtitle={subtitle} style={{ marginBottom: spacing[3] }} />
      {children}
    </View>
  );
}

/** Development-only design system showcase for reviewing tokens, themes and components. */
export default function DesignSystemShowcaseScreen() {
  const { colors, spacing, nutrition } = useTheme();
  const toast = useToast();
  const simulatedTier = useAppStore((state) => state.simulatedMembership);
  const themeMode = useAppStore((state) => state.preferences.theme);
  const ramadanMode = useAppStore((state) => state.preferences.ramadanModeEnabled);
  const setTheme = useAppStore((state) => state.setTheme);
  const setRamadanMode = useAppStore((state) => state.setRamadanMode);
  const dataset = useMemo(() => buildDemoDataset(new Date()), []);

  const [text, setText] = useState('Thufail');
  const [password, setPassword] = useState('sunnahfit');
  const [search, setSearch] = useState('');
  const [number, setNumber] = useState('78.4');
  const [selectValue, setSelectValue] = useState('balanced');
  const [date, setDate] = useState<ISODate>(TODAY);
  const [time, setTime] = useState('05:10');
  const [toggle, setToggle] = useState(true);
  const [checkbox, setCheckbox] = useState(true);
  const [radio, setRadio] = useState('moderate');
  const [segment, setSegment] = useState('week');
  const [slider, setSlider] = useState(2.5);
  const [stepper, setStepper] = useState(4);
  const [weightKg, setWeightKg] = useState(78.4);
  const [heightCm, setHeightCm] = useState(176);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);

  if (!mobileConfig.devToolsEnabled) {
    return <Redirect href="/settings" />;
  }

  const prayerSchedule = getSamplePrayerSchedule(TODAY, 'UTC');
  const ramadanPrefs = getSampleRamadanPreferences(TODAY, 'UTC');
  const food = FOOD_CATALOG[0]!;
  const exercise = EXERCISE_CATALOG[0]!;
  const workout = WORKOUT_CATALOG[0]!;
  const achievement = ACHIEVEMENT_CATALOG[0]!;
  const achievementProgress = {
    achievementId: achievement.id,
    progress: 1,
    target: achievement.threshold,
    unlockedAt: new Date().toISOString(),
  };
  const annualPlan = SUBSCRIPTION_PLANS.find((plan) => plan.id === 'annual') ?? SUBSCRIPTION_PLANS[0]!;
  const sampleMeal = dataset.meals[0]!;
  const lineData = dataset.weights.slice(-10).map((log) => ({ label: formatDateShort(log.localDate), value: log.weightKg }));
  const heatmap = Array.from({ length: 28 }, (_, index) => ({
    date: addDays(TODAY, index - 27),
    intensity: ((index * 3) % 5) as 0 | 1 | 2 | 3 | 4,
  }));

  return (
    <AppScreen>
      <AppHeader
        back
        title="Design system showcase"
        subtitle="Development only · every theme and component state"
        right={<Badge label="Dev only" tone="warning" />}
      />

      <ShowcaseSection title="Theme preview" subtitle="Light, dark and Ramadan modes · reduced motion is respected everywhere">
        <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
          <SegmentedControl
            label="Preview theme"
            value={themeMode}
            onChange={(value) => setTheme(value)}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
          <ToggleSwitch
            label="Ramadan mode"
            description="Switches the whole app to the dedicated deep-emerald Ramadan theme."
            value={ramadanMode}
            onValueChange={setRamadanMode}
          />
        </AppCard>
      </ShowcaseSection>

      <ShowcaseSection title="Theme tokens" subtitle="Semantic colours and shared nutrition palette">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            ['Background', colors.background],
            ['Surface', colors.surface],
            ['Surface 2', colors.surfaceSecondary],
            ['Primary', colors.primary],
            ['Primary dark', colors.primaryDark],
            ['Deep emerald', colors.deepEmerald],
            ['Feature dark', colors.featureDark],
            ['Accent lime', colors.accent],
            ['Text', colors.textPrimary],
            ['Secondary', colors.textSecondary],
            ['Muted', colors.textMuted],
            ['Border', colors.border],
            ['Gold', colors.gold],
            ['Error', colors.error],
            ['Calories', nutrition.calories],
            ['Protein', nutrition.protein],
            ['Carbs', nutrition.carbohydrates],
            ['Fat', nutrition.fat],
            ['Water', nutrition.water],
            ['Fiber', nutrition.fiber],
          ].map(([label, color]) => (
            <View key={label} style={{ width: '22%', flexGrow: 1, minWidth: 72, gap: 4 }}>
              <View style={{ height: 40, borderRadius: 12, backgroundColor: color, borderWidth: 1, borderColor: colors.border }} />
              <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 10.5 }}>
                {label}
              </AppText>
            </View>
          ))}
        </View>
      </ShowcaseSection>

      <ShowcaseSection title="Brand & illustrations">
        <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4], flexWrap: 'wrap' }}>
            <BrandMark size={52} />
            <BrandMark size={52} variant="light" />
            <BrandMark size={52} variant="dark" />
            <BrandMark size={52} variant="tile" />
            <BrandMark size={52} variant="mono" />
            <AppAvatar name="Thufail Ahamed" size={52} />
            <CoachAvatar personalityId="zayd" size={48} />
            <CoachAvatar personalityId="rayyan" size={48} />
            <CoachAvatar personalityId="amina" size={48} />
            <CoachAvatar personalityId="maryam" size={48} />
          </View>
          <WelcomeHeroIllustration height={170} />
          <View style={{ flexDirection: 'row', gap: spacing[3] }}>
            <View style={{ flex: 1 }}>
              <NutritionIllustration height={120} />
            </View>
            <View style={{ flex: 1 }}>
              <RamadanIllustration height={120} />
            </View>
          </View>
          <ScannerIllustration height={120} />
          <WorkoutIllustration coverKey="ramadan" height={110} />
        </AppCard>
      </ShowcaseSection>

      <ShowcaseSection title="Typography">
        <AppCard variant="default" padding={spacing[4]} style={{ gap: 6 }}>
          <AppText variant="displayXl">48 Display XL</AppText>
          <AppText variant="display">40 Display</AppText>
          <AppText variant="displayCompact">34 Compact display</AppText>
          <AppText variant="screenTitle">32 Screen title</AppText>
          <AppText variant="title">28 Title</AppText>
          <AppText variant="section">21 Section heading</AppText>
          <AppText variant="cardTitle">17 Card heading</AppText>
          <AppText variant="bodyLarge">16 Body large medium</AppText>
          <AppText variant="body">15 Body text in Inter Regular</AppText>
          <AppText variant="supporting" tone="secondary">
            14 Supporting text secondary
          </AppText>
          <AppText variant="caption" tone="muted">
            12 Caption muted
          </AppText>
          <AppText variant="label" weight="semibold" tone="primary">
            13 Label semibold primary
          </AppText>
          <AppText variant="dataLabel" tabular>
            1,340 kcal · 02:14:36 · tabular data label
          </AppText>
        </AppCard>
      </ShowcaseSection>

      <ShowcaseSection title="Signature components" subtitle="Photo-led cards, rings, hydration glasses and Ramadan hero">
        <View style={{ gap: spacing[4] }}>
          <BrandHeader unread={2} />
          <NutritionHeroCard
            consumed={1340}
            target={2200}
            remaining={860}
            proteinG={87}
            proteinTargetG={150}
            carbsG={158}
            carbTargetG={250}
            fatG={42}
            fatTargetG={67}
            onPress={() => toast.showToast('Nutrition card pressed')}
          />
          <HydrationRow date={TODAY} currentMl={1250} targetMl={2500} />
          <WorkoutHeroCard
            workout={workout}
            completed={false}
            onPress={() => toast.showToast('Workout details pressed')}
            onStart={() => toast.showToast('Workout start pressed')}
          />
          <View style={{ flexDirection: 'row', gap: spacing[3], alignItems: 'center' }}>
            <FoodPhoto foodId="food_chicken_biryani" size={72} />
            <FoodPhoto foodId="food_oats_dates" size={72} />
            <FoodPhoto foodId="food_unknown" size={72} />
            <WorkoutPhoto photoKey="workoutMobility" width={88} height={72} />
            <QuantityStepper value={1} onChange={() => undefined} label="Sample portion" />
          </View>
          <PhotoHero photoKey="fitnessHero" height={160} radius={24} contentPosition="center" accessibilityLabel="Fitness hero photograph">
            <View style={{ flex: 1, justifyContent: 'flex-end', padding: 14 }}>
              <AppText variant="cardTitle" weight="bold" color="#F5F8F6">
                PhotoHero · local WebP photography
              </AppText>
            </View>
          </PhotoHero>
          <RamadanHero
            dayNumber={12}
            totalDays={30}
            suhoorEndTime={ramadanPrefs.suhoorEndTime}
            iftarTime={ramadanPrefs.iftarTime}
            header={<BrandWordmark size={24} tone="light" />}
          />
          <WorkoutWeekBars
            data={[
              { label: 'Mon', value: 35, completed: true },
              { label: 'Tue', value: 42, completed: true },
              { label: 'Wed', value: 0, completed: false },
              { label: 'Thu', value: 52, completed: true },
              { label: 'Fri', value: 0, completed: false },
              { label: 'Sat', value: 44, completed: true },
              { label: 'Sun', value: 0, completed: false },
            ]}
          />
        </View>
      </ShowcaseSection>

      <ShowcaseSection title="Buttons, icons & cards">
        <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
          <AppButton label="Primary action" icon={Plus} onPress={() => toast.showToast('Primary pressed', { variant: 'success' })} />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <AppButton label="Secondary" variant="secondary" fullWidth={false} onPress={() => toast.showToast('Secondary pressed')} />
            <AppButton label="Outline" variant="outline" fullWidth={false} onPress={() => toast.showToast('Outline pressed')} />
            <AppButton label="Accent" variant="accent" fullWidth={false} onPress={() => toast.showToast('Accent pressed')} />
            <AppButton label="Gold" variant="gold" fullWidth={false} onPress={() => toast.showToast('Gold pressed')} />
            <AppButton label="Danger" variant="danger" fullWidth={false} onPress={() => toast.showToast('Danger pressed')} />
            <AppButton label="Ghost" variant="ghost" fullWidth={false} onPress={() => toast.showToast('Ghost pressed')} />
            <AppButton label="Disabled" disabled fullWidth={false} />
            <AppButton label="Loading" loading fullWidth={false} />
            <AppButton label="Small" size="sm" fullWidth={false} />
            <AppButton label="Large" size="lg" fullWidth={false} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], flexWrap: 'wrap' }}>
            <IconButton icon={Heart} accessibilityLabel="Favourite" onPress={() => toast.showToast('Favourite toggled')} />
            <IconButton icon={Bell} accessibilityLabel="Notifications" variant="primary" badge={3} onPress={() => toast.showToast('Bell pressed')} />
            <IconButton icon={Trash2} accessibilityLabel="Delete" variant="ghost" onPress={() => toast.showToast('Delete pressed')} />
            <IconButton icon={Sparkles} accessibilityLabel="Gold action" variant="gold" onPress={() => toast.showToast('Gold pressed')} />
            <FloatingActionButton icon={ScanLine} accessibilityLabel="Scan" onPress={() => toast.showToast('Scan FAB pressed')} />
          </View>
          <Divider />
          <View style={{ flexDirection: 'row', gap: spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
            <Badge label="Default" />
            <Badge label="Primary" tone="primary" />
            <Badge label="Success" tone="success" />
            <Badge label="Warning" tone="warning" />
            <Badge label="Error" tone="error" />
            <Badge label="Info" tone="info" />
            <Badge label="Premium" tone="premium" icon={Sparkles} />
            <Badge label="Demo" tone="demo" />
            <StatusPill label="Active" tone="success" dot />
            <StatusPill label="Paused" tone="warning" dot />
            <StatusPill label="Offline" tone="demo" dot />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Chip label="Unselected" />
            <Chip label="Selected" selected />
            <Chip label="With icon" icon={Sparkles} />
            <Chip label="Disabled" disabled />
          </View>
        </AppCard>
        <View style={{ gap: spacing[3], marginTop: spacing[3] }}>
          <AppCard variant="default" padding={spacing[4]}>
            <AppText variant="cardTitle">Default card</AppText>
            <AppText variant="supporting" tone="secondary">Surface, border and card radius.</AppText>
          </AppCard>
          <AppCard variant="elevated" padding={spacing[4]}>
            <AppText variant="cardTitle">Elevated card</AppText>
            <AppText variant="supporting" tone="secondary">Subtle shadow for raised surfaces.</AppText>
          </AppCard>
          <AppCard variant="inset" padding={spacing[4]}>
            <AppText variant="cardTitle">Inset card</AppText>
            <AppText variant="supporting" tone="secondary">Secondary surface for grouped content.</AppText>
          </AppCard>
          <AppCard variant="outline" padding={spacing[4]}>
            <AppText variant="cardTitle">Outline card</AppText>
          </AppCard>
          <AppCard variant="dark" padding={spacing[4]}>
            <AppText variant="cardTitle" color="#F5F8F6">Dark feature card</AppText>
          </AppCard>
          <AppCard variant="ramadan" padding={spacing[4]}>
            <AppText variant="cardTitle" color="#F7F4EA">Ramadan card</AppText>
          </AppCard>
          <View style={{ alignItems: 'center' }}>
            <AppImage source={require('../../assets/images/icon.png')} style={{ width: 64, height: 64, borderRadius: 18 }} accessibilityLabel="App icon preview" />
          </View>
        </View>
      </ShowcaseSection>

      <ShowcaseSection title="Form controls">
        <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[4] }}>
          <TextInput label="Text input" value={text} onChangeText={setText} leftIcon={Sparkles} />
          <TextInput label="Error state" value="" onChangeText={() => undefined} error="This field needs attention." placeholder="Error example" />
          <PasswordInput label="Password input" value={password} onChangeText={setPassword} />
          <SearchInput value={search} onChangeText={setSearch} placeholder="Search foods…" />
          <NumberInput label="Number input" value={number} onChangeText={setNumber} suffix="kg" />
          <SelectInput
            label="Select input"
            value={selectValue}
            onChange={setSelectValue}
            options={[
              { value: 'budget', label: 'Budget-friendly', description: 'Simple affordable staples' },
              { value: 'balanced', label: 'Balanced', description: 'A practical weekly shop' },
              { value: 'flexible', label: 'Flexible', description: 'More variety' },
            ]}
          />
          <DatePicker label="Date picker" value={date} onChange={setDate} />
          <TimePicker label="Time picker" value={time} onChange={setTime} />
          <ToggleSwitch label="Toggle switch" description="On state" value={toggle} onValueChange={setToggle} />
          <Checkbox checked={checkbox} onChange={setCheckbox} label="Checkbox" description="Checked state" />
          <RadioGroup
            label="Radio group"
            value={radio}
            onChange={setRadio}
            options={[
              { value: 'light', label: 'Lightly active', description: 'Walks 1–2 days a week' },
              { value: 'moderate', label: 'Moderately active', description: 'Active 3–4 days a week' },
            ]}
          />
          <SegmentedControl
            label="Segmented control"
            value={segment}
            onChange={setSegment}
            options={[
              { value: 'day', label: 'Day' },
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
            ]}
          />
          <Slider value={slider} minimumValue={0.5} maximumValue={5} step={0.1} onValueChange={setSlider} label="Slider" valueLabel={`${slider.toFixed(1)} L`} minimumLabel="0.5 L" maximumLabel="5 L" />
          <Stepper label="Stepper" value={stepper} min={1} max={7} onChange={setStepper} suffix="days" />
          <UnitSelector />
        </AppCard>
        <AppCard variant="default" padding={spacing[5]} style={{ marginTop: spacing[3] }}>
          <WeightRuler valueKg={weightKg} onChange={setWeightKg} units="metric" />
        </AppCard>
        <AppCard variant="default" padding={spacing[5]} style={{ marginTop: spacing[3] }}>
          <HeightSelector valueCm={heightCm} onChange={setHeightCm} units="metric" />
        </AppCard>
      </ShowcaseSection>

      <ShowcaseSection title="Feedback & overlays">
        <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <AppButton label="Toast" size="sm" fullWidth={false} onPress={() => toast.showToast('Saved successfully', { variant: 'success' })} />
            <AppButton label="Error toast" size="sm" variant="secondary" fullWidth={false} onPress={() => toast.showToast('Simulated network error', { variant: 'error' })} />
            <AppButton label="Bottom sheet" size="sm" variant="secondary" fullWidth={false} onPress={() => setSheetOpen(true)} />
            <AppButton label="Confirmation" size="sm" variant="secondary" fullWidth={false} onPress={() => setConfirmOpen(true)} />
            <AppButton label="Alert dialog" size="sm" variant="secondary" fullWidth={false} onPress={() => setAlertOpen(true)} />
          </View>
          <OfflineBanner />
          <Toast message="Static toast component" variant="success" />
          <Snackbar message="Snackbar with action" actionLabel="Undo" onAction={() => toast.showToast('Undone')} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
            <LoadingSpinner label="Loading…" />
            <SkeletonLoader width={120} height={16} />
            <SkeletonLoader width={64} height={64} radius={20} />
          </View>
          <PermissionRequestCard
            icon={ScanLine}
            title="Permission request card"
            body="Explains why a permission is needed before the OS prompt appears."
            primaryLabel="Allow"
            onPrimary={() => toast.showToast('Permission preview')}
            secondaryLabel="Not now"
            onSecondary={() => undefined}
          />
          <View style={{ height: 180, borderRadius: 20, overflow: 'hidden' }}>
            <FullScreenLoader label="Full-screen loader preview" />
          </View>
          <EmptyState icon={Sparkles} title="Empty state" body="Friendly explanation with a clear next action." actionLabel="Primary action" onAction={() => toast.showToast('Empty state action')} />
          <ErrorState title="Error state" body="Readable recovery message with retry." onRetry={() => toast.showToast('Retried')} />
          <PremiumGate compact title="Premium gate preview" description="Shows locked state for free users in production.">
            <AppCard variant="inset" padding={spacing[4]}>
              <AppText variant="cardTitle">Premium content preview</AppText>
              <AppText variant="caption" tone="secondary">Visible when simulated Premium is active in dev builds.</AppText>
            </AppCard>
          </PremiumGate>
        </AppCard>
      </ShowcaseSection>

      <ShowcaseSection title="Data visualisation">
        <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4], flexWrap: 'wrap' }}>
            <CircularProgressRing progress={72} size={84} color={colors.primary} accessibilityLabel="72 percent">
              <AppText variant="label" weight="bold">72%</AppText>
            </CircularProgressRing>
            <AnimatedCalorieRing consumed={1340} target={2200} size={128} strokeWidth={11}>
              <AppText variant="cardTitle" weight="bold">860</AppText>
              <AppText variant="caption" tone="secondary">left</AppText>
            </AnimatedCalorieRing>
            <AnimatedNumber value={1340} variant="section" />
          </View>
          <MacroProgressBar label="Protein" value={87} target={150} color="#4B94FF" />
          <NutritionBreakdown totals={dataset.meals[0]!.items.length ? { calories: 1340, proteinG: 87, carbsG: 158, fatG: 42, fiberG: 18 } : { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }} targets={{ proteinTargetG: 150, carbTargetG: 250, fatTargetG: 67 }} showFiber />
          <HydrationProgress currentMl={1250} targetMl={2500} />
          <WeeklyBarChart
            data={dataset.activity.slice(0, 7).reverse().map((log) => ({ label: log.localDate.slice(8), value: log.activeMinutes, target: 30 }))}
            height={100}
            unit="min"
          />
          <LineChart data={lineData} height={170} unit="kg" />
          <ActivityHeatmap data={heatmap} />
          <ProgressComparison
            beforeLabel="8 weeks ago"
            afterLabel="Today"
            items={[{ label: 'Weight', before: '80.0 kg', after: '78.4 kg', delta: '-1.6 kg', trend: 'down', upIsGood: false }]}
          />
          <GoalProgressCard title="Goal progress card" subtitle="Weekly workouts" current={3} target={4} unit="sessions" icon={Sparkles} />
        </AppCard>
      </ShowcaseSection>

      <ShowcaseSection title="Domain components">
        <View style={{ gap: spacing[4] }}>
          <DateStrip selectedDate={date} onSelectDate={setDate} completionByDate={{ [TODAY]: true, [addDays(TODAY, -1)]: true }} />
          <MealCard mealType="breakfast" logs={[sampleMeal]} onAdd={() => toast.showToast('Add food pressed')} onDeleteMeal={() => toast.showToast('Delete meal pressed')} />
          <AppCard variant="default" padding={spacing[3]}>
            <FoodItem food={food} onPress={() => toast.showToast('Food pressed')} />
          </AppCard>
          <WorkoutCard workout={workout} onPress={() => toast.showToast('Workout pressed')} onStart={() => toast.showToast('Start pressed')} />
          <ExerciseCard exercise={exercise} onPress={() => toast.showToast('Exercise pressed')} />
          <PrayerTimeCard schedule={prayerSchedule} initiallyExpanded />
          <FastingCountdownCard suhoorEndTime={ramadanPrefs.suhoorEndTime} iftarTime={ramadanPrefs.iftarTime} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
            <View style={{ width: '31%' }}>
              <RamadanDayCard day={12} date={TODAY} status="planned" isToday />
            </View>
            <View style={{ width: '31%' }}>
              <RamadanDayCard day={11} date={addDays(TODAY, -1)} status="fasted" isToday={false} />
            </View>
            <View style={{ width: '31%' }}>
              <RamadanDayCard day={10} date={addDays(TODAY, -2)} status="rest" isToday={false} />
            </View>
          </View>
          <AICoachCard personalityId="maryam" previewText="A balanced Suhoor pairs slow-release carbohydrates, protein and fluids." onPress={() => toast.showToast('Coach card pressed')} />
          <DailySummaryCard activity={dataset.activity[0]} sleep={dataset.sleep[0]} weightKg={78.4} units="metric" />
          <StreakCard days={6} subtitle="Consistency, gently measured." />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
            <AchievementCard achievement={achievement} progress={achievementProgress} />
            <AchievementCard achievement={ACHIEVEMENT_CATALOG[3]!} progress={{ achievementId: ACHIEVEMENT_CATALOG[3]!.id, progress: 3, target: 5 }} />
          </View>
          <SubscriptionCard plan={annualPlan} selected onPress={() => toast.showToast('Plan pressed')} savingsLabel="Save 58% vs monthly" />
          <RecommendationCard
            title="Recommendation card"
            description="Reusable row for meal ideas, coach suggestions and insights."
            icon={Sparkles}
            badgeLabel="Demo"
            meta="~470 kcal"
            actionLabel="View"
            onPress={() => toast.showToast('Recommendation pressed')}
          />
          <PressableScale onPress={() => toast.showToast('Pulse pressed')} accessibilityLabel="Scanning pulse preview" style={{ alignItems: 'center', padding: spacing[4] }}>
            <ScanningPulse>
              <AppIcon icon={ScanLine} size={34} color={colors.primary} />
            </ScanningPulse>
          </PressableScale>
        </View>
      </ShowcaseSection>

      <BottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Bottom sheet"
        subtitle="Drag down or tap close to dismiss."
        footer={<AppButton label="Confirm" onPress={() => setSheetOpen(false)} />}
      >
        <AppText variant="body" tone="secondary">
          Bottom sheets use gesture dismissal, keyboard avoidance and safe-area padding.
        </AppText>
      </BottomSheet>
      <ConfirmationModal
        visible={confirmOpen}
        title="Confirmation modal"
        message="Used for lighter-weight confirmations with a clear cancel path."
        confirmLabel="Confirm"
        onConfirm={() => setConfirmOpen(false)}
        onCancel={() => setConfirmOpen(false)}
      />
      <AlertDialog
        visible={alertOpen}
        title="Alert dialog"
        message="Centered modal for consequential actions. Destructive actions use the danger treatment."
        confirmLabel="Got it"
        onConfirm={() => setAlertOpen(false)}
        onCancel={() => setAlertOpen(false)}
      />
    </AppScreen>
  );
}

import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { I18nManager, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing } from '../src/design';
import { say } from '../src/companion/dialogue';
import { ColorPicker, PersonalityPicker, SpeciesPicker } from '../src/companion/pickers';
import { Scene } from '../src/companion/scene';
import { useCompanion, type KnowledgeLevel } from '../src/companion/store';
import { HABIT_LIBRARY } from '../src/habits/library';
import type { StringKey } from '../src/i18n';
import { fill } from '../src/i18n-life';
import { Chips, LinkRow } from '../src/kit';
import { locate, setPlace } from '../src/life';
import { askPermission, type PermissionState } from '../src/reminders';
import { useStore, useT, type Goal } from '../src/store';
import { Button, T, usePalette } from '../src/ui';

const GOALS: [string, StringKey, Goal | null][] = [
  ['salah', 'gSalah', null],
  ['quran', 'gQuran', 'read'],
  ['memorise', 'gMemorise', 'memorise'],
  ['duas', 'gDuas', null],
  ['knowledge', 'gKnowledge', 'understand'],
  ['sunnah', 'gSunnah', null],
  ['character', 'gCharacter', null],
  ['gratitude', 'gGratitude', null],
  ['routine', 'gRoutine', null],
  ['arabic', 'gArabic', 'arabic'],
  ['ramadan', 'gRamadan', null],
  ['newMuslim', 'gNewMuslim', null],
];
const STARTERS = ['quran-2', 'morning-2', 'evening-1', 'gratitude-1', 'kindness-1', 'family-1', 'duas-1', 'sleep-1'];
const LEVELS: [KnowledgeLevel, StringKey][] = [
  ['new', 'cNewMuslim'],
  ['basics', 'cBasics'],
  ['confident', 'cConfident'],
];
const STEPS = [
  'welcome',
  'pick',
  'name',
  'language',
  'place',
  'knowledge',
  'goals',
  'habits',
  'notify',
  'meet',
] as const;

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { language, place, update } = useStore();
  const { profile, knowledge, goals, habits, setProfile, setAbout, addLibraryHabit } = useCompanion();
  const [busy, setBusy] = useState(false);
  const [placeFailed, setPlaceFailed] = useState(false);
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const name = STEPS[step]!;
  const last = step === STEPS.length - 1;

  const next = () => {
    if (!last) return setStep(step + 1);
    update({ onboarded: true });
    router.replace('/home');
  };
  const chooseLanguage = (value: 'en' | 'ar') => {
    update({ language: value });
    I18nManager.allowRTL(value === 'ar');
    I18nManager.forceRTL(value === 'ar');
  };
  const toggleGoal = (id: string, goal: Goal | null) => {
    const on = !goals.includes(id);
    setAbout({ goals: on ? [...goals, id] : goals.filter((g) => g !== id) });
    if (on && goal) update({ goal });
  };
  const useLocation = async () => {
    setBusy(true);
    setPlaceFailed(false);
    try {
      setPlace(await locate());
    } catch {
      setPlaceFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const title: Record<(typeof STEPS)[number], string> = {
    welcome: t('cOnbWelcome'),
    pick: t('cOnbPick'),
    name: t('cOnbName'),
    language: t('cOnbLanguage'),
    place: t('cOnbPlace'),
    knowledge: t('cOnbKnowledge'),
    goals: t('cOnbGoals'),
    habits: t('cOnbHabits'),
    notify: t('cOnbNotify'),
    meet: fill(t('cOnbMeet'), { name: profile.name }),
  };
  const check = (key: string, label: string, on: boolean, press: () => void) => (
    <LinkRow key={key} icon={on ? 'checkmark-circle' : 'ellipse-outline'} title={label} onPress={press} />
  );

  const body: Record<(typeof STEPS)[number], ReactNode> = {
    welcome: <T secondary>{t('cOnbIntro')}</T>,
    pick: (
      <>
        <SpeciesPicker />
        {profile.species === 'sheep' ? (
          <T secondary>
            {language === 'ar'
              ? 'لولو حمل لطيف يحب الحديقة. اسحب للتدوير وانقر مرتين للقفز.'
              : 'Lulu is a gentle lamb who loves the flower garden. Drag to rotate or tap twice for a hop.'}
          </T>
        ) : null}
        <ColorPicker />
      </>
    ),
    name: (
      <>
        <TextInput
          value={profile.name}
          onChangeText={(value) => setProfile({ name: value.slice(0, 20) })}
          accessibilityLabel={t('cName')}
          style={{
            borderWidth: 1,
            borderColor: p.border,
            borderRadius: radius.md,
            padding: spacing.md,
            color: p.text,
            backgroundColor: p.surface,
          }}
        />
        <T variant="label">{t('cPersonality')}</T>
        <PersonalityPicker />
      </>
    ),
    language: (
      <Chips
        options={[
          { key: 'en', label: 'English' },
          { key: 'ar', label: 'العربية' },
        ]}
        value={language}
        onChange={chooseLanguage}
      />
    ),
    place: (
      <>
        <T secondary>{t('cOnbPlaceBody')}</T>
        <Button label={busy ? '…' : t('cUseLocation')} icon="location-outline" onPress={() => void useLocation()} />
        {place ? <T variant="label">{place.name}</T> : null}
        {placeFailed ? <T secondary>{t('prayerLocationFailed')}</T> : null}
        <Button quiet label={t('cAdjustPrayer')} onPress={() => router.push('/life/settings')} />
      </>
    ),
    knowledge: (
      <Chips
        options={LEVELS.map(([key, label]) => ({ key, label: t(label) }))}
        value={knowledge ?? ('' as KnowledgeLevel)}
        onChange={(value) => setAbout({ knowledge: value })}
      />
    ),
    goals: GOALS.map(([id, label, goal]) => check(id, t(label), goals.includes(id), () => toggleGoal(id, goal))),
    habits: HABIT_LIBRARY.filter((h) => STARTERS.includes(h.id)).map((h) =>
      check(
        h.id,
        h[language],
        habits.some((x) => x.libraryId === h.id),
        () => addLibraryHabit(h, h.en),
      ),
    ),
    notify: (
      <>
        <T secondary>{t('cOnbNotifyBody')}</T>
        <Button
          label={t('cAllow')}
          icon="notifications-outline"
          onPress={() => void askPermission().then(setPermission)}
        />
        {permission ? <T variant="label">{t(permission === 'granted' ? 'cAllowed' : 'cDenied')}</T> : null}
      </>
    ),
    meet: profile.species === 'off' ? null : <T secondary>{t('cOnbFirst')}</T>,
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
        <Scene
          preview={name === 'pick'}
          profile={profile}
          line={say('greet', profile.personality, language)}
          height={name === 'welcome' || name === 'meet' ? 340 : 220}
        />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.md, gap: 12 }}>
        <T variant="headline">{title[name]}</T>
        {body[name]}
      </ScrollView>
      <View style={{ padding: spacing.md, gap: 4 }}>
        <Button label={t(last ? 'cEnter' : 'cNext')} onPress={next} />
        {step > 0 && !last ? <Button quiet label={t('cSkipStep')} onPress={next} /> : null}
      </View>
    </View>
  );
}

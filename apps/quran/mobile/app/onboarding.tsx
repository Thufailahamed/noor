import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  I18nManager,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../src/i18n';
import { usePremium } from '../src/billing';
import { premiumOffered } from '../src/premium-prompt';
import { JourneySky, JourneyStatusFade } from '../src/journey-ui';
import { paper } from '../src/reading-theme';
import { useStore, useT, type Goal } from '../src/store';
import { Button, PaletteContext, T } from '../src/ui';

/* eslint-disable @typescript-eslint/no-require-imports -- Local artwork bundled by Metro */
const steps = [
  ['tagline', null, require('../assets/quran/stand.png')],
  ['chooseLanguage', 'setupLanguage', require('../assets/learn/languages.png')],
  ['chooseGoal', 'setupGoal', require('../assets/journey/sprout.png')],
  ['chooseTarget', 'setupTarget', require('../assets/home/quran.png')],
] as const;
const goals: [Goal, StringKey, ImageSourcePropType][] = [
  ['read', 'goalRead', require('../assets/home/quran.png')],
  ['understand', 'goalUnderstand', require('../assets/learn/magnify.png')],
  ['memorise', 'goalMemorise', require('../assets/inner/heart.png')],
  ['arabic', 'goalArabic', require('../assets/learn/languages.png')],
  ['recitation', 'goalRecitation', require('../assets/inner/voice.png')],
];
const features: [StringKey, StringKey, ImageSourcePropType][] = [
  ['featureReadTitle', 'featureReadBody', require('../assets/home/surahs.png')],
  ['featureUnderstandTitle', 'featureUnderstandBody', require('../assets/learn/magnify.png')],
  ['featureComfortTitle', 'featureComfortBody', require('../assets/home/moon.png')],
];
/* eslint-enable @typescript-eslint/no-require-imports */
const targets = [5, 10, 20, 50];
const serif = 'CormorantGaramond_700Bold';
const gold = '#FFE2A8';

function Check({ selected }: { selected: boolean }) {
  return (
    <View style={[styles.check, selected && styles.checked]}>
      {selected && <Ionicons name="checkmark" size={15} color={gold} />}
    </View>
  );
}

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const t = useT();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { account, language, goal, dailyTarget, update } = useStore();
  const rtl = language === 'ar';
  const [title, description, art] = steps[step]!;
  const last = step === steps.length - 1;
  const heroHeight = step === 2 ? 204 : Math.max(220, Math.min(266, (height - insets.top - insets.bottom) * 0.34));
  const size = step === 0 ? 128 : 94;
  const premium = usePremium();
  const finish = () => {
    update({ onboarded: true });
    if (!account) router.replace('/account?from=onboarding');
    else router.replace(premiumOffered && !premium ? '/subscription?from=onboarding' : '/home');
  };
  const chooseLanguage = (next: 'en' | 'ar') => {
    update({ language: next });
    I18nManager.allowRTL(next === 'ar');
    I18nManager.forceRTL(next === 'ar');
  };
  const option = (
    key: string,
    label: string,
    selected: boolean,
    onPress: () => void,
    icon?: ImageSourcePropType,
  ) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.tile,
        styles.option,
        !icon && { minHeight: 84 },
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      {icon ? (
        <Image source={icon} resizeMode="contain" style={styles.smallArt} accessible={false} />
      ) : (
        <View style={[styles.monogram, selected && { backgroundColor: '#ffffff18' }]}>
          <T color={selected ? gold : paper.primary} style={styles.letter}>
            {key === 'en' ? 'Aa' : 'ع'}
          </T>
        </View>
      )}
      <T
        variant="label"
        color={selected ? paper.surface : paper.primary}
        style={{ flex: 1, textAlign: rtl ? 'right' : 'left' }}
      >
        {label}
      </T>
      <Check selected={selected} />
    </Pressable>
  );
  return (
    <PaletteContext.Provider value={paper}>
      <View style={{ flex: 1, backgroundColor: paper.background, direction: rtl ? 'rtl' : 'ltr' }}>
        <ScrollView
          key={step}
          showsVerticalScrollIndicator={false}
          bounces={false}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <View
            style={{ height: insets.top + heroHeight + 34, backgroundColor: '#061F24', paddingTop: insets.top }}
          >
            <View style={[StyleSheet.absoluteFill, { top: step === 2 ? 48 : 32 }]}>
              <JourneySky />
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundImage: 'linear-gradient(180deg, #061F24 0%, #061F24 14%, #061F2400 32%)' },
                ]}
              />
            </View>
            <View style={styles.nav}>
              {step > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('back')}
                  onPress={() => setStep(step - 1)}
                  style={styles.back}
                >
                  <Ionicons name={rtl ? 'arrow-forward' : 'arrow-back'} color={gold} size={21} />
                </Pressable>
              )}
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 1, max: steps.length, now: step + 1 }}
                style={styles.dots}
              >
                {steps.map(([name], i) => (
                  <View
                    key={name}
                    style={[styles.dot, i <= step && { backgroundColor: gold }, i === step && { width: 26 }]}
                  />
                ))}
              </View>
              <Pressable accessibilityRole="button" onPress={finish} style={styles.skip}>
                <T variant="label" color={gold}>
                  {t('skip')}
                </T>
              </Pressable>
            </View>
            <View style={styles.brand}>
              <T maxFontSizeMultiplier={1.15} color={paper.surface} style={styles.logo}>
                NOOR
              </T>
              <View style={styles.ornament}>
                <View style={styles.line} />
                <T variant="eyebrow" color={gold} style={{ letterSpacing: 2 }}>
                  AL-QUR&apos;AN AL-KAREEM
                </T>
                <View style={styles.line} />
              </View>
            </View>
          </View>
          <View style={[styles.sheet, { paddingTop: size * 0.46 + 10 }]}>
            <Image
              source={art}
              accessible={false}
              resizeMode="contain"
              style={{ position: 'absolute', top: -size * 0.54, alignSelf: 'center', height: size, width: size }}
            />
            <View style={styles.content}>
              <T
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                color={paper.primary}
                style={styles.heading}
              >
                {t(title)}
              </T>
              {description && (
                <T secondary style={styles.hint}>
                  {t(description)}
                </T>
              )}
              {step === 0 && (
                <View style={styles.features}>
                  {features.map(([name, body, source], i) => (
                    <View key={name} style={[styles.feature, i > 0 && styles.divider]}>
                      <View style={styles.medallion}>
                        <Image accessible={false} source={source} resizeMode="contain" style={styles.smallArt} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <T variant="label" color={paper.primary} style={{ textAlign: rtl ? 'right' : 'left' }}>
                          {t(name)}
                        </T>
                        <T variant="caption" secondary style={{ textAlign: rtl ? 'right' : 'left' }}>
                          {t(body)}
                        </T>
                      </View>
                    </View>
                  ))}
                </View>
              )}
              {step === 1 && (
                <>
                  {option('en', 'English', !rtl, () => chooseLanguage('en'))}
                  {option('ar', 'العربية', rtl, () => chooseLanguage('ar'))}
                  {rtl !== I18nManager.isRTL && (
                    <T variant="caption" secondary style={{ textAlign: 'center' }}>
                      {t('restartForDirection')}
                    </T>
                  )}
                </>
              )}
              {step === 2 &&
                goals.map(([id, name, icon]) =>
                  option(id, t(name), goal === id, () => update({ goal: id }), icon),
                )}
              {step === 3 && (
                <View style={styles.grid}>
                  {targets.map((n) => {
                    const selected = dailyTarget === n;
                    return (
                      <Pressable
                        key={n}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        onPress={() => update({ dailyTarget: n })}
                        style={({ pressed }) => [
                          styles.tile,
                          styles.target,
                          selected && styles.selected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={{ position: 'absolute', top: 10, end: 10 }}>
                          <Check selected={selected} />
                        </View>
                        <T color={selected ? gold : paper.primary} style={styles.number}>
                          {n}
                        </T>
                        <T variant="caption" color={selected ? paper.surface : paper.textSecondary}>
                          {t('ayahsPerDay')}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        </ScrollView>
        <JourneyStatusFade />
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <Button
            icon={last ? 'checkmark' : rtl ? 'arrow-back' : 'arrow-forward'}
            label={t(last ? 'start' : 'continue')}
            onPress={last ? finish : () => setStep(step + 1)}
          />
        </View>
      </View>
    </PaletteContext.Provider>
  );
}

const styles = StyleSheet.create({
  nav: { height: 48, justifyContent: 'center', alignItems: 'center', marginHorizontal: 18 },
  back: { position: 'absolute', start: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  skip: { position: 'absolute', end: 0, minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 4, backgroundColor: '#ffffff55' },
  brand: { alignItems: 'center', marginTop: 6 },
  logo: { fontFamily: serif, fontSize: 44, lineHeight: 52, letterSpacing: 4 },
  ornament: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { width: 24, height: 1, backgroundColor: '#FFE2A888' },
  sheet: {
    flexGrow: 1,
    marginTop: -34,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    backgroundColor: paper.background,
  },
  content: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 10,
    paddingBottom: 14,
  },
  heading: { fontFamily: serif, fontSize: 32, lineHeight: 39, textAlign: 'center' },
  hint: { textAlign: 'center', fontSize: 15, lineHeight: 21, marginBottom: 6 },
  features: {
    backgroundColor: paper.surface,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: paper.border,
    paddingHorizontal: 16,
    marginTop: 6,
    boxShadow: '0px 7px 20px rgba(84,63,21,0.07)',
  },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  divider: { borderTopWidth: 1, borderColor: paper.border },
  medallion: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: paper.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallArt: { width: 34, height: 34 },
  tile: {
    backgroundColor: paper.surface,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: paper.border,
    alignItems: 'center',
  },
  option: { flexDirection: 'row', gap: 14, paddingHorizontal: 15, paddingVertical: 10 },
  selected: {
    backgroundColor: paper.primary,
    borderColor: '#BA9554',
    boxShadow: '0px 5px 12px rgba(14,74,58,0.14)',
  },
  pressed: { opacity: 0.82 },
  monogram: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: paper.surfaceMuted,
  },
  letter: { fontFamily: serif, fontSize: 27, lineHeight: 36 },
  check: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#CEC0A0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { borderColor: gold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  target: { width: '46%', flexGrow: 1, paddingVertical: 22 },
  number: { fontFamily: fonts.extrabold, fontSize: 35, lineHeight: 44 },
  footer: { paddingTop: 10, paddingHorizontal: 20, width: '100%', maxWidth: 540, alignSelf: 'center' },
});

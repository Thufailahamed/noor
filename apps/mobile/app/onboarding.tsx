import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, light, radius, spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { useState } from 'react';
import { I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../src/i18n';
import { useStore, useT, type Goal } from '../src/store';
import { Button, Eyebrow, Mosque, Pattern, StarBadge, T, goldBackground, usePalette, type IconName } from '../src/ui';

const GOALS: [Goal, StringKey, IconName][] = [
  ['read', 'goalRead', 'book-outline'],
  ['understand', 'goalUnderstand', 'bulb-outline'],
  ['memorise', 'goalMemorise', 'heart-outline'],
  ['arabic', 'goalArabic', 'language-outline'],
  ['recitation', 'goalRecitation', 'mic-outline'],
];
const TARGETS = [5, 10, 20, 50];
const FEATURES: [StringKey, StringKey, IconName][] = [
  ['featureReadTitle', 'featureReadBody', 'book-outline'],
  ['featureUnderstandTitle', 'featureUnderstandBody', 'sparkles-outline'],
  ['featureComfortTitle', 'featureComfortBody', 'moon-outline'],
];
const STEPS = 4;
const STARS: [number, number, number][] = [
  [8, 18, 2],
  [22, 34, 1.5],
  [70, 14, 2.5],
  [86, 30, 1.5],
  [52, 8, 1.5],
  [38, 26, 2],
  [92, 52, 2],
  [12, 56, 1.5],
  [62, 40, 1.5],
];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { language, goal, dailyTarget, update } = useStore();

  const finish = () => {
    update({ onboarded: true });
    router.replace('/home');
  };

  const chooseLanguage = (next: 'en' | 'ar') => {
    update({ language: next });
    I18nManager.allowRTL(next === 'ar');
    I18nManager.forceRTL(next === 'ar');
  };

  const option = (key: string, label: string, selected: boolean, onPress: () => void, icon?: IconName) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: selected ? p.surfaceMuted : p.surface,
          borderColor: selected ? p.accent : p.border,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      {icon ? (
        <View style={[styles.optionIcon, { backgroundColor: selected ? p.accent : p.surfaceMuted }]}>
          <Ionicons name={icon} size={18} color={selected ? '#1A1307' : p.accent} />
        </View>
      ) : null}
      <T variant="label" style={{ flex: 1 }}>
        {label}
      </T>
      <View style={[styles.radio, { borderColor: selected ? p.accent : p.border }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: p.accent }]} /> : null}
      </View>
    </Pressable>
  );

  const heading = (eyebrow: string, title: string) => (
    <View style={{ gap: 4, marginBottom: spacing.sm }}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <T variant="headline">{title}</T>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: light.heroFrom }}>
      {/* Night sky */}
      <View style={[styles.sky, { paddingTop: insets.top, height: step === 0 ? '44%' : '34%' }]}>
        <Pattern color="rgba(229, 208, 172, 0.06)" rows={7} />
        {STARS.map(([x, y, s], i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              width: s * 2,
              height: s * 2,
              borderRadius: s,
              backgroundColor: '#F4E6C6',
              opacity: 0.75,
            }}
          />
        ))}
        <View style={styles.crescent} />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.md,
          }}
        >
          {step === 0 ? (
            <View style={styles.appMark}>
              <StarBadge size={46} color="#1A1307" />
            </View>
          ) : null}
          <View style={{ alignItems: 'center', gap: 4 }}>
            <T variant="display" color="#F4E6C6" style={{ fontSize: 36, lineHeight: 44, letterSpacing: 2 }}>
              NOOR
            </T>
            {step === 0 ? (
              <T variant="eyebrow" color={light.onHeroSecondary} style={{ letterSpacing: 4 }}>
                AL-QUR&apos;AN AL-KAREEM
              </T>
            ) : null}
          </View>
        </View>
        <View style={styles.glow} />
        <Mosque color="rgba(6, 22, 17, 0.92)" scale={step === 0 ? 1.25 : 0.9} style={{ alignSelf: 'center' }} />
      </View>

      {/* Sheet */}
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: p.background,
            paddingBottom: insets.bottom + spacing.sm,
          },
        ]}
      >
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingTop: spacing.lg + 4,
            gap: 10,
          }}
          showsVerticalScrollIndicator={false}
        >
          {step === 0 && (
            <>
              {heading(t('welcome'), t('tagline'))}
              {FEATURES.map(([title, body, icon]) => (
                <View key={title} style={styles.feature}>
                  <View
                    style={[
                      styles.featureIcon,
                      {
                        backgroundColor: p.surfaceMuted,
                        borderColor: p.border,
                      },
                    ]}
                  >
                    <Ionicons name={icon} size={20} color={p.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="label">{t(title)}</T>
                    <T variant="caption" secondary>
                      {t(body)}
                    </T>
                  </View>
                </View>
              ))}
            </>
          )}
          {step === 1 && (
            <>
              {heading('1 / 3', t('chooseLanguage'))}
              {option('en', 'English', language === 'en', () => chooseLanguage('en'), 'globe-outline')}
              {option('ar', 'العربية', language === 'ar', () => chooseLanguage('ar'), 'language-outline')}
              {(language === 'ar') !== I18nManager.isRTL && (
                <T variant="caption" secondary>
                  {t('restartForDirection')}
                </T>
              )}
            </>
          )}
          {step === 2 && (
            <>
              {heading('2 / 3', t('chooseGoal'))}
              {GOALS.map(([id, label, icon]) => option(id, t(label), goal === id, () => update({ goal: id }), icon))}
            </>
          )}
          {step === 3 && (
            <>
              {heading('3 / 3', t('chooseTarget'))}
              <View style={styles.grid}>
                {TARGETS.map((n) => {
                  const selected = dailyTarget === n;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => update({ dailyTarget: n })}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      style={[
                        styles.target,
                        selected
                          ? {
                              backgroundColor: '#C69C58',
                              backgroundImage: goldBackground,
                              borderColor: '#C69C58',
                            }
                          : {
                              backgroundColor: p.surface,
                              borderColor: p.border,
                            },
                      ]}
                    >
                      <T
                        variant="display"
                        color={selected ? '#1A1307' : p.text}
                        style={{
                          fontFamily: fonts.extrabold,
                          fontSize: 36,
                          lineHeight: 44,
                        }}
                      >
                        {n}
                      </T>
                      <T variant="caption" color={selected ? '#3A2C12' : p.textSecondary} style={{ fontFamily: fonts.semibold }}>
                        {t('ayahsPerDay')}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
        </ScrollView>

        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
          <View style={styles.dots}>
            {Array.from({ length: STEPS }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    backgroundColor: i === step ? p.accent : p.border,
                    width: i === step ? 22 : 6,
                  },
                ]}
              />
            ))}
          </View>
          <Button
            tone="gold"
            icon={step === STEPS - 1 ? 'checkmark' : 'arrow-forward'}
            label={t(step === STEPS - 1 ? 'start' : 'continue')}
            onPress={step === STEPS - 1 ? finish : () => setStep(step + 1)}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            {step > 0 ? <Button quiet label={t('back')} onPress={() => setStep(step - 1)} /> : null}
            <Button quiet label={t('skip')} onPress={finish} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sky: {
    height: '44%',
    overflow: 'hidden',
    backgroundImage:
      'radial-gradient(circle at 50% 100%, rgba(214, 170, 96, 0.55) 0%, rgba(214, 170, 96, 0) 55%), linear-gradient(180deg, #03100C 0%, #0A3127 60%, #145C46 100%)',
  },
  crescent: {
    position: 'absolute',
    top: '18%',
    right: '14%',
    width: 34,
    height: 34,
    borderRadius: 17,
    boxShadow: 'inset -8px 5px 0px 0px #EBD3A2',
    transform: [{ rotate: '-20deg' }],
  },
  appMark: {
    width: 78,
    height: 78,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#C69C58',
    backgroundImage: goldBackground,
    boxShadow: '0px 12px 30px rgba(214, 170, 96, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 240, 210, 0.6)',
  },
  glow: {
    position: 'absolute',
    bottom: -40,
    alignSelf: 'center',
    width: 260,
    height: 80,
    borderRadius: 130,
    boxShadow: '0px 0px 60px 30px rgba(214, 170, 96, 0.35)',
  },
  sheet: {
    flex: 1,
    marginTop: -28,
    borderTopLeftRadius: radius.xl + 4,
    borderTopRightRadius: radius.xl + 4,
    boxShadow: '0px -10px 30px rgba(0, 0, 0, 0.25)',
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 6,
  },
  featureIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1.2,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  target: {
    width: '47%',
    flexGrow: 1,
    borderRadius: 24,
    borderWidth: 1.2,
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 4,
  },
  dot: { height: 6, borderRadius: 3 },
});

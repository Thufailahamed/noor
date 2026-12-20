import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { useAppStore } from '@/stores/useAppStore';
import { BrandMark } from '@/components/brand/BrandMark';
import { RamadanHeroArt } from '@/components/ramadan';
import { FoodPhoto, WorkoutPhoto } from '@/components/ui/Photo';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

const SLIDES = [
  {
    key: 'nutrition',
    title: 'Smarter halal nutrition',
    body: 'Search meals, scan food and understand your plate without guesswork.',
    visual: <FoodPhoto foodId="food_chicken_biryani" width="100%" height={236} radius={24} />,
  },
  {
    key: 'fitness',
    title: 'Personalized fitness coaching',
    body: 'Workouts that meet you where you are — at home, at the gym or on the move.',
    visual: <WorkoutPhoto photoKey="fitnessHero" width="100%" height={236} radius={24} />,
  },
  {
    key: 'ramadan',
    title: 'Ramadan and fasting support',
    body: 'Suhoor and iftar planning, prayer-aware scheduling and gentle movement.',
    visual: (
      <View style={{ height: 236, borderRadius: 24, overflow: 'hidden', backgroundColor: '#041C17' }}>
        <RamadanHeroArt height={236} />
      </View>
    ),
  },
] as const;

export default function IntroScreen() {
  const router = useRouter();
  const markWelcomeSeen = useAppStore((state) => state.markWelcomeSeen);
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index] ?? SLIDES[0];
  const last = index === SLIDES.length - 1;

  const finish = (destination: '/(auth)/sign-up' | '/(auth)/sign-in') => {
    markWelcomeSeen();
    router.replace(destination);
  };

  return (
    <LinearGradient colors={['#0A3D30', '#041C17', '#03130F']} style={styles.root}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.content}>
          <View style={styles.topRow}>
            <BrandMark size={34} variant="light" />
            <PressableScale
              onPress={() => finish('/(auth)/sign-up')}
              accessibilityLabel="Skip introduction"
              style={styles.skipButton}
            >
              <AppText variant="label" weight="semibold" color="#B9CEC4">
                Skip
              </AppText>
            </PressableScale>
          </View>

          <View style={styles.art}>{slide.visual}</View>

          <View style={{ flex: 1, justifyContent: 'center' }}>
            <AppText variant="caption" color="#C7F76A" weight="semibold" style={{ letterSpacing: 1.1, textTransform: 'uppercase' }}>
              Step {index + 1} of {SLIDES.length}
            </AppText>
            <AppText variant="screenTitle" weight="extrabold" color="#F5F8F6" style={{ marginTop: 10 }}>
              {slide.title}
            </AppText>
            <AppText variant="bodyLarge" color="#B9CEC4" style={{ marginTop: 12, maxWidth: 330 }}>
              {slide.body}
            </AppText>
          </View>

          <View style={styles.dots}>
            {SLIDES.map((item, dotIndex) => (
              <View
                key={item.key}
                style={[styles.dot, { width: dotIndex === index ? 24 : 7, backgroundColor: dotIndex === index ? '#C7F76A' : '#28483D' }]}
              />
            ))}
          </View>

          <PressableScale
            onPress={() => {
              if (last) finish('/(auth)/sign-up');
              else setIndex((current) => current + 1);
            }}
            accessibilityLabel={last ? 'Start exploring' : 'Next slide'}
            style={[styles.primaryButton, { backgroundColor: '#C7F76A' }]}
          >
            <AppText weight="bold" color="#0A261C" style={{ fontSize: 16, lineHeight: 22 }}>
              {last ? 'Start exploring' : 'Next'}
            </AppText>
            <AppIcon icon={ArrowRight} size={19} color="#0A261C" strokeWidth={2.3} />
          </PressableScale>

          <PressableScale onPress={() => finish('/(auth)/sign-in')} accessibilityLabel="I already have an account" style={styles.signInLink}>
            <AppText variant="supporting" color="#B9CEC4" align="center">
              Already have an account?{' '}
              <AppText variant="supporting" weight="semibold" color="#C7F76A">
                Sign in
              </AppText>
            </AppText>
          </PressableScale>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skipButton: { minHeight: 44, minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' },
  art: { marginTop: 20, marginBottom: 8 },
  dots: { flexDirection: 'row', gap: 6, marginBottom: 16 },
  dot: { height: 7, borderRadius: 4 },
  primaryButton: {
    height: 56,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signInLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});

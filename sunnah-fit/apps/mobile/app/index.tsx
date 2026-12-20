import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useAppStore } from '@/stores/useAppStore';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { resolveAuthRoute } from '@/services/authMachine';
import { BrandMark, BrandWordmark } from '@/components/brand/BrandMark';
import { AppText } from '@/components/ui/AppText';

/** Animated in-app splash that mirrors the native splash, then routes by auth/onboarding state. */
export default function SplashEntry() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const hasSeenWelcome = useAppStore((state) => state.hasSeenWelcome);
  const auth = useAppStore((state) => state.auth);
  const onboarding = useAppStore((state) => state.onboarding);

  useEffect(() => {
    const target = resolveAuthRoute(auth, {
      hasSeenWelcome,
      onboardingCompleted: onboarding.completed,
      onboardingStep: onboarding.currentStepId ?? onboarding.currentStep ?? 1,
    });
    if (target === '/') return;
    const timer = setTimeout(() => {
      router.replace(target as Href);
    }, reducedMotion ? 350 : 1150);
    return () => clearTimeout(timer);
  }, [auth, hasSeenWelcome, onboarding.completed, onboarding.currentStepId, onboarding.currentStep, reducedMotion, router]);

  return (
    <LinearGradient colors={['#0A3D30', '#041C17', '#03130F']} style={styles.root}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.glow} />
      <View pointerEvents="none" style={styles.archOuter} />
      <View pointerEvents="none" style={styles.archInner} />
      <View style={styles.center}>
        <Animated.View entering={reducedMotion ? undefined : ZoomIn.springify().damping(16).stiffness(140)}>
          <BrandMark size={108} variant="light" accessibilityLabel="Sunnah Fit" />
        </Animated.View>
        <Animated.View entering={reducedMotion ? undefined : FadeInDown.delay(220).duration(500)} style={{ marginTop: 22, alignItems: 'center' }}>
          <AppText weight="extrabold" color="#F5F8F6" style={{ fontSize: 34, lineHeight: 40, letterSpacing: -0.9 }}>
            Sunnah Fit
          </AppText>
          <AppText variant="supporting" color="#B9CEC4" align="center" style={{ marginTop: 8, letterSpacing: 0.2 }}>
            Move well. Eat well. Live with purpose.
          </AppText>
        </Animated.View>
      </View>
      <Animated.View entering={reducedMotion ? undefined : FadeIn.delay(650).duration(500)} style={styles.footer}>
        <View style={styles.footerLine} />
        <AppText variant="caption" color="#9AB2A7" align="center" style={{ letterSpacing: 1.6, fontWeight: '600' }}>
          BY SYNAPX
        </AppText>
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glow: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(208,250,115,0.06)',
    top: '18%',
  },
  archOuter: {
    position: 'absolute',
    width: 310,
    height: 420,
    borderTopLeftRadius: 155,
    borderTopRightRadius: 155,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(221,181,105,0.22)',
    bottom: -70,
  },
  archInner: {
    position: 'absolute',
    width: 250,
    height: 350,
    borderTopLeftRadius: 125,
    borderTopRightRadius: 125,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(221,181,105,0.1)',
    bottom: -70,
  },
  center: { alignItems: 'center', paddingBottom: 20 },
  footer: { position: 'absolute', bottom: 48, alignItems: 'center', gap: 12 },
  footerLine: { width: 28, height: 2, borderRadius: 1, backgroundColor: '#C7F76A', opacity: 0.7 },
});

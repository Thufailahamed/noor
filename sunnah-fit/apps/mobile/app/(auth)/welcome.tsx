import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowRight, UserRound } from 'lucide-react-native';
import { useAppStore } from '@/stores/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { photos } from '@/assets/registry';
import { BrandWordmark } from '@/components/brand/BrandMark';
import { AppImage } from '@/components/ui/AppImage';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { continueAsGuest } from '@/services/authService';
import { postAuthTarget } from '@/features/auth/AuthComponents';
import { trackEvent } from '@/services/analytics';
import { useToast } from '@/providers/ToastProvider';

/** Immersive photo-led welcome screen with all four entry paths reachable. */
export default function WelcomeScreen() {
  const router = useRouter();
  const markWelcomeSeen = useAppStore((state) => state.markWelcomeSeen);
  const haptics = useHaptics();
  const toast = useToast();
  const [guestLoading, setGuestLoading] = useState(false);

  useEffect(() => {
    trackEvent('welcome_viewed', { surface: 'welcome' });
  }, []);

  const begin = (destination: '/(auth)/intro' | '/(auth)/sign-up' | '/(auth)/sign-in') => {
    haptics.light();
    markWelcomeSeen();
    router.push(destination);
  };

  const handleGuest = async () => {
    if (guestLoading) return;
    setGuestLoading(true);
    const result = await continueAsGuest();
    setGuestLoading(false);
    if (result.ok) {
      haptics.success();
      router.replace(postAuthTarget());
    } else {
      haptics.error();
      toast.showToast(result.message ?? 'Guest mode could not be started.', { variant: 'error' });
    }
  };

  return (
    <View style={styles.root}>
      <AppImage
        source={photos.fitnessPaywall}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="center"
        transition={250}
        priority="high"
        accessibilityLabel="Athlete in a hijab strength training with dumbbells"
      />
      <LinearGradient
        colors={['rgba(4, 22, 18, 0.82)', 'rgba(4, 22, 18, 0.22)', 'rgba(4, 22, 18, 0.96)']}
        locations={[0, 0.38, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <BrandWordmark size={29} tone="light" />
            <Badge label="Preview" tone="lime" />
          </View>

          <View style={{ flex: 1, minHeight: 230 }} />

          <View>
            <AppText variant="caption" weight="semibold" color="#C7F76A" style={{ letterSpacing: 1.2, marginBottom: 8 }}>
              SUNNAH FIT BY SYNAPX
            </AppText>
            <AppText weight="extrabold" color="#F5F8F6" style={styles.headline}>
              Your fitness.
            </AppText>
            <AppText weight="extrabold" color="#FFF3D7" style={styles.headline}>
              Your faith.
            </AppText>
            <AppText weight="extrabold" color="#C7F76A" style={styles.headline}>
              Your journey.
            </AppText>
            <AppText variant="bodyLarge" color="rgba(245,248,246,0.84)" style={{ marginTop: 14, maxWidth: 330 }}>
              Personalized workouts, halal nutrition and smarter fasting, designed around your lifestyle.
            </AppText>
          </View>

          <View style={{ marginTop: 24, gap: 10 }}>
            <PressableScale
              onPress={() => begin('/(auth)/intro')}
              accessibilityRole="button"
              accessibilityLabel="Get started with an account"
              pressedScale={0.97}
              style={[styles.primaryButton, { backgroundColor: '#C7F76A' }]}
            >
              <AppText weight="bold" color="#0A261C" style={{ fontSize: 16, lineHeight: 22 }}>
                Get started
              </AppText>
              <AppIcon icon={ArrowRight} size={19} color="#0A261C" strokeWidth={2.3} />
            </PressableScale>
            <PressableScale
              onPress={() => void handleGuest()}
              disabled={guestLoading}
              accessibilityRole="button"
              accessibilityLabel="Continue as guest. Explore first; data stays on this device until you create an account."
              pressedScale={0.97}
              style={[styles.secondaryButton, { opacity: guestLoading ? 0.7 : 1 }]}
            >
              <AppIcon icon={UserRound} size={18} color="#F5F8F6" />
              <AppText weight="semibold" color="#F5F8F6" style={{ fontSize: 16, lineHeight: 22 }}>
                {guestLoading ? 'Preparing guest experience…' : 'Continue as guest'}
              </AppText>
            </PressableScale>
            <AppText variant="caption" color="#B9CEC4" align="center" style={{ paddingHorizontal: 8 }}>
              Guest data stays on this device until you create an account. You can transfer it later.
            </AppText>
            <Pressable
              onPress={() => begin('/(auth)/sign-in')}
              accessibilityRole="button"
              accessibilityLabel="Sign in to an existing account"
              hitSlop={8}
              style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <AppText variant="supporting" weight="semibold" color="#F5F8F6">
                I already have an account · Sign in
              </AppText>
            </Pressable>
          </View>

          <View style={styles.legalRow}>
            <Pressable onPress={() => router.push('/legal/privacy')} accessibilityRole="link" hitSlop={10}>
              <AppText variant="caption" color="#B9CEC4" style={{ textDecorationLine: 'underline' }}>
                Privacy
              </AppText>
            </Pressable>
            <View style={styles.dot} />
            <Pressable onPress={() => router.push('/legal/terms')} accessibilityRole="link" hitSlop={10}>
              <AppText variant="caption" color="#B9CEC4" style={{ textDecorationLine: 'underline' }}>
                Terms
              </AppText>
            </Pressable>
            <View style={styles.dot} />
            <AppText variant="caption" color="#9AB2A7">
              Sunnah Fit by SynapX
            </AppText>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#041C17' },
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, flexGrow: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headline: { fontSize: 40, lineHeight: 45, letterSpacing: -1.4 },
  primaryButton: {
    height: 56,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryButton: {
    height: 54,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245,248,246,0.3)',
    backgroundColor: 'rgba(4, 22, 18, 0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  legalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 20,
    flexWrap: 'wrap',
  },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#6F8A7E' },
});

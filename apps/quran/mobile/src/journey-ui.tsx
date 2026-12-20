import { fonts, spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentProps, ComponentType } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon3D } from './icon-3d';
import { useDirection, type SubScreen, type SectionCard } from './kit';
import { useReaderPalette } from './reader';
import { readingPalette } from './reading-theme';
import { useT } from './store';
import { Card, IconButton, PaletteContext, T, usePalette } from './ui';

export function withJourneyTheme(Screen: ComponentType) {
  return function JourneyRoute() {
    const { palette } = useReaderPalette('study');
    return (
      <PaletteContext.Provider
        value={{ ...palette, heroFrom: '#061F24', heroTo: '#11534C', accentSoft: '#FFE2A8' }}
      >
        <StatusBar style="light" />
        <Screen />
      </PaletteContext.Provider>
    );
  };
}

export function JourneyStatusFade() {
  const { top } = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        height: top + 12,
        backgroundImage: 'linear-gradient(to bottom, #061F24 0%, #061F24 70%, #061F2400 100%)',
      }}
    />
  );
}

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles local artwork.
const skyline = require('../assets/quran/twilight.webp');

export function JourneySky() {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[StyleSheet.absoluteFill, { top: top * 0.65 }]} pointerEvents="none">
      <Image source={skyline} resizeMode="stretch" style={{ width: '100%', height: '100%' }} accessible={false} />
    </View>
  );
}

export function JourneyPage({
  illustration,
  title,
  eyebrow,
  fallback = '/journey',
  trailing,
  children,
  scrollRef,
  scroll = true,
  onBack,
}: ComponentProps<typeof SubScreen> & { onBack?: () => void }) {
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const t = useT();

  const insets = useSafeAreaInsets();
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback)));
  const content = (
    <>
      <PaletteContext.Provider value={readingPalette}>
        <View
          style={{
            backgroundColor: readingPalette.background,
            paddingTop: insets.top + 12,
            paddingHorizontal: spacing.md,
            paddingBottom: 82,
          }}
        >
          <JourneySky />
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundImage: 'linear-gradient(to bottom, #061F2455 0%, #061F2488 50%, #061F2400 80%)' },
            ]}
          />
          <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
            <IconButton
              icon={rtl ? 'arrow-forward' : 'arrow-back'}
              onDark
              label={t('back')}
              onPress={goBack}
            />
            <View style={{ flex: 1 }}>
              <T variant="headline" style={[!rtl && styles.title, { textAlign: align }]} color="#FFF7E3">
                {title}
              </T>
              {eyebrow && eyebrow !== title ? (
                <T
                  variant="caption"
                  style={{
                    textAlign: align,
                    marginTop: 2,
                    fontFamily: fonts.bold,
                    textShadowColor: '#061F24',
                    textShadowRadius: 6,
                  }}
                  color="#FFF1CF"
                >
                  {eyebrow}
                </T>
              ) : null}
            </View>
            {trailing ?? (
              <View style={styles.art}>
                <Icon3D icon={illustration === 'journal' ? 'reader' : illustration} size={38} color="#FFE2A8" />
              </View>
            )}
          </View>
        </View>
      </PaletteContext.Provider>
      <View
        style={{
          marginTop: -38,
          flex: scroll ? undefined : 1,
          paddingTop: 16,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          backgroundColor: p.background,
          paddingHorizontal: spacing.md,
          gap: 14,
        }}
      >
        {children}
      </View>
    </>
  );
  const frame = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const;
  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[frame, { paddingBottom: insets.bottom + 32 }]}
        >
          {content}
        </ScrollView>
      ) : (
        <View style={[frame, { flex: 1 }]}>{content}</View>
      )}

      <JourneyStatusFade />
    </View>
  );
}

export function JourneyCard({ title, children, action, onAction }: ComponentProps<typeof SectionCard>) {
  const { row, rtl, align } = useDirection();
  const p = usePalette();
  return (
    <Card style={{ padding: 17, gap: 14, borderRadius: 22 }}>
      {title ? (
        <View style={{ flexDirection: row, alignItems: 'center', gap: 9 }}>
          <View
            style={{
              width: 8,
              height: 8,
              transform: [{ rotate: '45deg' }],
              backgroundColor: '#D6AC63',
              borderWidth: 1,
              borderColor: '#B98942',
            }}
          />
          <T variant="title" color={p.primary} style={[!rtl && styles.heading, { flex: 1, textAlign: align }]}>
            {title}
          </T>
          {action && onAction ? (
            <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
              <T variant="caption" color={p.accent} style={{ fontFamily: fonts.extrabold }}>
                {action}
              </T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 32, lineHeight: 36, letterSpacing: -0.6 },
  heading: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 23, lineHeight: 27 },
  art: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
    backgroundColor: '#123C3F',
    borderWidth: 1,
    borderColor: '#EAC88A77',
  },
});

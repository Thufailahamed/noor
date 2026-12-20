import { fonts } from '@noor/design-system';
import { QURAN_FONT } from '@noor/quran-content';
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { Theme } from './themes';

export interface StudioCardContent {
  chapter: string;
  reference: string;
  arabic: string;
  meaning?: string;
  translationRTL?: boolean;
  reciter: string;
  fontFamily: string;
  attribution: string;
}

export function StudioCard({ card, theme, posterUri, width, height, branding, alignment, variant, canvasRef, ready }: {
  card: StudioCardContent;
  theme: Theme;
  posterUri?: string;
  width: number;
  height: number;
  branding: boolean;
  alignment: 'center' | 'right';
  variant: 'cinematic' | 'minimal';
  canvasRef: RefObject<ComponentRef<typeof View> | null>;
  ready?: (fits: boolean) => void;
}) {
  const source = posterUri ? { uri: posterUri } : theme.image;
  const [imageReady, setImageReady] = useState(!source);
  const [imageFailed, setImageFailed] = useState(false);
  const [measured, setMeasured] = useState<number | null>(null);
  const reported = useRef(false);
  const compact = height < width;
  const arSize = Math.max(compact ? 15 : 17, Math.min(35, (compact ? 290 : 530) / Math.sqrt(Math.max(1, card.arabic.length))));
  const translationSize = Math.max(10, Math.min(15, (compact ? 130 : 210) / Math.sqrt(Math.max(1, card.meaning?.length ?? 1))));
  const contentPadding = Math.max(13, width * 0.065);

  useEffect(() => {
    if (!ready || reported.current || !imageReady || measured === null) return;
    reported.current = true;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => ready(!imageFailed && measured <= height - contentPadding * 2 + 0.5));
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); reported.current = false; };
  }, [ready, imageReady, imageFailed, measured, height, contentPadding]);

  return (
    <View ref={canvasRef} collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: theme.tone }}
      accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {source ? <Image source={source} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width, height }}
        onLoadEnd={() => setImageReady(true)} onError={() => setImageFailed(true)} /> : null}
      <View style={[StyleSheet.absoluteFill, {
        backgroundColor: variant === 'minimal' ? '#000000af' : '#00000059',
        backgroundImage: variant === 'cinematic' ? 'linear-gradient(180deg, rgba(0,0,0,0.22), transparent 22%, rgba(0,0,0,0.16) 64%, rgba(0,0,0,0.94))' : undefined,
      }]} />
      <View style={[StyleSheet.absoluteFill, { justifyContent: 'center', paddingHorizontal: contentPadding }]}>
        <View onLayout={(event) => setMeasured(event.nativeEvent.layout.height)} style={{ gap: compact ? 3 : 11 }}>
          <Text allowFontScaling={false} style={[styles.ref, { textAlign: alignment }]}>
            {branding ? 'NOOR  ·  ' : ''}{card.chapter} · {card.reference}
          </Text>
          <Text allowFontScaling={false} style={[styles.arabic, { fontFamily: card.fontFamily, textAlign: alignment, fontSize: arSize }]}>{card.arabic}</Text>
          {card.meaning ? <Text allowFontScaling={false}
            style={[styles.translation, { fontSize: translationSize, textAlign: alignment, writingDirection: card.translationRTL ? 'rtl' : 'ltr' }]}>
            {card.meaning}
          </Text> : null}
          <Text allowFontScaling={false} style={[styles.credit, { textAlign: alignment }]}>
            {card.reciter}{'\n'}{card.attribution}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ref: { color: '#ebcd94', fontFamily: fonts.bold, fontSize: 11 },
  arabic: { color: '#fff8e8', fontFamily: QURAN_FONT.family, writingDirection: 'rtl' },
  translation: { color: '#fff8e8', fontFamily: fonts.regular },
  credit: { color: '#f3e8d8', fontFamily: fonts.semibold, fontSize: 9 },
});

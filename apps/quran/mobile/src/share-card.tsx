/**
 * The image made when an ayah or a reflection is shared. Laid out at DESIGN_WIDTH points and captured at
 * 1080 px. The Arabic is the verified Tanzil text in Amiri Quran, the translation is shown exactly as
 * published, and both are credited on the card as their terms require.
 */
import { fonts } from '@noor/design-system';
import { QURAN_FONT, arabicNumber } from '@noor/quran-content';
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { siteDisplayHost } from './links';
import { DESIGN_WIDTH, cardHeight, fitText, needsSystemFont, type CardFormat, type CardTheme } from './share-card-layout';

interface Look {
  background: string;
  ink: string;
  soft: string;
  gold: string;
  frame: string;
  pattern: string;
}

export const LOOKS: Record<CardTheme, Look> = {
  emerald: {
    background:
      'radial-gradient(circle at 85% 0%, rgba(229, 208, 172, 0.30) 0%, rgba(229, 208, 172, 0) 50%), radial-gradient(circle at 0% 100%, rgba(20, 92, 70, 0.9) 0%, rgba(20, 92, 70, 0) 60%), linear-gradient(160deg, #0B3328 0%, #072219 100%)',
    ink: '#F9F4EC',
    soft: 'rgba(249, 244, 236, 0.74)',
    gold: '#E2C68F',
    frame: 'rgba(226, 198, 143, 0.55)',
    pattern: 'rgba(226, 198, 143, 0.07)',
  },
  parchment: {
    background:
      'radial-gradient(circle at 50% 0%, rgba(255, 252, 244, 0.9) 0%, rgba(255, 252, 244, 0) 60%), linear-gradient(180deg, #F4E9D3 0%, #E9D7B5 100%)',
    ink: '#2B1E0E',
    soft: 'rgba(43, 30, 14, 0.72)',
    gold: '#9C7330',
    frame: 'rgba(156, 115, 48, 0.55)',
    pattern: 'rgba(156, 115, 48, 0.08)',
  },
  midnight: {
    background:
      'radial-gradient(circle at 80% 8%, rgba(226, 198, 143, 0.22) 0%, rgba(226, 198, 143, 0) 34%), radial-gradient(circle at 10% 90%, rgba(58, 74, 140, 0.55) 0%, rgba(58, 74, 140, 0) 55%), linear-gradient(170deg, #111A38 0%, #070B1C 100%)',
    ink: '#F3EEE4',
    soft: 'rgba(243, 238, 228, 0.72)',
    gold: '#D9B97A',
    frame: 'rgba(217, 185, 122, 0.5)',
    pattern: 'rgba(217, 185, 122, 0.06)',
  },
  dawn: {
    background:
      'radial-gradient(circle at 50% 110%, rgba(240, 177, 140, 0.55) 0%, rgba(240, 177, 140, 0) 55%), radial-gradient(circle at 100% 0%, rgba(196, 220, 214, 0.8) 0%, rgba(196, 220, 214, 0) 50%), linear-gradient(180deg, #FBF7F0 0%, #F4E6D8 100%)',
    ink: '#1F2B28',
    soft: 'rgba(31, 43, 40, 0.7)',
    gold: '#A9773C',
    frame: 'rgba(14, 122, 95, 0.4)',
    pattern: 'rgba(14, 122, 95, 0.06)',
  },
};

export interface ShareCardContent {
  kind: 'ayah' | 'reflection';
  surah: number;
  ayah: number;
  surahName: string;
  surahArabic?: string;
  arabic: string;
  meaning?: string;
  /** "Saheeh International, v1.1.2 · QuranEnc.com" */
  meaningCredit?: string;
  reflection?: string;
}

export interface ShareCardLabels {
  /** Eyebrow on a reflection card. */
  reflection: string;
  /** Credit for the Arabic text. */
  textCredit: string;
}

/** Eight-pointed star from two squares, as elsewhere in the app. */
function Star({ size, color, fill }: { size: number; color: string; fill?: boolean }) {
  const side = size * 0.7;
  const square = {
    position: 'absolute' as const,
    width: side,
    height: side,
    borderWidth: 1,
    borderColor: color,
    backgroundColor: fill ? color : 'transparent',
  };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={square} />
      <View style={[square, { transform: [{ rotate: '45deg' }] }]} />
    </View>
  );
}

function Rule({ color, width }: { color: string; width: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, width, alignSelf: 'center' }}>
      <View style={{ flex: 1, height: 1, backgroundImage: `linear-gradient(90deg, rgba(0,0,0,0) 0%, ${color} 100%)` }} />
      <Star size={10} color={color} fill />
      <View style={{ flex: 1, height: 1, backgroundImage: `linear-gradient(90deg, ${color} 0%, rgba(0,0,0,0) 100%)` }} />
    </View>
  );
}

function Lattice({ color, height }: { color: string; height: number }) {
  const cell = 46;
  const side = cell * 0.42;
  const items = [];
  for (let r = 0; r * cell * 0.86 < height + cell; r++) {
    for (let c = 0; c * cell < DESIGN_WIDTH + cell; c++) {
      const left = c * cell + (r % 2 ? cell / 2 : 0) - side / 2;
      const top = r * cell * 0.86 - side / 2;
      for (const rotate of ['0deg', '45deg']) {
        items.push(
          <View
            key={`${r}-${c}-${rotate}`}
            style={{ position: 'absolute', left, top, width: side, height: side, borderWidth: 0.8, borderColor: color, transform: [{ rotate }] }}
          />,
        );
      }
    }
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {items}
    </View>
  );
}

export type CardRef = ComponentRef<typeof View>;

export function ShareCard({
  content,
  labels,
  theme,
  format,
  showMeaning,
  ref,
}: {
  content: ShareCardContent;
  labels: ShareCardLabels;
  theme: CardTheme;
  format: CardFormat;
  showMeaning: boolean;
  ref?: Ref<CardRef>;
}) {
  const look = LOOKS[theme];
  const meaning = showMeaning ? content.meaning : undefined;
  const sizes = fitText({ arabic: content.arabic, meaning, reflection: content.reflection }, format);
  const height = cardHeight(format);
  const reference = `${content.surahName} · ${content.surah}:${content.ayah}`;
  const meaningFont = meaning && needsSystemFont(meaning) ? undefined : fonts.medium;
  const reflectionFont = content.reflection && needsSystemFont(content.reflection) ? undefined : fonts.displayItalic;
  const credits = [labels.textCredit, meaning ? content.meaningCredit : undefined].filter(Boolean).join('  ·  ');

  return (
    <View ref={ref} collapsable={false} style={[styles.card, { minHeight: height, backgroundImage: look.background }]}>
      <Lattice color={look.pattern} height={height} />
      <View pointerEvents="none" style={[styles.frame, { borderColor: look.frame }]} />
      <View pointerEvents="none" style={[styles.frameInner, { borderColor: look.frame }]} />
      {/* Corner stars on the frame. */}
      {[
        { top: 12, left: 12 },
        { top: 12, right: 12 },
        { bottom: 12, left: 12 },
        { bottom: 12, right: 12 },
      ].map((pos, i) => (
        <View key={i} style={[{ position: 'absolute' }, pos]}>
          <Star size={16} color={look.gold} />
        </View>
      ))}

      <View style={[styles.body, { minHeight: height }]}>
        <View style={styles.head}>
          {content.surahArabic ? (
            <Text style={{ fontFamily: QURAN_FONT.family, fontSize: 20, lineHeight: 40, color: look.gold }}>سورة {content.surahArabic}</Text>
          ) : null}
          <Text style={[styles.eyebrow, { color: look.gold }]}>{(content.kind === 'reflection' ? labels.reflection : content.surahName).toUpperCase()}</Text>
        </View>

        <View style={styles.middle}>
          <Text
            style={{
              fontFamily: QURAN_FONT.family,
              fontSize: sizes.arabicSize,
              lineHeight: sizes.arabicSize * 2.2,
              color: look.ink,
              textAlign: 'center',
              writingDirection: 'rtl',
            }}
          >
            {content.arabic} ۝{arabicNumber(content.ayah)}
          </Text>

          {meaning ? (
            <>
              <Rule color={look.gold} width={120} />
              <Text
                style={{
                  fontFamily: meaningFont,
                  fontSize: sizes.meaningSize,
                  lineHeight: sizes.meaningSize * 1.45,
                  color: look.soft,
                  textAlign: 'center',
                }}
              >
                {meaning}
              </Text>
            </>
          ) : null}

          {content.reflection ? (
            <View style={[styles.reflection, { borderColor: look.frame }]}>
              <Text
                style={{
                  fontFamily: reflectionFont,
                  fontStyle: reflectionFont ? undefined : 'italic',
                  fontSize: sizes.reflectionSize,
                  lineHeight: sizes.reflectionSize * 1.4,
                  color: look.ink,
                  textAlign: 'center',
                }}
              >
                “{content.reflection.trim()}”
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.foot}>
          <Text style={[styles.reference, { color: look.ink }]}>{reference}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Star size={9} color={look.gold} fill />
            <Text style={[styles.brand, { color: look.gold }]}>NOOR</Text>
            <Star size={9} color={look.gold} fill />
          </View>
          <Text style={[styles.link, { color: look.gold }]}>{`${siteDisplayHost()}/ayah/${content.surah}/${content.ayah}`}</Text>
          <Text style={[styles.credit, { color: look.soft }]}>{credits}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: DESIGN_WIDTH, overflow: 'hidden' },
  frame: { position: 'absolute', top: 14, left: 14, right: 14, bottom: 14, borderWidth: 1, borderRadius: 6 },
  frameInner: { position: 'absolute', top: 19, left: 19, right: 19, bottom: 19, borderWidth: 0.6, borderRadius: 4 },
  body: { paddingHorizontal: 34, paddingTop: 34, paddingBottom: 30, justifyContent: 'space-between', gap: 14 },
  head: { alignItems: 'center', gap: 2 },
  eyebrow: { fontFamily: fonts.bold, fontSize: 9, letterSpacing: 2.4 },
  middle: { flexGrow: 1, justifyContent: 'center', gap: 16 },
  reflection: { borderTopWidth: 0.6, borderBottomWidth: 0.6, paddingVertical: 12, marginHorizontal: 6 },
  foot: { alignItems: 'center', gap: 6 },
  reference: { fontFamily: fonts.display, fontSize: 17, letterSpacing: 0.4 },
  brand: { fontFamily: fonts.extrabold, fontSize: 10, letterSpacing: 4 },
  link: { fontFamily: fonts.semibold, fontSize: 8.5, letterSpacing: 0.4 },
  credit: { fontFamily: fonts.medium, fontSize: 7, letterSpacing: 0.3, textAlign: 'center' },
});

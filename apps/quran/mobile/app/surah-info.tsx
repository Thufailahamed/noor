import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { QURAN_FONT, containing } from '@noor/quran-content';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../src/quran';
import { useReaderPalette } from '../src/reader';
import { Sheet } from '../src/reader-ui';
import { readingPalette } from '../src/reading-theme';
import { useStore, useT } from '../src/store';
import { StudyBlock, StudyNotice } from '../src/study-blocks';
import { studyFailure, useSurahInfo } from '../src/study-data';
import { Loading, Message, Ornament, PaletteContext, T, usePalette } from '../src/ui';

/* eslint-disable @typescript-eslint/no-require-imports */
const sky = require('../assets/quran/twilight.webp');
const flower = require('../assets/quran/folio-star.png');
const mosque = require('../assets/prayer/mosque.png');
const book = require('../assets/home/surahs.png');
const volumes = require('../assets/home/juz.png');
/* eslint-enable @typescript-eslint/no-require-imports */

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');

export default function SurahInfoScreen() {
  const params = useLocalSearchParams<{ surah: string }>();
  const surah = Number(params.surah);
  const t = useT();
  const { palette: p } = useReaderPalette('study');
  const insets = useSafeAreaInsets();
  const quran = useQuran();
  const language = useStore((s) => s.language);
  const valid = Number.isInteger(surah) && surah >= 1 && surah <= 114;
  const info = useSurahInfo(surah, language, valid);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<number, number>>({});
  const [contents, setContents] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));

  if (!valid) return <Message title={t('unavailable')} />;
  const meta = quran.data?.surahs[surah - 1];
  const otherLanguage = info.data && language === 'ar' && info.data.language !== 'arabic';
  const blocks = info.data?.blocks ?? [];
  const headings = blocks.flatMap((block, index) => block.kind === 'heading' ? [{ title: block.text, index }] : []);
  const summary = info.data?.summary;
  const showSummary = summary && !blocks.some((b) => b.kind === 'text' && normalize(b.text) === normalize(summary));

  return (
    <PaletteContext.Provider value={p}>
      <Stack.Screen options={{ statusBarStyle: 'light' }} />
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: p.background, paddingBottom: insets.bottom }}>
        <View style={{ height: insets.top, backgroundColor: readingPalette.background }} />
        <View style={styles.toolbar}>
          <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={t('back')} style={styles.button}>
            <Ionicons name="arrow-back" color="#FFF8E7" size={22} />
          </Pressable>
          <T variant="title" color="#FFF8E7" numberOfLines={1} style={{ flexShrink: 1 }}>{t('surahInfo')}</T>
          {headings.length ? (
            <Pressable onPress={() => setContents(true)} accessibilityRole="button" accessibilityLabel={t('surahContents')} style={styles.button}>
              <Ionicons name="list-outline" color="#FFE0A4" size={23} />
            </Pressable>
          ) : <View style={{ width: 44 }} />}
        </View>
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          style={{ backgroundColor: p.background }}
          contentContainerStyle={{ paddingBottom: 32 }}
        >
          {meta && quran.data ? (
            <View>
              <View style={styles.hero}>
                <Image source={sky} resizeMode="stretch" style={styles.sky} />
                <View style={styles.kicker}>
                  <View style={styles.rule} />
                  <T variant="eyebrow" color="#FFDE9E" style={language === 'ar' ? { letterSpacing: 0 } : styles.number}>
                    {t('surah')} {surah}
                  </T>
                  <View style={styles.rule} />
                </View>
                <T numberOfLines={1} adjustsFontSizeToFit style={styles.arabicName}>{meta.nameArabic}</T>
                <T numberOfLines={1} adjustsFontSizeToFit style={styles.name}>{meta.nameSimple}</T>
                <T numberOfLines={1} adjustsFontSizeToFit style={styles.translated}>{meta.nameTranslated}</T>
              </View>
              <View style={[styles.facts, { backgroundColor: p.surface, borderColor: p.border }]}>
                <Fact icon={mosque} text={t(meta.revelationPlace === 'Meccan' ? 'meccan' : 'medinan')} />
                <View style={[styles.separator, { backgroundColor: p.border }]} />
                <Fact icon={book} text={`${meta.ayahCount} ${t('ayahs')}`} />
                <View style={[styles.separator, { backgroundColor: p.border }]} />
                <Fact icon={volumes} text={`${t('juz')} ${containing(quran.data.juzs, surah, 1)}`} />
              </View>
            </View>
          ) : null}
          {otherLanguage && <T variant="caption" secondary style={styles.content}>{t('shownInEnglish')}</T>}
          {showSummary && <View style={styles.content}><StudyBlock block={{ kind: 'text', text: summary }} /></View>}
          {blocks.map((block, index) => (
            <View
              key={index}
              style={styles.content}
              onLayout={block.kind === 'heading' ? (event) => { offsets.current[index] = event.nativeEvent.layout.y; } : undefined}
            >
              {block.kind === 'heading' ? <Heading title={block.text} /> : <StudyBlock block={block} />}
            </View>
          ))}
          {!blocks.length && !showSummary ? (
            <View style={styles.content}>
              {info.isError ? <StudyNotice text={studyFailure(info.error)} onRetry={() => info.refetch()} />
                : info.data ? <StudyNotice text="studyNone" /> : <Loading />}
            </View>
          ) : null}
          {info.data && (
            <View style={[styles.content, { gap: 14, marginTop: 12 }]}>
              <Ornament width={100} color={p.accent} />
              <T variant="caption" secondary style={{ textAlign: 'center' }}>
                {info.data.source ? `${info.data.source} · ` : ''}Quran Foundation
              </T>
            </View>
          )}
        </ScrollView>
        <Sheet visible={contents} onClose={() => setContents(false)} title={t('surahContents')} subtitle={meta?.nameSimple}>
          {headings.map(({ title, index }) => (
            <Pressable
              key={index}
              accessibilityRole="button"
              onPress={() => {
                setContents(false);
                scroll.current?.scrollTo({ y: offsets.current[index] ?? 0, animated: true });
              }}
              style={[styles.link, { borderColor: p.border }]}
            >
              <T variant="label" style={{ flex: 1 }}>{title}</T>
              <Ionicons name="chevron-forward" size={18} color={p.accent} />
            </Pressable>
          ))}
        </Sheet>
      </View>
    </PaletteContext.Provider>
  );
}

function Heading({ title }: { title: string }) {
  const p = usePalette();
  const rtl = /[؀-ۿ]/.test(title);
  return (
    <View style={[styles.heading, rtl && { flexDirection: 'row-reverse' }]}>
      <Image source={flower} style={{ width: 23, height: 23 }} />
      <T selectable accessibilityRole="header" color={p.primary} style={[styles.headingText, rtl && { fontFamily: undefined, textAlign: 'right' }]}>
        {title}
      </T>
      <View style={{ flex: 1, height: 1, backgroundColor: p.border }} />
    </View>
  );
}

function Fact({ icon, text }: { icon: ImageSourcePropType; text: string }) {
  return (
    <View style={styles.fact}>
      <Image source={icon} resizeMode="contain" style={{ width: 34, height: 34 }} />
      <T variant="caption" style={{ fontFamily: fonts.extrabold, textAlign: 'center' }}>{text}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { backgroundColor: readingPalette.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, minHeight: 52 },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { height: 272, alignItems: 'center', backgroundColor: '#061F24' },
  sky: { position: 'absolute', width: '100%', height: '100%', maxWidth: 780 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  rule: { height: 1, width: 28, backgroundColor: '#EFC68888' },
  number: { textTransform: 'uppercase', letterSpacing: 2.2 },
  arabicName: { fontFamily: QURAN_FONT.family, fontSize: 52, lineHeight: 98, color: '#FFE2A8', textAlign: 'center', width: '60%', marginTop: -13 },
  name: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 35, lineHeight: 42, marginTop: -6, textAlign: 'center', width: '67%', color: '#FFFAEB' },
  translated: { fontFamily: fonts.displayItalic, fontSize: 21, lineHeight: 27, width: '54%', textAlign: 'center', color: '#FFF6DA', textShadowColor: '#09292A', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  facts: {
    width: '90%', maxWidth: 584, marginTop: -30, alignSelf: 'center', marginBottom: 14, flexDirection: 'row',
    alignItems: 'center', borderWidth: 1, borderRadius: 19, paddingVertical: 13, boxShadow: '0px 6px 16px rgba(57, 39, 10, .10)',
  },
  fact: { alignItems: 'center', flex: 1, gap: 6 },
  separator: { width: 1, height: 38 },
  content: { width: '89%', maxWidth: 580, alignSelf: 'center' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, marginBottom: 9 },
  headingText: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 26, lineHeight: 33, flexShrink: 1 },
  link: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth },
});

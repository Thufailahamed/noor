import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, containing, type TafsirBlock } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../src/quran';
import { useStore, useT } from '../src/store';
import { StudyBlock, StudyNotice } from '../src/study-blocks';
import { studyFailure, useSurahInfo } from '../src/study-data';
import { IconButton, Loading, Message, Ornament, Pattern, T, heroBackground, usePalette } from '../src/ui';

/** The surah's introduction: its name, when it was revealed, and what it is about. */
export default function SurahInfoScreen() {
  const params = useLocalSearchParams<{ surah: string }>();
  const surah = Number(params.surah);
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const quran = useQuran();
  const language = useStore((s) => s.language);
  const valid = Number.isInteger(surah) && surah >= 1 && surah <= 114;
  const info = useSurahInfo(surah, language, valid);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));

  if (!valid) return <Message title={t('unavailable')} />;
  const meta = quran.data?.surahs[surah - 1];
  const otherLanguage = info.data && language === 'ar' && info.data.language !== 'arabic';

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <View style={[styles.header, { borderBottomColor: p.border }]}>
        <IconButton icon="chevron-back" label={t('back')} onPress={back} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T variant="label">{t('surahInfo')}</T>
          <T variant="caption" secondary>
            {meta?.nameSimple} · {surah}
          </T>
        </View>
        <View style={{ width: 44 }} />
      </View>
      <FlatList<TafsirBlock>
        data={info.data?.blocks ?? []}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => <StudyBlock block={item} />}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: insets.bottom + spacing.xl }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, marginBottom: spacing.lg }}>
            {meta ? (
              <View style={[styles.hero, { backgroundImage: heroBackground(p) }]}>
                <Pattern />
                <T style={[styles.arabicName, { color: p.accentSoft }]}>{meta.nameArabic}</T>
                <T variant="title" color={p.onHero} style={{ textAlign: 'center' }}>
                  {meta.nameSimple}
                </T>
                <T style={styles.translated} color={p.onHeroSecondary}>
                  {meta.nameTranslated}
                </T>
                <Ornament color={p.accentSoft} width={90} />
                <View style={styles.facts}>
                  <Fact icon={meta.revelationPlace === 'Meccan' ? 'sunny-outline' : 'moon-outline'} text={t(meta.revelationPlace === 'Meccan' ? 'meccan' : 'medinan')} />
                  <Fact icon="list-outline" text={`${meta.ayahCount} ${t('ayahs')}`} />
                  <Fact icon="layers-outline" text={`${t('juz')} ${quran.data ? containing(quran.data.juzs, surah, 1) : ''}`} />
                </View>
              </View>
            ) : null}
            {info.data?.summary ? (
              <View style={[styles.summary, { backgroundColor: p.surface, borderColor: p.border }]}>
                <Ionicons name="sparkles-outline" size={16} color={p.accent} />
                <T selectable style={{ flex: 1, fontFamily: fonts.displayItalic, fontSize: 17, lineHeight: 26 }}>
                  {info.data.summary}
                </T>
              </View>
            ) : null}
            {otherLanguage ? (
              <T variant="caption" secondary>
                {t('shownInEnglish')}
              </T>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          info.isError ? (
            <StudyNotice text={studyFailure(info.error)} onRetry={() => info.refetch()} />
          ) : info.data ? (
            <StudyNotice text="studyNone" />
          ) : (
            <Loading />
          )
        }
        ListFooterComponent={
          info.data ? (
            <T variant="caption" secondary style={{ textAlign: 'center', marginTop: spacing.md }}>
              {info.data.source ? `${info.data.source} · ` : ''}Quran Foundation
            </T>
          ) : undefined
        }
      />
    </View>
  );
}

function Fact({ icon, text }: { icon: 'sunny-outline' | 'moon-outline' | 'list-outline' | 'layers-outline'; text: string }) {
  const p = usePalette();
  return (
    <View style={[styles.fact, { borderColor: 'rgba(229, 208, 172, 0.22)' }]}>
      <Ionicons name={icon} size={12} color={p.accentSoft} />
      <T style={{ fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 }} color={p.onHeroSecondary}>
        {text}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: 6,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  hero: { borderRadius: radius.lg, overflow: 'hidden', padding: spacing.lg, alignItems: 'center', gap: 4 },
  arabicName: { fontFamily: QURAN_FONT.family, fontSize: 44, lineHeight: 84, textAlign: 'center' },
  translated: { fontFamily: fonts.displayItalic, fontSize: 17, lineHeight: 22, textAlign: 'center', marginBottom: 6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  summary: { flexDirection: 'row', gap: 10, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
});

import { JourneyPage, withJourneyTheme } from '../src/journey-ui';
import { useDirection } from '../src/kit';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { isValidAyah, type TafsirBlock } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Segmented } from '../src/reader-ui';
import { AyahCard, AyahStudyList, AyahSteps, StudyBlock } from '../src/study-blocks';
import type { StringKey } from '../src/i18n';
import { useQuran } from '../src/quran';
import { useStore, useT } from '../src/store';
import { pickTafsir, useTafsir, useTafsirSources } from '../src/tafsir';
import { DownloadError } from '../src/translations';
import { Card, Loading, Message, T, goldBackground, softShadow, usePalette } from '../src/ui';

function failure(error: unknown): StringKey {
  if (error instanceof DownloadError) {
    if (error.status === 404) return 'tafsirNone';
    if (error.reason === 'not_configured') return 'tafsirNotConfigured';
    if (error.reason === 'unavailable') return 'tafsirUnavailable';
  }
  return 'tafsirOffline';
}

const Block = ({ block }: { block: TafsirBlock }) => <StudyBlock block={block} />;

type Tab = 'tafsir' | 'hadith' | 'questions';
const TABS: readonly Tab[] = ['tafsir', 'hadith', 'questions'];
const TAB_LABEL = { tafsir: 'studyTafsir', hadith: 'studyHadith', questions: 'studyQuestions' } as const;

export default withJourneyTheme(TafsirScreen);

function TafsirScreen() {
  const params = useLocalSearchParams<{ surah: string; ayah: string; tab?: string }>();
  const tab: Tab = TABS.includes(params.tab as Tab) ? (params.tab as Tab) : 'tafsir';
  const surah = Number(params.surah);
  const ayah = Number(params.ayah);
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const insets = useSafeAreaInsets();
  const direction = { flexDirection: row };
  const quran = useQuran();
  const { language, tafsir: chosen, update } = useStore();
  const sources = useTafsirSources(language);
  const source = pickTafsir(sources.data, chosen, language);
  const valid = isValidAyah(surah, ayah);
  const tafsir = useTafsir(valid ? source?.id : undefined, surah, ayah);
  const [choosing, setChoosing] = useState(false);
  const list = useRef<FlatList<TafsirBlock>>(null);
  const recordedTafsir = useRef<string | null>(null);

  useEffect(() => list.current?.scrollToOffset({ offset: 0, animated: false }), [ayah, source?.id]);

  useEffect(() => {
    if (!source || !tafsir.data?.blocks.length) return;
    const key = `${source.id}:${surah}:${ayah}`;
    if (recordedTafsir.current === key) return;
    recordedTafsir.current = key;
    useStore.getState().recordTafsirView();
  }, [source, surah, ayah, tafsir.data]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));

  if (!valid) return <Message title={t('unavailable')} />;

  const info = quran.data?.surahs[surah - 1];
  const arabic = quran.data?.verses[surah - 1]?.[ayah - 1];
  const failed = !source && sources.isError ? sources.error : tafsir.isError ? tafsir.error : null;
  const blocks = tafsir.data?.blocks ?? [];
  const covered = tafsir.data && tafsir.data.verses.length > 1 ? tafsir.data.verses : null;
  const textAlign = { textAlign: align };

  const go = (to: number) => router.setParams({ ayah: String(to) });
  const steps = <AyahSteps surah={surah} ayah={ayah} count={info?.ayahCount} onGo={go} />;
  const arabicText = <AyahCard arabic={arabic} name={info?.nameSimple} arabicName={info?.nameArabic} surah={surah} ayah={ayah} />;

  return (
    <JourneyPage
      illustration={choosing ? 'library' : 'book'}
      eyebrow={choosing ? t('tafsirSubtitle') : `${info?.nameSimple ?? ''} · ${surah}:${ayah}`}
      title={choosing ? t('tafsirChoose') : t('tafsir')}
      fallback="/learn"
      onBack={choosing ? () => setChoosing(false) : back}
      scroll={false}
    >
      {!choosing ? (
        <Segmented
          compact
          value={tab}
          onChange={(next) => router.setParams({ tab: next })}
          options={TABS.map((k) => ({
            key: k,
            label: t(TAB_LABEL[k]),
            icon: k === 'tafsir' ? 'book-outline' : k === 'hadith' ? 'library-outline' : 'chatbubbles-outline',
          }))}
        />
      ) : null}

      {!choosing && tab !== 'tafsir' ? (
        <AyahStudyList
          flush
          key={`${tab}:${surah}:${ayah}`}
          kind={tab}
          surah={surah}
          ayah={ayah}
          bottom={insets.bottom}
          header={arabicText}
          footer={steps}
        />
      ) : choosing ? (
        <FlatList
          data={sources.data ?? []}
          keyExtractor={(s) => String(s.id)}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingBottom: insets.bottom + spacing.lg,
            gap: 10,
          }}
          renderItem={({ item }) => {
            const selected = source?.id === item.id;
            return (
              <Card
                onPress={() => {
                  update({ tafsir: item });
                  setChoosing(false);
                }}
                accessibilityLabel={`${item.name}, ${item.language}`}
                style={[
                  styles.source,
                  direction,
                  selected && { borderColor: p.accent, backgroundColor: `${p.accent}0D` },
                ]}
              >
                <View style={[styles.sourceIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
                  <Ionicons name="book-outline" size={19} color={p.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="label" style={textAlign}>
                    {item.name}
                  </T>
                  <T variant="caption" secondary style={[textAlign, { textTransform: 'capitalize' }]}>
                    {item.language}
                    {item.author ? ` · ${item.author}` : ''}
                  </T>
                </View>
                <View style={[styles.radio, { borderColor: selected ? p.accent : p.border }]}>
                  {selected ? (
                    <View style={[styles.radioDot, { backgroundImage: goldBackground, backgroundColor: p.accent }]} />
                  ) : null}
                </View>
              </Card>
            );
          }}
        />
      ) : (
        <FlatList
          ref={list}
          data={blocks}
          keyExtractor={(_, index) => String(index)}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => <Block block={item} />}
          contentContainerStyle={{
            paddingBottom: insets.bottom + spacing.lg,
          }}
          ListHeaderComponent={
            <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
              {arabicText}
              {source ? (
                <Pressable
                  onPress={() => setChoosing(true)}
                  disabled={!sources.data}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('tafsirChoose')}: ${source.name}`}
                  style={({ pressed }) => [
                    styles.picker,
                    direction,
                    { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.pickerIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
                    <Ionicons name="book" size={19} color={p.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                      {t('tafsir')}
                    </T>
                    <T variant="label" numberOfLines={1}>
                      {source.name}
                    </T>
                    {source.author ? (
                      <T variant="caption" secondary numberOfLines={1} style={{ fontSize: 12 }}>
                        {source.author}
                      </T>
                    ) : null}
                  </View>
                  <View style={[styles.swap, { backgroundColor: p.surfaceMuted }]}>
                    <Ionicons name="swap-horizontal" size={16} color={p.primary} />
                  </View>
                </Pressable>
              ) : null}
              {covered ? (
                <View
                  style={[
                    styles.covers,
                    direction,
                    { backgroundColor: `${p.accent}14`, borderColor: `${p.accent}33` },
                  ]}
                >
                  <Ionicons name="layers-outline" size={14} color={p.accent} />
                  <T variant="caption" style={{ fontFamily: fonts.semibold }}>
                    {t('tafsirCovers')} {covered[0]} – {covered[covered.length - 1]}
                  </T>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            failed ? (
              <Pressable
                onPress={() => (source ? tafsir.refetch() : sources.refetch())}
                accessibilityRole="button"
                style={[
                  styles.picker,
                  direction,
                  { backgroundColor: p.surfaceMuted, borderColor: p.border },
                ]}
              >
                <Ionicons name="cloud-offline-outline" size={18} color={p.accent} />
                <T variant="caption" accessibilityRole="alert" style={[textAlign, { flex: 1 }]}>
                  {t(failure(failed))}
                </T>
                <Ionicons name="refresh" size={16} color={p.textSecondary} />
              </Pressable>
            ) : tafsir.data ? (
              <T secondary style={[textAlign, { paddingVertical: spacing.md }]}>
                {t('tafsirNone')}
              </T>
            ) : (
              <Loading />
            )
          }
          ListFooterComponent={
            <View style={{ gap: spacing.md, paddingTop: spacing.md }}>
              {source && blocks.length ? (
                <View style={styles.attribution}>
                  <View style={[styles.ornamentRow, { flexDirection: 'row' }]}>
                    <View style={[styles.rule, { backgroundColor: `${p.accent}55` }]} />
                    <View style={[styles.diamond, { backgroundColor: p.accent }]} />
                    <View style={[styles.rule, { backgroundColor: `${p.accent}55` }]} />
                  </View>
                  <T variant="caption" secondary style={{ textAlign: 'center', fontSize: 12 }}>
                    {source.name}
                    {source.author ? ` · ${source.author}` : ''} · Quran Foundation
                  </T>
                </View>
              ) : null}
              {steps}
            </View>
          }
        />
      )}
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  picker: {
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  pickerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swap: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  covers: {
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  ornamentRow: { alignItems: 'center', gap: 8 },
  attribution: { alignItems: 'center', gap: 8 },
  rule: { width: 48, height: 1 },
  diamond: { width: 6, height: 6, transform: [{ rotate: '45deg' }] },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  source: { alignItems: 'center', gap: spacing.md, borderRadius: 20 },
  sourceIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
});

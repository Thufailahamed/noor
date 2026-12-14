import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, isValidAyah, type TafsirBlock } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Explain } from '../src/explain';
import { Segmented } from '../src/reader-ui';
import { AyahCard, AyahStudyList, AyahSteps, StudyBlock } from '../src/study-blocks';
import type { StringKey } from '../src/i18n';
import { useQuran } from '../src/quran';
import { useStore, useT } from '../src/store';
import { pickTafsir, useTafsir, useTafsirSources } from '../src/tafsir';
import { DownloadError } from '../src/translations';
import { Card, IconButton, Loading, Message, T, goldBackground, softShadow, usePalette } from '../src/ui';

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

export default function TafsirScreen() {
  const params = useLocalSearchParams<{ surah: string; ayah: string; tab?: string }>();
  const tab: Tab = TABS.includes(params.tab as Tab) ? (params.tab as Tab) : 'tafsir';
  const surah = Number(params.surah);
  const ayah = Number(params.ayah);
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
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

  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));

  if (!valid) return <Message title={t('unavailable')} />;

  const info = quran.data?.surahs[surah - 1];
  const arabic = quran.data?.verses[surah - 1]?.[ayah - 1];
  const failed = !source && sources.isError ? sources.error : tafsir.isError ? tafsir.error : null;
  const blocks = tafsir.data?.blocks ?? [];
  const covered = tafsir.data && tafsir.data.verses.length > 1 ? tafsir.data.verses : null;

  const go = (to: number) => router.setParams({ ayah: String(to) });
  const steps = <AyahSteps surah={surah} ayah={ayah} count={info?.ayahCount} onGo={go} />;
  const arabicText = <AyahCard arabic={arabic} name={info?.nameSimple} arabicName={info?.nameArabic} surah={surah} ayah={ayah} />;

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <View style={[styles.header, { borderBottomColor: p.border }]}>
        <IconButton icon="chevron-back" label={t('back')} onPress={choosing ? () => setChoosing(false) : back} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T variant="label">{t(choosing ? 'tafsirChoose' : TAB_LABEL[tab])}</T>
          <T variant="caption" secondary>
            {info?.nameSimple} {surah}:{ayah}
          </T>
        </View>
        <View style={{ width: 44 }} />
      </View>

      {!choosing ? (
        <View style={styles.tabs}>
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
        </View>
      ) : null}

      {!choosing && tab !== 'tafsir' ? (
        <AyahStudyList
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
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: insets.bottom + spacing.xl,
            gap: 10,
          }}
          renderItem={({ item }) => (
            <Card
              onPress={() => {
                update({ tafsir: item });
                setChoosing(false);
              }}
              accessibilityLabel={`${item.name}, ${item.language}`}
              style={[styles.source, source?.id === item.id && { borderColor: p.accent, backgroundColor: `${p.accent}0D` }]}
            >
              <View style={[styles.pickerIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
                <Ionicons name="book-outline" size={18} color={p.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="label">{item.name}</T>
                <T variant="caption" secondary style={{ textTransform: 'capitalize' }}>
                  {item.language}
                  {item.author ? ` · ${item.author}` : ''}
                </T>
              </View>
              <View style={[styles.radio, { borderColor: source?.id === item.id ? p.accent : p.border }]}>
                {source?.id === item.id ? <View style={[styles.radioDot, { backgroundImage: goldBackground, backgroundColor: p.accent }]} /> : null}
              </View>
            </Card>
          )}
        />
      ) : (
        <FlatList
          ref={list}
          data={blocks}
          keyExtractor={(_, index) => String(index)}
          renderItem={({ item }) => <Block block={item} />}
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: insets.bottom + spacing.xl,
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
                    { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <View style={[styles.pickerIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
                    <Ionicons name="book" size={18} color={p.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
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
                    <Ionicons name="swap-horizontal" size={16} color={p.text} />
                  </View>
                </Pressable>
              ) : null}
              {covered ? (
                <View style={[styles.covers, { backgroundColor: `${p.accent}14` }]}>
                  <Ionicons name="layers-outline" size={14} color={p.accent} />
                  <T variant="caption" style={{ fontFamily: fonts.semibold }}>
                    {t('tafsirCovers')} {covered[0]} – {covered[covered.length - 1]}
                  </T>
                </View>
              ) : null}
              {source && blocks.length ? (
                <Explain key={`${source.id}:${surah}:${ayah}:${language}`} source={source.id} surah={surah} ayah={ayah} />
              ) : null}
            </View>
          }
          ListEmptyComponent={
            failed ? (
              <Pressable
                onPress={() => (source ? tafsir.refetch() : sources.refetch())}
                accessibilityRole="button"
                style={[styles.picker, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}
              >
                <Ionicons name="cloud-offline-outline" size={18} color={p.accent} />
                <T variant="caption" accessibilityRole="alert" style={{ flex: 1 }}>
                  {t(failure(failed))}
                </T>
                <Ionicons name="refresh" size={16} color={p.textSecondary} />
              </Pressable>
            ) : tafsir.data ? (
              <T secondary>{t('tafsirNone')}</T>
            ) : (
              <Loading />
            )
          }
          ListFooterComponent={
            <View style={{ gap: spacing.md, paddingTop: spacing.md }}>
              {source && blocks.length ? (
                <View style={{ alignItems: 'center', gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  pickerIcon: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  swap: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  covers: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  rule: { width: 48, height: 1 },
  diamond: { width: 6, height: 6, transform: [{ rotate: '45deg' }] },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  source: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tabs: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { track } from '../../src/analytics/service';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, dueHifz, hifzKey, localDay, type HifzRating } from '@noor/quran-content';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../../src/i18n';
import { useQuran } from '../../src/quran';
import { HIFZ_REPEATS, useAyahPlayer } from '../../src/ayah-player';
import { naturalBreak } from '../../src/ads/service';
import { useRecitation } from '../../src/recitation';
import { useStore, useT } from '../../src/store';
import { useTranslation } from '../../src/translations';
import { Button, Card, IconButton, Loading, Message, ProgressBar, T, TextError, usePalette } from '../../src/ui';

const RATINGS: [HifzRating, StringKey][] = [
  ['again', 'hifzForgot'],
  ['hard', 'hifzHard'],
  ['good', 'hifzGood'],
];

export default function HifzSession() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const quran = useQuran();
  const translation = useTranslation();
  const rate = useStore((s) => s.rateHifz);
  const reciter = useStore((s) => s.reciter);
  // Taken once: rating changes due dates and must not reshuffle the session.
  const [queue, setQueue] = useState(() => dueHifz(useStore.getState().hifz, localDay(new Date())));
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<boolean | null>(null);
  const current = queue[index];
  const recitation = useRecitation(current?.surah ?? 1);
  const ayahPlayer = useAyahPlayer(current?.surah ?? 1, current?.ayah ?? 1);
  const [choosingVoice, setChoosingVoice] = useState(false);
  const stopSurah = recitation.stop;
  const stopAyah = ayahPlayer.stop;
  const stop = useCallback(() => {
    stopSurah();
    stopAyah();
  }, [stopSurah, stopAyah]);
  useEffect(() => stop(), [index, stop]);
  // The end of a review is a natural break: audio has stopped and the reader has just finished something.
  const finished = queue.length > 0 && index >= queue.length;
  useEffect(() => {
    if (!finished) return;
    track('hifz_review_completed', { ayahs: queue.length });
    naturalBreak();
  }, [finished]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  const header = (
    <View style={styles.header}>
      <IconButton icon="close" label={t('back')} onPress={back} />
      <View style={{ flex: 1, gap: 6 }}>
        <ProgressBar value={queue.length ? index / queue.length : 1} />
        <T variant="caption" secondary style={{ textAlign: 'center' }}>
          {Math.min(index + 1, queue.length)} / {queue.length}
        </T>
      </View>
      <View style={{ width: 44 }} />
    </View>
  );

  if (!current) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: p.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + spacing.md,
        }}
      >
        <Message title={queue.length ? t('hifzDone') : t('hifzNothingDue')} body={queue.length ? t('hifzDoneBody') : undefined} />
        <View style={{ paddingHorizontal: spacing.md }}>
          <Button label={t('back')} onPress={back} />
        </View>
      </View>
    );
  }

  const { surah, ayah } = current;
  const isNew = !useStore.getState().hifz[hifzKey(surah, ayah)]?.reviewed;
  // A new ayah starts visible, to be learnt; a reviewed one starts hidden, to be recalled.
  const visible = shown ?? isNew;
  const verses = quran.data.verses[surah - 1]!;
  const meaning = translation.verses?.[surah - 1]?.[ayah - 1]?.text;
  const latin = translation.entry && ['en', 'fr', 'es', 'pt', 'de', 'tr', 'id', 'sw', 'ha'].includes(translation.entry.language);
  const align = translation.entry?.direction === 'rtl' ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : null;
  const listening = ayahPlayer.active || recitation.playing || recitation.loading;
  const loadingAudio = ayahPlayer.loading || recitation.loading;
  // Ayah files first; a server without them falls back to the chosen surah recitation and its timings.
  const listen = async () => {
    if (listening) return stop();
    if (await ayahPlayer.play()) return;
    if (reciter) void recitation.play(ayah, true);
    else router.push('/reciters');
  };
  const cycleRepeat = () => {
    const next = HIFZ_REPEATS[(HIFZ_REPEATS.indexOf(ayahPlayer.times) + 1) % HIFZ_REPEATS.length]!;
    useStore.getState().update({ hifzRepeat: next });
  };
  // With a voice picker below, the voice is named there; otherwise it is named here.
  const voiceName =
    ayahPlayer.active || !recitation.loaded ? (ayahPlayer.voices.length > 1 ? null : ayahPlayer.voice?.name) : reciter?.name;

  const answer = (rating: HifzRating) => {
    rate(surah, ayah, rating);
    // A forgotten ayah comes round again before the session ends.
    if (rating === 'again') setQueue([...queue, current]);
    setIndex(index + 1);
    setShown(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      {header}
      <ScrollView key={index} contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}>
        <T variant="label" style={{ textAlign: 'center' }}>
          {quran.data.surahs[surah - 1]!.nameSimple} {surah}:{ayah}
        </T>
        <T variant="caption" secondary style={{ textAlign: 'center' }}>
          {t(isNew ? 'hifzNew' : 'hifzRecall')}
        </T>
        {ayah > 1 ? (
          <View style={{ gap: 4 }}>
            <T variant="caption" secondary>
              {t('hifzAfter')} {surah}:{ayah - 1}
            </T>
            {/* Never truncated: Quran text is shown whole or not at all. */}
            <T secondary style={styles.previous}>
              {verses[ayah - 2]}
            </T>
          </View>
        ) : null}

        <Card style={{ gap: spacing.md, minHeight: 160, justifyContent: 'center' }}>
          {visible ? (
            <>
              {/* Rendered exactly as stored in the verified file. */}
              <T
                variant="arabic"
                style={{
                  fontFamily: QURAN_FONT.family,
                  writingDirection: 'rtl',
                  textAlign: 'right',
                }}
              >
                {verses[ayah - 1]}
              </T>
              {meaning ? <T style={[align, latin ? null : { fontFamily: undefined }]}>{meaning}</T> : null}
            </>
          ) : (
            <Ionicons name="eye-off-outline" size={36} color={p.textSecondary} style={{ alignSelf: 'center' }} />
          )}
        </Card>

        <View style={[styles.listenCard, { backgroundColor: p.surface, borderColor: listening ? p.accent : p.border }]}>
          <View style={styles.listenRow}>
            <Pressable
              onPress={() => void listen()}
              accessibilityRole="button"
              accessibilityLabel={t(listening ? 'hifzStop' : 'hifzListen')}
              style={[styles.playButton, { backgroundColor: listening ? p.accent : p.primary }]}
            >
              {loadingAudio ? (
                <ActivityIndicator color={listening ? '#1A1307' : p.onPrimary} />
              ) : (
                <Ionicons
                  name={listening ? 'stop' : 'play'}
                  size={22}
                  color={listening ? '#1A1307' : p.onPrimary}
                  style={listening ? undefined : { marginLeft: 3 }}
                />
              )}
            </Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="label">{t(listening ? 'hifzPlaying' : 'hifzListen')}</T>
              <T variant="caption" secondary numberOfLines={1}>
                {voiceName ? `${voiceName} · ` : ''}
                {ayahPlayer.active || !recitation.loaded ? t('ayahAudio') : 'Quran Foundation'}
              </T>
            </View>
            <Pressable
              onPress={cycleRepeat}
              accessibilityRole="button"
              accessibilityLabel={`${t('hifzRepeatCount')} ${ayahPlayer.times || t('hifzLoopForever')}`}
              style={[styles.chip, { backgroundColor: `${p.accent}1A` }]}
            >
              <Ionicons name="repeat" size={15} color={p.accent} />
              <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                ×{ayahPlayer.times || t('hifzLoopForever')}
              </T>
            </Pressable>
          </View>
          {ayahPlayer.active && ayahPlayer.times > 1 && ayahPlayer.times <= 10 ? (
            <View style={styles.dots} accessibilityLabel={`${ayahPlayer.played} / ${ayahPlayer.times}`}>
              {Array.from({ length: ayahPlayer.times }, (_, i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    { backgroundColor: i < ayahPlayer.played ? p.accent : i === ayahPlayer.played ? `${p.accent}66` : p.surfaceMuted },
                  ]}
                />
              ))}
            </View>
          ) : ayahPlayer.active && ayahPlayer.times === 0 && ayahPlayer.played > 0 ? (
            <T variant="caption" secondary style={{ textAlign: 'center' }}>
              ×{ayahPlayer.played}
            </T>
          ) : null}
          {ayahPlayer.voices.length > 1 ? (
            <>
              <Pressable
                onPress={() => setChoosingVoice(!choosingVoice)}
                accessibilityRole="button"
                accessibilityState={{ expanded: choosingVoice }}
                style={[styles.voice, { borderTopColor: p.border }]}
              >
                <Ionicons name="mic-outline" size={16} color={p.textSecondary} />
                <T variant="caption" secondary style={{ flex: 1 }}>
                  {t('hifzReciter')}
                </T>
                <T variant="caption" style={{ fontFamily: fonts.semibold }} numberOfLines={1}>
                  {ayahPlayer.voice?.name}
                </T>
                <Ionicons name={choosingVoice ? 'chevron-up' : 'chevron-down'} size={14} color={p.textSecondary} />
              </Pressable>
              {choosingVoice
                ? ayahPlayer.voices.map((v) => {
                    const on = v.id === ayahPlayer.voice?.id;
                    return (
                      <Pressable
                        key={v.id}
                        onPress={() => {
                          useStore.getState().update({ hifzVoice: { id: v.id, name: v.name } });
                          setChoosingVoice(false);
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        style={[styles.voiceOption, on && { backgroundColor: `${p.accent}14` }]}
                      >
                        <T variant="caption" style={{ flex: 1, fontFamily: on ? fonts.semibold : undefined }}>
                          {v.name}
                          {v.style ? ` · ${v.style}` : ''}
                        </T>
                        {on ? <Ionicons name="checkmark" size={16} color={p.accent} /> : null}
                      </Pressable>
                    );
                  })
                : null}
            </>
          ) : null}
        </View>
        {recitation.failure ? (
          <T variant="caption" color={p.accent} accessibilityRole="alert" style={{ textAlign: 'center' }}>
            {t(
              recitation.failure === 'not_configured'
                ? 'audioNotConfigured'
                : recitation.failure === 'unavailable'
                  ? 'audioUnavailable'
                  : 'audioFailed',
            )}
          </T>
        ) : recitation.loaded && !recitation.timed && !recitation.loading ? (
          <T variant="caption" secondary style={{ textAlign: 'center' }}>
            {t('noTimings')}
          </T>
        ) : null}
      </ScrollView>

      <View
        style={{
          padding: spacing.md,
          paddingBottom: insets.bottom + spacing.sm,
          gap: spacing.sm,
        }}
      >
        {visible ? <Button quiet label={t('hifzHide')} onPress={() => setShown(false)} /> : null}
        {/* Recall can only be judged against the text. */}
        {visible ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {RATINGS.map(([rating, label]) => (
              <Pressable
                key={rating}
                onPress={() => answer(rating)}
                accessibilityRole="button"
                style={[
                  styles.rating,
                  {
                    backgroundColor: rating === 'good' ? p.primary : p.surface,
                    borderColor: p.border,
                  },
                ]}
              >
                <T variant="label" color={rating === 'good' ? p.onPrimary : p.text}>
                  {t(label)}
                </T>
              </Pressable>
            ))}
          </View>
        ) : (
          <Button tone="gold" label={t('hifzShow')} onPress={() => setShown(true)} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  previous: {
    fontFamily: QURAN_FONT.family,
    fontSize: 20,
    lineHeight: 42,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  listenCard: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  listenRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  playButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.pill },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  voiceOption: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 10, borderRadius: radius.sm },
  rating: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});

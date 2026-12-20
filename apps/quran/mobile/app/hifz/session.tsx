import { Icon3D } from '../../src/icon-3d';
import { JourneyPage, withJourneyTheme } from '../../src/journey-ui';
import { useDirection } from '../../src/kit';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { QURAN_FONT, dueHifz, hifzKey, localDay, type HifzRating } from '@noor/quran-content';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HIFZ_REPEATS, useAyahPlayer } from '../../src/ayah-player';
import { track } from '../../src/analytics/service';
import type { StringKey } from '../../src/i18n';
import { naturalBreak } from '../../src/ads/service';
import { useQuran } from '../../src/quran';
import { useRecitation } from '../../src/recitation';
import { useStore, useT } from '../../src/store';
import { useTranslation } from '../../src/translations';
import {
  Loading,
  ProgressBar,
  StarBadge,
  T,
  TextError,
  goldBackground,
  softShadow,
  usePalette,
} from '../../src/ui';

const RATINGS: [HifzRating, StringKey][] = [
  ['again', 'hifzForgot'],
  ['hard', 'hifzHard'],
  ['good', 'hifzGood'],
];

export default withJourneyTheme(HifzSession);

function HifzSession() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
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
  }, [finished, queue.length]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));
  const direction = { flexDirection: row };
  const textAlign = { textAlign: align };

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  if (!current) {
    return (
      <JourneyPage
        illustration="school"
        eyebrow={t('hifzSubtitle')}
        title={t('hifz')}
        fallback="/learn"
        onBack={back}
      >
        <View
          style={[
            styles.doneCard,
            { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: 24,
                backgroundImage: `radial-gradient(circle at 50% 0%, ${p.accent}1F 0%, ${p.accent}00 60%)`,
              },
            ]}
          />
          <View style={[styles.doneIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
            <Icon3D icon="school" size={62} color={p.accent} />
          </View>
          <T variant="headline" color={p.primary} style={{ textAlign: 'center' }}>
            {t(queue.length ? 'hifzDone' : 'hifzNothingDue')}
          </T>
          {queue.length ? (
            <T secondary style={{ textAlign: 'center', lineHeight: 23 }}>
              {t('hifzDoneBody')}
            </T>
          ) : null}
          <Pressable
            onPress={back}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.doneButton,
              direction,
              { backgroundColor: p.primary, boxShadow: softShadow(p) },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name={rtl ? 'arrow-forward' : 'arrow-back'} size={18} color={p.onPrimary} />
            <T variant="label" color={p.onPrimary}>
              {t('back')}
            </T>
          </Pressable>
        </View>
      </JourneyPage>
    );
  }

  const { surah, ayah } = current;
  const surahInfo = quran.data.surahs[surah - 1]!;
  const surahName = rtl ? surahInfo.nameArabic : surahInfo.nameSimple;
  const isNew = !useStore.getState().hifz[hifzKey(surah, ayah)]?.reviewed;
  // A new ayah starts visible, to be learnt; a reviewed one starts hidden, to be recalled.
  const visible = shown ?? isNew;
  const verses = quran.data.verses[surah - 1]!;
  const meaning = translation.verses?.[surah - 1]?.[ayah - 1]?.text;
  const latin =
    translation.entry && ['en', 'fr', 'es', 'pt', 'de', 'tr', 'id', 'sw', 'ha'].includes(translation.entry.language);
  const alignStyle =
    translation.entry?.direction === 'rtl' ? ({ writingDirection: 'rtl', textAlign: 'right' } as const) : null;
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
    ayahPlayer.active || !recitation.loaded
      ? ayahPlayer.voices.length > 1
        ? null
        : ayahPlayer.voice?.name
      : reciter?.name;

  const answer = (rating: HifzRating) => {
    rate(surah, ayah, rating);
    // A forgotten ayah comes round again before the session ends.
    if (rating === 'again') setQueue([...queue, current]);
    setIndex(index + 1);
    setShown(null);
  };

  return (
    <JourneyPage
      illustration="school"
      eyebrow={`${t('hifz')} · ${surah}:${ayah}`}
      title={surahName}
      fallback="/learn"
      onBack={back}
      scroll={false}
    >
      <View style={{ gap: 8 }}>
        <View style={[direction, { alignItems: 'center', justifyContent: 'space-between', gap: 8 }]}>
          <View style={[direction, { alignItems: 'center', gap: 6, flex: 1 }]}>
            <View style={[styles.statusDot, { backgroundColor: p.accent }]} />
            <T
              variant="caption"
              color={p.accent}
              style={[styles.statusText, textAlign, { flex: 1 }]}
              numberOfLines={2}
            >
              {t(isNew ? 'hifzNew' : 'hifzRecall')}
            </T>
          </View>
          <View style={[direction, styles.counterPill, { backgroundColor: p.surface, borderColor: p.border }]}>
            <T
              variant="caption"
              color={p.primary}
              style={{ fontFamily: fonts.extrabold, fontVariant: ['tabular-nums'] }}
            >
              {Math.min(index + 1, queue.length)} / {queue.length}
            </T>
          </View>
        </View>
        <ProgressBar value={queue.length ? index / queue.length : 1} height={7} />
      </View>

      <ScrollView
        key={index}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingBottom: 8 }}
      >
        {ayah > 1 ? (
          <View
            style={[
              styles.previousCard,
              { backgroundColor: p.surfaceMuted, borderColor: p.border },
            ]}
          >
            <View style={[direction, { alignItems: 'center', gap: 6 }]}>
              <Ionicons name="return-up-back" size={14} color={p.accent} />
              <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                {t('hifzAfter')} {surah}:{ayah - 1}
              </T>
            </View>
            {/* Never truncated: Quran text is shown whole or not at all. */}
            <T secondary style={styles.previous}>
              {verses[ayah - 2]}
            </T>
          </View>
        ) : null}

        <View
          style={[
            styles.ayahCard,
            { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) },
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: 24,
                backgroundImage: `radial-gradient(circle at 100% 0%, ${p.accent}20 0%, ${p.accent}00 56%)`,
              },
            ]}
          />
          <View style={[direction, styles.ayahHead]}>
            <StarBadge label={ayah} size={40} />
            <View style={{ flex: 1, gap: 1 }}>
              <T variant="label" color={p.primary} numberOfLines={1} style={textAlign}>
                {surahInfo.nameSimple}
              </T>
              <T variant="caption" secondary style={[textAlign, { fontVariant: ['tabular-nums'] }]}>
                {surah}:{ayah}
              </T>
            </View>
            <T style={styles.arabicSurahName} numberOfLines={1}>
              {surahInfo.nameArabic}
            </T>
          </View>
          <View style={[direction, styles.ruleRow]}>
            <View style={[styles.ruleLine, { backgroundColor: `${p.accent}55` }]} />
            <View style={[styles.ruleDiamond, { backgroundColor: p.accent }]} />
            <View style={[styles.ruleLine, { backgroundColor: `${p.accent}55` }]} />
          </View>
          {visible ? (
            <>
              {/* Rendered exactly as stored in the verified file. */}
              <T style={[styles.ayahText, { color: p.text }]}>{verses[ayah - 1]}</T>
              {meaning ? (
                <>
                  <View style={[styles.meaningDivider, { backgroundColor: p.border }]} />
                  <T style={[styles.meaning, alignStyle, latin ? null : { fontFamily: undefined }]}>
                    {meaning}
                  </T>
                </>
              ) : null}
            </>
          ) : (
            <View
              style={[
                styles.hidden,
                { backgroundColor: p.surfaceMuted, borderColor: p.border },
              ]}
            >
              <View
                style={[
                  styles.hiddenIcon,
                  { backgroundColor: `${p.accent}1A`, borderColor: `${p.accent}40` },
                ]}
              >
                <Ionicons name="eye-off-outline" size={34} color={p.accent} />
              </View>
              {isNew ? (
                <T variant="caption" secondary style={{ textAlign: 'center' }}>
                  {t('hifzRecall')}
                </T>
              ) : null}
            </View>
          )}
        </View>

        <View
          style={[
            styles.listenCard,
            {
              backgroundColor: p.surface,
              borderColor: listening ? p.accent : p.border,
              boxShadow: softShadow(p),
            },
          ]}
        >
          <View style={[direction, { alignItems: 'center', gap: 12 }]}>
            <Pressable
              onPress={() => void listen()}
              accessibilityRole="button"
              accessibilityLabel={t(listening ? 'hifzStop' : 'hifzListen')}
              style={({ pressed }) => [
                styles.playButton,
                {
                  backgroundColor: listening ? p.accent : p.primary,
                  boxShadow: softShadow(p),
                },
                pressed && styles.pressed,
              ]}
            >
              {loadingAudio ? (
                <ActivityIndicator color={listening ? '#1A1307' : p.onPrimary} />
              ) : (
                <Ionicons
                  name={listening ? 'stop' : 'play'}
                  size={21}
                  color={listening ? '#1A1307' : p.onPrimary}
                  style={listening ? undefined : { marginLeft: 3 }}
                />
              )}
            </Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="label" color={p.primary} style={[textAlign, { fontSize: 14.5 }]}>
                {t(listening ? 'hifzPlaying' : 'hifzListen')}
              </T>
              <T variant="caption" secondary numberOfLines={1} style={textAlign}>
                {voiceName ? `${voiceName} · ` : ''}
                {ayahPlayer.active || !recitation.loaded ? t('ayahAudio') : 'Quran Foundation'}
              </T>
            </View>
            <Pressable
              onPress={cycleRepeat}
              accessibilityRole="button"
              accessibilityLabel={`${t('hifzRepeatCount')} ${ayahPlayer.times || t('hifzLoopForever')}`}
              style={({ pressed }) => [
                styles.repeatChip,
                direction,
                { backgroundColor: `${p.accent}1A`, borderColor: `${p.accent}44` },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="repeat" size={14} color={p.accent} />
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
                    {
                      backgroundColor:
                        i < ayahPlayer.played
                          ? p.accent
                          : i === ayahPlayer.played
                            ? `${p.accent}66`
                            : p.surfaceMuted,
                    },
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
                style={[styles.voice, direction, { borderTopColor: p.border }]}
              >
                <Ionicons name="mic-outline" size={16} color={p.textSecondary} />
                <T variant="caption" secondary style={[textAlign, { flex: 1 }]}>
                  {t('hifzReciter')}
                </T>
                <T variant="caption" style={{ fontFamily: fonts.semibold }} numberOfLines={1}>
                  {ayahPlayer.voice?.name}
                </T>
                <Ionicons
                  name={choosingVoice ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={p.textSecondary}
                />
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
                        style={[
                          styles.voiceOption,
                          direction,
                          on && { backgroundColor: `${p.accent}14`, borderColor: `${p.accent}44` },
                        ]}
                      >
                        <T
                          variant="caption"
                          style={[textAlign, { flex: 1, fontFamily: on ? fonts.semibold : undefined }]}
                        >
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

      <View style={[styles.footer, { borderTopColor: p.border, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        {visible ? (
          <>
            <Pressable
              onPress={() => setShown(false)}
              accessibilityRole="button"
              style={[styles.hideButton, direction, { backgroundColor: p.surfaceMuted }]}
            >
              <Ionicons name="eye-off-outline" size={15} color={p.textSecondary} />
              <T variant="caption" secondary style={{ fontFamily: fonts.bold }}>
                {t('hifzHide')}
              </T>
            </Pressable>
            {/* Recall can only be judged against the text. */}
            <View style={[direction, { gap: 8 }]}>
              {RATINGS.map(([rating, label]) => (
                <Pressable
                  key={rating}
                  onPress={() => answer(rating)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.rating,
                    {
                      backgroundColor: rating === 'good' ? p.primary : p.surface,
                      borderColor: rating === 'good' ? p.primary : p.border,
                      boxShadow: rating === 'good' ? softShadow(p) : undefined,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <T variant="label" color={rating === 'good' ? p.onPrimary : p.text} style={{ fontSize: 14.5 }}>
                    {t(label)}
                  </T>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <Pressable
            onPress={() => setShown(true)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.showButton,
              direction,
              { backgroundImage: goldBackground, boxShadow: '0px 5px 16px rgba(93,58,14,0.22)' },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="eye-outline" size={19} color="#1A1307" />
            <T variant="label" color="#1A1307">
              {t('hifzShow')}
            </T>
          </Pressable>
        )}
      </View>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  doneCard: { alignItems: 'center', gap: 14, borderRadius: 24, borderWidth: 1, padding: 22, overflow: 'hidden' },
  doneIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButton: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 24,
    marginTop: 2,
  },
  statusDot: { width: 6, height: 6, transform: [{ rotate: '45deg' }] },
  statusText: { fontSize: 12.5, lineHeight: 17 },
  counterPill: {
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  previousCard: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 4 },
  previous: {
    fontFamily: QURAN_FONT.family,
    fontSize: 20,
    lineHeight: 44,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  ayahCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
  },
  ayahHead: { alignItems: 'center', gap: 10 },
  arabicSurahName: {
    fontFamily: QURAN_FONT.family,
    fontSize: 24,
    lineHeight: 42,
    color: '#946324',
    flexShrink: 1,
  },
  ruleRow: { alignItems: 'center', gap: 8, paddingVertical: 1 },
  ruleLine: { flex: 1, height: 1 },
  ruleDiamond: { width: 5, height: 5, transform: [{ rotate: '45deg' }] },
  ayahText: {
    fontFamily: QURAN_FONT.family,
    fontSize: 29,
    lineHeight: 64,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  meaningDivider: { height: StyleSheet.hairlineWidth },
  meaning: { fontSize: 15, lineHeight: 24 },
  hidden: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 26,
    paddingHorizontal: 16,
    minHeight: 150,
  },
  hiddenIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenCard: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 10 },
  playButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatChip: {
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  voice: {
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  voiceOption: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 8 },
  hideButton: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
  },
  rating: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    borderRadius: 25,
    borderWidth: 1,
  },
  showButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: 26,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.975 }] },
});

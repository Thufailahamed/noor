import { withJourneyTheme, JourneyPage } from '../../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { ADHKAR_CATEGORIES, adhkarIn, type AdhkarCategory, type Dhikr } from '@noor/lifestyle';
import { QURAN_FONT, localDay } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { DARK_INK, Note, useDirection } from '../../../src/kit';
import { countKey, useNow } from '../../../src/life';
import { useQuran } from '../../../src/quran';
import { useStore, useT } from '../../../src/store';
import { useDuaMeaning } from '../../../src/dua-ui';
import {
  Button,
  Message,
  Pattern,
  T,
  goldBackground,
  heroBackground,
  softShadow,
  usePalette,
  type IconName,
} from '../../../src/ui';

export default withJourneyTheme(AdhkarCategoryScreen);

function AdhkarCategoryScreen() {
  const { category } = useLocalSearchParams<{ category: string }>();
  const t = useT();
  const info = ADHKAR_CATEGORIES.find((c) => c.id === category);
  const language = useStore((s) => s.language);
  const counts = useStore((s) => s.adhkarCounts);
  const resetAdhkar = useStore((s) => s.resetAdhkar);
  const today = localDay(useNow(60_000));

  if (!info) {
    return (
      <JourneyPage illustration="hand-left" title={t('adhkar')} fallback="/life/adhkar">
        <Message title={t('adhkar')} body={t('reflectionAyahInvalid')} />
      </JourneyPage>
    );
  }
  const items = adhkarIn(info.id as AdhkarCategory);
  const current = counts.day === today ? counts.counts : {};
  const done = items.filter((d) => (current[countKey(info.id, d.id)] ?? 0) >= d.count).length;
  const ratio = done / Math.max(1, items.length);

  return (
    <JourneyPage
      illustration="hand-left"
      eyebrow={fill(t('adhkarDoneToday'), { n: done, total: items.length })}
      title={info[language]}
      fallback="/life/adhkar"
      trailing={
        done > 0 ? (
          <Button
            quiet
            label={t('adhkarReset')}
            onPress={() => resetAdhkar(items.map((d) => countKey(info.id, d.id)))}
          />
        ) : undefined
      }
    >
      <CategoryHero icon={info.icon as IconName} done={done} total={items.length} ratio={ratio} />
      {items.map((d, i) => (
        <DhikrCard
          key={d.id}
          index={i + 1}
          dhikr={d}
          keyId={countKey(info.id, d.id)}
          value={current[countKey(info.id, d.id)] ?? 0}
        />
      ))}
      <Note icon="shield-checkmark-outline">{t('adhkarReview')}</Note>
    </JourneyPage>
  );
}

/** Today's progress through this category, as a ring of the hero cards elsewhere. */
function CategoryHero({
  icon,
  done,
  total,
  ratio,
}: {
  icon: IconName;
  done: number;
  total: number;
  ratio: number;
}) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const left = total - done;
  return (
    <View
      style={[styles.hero, { backgroundImage: heroBackground(p), boxShadow: softShadow(p), flexDirection: row }]}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Pattern rows={3} cols={8} />
      </View>
      <View style={[styles.medal, { backgroundImage: goldBackground }]}>
        <Ionicons name={left === 0 ? 'checkmark' : icon} size={24} color={DARK_INK} />
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ flexDirection: row, justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T variant="title" color={p.onHero} style={{ fontVariant: ['tabular-nums'] }}>
            {done} / {total}
          </T>
          <T variant="caption" color={p.onHeroSecondary} style={{ textAlign: align }}>
            {left === 0 ? t('adhkarComplete') : fill(t('adhkarLeft'), { n: left })}
          </T>
        </View>
        <View style={styles.heroTrack}>
          <View style={[styles.heroFill, { width: `${ratio * 100}%`, backgroundImage: goldBackground }]} />
        </View>
        <T variant="caption" color={p.onHeroSecondary} style={{ fontSize: 12, textAlign: align }}>
          {t('adhkarTap')}
        </T>
      </View>
    </View>
  );
}

function DhikrCard({ index, dhikr, keyId, value }: { index: number; dhikr: Dhikr; keyId: string; value: number }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const language = useStore((s) => s.language);
  const countDhikr = useStore((s) => s.countDhikr);
  const quran = useQuran();
  const { meaningOf, direction, translation, picked } = useDuaMeaning();
  // Arabic readers see no English; a chosen translation edition shows in either interface language.
  const showMeaning = language === 'en' || picked !== '' || translation.entry !== null;
  const complete = value >= dhikr.count;

  // A finished dhikr stays finished; the header's Reset starts the list again.
  const tap = () => (complete ? undefined : countDhikr(keyId, value + 1));

  const quranic = dhikr.quran?.map((range) => ({
    range,
    name: quran.data?.surahs[range.surah - 1]?.nameSimple ?? `${range.surah}`,
    verses: Array.from({ length: range.to - range.from + 1 }, (_, i) => {
      const ayah = range.from + i;
      return {
        ayah,
        arabic: quran.data?.verses[range.surah - 1]?.[ayah - 1],
        meaning: translation.verses?.[range.surah - 1]?.[ayah - 1]?.text,
      };
    }),
  }));

  return (
    <Pressable
      onPress={tap}
      accessibilityRole="button"
      accessibilityLabel={`${t('adhkarTap')}, ${value} / ${dhikr.count}`}
      accessibilityState={{ checked: complete }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: p.surface,
          borderColor: complete ? p.accent : p.border,
          boxShadow: softShadow(p),
        },
        pressed && { transform: [{ scale: 0.99 }], opacity: 0.92 },
      ]}
    >
      <View style={{ flexDirection: row, alignItems: 'center', gap: 10 }}>
        <View
          style={[
            styles.index,
            complete
              ? { backgroundImage: goldBackground }
              : { backgroundColor: p.surfaceMuted, borderColor: p.border, borderWidth: 1 },
          ]}
        >
          {complete ? (
            <Ionicons name="checkmark" size={14} color={DARK_INK} />
          ) : (
            <T variant="caption" style={{ fontFamily: fonts.bold, fontSize: 12 }}>
              {index}
            </T>
          )}
        </View>
        <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: p.border }} />
        {dhikr.count > 1 ? (
          <View style={[styles.times, { borderColor: `${p.accent}55` }]}>
            <Ionicons name="repeat" size={12} color={p.accent} />
            <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, fontSize: 12 }}>
              {fill(t('adhkarTimes'), { n: dhikr.count })}
            </T>
          </View>
        ) : null}
      </View>
      {quranic ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: 6 }}>
            <Ionicons name="book-outline" size={14} color={p.accent} />
            <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
              {t('adhkarFromQuran')}
            </T>
          </View>
          {quranic.map(({ range, name, verses }) => (
            <View key={`${range.surah}:${range.from}`} style={{ gap: 6 }}>
              <T variant="label" style={{ textAlign: align }}>
                {name} {range.surah}:{range.from}
                {range.to > range.from ? `–${range.to}` : ''}
              </T>
              {verses.map((v) =>
                v.arabic ? (
                  <T
                    key={v.ayah}
                    style={{
                      fontFamily: QURAN_FONT.family,
                      fontSize: 22,
                      lineHeight: 46,
                      textAlign: 'right',
                      writingDirection: 'rtl',
                      color: p.text,
                    }}
                  >
                    {v.arabic} ﴿{v.ayah.toLocaleString('ar-EG')}﴾
                  </T>
                ) : null,
              )}
              {translation.verses ? (
                <T
                  variant="caption"
                  secondary
                  style={{
                    textAlign: translation.entry?.direction === 'rtl' ? 'right' : 'left',
                    writingDirection: translation.entry?.direction,
                  }}
                >
                  {verses
                    .map((v) => v.meaning)
                    .filter(Boolean)
                    .join(' ')}
                </T>
              ) : null}
            </View>
          ))}
          <Pressable
            onPress={() => router.push(`/surah/${dhikr.quran![0]!.surah}?ayah=${dhikr.quran![0]!.from}`)}
            accessibilityRole="link"
            hitSlop={6}
          >
            <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, textAlign: align }}>
              {t('reflectionOpenAyah')}
            </T>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {dhikr.arabic ? (
            <View style={[styles.arabic, { backgroundColor: p.surfaceMuted }]}>
              <T
                style={{
                  fontSize: 22,
                  lineHeight: 44,
                  textAlign: 'right',
                  writingDirection: 'rtl',
                  color: p.text,
                }}
              >
                {dhikr.arabic}
              </T>
            </View>
          ) : null}
          {dhikr.transliteration && language === 'en' ? (
            <T
              variant="caption"
              color={p.accent}
              style={{ fontStyle: 'italic', textAlign: align, fontSize: 14, lineHeight: 21 }}
            >
              {dhikr.transliteration}
            </T>
          ) : null}
          {dhikr.meaning && showMeaning ? (
            <T
              variant="body"
              style={{ textAlign: align, writingDirection: direction, fontSize: 15, lineHeight: 23 }}
            >
              {meaningOf(dhikr)}
            </T>
          ) : null}
        </View>
      )}
      {dhikr.virtue ? (
        <View
          style={[
            styles.virtue,
            { backgroundColor: `${p.primary}0F`, borderColor: `${p.primary}26`, flexDirection: row },
          ]}
        >
          <Ionicons name="sparkles-outline" size={14} color={p.primary} style={{ marginTop: 2 }} />
          <T variant="caption" color={p.primary} style={{ flex: 1, textAlign: align }}>
            {dhikr.virtue[language]}
          </T>
        </View>
      ) : null}
      <View
        style={{
          flexDirection: row,
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        <View style={{ flex: 1, gap: 6 }}>
          {dhikr.count > 1 ? (
            <View style={[styles.track, { backgroundColor: p.surfaceMuted }]}>
              <View
                style={[
                  styles.trackFill,
                  { width: `${Math.min(1, value / dhikr.count) * 100}%`, backgroundImage: goldBackground },
                ]}
              />
            </View>
          ) : null}
          <T variant="caption" secondary style={{ fontSize: 11, textAlign: align }}>
            {dhikr.source}
          </T>
        </View>
        <View
          style={[styles.counter, complete ? { backgroundImage: goldBackground } : { backgroundColor: p.primary }]}
        >
          {!complete ? <Ionicons name="finger-print" size={15} color={p.onPrimary} /> : null}
          {complete ? <Ionicons name="checkmark" size={16} color={DARK_INK} /> : null}
          <T
            style={{
              fontFamily: fonts.extrabold,
              color: complete ? DARK_INK : p.onPrimary,
              fontVariant: ['tabular-nums'],
            }}
          >
            {complete ? t('adhkarComplete') : `${value} / ${dhikr.count}`}
          </T>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md + 2,
    gap: spacing.md,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md + 2,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  medal: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 8px 20px rgba(198, 156, 88, 0.45)',
  },
  heroTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  heroFill: { height: 6, borderRadius: 3 },
  index: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  times: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  arabic: { borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10 },
  virtue: { gap: 8, padding: 10, borderRadius: radius.md, borderWidth: 1 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  trackFill: { height: 4, borderRadius: 2 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
});

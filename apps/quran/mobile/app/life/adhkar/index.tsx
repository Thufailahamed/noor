import { withJourneyTheme, JourneyPage } from '../../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { track } from '../../../src/analytics/service';
import { fonts, radius, spacing } from '@noor/design-system';
import { ADHKAR_CATEGORIES, adhkarIn } from '@noor/lifestyle';
import { localDay } from '@noor/quran-content';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { DARK_INK, Note, useDirection } from '../../../src/kit';
import { countKey, useNow } from '../../../src/life';
import { useStore, useT } from '../../../src/store';
import {
  Pattern,
  T,
  goldBackground,
  heroBackground,
  softShadow,
  usePalette,
  type IconName,
} from '../../../src/ui';

export default withJourneyTheme(Adhkar);
function Adhkar() {
  useEffect(() => track('adhkar_opened'), []);
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const language = useStore((s) => s.language);
  const counts = useStore((s) => s.adhkarCounts);
  const now = useNow(60_000);
  const today = localDay(now);
  const hour = now.getHours();
  // Morning until Dhuhr-ish, evening from mid-afternoon: the time of day decides what comes first.
  const first = hour >= 4 && hour < 12 ? 'morning' : hour >= 15 ? 'evening' : null;

  const progress = ADHKAR_CATEGORIES.map((c) => {
    const items = adhkarIn(c.id);
    const done =
      counts.day === today ? items.filter((d) => (counts.counts[countKey(c.id, d.id)] ?? 0) >= d.count).length : 0;
    return { c, total: items.length, done };
  });
  const featured = progress.find((x) => x.c.id === first);
  const rest = progress.filter((x) => x !== featured);
  const allDone = progress.reduce((n, x) => n + x.done, 0);
  const allTotal = progress.reduce((n, x) => n + x.total, 0);

  return (
    <JourneyPage illustration="hand-left" eyebrow={t('adhkarSubtitle')} title={t('adhkar')} fallback="/life">
      {featured ? (
        <Pressable
          onPress={() => router.push(`/life/adhkar/${featured.c.id}`)}
          accessibilityRole="button"
          accessibilityLabel={featured.c[language]}
          style={({ pressed }) => [
            styles.hero,
            { backgroundImage: heroBackground(p), boxShadow: softShadow(p) },
            pressed && styles.pressed,
          ]}
        >
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Pattern rows={5} cols={8} />
          </View>
          <View style={[styles.heroGlow, { backgroundImage: goldBackground }]} />
          <View style={{ flexDirection: row, alignItems: 'center', gap: 14 }}>
            <View style={[styles.medal, { backgroundImage: goldBackground }]}>
              <Ionicons name={featured.c.icon as IconName} size={26} color={DARK_INK} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T
                variant="eyebrow"
                color={p.onHeroSecondary}
                style={{ textTransform: 'uppercase', textAlign: align }}
              >
                {t('adhkarNow')}
              </T>
              <T variant="headline" color={p.onHero} style={{ textAlign: align }}>
                {featured.c[language]}
              </T>
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: row, justifyContent: 'space-between' }}>
              <T variant="caption" color={p.onHeroSecondary}>
                {fill(t('adhkarDoneToday'), { n: featured.done, total: featured.total })}
              </T>
              <T
                variant="caption"
                color={p.onHero}
                style={{ fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}
              >
                {Math.round((featured.done / Math.max(1, featured.total)) * 100)}%
              </T>
            </View>
            <View style={styles.heroTrack}>
              <View
                style={[
                  styles.heroFill,
                  {
                    width: `${(featured.done / Math.max(1, featured.total)) * 100}%`,
                    backgroundImage: goldBackground,
                  },
                ]}
              />
            </View>
          </View>
          <View style={[styles.heroButton, { backgroundImage: goldBackground, flexDirection: row }]}>
            <T variant="label" color={DARK_INK}>
              {t(featured.done > 0 ? 'adhkarContinue' : 'adhkarBegin')}
            </T>
            <Ionicons name={row === 'row' ? 'arrow-forward' : 'arrow-back'} size={16} color={DARK_INK} />
          </View>
        </Pressable>
      ) : (
        <View
          style={[
            styles.summary,
            { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p), flexDirection: row },
          ]}
        >
          <View style={[styles.ring, { borderColor: `${p.accent}40` }]}>
            <T variant="label" style={{ fontVariant: ['tabular-nums'] }}>
              {allDone}
            </T>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <T variant="label" style={{ textAlign: align }}>
              {t('adhkarTodayAll')}
            </T>
            <View style={[styles.track, { backgroundColor: p.surfaceMuted }]}>
              <View
                style={[
                  styles.trackFill,
                  { width: `${(allDone / Math.max(1, allTotal)) * 100}%`, backgroundImage: goldBackground },
                ]}
              />
            </View>
            <T variant="caption" secondary style={{ textAlign: align, fontSize: 12 }}>
              {fill(t('adhkarDoneToday'), { n: allDone, total: allTotal })}
            </T>
          </View>
        </View>
      )}

      <View style={[styles.sectionHead, { flexDirection: row }]}>
        <T variant="title" style={{ fontSize: 17 }}>
          {t('adhkarAll')}
        </T>
        <View style={[styles.countPill, { backgroundColor: p.surfaceMuted }]}>
          <T variant="caption" style={{ fontFamily: fonts.bold, fontSize: 12 }}>
            {rest.length}
          </T>
        </View>
      </View>

      <View style={[styles.grid, { flexDirection: row }]}>
        {rest.map(({ c, total, done }) => {
          const finished = done > 0 && done >= total;
          const ratio = done / Math.max(1, total);
          return (
            <Pressable
              key={c.id}
              onPress={() => router.push(`/life/adhkar/${c.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${c[language]}, ${total === 1 ? t('adhkarCountOne') : fill(t('adhkarCount'), { n: total })}`}
              style={({ pressed }) => [
                styles.tile,
                {
                  backgroundColor: p.surface,
                  borderColor: finished ? `${p.accent}88` : p.border,
                  boxShadow: softShadow(p),
                },
                pressed && styles.pressed,
              ]}
            >
              <View style={{ flexDirection: row, alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <View
                  style={[
                    styles.icon,
                    done > 0
                      ? { backgroundImage: goldBackground }
                      : { backgroundColor: p.surfaceMuted, borderWidth: 1, borderColor: p.border },
                  ]}
                >
                  <Ionicons name={c.icon as IconName} size={20} color={done > 0 ? DARK_INK : p.primary} />
                </View>
                {finished ? (
                  <Ionicons name="checkmark-circle" size={20} color={p.accent} />
                ) : (
                  <T variant="caption" secondary style={{ fontSize: 12, fontVariant: ['tabular-nums'] }}>
                    {done > 0 ? `${done}/${total}` : ''}
                  </T>
                )}
              </View>
              <View style={{ flex: 1, justifyContent: 'flex-end', gap: 2 }}>
                <T variant="label" numberOfLines={2} style={{ textAlign: align }}>
                  {c[language]}
                </T>
                <T variant="caption" secondary style={{ textAlign: align, fontSize: 12 }}>
                  {total === 1 ? t('adhkarCountOne') : fill(t('adhkarCount'), { n: total })}
                </T>
              </View>
              <View style={[styles.track, { backgroundColor: p.surfaceMuted }]}>
                {ratio > 0 ? (
                  <View
                    style={[styles.trackFill, { width: `${ratio * 100}%`, backgroundImage: goldBackground }]}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/life/tasbih')}
        style={({ pressed }) => [
          styles.summary,
          { flexDirection: row, backgroundColor: p.surface, borderColor: p.border },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.icon, { backgroundColor: p.surfaceMuted }]}>
          <Ionicons name="ellipse-outline" size={20} color={p.primary} />
        </View>
        <T variant="label" style={{ flex: 1, textAlign: align }}>
          {t('tasbih')}
        </T>
        <Ionicons name={row === 'row' ? 'chevron-forward' : 'chevron-back'} size={17} color={p.primary} />
      </Pressable>
      <Note icon="shield-checkmark-outline">{t('adhkarReview')}</Note>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  hero: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, overflow: 'hidden' },
  heroGlow: {
    position: 'absolute',
    top: -90,
    right: -90,
    width: 200,
    height: 200,
    borderRadius: 100,
    opacity: 0.18,
  },
  medal: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 8px 20px rgba(198, 156, 88, 0.45)',
  },
  heroTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  heroFill: { height: 6, borderRadius: 3 },
  heroButton: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.pill,
  },
  summary: { alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1 },
  ring: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHead: { alignItems: 'center', gap: 8, paddingHorizontal: 2, paddingTop: 4 },
  countPill: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  grid: { flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    flexGrow: 1,
    gap: 10,
    padding: 14,
    minHeight: 136,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  trackFill: { height: 4, borderRadius: 2 },
});

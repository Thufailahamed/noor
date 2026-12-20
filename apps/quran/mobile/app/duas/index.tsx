import { Icon3D } from '../../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import {
  ADHKAR_CATEGORIES,
  DUA_COLLECTIONS,
  DUA_FEELINGS,
  ESSENTIAL_DUAS,
  adhkarIn,
  chapterById,
  chapterOfDua,
  collectionOfChapter,
  duaById,
  duaOfTheDay,
  type DuaArt,
} from '@noor/lifestyle';
import { localDay } from '@noor/quran-content';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { track } from '../../src/analytics/service';
import {
  withDuaTheme,
  DUA_CARD,
  DUA_CHIP,
  DUA_GREEN,
  DUA_LINE,
  DUA_MUTED,
  DuaScene,
  QuickLink,
  SectionHeader,
  duaTitle,
  duaStyles,
  openDuas,
  useReadToday,
  useDuaMeaning,
} from '../../src/dua-ui';
import { fill } from '../../src/i18n-life';
import { chapterPhoto, collectionPhoto } from '../../src/dua-photos';
import { Art3D } from '../../src/icon-3d';
import { Note } from '../../src/kit';
import { JourneyPage } from '../../src/journey-ui';
import { useStore, useT } from '../../src/store';
import { IconButton, T } from '../../src/ui';

// The remembrances someone returns to daily open the counting screens, which keep today's progress.
const DAILY: { id: string; art: DuaArt; scene: [string, string, string] }[] = [
  { id: 'morning', art: 'sunrise', scene: ['#FFD08A', '#E98A5B', '#5B3A6B'] },
  { id: 'evening', art: 'night', scene: ['#8A7BE0', '#3E3C8F', '#141634'] },
  { id: 'after-prayer', art: 'beads', scene: ['#5FD3A5', '#1C8C6E', '#0A3A35'] },
  { id: 'sleep', art: 'bed', scene: ['#6B8CD6', '#2D4A8F', '#0E1A3A'] },
];

export default withDuaTheme(Duas);
function Duas() {
  useEffect(() => track('adhkar_opened'), []);
  const t = useT();
  const language = useStore((s) => s.language);
  const bookmarks = useStore((s) => s.duaBookmarks);
  const readToday = useReadToday();
  const { width } = useWindowDimensions();
  const today = duaOfTheDay(localDay(new Date()));
  const todayChapter = chapterOfDua(today.id);
  const todayScene = (todayChapter && collectionOfChapter(todayChapter.id)?.scene) ?? DUA_COLLECTIONS[0]!.scene;
  const tile = (Math.min(width, 720) - spacing.md * 2 - 12) / 2;
  const rtl = language === 'ar';
  const { meaningOf } = useDuaMeaning();

  return (
    <JourneyPage
      illustration="hand-left"
      eyebrow={t('duasSubtitle')}
      title={t('duas')}
      fallback="/home"
      trailing={
        <IconButton
          onDark
          icon="bookmark-outline"
          label={t('duasBookmarks')}
          onPress={() => router.push('/duas/saved')}
        />
      }
    >
      <Pressable
        onPress={() => router.push('/duas/search')}
        accessibilityRole="search"
        accessibilityLabel={t('duasSearch')}
        style={({ pressed }) => [styles.search, rtl && styles.rtl, pressed && duaStyles.pressed]}
      >
        <Icon3D icon="search" size={28} color={DUA_MUTED} />
        <T color={DUA_MUTED} style={{ flex: 1, textAlign: rtl ? 'right' : 'left' }}>
          {t('duasSearch')}
        </T>
      </Pressable>

      <View style={[styles.quickRow, rtl && styles.rtl]}>
        <QuickLink
          icon="bookmark"
          label={t('duasBookmarks')}
          badge={bookmarks.length}
          onPress={() => router.push({ pathname: '/duas/saved', params: { tab: 'bookmarks' } })}
        />
        <QuickLink
          icon="time"
          label={t('duasRecents')}
          onPress={() => router.push({ pathname: '/duas/saved', params: { tab: 'recents' } })}
        />
        <QuickLink icon="create" label={t('duasMine')} onPress={() => router.push('/duas/mine')} />
        <QuickLink icon="ellipse" label={t('tasbih')} onPress={() => router.push('/life/tasbih')} />
      </View>

      {/* Dua of the day */}
      <Pressable
        onPress={() => openDuas([today.id], 0, t('duasOfDay'))}
        accessibilityRole="button"
        accessibilityLabel={`${t('duasOfDay')}: ${duaTitle(today, language)}`}
        style={({ pressed }) => [pressed && duaStyles.pressed]}
      >
        <DuaScene
          scene={todayScene}
          art={todayChapter?.art ?? 'star'}
          photo={todayChapter && chapterPhoto(todayChapter.id)}
          height={210}
          artSize={110}
          radius={24}
        >
          <View style={[StyleSheet.absoluteFill, styles.todayShade]} />
          <View style={styles.todayBody}>
            <View style={styles.todayTag}>
              <Ionicons name="sparkles" size={12} color="#FFFFFF" />
              <T variant="eyebrow" color="#FFFFFF" style={{ textTransform: 'uppercase' }}>
                {t('duasOfDay')}
              </T>
            </View>
            <T variant="headline" color="#FFFFFF" numberOfLines={2} style={{ maxWidth: '68%' }}>
              {duaTitle(today, language)}
            </T>
            <T
              color="rgba(255,255,255,0.88)"
              numberOfLines={2}
              style={{ maxWidth: '70%', fontSize: 14, lineHeight: 20 }}
            >
              {language === 'ar' ? today.arabic : meaningOf(today)}
            </T>
            <View style={styles.readButton}>
              <T variant="label" color="#0B2B2B">
                {t('duasReadDua')}
              </T>
              <Ionicons name={rtl ? 'arrow-back' : 'arrow-forward'} size={15} color="#0B2B2B" />
            </View>
          </View>
        </DuaScene>
      </Pressable>

      {/* How are you feeling? */}
      <SectionHeader title={t('duasFeeling')} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.shelf}
      >
        {DUA_FEELINGS.map((f) => {
          const chapter = chapterById(f.chapter)!;
          return (
            <Pressable
              key={f.id}
              onPress={() => openDuas(chapter.ids, 0, f[language], chapter.id)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.feeling, pressed && duaStyles.pressed]}
            >
              <DuaScene
                scene={DUA_COLLECTIONS[0]!.scene}
                art={f.art}
                photo={chapterPhoto(chapter.id)}
                height={104}
                artSize={0}
                radius={20}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.feelingShade} />
              <Art3D name={f.art} size={40} />
              <T variant="caption" color="#FFFFFF" numberOfLines={1} style={{ fontFamily: fonts.bold }}>
                {f[language]}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Daily remembrances */}
      <SectionHeader title={t('duasDaily')} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.shelf}
      >
        {DAILY.map((d) => {
          const info = ADHKAR_CATEGORIES.find((c) => c.id === d.id)!;
          return (
            <Pressable
              key={d.id}
              onPress={() => router.push(`/life/adhkar/${d.id}`)}
              accessibilityRole="button"
              accessibilityLabel={info[language]}
              style={({ pressed }) => [{ width: 168, gap: 8 }, pressed && duaStyles.pressed]}
            >
              <DuaScene
                scene={d.scene}
                art={d.art}
                photo={chapterPhoto(d.id)}
                height={108}
                artSize={62}
                artSide="center"
                radius={18}
              />
              <View style={{ gap: 1 }}>
                <T variant="label" color={DUA_GREEN} numberOfLines={1}>
                  {info[language]}
                </T>
                <T variant="caption" color={DUA_MUTED}>
                  {fill(t('duasCount'), { n: adhkarIn(info.id).length })}
                </T>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Collections */}
      <SectionHeader title={t('duasCollections')} />
      <View style={[styles.grid, rtl && styles.rtlWrap]}>
        {DUA_COLLECTIONS.map((c) => {
          const total = c.chapters.reduce((n, x) => n + x.ids.length, 0);
          const done = c.chapters.reduce((n, x) => n + x.ids.filter((id) => readToday.includes(id)).length, 0);
          return (
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: '/duas/collection/[id]', params: { id: c.id } })}
              accessibilityRole="button"
              accessibilityLabel={c[language]}
              style={({ pressed }) => [{ width: tile, gap: 8 }, pressed && duaStyles.pressed]}
            >
              <DuaScene
                scene={c.scene}
                art={c.art}
                photo={collectionPhoto(c.id)}
                height={tile * 0.72}
                artSize={tile * 0.42}
                radius={18}
              >
                {done > 0 ? (
                  <View style={styles.doneBadge}>
                    <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                    <T variant="caption" color="#FFFFFF" style={{ fontFamily: fonts.bold, fontSize: 11 }}>
                      {done}
                    </T>
                  </View>
                ) : null}
              </DuaScene>
              <View style={{ gap: 1, paddingHorizontal: 2 }}>
                <T variant="label" color="#103D35" numberOfLines={1} style={{ textAlign: rtl ? 'right' : 'left' }}>
                  {c[language]}
                </T>
                <T variant="caption" color={DUA_MUTED} style={{ textAlign: rtl ? 'right' : 'left' }}>
                  {c.chapters.length === 1
                    ? t('duasChapterOne')
                    : fill(t('duasChapters'), { n: c.chapters.length })}{' '}
                  · {fill(t('duasCount'), { n: total })}
                </T>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Essential duas */}
      <SectionHeader title={t('duasEssential')} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.shelf}
      >
        {ESSENTIAL_DUAS.map((id, index) => {
          const dua = duaById(id)!;
          const chapter = chapterOfDua(id);
          const scene = (chapter && collectionOfChapter(chapter.id)?.scene) ?? DUA_COLLECTIONS[0]!.scene;
          return (
            <View key={id} style={[duaStyles.card, styles.essential]}>
              <DuaScene
                scene={scene}
                art={chapter?.art ?? 'star'}
                photo={chapter && chapterPhoto(chapter.id)}
                height={130}
                artSize={70}
                radius={0}
                artSide="center"
              />
              <View style={{ padding: 14, gap: 8, flex: 1 }}>
                <T variant="label" color="#103D35" numberOfLines={2}>
                  {duaTitle(dua, language)}
                </T>
                <T variant="caption" color={DUA_MUTED} numberOfLines={3} style={{ flex: 1 }}>
                  {dua.virtue?.[language] ?? (language === 'ar' ? dua.arabic : meaningOf(dua)) ?? dua.source}
                </T>
                <Pressable
                  onPress={() => openDuas(ESSENTIAL_DUAS, index, t('duasEssential'))}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.chipButton, pressed && duaStyles.pressed]}
                >
                  <T variant="caption" color="#103D35" style={{ fontFamily: fonts.bold }}>
                    {t('duasReadDua')}
                  </T>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {readToday.length ? (
        <View style={[styles.progress, rtl && styles.rtl]}>
          <Ionicons name="checkmark-circle" size={18} color={DUA_GREEN} />
          <T variant="caption" color="#103D35" style={{ fontFamily: fonts.semibold }}>
            {fill(t('duasReadToday'), { n: readToday.length })}
          </T>
        </View>
      ) : null}

      <Note icon="shield-checkmark-outline">{t('adhkarReview')}</Note>
      <Pressable
        onPress={() => router.push('/duas/credits')}
        accessibilityRole="link"
        hitSlop={8}
        style={styles.credits}
      >
        <Ionicons name="camera-outline" size={14} color={DUA_MUTED} />
        <T variant="caption" color={DUA_MUTED} style={{ textDecorationLine: 'underline' }}>
          {t('duasPhotoCredits')}
        </T>
      </Pressable>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  rtl: { flexDirection: 'row-reverse' },
  rtlWrap: { flexDirection: 'row-reverse' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 25,
    backgroundColor: DUA_CARD,
    borderWidth: 1,
    borderColor: DUA_LINE,
  },
  quickRow: {
    backgroundColor: DUA_CARD,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: DUA_LINE,
    paddingVertical: 7,
    flexDirection: 'row',
  },
  todayShade: {
    backgroundImage: 'linear-gradient(90deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 70%, rgba(0,0,0,0) 100%)',
  },
  todayBody: { flex: 1, padding: 18, gap: 6, justifyContent: 'flex-end' },
  todayTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  readButton: {
    marginTop: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF7E3',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
  },
  bleed: { marginHorizontal: -spacing.md },
  shelf: { paddingHorizontal: spacing.md, gap: 12 },
  feeling: {
    width: 96,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: DUA_CARD,
  },
  feelingShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,30,30,0.45)',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  doneBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: DUA_GREEN,
  },
  essential: { width: 250, minHeight: 290, overflow: 'hidden' },
  chipButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: DUA_CHIP,
  },
  credits: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center', paddingVertical: 4 },
});

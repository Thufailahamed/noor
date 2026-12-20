import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { chapterOfDua, collectionOfChapter, duaById, type Dua } from '@noor/lifestyle';
import { QURAN_FONT, TRANSLATIONS, localDay } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Vibration,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  withDuaTheme,
  CountChip,
  DUA_CARD,
  DUA_CHIP,
  DUA_GREEN,
  DUA_LINE,
  DUA_MUTED,
  DuaText,
  duaStyles,
  duaTitle,
  shareDua,
  useDuaMeaning,
  duaActions,
  useDuaActions,
  useReadToday,
  PhotoFill,
} from '../../src/dua-ui';
import { fill } from '../../src/i18n-life';
import { chapterPhoto } from '../../src/dua-photos';
import { Art3D } from '../../src/icon-3d';
import { Chips, Stepper, Toggle } from '../../src/kit';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import { Message, T, usePalette } from '../../src/ui';

const countKey = (id: string) => `dua:${id}`;

export default withDuaTheme(DuaReader, false);
function DuaReader() {
  const params = useLocalSearchParams<{ ids?: string; start?: string; title?: string; chapter?: string }>();
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const language = useStore((s) => s.language);
  const rtl = language === 'ar';
  const duas = useMemo(
    () =>
      (params.ids ?? '')
        .split(',')
        .map((id) => duaById(id))
        .filter((d): d is Dua => !!d),
    [params.ids],
  );
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, Number(params.start) || 0), Math.max(0, duas.length - 1)),
  );
  const [settings, setSettings] = useState(false);
  const list = useRef<FlatList<Dua>>(null);
  const current = duas[index];
  const currentId = current?.id;

  // Each dua someone lands on goes to the top of Recents.
  useEffect(() => {
    if (currentId) duaActions.opened(currentId);
  }, [currentId]);

  const go = useCallback(
    (next: number) => {
      if (next < 0 || next >= duas.length) return;
      list.current?.scrollToIndex({ index: next, animated: true });
      setIndex(next);
    },
    [duas.length],
  );

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(e.nativeEvent.contentOffset.x / width);
    if (page !== index) setIndex(page);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/duas'));
  const title = params.title ?? (current ? (chapterOfDua(current.id)?.[language] ?? t('duas')) : t('duas'));

  if (!duas.length) {
    return (
      <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top, padding: spacing.md }}>
        <Message title={t('duas')} body={t('duasNoResults')} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <View style={[styles.header, rtl && styles.rtl]}>
        <Pressable
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          style={({ pressed }) => [styles.headerButton, pressed && duaStyles.pressed]}
        >
          <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color="#103D35" />
        </Pressable>
        <T variant="title" color="#103D35" numberOfLines={1} style={styles.headerTitle}>
          {title}
        </T>
        <Pressable
          onPress={() => setSettings(true)}
          accessibilityRole="button"
          accessibilityLabel={t('duasSettings')}
          style={({ pressed }) => [styles.headerButton, pressed && duaStyles.pressed]}
        >
          <Ionicons name="text" size={19} color="#103D35" />
        </Pressable>
      </View>

      {duas.length > 1 ? (
        <View style={[styles.pager, rtl && styles.rtl]}>
          <Pressable
            onPress={() => go(index - 1)}
            disabled={index === 0}
            accessibilityLabel={t('duasPrevious')}
            hitSlop={10}
            style={{ opacity: index === 0 ? 0.3 : 1 }}
          >
            <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={20} color="#103D35" />
          </Pressable>
          <View style={styles.pagerPill}>
            <T variant="caption" color="#103D35" style={{ fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}>
              {fill(t('duasOf'), { n: index + 1, total: duas.length })}
            </T>
          </View>
          <Pressable
            onPress={() => go(index + 1)}
            disabled={index === duas.length - 1}
            accessibilityLabel={t('duasNext')}
            hitSlop={10}
            style={{ opacity: index === duas.length - 1 ? 0.3 : 1 }}
          >
            <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={20} color="#103D35" />
          </Pressable>
        </View>
      ) : null}

      <FlatList
        ref={list}
        data={duas}
        keyExtractor={(d) => d.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={index}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={onScrollEnd}
        windowSize={3}
        renderItem={({ item }) => (
          <View style={{ width }}>
            <DuaPage dua={item} />
          </View>
        )}
      />

      {current ? (
        <ReaderActions
          dua={current}
          onNext={index < duas.length - 1 ? () => go(index + 1) : undefined}
          bottom={insets.bottom}
        />
      ) : null}

      <Modal visible={settings} transparent animationType="slide" onRequestClose={() => setSettings(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSettings(false)} accessibilityLabel={t('close')} />
        <ReaderSettings bottom={insets.bottom} onDone={() => setSettings(false)} />
      </Modal>
    </View>
  );
}

function DuaPage({ dua }: { dua: Dua }) {
  const t = useT();
  const language = useStore((s) => s.language);
  const saved = useStore((s) => s.duaBookmarks.includes(dua.id));
  const quran = useQuran();
  const { toggleBookmark } = useDuaActions();
  const chapter = chapterOfDua(dua.id);
  const collection = chapter ? collectionOfChapter(chapter.id) : undefined;
  const rtl = language === 'ar';
  const { meaningOf } = useDuaMeaning();
  const hasPhoto = !!(chapter && chapterPhoto(chapter.id));
  const quranText = dua.quran
    ?.flatMap((r) =>
      Array.from({ length: r.to - r.from + 1 }, (_, i) => quran.data?.verses[r.surah - 1]?.[r.from + i - 1]),
    )
    .filter(Boolean)
    .join(' ');

  return (
    <ScrollView contentContainerStyle={styles.pageContent} showsVerticalScrollIndicator={false}>
      <View
        style={[
          styles.card,
          hasPhoto && { overflow: 'hidden' },
          collection
            ? { backgroundImage: `linear-gradient(180deg, ${collection.scene[2]}55 0%, ${DUA_CARD} 38%)` }
            : null,
        ]}
      >
        {chapter && chapterPhoto(chapter.id) ? (
          <View style={styles.photo}>
            <PhotoFill source={chapterPhoto(chapter.id)!} />
            <View style={[StyleSheet.absoluteFill, styles.photoShade]} />
          </View>
        ) : null}
        <View style={[styles.cardTop, hasPhoto && styles.cardTopOver, rtl && styles.rtl]}>
          <CountChip count={dua.count} />
          <View style={[styles.cardActions, rtl && styles.rtl]}>
            <Pressable
              onPress={() => toggleBookmark(dua.id)}
              accessibilityRole="button"
              accessibilityLabel={saved ? t('duasSaved') : t('duasSave')}
              accessibilityState={{ selected: saved }}
              hitSlop={8}
              style={({ pressed }) => [
                styles.iconAction,
                saved && { backgroundColor: '#00A36033' },
                pressed && duaStyles.pressed,
              ]}
            >
              <Ionicons
                name={saved ? 'bookmark' : 'bookmark-outline'}
                size={18}
                color={saved ? DUA_GREEN : '#103D35'}
              />
            </Pressable>
            <Pressable
              onPress={() => void shareDua(dua, language, quranText, meaningOf(dua))}
              accessibilityRole="button"
              accessibilityLabel={t('duasShare')}
              hitSlop={8}
              style={({ pressed }) => [styles.iconAction, pressed && duaStyles.pressed]}
            >
              <Ionicons name="share-social-outline" size={18} color="#103D35" />
            </Pressable>
          </View>
        </View>

        {chapter ? (
          <View style={styles.titleRow}>
            {chapterPhoto(chapter.id) ? null : <Art3D name={chapter.art} size={44} />}
            <T variant="title" color="#103D35" style={{ textAlign: 'center' }}>
              {duaTitle(dua, language)}
            </T>
          </View>
        ) : null}

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <View style={styles.dividerDiamond} />
          <View style={styles.dividerLine} />
        </View>

        <DuaText dua={dua} />

        {dua.virtue ? (
          <View style={[styles.virtue, rtl && styles.rtl]}>
            <Ionicons name="sparkles" size={15} color="#916422" style={{ marginTop: 2 }} />
            <T
              variant="caption"
              color="#735022"
              style={{ flex: 1, textAlign: rtl ? 'right' : 'left', fontSize: 13.5, lineHeight: 20 }}
            >
              {dua.virtue[language]}
            </T>
          </View>
        ) : null}

        <T variant="caption" color={DUA_MUTED} style={{ textAlign: 'center', fontSize: 12 }}>
          {dua.source}
        </T>
      </View>
    </ScrollView>
  );
}

/** The bottom bar: a counter for repeated duas, and "Read" that marks it done for today and moves on. */
function ReaderActions({ dua, onNext, bottom }: { dua: Dua; onNext?: () => void; bottom: number }) {
  const t = useT();
  const countDhikr = useStore((s) => s.countDhikr);
  const counts = useStore((s) => s.adhkarCounts);
  const { markRead } = useDuaActions();
  const read = useReadToday().includes(dua.id);
  const today = localDay(new Date());
  const value = counts.day === today ? (counts.counts[countKey(dua.id)] ?? 0) : 0;
  const repeated = dua.count > 1;
  const counted = Math.min(value, dua.count);

  const tap = () => {
    if (counted >= dua.count) return;
    const next = counted + 1;
    countDhikr(countKey(dua.id), next);
    Vibration.vibrate(next >= dua.count ? 40 : 8);
    if (next >= dua.count) markRead(dua.id);
  };
  const done = () => {
    markRead(dua.id);
    onNext?.();
  };

  return (
    <View style={[styles.actions, { paddingBottom: bottom + 12 }]}>
      {repeated ? (
        <Pressable
          onPress={tap}
          accessibilityRole="button"
          accessibilityLabel={`${t('duasTapCount')}: ${counted} / ${dua.count}`}
          style={({ pressed }) => [styles.counter, pressed && { transform: [{ scale: 0.97 }] }]}
        >
          <View style={[styles.counterFill, { width: `${(counted / dua.count) * 100}%` }]} />
          <Ionicons name={counted >= dua.count ? 'checkmark-circle' : 'finger-print'} size={18} color="#103D35" />
          <T variant="label" color="#103D35" style={{ fontVariant: ['tabular-nums'] }}>
            {counted} / {dua.count}
          </T>
        </Pressable>
      ) : null}
      <Pressable
        onPress={done}
        accessibilityRole="button"
        accessibilityState={{ checked: read }}
        style={({ pressed }) => [
          styles.readButton,
          read && styles.readDone,
          pressed && { transform: [{ scale: 0.97 }] },
        ]}
      >
        <Ionicons name={read ? 'checkmark-circle' : 'checkmark'} size={19} color="#103D35" />
        <T variant="label" color="#103D35">
          {read ? t('duasIsRead') : t('duasMarkRead')}
        </T>
      </Pressable>
    </View>
  );
}

function ReaderSettings({ bottom, onDone }: { bottom: number; onDone: () => void }) {
  const t = useT();
  const prefs = useStore((s) => s.duaPrefs);
  const update = useStore((s) => s.update);
  const set = (patch: Partial<typeof prefs>) => update({ duaPrefs: { ...prefs, ...patch } });
  const languages = [
    { key: '', label: t('duasSameAsQuran') },
    ...[...new Map(TRANSLATIONS.map((e) => [e.language, e.languageName])).entries()].map(([key, label]) => ({
      key,
      label,
    })),
  ];
  return (
    <View style={[styles.sheet, { paddingBottom: bottom + 16 }]} accessibilityViewIsModal>
      <View style={styles.handle} />
      <View style={styles.sheetHead}>
        <T variant="title" color="#103D35" accessibilityRole="header">
          {t('duasSettings')}
        </T>
        <Pressable onPress={onDone} accessibilityRole="button" style={styles.doneButton}>
          <T variant="label" color="#103D35">
            {t('done')}
          </T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
        <View style={styles.preview}>
          <T
            style={{
              fontFamily: QURAN_FONT.family,
              fontSize: prefs.arabicSize,
              lineHeight: prefs.arabicSize * 2,
              color: '#103D35',
              textAlign: 'center',
            }}
          >
            سُبْحَانَ اللَّهِ
          </T>
        </View>
        <Stepper
          label={t('duasArabicSize')}
          value={prefs.arabicSize}
          min={22}
          max={46}
          step={2}
          onChange={(n) => set({ arabicSize: n })}
        />
        <Toggle
          label={t('duasShowTranslit')}
          value={prefs.transliteration}
          onChange={(v) => set({ transliteration: v })}
          icon="text-outline"
        />
        <Toggle
          label={t('duasShowMeaning')}
          value={prefs.meaning}
          onChange={(v) => set({ meaning: v })}
          icon="language-outline"
        />
        <T variant="label" color="#103D35">
          {t('duasMeaningLanguage')}
        </T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chips
            options={languages}
            value={prefs.language}
            onChange={(key) => set({ language: key })}
            style={{ flexWrap: 'nowrap' }}
          />
        </ScrollView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rtl: { flexDirection: 'row-reverse' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  headerTitle: {
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 26,
    lineHeight: 32,
    flex: 1,
    textAlign: 'center',
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DUA_CHIP,
  },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 6 },
  pagerPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: DUA_LINE,
    backgroundColor: DUA_CARD,
  },
  pageContent: { padding: spacing.md, paddingBottom: spacing.xl },
  card: {
    backgroundColor: DUA_CARD,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: DUA_LINE,
    padding: 20,
    gap: 16,
    boxShadow: '0px 16px 34px rgba(0,0,0,0.25)',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardActions: { flexDirection: 'row', gap: 8 },
  iconAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DUA_CHIP,
  },
  titleRow: { alignItems: 'center', gap: 6 },
  photo: { height: 180, marginHorizontal: -20, marginTop: -20, marginBottom: -36, overflow: 'hidden' },
  cardTopOver: { position: 'absolute', top: 16, left: 16, right: 16, zIndex: 2 },
  photoShade: { backgroundImage: 'linear-gradient(180deg, rgba(13,60,60,0) 40%, #FFFBF0 100%)' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 30 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#DCCDAB' },
  dividerDiamond: { width: 7, height: 7, backgroundColor: DUA_GREEN, transform: [{ rotate: '45deg' }] },
  virtue: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F2C14E14',
    borderWidth: 1,
    borderColor: '#F2C14E33',
  },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: spacing.md, paddingTop: 10 },
  counter: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: '#BEA374',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  counterFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#00A36055' },
  readButton: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    backgroundColor: DUA_CHIP,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  readDone: { backgroundColor: '#B5E5CE' },
  backdrop: { flex: 1, backgroundColor: '#00000066' },
  sheet: {
    maxHeight: '75%',
    backgroundColor: DUA_CARD,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 18,
    paddingTop: 10,
    gap: 12,
    borderTopWidth: 1,
    borderColor: DUA_LINE,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#CEB78D' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  doneButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, backgroundColor: DUA_CHIP },
  preview: { borderRadius: 16, backgroundColor: DUA_CHIP, paddingVertical: 6 },
});

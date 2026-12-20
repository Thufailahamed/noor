import { LibraryHero, LibraryFrame, AyahSeal, libraryArt, useLibraryTheme } from '../src/library-ui';
import { useDirection } from '../src/kit';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, pageOf } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../src/quran';
import { openReader } from '../src/reader';

import { COLLECTION_COLORS, useStore, useT, type Ref } from '../src/store';
import { Loading, Ornament, T, TextError } from '../src/ui';

type Tab = 'bookmarks' | 'collections' | 'notes' | 'history';

function timeAgo(at: number, t: ReturnType<typeof useT>) {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 1) return t('justNow');
  if (minutes < 60) return `${minutes} ${t('minutesAgo')}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${t('hoursAgo')}`;
  return new Date(at).toLocaleDateString();
}

export default function Library() {
  const t = useT();
  const p = useLibraryTheme();
  const { row, rtl } = useDirection();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(
    params.tab === 'collections' || params.tab === 'notes' || params.tab === 'history' ? params.tab : 'bookmarks',
  );
  const quran = useQuran();
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const collections = useStore((s) => s.collections);
  const createCollection = useStore((s) => s.createCollection);
  const reflections = useStore((s) => s.reflections);
  const history = useStore((s) => s.history);
  const clearHistory = useStore((s) => s.clearHistory);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLLECTION_COLORS[0]!);

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;
  const { surahs, verses, pages } = quran.data;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));
  const open = (ref: Ref, mode?: 'study' | 'mushaf') => openReader(ref, pages, mode);

  const ayahCard = (
    ref: Ref,
    key: string,
    extra?: { body?: string; trailing?: React.ReactNode; onPress?: () => void; caption?: string },
  ) => (
    <Pressable
      key={key}
      onPress={extra?.onPress ?? (() => open(ref))}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: p.surface, borderColor: p.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cardTop}>
        <AyahSeal number={ref.ayah} />
        <View style={{ flex: 1 }}>
          <T variant="title" color={p.ink}>
            {surahs[ref.surah - 1]!.nameSimple}
          </T>
          <T variant="caption" secondary>
            {extra?.caption ?? `${ref.surah}:${ref.ayah} · ${t('page')} ${pageOf(pages, ref.surah, ref.ayah)}`}
          </T>
        </View>
        {extra?.trailing}
      </View>
      <T numberOfLines={2} style={[styles.arabic, { color: p.ink }]}>
        {verses[ref.surah - 1]![ref.ayah - 1]}
      </T>
      {extra?.body ? (
        <T
          variant="caption"
          numberOfLines={3}
          style={{ fontSize: 15, lineHeight: 23, borderTopWidth: 1, borderColor: p.border, paddingTop: 10 }}
        >
          {extra.body}
        </T>
      ) : null}
    </Pressable>
  );

  const empty = (body: string) => (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: p.surface, borderColor: p.border }]}>
        <Image source={libraryArt[tab]} style={{ width: 86, height: 86 }} accessible={false} />
      </View>
      <Ornament width={118} />
      <T style={{ textAlign: 'center', maxWidth: 290 }}>{body}</T>
      {tab !== 'collections' && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/quran')}
          style={[styles.create, { backgroundColor: '#09493F', flexDirection: row, gap: 9 }]}
        >
          <Ionicons name="book-outline" color="#FFE2A8" size={18} />
          <T variant="label" color="#FFF8E6">
            {t('quran')}
          </T>
        </Pressable>
      )}
    </View>
  );

  let content: React.ReactNode;
  if (tab === 'bookmarks') {
    content = bookmarks.length
      ? bookmarks.map((b) =>
          ayahCard(b, `b${b.surah}:${b.ayah}`, {
            trailing: (
              <Pressable
                onPress={() => toggleBookmark(b)}
                accessibilityRole="button"
                accessibilityLabel={t('bookmarkRemove')}
                hitSlop={8}
              >
                <Ionicons name="bookmark" size={20} color={p.accent} />
              </Pressable>
            ),
          }),
        )
      : empty(t('noBookmarks'));
  } else if (tab === 'collections') {
    const add = () => {
      if (!name.trim()) return;
      const id = createCollection(name, color);
      setName('');
      router.push({ pathname: '/collection/[id]', params: { id } });
    };
    content = (
      <View style={{ gap: 10 }}>
        <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border, gap: 12 }]}>
          <View style={[styles.row, { flexDirection: row }]}>
            <Ionicons name="albums-outline" color={p.accent} size={22} />
            <T variant="title" color={p.ink}>
              {t('newCollection')}
            </T>
          </View>
          <View style={[styles.input, { backgroundColor: p.surfaceMuted }]}>
            <TextInput
              value={name}
              onChangeText={setName}
              onSubmitEditing={add}
              placeholder={t('collectionNameHint')}
              placeholderTextColor={p.textSecondary}
              maxLength={60}
              returnKeyType="done"
              style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: p.text }}
            />
          </View>
          <View style={{ flexDirection: row, alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {COLLECTION_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                accessibilityRole="radio"
                accessibilityLabel={c}
                hitSlop={4}
                accessibilityState={{ selected: c === color }}
                style={[styles.color, { backgroundColor: c, borderColor: c === color ? p.text : 'transparent' }]}
              />
            ))}
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={add}
              disabled={!name.trim()}
              accessibilityRole="button"
              style={[styles.create, { backgroundColor: name.trim() ? '#09493F' : p.surfaceMuted }]}
            >
              <T variant="label" style={{ fontSize: 14 }} color={name.trim() ? '#FFF8E6' : p.textSecondary}>
                {t('create')}
              </T>
            </Pressable>
          </View>
        </View>
        {collections.length === 0
          ? empty(t('noCollections'))
          : collections.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: '/collection/[id]', params: { id: c.id } })}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.card,
                  styles.row,
                  { flexDirection: row, backgroundColor: p.surface, borderColor: p.border },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.folder, { backgroundColor: c.color }]}>
                  <Ionicons name="albums" size={20} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="title" color={p.ink} numberOfLines={1}>
                    {c.name}
                  </T>
                  <T variant="caption" secondary>
                    {c.items.length} {t('ayahs')}
                    {c.items[0]
                      ? ` · ${surahs[c.items[0].surah - 1]!.nameSimple} ${c.items[0].surah}:${c.items[0].ayah}`
                      : ''}
                  </T>
                </View>
                <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={p.textSecondary} />
              </Pressable>
            ))}
      </View>
    );
  } else if (tab === 'notes') {
    content = reflections.length
      ? reflections.map((r) =>
          ayahCard(r, r.id, {
            body: r.text,
            caption: `${r.surah}:${r.ayah} · ${timeAgo(r.updatedAt, t)}`,
            trailing: (
              <Pressable
                onPress={() => router.push({ pathname: '/journey/reflection', params: { id: r.id } })}
                accessibilityRole="button"
                accessibilityLabel={t('noteEdit')}
                hitSlop={8}
              >
                <Ionicons name="create-outline" size={20} color={p.accent} />
              </Pressable>
            ),
          }),
        )
      : empty(t('noNotes'));
  } else {
    content = history.length ? (
      <View style={{ gap: 10 }}>
        {history.map((h, i) => {
          const s = surahs[h.surah - 1]!;
          return (
            <Pressable
              key={`${h.at}-${i}`}
              onPress={() =>
                h.mode === 'mushaf' && h.page
                  ? router.push({ pathname: '/mushaf/[page]', params: { page: String(h.page) } })
                  : open(h, 'study')
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.card,
                styles.row,
                { flexDirection: row, backgroundColor: p.surface, borderColor: p.border },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.folder, { backgroundColor: p.surfaceMuted }]}>
                <Ionicons
                  name={h.mode === 'mushaf' ? 'book-outline' : 'list-outline'}
                  size={18}
                  color={p.accent}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="title" color={p.ink}>
                  {s.nameSimple}
                </T>
                <T variant="caption" secondary>
                  {h.mode === 'mushaf' && h.page ? `${t('page')} ${h.page}` : `${t('ayah')} ${h.ayah}`} ·{' '}
                  {timeAgo(h.at, t)}
                </T>
              </View>
              <T
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{
                  fontFamily: QURAN_FONT.family,
                  fontSize: 24,
                  lineHeight: 46,
                  color: p.ink,
                  width: '36%',
                  textAlign: 'right',
                }}
              >
                {s.nameArabic}
              </T>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() =>
            Alert.alert(t('clearHistory'), t('clearHistoryBody'), [
              { text: t('cancel'), style: 'cancel' },
              { text: t('clearHistory'), style: 'destructive', onPress: clearHistory },
            ])
          }
          accessibilityRole="button"
          style={{ alignSelf: 'center', padding: spacing.md }}
        >
          <T variant="label" color={p.accent} style={{ fontSize: 14 }}>
            {t('clearHistory')}
          </T>
        </Pressable>
      </View>
    ) : (
      empty(t('noHistory'))
    );
  }

  const counts: Record<Tab, number> = {
    bookmarks: bookmarks.length,
    collections: collections.length,
    notes: reflections.length,
    history: history.length,
  };

  return (
    <LibraryFrame>
      <FlatList
        data={[0]}
        keyExtractor={() => tab}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        ListHeaderComponent={
          <View>
            <LibraryHero title={t(tab)} label={t('library')} back={back} />
            <View style={styles.wrap}>
              <View
                accessibilityRole="tablist"
                style={[styles.tabs, { backgroundColor: p.surface, borderColor: p.border, flexDirection: row }]}
              >
                {(['bookmarks', 'collections', 'notes', 'history'] as const).map((k) => {
                  const selected = k === tab;
                  return (
                    <Pressable
                      key={k}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={t(k)}
                      accessibilityValue={{ text: String(counts[k]) }}
                      onPress={() => setTab(k)}
                      style={[styles.tab, selected && { backgroundColor: '#09493F' }]}
                    >
                      <Image source={libraryArt[k]} accessible={false} style={{ width: 42, height: 42 }} />
                      <T
                        variant="caption"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        color={selected ? '#FFF9ED' : p.ink}
                        style={{ fontFamily: fonts.bold, fontSize: 12 }}
                      >
                        {t(k)}
                      </T>
                      {counts[k] > 0 && (
                        <T variant="caption" style={styles.count}>
                          {counts[k]}
                        </T>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        }
        renderItem={() => <View style={[styles.wrap, { gap: 12 }]}>{content}</View>}
      />
    </LibraryFrame>
  );
}

const styles = StyleSheet.create({
  wrap: { maxWidth: 820, width: '100%', alignSelf: 'center', paddingHorizontal: 16 },
  tabs: {
    marginTop: -42,
    marginBottom: 20,
    borderWidth: 1,
    borderRadius: 24,
    padding: 7,
    boxShadow: '0 5px 14px rgba(58,35,5,0.12)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    paddingHorizontal: 3,
    borderRadius: 18,
  },
  count: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 19,
    textAlign: 'center',
    paddingHorizontal: 4,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#F6D694',
    color: '#143932',
    fontFamily: fonts.extrabold,
    fontSize: 11,
  },
  card: {
    boxShadow: '0 3px 8px rgba(58,35,5,0.05)',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  arabic: {
    fontFamily: QURAN_FONT.family,
    fontSize: 21,
    lineHeight: 46,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  pressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },
  empty: { alignItems: 'center', gap: 18, paddingTop: 30, paddingHorizontal: 18 },
  emptyIcon: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 20px rgba(93,58,14,0.1)',
  },
  input: { borderRadius: radius.md, paddingHorizontal: 14, height: 48, justifyContent: 'center' },
  color: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  create: { paddingHorizontal: 18, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  folder: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

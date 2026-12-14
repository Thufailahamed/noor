/** Everything the reader has kept: bookmarks, collections, notes and reading history. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, pageOf } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../src/quran';
import { openReader } from '../src/reader';
import { INK, Segmented } from '../src/reader-ui';
import { COLLECTION_COLORS, useStore, useT, type Ref } from '../src/store';
import { IconButton, Loading, StarBadge, T, TextError, usePalette, type IconName } from '../src/ui';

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
  const p = usePalette();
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

  const ayahCard = (ref: Ref, key: string, extra?: { body?: string; trailing?: React.ReactNode; onPress?: () => void; caption?: string }) => (
    <Pressable
      key={key}
      onPress={extra?.onPress ?? (() => open(ref))}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { backgroundColor: p.surface, borderColor: p.border }, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <StarBadge label={ref.ayah} size={34} />
        <View style={{ flex: 1 }}>
          <T variant="label">{surahs[ref.surah - 1]!.nameSimple}</T>
          <T variant="caption" secondary>
            {extra?.caption ?? `${ref.surah}:${ref.ayah} · ${t('page')} ${pageOf(pages, ref.surah, ref.ayah)}`}
          </T>
        </View>
        {extra?.trailing}
      </View>
      <T numberOfLines={2} style={styles.arabic}>
        {verses[ref.surah - 1]![ref.ayah - 1]}
      </T>
      {extra?.body ? (
        <T variant="caption" numberOfLines={3} style={{ fontSize: 14, lineHeight: 21 }}>
          {extra.body}
        </T>
      ) : null}
    </Pressable>
  );

  const empty = (icon: IconName, title: string, body: string) => (
    <View style={[styles.empty, { backgroundColor: p.surface, borderColor: p.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: `${p.accent}18` }]}>
        <Ionicons name={icon} size={26} color={p.accent} />
      </View>
      <T variant="title" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T variant="caption" secondary style={{ textAlign: 'center' }}>
        {body}
      </T>
    </View>
  );

  let content: React.ReactNode;
  if (tab === 'bookmarks') {
    content = bookmarks.length
      ? bookmarks.map((b) =>
          ayahCard(b, `b${b.surah}:${b.ayah}`, {
            trailing: (
              <Pressable onPress={() => toggleBookmark(b)} accessibilityRole="button" accessibilityLabel={t('bookmarkRemove')} hitSlop={8}>
                <Ionicons name="bookmark" size={20} color={p.accent} />
              </Pressable>
            ),
          }),
        )
      : empty('bookmark-outline', t('bookmarks'), t('noBookmarks'));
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
          <T variant="label">{t('newCollection')}</T>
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {COLLECTION_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                accessibilityRole="radio"
                accessibilityState={{ selected: c === color }}
                style={[styles.color, { backgroundColor: c, borderColor: c === color ? p.text : 'transparent' }]}
              />
            ))}
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={add}
              disabled={!name.trim()}
              accessibilityRole="button"
              style={[styles.create, { backgroundColor: name.trim() ? p.accent : p.surfaceMuted }]}
            >
              <T variant="label" style={{ fontSize: 14 }} color={name.trim() ? INK : p.textSecondary}>
                {t('create')}
              </T>
            </Pressable>
          </View>
        </View>
        {collections.length === 0
          ? empty('albums-outline', t('collections'), t('noCollections'))
          : collections.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: '/collection/[id]', params: { id: c.id } })}
                accessibilityRole="button"
                style={({ pressed }) => [styles.card, styles.row, { backgroundColor: p.surface, borderColor: p.border }, pressed && styles.pressed]}
              >
                <View style={[styles.folder, { backgroundColor: c.color }]}>
                  <Ionicons name="albums" size={20} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="label" numberOfLines={1}>
                    {c.name}
                  </T>
                  <T variant="caption" secondary>
                    {c.items.length} {t('ayahs')}
                    {c.items[0] ? ` · ${surahs[c.items[0].surah - 1]!.nameSimple} ${c.items[0].surah}:${c.items[0].ayah}` : ''}
                  </T>
                </View>
                <Ionicons name="chevron-forward" size={18} color={p.textSecondary} />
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
      : empty('create-outline', t('notes'), t('noNotes'));
  } else {
    content = history.length ? (
      <View style={{ gap: 10 }}>
        {history.map((h, i) => {
          const s = surahs[h.surah - 1]!;
          return (
            <Pressable
              key={`${h.at}-${i}`}
              onPress={() => (h.mode === 'mushaf' && h.page ? router.push({ pathname: '/mushaf/[page]', params: { page: String(h.page) } }) : open(h, 'study'))}
              accessibilityRole="button"
              style={({ pressed }) => [styles.card, styles.row, { backgroundColor: p.surface, borderColor: p.border }, pressed && styles.pressed]}
            >
              <View style={[styles.folder, { backgroundColor: p.surfaceMuted }]}>
                <Ionicons name={h.mode === 'mushaf' ? 'book-outline' : 'list-outline'} size={18} color={p.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="label">{s.nameSimple}</T>
                <T variant="caption" secondary>
                  {h.mode === 'mushaf' && h.page ? `${t('page')} ${h.page}` : `${t('ayah')} ${h.ayah}`} · {timeAgo(h.at, t)}
                </T>
              </View>
              <T style={{ fontFamily: QURAN_FONT.family, fontSize: 18, lineHeight: 36, color: p.accent }}>{s.nameArabic}</T>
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
      empty('time-outline', t('history'), t('noHistory'))
    );
  }

  const counts: Record<Tab, number> = {
    bookmarks: bookmarks.length,
    collections: collections.length,
    notes: reflections.length,
    history: history.length,
  };

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <FlatList
        data={[0]}
        keyExtractor={() => tab}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.md, paddingTop: 6, paddingBottom: insets.bottom + spacing.xl, gap: 12, maxWidth: 820, width: '100%', alignSelf: 'center' }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, marginBottom: 4 }}>
            <View style={styles.header}>
              <IconButton icon="chevron-back" label={t('back')} onPress={back} />
              <View style={{ flex: 1 }}>
                <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                  {t('librarySubtitle')}
                </T>
                <T variant="headline">{t('library')}</T>
              </View>
            </View>
            <Segmented<Tab>
              compact
              value={tab}
              onChange={setTab}
              options={(['bookmarks', 'collections', 'notes', 'history'] as const).map((k) => ({
                key: k,
                label: `${t(k)}${counts[k] ? ` ${counts[k]}` : ''}`,
              }))}
            />
          </View>
        }
        renderItem={() => <View style={{ gap: 10 }}>{content}</View>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 14, gap: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  arabic: { fontFamily: QURAN_FONT.family, fontSize: 21, lineHeight: 46, textAlign: 'right', writingDirection: 'rtl' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },
  empty: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, alignItems: 'center', gap: 8 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  input: { borderRadius: radius.md, paddingHorizontal: 14, height: 48, justifyContent: 'center' },
  color: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  create: { paddingHorizontal: 18, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  folder: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

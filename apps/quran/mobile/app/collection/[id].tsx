/** One collection: its ayahs, renaming, recolouring, playing through and deleting. */
import { LibraryFrame, LibraryHero, AyahSeal, useLibraryTheme } from '../../src/library-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, pageOf } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from '../../src/quran';
import { openReader, shareAyah } from '../../src/reader';
import { COLLECTION_COLORS, useStore, useT } from '../../src/store';
import { IconButton, Loading, Message, Ornament, T, TextError } from '../../src/ui';

export default function CollectionScreen() {
  const t = useT();
  const p = useLibraryTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const quran = useQuran();
  const collection = useStore((s) => s.collections.find((c) => c.id === id));
  const rename = useStore((s) => s.renameCollection);
  const remove = useStore((s) => s.removeFromCollection);
  const deleteCollection = useStore((s) => s.deleteCollection);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(collection?.name ?? '');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/library'));

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;
  if (!collection) return <Message title={t('collectionMissing')} />;
  const { surahs, verses, pages } = quran.data;

  const confirmDelete = () =>
    Alert.alert(t('deleteCollection'), t('deleteCollectionBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('deleteCollection'),
        style: 'destructive',
        onPress: () => {
          deleteCollection(collection.id);
          back();
        },
      },
    ]);

  return (
    <LibraryFrame>
      <FlatList
        data={collection.items}
        keyExtractor={(i) => `${i.surah}:${i.ayah}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl, gap: 12 }}
        ListHeaderComponent={
          <View>
            <LibraryHero
              back={back}
              label={t('collections')}
              actions={
                <>
                  <IconButton
                    onDark
                    icon={editing ? 'checkmark' : 'create-outline'}
                    label={t('edit')}
                    onPress={() => {
                      if (editing) rename(collection.id, name);
                      else setName(collection.name);
                      setEditing(!editing);
                    }}
                  />
                  <IconButton onDark icon="trash-outline" label={t('deleteCollection')} onPress={confirmDelete} />
                </>
              }
              title={
                editing ? (
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    autoFocus
                    maxLength={60}
                    onSubmitEditing={() => {
                      rename(collection.id, name);
                      setEditing(false);
                    }}
                    style={styles.nameInput}
                  />
                ) : (
                  collection.name
                )
              }
            />
            <View style={[styles.summary, { backgroundColor: p.surface, borderColor: p.border }]}>
              <View style={styles.row}>
                <Ionicons name="albums" color={collection.color} size={24} />
                <T variant="title" color={p.ink}>
                  {collection.items.length} {t('ayahs')}
                </T>
              </View>
              {editing ? (
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                  {COLLECTION_COLORS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => rename(collection.id, name, c)}
                      accessibilityRole="radio"
                      accessibilityLabel={c}
                      hitSlop={4}
                      accessibilityState={{ selected: c === collection.color }}
                      style={[
                        styles.color,
                        { backgroundColor: c, borderColor: c === collection.color ? p.text : 'transparent' },
                      ]}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={{ padding: 24 }}>
            <Ornament />
            <T secondary style={{ textAlign: 'center', paddingVertical: spacing.xl }}>
              {t('collectionEmpty')}
            </T>
          </View>
        }
        renderItem={({ item }) => {
          const s = surahs[item.surah - 1]!;
          const arabic = verses[item.surah - 1]![item.ayah - 1]!;
          return (
            <Pressable
              onPress={() => openReader(item, pages)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: p.surface, borderColor: p.border },
                pressed && { opacity: 0.88 },
              ]}
            >
              <View style={styles.row}>
                <AyahSeal number={item.ayah} />
                <View style={{ flex: 1 }}>
                  <T variant="title" color={p.ink}>
                    {s.nameSimple}
                  </T>
                  <T variant="caption" secondary>
                    {item.surah}:{item.ayah} · {t('page')} {pageOf(pages, item.surah, item.ayah)}
                  </T>
                </View>
                <Pressable
                  onPress={() => shareAyah({ ...item, surahName: s.nameSimple, arabic })}
                  accessibilityRole="button"
                  accessibilityLabel={t('share')}
                  hitSlop={8}
                >
                  <Ionicons name="share-outline" size={19} color={p.textSecondary} />
                </Pressable>
                <Pressable
                  onPress={() => remove(collection.id, item)}
                  accessibilityRole="button"
                  accessibilityLabel={t('removeFromCollection')}
                  hitSlop={8}
                >
                  <Ionicons name="close-circle-outline" size={20} color={p.textSecondary} />
                </Pressable>
              </View>
              <T numberOfLines={3} style={[styles.arabic, { color: p.ink }]}>
                {arabic}
              </T>
            </Pressable>
          );
        }}
      />
    </LibraryFrame>
  );
}

const styles = StyleSheet.create({
  summary: {
    alignSelf: 'center',
    width: '91%',
    maxWidth: 788,
    marginTop: -34,
    borderWidth: 1,
    borderRadius: 20,
    padding: 17,
    alignItems: 'center',
    gap: 10,
    boxShadow: '0 4px 14px rgba(58,35,5,0.10)',
  },
  nameInput: {
    width: '76%',
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 23,
    color: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.6)',
    paddingVertical: 2,
  },
  color: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  card: {
    width: '91%',
    maxWidth: 788,
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  arabic: {
    fontFamily: QURAN_FONT.family,
    fontSize: 21,
    lineHeight: 46,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});

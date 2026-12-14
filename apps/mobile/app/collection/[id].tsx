/** One collection: its ayahs, renaming, recolouring, playing through and deleting. */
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
import { IconButton, Loading, Message, StarBadge, T, TextError, usePalette } from '../../src/ui';

export default function CollectionScreen() {
  const t = useT();
  const p = usePalette();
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
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <FlatList
        data={collection.items}
        keyExtractor={(i) => `${i.surah}:${i.ayah}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.md, paddingTop: 6, paddingBottom: insets.bottom + spacing.xl, gap: 10, maxWidth: 820, width: '100%', alignSelf: 'center' }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md, marginBottom: 4 }}>
            <View style={styles.header}>
              <IconButton icon="chevron-back" label={t('back')} onPress={back} />
              <View style={{ flex: 1 }} />
              <IconButton icon={editing ? 'checkmark' : 'create-outline'} label={t('edit')} onPress={() => {
                if (editing) rename(collection.id, name);
                else setName(collection.name);
                setEditing(!editing);
              }} />
              <IconButton icon="trash-outline" label={t('deleteCollection')} onPress={confirmDelete} />
            </View>
            <View style={[styles.hero, { backgroundColor: collection.color }]}>
              <Ionicons name="albums" size={28} color="rgba(255,255,255,0.9)" />
              {editing ? (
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
                <T variant="headline" color="#FFFFFF">
                  {collection.name}
                </T>
              )}
              <T variant="caption" color="rgba(255,255,255,0.85)">
                {collection.items.length} {t('ayahs')}
              </T>
              {editing ? (
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                  {COLLECTION_COLORS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => rename(collection.id, name, c)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: c === collection.color }}
                      style={[styles.color, { backgroundColor: c, borderColor: c === collection.color ? '#FFFFFF' : 'rgba(255,255,255,0.4)' }]}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          <T secondary style={{ textAlign: 'center', paddingVertical: spacing.xl }}>
            {t('collectionEmpty')}
          </T>
        }
        renderItem={({ item }) => {
          const s = surahs[item.surah - 1]!;
          const arabic = verses[item.surah - 1]![item.ayah - 1]!;
          return (
            <Pressable
              onPress={() => openReader(item, pages)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.card, { backgroundColor: p.surface, borderColor: p.border }, pressed && { opacity: 0.88 }]}
            >
              <View style={styles.row}>
                <StarBadge label={item.ayah} size={34} />
                <View style={{ flex: 1 }}>
                  <T variant="label">{s.nameSimple}</T>
                  <T variant="caption" secondary>
                    {item.surah}:{item.ayah} · {t('page')} {pageOf(pages, item.surah, item.ayah)}
                  </T>
                </View>
                <Pressable onPress={() => shareAyah({ ...item, surahName: s.nameSimple, arabic })} accessibilityRole="button" accessibilityLabel={t('share')} hitSlop={8}>
                  <Ionicons name="share-outline" size={19} color={p.textSecondary} />
                </Pressable>
                <Pressable onPress={() => remove(collection.id, item)} accessibilityRole="button" accessibilityLabel={t('removeFromCollection')} hitSlop={8}>
                  <Ionicons name="close-circle-outline" size={20} color={p.textSecondary} />
                </Pressable>
              </View>
              <T numberOfLines={3} style={styles.arabic}>
                {arabic}
              </T>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hero: { borderRadius: radius.xl, padding: spacing.lg, gap: 6 },
  nameInput: { fontFamily: fonts.display, fontSize: 23, color: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.6)', paddingVertical: 2 },
  color: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  arabic: { fontFamily: QURAN_FONT.family, fontSize: 21, lineHeight: 46, textAlign: 'right', writingDirection: 'rtl' },
});

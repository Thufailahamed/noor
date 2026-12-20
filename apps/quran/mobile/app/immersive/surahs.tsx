import { AyahSeal } from '../../src/library-ui';
import { foldSearch, matchSurahs, QURAN_FONT } from '@noor/quran-content';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { jade, ImmersivePage, styles } from '../../src/immersive/ui';
import { useQuran } from '../../src/quran';

export default function SurahSelector() {
  const data = useQuran();
  const [query, setQuery] = useState('');
  const safe = useSafeAreaInsets();
  const surahs = useMemo(() => {
    const all = data.data?.surahs ?? [];
    if (!query.trim()) return all;
    const known = matchSurahs(all, query);
    return known.length
      ? known
      : all.filter((surah) => foldSearch(surah.nameSimple).startsWith(foldSearch(query)));
  }, [data.data, query]);
  return (
    <ImmersivePage illustration="book" title="Choose a Surah" scroll={false}>
      <TextInput
        accessibilityLabel="Find a Surah"
        placeholder="Name or Surah number"
        placeholderTextColor={styles.detail.color}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        style={[styles.input, { margin: 18 }]}
      />
      <FlatList
        data={surahs}
        keyExtractor={(item) => String(item.number)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: safe.bottom + 18, gap: 7 }}
        ListEmptyComponent={
          data.isError ? (
            <Pressable accessibilityRole="button" onPress={() => void data.refetch()}>
              <Text style={styles.detail}>Reload Quran</Text>
            </Pressable>
          ) : (
            <Text style={styles.detail}>{data.isPending ? 'Loading Quran' : 'No matching Surahs'}</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            style={styles.action}
            onPress={() => router.replace({ pathname: '/immersive/player', params: { surah: item.number } })}
          >
            <AyahSeal number={item.number} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>{item.nameSimple}</Text>
              <Text style={styles.detail}>
                {item.nameTranslated} · {item.ayahCount} ayahs
              </Text>
            </View>
            <Text style={{ color: jade, fontFamily: QURAN_FONT.family, fontSize: 25, writingDirection: 'rtl' }}>
              {item.nameArabic}
            </Text>
          </Pressable>
        )}
      />
    </ImmersivePage>
  );
}

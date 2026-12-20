import { foldSearch, parseReference, searchAyahs, searchIndex } from '@noor/quran-content';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { usePublishedTopics } from '../../src/immersive/discovery';
import { Action, PrimaryAction, PassageChoices, ImmersivePage, styles } from '../../src/immersive/ui';
import { useArabicSearchIndex, useQuran } from '../../src/quran';
import { useTranslation } from '../../src/translations';

export default function FindPassages() {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const quran = useQuran().data;
  const { verses: translation, entry } = useTranslation();
  const arabic = useArabicSearchIndex().data;
  const topics = usePublishedTopics();
  const index = useMemo(
    () => (translation ? searchIndex(translation.map((surah) => surah.map((ayah) => ayah.text))) : undefined),
    [translation],
  );
  const results = useMemo(() => {
    if (!term) return [];
    const direct = parseReference(term);
    return direct
      ? [direct]
      : searchAyahs(
          [arabic, index].filter((item) => item !== undefined),
          term,
        ).slice(0, 25);
  }, [arabic, index, term]);
  const filtered = term
    ? topics.data?.filter((topic) => foldSearch(topic.title).includes(foldSearch(term)))
    : topics.data;
  const showTopics = filtered ?? [];
  const search = () => setTerm(query.trim());
  return (
    <ImmersivePage illustration="search" title="Find passages">
      <TextInput
        accessibilityLabel="Search Quran"
        placeholder="Ayah reference, word, or topic"
        placeholderTextColor={styles.detail.color}
        maxLength={350}
        returnKeyType="search"
        onSubmitEditing={search}
        style={styles.input}
        value={query}
        onChangeText={setQuery}
      />
      <PrimaryAction icon="search-outline" title="Search on device" onPress={search} />
      {!term ? (
        <>
          <Text style={styles.section}>Jump to an ayah</Text>
          <PassageChoices
            onPick={(ref) => {
              setQuery(ref);
              setTerm(ref);
            }}
          />
        </>
      ) : null}
      {term && !results.length && !showTopics.length ? (
        <Text style={styles.detail}>
          {translation
            ? 'No passages match this search.'
            : 'No matching passages. Choose a translation edition to search translated words.'}
        </Text>
      ) : null}
      {showTopics.map((topic) => (
        <View key={topic.id} style={{ gap: 7 }}>
          <Text style={styles.section}>{topic.title}</Text>
          <Action
            icon="trail-sign-outline"
            title="Build a listening session"
            onPress={() => router.push({ pathname: '/immersive/journeys', params: { topic: topic.id } })}
          />
          {topic.passages.map((item, i) => (
            <Action
              key={i}
              icon="book-outline"
              title={quran?.surahs[item.surah - 1]?.nameSimple ?? String(item.surah)}
              detail={`${item.surah}:${item.from}–${item.to}`}
              onPress={() =>
                router.push({
                  pathname: '/immersive/player',
                  params: { surah: item.surah, ayah: item.from, mode: 'reflection' },
                })
              }
            />
          ))}
        </View>
      ))}
      {results.length && translation && entry ? (
        <Text style={styles.detail}>
          Translation · {entry.title} · v{entry.version} · QuranEnc.com
        </Text>
      ) : null}
      {results.map(({ surah, ayah }) => (
        <Action
          key={`${surah}:${ayah}`}
          icon="book-outline"
          title={`${quran?.surahs[surah - 1]?.nameSimple ?? surah} · ${surah}:${ayah}`}
          detailLines={4}
          detail={translation?.[surah - 1]?.[ayah - 1]?.text}
          onPress={() =>
            router.push({ pathname: '/immersive/player', params: { surah, ayah, mode: 'reflection' } })
          }
        />
      ))}
    </ImmersivePage>
  );
}

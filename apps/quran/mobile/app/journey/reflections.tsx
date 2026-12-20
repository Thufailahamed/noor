import { Icon3D } from '../../src/icon-3d';
import { withJourneyTheme, JourneyPage } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { formatDay } from '../../src/journey';
import { Note, useDirection } from '../../src/kit';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import { Button, Card, T, usePalette } from '../../src/ui';

export default withJourneyTheme(Reflections);

function Reflections() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const quran = useQuran();
  const surahs = quran.data?.surahs;
  const reflections = useStore((s) => s.reflections);
  const language = useStore((s) => s.language);
  const position = useStore((s) => s.position);
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...reflections].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(
      (r) =>
        r.text.toLowerCase().includes(q) ||
        `${r.surah}:${r.ayah}` === q ||
        (surahs?.[r.surah - 1]?.nameSimple.toLowerCase().includes(q) ?? false),
    );
  }, [reflections, query, surahs]);

  const write = () => {
    const at = position ?? { surah: 1, ayah: 1 };
    router.push({
      pathname: '/journey/reflection',
      params: { surah: at.surah, ayah: at.ayah },
    });
  };

  const day = (ms: number) => {
    const d = new Date(ms);
    return formatDay(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      language,
      {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      },
    );
  };

  return (
    <JourneyPage
      illustration="create"
      eyebrow={t('reflectionsSubtitle')}
      title={t('reflections')}
      fallback="/journey"
    >
      <Button icon="create-outline" label={t('reflectionWrite')} onPress={write} />
      {reflections.length > 3 ? (
        <View
          style={[
            styles.search,
            {
              backgroundColor: p.surface,
              borderColor: p.border,
              flexDirection: row,
            },
          ]}
        >
          <Ionicons name="search" size={18} color={p.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('reflectionsSearch')}
            placeholderTextColor={p.textSecondary}
            accessibilityLabel={t('reflectionsSearch')}
            style={{
              flex: 1,
              color: p.text,
              fontFamily: fonts.medium,
              fontSize: 15,
              textAlign: align,
              paddingVertical: 12,
            }}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      ) : null}

      {reflections.length === 0 ? (
        <Card
          style={{
            alignItems: 'center',
            gap: spacing.md,
            paddingVertical: spacing.xl,
          }}
        >
          <Icon3D color={p.accent} icon="create" size={88} />
          <T secondary style={{ textAlign: 'center', maxWidth: 300 }}>
            {t('reflectionsEmpty')}
          </T>
        </Card>
      ) : list.length === 0 ? (
        <T secondary style={{ textAlign: 'center', paddingVertical: spacing.lg }}>
          {t('reflectionsNone')}
        </T>
      ) : (
        list.map((r) => (
          <Card
            key={r.id}
            onPress={() =>
              router.push({
                pathname: '/journey/reflection',
                params: { id: r.id },
              })
            }
            style={{ gap: 6 }}
          >
            <View
              style={{
                flexDirection: row,
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
              }}
            >
              <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                {surahs?.[r.surah - 1]?.nameSimple ?? `${t('surah')} ${r.surah}`} · {r.surah}:{r.ayah}
              </T>
              <T variant="caption" secondary>
                {day(r.updatedAt)}
              </T>
            </View>
            <T numberOfLines={4} style={{ textAlign: align }}>
              {r.text}
            </T>
          </Card>
        ))
      )}
      <Note icon="cloud-outline">{t('reflectionSyncNote')}</Note>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  search: {
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
  },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { duaById, type Dua } from '@noor/lifestyle';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  withDuaTheme,
  DUA_CARD,
  DUA_CHIP,
  DUA_GREEN,
  DUA_LINE,
  DUA_MUTED,
  DuaRow,
  duaActions,
  duaStyles,
  openDuas,
} from '../../src/dua-ui';
import { Art3D } from '../../src/icon-3d';
import { JourneyPage } from '../../src/journey-ui';
import { useStore, useT } from '../../src/store';
import { T } from '../../src/ui';

type Tab = 'bookmarks' | 'recents';

export default withDuaTheme(SavedDuas);
function SavedDuas() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const t = useT();
  const language = useStore((s) => s.language);
  const bookmarks = useStore((s) => s.duaBookmarks);
  const recents = useStore((s) => s.duaRecents);
  const update = useStore((s) => s.update);
  const [tab, setTab] = useState<Tab>(params.tab === 'recents' ? 'recents' : 'bookmarks');
  const ids = tab === 'bookmarks' ? bookmarks : recents;
  const duas = ids.map((id) => duaById(id)).filter((d): d is Dua => !!d);
  const rtl = language === 'ar';

  return (
    <JourneyPage
      illustration="bookmarks"
      title={tab === 'bookmarks' ? t('duasBookmarks') : t('duasRecents')}
      fallback="/duas"
    >
      <View style={[styles.segment, rtl && styles.rtl]}>
        {(['bookmarks', 'recents'] as const).map((key) => {
          const active = key === tab;
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.segmentItem, active && styles.segmentActive]}
            >
              <Ionicons
                name={key === 'bookmarks' ? 'bookmark' : 'time'}
                size={15}
                color={active ? '#FFFFFF' : DUA_GREEN}
              />
              <T variant="label" color={active ? '#FFFFFF' : DUA_GREEN} style={{ fontSize: 14 }}>
                {key === 'bookmarks' ? t('duasBookmarks') : t('duasRecents')}
              </T>
            </Pressable>
          );
        })}
      </View>

      {duas.length === 0 ? (
        <View style={[duaStyles.card, styles.empty]}>
          <Art3D name={tab === 'bookmarks' ? 'heart' : 'alarm'} size={72} />
          <T color={DUA_MUTED} style={{ textAlign: 'center' }}>
            {tab === 'bookmarks' ? t('duasEmptyBookmarks') : t('duasEmptyRecents')}
          </T>
          <Pressable onPress={() => router.replace('/duas')} accessibilityRole="button" style={styles.browse}>
            <T variant="label" color={DUA_GREEN}>
              {t('duas')}
            </T>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {duas.map((d, i) => (
            <DuaRow
              key={d.id}
              dua={d}
              onPress={() =>
                openDuas(
                  duas.map((x) => x.id),
                  i,
                  tab === 'bookmarks' ? t('duasBookmarks') : t('duasRecents'),
                )
              }
              trailing={
                tab === 'bookmarks' ? (
                  <Pressable
                    onPress={() => duaActions.toggleBookmark(d.id)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('duasSaved')}
                  >
                    <Ionicons name="bookmark" size={20} color={DUA_GREEN} />
                  </Pressable>
                ) : undefined
              }
            />
          ))}
          {tab === 'recents' ? (
            <Pressable onPress={() => update({ duaRecents: [] })} accessibilityRole="button" style={styles.clear}>
              <T variant="caption" color={DUA_MUTED} style={{ fontFamily: fonts.bold }}>
                {t('clearHistory')}
              </T>
            </Pressable>
          ) : null}
        </View>
      )}
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  rtl: { flexDirection: 'row-reverse' },
  segment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 24,
    backgroundColor: DUA_CARD,
    borderWidth: 1,
    borderColor: DUA_LINE,
  },
  segmentItem: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentActive: { backgroundColor: DUA_GREEN },
  empty: { alignItems: 'center', gap: 12, padding: spacing.lg },
  browse: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, backgroundColor: DUA_CHIP },
  clear: { alignSelf: 'center', padding: 10 },
});

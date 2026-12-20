import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { DUA_COLLECTIONS } from '@noor/lifestyle';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  withDuaTheme,
  DUA_CARD,
  DUA_CHIP,
  DUA_GREEN,
  DUA_LINE,
  DUA_MUTED,
  DuaScene,
  duaStyles,
  openDuas,
  useReadToday,
  PhotoFill,
} from '../../../src/dua-ui';
import { fill } from '../../../src/i18n-life';
import { chapterPhoto, collectionPhoto } from '../../../src/dua-photos';
import { Art3D } from '../../../src/icon-3d';
import { Note } from '../../../src/kit';
import { useStore, useT } from '../../../src/store';
import { Message, T, usePalette } from '../../../src/ui';

export default withDuaTheme(DuaCollection);
function DuaCollection() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const language = useStore((s) => s.language);
  const readToday = useReadToday();
  const collection = DUA_COLLECTIONS.find((c) => c.id === id);
  const rtl = language === 'ar';
  const back = () => (router.canGoBack() ? router.back() : router.replace('/duas'));

  if (!collection) {
    return (
      <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top, padding: spacing.md }}>
        <Message title={t('duas')} body={t('reflectionAyahInvalid')} />
      </View>
    );
  }
  const all = collection.chapters.flatMap((c) => c.ids);

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        <DuaScene
          scene={collection.scene}
          art={collection.art}
          photo={collectionPhoto(collection.id)}
          height={260 + insets.top}
          artSize={150}
          radius={0}
          artSide="center"
        >
          <View style={[StyleSheet.absoluteFill, styles.fade]} />
          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel={t('back')}
            style={({ pressed }) => [
              styles.back,
              { top: insets.top + 8 },
              rtl ? { right: 16 } : { left: 16 },
              pressed && duaStyles.pressed,
            ]}
          >
            <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color="#FFFFFF" />
          </Pressable>
        </DuaScene>

        <View style={styles.body}>
          <View style={{ gap: 4 }}>
            <T
              variant="display"
              color={DUA_GREEN}
              style={{
                textAlign: rtl ? 'right' : 'left',
                fontFamily: rtl ? fonts.bold : 'CormorantGaramond_700Bold',
                fontSize: 31,
                lineHeight: 36,
              }}
            >
              {collection[language]}
            </T>
            <T color={DUA_MUTED} style={{ textAlign: rtl ? 'right' : 'left' }}>
              {collection.blurb[language]}
            </T>
          </View>

          <Pressable
            onPress={() => openDuas(all, 0, collection[language])}
            accessibilityRole="button"
            style={({ pressed }) => [styles.readAll, rtl && styles.rtl, pressed && duaStyles.pressed]}
          >
            <Ionicons name="play" size={16} color="#FFFFFF" />
            <T variant="label" color="#FFFFFF">
              {t('duasReadDua')} · {fill(t('duasCount'), { n: all.length })}
            </T>
          </Pressable>

          <View style={{ gap: 10 }}>
            {collection.chapters.map((chapter) => {
              const done = chapter.ids.filter((x) => readToday.includes(x)).length;
              const complete = done === chapter.ids.length;
              return (
                <Pressable
                  key={chapter.id}
                  onPress={() => openDuas(chapter.ids, 0, chapter[language], chapter.id)}
                  accessibilityRole="button"
                  accessibilityLabel={chapter[language]}
                  style={({ pressed }) => [styles.row, rtl && styles.rtl, pressed && duaStyles.pressed]}
                >
                  <View style={styles.rowArt}>
                    {chapterPhoto(chapter.id) ? (
                      <PhotoFill source={chapterPhoto(chapter.id)!} />
                    ) : (
                      <Art3D name={chapter.art} size={34} />
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="label" color={DUA_GREEN} style={{ textAlign: rtl ? 'right' : 'left' }}>
                      {chapter[language]}
                    </T>
                    <T
                      variant="caption"
                      color={complete ? DUA_GREEN : DUA_MUTED}
                      style={{ textAlign: rtl ? 'right' : 'left', fontFamily: fonts.semibold }}
                    >
                      {chapter.ids.length === 1 ? t('duasOne') : fill(t('duasCount'), { n: chapter.ids.length })}
                      {done > 0 ? ` · ${fill(t('duasReadToday'), { n: done })}` : ''}
                    </T>
                  </View>
                  <Ionicons
                    name={complete ? 'checkmark-circle' : rtl ? 'chevron-back' : 'chevron-forward'}
                    size={complete ? 22 : 18}
                    color={complete ? DUA_GREEN : DUA_MUTED}
                  />
                </Pressable>
              );
            })}
          </View>
          <Note icon="shield-checkmark-outline">{t('adhkarReview')}</Note>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { backgroundImage: 'linear-gradient(180deg, rgba(0,50,50,0) 55%, #FFF7E3 100%)' },
  back: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  body: { paddingHorizontal: spacing.md, gap: spacing.md, marginTop: -8 },
  rtl: { flexDirection: 'row-reverse' },
  readAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 25,
    backgroundColor: DUA_GREEN,
    boxShadow: '0px 8px 20px rgba(0,163,96,0.35)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    backgroundColor: DUA_CARD,
    borderWidth: 1,
    borderColor: DUA_LINE,
  },
  rowArt: {
    width: 64,
    height: 64,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: DUA_CHIP,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { withDuaTheme, DUA_CARD, DUA_LINE, DUA_MUTED, duaStyles } from '../../src/dua-ui';
import { DUA_PHOTOS, DUA_PHOTO_CREDITS } from '../../src/dua-photos';
import { JourneyPage } from '../../src/journey-ui';
import { useStore, useT } from '../../src/store';
import { T } from '../../src/ui';

/** Who took each photo and under which licence, as the CC BY and CC BY-SA licences ask. */
export default withDuaTheme(DuaPhotoCredits);
function DuaPhotoCredits() {
  const t = useT();
  const rtl = useStore((s) => s.language) === 'ar';
  return (
    <JourneyPage illustration="camera" title={t('duasPhotoCredits')} fallback="/duas">
      <T color={DUA_MUTED} style={{ textAlign: rtl ? 'right' : 'left' }}>
        {t('duasPhotoCreditsBody')}
      </T>
      {DUA_PHOTO_CREDITS.map((c) => (
        <Pressable
          key={c.file}
          onPress={() => void Linking.openURL(c.page)}
          accessibilityRole="link"
          style={({ pressed }) => [styles.row, rtl && styles.rtl, pressed && duaStyles.pressed]}
        >
          <Image source={DUA_PHOTOS[c.file]} style={styles.thumb} resizeMode="cover" />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="label" color="#103D35" numberOfLines={1} style={{ textAlign: rtl ? 'right' : 'left' }}>
              {c.title}
            </T>
            <T variant="caption" color={DUA_MUTED} numberOfLines={1} style={{ textAlign: rtl ? 'right' : 'left' }}>
              {c.author} · {c.licence}
            </T>
          </View>
          <Ionicons name="open-outline" size={16} color={DUA_MUTED} />
        </Pressable>
      ))}
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  rtl: { flexDirection: 'row-reverse' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: DUA_CARD,
    borderWidth: 1,
    borderColor: DUA_LINE,
  },
  thumb: { width: 56, height: 42, borderRadius: 10 },
});

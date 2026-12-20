import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { randomUUID } from 'expo-crypto';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { withDuaTheme, DUA_CARD, DUA_CHIP, DUA_GREEN, DUA_LINE, DUA_MUTED, duaStyles } from '../../src/dua-ui';
import { Art3D } from '../../src/icon-3d';
import { JourneyPage } from '../../src/journey-ui';
import { useStore, useT } from '../../src/store';
import { T } from '../../src/ui';

/** Supplications someone writes for themselves: kept on the device, never sent anywhere. */
export default withDuaTheme(MyDuas);
function MyDuas() {
  const t = useT();
  const language = useStore((s) => s.language);
  const mine = useStore((s) => s.myDuas);
  const update = useStore((s) => s.update);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const rtl = language === 'ar';
  const align = rtl ? 'right' : 'left';

  const save = () => {
    if (!text.trim()) return;
    update({ myDuas: [{ id: randomUUID(), title: title.trim(), text: text.trim(), at: Date.now() }, ...mine] });
    setTitle('');
    setText('');
    setAdding(false);
  };
  const remove = (id: string) => update({ myDuas: mine.filter((d) => d.id !== id) });

  return (
    <JourneyPage illustration="create" eyebrow={t('duasPersonal')} title={t('duasMine')} fallback="/duas">
      {adding ? (
        <View style={[duaStyles.card, styles.form]}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t('duasMineTitle')}
            placeholderTextColor={DUA_MUTED}
            style={[styles.input, { textAlign: align, fontFamily: fonts.bold }]}
            maxLength={80}
          />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t('duasMineText')}
            placeholderTextColor={DUA_MUTED}
            multiline
            style={[styles.input, styles.area, { textAlign: align }]}
            maxLength={2000}
            autoFocus
          />
          <View style={[styles.formActions, rtl && styles.rtl]}>
            <Pressable onPress={() => setAdding(false)} accessibilityRole="button" style={styles.secondary}>
              <T variant="label" color="#103D35">
                {t('cancel')}
              </T>
            </Pressable>
            <Pressable
              onPress={save}
              disabled={!text.trim()}
              accessibilityRole="button"
              style={[styles.primary, !text.trim() && { opacity: 0.5 }]}
            >
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <T variant="label" color="#FFFFFF">
                {t('duasSave')}
              </T>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          onPress={() => setAdding(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.add, rtl && styles.rtl, pressed && duaStyles.pressed]}
        >
          <Ionicons name="add-circle" size={22} color="#FFFFFF" />
          <T variant="label" color="#FFFFFF">
            {t('duasMineAdd')}
          </T>
        </Pressable>
      )}

      {mine.length === 0 && !adding ? (
        <View style={[duaStyles.card, styles.empty]}>
          <Art3D name="dove" size={80} />
          <T color={DUA_MUTED} style={{ textAlign: 'center' }}>
            {t('duasMineEmpty')}
          </T>
        </View>
      ) : null}

      {mine.map((d) => (
        <View key={d.id} style={[duaStyles.card, styles.item]}>
          <View style={[styles.itemHead, rtl && styles.rtl]}>
            <Art3D name="dove" size={30} />
            <T variant="label" color="#103D35" style={{ flex: 1, textAlign: align }} numberOfLines={2}>
              {d.title || t('duasPersonal')}
            </T>
            <Pressable
              onPress={() => void Share.share({ message: d.title ? `${d.title}\n\n${d.text}` : d.text })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('duasShare')}
              style={styles.iconButton}
            >
              <Ionicons name="share-social-outline" size={17} color="#103D35" />
            </Pressable>
            <Pressable
              onPress={() => remove(d.id)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('duasDelete')}
              style={styles.iconButton}
            >
              <Ionicons name="trash-outline" size={17} color="#A24035" />
            </Pressable>
          </View>
          <T color="#103D35" style={{ textAlign: align, fontSize: 16, lineHeight: 26 }}>
            {d.text}
          </T>
          <T variant="caption" color={DUA_MUTED} style={{ textAlign: align }}>
            {new Date(d.at).toLocaleDateString(language === 'ar' ? 'ar' : 'en', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </T>
        </View>
      ))}
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  rtl: { flexDirection: 'row-reverse' },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 26,
    backgroundColor: DUA_GREEN,
    boxShadow: '0px 8px 20px rgba(0,163,96,0.35)',
  },
  form: { padding: 14, gap: 10 },
  input: {
    color: '#103D35',
    fontSize: 15,
    fontFamily: fonts.semibold,
    backgroundColor: DUA_CHIP,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  area: { minHeight: 130, textAlignVertical: 'top' },
  formActions: { flexDirection: 'row', gap: 10 },
  primary: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: DUA_GREEN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondary: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: DUA_CARD,
    borderWidth: 1,
    borderColor: DUA_LINE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { alignItems: 'center', gap: 12, padding: spacing.lg },
  item: { padding: 16, gap: 10 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: DUA_CHIP,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

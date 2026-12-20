import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fill } from './i18n-life';
import { useDirection } from './kit';
import { useT } from './store';
import { tasbihColors as c } from './tasbih-art';
import { parseTasbihTarget, TASBIH_DHIKR, type TasbihDhikrId } from './tasbih';
import { T } from './ui';

function TasbihSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const { row, align } = useDirection();
  const { bottom, top } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.modal} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { maxHeight: height - top - 14, paddingBottom: Math.max(bottom, 18) }]}
        >
          <View style={styles.handle} />
          <View style={[styles.heading, { flexDirection: row }]}>
            <T accessibilityRole="header" variant="headline" color={c.cream} style={{ flex: 1, textAlign: align }}>
              {title}
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbihClose')}
              onPress={onClose}
              style={styles.close}
            >
              <Ionicons name="close" size={21} color={c.cream} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            bounces={false}
            contentContainerStyle={styles.sheetContent}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function DhikrPicker({
  selected,
  onSelect,
  onClose,
}: {
  selected: TasbihDhikrId;
  onSelect: (id: TasbihDhikrId) => void;
  onClose: () => void;
}) {
  const t = useT();
  const { row, align, rtl } = useDirection();
  return (
    <TasbihSheet title={t('tasbihPicker')} onClose={onClose}>
      <T color={c.muted} style={{ textAlign: align }}>
        {t('tasbihPickerHint')}
      </T>
      {[{ id: 'free' as const }, ...TASBIH_DHIKR].map((item) => {
        const active = selected === item.id;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => onSelect(item.id)}
            style={({ pressed }) => [
              styles.option,
              { flexDirection: row },
              active && styles.active,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.optionCopy}>
              {item.id === 'free' ? (
                <>
                  <T variant="label" color={c.cream} style={{ textAlign: align }}>
                    {t('tasbihFree')}
                  </T>
                  <T variant="caption" color={c.muted} style={{ textAlign: align }}>
                    {t('tasbihFreeDetail')}
                  </T>
                </>
              ) : (
                <>
                  <T color={c.cream} style={[styles.arabic, { textAlign: align }]}>
                    {item.arabic}
                  </T>
                  {!rtl ? (
                    <T variant="caption" color={c.muted}>
                      {item.transliteration}
                    </T>
                  ) : null}
                  <T variant="caption" color={c.gold} style={{ textAlign: align }}>
                    {fill(t('tasbihPresetCount'), { n: item.count })}
                  </T>
                </>
              )}
            </View>
            <Ionicons
              name={active ? 'checkmark-circle' : 'ellipse-outline'}
              size={21}
              color={active ? c.gold : c.muted}
            />
          </Pressable>
        );
      })}
    </TasbihSheet>
  );
}

const TARGET_PRESETS = [33, 34, 99, 100];

export function TasbihTargetEditor({
  target,
  onSave,
  onClose,
}: {
  target: number;
  onSave: (target: number) => void;
  onClose: () => void;
}) {
  const t = useT();
  const { row, align } = useDirection();
  const [input, setInput] = useState(String(target));
  const [invalid, setInvalid] = useState(false);
  const value = parseTasbihTarget(input);

  const submit = () => {
    if (value === null) setInvalid(true);
    else onSave(value);
  };

  return (
    <TasbihSheet title={t('tasbihTarget')} onClose={onClose}>
      <T color={c.muted} style={{ textAlign: align }}>
        {t('tasbihTargetHint')}
      </T>
      <View style={[styles.presets, { flexDirection: row }]}>
        {TARGET_PRESETS.map((number) => (
          <Pressable
            key={number}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === number }}
            style={({ pressed }) => [styles.preset, value === number && styles.active, pressed && styles.pressed]}
            onPress={() => {
              setInput(String(number));
              setInvalid(false);
            }}
          >
            <T variant="label" color={value === number ? c.gold : c.cream}>
              {number}
            </T>
          </Pressable>
        ))}
      </View>
      <T variant="label" color={c.cream} style={{ textAlign: align }}>
        {t('tasbihTargetCustom')}
      </T>
      <TextInput
        accessibilityLabel={t('tasbihTargetCustom')}
        keyboardType="number-pad"
        keyboardAppearance="dark"
        maxLength={3}
        selectTextOnFocus
        value={input}
        onChangeText={(text) => {
          setInput(text);
          setInvalid(false);
        }}
        onSubmitEditing={submit}
        style={[styles.input, { textAlign: align }, invalid && styles.errorInput]}
      />
      {invalid ? (
        <T accessibilityLiveRegion="polite" variant="caption" color="#FFD0BF" style={{ textAlign: align }}>
          {t('tasbihTargetError')}
        </T>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={submit}
        style={({ pressed }) => [styles.save, pressed && styles.pressed]}
      >
        <T variant="label" color={c.background}>
          {t('tasbihSaveTarget')}
        </T>
      </Pressable>
    </TasbihSheet>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#030A08BE' },
  sheet: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    flexShrink: 1,
    backgroundColor: c.panel,
    backgroundImage: 'linear-gradient(145deg,#164540,#061F24)',
    borderColor: '#E7C58A77',
    borderWidth: 1,
    borderBottomWidth: 0,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 20,
  },
  handle: {
    width: 34,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.border,
    alignSelf: 'center',
    marginVertical: 10,
  },
  heading: { alignItems: 'center', gap: 12, marginBottom: 6 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.control,
  },
  sheetContent: { gap: 10, paddingBottom: 8 },
  option: { alignItems: 'center', gap: 12, padding: 13, borderWidth: 1, borderColor: c.border, borderRadius: 15 },
  optionCopy: { flex: 1, gap: 3 },
  arabic: { fontSize: 22, lineHeight: 32, writingDirection: 'rtl' },
  active: { borderColor: '#AD9062', backgroundColor: c.control },
  presets: { gap: 8, marginVertical: 4 },
  preset: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 13,
  },
  input: {
    minHeight: 52,
    color: c.cream,
    fontFamily: fonts.bold,
    fontSize: 19,
    paddingHorizontal: 15,
    borderColor: c.border,
    borderWidth: 1,
    borderRadius: 13,
  },
  errorInput: { borderColor: '#FFD0BF' },
  save: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    borderRadius: 15,
    backgroundColor: c.gold,
    marginTop: 4,
  },
  pressed: { opacity: 0.75 },
});

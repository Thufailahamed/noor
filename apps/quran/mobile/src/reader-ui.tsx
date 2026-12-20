/** Sheets and controls shared by study mode and mushaf mode. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing, type Palette } from '@noor/design-system';
import { QURAN_FONT, arabicNumber } from '@noor/quran-content';
import { Stack, router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { paper, readingPalette } from './reading-theme';
import { useQuran } from './quran';
import { READER_THEMES, useReaderPalette } from './reader';
import {
  COLLECTION_COLORS,
  SIZE_LIMITS,
  useStore,
  useT,
  type ReaderMode,
  type ReaderScript,
  type ReaderSettings,
  type ReaderTheme,
  type Ref,
} from './store';
import { useTranslation } from './translations';
import { PaletteContext, T, softShadow, usePalette, type IconName } from './ui';

export const INK = '#1A1307';

/** Gives everything inside the reader its chosen theme, status bar included. */
export function ReaderThemeProvider({ children, mode = 'mushaf' }: { children: ReactNode; mode?: ReaderMode }) {
  const { palette, dark } = useReaderPalette(mode);
  const focused = useIsFocused();
  return (
    <PaletteContext.Provider value={palette}>
      {focused ? <StatusBar style={dark ? 'light' : 'dark'} /> : null}
      {/* The native stack owns the status bar on iOS, so set it on the screen as well. */}
      <Stack.Screen options={{ statusBarStyle: dark ? 'light' : 'dark' }} />
      {children}
    </PaletteContext.Provider>
  );
}

/** Animated bottom sheet. Content scrolls when it is taller than most of the screen. */
export function Sheet({
  visible,
  onClose,
  children,
  title,
  subtitle,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  subtitle?: string;
}) {
  const p = usePalette();
  const t = useT();
  const insets = useSafeAreaInsets();
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    rise.setValue(0);
    Animated.spring(rise, { toValue: 1, useNativeDriver: true, damping: 22, stiffness: 220, mass: 0.9 }).start();
  }, [visible, rise]);
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [600, 0] });
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('close')} />
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: p.background, paddingBottom: insets.bottom + spacing.md, transform: [{ translateY }] },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: p.border }]} />
        {title ? (
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="headline" style={{ fontSize: 22 }}>
                {title}
              </T>
              {subtitle ? (
                <T variant="caption" secondary>
                  {subtitle}
                </T>
              ) : null}
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('close')}
              hitSlop={8}
              style={[styles.close, { backgroundColor: p.surfaceMuted }]}
            >
              <Ionicons name="close" size={18} color={p.text} />
            </Pressable>
          </View>
        ) : null}
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

/** Pill-shaped segmented control. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  compact,
}: {
  options: { key: K; label: string; icon?: IconName }[];
  value: K;
  onChange: (next: K) => void;
  compact?: boolean;
}) {
  const p = usePalette();
  return (
    <View style={[styles.segment, { backgroundColor: p.surfaceMuted }]} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[
              styles.segmentItem,
              compact && { paddingVertical: 7 },
              selected && { backgroundColor: p.surface, boxShadow: softShadow(p) },
            ]}
          >
            {o.icon ? <Ionicons name={o.icon} size={15} color={selected ? p.accent : p.textSecondary} /> : null}
            <T variant="label" style={{ fontSize: compact ? 13 : 14 }} color={selected ? p.text : p.textSecondary} numberOfLines={1}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Study / Mushaf switch for reader headers. */
export function ModeSwitch({ mode, onChange }: { mode: ReaderMode; onChange: (mode: ReaderMode) => void }) {
  const t = useT();
  return (
    <View style={{ width: 190 }}>
      <Segmented
        compact
        value={mode}
        onChange={onChange}
        options={[
          { key: 'study', label: t('modeStudy'), icon: 'list-outline' },
          { key: 'mushaf', label: t('modeMushaf'), icon: 'book-outline' },
        ]}
      />
    </View>
  );
}

function Label({ children, trailing }: { children: string; trailing?: ReactNode }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, marginHorizontal: 4 }}>
      <T style={styles.section} color={p.accent}>
        {children}
      </T>
      <View style={{ flex: 1 }} />
      {trailing}
    </View>
  );
}

function SizeStepper({
  label,
  field,
  value,
  onChange,
}: {
  label: string;
  field: keyof typeof SIZE_LIMITS;
  value: number;
  onChange: (next: number) => void;
}) {
  const p = usePalette();
  const t = useT();
  const [min, max] = SIZE_LIMITS[field];
  const step = field === 'translationSize' ? 1 : 2;
  const fraction = (value - min) / (max - min);
  const button = (icon: IconName, next: number, a11y: string) => (
    <Pressable
      onPress={() => onChange(Math.min(max, Math.max(min, next)))}
      disabled={next < min || next > max}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={6}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: p.surfaceMuted, opacity: next < min || next > max ? 0.4 : 1 },
        pressed && { transform: [{ scale: 0.94 }] },
      ]}
    >
      <Ionicons name={icon} size={18} color={p.text} />
    </Pressable>
  );
  return (
    <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T variant="label" style={{ fontSize: 14 }}>
              {label}
            </T>
            <T variant="caption" secondary>
              {Math.round(value)}
            </T>
          </View>
          <View style={[styles.track, { backgroundColor: p.surfaceMuted }]}>
            <View style={[styles.trackFill, { width: `${Math.max(4, fraction * 100)}%`, backgroundColor: p.accent }]} />
          </View>
        </View>
        {button('remove', value - step, `${t('smaller')} ${label}`)}
        {button('add', value + step, `${t('larger')} ${label}`)}
      </View>
    </View>
  );
}

function SwitchRow({ icon, label, body, value, onChange }: { icon: IconName; label: string; body?: string; value: boolean; onChange: (v: boolean) => void }) {
  const p = usePalette();
  return (
    <View style={styles.switchRow}>
      <View style={[styles.switchIcon, { backgroundColor: p.surfaceMuted }]}>
        <Ionicons name={icon} size={17} color={p.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="label" style={{ fontSize: 14 }}>
          {label}
        </T>
        {body ? (
          <T variant="caption" secondary style={{ fontSize: 12, lineHeight: 16 }}>
            {body}
          </T>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: p.accent, false: p.border }} thumbColor="#FFFFFF" />
    </View>
  );
}

const THEME_ORDER: ReaderTheme[] = ['auto', 'light', 'sepia', 'dark', 'night'];

function ThemeSwatch({ theme, selected, onPress }: { theme: ReaderTheme; selected: boolean; onPress: () => void }) {
  const p = usePalette();
  const t = useT();
  const mode = useStore((s) => s.reader.mode);
  const swatch: Palette = theme === 'auto' ? (mode === 'study' ? paper : readingPalette) : READER_THEMES[theme];
  const label = t(`theme_${theme}` as const);
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} style={{ alignItems: 'center', gap: 6, flex: 1 }}>
      <View
        style={[
          styles.swatch,
          { borderColor: selected ? p.accent : p.border, borderWidth: selected ? 2 : 1 },
          { backgroundColor: swatch.background },
        ]}
      >
        <T style={{ fontFamily: QURAN_FONT.family, fontSize: 18, lineHeight: 34 }} color={swatch.text}>
          ب
        </T>
        {selected ? (
          <View style={[styles.swatchCheck, { backgroundColor: p.accent }]}>
            <Ionicons name="checkmark" size={11} color={INK} />
          </View>
        ) : null}
      </View>
      <T variant="caption" style={{ fontSize: 11, fontFamily: fonts.semibold }} color={selected ? p.text : p.textSecondary}>
        {label}
      </T>
    </Pressable>
  );
}

/** All reading preferences. Used in the reader's sheet and on its own screen. */
export function ReaderSettingsPanel({ sample }: { sample?: string }) {
  const p = usePalette();
  const t = useT();
  const reader = useStore((s) => s.reader);
  const setReader = useStore((s) => s.setReader);
  const translation = useTranslation();
  const reciter = useStore((s) => s.reciter);
  const downloadedCount = useStore((s) => Object.keys(s.downloaded).length);
  const savedAudio = useStore((s) => Object.keys(s.recitations).length);
  const quran = useQuran();
  // A real ayah from the verified file, never typed text.
  const preview = sample ?? quran.data?.verses[0]?.[1];
  const set = <K extends keyof ReaderSettings>(key: K) => (value: ReaderSettings[K]) => setReader({ [key]: value } as Partial<ReaderSettings>);

  return (
    <View style={{ gap: 10 }}>
      <Label>{t('readingMode')}</Label>
      <Segmented<ReaderMode>
        value={reader.mode}
        onChange={set('mode')}
        options={[
          { key: 'study', label: t('modeStudy'), icon: 'list-outline' },
          { key: 'mushaf', label: t('modeMushaf'), icon: 'book-outline' },
        ]}
      />
      <T variant="caption" secondary style={{ marginHorizontal: 4 }}>
        {t(reader.mode === 'mushaf' ? 'modeMushafBody' : 'modeStudyBody')}
      </T>

      <Label>{t('script')}</Label>
      <Segmented<ReaderScript>
        value={reader.script}
        onChange={set('script')}
        options={[
          { key: 'uthmani', label: t('scriptMadani') },
          { key: 'indopak', label: t('scriptIndoPak') },
        ]}
      />
      <T variant="caption" secondary style={{ marginHorizontal: 4 }}>
        {t(reader.script === 'indopak' ? 'scriptIndoPakBody' : 'scriptMadaniBody')}
      </T>

      <Label>{t('readingTheme')}</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {THEME_ORDER.map((theme) => (
          <ThemeSwatch key={theme} theme={theme} selected={reader.theme === theme} onPress={() => set('theme')(theme)} />
        ))}
      </View>

      <Label>{t('textSize')}</Label>
      <View style={[styles.preview, { backgroundColor: p.surface, borderColor: p.border }]}>
        <T
          style={{
            fontFamily: QURAN_FONT.family,
            fontSize: reader.mode === 'mushaf' ? reader.mushafSize : reader.arabicSize,
            lineHeight: (reader.mode === 'mushaf' ? reader.mushafSize : reader.arabicSize) * 2.1,
            textAlign: 'center',
            writingDirection: 'rtl',
          }}
        >
          {preview}
        </T>
      </View>
      <SizeStepper label={t('arabicStudySize')} field="arabicSize" value={reader.arabicSize} onChange={set('arabicSize')} />
      <SizeStepper label={t('arabicMushafSize')} field="mushafSize" value={reader.mushafSize} onChange={set('mushafSize')} />
      <SizeStepper label={t('translationSize')} field="translationSize" value={reader.translationSize} onChange={set('translationSize')} />

      <Label>{t('studyLayers')}</Label>
      <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border, gap: 4 }]}>
        <SwitchRow icon="language-outline" label={t('showTranslation')} value={reader.showTranslation} onChange={set('showTranslation')} />
        <SwitchRow icon="grid-outline" label={t('showWords')} body={t('showWordsBody')} value={reader.showWords} onChange={set('showWords')} />
        <SwitchRow
          icon="text-outline"
          label={t('showTransliteration')}
          body={t('showTransliterationBody')}
          value={reader.showTransliteration}
          onChange={set('showTransliteration')}
        />
      </View>

      <Label>{t('sources')}</Label>
      <View style={{ gap: 8 }}>
        <PanelLink
          icon="language"
          title={t('translation')}
          detail={translation.entry ? `${translation.entry.languageName} · ${translation.entry.title}` : t('noTranslation')}
          onPress={() => router.push('/translations')}
        />
        <PanelLink icon="mic-outline" title={t('reciters')} detail={reciter ? reciter.name : t('progressNoReciter')} onPress={() => router.push('/reciters')} />
      </View>

      <Label>{t('offline')}</Label>
      <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border, gap: 10 }]}>
        <OfflineRow ok label={t('offlineArabic')} />
        <OfflineRow ok={downloadedCount > 0} label={`${t('offlineTranslations')}: ${downloadedCount}`} />
        <OfflineRow ok={savedAudio > 0} label={`${t('offlineAudio')}: ${savedAudio}`} />
        <OfflineRow ok={false} label={t('offlineOnline')} />
      </View>
    </View>
  );
}

function OfflineRow({ ok, label }: { ok: boolean; label: string }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Ionicons name={ok ? 'checkmark-circle' : 'cloud-outline'} size={18} color={ok ? p.accent : p.textSecondary} />
      <T variant="caption" style={{ flex: 1 }}>
        {label}
      </T>
    </View>
  );
}

function PanelLink({ icon, title, detail, onPress }: { icon: IconName; title: string; detail: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, styles.linkRow, { backgroundColor: p.surface, borderColor: p.border }, pressed && styles.pressed]}
    >
      <View style={[styles.switchIcon, { backgroundColor: `${p.accent}18` }]}>
        <Ionicons name={icon} size={16} color={p.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="label" style={{ fontSize: 14 }}>
          {title}
        </T>
        <T variant="caption" secondary numberOfLines={1}>
          {detail}
        </T>
      </View>
      <Ionicons name="chevron-forward" size={16} color={p.textSecondary} />
    </Pressable>
  );
}

export function ReaderSettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('readerSettings')} subtitle={t('readerSettingsBody')}>
      <ReaderSettingsPanel />
    </Sheet>
  );
}

/** Choose the collections an ayah belongs to, or start a new one. */
export function CollectionPicker({ target }: { target: Ref }) {
  const p = usePalette();
  const t = useT();
  const collections = useStore((s) => s.collections);
  const toggle = useStore((s) => s.toggleInCollection);
  const create = useStore((s) => s.createCollection);
  const [name, setName] = useState('');
  const add = () => {
    if (!name.trim()) return;
    const id = create(name);
    toggle(id, target);
    setName('');
  };
  return (
    <View style={{ gap: 8 }}>
      {collections.map((c) => {
        const has = c.items.some((i) => i.surah === target.surah && i.ayah === target.ayah);
        return (
          <Pressable
            key={c.id}
            onPress={() => toggle(c.id, target)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: has }}
            style={({ pressed }) => [
              styles.card,
              styles.linkRow,
              { backgroundColor: has ? `${p.accent}12` : p.surface, borderColor: has ? p.accent : p.border },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.colorDot, { backgroundColor: c.color }]}>
              <Ionicons name="albums" size={14} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="label" style={{ fontSize: 14 }} numberOfLines={1}>
                {c.name}
              </T>
              <T variant="caption" secondary>
                {c.items.length} {t('ayahs')}
              </T>
            </View>
            <Ionicons name={has ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={has ? p.accent : p.border} />
          </Pressable>
        );
      })}
      <View style={[styles.card, styles.linkRow, { backgroundColor: p.surface, borderColor: p.border, borderStyle: 'dashed' }]}>
        <Ionicons name="add-circle-outline" size={20} color={p.accent} />
        <TextInput
          value={name}
          onChangeText={setName}
          onSubmitEditing={add}
          placeholder={t('newCollection')}
          placeholderTextColor={p.textSecondary}
          returnKeyType="done"
          maxLength={60}
          style={[styles.input, { color: p.text }]}
        />
        {name.trim() ? (
          <Pressable onPress={add} accessibilityRole="button" accessibilityLabel={t('create')} style={[styles.smallButton, { backgroundColor: p.accent }]}>
            <T variant="caption" color={INK} style={{ fontFamily: fonts.bold }}>
              {t('create')}
            </T>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export interface AyahTarget extends Ref {
  surahName: string;
  arabic: string;
  meaning?: string;
}

/** Everything one can do with an ayah, from either reading mode. */
export function AyahActionSheet({
  target,
  onClose,
  onPlay,
  onRepeat,
  onShare,
  otherMode,
}: {
  target: AyahTarget | null;
  onClose: () => void;
  onPlay: (ref: Ref) => void;
  onRepeat?: (ref: Ref) => void;
  onShare: (target: AyahTarget) => void;
  otherMode: { label: string; icon: IconName; onPress: (ref: Ref) => void };
}) {
  const p = usePalette();
  const t = useT();
  const bookmarks = useStore((s) => s.bookmarks);
  const toggleBookmark = useStore((s) => s.toggleBookmark);
  const reflections = useStore((s) => s.reflections);
  const [collections, setCollections] = useState(false);
  useEffect(() => setCollections(false), [target?.surah, target?.ayah]);
  if (!target) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const saved = bookmarks.some((b) => b.surah === target.surah && b.ayah === target.ayah);
  const reflection = reflections.find((r) => r.surah === target.surah && r.ayah === target.ayah);
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const actions: { icon: IconName; label: string; onPress: () => void; on?: boolean }[] = [
    { icon: 'play', label: t('playFromHere'), onPress: then(() => onPlay(target)) },
    ...(onRepeat ? [{ icon: 'repeat' as IconName, label: t('repeatAyah'), onPress: then(() => onRepeat(target)) }] : []),
    { icon: saved ? 'bookmark' : 'bookmark-outline', label: t(saved ? 'bookmarkRemove' : 'bookmarkAdd'), onPress: () => toggleBookmark(target), on: saved },
    { icon: 'albums-outline', label: t('addToCollection'), onPress: () => setCollections((c) => !c), on: collections },
    {
      icon: reflection ? 'create' : 'create-outline',
      label: t(reflection ? 'noteEdit' : 'noteAdd'),
      onPress: then(() => router.push({ pathname: '/journey/reflection', params: reflection ? { id: reflection.id } : { surah: target.surah, ayah: target.ayah } })),
      on: Boolean(reflection),
    },
    { icon: 'reader-outline', label: t('tafsir'), onPress: then(() => router.push({ pathname: '/tafsir', params: { surah: target.surah, ayah: target.ayah } })) },
    { icon: 'share-outline', label: t('share'), onPress: then(() => onShare(target)) },
    { icon: otherMode.icon, label: otherMode.label, onPress: then(() => otherMode.onPress(target)) },
  ];
  return (
    <Sheet visible onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <T variant="title">{target.surahName}</T>
            <T variant="caption" secondary>
              {t('ayah')} {target.surah}:{target.ayah}
            </T>
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('close')} hitSlop={8} style={[styles.close, { backgroundColor: p.surfaceMuted }]}>
            <Ionicons name="close" size={18} color={p.text} />
          </Pressable>
        </View>
        <View style={[styles.quote, { backgroundColor: p.surface, borderColor: p.border }]}>
          <T numberOfLines={3} style={{ fontFamily: QURAN_FONT.family, fontSize: 22, lineHeight: 48, textAlign: 'right', writingDirection: 'rtl' }}>
            {target.arabic} {'۝'}
            {arabicNumber(target.ayah)}
          </T>
          {target.meaning ? (
            <T variant="caption" secondary numberOfLines={3}>
              {target.meaning}
            </T>
          ) : null}
        </View>
        <View style={styles.grid}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={a.onPress}
              accessibilityRole="button"
              accessibilityState={{ selected: a.on }}
              style={({ pressed }) => [
                styles.gridItem,
                { backgroundColor: a.on ? `${p.accent}16` : p.surface, borderColor: a.on ? `${p.accent}88` : p.border },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.gridIcon, { backgroundColor: a.on ? p.accent : p.surfaceMuted }]}>
                <Ionicons name={a.icon} size={18} color={a.on ? INK : p.accent} />
              </View>
              <T variant="caption" numberOfLines={2} style={{ textAlign: 'center', fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15 }}>
                {a.label}
              </T>
            </Pressable>
          ))}
        </View>
        {collections ? <CollectionPicker target={target} /> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8, 14, 11, 0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '88%',
    maxWidth: 680,
    alignSelf: 'center',
    width: '100%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 10,
    boxShadow: '0px -10px 40px rgba(0, 0, 0, 0.18)',
  },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: spacing.sm },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md + 4, paddingBottom: spacing.sm },
  sheetBody: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: 10 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.pill },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.pill,
  },
  section: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 16, letterSpacing: 1.4, textTransform: 'uppercase' },
  card: { borderWidth: 1, borderRadius: radius.md, padding: 12 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 2 },
  stepButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  switchIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: '100%', aspectRatio: 1, maxWidth: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  swatchCheck: { position: 'absolute', top: 4, right: 4, width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  preview: { borderWidth: 1, borderRadius: radius.lg, paddingVertical: 6, paddingHorizontal: 12, minHeight: 90, justifyContent: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  colorDot: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 15, paddingVertical: 4 },
  smallButton: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
  quote: { borderWidth: 1, borderRadius: radius.lg, padding: 14, gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gridItem: {
    width: '23.5%',
    flexGrow: 1,
    minWidth: 74,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  gridIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});

export { COLLECTION_COLORS };

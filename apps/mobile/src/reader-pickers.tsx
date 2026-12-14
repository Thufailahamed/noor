import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import type { Reciter, TranslationEntry } from '@noor/quran-content';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReciters } from './audio';
import type { StringKey } from './i18n';
import { useStore, useT } from './store';
import { DownloadError, downloadTranslation, useCatalog, useTranslation, type DownloadFailure } from './translations';
import { T, softShadow, usePalette, type IconName } from './ui';

export type Picker = 'translation' | 'reciter';

const ERRORS: Record<DownloadFailure, StringKey> = {
  not_configured: 'errorNotConfigured',
  offline: 'errorOffline',
  unavailable: 'errorUnavailable',
  corrupt: 'errorCorrupt',
  storage: 'errorStorage',
};

/** Two cards under the surah banner showing the chosen translation and reciter; each opens its quick picker. */
export function ReaderChoices({ onOpen }: { onOpen: (picker: Picker) => void }) {
  const t = useT();
  const translation = useTranslation();
  const reciter = useStore((s) => s.reciter);
  return (
    <View style={styles.choices}>
      <Choice
        icon={translation.failed ? 'alert-circle-outline' : 'language'}
        label={t('translation')}
        value={translation.entry ? translation.entry.languageName : t('noTranslation')}
        detail={translation.entry?.title}
        onPress={() => onOpen('translation')}
      />
      <Choice
        icon="mic-outline"
        label={t('progressChosenReciter')}
        value={reciter ? reciter.name : t('progressNoReciter')}
        detail={reciter?.style ?? undefined}
        onPress={() => onOpen('reciter')}
      />
    </View>
  );
}

function Choice({
  icon,
  label,
  value,
  detail,
  onPress,
}: {
  icon: IconName;
  label: string;
  value: string;
  detail?: string;
  onPress: () => void;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: p.surface,
          borderColor: p.border,
          boxShadow: softShadow(p),
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.choiceIcon, { backgroundColor: `${p.accent}18` }]}>
        <Ionicons name={icon} size={15} color={p.accent} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={styles.choiceLabel} color={p.textSecondary}>
          {label}
        </T>
        <T variant="label" numberOfLines={1} style={{ fontSize: 13.5 }}>
          {value}
        </T>
        {detail ? (
          <T numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 11, lineHeight: 14 }} color={p.textSecondary}>
            {detail}
          </T>
        ) : null}
      </View>
      <Ionicons name="chevron-down" size={13} color={p.textSecondary} />
    </Pressable>
  );
}

/** Bottom sheet for switching translation or reciter without leaving the surah. */
export function PickerSheet({ picker, onClose }: { picker: Picker | null; onClose: () => void }) {
  const p = usePalette();
  const t = useT();
  const insets = useSafeAreaInsets();
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!picker) return;
    rise.setValue(0);
    Animated.spring(rise, {
      toValue: 1,
      useNativeDriver: true,
      damping: 22,
      stiffness: 220,
      mass: 0.9,
    }).start();
  }, [picker, rise]);

  const translateY = rise.interpolate({
    inputRange: [0, 1],
    outputRange: [500, 0],
  });

  return (
    <Modal visible={picker !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('back')} />
      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: p.background,
            paddingBottom: insets.bottom + spacing.md,
            transform: [{ translateY }],
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: p.border }]} />
        {picker === 'translation' ? <TranslationOptions onClose={onClose} /> : null}
        {picker === 'reciter' ? <ReciterOptions onClose={onClose} /> : null}
      </Animated.View>
    </Modal>
  );
}

function SheetHeader({ title, subtitle, onClose }: { title: string; subtitle: string; onClose: () => void }) {
  const p = usePalette();
  const t = useT();
  return (
    <View style={styles.sheetHeader}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="headline" style={{ fontSize: 22 }}>
          {title}
        </T>
        <T variant="caption" secondary>
          {subtitle}
        </T>
      </View>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('back')}
        hitSlop={8}
        style={[styles.close, { backgroundColor: p.surfaceMuted }]}
      >
        <Ionicons name="close" size={18} color={p.text} />
      </Pressable>
    </View>
  );
}

function Option({
  title,
  detail,
  selected,
  onPress,
  trailing,
  disabled,
}: {
  title: string;
  detail?: string;
  selected?: boolean;
  onPress: () => void;
  trailing?: ReactNode;
  disabled?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: selected ? `${p.accent}14` : p.surface,
          borderColor: selected ? p.accent : p.border,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.radio, { borderColor: selected ? p.accent : p.border }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: p.accent }]} /> : null}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="label" numberOfLines={1}>
          {title}
        </T>
        {detail ? (
          <T variant="caption" secondary numberOfLines={2}>
            {detail}
          </T>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

function SheetLink({ label, onPress }: { label: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.link, { borderColor: p.border }, pressed && styles.pressed]}
    >
      <T variant="label" color={p.accent} style={{ flex: 1, fontSize: 14 }}>
        {label}
      </T>
      <Ionicons name="arrow-forward" size={16} color={p.accent} />
    </Pressable>
  );
}

function SectionLabel({ children }: { children: string }) {
  const p = usePalette();
  return (
    <T style={styles.section} color={p.accent}>
      {children}
    </T>
  );
}

function TranslationOptions({ onClose }: { onClose: () => void }) {
  const p = usePalette();
  const t = useT();
  const queryClient = useQueryClient();
  const catalog = useCatalog();
  const { downloaded, translationKey, addTranslation, update } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{
    key: string;
    reason: DownloadFailure;
  } | null>(null);

  const saved = Object.values(downloaded).sort((a, b) => a.languageName.localeCompare(b.languageName));
  const rest = catalog.entries.filter((e) => !downloaded[e.key]);

  const choose = (key: string | null) => {
    update({ translationKey: key });
    onClose();
  };

  const download = async (entry: TranslationEntry) => {
    setBusy(entry.key);
    setError(null);
    try {
      await downloadTranslation(entry);
      queryClient.removeQueries({ queryKey: ['translation', entry.key] });
      // Adding a translation also makes it the one in use.
      addTranslation(entry);
      onClose();
    } catch (failure) {
      setError({
        key: entry.key,
        reason: failure instanceof DownloadError ? failure.reason : 'storage',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <SheetHeader title={t('translations')} subtitle={t('translationsSubtitle')} onClose={onClose} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        <Option title={t('noTranslation')} selected={translationKey === null} onPress={() => choose(null)} />
        {saved.length ? <SectionLabel>{t('onDevice')}</SectionLabel> : null}
        {saved.map((entry) => (
          <Option
            key={entry.key}
            title={entry.languageName}
            detail={entry.title}
            selected={translationKey === entry.key}
            onPress={() => choose(entry.key)}
          />
        ))}
        {rest.length ? <SectionLabel>{t('available')}</SectionLabel> : null}
        {rest.map((entry) => (
          <View key={entry.key} style={{ gap: 4 }}>
            <Option
              title={entry.languageName}
              detail={`${entry.title} · ${(entry.bytes / 1_000_000).toFixed(1)} MB`}
              onPress={() => void download(entry)}
              disabled={busy !== null}
              trailing={
                busy === entry.key ? (
                  <ActivityIndicator color={p.accent} accessibilityLabel={t('downloading')} />
                ) : (
                  <View style={[styles.download, { backgroundColor: `${p.accent}18` }]}>
                    <Ionicons name="cloud-download-outline" size={17} color={p.accent} />
                  </View>
                )
              }
            />
            {error?.key === entry.key ? (
              <T variant="caption" color={p.accent} accessibilityRole="alert" style={{ paddingHorizontal: 6 }}>
                {t(ERRORS[error.reason])}
              </T>
            ) : null}
          </View>
        ))}
        <SheetLink
          label={t('allTranslations')}
          onPress={() => {
            onClose();
            router.push('/translations');
          }}
        />
      </ScrollView>
    </>
  );
}

function ReciterOptions({ onClose }: { onClose: () => void }) {
  const p = usePalette();
  const t = useT();
  const { language, reciter, recitations, update } = useStore();
  const query = useReciters(language);

  // Offline, offer the chosen reciter and those with downloads, as the full reciters screen does.
  const kept = new Map<number, Reciter>();
  for (const r of Object.values(recitations)) kept.set(r.reciter.id, r.reciter);
  if (reciter) kept.set(reciter.id, reciter);
  const list = query.data ?? [...kept.values()];
  const reason = query.error instanceof DownloadError ? query.error.reason : null;
  const notice = reason === 'not_configured' ? 'audioNotConfigured' : reason === 'unavailable' ? 'audioUnavailable' : 'recitersOffline';

  return (
    <>
      <SheetHeader title={t('reciters')} subtitle={t('recitersSubtitle')} onClose={onClose} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {query.isPending ? <ActivityIndicator color={p.accent} style={{ padding: spacing.lg }} /> : null}
        {query.isError ? (
          <Pressable
            onPress={() => query.refetch()}
            accessibilityRole="button"
            style={[styles.notice, { backgroundColor: p.surfaceMuted }]}
          >
            <Ionicons name="cloud-offline-outline" size={18} color={p.accent} />
            <T variant="caption" style={{ flex: 1 }}>
              {t(notice)}
            </T>
            <Ionicons name="refresh" size={16} color={p.textSecondary} />
          </Pressable>
        ) : null}
        {list.map((r) => (
          <Option
            key={r.id}
            title={r.name}
            detail={r.style ?? undefined}
            selected={reciter?.id === r.id}
            onPress={() => {
              update({ reciter: r });
              onClose();
            }}
          />
        ))}
        <SheetLink
          label={t('allReciters')}
          onPress={() => {
            onClose();
            router.push('/reciters');
          }}
        />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  choices: { flexDirection: 'row', gap: 10 },
  choice: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingLeft: 10,
    paddingRight: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  choiceIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceLabel: {
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(8, 14, 11, 0.45)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '80%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 10,
    boxShadow: '0px -10px 40px rgba(0, 0, 0, 0.18)',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md + 4,
    paddingBottom: spacing.md,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0 },
  list: { paddingHorizontal: spacing.md, gap: 8, paddingBottom: spacing.sm },
  section: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginTop: spacing.sm,
    marginLeft: 4,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  download: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: spacing.sm,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
  },
});

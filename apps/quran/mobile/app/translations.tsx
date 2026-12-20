import { Icon3D } from '../src/icon-3d';
import { JourneyPage, withJourneyTheme } from '../src/journey-ui';
import { useDirection } from '../src/kit';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { QURANENC, type TranslationEntry } from '@noor/quran-content';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import type { StringKey } from '../src/i18n';
import { useStore, useT } from '../src/store';
import { DownloadError, deleteTranslation, downloadTranslation, useCatalog, type DownloadFailure } from '../src/translations';
import { T, goldBackground, softShadow, usePalette } from '../src/ui';

const ERRORS: Record<DownloadFailure, StringKey> = {
  not_configured: 'errorNotConfigured',
  offline: 'errorOffline',
  unavailable: 'errorUnavailable',
  corrupt: 'errorCorrupt',
  storage: 'errorStorage',
};

export default withJourneyTheme(Translations);

function Translations() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const queryClient = useQueryClient();
  const catalog = useCatalog();
  const { downloaded, translationKey, addTranslation, removeTranslation, update } = useStore();
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, DownloadFailure | null>>({});

  const download = async (entry: TranslationEntry) => {
    setBusy((b) => ({ ...b, [entry.key]: true }));
    setErrors((e) => ({ ...e, [entry.key]: null }));
    try {
      await downloadTranslation(entry);
      queryClient.removeQueries({ queryKey: ['translation', entry.key] });
      addTranslation(entry);
    } catch (error) {
      setErrors((e) => ({
        ...e,
        [entry.key]: error instanceof DownloadError ? error.reason : 'storage',
      }));
    } finally {
      setBusy((b) => ({ ...b, [entry.key]: false }));
    }
  };

  const remove = (key: string) => {
    deleteTranslation(key);
    queryClient.removeQueries({ queryKey: ['translation', key] });
    removeTranslation(key);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));
  const saved = Object.values(downloaded).sort((a, b) => a.key.localeCompare(b.key));
  const rest = catalog.entries.filter((e) => !downloaded[e.key]);
  const direction = { flexDirection: row };
  const textAlign = { textAlign: align };
  const chevron = rtl ? 'chevron-back' : 'chevron-forward';

  const action = (
    label: string,
    icon: 'cloud-download-outline' | 'checkmark' | 'refresh-outline' | 'trash-outline',
    onPress: () => void,
    tone: 'gold' | 'primary' | 'soft' | 'ghost',
  ) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        styles.action,
        tone === 'gold'
          ? { backgroundImage: goldBackground, borderColor: 'transparent', boxShadow: '0px 4px 12px rgba(93,58,14,0.18)' }
          : tone === 'primary'
            ? { backgroundColor: p.primary, borderColor: 'transparent' }
            : tone === 'soft'
              ? { backgroundColor: p.surfaceMuted, borderColor: `${p.accent}66` }
              : { backgroundColor: 'transparent', borderColor: p.border },
        direction,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons
        name={icon}
        size={15}
        color={tone === 'gold' ? '#1A1307' : tone === 'primary' ? p.onPrimary : tone === 'soft' ? p.accent : p.textSecondary}
      />
      <T
        variant="caption"
        color={
          tone === 'gold' ? '#1A1307' : tone === 'primary' ? p.onPrimary : tone === 'soft' ? p.accent : p.textSecondary
        }
        style={{ fontFamily: fonts.bold, fontSize: 13 }}
      >
        {label}
      </T>
    </Pressable>
  );

  const sectionLabel = (label: string) => (
    <View style={[direction, styles.sectionHead]}>
      <View style={[styles.diamond, { backgroundColor: p.accent }]} />
      <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
        {label}
      </T>
      <View style={{ flex: 1, height: 1, backgroundColor: p.border }} />
    </View>
  );

  const rowFor = (entry: TranslationEntry, isSaved: boolean) => {
    const selected = translationKey === entry.key;
    const latest = isSaved && catalog.fromServer ? catalog.entries.find((e) => e.key === entry.key) : undefined;
    const error = errors[entry.key];
    const isBusy = busy[entry.key];
    const latinName = /^[A-Za-z\u00C0-\u024F\s'’-]+$/.test(entry.languageName);
    return (
      <View
        key={entry.key}
        style={[
          styles.card,
          {
            backgroundColor: p.surface,
            borderColor: selected ? p.accent : p.border,
            boxShadow: softShadow(p),
            backgroundImage: selected
              ? `linear-gradient(135deg, ${p.accent}14 0%, ${p.accent}00 55%)`
              : undefined,
          },
        ]}
      >
        <View style={[direction, styles.cardTop]}>
          <View
            style={[
              styles.langTile,
              { backgroundColor: selected ? `${p.accent}1F` : p.surfaceMuted, borderColor: p.border },
            ]}
          >
            <Icon3D icon="language" size={40} color={p.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T
              color={p.primary}
              numberOfLines={1}
              style={[
                styles.langName,
                rtl || !latinName ? { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24 } : null,
                textAlign,
              ]}
            >
              {entry.languageName}
            </T>
            <T variant="caption" secondary numberOfLines={2} style={[styles.langTitle, textAlign]}>
              {entry.title}
            </T>
            <T variant="caption" secondary style={[styles.meta, textAlign]}>
              {t('version')} {entry.version} · {(entry.bytes / 1_000_000).toFixed(1)} MB
            </T>
          </View>
          {selected ? (
            <View style={[styles.inUseBadge, direction, { backgroundImage: goldBackground }]}>
              <Ionicons name="checkmark-circle" size={14} color="#1A1307" />
              <T style={styles.inUseText}>{t('inUse')}</T>
            </View>
          ) : null}
        </View>
        <View style={[direction, styles.actions, { borderTopColor: p.border }]}>
          {isBusy ? (
            <View style={[direction, { alignItems: 'center', gap: 8 }]}>
              <ActivityIndicator color={p.accent} size="small" />
              <T variant="caption" secondary>
                {t('downloading')}
              </T>
            </View>
          ) : isSaved ? (
            <>
              {!selected ? action(t('use'), 'checkmark', () => update({ translationKey: entry.key }), 'primary') : null}
              {latest && latest.sha256 !== entry.sha256
                ? action(t('update'), 'refresh-outline', () => download(latest), 'soft')
                : null}
              {action(t('remove'), 'trash-outline', () => remove(entry.key), 'ghost')}
            </>
          ) : (
            action(t('download'), 'cloud-download-outline', () => download(entry), 'gold')
          )}
        </View>
        {error ? (
          <T variant="caption" color={p.accent} accessibilityRole="alert" style={[textAlign, { paddingHorizontal: 16, paddingBottom: 12 }]}>
            {t(ERRORS[error])}
          </T>
        ) : null}
      </View>
    );
  };

  return (
    <JourneyPage
      illustration="language"
      eyebrow={t('translationsSubtitle')}
      title={t('translations')}
      fallback="/learn"
      onBack={back}
    >
      <View
        style={[
          styles.note,
          { backgroundColor: p.surfaceMuted, borderColor: p.border, flexDirection: row },
        ]}
      >
        <Ionicons name="information-circle-outline" size={18} color={p.accent} style={{ marginTop: 1 }} />
        <T variant="caption" style={[styles.noteText, textAlign]}>
          {t('translationsNote')}
        </T>
      </View>
      {catalog.offline ? (
        <Pressable
          onPress={() => catalog.refetch()}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.note,
            { backgroundColor: p.surfaceMuted, borderColor: p.border, flexDirection: row },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="cloud-offline-outline" size={18} color={p.accent} />
          <T variant="caption" style={[styles.noteText, textAlign, { flex: 1 }]}>
            {t('offlineList')}
          </T>
          <Ionicons name="refresh" size={16} color={p.textSecondary} />
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => update({ translationKey: null })}
        accessibilityRole="button"
        accessibilityLabel={t('noTranslation')}
        style={({ pressed }) => [
          styles.plain,
          {
            backgroundColor: p.surface,
            borderColor: translationKey === null ? p.accent : p.border,
            boxShadow: softShadow(p),
            backgroundImage:
              translationKey === null
                ? `linear-gradient(135deg, ${p.accent}14 0%, ${p.accent}00 55%)`
                : undefined,
            flexDirection: row,
          },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.plainIcon, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
          <Ionicons name="book-outline" size={20} color={p.primary} />
        </View>
        <T variant="label" style={[styles.plainLabel, textAlign, { flex: 1 }]}>
          {t('noTranslation')}
        </T>
        <View
          style={[
            styles.check,
            {
              borderColor: translationKey === null ? p.accent : p.border,
              backgroundColor: translationKey === null ? p.accent : 'transparent',
            },
          ]}
        >
          {translationKey === null ? <Ionicons name="checkmark" size={14} color="#FFFAED" /> : null}
        </View>
      </Pressable>

      {saved.length > 0 ? (
        <>
          {sectionLabel(t('onDevice'))}
          {saved.map((e) => rowFor(e, true))}
        </>
      ) : null}
      {rest.length > 0 ? (
        <>
          {sectionLabel(t('available'))}
          {rest.map((e) => rowFor(e, false))}
        </>
      ) : null}

      <Pressable
        onPress={() => Linking.openURL(QURANENC.url)}
        accessibilityRole="link"
        style={({ pressed }) => [
          styles.source,
          { flexDirection: row, borderTopColor: p.border },
          pressed && { opacity: 0.7 },
        ]}
      >
        <T variant="caption" secondary>
          {QURANENC.name}
        </T>
        <Ionicons name="open-outline" size={13} color={p.textSecondary} />
        <Ionicons name={chevron} size={13} color={p.textSecondary} />
      </Pressable>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  note: { alignItems: 'flex-start', gap: 9, padding: 13, borderRadius: 16, borderWidth: 1 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19 },
  plain: { alignItems: 'center', gap: 12, padding: 13, borderRadius: 20, borderWidth: 1 },
  plainIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plainLabel: { fontFamily: fonts.bold, fontSize: 15.5 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  sectionHead: { alignItems: 'center', gap: 8, marginTop: 6 },
  diamond: { width: 6, height: 6, transform: [{ rotate: '45deg' }] },
  card: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  cardTop: { alignItems: 'center', gap: 12, padding: 14 },
  langTile: {
    width: 54,
    height: 54,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langName: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 24, lineHeight: 28, letterSpacing: -0.3 },
  langTitle: { fontSize: 12.5, lineHeight: 17 },
  meta: { fontSize: 11.5, lineHeight: 15 },
  inUseBadge: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 13,
    alignSelf: 'flex-start',
  },
  inUseText: { fontFamily: fonts.bold, fontSize: 11, color: '#1A1307' },
  actions: {
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  action: {
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 19,
    paddingHorizontal: 13,
    minHeight: 38,
  },
  source: { alignSelf: 'center', alignItems: 'center', gap: 4, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, width: '100%', justifyContent: 'center' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
});

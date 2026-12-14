import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURANENC, type TranslationEntry } from '@noor/quran-content';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../src/i18n';
import { useStore, useT } from '../src/store';
import { DownloadError, deleteTranslation, downloadTranslation, useCatalog, type DownloadFailure } from '../src/translations';
import { Card, Eyebrow, IconButton, T, usePalette } from '../src/ui';

const ERRORS: Record<DownloadFailure, StringKey> = {
  not_configured: 'errorNotConfigured',
  offline: 'errorOffline',
  unavailable: 'errorUnavailable',
  corrupt: 'errorCorrupt',
  storage: 'errorStorage',
};

export default function Translations() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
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

  const saved = Object.values(downloaded).sort((a, b) => a.key.localeCompare(b.key));
  const rest = catalog.entries.filter((e) => !downloaded[e.key]);

  const action = (label: string, onPress: () => void, primary?: boolean) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={[
        styles.action,
        {
          borderColor: p.accent,
          backgroundColor: primary ? p.accent : 'transparent',
        },
      ]}
    >
      <T variant="caption" color={primary ? '#1A1307' : p.text} style={{ fontFamily: fonts.bold }}>
        {label}
      </T>
    </Pressable>
  );

  const row = (entry: TranslationEntry, isSaved: boolean) => {
    const selected = translationKey === entry.key;
    const latest = isSaved && catalog.fromServer ? catalog.entries.find((e) => e.key === entry.key) : undefined;
    const error = errors[entry.key];
    return (
      <Card key={entry.key} style={[styles.card, selected && { borderColor: p.accent }]}>
        <View style={{ gap: 2 }}>
          <T variant="label">{entry.languageName}</T>
          <T variant="caption" secondary>
            {entry.title}
          </T>
          <T variant="caption" secondary style={{ fontSize: 11 }}>
            {t('version')} {entry.version} · {(entry.bytes / 1_000_000).toFixed(1)} MB
          </T>
        </View>
        <View style={styles.actions}>
          {busy[entry.key] ? (
            <>
              <ActivityIndicator color={p.accent} />
              <T variant="caption" secondary>
                {t('downloading')}
              </T>
            </>
          ) : isSaved ? (
            <>
              {selected ? (
                <View style={styles.inUse}>
                  <Ionicons name="checkmark-circle" size={18} color={p.accent} />
                  <T variant="caption" style={{ fontFamily: fonts.bold }}>
                    {t('inUse')}
                  </T>
                </View>
              ) : (
                action(t('use'), () => update({ translationKey: entry.key }), true)
              )}
              {latest && latest.sha256 !== entry.sha256 ? action(t('update'), () => download(latest)) : null}
              {action(t('remove'), () => remove(entry.key))}
            </>
          ) : (
            action(t('download'), () => download(entry), true)
          )}
        </View>
        {error ? (
          <T variant="caption" color={p.accent} accessibilityRole="alert">
            {t(ERRORS[error])}
          </T>
        ) : null}
      </Card>
    );
  };

  // The inset is outside the scroll view, so the list never runs under the status bar.
  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.md,
          paddingTop: 6,
          paddingBottom: insets.bottom + spacing.xl,
          gap: 10,
        }}
      >
        <View style={styles.header}>
          <IconButton
            icon="chevron-back"
            label={t('back')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/quran'))}
          />
          <View style={{ flex: 1 }}>
            <Eyebrow>{t('translationsSubtitle')}</Eyebrow>
            <T variant="headline">{t('translations')}</T>
          </View>
        </View>
        <T variant="caption" secondary>
          {t('translationsNote')}
        </T>
        {catalog.offline ? (
          <Pressable
            onPress={() => catalog.refetch()}
            accessibilityRole="button"
            style={[styles.notice, { backgroundColor: p.surfaceMuted }]}
          >
            <Ionicons name="cloud-offline-outline" size={18} color={p.accent} />
            <T variant="caption" style={{ flex: 1 }}>
              {t('offlineList')}
            </T>
            <Ionicons name="refresh" size={16} color={p.textSecondary} />
          </Pressable>
        ) : null}

        <Card
          onPress={() => update({ translationKey: null })}
          accessibilityLabel={t('noTranslation')}
          style={[styles.plain, translationKey === null && { borderColor: p.accent }]}
        >
          <T variant="label" style={{ flex: 1 }}>
            {t('noTranslation')}
          </T>
          {translationKey === null ? <Ionicons name="checkmark-circle" size={20} color={p.accent} /> : null}
        </Card>

        {saved.length > 0 ? (
          <>
            <Eyebrow>{t('onDevice')}</Eyebrow>
            {saved.map((e) => row(e, true))}
          </>
        ) : null}
        {rest.length > 0 ? (
          <>
            <Eyebrow>{t('available')}</Eyebrow>
            {rest.map((e) => row(e, false))}
          </>
        ) : null}

        <Pressable
          onPress={() => Linking.openURL(QURANENC.url)}
          accessibilityRole="link"
          style={{ alignItems: 'center', paddingTop: spacing.md }}
        >
          <T variant="caption" secondary>
            {QURANENC.name}
          </T>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  card: { gap: 10 },
  plain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 36,
  },
  action: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  inUse: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
  },
});

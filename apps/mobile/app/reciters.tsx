import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import type { Reciter } from '@noor/quran-content';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteRecitations, useReciters } from '../src/audio';
import { useStore, useT } from '../src/store';
import { DownloadError } from '../src/translations';
import { Eyebrow, IconButton, Loading, Pattern, T, goldBackground, heroBackground, softShadow, usePalette } from '../src/ui';

export default function Reciters() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { language, reciter, recitations, update } = useStore();
  const query = useReciters(language);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/quran'));

  // Offline, offer the chosen reciter and those with downloads.
  const kept = new Map<number, Reciter>();
  for (const r of Object.values(recitations)) kept.set(r.reciter.id, r.reciter);
  if (reciter) kept.set(reciter.id, reciter);
  const list = query.data ?? [...kept.values()];
  const reason = query.error instanceof DownloadError ? query.error.reason : null;
  const notice = reason === 'not_configured' ? 'audioNotConfigured' : reason === 'unavailable' ? 'audioUnavailable' : 'recitersOffline';

  const initials = (name: string) =>
    name
      .replace(/\b(al|el|as|ash|ar|ad)[-‑]/gi, '')
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('');

  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.md,
          paddingTop: 6,
          paddingBottom: insets.bottom + spacing.xl,
          gap: spacing.md,
        }}
      >
        <View style={styles.header}>
          <IconButton icon="chevron-back" label={t('back')} onPress={back} />
          <View style={{ flex: 1 }}>
            <Eyebrow>{t('recitersSubtitle')}</Eyebrow>
            <T variant="headline">{t('reciters')}</T>
          </View>
        </View>

        {/* The voice in use, set apart like the hero cards on the tabs. */}
        <View style={[styles.hero, { backgroundImage: heroBackground(p), boxShadow: softShadow(p) }]}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Pattern rows={4} cols={8} />
          </View>
          <View style={[styles.heroMedal, { backgroundImage: goldBackground }]}>
            <Ionicons name="mic" size={26} color="#1A1307" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="eyebrow" color={p.onHeroSecondary} style={{ textTransform: 'uppercase' }}>
              {t('recitersCurrent')}
            </T>
            <T variant="title" color={p.onHero} numberOfLines={2}>
              {reciter?.name ?? t('recitersNone')}
            </T>
            {reciter?.style ? (
              <T variant="caption" color={p.onHeroSecondary}>
                {reciter.style}
              </T>
            ) : null}
          </View>
          <View style={styles.wave} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[10, 18, 26, 14, 22, 8].map((h, i) => (
              <View key={i} style={[styles.waveBar, { height: h, backgroundColor: i % 2 ? '#C69C58' : '#E8CF9C' }]} />
            ))}
          </View>
        </View>

        <View style={[styles.note, { backgroundColor: `${p.accent}14`, borderColor: `${p.accent}33` }]}>
          <Ionicons name="wifi-outline" size={16} color={p.accent} />
          <T variant="caption" style={{ flex: 1 }}>
            {t('recitersNote')}
          </T>
        </View>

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

        <View style={styles.sectionHead}>
          <T variant="title" style={{ fontSize: 17 }}>
            {t('recitersAll')}
          </T>
          {list.length ? (
            <View style={[styles.count, { backgroundColor: p.surfaceMuted }]}>
              <T variant="caption" style={{ fontFamily: fonts.bold, fontSize: 12 }}>
                {list.length}
              </T>
            </View>
          ) : null}
        </View>

        {query.isPending ? <Loading /> : null}
        {list.length ? (
          <View style={[styles.list, { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) }]}>
            {list.map((r, index) => {
              const keys = Object.keys(recitations).filter((k) => k.startsWith(`${r.id}:`));
              const selected = reciter?.id === r.id;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => {
                    update({ reciter: r });
                    back();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={r.style ? `${r.name}, ${r.style}` : r.name}
                  style={({ pressed }) => [
                    styles.row,
                    index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
                    selected && { backgroundColor: `${p.accent}0F` },
                    pressed && { backgroundColor: p.surfaceMuted },
                  ]}
                >
                  <View
                    style={[
                      styles.avatar,
                      selected
                        ? { backgroundImage: goldBackground }
                        : { backgroundColor: p.surfaceMuted, borderWidth: 1, borderColor: p.border },
                    ]}
                  >
                    <T variant="label" color={selected ? '#1A1307' : p.primary} style={{ fontSize: 15 }}>
                      {initials(r.name) || '•'}
                    </T>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <T variant="label" numberOfLines={2}>
                      {r.name}
                    </T>
                    <View style={styles.tags}>
                      {r.style ? (
                        <View style={[styles.tag, { backgroundColor: p.surfaceMuted }]}>
                          <Ionicons name={/muallim|teach/i.test(r.style) ? 'school-outline' : 'musical-notes-outline'} size={11} color={p.textSecondary} />
                          <T variant="caption" secondary style={{ fontSize: 12 }}>
                            {r.style}
                          </T>
                        </View>
                      ) : null}
                      {keys.length ? (
                        <View style={[styles.tag, { backgroundColor: `${p.primary}14` }]}>
                          <Ionicons name="cloud-done-outline" size={11} color={p.primary} />
                          <T variant="caption" color={p.primary} style={{ fontSize: 12, fontFamily: fonts.semibold }}>
                            {t('onDevice')}: {keys.length}
                          </T>
                        </View>
                      ) : null}
                    </View>
                    {keys.length ? (
                      <Pressable onPress={() => deleteRecitations(keys)} accessibilityRole="button" hitSlop={8} style={styles.delete}>
                        <Ionicons name="trash-outline" size={12} color={p.accent} />
                        <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, fontSize: 12 }}>
                          {t('deleteDownload')}
                        </T>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={[styles.radio, { borderColor: selected ? p.accent : p.border }]}>
                    {selected ? <View style={[styles.radioDot, { backgroundImage: goldBackground }]} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={{ alignItems: 'center', gap: 8, paddingTop: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.rule, { backgroundColor: `${p.accent}55` }]} />
            <View style={[styles.diamond, { backgroundColor: p.accent }]} />
            <View style={[styles.rule, { backgroundColor: `${p.accent}55` }]} />
          </View>
          <T variant="caption" secondary style={{ fontSize: 12 }}>
            Quran Foundation
          </T>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: spacing.md, paddingVertical: 20, borderRadius: radius.lg, overflow: 'hidden' },
  heroMedal: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 20px rgba(198, 156, 88, 0.45)' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 28 },
  waveBar: { width: 3, borderRadius: 2 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  count: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  list: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: spacing.md, paddingVertical: 14 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  delete: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  rule: { width: 48, height: 1 },
  diamond: { width: 6, height: 6, transform: [{ rotate: '45deg' }] },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
  },
});

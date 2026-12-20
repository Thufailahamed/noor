import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURANENC } from '@noor/quran-content';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { track } from '../src/analytics/service';
import type { StringKey } from '../src/i18n';
import { Chips, Note, SubScreen, Toggle, useDirection } from '../src/kit';
import { ayahShareUrl } from '../src/links';
import { useQuran } from '../src/quran';
import { shareAsText, shareAyahLink, takePendingShare, type ShareInput } from '../src/reader';
import { LOOKS, ShareCard, type CardRef, type ShareCardContent } from '../src/share-card';
import { CARD_FORMATS, CARD_THEMES, DESIGN_WIDTH, EXPORT_WIDTH, cardHeight, formatFor, type CardFormat, type CardTheme } from '../src/share-card-layout';
import { useStore, useT } from '../src/store';
import { Button, T, usePalette } from '../src/ui';

const THEME_LABEL: Record<CardTheme, StringKey> = {
  emerald: 'shareThemeEmerald',
  parchment: 'shareThemeParchment',
  midnight: 'shareThemeMidnight',
  dawn: 'shareThemeDawn',
};
const FORMAT_LABEL: Record<CardFormat, StringKey> = { square: 'shareFormatSquare', portrait: 'shareFormatPortrait', story: 'shareFormatStory' };

/** Opened by `shareAyah` and `shareReflection`: a preview of the card, its look, and the share buttons. */
export default function ShareScreen() {
  const t = useT();
  const [input] = useState<ShareInput | null>(takePendingShare);
  // Nothing to share (opened from a stale link or after a reload): go back.
  useEffect(() => {
    if (!input) router.back();
  }, [input]);
  if (!input) return null;
  return (
    <SubScreen illustration="share-social" eyebrow={t('shareCardSubtitle')} title={t(input.reflection ? 'shareReflection' : 'shareCard')} fallback="/home">
      <Composer input={input} />
    </SubScreen>
  );
}

function Composer({ input }: { input: ShareInput }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const { width } = useWindowDimensions();
  const quran = useQuran();
  const prefs = useStore((s) => s.shareCard);
  const edition = useStore((s) => (s.translationKey ? s.downloaded[s.translationKey] : undefined));
  const card = useRef<CardRef>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<StringKey | null>(null);
  const setPrefs = (patch: Partial<typeof prefs>) => useStore.setState((s) => ({ shareCard: { ...s.shareCard, ...patch } }));

  const surah = quran.data?.surahs[input.surah - 1];
  const content: ShareCardContent = {
    kind: input.reflection ? 'reflection' : 'ayah',
    surah: input.surah,
    ayah: input.ayah,
    surahName: input.surahName,
    surahArabic: surah?.nameArabic,
    arabic: input.arabic,
    meaning: input.meaning,
    meaningCredit: edition ? `${edition.title}, v${edition.version} · ${QURANENC.name}` : QURANENC.name,
    reflection: input.reflection,
  };
  const showMeaning = prefs.showMeaning && Boolean(input.meaning);
  // A long ayah moves to a taller card rather than shrinking out of reach.
  const format = formatFor({ arabic: content.arabic, meaning: showMeaning ? content.meaning : undefined, reflection: content.reflection }, prefs.format);
  const grown = format !== prefs.format;

  const available = Math.min(width, 720) - 2 * spacing.lg;
  const scale = Math.min(1, available / DESIGN_WIDTH);
  const [measured, setMeasured] = useState(cardHeight(format));

  const shareImage = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile', width: EXPORT_WIDTH });
      track('share_card_shared', { kind: content.kind, theme: prefs.theme, format });
      const link = ayahShareUrl(input.surah, input.ayah);
      const caption = `${input.surahName} ${input.surah}:${input.ayah} — ${t('shareReadInNoor')}: ${link}`;
      if (Platform.OS === 'ios') {
        // iOS share sheet attaches both the rendered card image and the clickable app/store link.
        await Share.share({ url: uri, message: caption });
      } else {
        if (!(await Sharing.isAvailableAsync())) throw new Error('unavailable');
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: caption });
      }
    } catch (error) {
      // An app built before the image modules were added has no native side for them.
      setProblem(String(error).includes('unavailable') || String(error).includes('native') ? 'shareUnavailable' : 'shareFailed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {/* The card is laid out at full size and scaled down to fit; the capture is of the full-size card. */}
      <View style={{ width: DESIGN_WIDTH * scale, height: measured * scale, alignSelf: 'center' }}>
        <View
          style={[styles.preview, { width: DESIGN_WIDTH, transform: [{ scale }], transformOrigin: 'top left' }]}
          onLayout={(e) => setMeasured(e.nativeEvent.layout.height)}
        >
          <ShareCard
            ref={card}
            content={content}
            labels={{ reflection: t('shareReflectionBy'), textCredit: t('shareTextCredit') }}
            theme={prefs.theme}
            format={format}
            showMeaning={showMeaning}
          />
        </View>
      </View>
      {grown ? <Note icon="resize-outline">{t('shareGrown')}</Note> : null}

      <View style={{ gap: spacing.sm }}>
        <T variant="label" style={{ textAlign: align }}>
          {t('shareTheme')}
        </T>
        <View style={{ flexDirection: row, gap: spacing.sm }}>
          {CARD_THEMES.map((theme) => {
            const selected = prefs.theme === theme;
            return (
              <Pressable
                key={theme}
                onPress={() => setPrefs({ theme })}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={t(THEME_LABEL[theme])}
                style={({ pressed }) => [styles.swatchWrap, { borderColor: selected ? p.accent : 'transparent' }, pressed && { opacity: 0.8 }]}
              >
                <View style={[styles.swatch, { backgroundImage: LOOKS[theme].background }]}>
                  <Ionicons name={selected ? 'checkmark' : 'sparkles-outline'} size={16} color={LOOKS[theme].gold} />
                </View>
                <T variant="caption" style={{ fontFamily: fonts.semibold, fontSize: 11 }} numberOfLines={1}>
                  {t(THEME_LABEL[theme])}
                </T>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <T variant="label" style={{ textAlign: align }}>
          {t('shareFormat')}
        </T>
        <Chips options={CARD_FORMATS.map((key) => ({ key, label: t(FORMAT_LABEL[key]) }))} value={prefs.format} onChange={(f) => setPrefs({ format: f })} />
      </View>

      {input.meaning ? <Toggle label={t('shareShowMeaning')} icon="language-outline" value={prefs.showMeaning} onChange={(v) => setPrefs({ showMeaning: v })} /> : null}

      {problem ? (
        <T variant="caption" color={p.accent} accessibilityRole="alert" style={{ textAlign: 'center' }}>
          {t(problem)}
        </T>
      ) : null}
      {busy ? (
        <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
          <ActivityIndicator color={p.accent} />
          <T secondary>{t('shareSaving')}</T>
        </View>
      ) : (
        <Button tone="gold" icon="image-outline" label={t('shareImage')} onPress={() => void shareImage()} />
      )}
      <View style={{ flexDirection: row, gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button quiet label={t('shareText')} onPress={() => shareAsText(input, t('shareReadInNoor'))} />
        </View>
        <View style={{ flex: 1 }}>
          <Button quiet icon="link-outline" label={t('shareLinkAction')} onPress={() => shareAyahLink(input, t('shareReadInNoor'))} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { borderRadius: radius.md, overflow: 'hidden', boxShadow: '0px 20px 44px rgba(0, 0, 0, 0.28)' },
  swatchWrap: { flex: 1, alignItems: 'center', gap: 6, padding: 4, borderRadius: radius.md, borderWidth: 1.5 },
  swatch: { width: '100%', aspectRatio: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});

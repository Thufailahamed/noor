/** Study mode layers under each ayah: word by word, transliteration and a short explanation. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius } from '@noor/design-system';
import { QURAN_FONT, type AyahWords } from '@noor/quran-content';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useStore, useT } from './store';
import { pickTafsir, useTafsir, useTafsirSources } from './tafsir';
import { T, usePalette } from './ui';

/** Words laid out right to left, each with its meaning underneath. */
export function WordByWord({ words, size, transliteration }: { words: AyahWords['words']; size: number; transliteration: boolean }) {
  const p = usePalette();
  const [active, setActive] = useState<number | null>(null);
  return (
    <View style={styles.words}>
      {words.map((w) => {
        const on = active === w.position;
        return (
          <Pressable
            key={w.position}
            onPress={() => setActive(on ? null : w.position)}
            accessibilityRole="button"
            accessibilityLabel={w.translation ?? w.text}
            style={[styles.word, { backgroundColor: on ? `${p.accent}1F` : p.surfaceMuted, borderColor: on ? p.accent : 'transparent' }]}
          >
            <T style={{ fontFamily: QURAN_FONT.family, fontSize: size * 0.72, lineHeight: size * 1.55, textAlign: 'center' }}>{w.text}</T>
            {transliteration && w.transliteration ? (
              <T variant="caption" color={p.accent} style={{ fontSize: 11, lineHeight: 14, fontFamily: fonts.semibold, textAlign: 'center' }}>
                {w.transliteration}
              </T>
            ) : null}
            {w.translation ? (
              <T variant="caption" secondary style={{ fontSize: 11.5, lineHeight: 15, textAlign: 'center', fontFamily: undefined }}>
                {w.translation}
              </T>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The first paragraphs of the chosen tafsir, opened on demand, with a link to the full commentary. */
export function InlineExplanation({ surah, ayah }: { surah: number; ayah: number }) {
  const p = usePalette();
  const t = useT();
  const language = useStore((s) => s.language);
  const chosen = useStore((s) => s.tafsir);
  const [open, setOpen] = useState(false);
  const sources = useTafsirSources(language);
  const source = pickTafsir(sources.data, chosen, language);
  const tafsir = useTafsir(open ? source?.id : undefined, surah, ayah);
  const text = tafsir.data?.blocks
    .filter((b) => b.kind === 'text')
    .map((b) => b.text)
    .join('\n\n');
  const short = text && text.length > 700 ? `${text.slice(0, 700).trimEnd()}…` : text;
  const rtl = text ? (text.match(/[؀-ۿ]/g)?.length ?? 0) > text.length / 2 : false;
  const latin = text ? !/[Ͱ-῿⺀-﷿]/.test(text) : true;
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={() => {
          setOpen((o) => !o);
          if (!open) useStore.getState().recordTafsirView();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={6}
        style={[styles.toggle, { backgroundColor: `${p.accent}14` }]}
      >
        <Ionicons name="reader-outline" size={13} color={p.accent} />
        <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, fontSize: 12 }}>
          {t('explanation')}
        </T>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={13} color={p.accent} />
      </Pressable>
      {open ? (
        <View style={[styles.panel, { borderColor: p.accent }]}>
          {sources.isPending || tafsir.isPending ? (
            <ActivityIndicator color={p.accent} style={{ alignSelf: 'flex-start' }} />
          ) : sources.isError || tafsir.isError || !source ? (
            <T variant="caption" secondary>
              {t('explanationOffline')}
            </T>
          ) : short ? (
            <>
              <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                {source.name}
              </T>
              <T
                selectable
                variant="body"
                style={[
                  { fontSize: 14.5, lineHeight: 23 },
                  rtl ? { writingDirection: 'rtl', textAlign: 'right', fontFamily: undefined } : latin ? null : { fontFamily: undefined },
                ]}
              >
                {short}
              </T>
            </>
          ) : (
            <T variant="caption" secondary>
              {t('tafsirNone')}
            </T>
          )}
          <Pressable onPress={() => router.push({ pathname: '/tafsir', params: { surah, ayah } })} accessibilityRole="link" hitSlop={6}>
            <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
              {t('readFullTafsir')} →
            </T>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  word: { alignItems: 'center', paddingHorizontal: 8, paddingTop: 2, paddingBottom: 6, borderRadius: radius.sm, borderWidth: 1, maxWidth: 160 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  panel: { borderLeftWidth: 2, paddingLeft: 12, gap: 6 },
});

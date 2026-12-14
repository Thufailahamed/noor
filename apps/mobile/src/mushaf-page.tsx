/**
 * One printed mushaf page, drawn to look like a page of a bound book: paper with a shadow toward the spine,
 * stacked page edges on the outer side, an illuminated double frame, surah cartouches, gilded ayah markers
 * and the page number in the bottom margin. The text is scaled to fill the frame the way a printed page does.
 */
import { dark, light, night, sepia, spacing, type Palette } from '@noor/design-system';
import {
  QURAN_FONT,
  arabicNumber,
  containing,
  pageAyahs,
  splitBasmalah,
  startsQuarter,
  type AyahRef,
} from '@noor/quran-content';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { useQuran } from './quran';
import { useScript } from './reader';
import { useT } from './store';
import { T, usePalette } from './ui';

type QuranData = NonNullable<ReturnType<typeof useQuran>['data']>;

export interface BookTones {
  /** The page itself. */
  paper: string;
  /** The stacked page edges behind it. */
  edge: string;
  /** What the book rests on: the screen around the page. */
  desk: string;
  /** Shadow toward the spine and around the page. */
  shade: string;
  /** Faint darkening at the paper's edges. */
  vignette: string;
  dark: boolean;
}

/** Paper and shading for each reader theme. */
export function bookTones(p: Palette): BookTones {
  if (p === dark) return { paper: '#131A16', edge: '#1C2520', desk: '#060908', shade: 'rgba(0,0,0,0.6)', vignette: 'rgba(0,0,0,0.35)', dark: true };
  if (p === night) return { paper: '#0C0C0B', edge: '#1A1917', desk: '#000000', shade: 'rgba(0,0,0,0.8)', vignette: 'rgba(0,0,0,0.4)', dark: true };
  if (p === sepia) return { paper: '#FAF0D9', edge: '#EAD9B6', desk: '#DCC9A3', shade: 'rgba(96,64,20,0.26)', vignette: 'rgba(150,105,40,0.12)', dark: false };
  if (p === light) return { paper: '#FDF9EF', edge: '#EEE4CF', desk: '#E8DECA', shade: 'rgba(100,72,30,0.22)', vignette: 'rgba(150,110,50,0.09)', dark: false };
  return { paper: p.surface, edge: p.surfaceMuted, desk: p.background, shade: 'rgba(0,0,0,0.25)', vignette: 'rgba(0,0,0,0.08)', dark: false };
}

export interface MushafPageProps {
  data: QuranData;
  page: number;
  size: number;
  highlight: AyahRef | null;
  playing: AyahRef | null;
  bookmarks: AyahRef[];
  onAyah: (ref: AyahRef) => void;
  onToggleChrome: () => void;
  /** Whether this page sits beside another one in a two-page spread. */
  spread: boolean;
}

const same = (a: AyahRef | null, b: AyahRef) => a !== null && a.surah === b.surah && a.ayah === b.ayah;

/** Smallest share of the chosen text size used to fit a long page. */
const MIN_SCALE = 0.6;
/** Tightest line spacing used before the text is made smaller. */
const MIN_SPREAD = 0.86;
/** Most extra line spacing used to fill a short page. */
const MAX_SPREAD = 1.5;

/** A small gilded diamond. */
function Diamond({ size, color, fill }: { size: number; color: string; fill?: string }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        transform: [{ rotate: '45deg' }],
        borderWidth: 1,
        borderColor: color,
        backgroundColor: fill ?? 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: size * 0.34, height: size * 0.34, backgroundColor: color }} />
    </View>
  );
}

/** Rosette at a corner of the frame. */
function Corner({ gold, paper, at }: { gold: string; paper: string; at: 'tl' | 'tr' | 'bl' | 'br' }) {
  const pos = { top: at[0] === 't' ? -7 : undefined, bottom: at[0] === 'b' ? -7 : undefined, left: at[1] === 'l' ? -7 : undefined, right: at[1] === 'r' ? -7 : undefined };
  return (
    <View pointerEvents="none" style={[styles.corner, pos]}>
      <Diamond size={14} color={gold} fill={paper} />
    </View>
  );
}

/** The illuminated border: a gold rule, a hatched band, a fine inner rule. */
function Frame({ gold, paper, children }: { gold: string; paper: string; children: ReactNode }) {
  return (
    <View style={[styles.frameOuter, { borderColor: gold }]}>
      <View
        style={[
          styles.frameBand,
          {
            borderColor: `${gold}AA`,
            backgroundColor: `${gold}1F`,
            backgroundImage: `repeating-linear-gradient(45deg, ${gold}38 0px, ${gold}38 1.5px, transparent 1.5px, transparent 5px)`,
          },
        ]}
      >
        <View style={[styles.frameInner, { borderColor: `${gold}CC`, backgroundColor: paper }]}>{children}</View>
      </View>
      <Corner gold={gold} paper={paper} at="tl" />
      <Corner gold={gold} paper={paper} at="tr" />
      <Corner gold={gold} paper={paper} at="bl" />
      <Corner gold={gold} paper={paper} at="br" />
    </View>
  );
}

/** Surah title cartouche: revelation place on the right, ayah count on the left, as printed. */
function SurahCartouche({ name, place, ayahs, size, gold, ink, paper }: { name: string; place: string; ayahs: number; size: number; gold: string; ink: string; paper: string }) {
  const label = { fontFamily: QURAN_FONT.family, fontSize: Math.max(11, size * 0.42), lineHeight: Math.max(22, size * 0.9), color: gold };
  return (
    <View
      style={[
        styles.cartouche,
        {
          borderColor: gold,
          backgroundColor: `${gold}1A`,
          backgroundImage: `repeating-linear-gradient(-45deg, ${gold}2A 0px, ${gold}2A 1px, transparent 1px, transparent 6px)`,
        },
      ]}
    >
      <View style={[styles.cartoucheRule, { borderColor: `${gold}99` }]} pointerEvents="none" />
      <View style={styles.cartoucheSide}>
        <Diamond size={7} color={gold} />
        <Text style={label}>{place === 'Medinan' || place === 'madinah' ? 'مدنية' : 'مكية'}</Text>
      </View>
      <View style={[styles.cartoucheName, { borderColor: gold, backgroundColor: paper }]}>
        <Text style={{ fontFamily: QURAN_FONT.family, fontSize: size * 0.82, lineHeight: size * 1.7, color: ink }}>سورة {name}</Text>
      </View>
      <View style={[styles.cartoucheSide, { flexDirection: 'row' }]}>
        <Diamond size={7} color={gold} />
        <Text style={label}>آياتها {arabicNumber(ayahs)}</Text>
      </View>
    </View>
  );
}

export const MushafPage = memo(function MushafPage({ data, page, size, highlight, playing, bookmarks, onAyah, onToggleChrome, spread }: MushafPageProps) {
  const p = usePalette();
  const t = useT();
  const book = bookTones(p);
  const gold = p.accent;
  const ayahs = pageAyahs(data.pages, page);
  const surahs = [...new Set(ayahs.map((a) => a.surah))];
  const script = useScript([1, ...surahs]);
  const first = ayahs[0]!;
  const juz = containing(data.juzs, first.surah, first.ayah);
  const sajdaOnPage = data.sajdas.find((s) => ayahs.some((a) => a.surah === s.surah && a.ayah === s.ayah));
  const opening = page <= 2;
  // Odd pages are right-hand pages: the spine is on their left. Even pages are the reverse.
  const rightHand = page % 2 === 1;

  const textOf = (ref: AyahRef) => script.verses[ref.surah]?.[ref.ayah - 1] ?? data.verses[ref.surah - 1]![ref.ayah - 1]!;
  const indopak = script.script === 'indopak' && Boolean(script.verses[surahs[0]!]);
  const groups = surahs.map((surah) => ({ surah, ayahs: ayahs.filter((a) => a.surah === surah) }));

  // Fit the text to the frame: shrink a long page, open up the lines of a short one.
  const [fit, setFit] = useState({ scale: 1, spread: 1, ready: false });
  const box = useRef(0);
  const content = useRef(0);
  const tries = useRef(0);
  useEffect(() => {
    tries.current = 0;
    setFit({ scale: 1, spread: 1, ready: false });
    // onLayout fires only when a size changes. If the page was already measured at these sizes, nothing
    // fires after the reset and the text would stay hidden, so fit again from the last measurements,
    // and show the text regardless if fitting has not settled shortly after.
    const frame = requestAnimationFrame(() => settle());
    const fallback = setTimeout(() => setFit((f) => (f.ready ? f : { ...f, ready: true })), 400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fallback);
    };
    // settle reads refs only; it is safe to use the render's copy.
  }, [size, page, indopak, script.loading]);

  const settle = () => {
    const avail = box.current;
    const used = content.current;
    if (!avail || !used) return;
    setFit((f) => {
      const done = { ...f, ready: true };
      if (tries.current >= 12) return done;
      tries.current += 1;
      if (used > avail + 1) {
        if (f.spread > MIN_SPREAD) return { ...f, spread: Math.max(MIN_SPREAD, f.spread * (avail / used) * 0.99) };
        if (f.scale > MIN_SCALE) return { ...f, scale: Math.max(MIN_SCALE, f.scale * Math.min(0.97, Math.sqrt(avail / used))) };
        return done;
      }
      if (!opening && used < avail * 0.95 && f.spread < MAX_SPREAD) {
        return { ...f, spread: Math.min(MAX_SPREAD, f.spread * (1 + ((avail - used) / used) * 0.9)) };
      }
      return done;
    });
  };
  const onBox = (e: LayoutChangeEvent) => {
    box.current = e.nativeEvent.layout.height;
    settle();
  };
  const onContent = (e: LayoutChangeEvent) => {
    content.current = e.nativeEvent.layout.height;
    settle();
  };

  const fontSize = size * fit.scale;
  const lineHeight = fontSize * 2.05 * fit.spread;
  const overflow = fit.ready && fit.scale <= MIN_SCALE && content.current > box.current + 1;

  const marginText = { fontFamily: QURAN_FONT.family, fontSize: 13, lineHeight: 24, color: gold };

  const body = groups.map((group) => {
    const begins = group.ayahs[0]!.ayah === 1;
    const surahInfo = data.surahs[group.surah - 1]!;
    const firstText = textOf(group.ayahs[0]!);
    // Indo-Pak text from the provider does not carry the basmalah inside ayah 1.
    const split = begins && !indopak ? splitBasmalah(group.surah, 1, firstText) : { basmalah: null, rest: firstText };
    const showBasmalah = begins && group.surah !== 1 && group.surah !== 9;
    const basmalah = split.basmalah ?? (showBasmalah ? textOf({ surah: 1, ayah: 1 }) : null);

    const text = (
      <Text
        style={{
          fontFamily: QURAN_FONT.family,
          fontSize,
          lineHeight,
          color: p.text,
          textAlign: opening ? 'center' : 'justify',
          writingDirection: 'rtl',
        }}
      >
        {group.ayahs.map((ref, i) => {
          const live = same(playing, ref);
          const chosen = same(highlight, ref);
          const saved = bookmarks.some((b) => b.surah === ref.surah && b.ayah === ref.ayah);
          const quarter = startsQuarter(data.quarters, ref.surah, ref.ayah) && !(ref.surah === 1 && ref.ayah === 1);
          return (
            <Text
              key={ref.ayah}
              onPress={() => onAyah(ref)}
              onLongPress={() => onAyah(ref)}
              suppressHighlighting
              accessibilityRole="button"
              accessibilityLabel={`${surahInfo.nameSimple} ${ref.surah}:${ref.ayah}`}
              style={live ? { backgroundColor: `${gold}40` } : chosen ? { backgroundColor: `${gold}24` } : undefined}
            >
              {quarter ? <Text style={{ color: gold }}>{'۞ '}</Text> : null}
              {i === 0 ? split.rest : textOf(ref)}
              <Text style={{ color: saved ? p.primary : gold }}>
                {' ۝'}
                {arabicNumber(ref.ayah)}
              </Text>{' '}
            </Text>
          );
        })}
      </Text>
    );

    const basmalahLine =
      basmalah && showBasmalah ? (
        <Text style={{ fontFamily: QURAN_FONT.family, fontSize: fontSize * 0.95, lineHeight: fontSize * 2.05, color: p.text, textAlign: 'center' }}>
          {basmalah}
        </Text>
      ) : null;

    return (
      <View key={group.surah}>
        {begins ? (
          <SurahCartouche name={surahInfo.nameArabic} place={surahInfo.revelationPlace} ayahs={surahInfo.ayahCount} size={fontSize} gold={gold} ink={p.text} paper={book.paper} />
        ) : null}
        {opening ? (
          // The two opening pages are set inside an oval medallion, as in printed mushafs.
          <View style={[styles.medallion, { borderColor: gold }]}>
            <View style={[styles.medallionInner, { borderColor: `${gold}88`, backgroundColor: `${gold}0D` }]}>
              {basmalahLine}
              {text}
            </View>
          </View>
        ) : (
          <>
            {basmalahLine}
            {text}
          </>
        )}
      </View>
    );
  });

  const outer = rightHand ? 'right' : 'left';
  const spine = rightHand ? 'left' : 'right';

  return (
    <View style={[styles.slot, { backgroundColor: book.desk }, spread ? { [`padding${spine === 'left' ? 'Left' : 'Right'}`]: 0 } : null]}>
      {/* Page edges of the rest of the book, stacked on the outer side. */}
      {[3, 2, 1].map((n) => (
        <View
          key={n}
          pointerEvents="none"
          style={[
            styles.edge,
            {
              top: 6 + n * 1.5,
              bottom: 6 + n * 1.5,
              [outer]: (spread ? 6 : 10) - n * 2.2,
              [spine]: spread ? 0 : 14,
              backgroundColor: book.edge,
              borderColor: book.dark ? '#00000080' : `${gold}40`,
            },
          ]}
        />
      ))}
      <Pressable
        onPress={onToggleChrome}
        accessible={false}
        style={[
          styles.sheet,
          {
            [`margin${outer === 'left' ? 'Left' : 'Right'}`]: spread ? 6 : 10,
            [`margin${spine === 'left' ? 'Left' : 'Right'}`]: spread ? 0 : 14,
            backgroundColor: book.paper,
            [`border${outer === 'left' ? 'TopLeft' : 'TopRight'}Radius`]: 4,
            [`border${outer === 'left' ? 'BottomLeft' : 'BottomRight'}Radius`]: 4,
            boxShadow: `0px 2px 10px ${book.shade}`,
            backgroundImage: [
              `linear-gradient(to ${outer}, ${book.shade} 0%, transparent ${spread ? 9 : 6}%)`,
              `radial-gradient(ellipse at center, transparent 62%, ${book.vignette} 100%)`,
            ].join(', '),
          },
        ]}
      >
        {/* Running header in the top margin: surah on the right, juz on the left. */}
        <View style={styles.running}>
          <Text style={marginText}>{data.surahs[first.surah - 1]!.nameArabic}</Text>
          {sajdaOnPage ? (
            <View style={[styles.sajda, { borderColor: `${gold}88` }]}>
              <Text style={[marginText, { fontSize: 11, lineHeight: 20 }]}>سجدة</Text>
            </View>
          ) : null}
          <Text style={marginText}>الجزء {arabicNumber(juz)}</Text>
        </View>

        <Frame gold={gold} paper={book.paper}>
          <ScrollView
            onLayout={onBox}
            scrollEnabled={overflow}
            contentContainerStyle={styles.bodyContainer}
            showsVerticalScrollIndicator={false}
            style={{ opacity: fit.ready ? 1 : 0 }}
          >
            <View onLayout={onContent}>
              {body}
              {script.failed ? (
                <T variant="caption" secondary style={{ textAlign: 'center', marginTop: spacing.sm }}>
                  {t('scriptFallback')}
                </T>
              ) : null}
            </View>
          </ScrollView>
        </Frame>

        {/* Page number in the bottom margin. */}
        <View style={styles.folio}>
          <View style={[styles.folioRule, { backgroundColor: `${gold}66` }]} />
          <Diamond size={6} color={gold} />
          <View style={[styles.folioBadge, { borderColor: gold, backgroundColor: book.paper }]}>
            <Text style={[marginText, { color: p.text, fontSize: 14 }]}>{arabicNumber(page)}</Text>
          </View>
          <Diamond size={6} color={gold} />
          <View style={[styles.folioRule, { backgroundColor: `${gold}66` }]} />
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  slot: { flex: 1, paddingVertical: 6 },
  edge: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, borderRadius: 3 },
  sheet: { flex: 1, paddingHorizontal: 12, paddingTop: 2, paddingBottom: 4 },
  running: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10 },
  sajda: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8 },
  frameOuter: { flex: 1, borderWidth: 1.5, padding: 2 },
  frameBand: { flex: 1, borderWidth: 1, padding: 5 },
  frameInner: { flex: 1, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  corner: { position: 'absolute', width: 14, height: 14 },
  bodyContainer: { flexGrow: 1, justifyContent: 'center' },
  cartouche: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, marginVertical: 6, paddingHorizontal: 8, paddingVertical: 3 },
  cartoucheRule: { position: 'absolute', top: 2, bottom: 2, left: 2, right: 2, borderWidth: 1 },
  cartoucheSide: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, minWidth: 64 },
  cartoucheName: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 20 },
  medallion: { borderWidth: 2, borderRadius: '50%', padding: 4, marginTop: 4 },
  medallionInner: { borderWidth: 1, borderStyle: 'dashed', borderRadius: '50%', paddingHorizontal: '13%', paddingVertical: '12%' },
  folio: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 4, paddingHorizontal: 24 },
  folioRule: { flex: 1, height: 1 },
  folioBadge: { minWidth: 40, alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10 },
});

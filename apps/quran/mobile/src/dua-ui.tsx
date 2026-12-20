import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { chapterOfDua, type Dua, type DuaArt, duaMeaning, type Dhikr } from '@noor/lifestyle';
import { QURAN_FONT, localDay, TRANSLATIONS } from '@noor/quran-content';
import { router, Stack, useIsFocused } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  Image,
  Pressable,
  Share,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { fill } from './i18n-life';
import { Art3D, Icon3D } from './icon-3d';
import { useQuran } from './quran';
import { useStore, useT } from './store';
import { useTranslation } from './translations';
import { paper } from './reading-theme';
import type { ComponentType } from 'react';
import { StatusBar } from 'expo-status-bar';
import { PaletteContext, T, usePalette, type IconName } from './ui';

export function withDuaTheme(Screen: ComponentType, lightStatus = true) {
  return function DuaRoute() {
    const focused = useIsFocused();
    const statusBarStyle = lightStatus ? 'light' : 'dark';
    return (
      <PaletteContext.Provider value={paper}>
        {focused ? <StatusBar style={statusBarStyle} /> : null}
        <Stack.Screen options={{ statusBarStyle }} />
        <Screen />
      </PaletteContext.Provider>
    );
  };
}
export const DUA_GREEN = '#105745';

/** Fills its parent with a photo, cropped to cover. It measures the parent and sizes the image in exact points:
 * with only percentages or an absolute fill, bundled photos drew at full size and showed a zoomed-in corner. */
export function PhotoFill({ source }: { source: ImageSourcePropType }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!size || size.width !== width || size.height !== height) setSize({ width, height });
      }}
    >
      {size ? (
        <Image source={source} resizeMode="cover" style={{ width: size.width, height: size.height }} />
      ) : null}
    </View>
  );
}
export const DUA_CARD = paper.surface;
export const DUA_CHIP = paper.surfaceMuted;
export const DUA_LINE = paper.border;
export const DUA_MUTED = paper.textSecondary;

const RECENTS_MAX = 20;

/** Saving, history and today's progress for duas, all kept on the device. Plain functions: safe in effects. */
export const duaActions = {
  toggleBookmark(id: string) {
    const { duaBookmarks: saved, update } = useStore.getState();
    update({ duaBookmarks: saved.includes(id) ? saved.filter((x) => x !== id) : [id, ...saved] });
  },
  opened(id: string) {
    const { duaRecents: recents, update } = useStore.getState();
    update({ duaRecents: [id, ...recents.filter((x) => x !== id)].slice(0, RECENTS_MAX) });
  },
  markRead(id: string) {
    const today = localDay(new Date());
    const { duaRead: read, update } = useStore.getState();
    const ids = read.day === today ? read.ids : [];
    if (!ids.includes(id)) update({ duaRead: { day: today, ids: [...ids, id] } });
  },
};

export const useDuaActions = () => duaActions;

export function useReadToday() {
  const read = useStore((s) => s.duaRead);
  return read.day === localDay(new Date()) ? read.ids : [];
}

/** Meanings in the language picked for duas, or else that of the chosen Quran translation. */
export function useDuaMeaning() {
  const picked = useStore((s) => s.duaPrefs.language);
  const translation = useTranslation(picked);
  const language = picked || (translation.entry?.language ?? 'en');
  const direction = TRANSLATIONS.find((e) => e.language === language)?.direction ?? ('ltr' as const);
  return { picked, language, direction, translation, meaningOf: (dua: Dua | Dhikr) => duaMeaning(dua, language) };
}

/** Opens the reader on a list of duas, starting at one of them. */
export function openDuas(ids: string[], start = 0, title?: string, chapter?: string) {
  router.push({
    pathname: '/duas/read',
    params: {
      ids: ids.join(','),
      start: String(start),
      ...(title ? { title } : {}),
      ...(chapter ? { chapter } : {}),
    },
  });
}

export async function shareDua(dua: Dua, language: 'en' | 'ar', quranText?: string, meaning = dua.meaning) {
  const title = dua.title?.[language] ?? chapterOfDua(dua.id)?.[language] ?? '';
  const body = [title, dua.arabic ?? quranText, dua.transliteration, meaning, dua.source]
    .filter(Boolean)
    .join('\n\n');
  await Share.share({ message: `${body}\n\n— NOOR` });
}

/** A title for a dua in lists: its own, or its chapter's. */
export function duaTitle(dua: Dua, language: 'en' | 'ar') {
  return dua.title?.[language] ?? chapterOfDua(dua.id)?.[language] ?? dua.source;
}

/** A gradient scene with soft stars and a floating 3D figure: the picture on cards and headers. */
export function DuaScene({
  scene,
  art,
  height,
  artSize,
  radius: corner = 20,
  children,
  style,
  artSide = 'end',
  photo,
}: {
  scene: [string, string, string];
  photo?: ImageSourcePropType;
  art: DuaArt;
  height: number;
  artSize: number;
  radius?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  artSide?: 'end' | 'center';
}) {
  if (photo) {
    return (
      <View style={[{ height, borderRadius: corner, overflow: 'hidden', backgroundColor: scene[2] }, style]}>
        <PhotoFill source={photo} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.photoShade]} />
        {children}
      </View>
    );
  }
  return (
    <View
      style={[
        {
          height,
          borderRadius: corner,
          overflow: 'hidden',
          backgroundColor: scene[1],
          backgroundImage: `linear-gradient(160deg, ${scene[0]} 0%, ${scene[1]} 55%, ${scene[2]} 100%)`,
        },
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundImage:
              'radial-gradient(circle at 80% 15%, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0) 45%)',
          },
        ]}
      />
      {STARS.map(([x, y, d], i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[styles.star, { left: `${x}%`, top: `${y}%`, width: d, height: d, borderRadius: d / 2 }]}
        />
      ))}
      <View
        pointerEvents="none"
        style={[styles.hill, { backgroundColor: 'rgba(0,0,0,0.18)', height: height * 0.32 }]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.artWrap,
          artSide === 'center'
            ? { left: 0, right: 0, top: (height - artSize) / 2 - height * 0.06, alignItems: 'center' }
            : { right: artSize * 0.08, top: (height - artSize) / 2 - height * 0.04 },
        ]}
      >
        <Art3D name={art} size={artSize} style={{ transform: [{ rotate: '-6deg' }] }} />
      </View>
      {children}
    </View>
  );
}

const STARS: [number, number, number][] = [
  [8, 12, 3],
  [18, 30, 2],
  [30, 8, 2],
  [44, 22, 3],
  [12, 52, 2],
  [36, 44, 2],
  [58, 10, 2],
  [26, 66, 2],
  [6, 78, 3],
  [50, 60, 2],
];

/** Arabic, transliteration and meaning of one dua, sized by the reader's settings. Quranic duas come from the bundled text. */
export function DuaText({ dua, center = true }: { dua: Dua; center?: boolean }) {
  const t = useT();
  const p = usePalette();
  const language = useStore((s) => s.language);
  const prefs = useStore((s) => s.duaPrefs);
  const quran = useQuran();
  const { meaningOf, direction, translation, picked } = useDuaMeaning();
  const align = center ? 'center' : language === 'ar' ? 'right' : 'left';
  const arabicStyle = {
    fontFamily: QURAN_FONT.family,
    fontSize: prefs.arabicSize,
    lineHeight: Math.round(prefs.arabicSize * 2),
    textAlign: center ? ('center' as const) : ('right' as const),
    writingDirection: 'rtl' as const,
    color: p.text,
  };

  if (dua.quran) {
    return (
      <View style={{ gap: spacing.sm }}>
        <View style={[styles.quranTag, { alignSelf: center ? 'center' : 'flex-start' }]}>
          <Ionicons name="book" size={12} color={DUA_GREEN} />
          <T variant="caption" color={DUA_GREEN} style={{ fontFamily: fonts.bold }}>
            {t('adhkarFromQuran')}
          </T>
        </View>
        {dua.quran.map((range) => {
          const verses = Array.from({ length: range.to - range.from + 1 }, (_, i) => range.from + i);
          const name = quran.data?.surahs[range.surah - 1]?.nameSimple ?? `${range.surah}`;
          return (
            <View key={`${range.surah}:${range.from}`} style={{ gap: 6 }}>
              {verses.map((ayah) => {
                const arabic = quran.data?.verses[range.surah - 1]?.[ayah - 1];
                return arabic ? (
                  <T key={ayah} style={arabicStyle}>
                    {arabic} ﴿{ayah.toLocaleString('ar-EG')}﴾
                  </T>
                ) : null;
              })}
              {prefs.meaning && translation.verses ? (
                <T
                  style={{
                    textAlign: align,
                    color: p.text,
                    fontSize: 15.5,
                    lineHeight: 24,
                    writingDirection: translation.entry?.direction,
                  }}
                >
                  {verses
                    .map((ayah) => translation.verses?.[range.surah - 1]?.[ayah - 1]?.text)
                    .filter(Boolean)
                    .join(' ')}
                </T>
              ) : null}
              {prefs.meaning && picked && !translation.entry ? (
                <Pressable onPress={() => router.push('/translations')} accessibilityRole="link" hitSlop={6}>
                  <T variant="caption" color={DUA_GREEN} style={{ textAlign: align, fontFamily: fonts.bold }}>
                    {t('duasDownloadTranslation')}
                  </T>
                </Pressable>
              ) : null}
              <T variant="caption" color={DUA_MUTED} style={{ textAlign: align }}>
                {name} {range.surah}:{range.from}
                {range.to > range.from ? `–${range.to}` : ''}
              </T>
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      <T style={arabicStyle}>{dua.arabic}</T>
      {prefs.transliteration && dua.transliteration ? (
        <T style={{ textAlign: align, fontStyle: 'italic', color: DUA_MUTED, fontSize: 15, lineHeight: 23 }}>
          {dua.transliteration}
        </T>
      ) : null}
      {prefs.meaning && dua.meaning ? (
        <T
          style={{
            textAlign: align,
            writingDirection: direction,
            color: p.text,
            fontSize: 16,
            lineHeight: 25,
            fontFamily: fonts.semibold,
          }}
        >
          {meaningOf(dua)}
        </T>
      ) : null}
    </View>
  );
}

export function CountChip({ count }: { count: number }) {
  const t = useT();
  return (
    <View style={styles.countChip}>
      <Ionicons name="repeat" size={12} color="#123F35" />
      <T variant="caption" color="#123F35" style={{ fontFamily: fonts.bold, fontSize: 12 }}>
        {count > 1 ? fill(t('duasReadTimes'), { n: count }) : t('duasReadOnce')}
      </T>
    </View>
  );
}

/** A round quick link with 3D art, as on the landing page. */
export function QuickLink({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.quick, pressed && styles.pressed]}
    >
      <View>
        <Icon3D icon={icon} size={45} color={DUA_MUTED} />
        {badge ? (
          <View style={styles.badge}>
            <T variant="caption" color="#FFFFFF" style={{ fontFamily: fonts.bold, fontSize: 10, lineHeight: 13 }}>
              {badge > 99 ? '99+' : badge}
            </T>
          </View>
        ) : null}
      </View>
      <T
        variant="caption"
        color="#123F35"
        numberOfLines={2}
        style={{ fontFamily: fonts.bold, textAlign: 'center' }}
      >
        {label}
      </T>
    </Pressable>
  );
}

/** A tappable list row for one dua, with its title, a line of meaning and a saved mark. */
export function DuaRow({
  dua,
  onPress,
  trailing,
  icon,
}: {
  dua: Dua;
  onPress: () => void;
  trailing?: ReactNode;
  icon?: IconName;
}) {
  const language = useStore((s) => s.language);
  const saved = useStore((s) => s.duaBookmarks.includes(dua.id));
  const read = useReadToday().includes(dua.id);
  const { meaningOf } = useDuaMeaning();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { flexDirection: language === 'ar' ? 'row-reverse' : 'row' },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowIcon}>
        <Ionicons
          name={read ? 'checkmark-circle' : (icon ?? 'reader')}
          size={20}
          color={read ? DUA_GREEN : '#123F35'}
        />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T
          variant="label"
          color="#123F35"
          numberOfLines={2}
          style={{ textAlign: language === 'ar' ? 'right' : 'left' }}
        >
          {duaTitle(dua, language)}
        </T>
        <T
          variant="caption"
          color={DUA_MUTED}
          numberOfLines={1}
          style={{ textAlign: language === 'ar' ? 'right' : 'left' }}
        >
          {dua.quran ? dua.source : language === 'ar' ? dua.arabic : meaningOf(dua)}
        </T>
      </View>
      {saved ? <Ionicons name="bookmark" size={16} color={DUA_GREEN} /> : null}
      {trailing ?? (
        <Ionicons name={language === 'ar' ? 'chevron-back' : 'chevron-forward'} size={18} color={DUA_MUTED} />
      )}
    </Pressable>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.section}>
      <T
        variant="title"
        color="#123F35"
        style={{ fontFamily: 'CormorantGaramond_700Bold', fontSize: 26, lineHeight: 30 }}
      >
        {title}
      </T>
      {action && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          hitSlop={8}
          style={({ pressed }) => [styles.sectionAction, pressed && styles.pressed]}
        >
          <T variant="caption" color="#123F35" style={{ fontFamily: fonts.bold }}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export const duaStyles = StyleSheet.create({
  card: { backgroundColor: DUA_CARD, borderRadius: 22, borderWidth: 1, borderColor: DUA_LINE },
  pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
});

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  star: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.75)' },
  photoShade: {
    backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.1) 45%, rgba(0,0,0,0.45) 100%)',
  },
  hill: {
    position: 'absolute',
    left: -40,
    right: -40,
    bottom: -30,
    borderTopLeftRadius: 400,
    borderTopRightRadius: 400,
  },
  artWrap: { position: 'absolute' },
  quranTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: '#00A36022',
  },
  countChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: DUA_CHIP,
    alignSelf: 'flex-start',
  },
  quick: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 6 },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: DUA_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: DUA_CARD,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DUA_LINE,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: DUA_CHIP,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  sectionAction: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: DUA_CHIP,
  },
});

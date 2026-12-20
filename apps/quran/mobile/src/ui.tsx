import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing, type, type Palette } from '@noor/design-system';
import { TANZIL } from '@noor/quran-content';
import { router } from 'expo-router';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { readingPalette } from './reading-theme';
import { useT } from './store';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** A screen can set its own palette (the Quran reader's themes); everything inside it follows. */
export const PaletteContext = createContext<Palette | null>(null);

/** The app wears the deep teal palette everywhere, whatever the system theme. */
export const usePalette = () => useContext(PaletteContext) ?? readingPalette;

/** Room left under scrolling content above the docked tab bar. */
export const TAB_BAR_SPACE = 32;

export const heroBackground = (p: Palette) =>
  `radial-gradient(circle at 92% 0%, rgba(229, 208, 172, 0.32) 0%, rgba(229, 208, 172, 0) 55%), linear-gradient(140deg, ${p.heroFrom} 0%, ${p.heroTo} 100%)`;

export const goldBackground = 'linear-gradient(135deg, #E8CF9C 0%, #C69C58 55%, #A87C3B 100%)';

export const softShadow = (p: Palette) => `0px 10px 30px ${p.shadow}`;

export function T({
  variant = 'body',
  secondary,
  color,
  style,
  ...props
}: TextProps & {
  variant?: keyof typeof type;
  secondary?: boolean;
  color?: string;
}) {
  const p = usePalette();
  return <Text {...props} style={[type[variant], { color: color ?? (secondary ? p.textSecondary : p.text) }, style]} />;
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  const p = usePalette();
  return (
    <T variant="eyebrow" color={color ?? p.accent} style={{ textTransform: 'uppercase' }}>
      {children}
    </T>
  );
}

export function Card({
  children,
  onPress,
  style,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: p.surface,
          borderColor: p.border,
          boxShadow: softShadow(p),
        },
        pressed && styles.pressed,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  quiet,
  tone = 'primary',
  icon,
}: {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  tone?: 'primary' | 'gold';
  icon?: IconName;
}) {
  const p = usePalette();
  if (quiet) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <T variant="label" secondary>
          {label}
        </T>
      </Pressable>
    );
  }
  const gold = tone === 'gold';
  const fg = gold ? '#1A1307' : p.onPrimary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: gold ? '#C69C58' : p.primary,
          backgroundImage: gold ? 'linear-gradient(110deg, #FFF3CF, #EBC789)' : undefined,
          boxShadow: gold ? '0px 5px 14px rgba(10, 26, 27, 0.18)' : softShadow(p),
        },
        pressed && styles.pressed,
      ]}
    >
      <T variant="label" color={fg}>
        {label}
      </T>
      {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, onDark }: { icon: IconName; onPress: () => void; label: string; onDark?: boolean }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconButton,
        onDark
          ? {
              backgroundColor: 'rgba(249, 244, 236, 0.10)',
              borderColor: 'rgba(229, 208, 172, 0.22)',
            }
          : { backgroundColor: p.surface, borderColor: p.border },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={20} color={onDark ? p.onHero : p.text} />
    </Pressable>
  );
}

/** Eight-pointed star (Rub el Hizb) built from two squares, used for verse and surah numbers. */
export function StarBadge({
  label,
  size = 40,
  color,
  filled,
  textColor,
}: {
  label?: string | number;
  size?: number;
  color?: string;
  filled?: boolean;
  textColor?: string;
}) {
  const p = usePalette();
  const c = color ?? p.accent;
  const side = size * 0.7;
  const square = {
    position: 'absolute' as const,
    width: side,
    height: side,
    borderWidth: 1.3,
    borderColor: c,
    borderRadius: size * 0.08,
    backgroundColor: filled ? c : 'transparent',
  };
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={square} />
      <View style={[square, { transform: [{ rotate: '45deg' }] }]} />
      {label != null ? (
        <Text
          style={{
            fontFamily: fonts.bold,
            fontSize: String(label).length > 2 ? size * 0.25 : size * 0.3,
            color: textColor ?? (filled ? '#1A1307' : p.text),
          }}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** Thin gold rule with a diamond at its centre. */
export function Ornament({ color, width = 140 }: { color?: string; width?: number }) {
  const p = usePalette();
  const c = color ?? p.accent;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        width,
        alignSelf: 'center',
      }}
    >
      <View
        style={{
          flex: 1,
          height: 1,
          backgroundImage: `linear-gradient(90deg, rgba(0,0,0,0) 0%, ${c} 100%)`,
        }}
      />
      <View
        style={{
          width: 7,
          height: 7,
          transform: [{ rotate: '45deg' }],
          backgroundColor: c,
        }}
      />
      <View
        style={{
          flex: 1,
          height: 1,
          backgroundImage: `linear-gradient(90deg, ${c} 0%, rgba(0,0,0,0) 100%)`,
        }}
      />
    </View>
  );
}

/** Faint field of eight-pointed stars, laid over hero surfaces. */
export function Pattern({
  color = 'rgba(229, 208, 172, 0.075)',
  cell = 54,
  rows = 6,
  cols = 8,
}: {
  color?: string;
  cell?: number;
  rows?: number;
  cols?: number;
}) {
  const side = cell * 0.42;
  const stars = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const left = c * cell + (r % 2 ? cell / 2 : 0);
      const top = r * cell * 0.86;
      for (const rotate of ['0deg', '45deg']) {
        stars.push(
          <View
            key={`${r}-${c}-${rotate}`}
            style={{
              position: 'absolute',
              left,
              top,
              width: side,
              height: side,
              borderWidth: 1,
              borderColor: color,
              transform: [{ rotate }],
            }}
          />,
        );
      }
    }
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {stars}
    </View>
  );
}

/** Stylised mosque skyline: a main dome, two side domes and two minarets. */
export function Mosque({ color, scale = 1, style }: { color: string; scale?: number; style?: StyleProp<ViewStyle> }) {
  const s = (n: number) => n * scale;
  const dome = (w: number) => (
    <View style={{ width: s(w), height: s(w / 2), overflow: 'hidden' }}>
      <View
        style={{
          width: s(w),
          height: s(w),
          borderRadius: s(w / 2),
          backgroundColor: color,
        }}
      />
    </View>
  );
  const finial = (h: number) => (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          width: s(5),
          height: s(5),
          borderRadius: s(3),
          backgroundColor: color,
        }}
      />
      <View style={{ width: s(1.6), height: s(h), backgroundColor: color }} />
    </View>
  );
  const minaret = (h: number) => (
    <View style={{ alignItems: 'center' }}>
      {finial(8)}
      <View
        style={{
          width: s(10),
          height: s(10),
          borderTopLeftRadius: s(5),
          borderTopRightRadius: s(5),
          backgroundColor: color,
        }}
      />
      <View style={{ width: s(14), height: s(3), backgroundColor: color }} />
      <View style={{ width: s(8), height: s(h), backgroundColor: color }} />
    </View>
  );
  const sideHall = (
    <View style={{ alignItems: 'center' }}>
      {finial(5)}
      {dome(30)}
      <View style={{ width: s(40), height: s(26), backgroundColor: color }} />
    </View>
  );
  return (
    <View pointerEvents="none" style={[{ flexDirection: 'row', alignItems: 'flex-end' }, style]}>
      {minaret(78)}
      {sideHall}
      <View style={{ alignItems: 'center' }}>
        {finial(10)}
        {dome(68)}
        <View style={{ width: s(84), height: s(44), backgroundColor: color }} />
      </View>
      {sideHall}
      {minaret(78)}
    </View>
  );
}

export function ProgressBar({ value, track, fill, height = 6 }: { value: number; track?: string; fill?: string; height?: number }) {
  const p = usePalette();
  const percent = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) * 100 : 0;
  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: track ?? p.surfaceMuted,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          // Nothing done shows an empty track; any progress at all stays visible.
          width: percent > 0 ? `${Math.max(2, percent)}%` : 0,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: fill ?? p.accent,
          backgroundImage: fill ? undefined : goldBackground,
        }}
      />
    </View>
  );
}

/** Large serif title at the top of a tab, with optional gold eyebrow and trailing control. */
export function ScreenHeader({
  eyebrow,
  title,
  trailing,
  leading,
}: {
  eyebrow?: string;
  title: string;
  trailing?: ReactNode;
  leading?: ReactNode;
}) {
  return (
    <View style={[styles.screenHeader, leading ? { alignItems: 'center' } : null]}>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <T variant="display">{title}</T>
      </View>
      {trailing}
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const p = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        marginTop: spacing.sm,
      }}
    >
      <T variant="headline" style={{ fontSize: 20 }}>
        {title}
      </T>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8}>
          <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
            {action}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Loading() {
  const p = usePalette();
  const t = useT();
  return (
    <View style={[styles.center, { backgroundColor: p.background }]}>
      <StarBadge size={56} />
      <ActivityIndicator color={p.accent} accessibilityLabel={t('loading')} />
    </View>
  );
}

export function Message({ title, body, onRetry }: { title: string; body?: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <View style={styles.center}>
      <StarBadge size={64} />
      <T variant="headline" style={styles.centerText}>
        {title}
      </T>
      {body ? (
        <T secondary style={styles.centerText}>
          {body}
        </T>
      ) : null}
      {onRetry ? <Button label={t('retry')} onPress={onRetry} /> : null}
    </View>
  );
}

export function TextError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return <Message title={t('textFailed')} onRetry={onRetry} />;
}

/** Required by the text's licence: name the source and link to it. */
export function Attribution() {
  const t = useT();
  return (
    <Pressable
      onPress={() => Linking.openURL(TANZIL.url)}
      accessibilityRole="link"
      style={{
        paddingVertical: spacing.lg,
        alignItems: 'center',
        gap: spacing.sm,
      }}
    >
      <Ornament width={90} />
      <T variant="caption" secondary>
        {t('textSource')} · tanzil.net
      </T>
    </Pressable>
  );
}

/** Placeholder tab for features still being built, styled like a finished screen. */
export function ComingSoon({ title, icon }: { title: string; icon: IconName }) {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <ScreenHeader eyebrow="NOOR" title={title} />
      <View style={{ flex: 1, padding: spacing.md, paddingBottom: TAB_BAR_SPACE }}>
        <View style={[styles.comingSoon, { backgroundImage: heroBackground(p), boxShadow: softShadow(p) }]}>
          <Pattern />
          <Mosque color="rgba(229, 208, 172, 0.10)" scale={1.3} style={{ position: 'absolute', bottom: 0, alignSelf: 'center' }} />
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            <StarBadge size={92} color={p.accentSoft} />
            <View style={{ position: 'absolute' }}>
              <Ionicons name={icon} size={30} color={p.accentSoft} />
            </View>
          </View>
          <Eyebrow color={p.accentSoft}>{t('comingSoon')}</Eyebrow>
          <T variant="headline" color={p.onHero} style={styles.centerText}>
            {t('unavailable')}
          </T>
          <T color={p.onHeroSecondary} style={[styles.centerText, { maxWidth: 260 }]}>
            {t('unavailableBody')}
          </T>
          <View style={{ marginTop: spacing.sm }}>
            <Button tone="gold" label={t('readQuran')} icon="arrow-forward" onPress={() => router.navigate('/quran')} />
          </View>
        </View>
      </View>
    </View>
  );
}

export function Unavailable() {
  const t = useT();
  return <Message title={t('unavailable')} body={t('unavailableBody')} />;
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  button: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radius.pill,
    paddingVertical: 16,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.md + 4,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  centerText: { textAlign: 'center' },
  comingSoon: {
    flex: 1,
    borderRadius: radius.xl,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
});

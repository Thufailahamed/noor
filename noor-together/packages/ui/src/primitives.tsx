import { elevation, fonts, motion, radius, space, type, type TypeVariant } from '@noor-together/design-tokens';
import { getLocale, isRtl, t } from '@noor-together/localization';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text as RNText, View, type PressableProps, type StyleProp, type TextProps, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Icon } from './icons';
import { useTheme } from './theme';

export { Icon, type IconName } from './icons';

type Weight = 'regular' | 'medium' | 'semibold' | 'bold';
const latin: Record<Weight, string> = { regular: fonts.body, medium: fonts.medium, semibold: fonts.semibold, bold: fonts.bold };
const headers = new Set<TypeVariant>(['display', 'title', 'editorial', 'headline', 'heading']);

/**
 * Text with a type token. Arabic-script locales switch the interface families to Noto Sans Arabic so letters join
 * correctly; the display serif and Quranic text keep their own families.
 */
export function Text({ variant = 'body', muted, subtle, color, center, weight, style, ...rest }: TextProps & {
  variant?: TypeVariant; muted?: boolean; subtle?: boolean; color?: string; center?: boolean; weight?: Weight;
}) {
  const { colors } = useTheme();
  const token = type[variant];
  const rtl = isRtl(getLocale());
  let family: string = weight ? latin[weight] : fonts[token.font];
  if (rtl && token.font !== 'quran') {
    family = weight === 'bold' || weight === 'semibold' || ['bold', 'semibold', 'heavy', 'display'].includes(token.font) ? fonts.arabicBold : fonts.arabic;
  }
  const big = token.fontSize >= 28;
  return (
    <RNText
      maxFontSizeMultiplier={big ? 1.3 : 1.8}
      accessibilityRole={headers.has(variant) ? 'header' : undefined}
      style={[{
        fontSize: token.fontSize,
        lineHeight: rtl ? Math.round(token.lineHeight * 1.15) : token.lineHeight,
        letterSpacing: rtl ? 0 : ('letterSpacing' in token ? token.letterSpacing : 0),
        fontFamily: family,
        color: color ?? (subtle ? colors.textSubtle : muted ? colors.textMuted : colors.text),
        textAlign: center ? 'center' : 'auto',
        textTransform: variant === 'label' && !rtl ? 'uppercase' : 'none',
      }, style]}
      {...rest}
    />
  );
}

type Tone = 'surface' | 'surfaceMuted' | 'primarySoft' | 'accentSoft' | 'rewardSoft' | 'successSoft' | 'dangerSoft';

/** A pressable that scales down a little while held. */
export function PressableScale({ children, style, contentStyle, onPressIn, onPressOut, scaleTo = 0.97, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const { reduceMotion } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[animated, style]}>
      <Pressable
        {...rest}
        onPressIn={(e) => { if (!reduceMotion) scale.value = withSpring(scaleTo, motion.spring); onPressIn?.(e); }}
        onPressOut={(e) => { scale.value = withSpring(1, motion.spring); onPressOut?.(e); }}
        style={contentStyle ?? styles.grow}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

/**
 * A card. Use it when the content is a card (an object you can open or act on), not to frame headings.
 * Do not nest surfaces.
 */
export function Surface({ children, tone = 'surface', outlined = tone === 'surface', raised, style, onPress, label, padded = true }: {
  children: ReactNode; tone?: Tone; outlined?: boolean; raised?: boolean; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; padded?: boolean;
}) {
  const { colors, tap, scheme } = useTheme();
  const base: StyleProp<ViewStyle> = [
    styles.surface,
    !padded && { padding: 0 },
    { backgroundColor: colors[tone], borderColor: colors.border, borderWidth: outlined ? StyleSheet.hairlineWidth * 2 : 0, shadowColor: colors.shadow },
    (raised ?? (tone === 'surface')) && scheme === 'light' ? elevation.low : null,
  ];
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} scaleTo={0.985} style={style} contentStyle={[base, styles.grow]}>
      {children}
    </PressableScale>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'tertiary' | 'danger';
export function Button({ label, onPress, variant = 'primary', icon, trailingIcon, loading, disabled, size = 'lg', style, accessibilityHint }: {
  label: string; onPress?: () => void; variant?: ButtonVariant; icon?: string; trailingIcon?: string; loading?: boolean; disabled?: boolean;
  size?: 'lg' | 'md' | 'sm'; style?: StyleProp<ViewStyle>; accessibilityHint?: string;
}) {
  const { colors, feedback } = useTheme();
  const off = Boolean(disabled || loading);
  const fg = disabled ? colors.textMuted : { primary: colors.textOnPrimary, secondary: colors.primaryText, outline: colors.text, tertiary: colors.primaryText, danger: colors.danger }[variant];
  const bg = (pressed: boolean) => ({
    primary: pressed ? colors.actionPressed : colors.action,
    secondary: pressed ? colors.secondary + '55' : colors.primarySoft,
    outline: pressed ? colors.surfaceMuted : 'transparent',
    tertiary: pressed ? colors.surfaceMuted : 'transparent',
    danger: pressed ? colors.danger + '33' : colors.dangerSoft,
  })[variant];
  const height = { lg: 56, md: 48, sm: 36 }[size];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      disabled={off}
      hitSlop={size === 'sm' ? 6 : 0}
      onPress={() => { if (variant === 'primary') feedback.light(); else feedback.select(); onPress?.(); }}
      style={[{ alignSelf: size === 'sm' ? 'flex-start' : 'stretch' }, style]}>
      {({ pressed }) => (
        <View style={[styles.button, { minHeight: height, backgroundColor: disabled ? colors.disabled : bg(pressed), paddingHorizontal: size === 'sm' ? space[3] : space[6] },
          variant === 'primary' && !off && !pressed && { ...elevation.low, shadowColor: colors.action, shadowOpacity: 0.23 },
          variant === 'outline' && { borderWidth: 1.25, borderColor: colors.borderStrong }]}>
          {loading ? <ActivityIndicator color={fg} accessibilityLabel={t('common.loading')} /> : (
            <>
              {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 19} color={fg} /> : null}
              <Text variant={size === 'sm' ? 'small' : 'button'} weight="semibold" color={fg} center numberOfLines={2} style={styles.buttonLabel}>{label}</Text>
              {trailingIcon ? <Icon name={trailingIcon} size={size === 'sm' ? 16 : 18} color={fg} /> : null}
            </>
          )}
        </View>
      )}
    </PressableScale>
  );
}

export function IconButton({ icon, label, onPress, filled, variant = filled ? 'filled' : 'plain', size = 44, color, disabled, selected }: {
  icon: string; label: string; onPress: () => void; filled?: boolean; variant?: 'plain' | 'tonal' | 'filled' | 'primary'; size?: number; color?: string; disabled?: boolean; selected?: boolean;
}) {
  const { colors, tap } = useTheme();
  const bg = { plain: 'transparent', tonal: colors.primarySoft, filled: colors.surface, primary: colors.action }[variant];
  const fg = color ?? (variant === 'primary' ? colors.textOnPrimary : variant === 'tonal' ? colors.primaryText : colors.text);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled} hitSlop={Math.max(0, (44 - size) / 2)}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [styles.iconButton, { width: size, height: size, backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        variant === 'filled' && { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.border },
        selected && { backgroundColor: colors.primarySoft }]}>
      <Icon name={icon} size={Math.round(size * 0.48)} color={selected ? colors.primaryText : fg} />
    </Pressable>
  );
}

/** Use only where one action clearly dominates a screen (for example, add a memory). */
export function Fab({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { colors, feedback } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={() => { feedback.light(); onPress(); }}
      style={[styles.fab, elevation.high, { shadowColor: colors.shadow }]} contentStyle={[styles.fabInner, { backgroundColor: colors.action }]}>
      <Icon name={icon} size={26} color={colors.textOnPrimary} />
    </PressableScale>
  );
}

/** Fades content up on first mount. Staggering stops after six items so long lists do not wait. */
export function Appear({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const { reduceMotion } = useTheme();
  if (reduceMotion) return <View style={style}>{children}</View>;
  return <Animated.View style={style} entering={FadeInDown.delay(Math.min(index, 6) * 36).duration(motion.large).springify().damping(20)}>{children}</Animated.View>;
}

export function Row({ children, gap = space.sm, wrap, align = 'center', style, ...rest }: Omit<ViewProps, 'style'> & { children: ReactNode; gap?: number; wrap?: boolean; align?: ViewStyle['alignItems']; style?: StyleProp<ViewStyle> }) {
  return <View {...rest} style={[{ flexDirection: 'row', alignItems: align, gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}
export function Stack({ children, gap = space.md, style, ...rest }: Omit<ViewProps, 'style'> & { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View {...rest} style={[{ gap }, style]}>{children}</View>;
}
export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.border, marginStart: inset }} />;
}

/** A section introduced by its heading, not by a card. */
export function Section({ title, subtitle, action, onAction, children, gap = space.sm }: { title: string; subtitle?: string; action?: string; onAction?: () => void; children: ReactNode; gap?: number }) {
  const { colors } = useTheme();
  return (
    <Stack gap={gap}>
      <Row align="flex-end" style={{ justifyContent: 'space-between' }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="heading">{title}</Text>
          {subtitle ? <Text variant="small" muted>{subtitle}</Text> : null}
        </Stack>
        {action && onAction ? (
          <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={12} style={styles.sectionAction}>
            <Text variant="small" weight="semibold" color={colors.primaryText}>{action}</Text>
          </Pressable>
        ) : null}
      </Row>
      {children}
    </Stack>
  );
}

type RowTone = 'primarySoft' | 'accentSoft' | 'rewardSoft' | 'surfaceMuted' | 'dangerSoft' | 'successSoft';
const toneForeground = (tone: RowTone, c: ReturnType<typeof useTheme>['colors']) =>
  ({ primarySoft: c.primaryText, accentSoft: c.accent, rewardSoft: c.reward, surfaceMuted: c.textMuted, dangerSoft: c.danger, successSoft: c.success })[tone];

/** A native-style row. Put several inside a ListGroup. */
export function ListRow({ icon, title, subtitle, value, trailing, onPress, tone = 'primarySoft', destructive, accessibilityHint }: {
  icon?: string; title: string; subtitle?: string; value?: string; trailing?: ReactNode; onPress?: () => void; tone?: RowTone; destructive?: boolean; accessibilityHint?: string;
}) {
  const { colors, tap } = useTheme();
  const t2 = destructive ? 'dangerSoft' : tone;
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={[title, value, subtitle].filter(Boolean).join(', ')} accessibilityHint={accessibilityHint}
      disabled={!onPress} onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [styles.listRow, pressed && { backgroundColor: colors.surfaceMuted }]}>
      {icon ? <View style={[styles.rowIcon, { backgroundColor: colors[t2] }]}><Icon name={icon} size={18} color={toneForeground(t2, colors)} /></View> : null}
      <View style={styles.fill}>
        <Text weight="semibold" color={destructive ? colors.danger : undefined}>{title}</Text>
        {subtitle ? <Text variant="small" muted numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {value ? <Text variant="small" muted numberOfLines={1} style={styles.rowValue}>{value}</Text> : null}
      {trailing ?? (onPress ? <Icon name={isRtl(getLocale()) ? 'chevron-back' : 'chevron-forward'} size={17} color={colors.textSubtle} /> : null)}
    </Pressable>
  );
}

/** Groups rows on one rounded surface with inset dividers, like native settings. */
export function ListGroup({ children, title, footer }: { children: ReactNode; title?: string; footer?: string }) {
  const { colors } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <Stack gap={space.xs}>
      {title ? <Text variant="label" color={colors.primaryText} style={{ paddingHorizontal: space.xs }}>{title}</Text> : null}
      <View style={[elevation.low, { borderRadius: 24, shadowColor: colors.shadow, backgroundColor: colors.surface }]}>
      <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {items.map((child, i) => (
          <Fragment key={child.key ?? i}>
            {i > 0 ? <Divider inset={space.md} /> : null}
            {child.type === ListRow ? child : <View style={{ paddingHorizontal: space.md }}>{child}</View>}
          </Fragment>
        ))}
      </View>
      </View>
      {footer ? <Text variant="caption" muted style={{ paddingHorizontal: space.xs }}>{footer}</Text> : null}
    </Stack>
  );
}

/** A small status tag. Always carries words, never colour alone. */
export function Pill({ label, tone = 'primarySoft', icon }: { label: string; tone?: RowTone | 'surface'; icon?: string }) {
  const { colors } = useTheme();
  const fg = tone === 'surface' ? colors.text : toneForeground(tone, colors);
  return (
    <View style={[styles.pill, { backgroundColor: colors[tone] }]}>
      {icon ? <Icon name={icon} size={13} color={fg} /> : null}
      <Text variant="caption" weight="semibold" color={fg} numberOfLines={1}>{label}</Text>
    </View>
  );
}
export const Tag = Pill;
export const ComingSoon = () => <Pill label={t('common.comingSoon')} tone="rewardSoft" icon="construct-outline" />;

export function Checkbox({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors, tap } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} accessibilityLabel={label} onPress={() => { tap(); onChange(!value); }} style={styles.checkRow}>
      <View style={[styles.checkbox, { borderColor: value ? colors.primary : colors.borderStrong, backgroundColor: value ? colors.action : 'transparent' }]}>
        {value ? <Icon name="checkmark" size={16} color={colors.textOnPrimary} /> : null}
      </View>
      <Text style={styles.fill}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  surface: { borderRadius: 24, padding: space.md, gap: space.xs, overflow: 'visible' },
  // Stretch across the parent's cross axis without flexGrow: flexGrow inside a wrapped Row with percentage-width
  // children inflates card height dramatically on React Native 0.88/Yoga. See Phase 4 simulator QA.
  grow: { alignSelf: 'stretch' },
  button: { borderRadius: radius.pill, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  buttonLabel: { flexShrink: 1 },
  iconButton: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', end: space.gutter, bottom: space.gutter, width: 60, height: 60, borderRadius: radius.pill },
  fabInner: { flex: 1, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  sectionAction: { minHeight: 32, justifyContent: 'center' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 68, paddingVertical: 14, paddingHorizontal: space.md },
  rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowValue: { maxWidth: '40%' },
  group: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, paddingHorizontal: space.sm - 2, minHeight: 24, paddingVertical: 2, alignSelf: 'flex-start' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.75, alignItems: 'center', justifyContent: 'center' },
});

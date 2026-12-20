/** Building blocks for the journey and lifestyle screens, in the app's existing visual language. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { router, type Href } from 'expo-router';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from './store';
import { Card, T, TAB_BAR_SPACE, goldBackground, softShadow, usePalette, type IconName } from './ui';
import { PageHeader } from './page-header';
import { Icon3D } from './icon-3d';

export const DARK_INK = '#1A1307';

export function useDirection() {
  const rtl = useStore((s) => s.language === 'ar');
  return {
    rtl,
    row: rtl ? ('row-reverse' as const) : ('row' as const),
    align: rtl ? ('right' as const) : ('left' as const),
  };
}

/** A pushed screen: back button, eyebrow and title, scrolling content. As a tab (`tab`), no back button and room for the tab bar. */
export function SubScreen({
  eyebrow,
  illustration,
  title,
  children,
  trailing,
  fallback = '/home',
  scroll = true,
  scrollRef,
  tab = false,
}: {
  illustration: IconName | 'names';
  eyebrow?: string;
  title: string;
  children: ReactNode;
  trailing?: ReactNode;
  fallback?: Href;
  scroll?: boolean;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  tab?: boolean;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace(fallback));
  const header = (
    <PageHeader
      title={title}
      subtitle={eyebrow}
      illustration={illustration}
      onBack={tab ? undefined : back}
      trailing={trailing}
    />
  );
  if (!scroll) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: p.background,
          paddingTop: insets.top,
        }}
      >
        <View style={{ paddingHorizontal: spacing.md, paddingVertical: 8 }}>{header}</View>
        {children}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: p.background, paddingTop: insets.top }}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.md,
          paddingTop: tab ? spacing.md : 6,
          paddingBottom: tab ? TAB_BAR_SPACE : insets.bottom + spacing.xl,
          gap: 16,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}
        showsVerticalScrollIndicator={false}
      >
        {header}
        {children}
      </ScrollView>
    </View>
  );
}

export function Toggle({
  label,
  body,
  value,
  onChange,
  icon,
  disabled,
}: {
  label: string;
  body?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  icon?: IconName;
  disabled?: boolean;
}) {
  const p = usePalette();
  const { row, align } = useDirection();
  return (
    <View style={[styles.row, { flexDirection: row, opacity: disabled ? 0.5 : 1 }]}>
      {icon ? <Icon3D icon={icon} size={36} color={p.accent} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="label" style={{ textAlign: align }}>
          {label}
        </T>
        {body ? (
          <T variant="caption" secondary style={{ textAlign: align }}>
            {body}
          </T>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        trackColor={{ true: '#167462', false: p.border }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export type Feature = {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  badge?: string;
};

/** Every feature of a section as a grid of tiles, three to a row, so nothing is hidden below the fold. */
export function FeatureGrid({ items }: { items: Feature[] }) {
  const p = usePalette();
  const { row } = useDirection();
  return (
    <View style={{ flexDirection: row, flexWrap: 'wrap', margin: -5 }}>
      {items.map((item) => (
        <View key={item.key} style={styles.tileCell}>
          <Pressable
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.badge ? `${item.label}, ${item.badge}` : item.label}
            style={({ pressed }) => [
              styles.tile,
              {
                backgroundColor: p.surface,
                borderColor: p.border,
                boxShadow: softShadow(p),
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Icon3D icon={item.icon} size={44} color={p.primary} />
            <T
              variant="caption"
              numberOfLines={2}
              style={{
                textAlign: 'center',
                fontFamily: fonts.semibold,
                color: p.text,
              }}
            >
              {item.label}
            </T>
            {item.badge ? (
              <View style={[styles.tileBadge, { backgroundColor: p.accent }]}>
                <T
                  variant="caption"
                  style={{
                    color: DARK_INK,
                    fontFamily: fonts.bold,
                    fontSize: 11,
                  }}
                >
                  {item.badge}
                </T>
              </View>
            ) : null}
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** A tappable row with an icon, title, detail and chevron. */
export function LinkRow({
  icon,
  title,
  detail,
  onPress,
  badge,
  grouped = false,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  onPress: () => void;
  badge?: string;
  grouped?: boolean;
}) {
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      style={[styles.linkRow, { flexDirection: row }, grouped && styles.groupedRow]}
    >
      <Icon3D icon={icon} size={grouped ? 38 : 44} color={p.primary} />
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="label" style={{ textAlign: align }}>
          {title}
        </T>
        {detail ? (
          <T variant="caption" secondary numberOfLines={2} style={{ textAlign: align }}>
            {detail}
          </T>
        ) : null}
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundImage: goldBackground }]}>
          <T variant="caption" color={DARK_INK} style={{ fontFamily: fonts.bold, fontSize: 11, lineHeight: 14 }}>
            {badge}
          </T>
        </View>
      ) : null}
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={p.textSecondary} />
    </Card>
  );
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  format,
  label,
  compact = false,
}: {
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (n: number) => string;
  label: string;
  /** Narrower value slot, for two steppers side by side. */
  compact?: boolean;
}) {
  const p = usePalette();
  const { row } = useDirection();
  const set = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  const button = (icon: 'remove' | 'add', next: number, disabled: boolean) => (
    <Pressable
      onPress={() => set(next)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${icon === 'add' ? '+' : '−'}`}
      hitSlop={6}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: p.surfaceMuted, borderColor: p.border },
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icon} size={18} color={p.text} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: row, alignItems: 'center', gap: spacing.sm }} accessibilityLabel={label}>
      {button('remove', value - step, value <= min)}
      <T
        style={{
          minWidth: compact ? 36 : 64,
          textAlign: 'center',
          fontFamily: fonts.extrabold,
          fontSize: 17,
        }}
        accessibilityLiveRegion="polite"
      >
        {format ? format(value) : value}
      </T>
      {button('add', value + step, value >= max)}
    </View>
  );
}

/** Single choice from a few options, as wrapping chips. */
export function Chips<K extends string | number>({
  options,
  value,
  onChange,
  style,
}: {
  options: { key: K; label: string }[];
  value: K | null;
  onChange: (next: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePalette();
  const { row } = useDirection();
  return (
    <View style={[{ flexDirection: row, flexWrap: 'wrap', gap: 8 }, style]}>
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={String(o.key)}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              styles.chip,
              selected
                ? {
                    backgroundColor: p.primary,
                    borderColor: p.primary,
                  }
                : { backgroundColor: p.surface, borderColor: p.border },
              pressed && { opacity: 0.8 },
            ]}
          >
            <T variant="caption" color={selected ? p.onPrimary : p.text} style={{ fontFamily: fonts.bold }}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Hour and minute pickers for a "HH:MM" value, in five minute steps. */
export function TimeStepper({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
}) {
  const [h, m] = value.split(':').map(Number) as [number, number];
  const two = (n: number) => String(n).padStart(2, '0');
  const { row } = useDirection();
  return (
    <View
      style={{
        flexDirection: row,
        alignItems: 'center',
        gap: spacing.sm,
      }}
    >
      <Stepper
        compact
        label={`${label} h`}
        value={h}
        min={0}
        max={23}
        onChange={(n) => onChange(`${two(n)}:${two(m)}`)}
        format={two}
      />
      <T variant="headline">:</T>
      <Stepper
        compact
        label={`${label} m`}
        value={m}
        min={0}
        max={55}
        step={5}
        onChange={(n) => onChange(`${two(h)}:${two(n)}`)}
        format={two}
      />
    </View>
  );
}

export function Note({ icon = 'information-circle-outline', children }: { icon?: IconName; children: ReactNode }) {
  const p = usePalette();
  const { row, align } = useDirection();
  return (
    <View style={[styles.note, { backgroundColor: p.surfaceMuted, flexDirection: row }]}>
      <Ionicons name={icon} size={16} color={p.accent} style={{ marginTop: 1 }} />
      <T variant="caption" style={{ flex: 1, textAlign: align }}>
        {children}
      </T>
    </View>
  );
}

export function SectionCard({
  title,
  children,
  action,
  onAction,
}: {
  title?: string;
  children: ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  const p = usePalette();
  const { row } = useDirection();
  return (
    <Card style={{ gap: spacing.md, padding: spacing.md + 2 }}>
      {title ? (
        <View
          style={{
            flexDirection: row,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <T
            variant="label"
            color={p.accent}
            style={{
              flexShrink: 1,
              fontSize: 17,
              textAlign: row === 'row' ? 'left' : 'right',
            }}
          >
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
      ) : null}
      {children}
    </Card>
  );
}

/** Seven small bars, one per day, gold when the day met the goal. */
export function WeekBars({
  values,
  goal,
  labels,
  met,
}: {
  values: number[];
  goal: number;
  labels: string[];
  met: boolean[];
}) {
  const p = usePalette();
  const { row } = useDirection();
  const max = Math.max(goal, ...values, 1);
  return (
    <View
      style={{
        flexDirection: row,
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        height: 92,
        gap: 6,
      }}
    >
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <View
            style={{
              height: 64,
              width: '100%',
              justifyContent: 'flex-end',
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: '62%',
                maxWidth: 22,
                height: v > 0 ? Math.max(4, (v / max) * 64) : 3,
                borderRadius: 6,
                backgroundColor: v > 0 ? (met[i] ? undefined : p.primary) : p.surfaceMuted,
                backgroundImage: v > 0 && met[i] ? goldBackground : undefined,
                opacity: v > 0 ? 1 : 0.9,
              }}
            />
          </View>
          <T variant="caption" secondary style={{ fontSize: 11, lineHeight: 14 }} numberOfLines={1}>
            {labels[i]}
          </T>
        </View>
      ))}
    </View>
  );
}

export function Pill({
  icon,
  label,
  tone = 'muted',
}: {
  icon?: IconName;
  label: string;
  tone?: 'muted' | 'gold' | 'hero';
}) {
  const p = usePalette();
  const color = tone === 'gold' ? DARK_INK : tone === 'hero' ? p.onHero : p.text;
  return (
    <View
      style={[
        styles.pill,
        tone === 'gold'
          ? { backgroundImage: goldBackground }
          : tone === 'hero'
            ? {
                backgroundColor: 'rgba(249, 244, 236, 0.10)',
                borderWidth: 1,
                borderColor: 'rgba(229, 208, 172, 0.22)',
              }
            : { backgroundColor: p.surfaceMuted },
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={13}
          color={tone === 'hero' ? p.accentSoft : tone === 'gold' ? DARK_INK : p.accent}
        />
      ) : null}
      <T variant="caption" color={color} style={{ fontFamily: fonts.bold, fontSize: 12 }} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

export const cardShadow = softShadow;

const styles = StyleSheet.create({
  tileCell: { width: '33.333%', padding: 5 },
  tile: {
    flex: 1,
    minHeight: 108,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 6,
  },
  tileIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { alignItems: 'center', gap: spacing.md, paddingVertical: 6 },
  groupedRow: {
    borderWidth: 0,
    borderRadius: 0,
    paddingVertical: 12,
    gap: 12,
    boxShadow: [],
  },
  linkRow: { alignItems: 'center', gap: spacing.md, paddingVertical: 14 },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  stepButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  note: {
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    alignItems: 'flex-start',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
});

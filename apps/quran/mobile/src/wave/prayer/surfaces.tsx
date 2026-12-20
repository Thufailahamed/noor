/**
 * Surfaces for the global prayer views: glass panels lit from one corner, small caps labels, icon tiles,
 * status badges and a segmented control. They sit on the Wave night and use its tokens, so the prayer pages
 * read as one family with the rest of Wave.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { PrayerName } from '@noor/lifestyle';
import type { IconName } from '../../ui';
import { useStillness, useWaveDirection } from '../hooks';
import { goldFill, wave } from '../tokens';
import { Glyph, Row, useArabic, W } from '../ui';

/** Prayer colours lifted until text in them reads at 4.5:1 on the panels. The globe keeps its own colours. */
export const PRAYER_TONE: Record<PrayerName | 'lastThird', string> = {
  fajr: '#FFD08F',
  sunrise: '#FFE2A6',
  dhuhr: '#FFF1CC',
  asr: '#F4B97E',
  maghrib: '#FF9A7A',
  isha: '#AEACFF',
  lastThird: '#BDAAFF',
};

/** A glass panel, lit softly from its leading corner in `glow`. */
export function Panel({
  children,
  glow = wave.gold,
  style,
  gap = 14,
  padding = 18,
}: {
  children: ReactNode;
  glow?: string;
  style?: StyleProp<ViewStyle>;
  gap?: number;
  padding?: number;
}) {
  const { rtl } = useWaveDirection();
  const corner = rtl ? '100% 0%' : '0% 0%';
  return (
    <View
      style={[
        styles.panel,
        {
          padding,
          gap,
          backgroundImage: `radial-gradient(140% 95% at ${corner}, ${glow}21 0%, ${glow}00 58%), linear-gradient(180deg, #FFFFFF0C 0%, #FFFFFF03 100%)`,
        },
        style,
      ]}
    >
      <View pointerEvents="none" style={styles.sheen} />
      {children}
    </View>
  );
}

/** A small label in spaced capitals above a group. Arabic keeps its own letter shapes and spacing. */
export function Eyebrow({ children, color = wave.muted, icon }: { children: ReactNode; color?: string; icon?: IconName }) {
  const arabic = useArabic();
  return (
    <Row gap={7}>
      {icon ? <Glyph name={icon} size={13} color={color} /> : null}
      <W
        as="meta"
        color={color}
        style={{ flexShrink: 1, fontFamily: fonts.extrabold, fontSize: arabic ? 12.5 : 11.5, letterSpacing: arabic ? 0 : 1.3, textTransform: arabic ? 'none' : 'uppercase' }}
      >
        {children}
      </W>
    </Row>
  );
}

/** An icon in a small tinted tile. Decorative: its row says what it means. */
export function IconTile({ icon, color = wave.gold, size = 38 }: { icon: IconName; color?: string; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: `${color}3D`,
        backgroundImage: `linear-gradient(145deg, ${color}33 0%, ${color}0A 100%)`,
      }}
    >
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}

/** The head of a panel: its tile, its title and an optional line and action. */
export function PanelHeader({ icon, color = wave.gold, title, detail, trailing }: { icon: IconName; color?: string; title: string; detail?: string; trailing?: ReactNode }) {
  return (
    <Row>
      <IconTile icon={icon} color={color} />
      <View style={{ flex: 1, gap: 1 }}>
        <W as="card" accessibilityRole="header">
          {title}
        </W>
        {detail ? (
          <W as="meta" color={wave.secondary}>
            {detail}
          </W>
        ) : null}
      </View>
      {trailing}
    </Row>
  );
}

/** A dot that breathes, for something live. Still when the person prefers less motion. */
function Pulse({ color }: { color: string }) {
  const still = useStillness();
  const glow = useSharedValue(1);
  useEffect(() => {
    glow.value = still ? 1 : withRepeat(withTiming(0.35, { duration: 1100 }), -1, true);
  }, [glow, still]);
  const animated = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color, boxShadow: `0px 0px 8px ${color}` }, animated]} />;
}

/** A status in a pill: its colour, an optional dot or icon, and always its words. */
export function Badge({ label, color = wave.gold, dot, pulse, icon }: { label: string; color?: string; dot?: boolean; pulse?: boolean; icon?: IconName }) {
  return (
    <Row gap={6} style={[styles.badge, { backgroundColor: `${color}17`, borderColor: `${color}45` }]}>
      {pulse ? <Pulse color={color} /> : dot ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      {icon ? <Glyph name={icon} size={13} color={color} /> : null}
      <W as="meta" color={color} style={{ fontFamily: fonts.bold, flexShrink: 1 }}>
        {label}
      </W>
    </Row>
  );
}

/** A pill that does something, such as opening alerts or returning to live time. */
export function PillButton({ label, icon, color = wave.goldLight, onPress }: { label: string; icon?: IconName; color?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.pillButton, { borderColor: `${color}55`, backgroundColor: `${color}12` }, pressed && { opacity: 0.7 }]}
    >
      <Row gap={6}>
        {icon ? <Glyph name={icon} size={14} color={color} /> : null}
        <W as="meta" color={color} style={{ fontFamily: fonts.bold }}>
          {label}
        </W>
      </Row>
    </Pressable>
  );
}

/** A few short options in one track, read as radio buttons. Labels wrap rather than shrink at large text sizes. */
export function Segmented<K extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (next: K) => void;
  label: string;
}) {
  const { row } = useWaveDirection();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.track, { flexDirection: row }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={String(o.key)}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [styles.segment, on && styles.segmentOn, pressed && !on && { backgroundColor: '#FFFFFF0D' }]}
          >
            <W as="meta" center color={on ? wave.ink : wave.secondary} style={{ fontFamily: fonts.bold, fontSize: 13 }}>
              {o.label}
            </W>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A quiet footnote with its icon. */
export function Footnote({ children, icon = 'information-circle-outline', color = wave.muted }: { children: ReactNode; icon?: IconName; color?: string }) {
  return (
    <Row gap={8} style={{ alignItems: 'flex-start' }}>
      <Glyph name={icon} size={14} color={color} style={{ marginTop: 1.5 }} />
      <W as="meta" color={color} style={{ flex: 1 }}>
        {children}
      </W>
    </Row>
  );
}

export const hairline = { height: StyleSheet.hairlineWidth, backgroundColor: wave.borderStrong } as const;

const styles = StyleSheet.create({
  panel: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF14',
    backgroundColor: '#0A111D',
    overflow: 'hidden',
    boxShadow: '0px 18px 40px rgba(0, 0, 0, 0.38)',
  },
  sheen: { position: 'absolute', top: 0, left: 28, right: 28, height: 1, backgroundImage: 'linear-gradient(90deg, #FFFFFF00 0%, #FFFFFF33 50%, #FFFFFF00 100%)' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  badge: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 26, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 13, borderWidth: 1 },
  pillButton: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 17, borderWidth: 1 },
  track: { padding: 4, gap: 4, borderRadius: 15, backgroundColor: '#FFFFFF08', borderWidth: 1, borderColor: '#FFFFFF14' },
  segment: { flex: 1, minHeight: 40, paddingHorizontal: 6, paddingVertical: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: wave.gold, backgroundImage: goldFill, boxShadow: '0px 4px 14px rgba(217, 185, 120, 0.28)' },
});

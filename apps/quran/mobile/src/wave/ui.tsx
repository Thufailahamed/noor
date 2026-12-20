/**
 * NOOR Wave components. They are drawn from hairlines, type and light rather than from boxes: a surface is used only
 * where something needs holding apart. Sheets, switches and fields are the app's own.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../i18n';
import { useStore, useT } from '../store';
import type { IconName } from '../ui';
import { useStillness, useWaveDirection, type Remote } from './hooks';
import { REGION_LABEL } from './regions';
import { usingSamples } from './services';
import { goldFill, IDENTITY, MIN_TOUCH, SERIF_STYLES, sky, wave, waveType, type WaveTextStyle } from './tokens';
import type { LanternState, RegionBucket, WaveIdentity } from './types';

/** An icon that only decorates words beside it, so screen readers pass over it. */
export function Glyph({ name, size, color, style }: { name: IconName; size: number; color: string; style?: StyleProp<TextStyle> }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name={name} size={size} color={color} style={style} />
    </View>
  );
}

// ----------------------------------------------------------------- text

export function W({ as = 'body', color = wave.text, center, style, ...props }: TextProps & { as?: WaveTextStyle; color?: string; center?: boolean }) {
  const { rtl, align } = useWaveDirection();
  const arabicTitle = rtl && SERIF_STYLES.includes(as) ? { fontFamily: undefined, fontWeight: '700' as const, letterSpacing: 0, lineHeight: waveType[as].fontSize * 1.45 } : null;
  return (
    <Text
      // Large counters and titles stop growing before they would leave the screen; reading text never does.
      maxFontSizeMultiplier={as === 'counter' ? 1.3 : SERIF_STYLES.includes(as) ? 1.5 : undefined}
      {...props}
      style={[waveType[as], { color, textAlign: center ? 'center' : align, writingDirection: rtl ? 'rtl' : 'ltr' }, arabicTitle, style]}
    />
  );
}

/** A row that runs the way the language reads. */
export function Row({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  const { row } = useWaveDirection();
  return <View style={[{ flexDirection: row, alignItems: 'center', gap }, style]}>{children}</View>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: spacing.md }}>
      <W as="section" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {children}
      </W>
      {action}
    </Row>
  );
}

/** A small word such as "Preview", "Premium" or a category. */
export function Tag({ label, color = wave.secondary }: { label: string; color?: string }) {
  return (
    <View style={[styles.tag, { borderColor: `${color}66` }]}>
      <W as="meta" color={color}>
        {label}
      </W>
    </View>
  );
}

export function RegionPill({ region, value }: { region: RegionBucket; value?: string }) {
  const t = useT();
  return (
    <Row gap={6} style={styles.pill}>
      <Glyph name="earth-outline" size={14} color={wave.secondary} />
      <W as="meta">{t(REGION_LABEL[region])}</W>
      {value ? (
        <W as="meta" color={wave.secondary}>
          {value}
        </W>
      ) : null}
    </Row>
  );
}

// -------------------------------------------------------------- buttons

export function WaveButton({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  busy,
  danger,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'quiet';
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { row } = useWaveDirection();
  const color = kind === 'primary' ? wave.ink : danger ? wave.danger : kind === 'quiet' ? wave.secondary : wave.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(busy) }}
      style={({ pressed }) => [
        styles.button,
        { flexDirection: row },
        kind === 'primary' && { backgroundColor: wave.gold, backgroundImage: goldFill },
        kind === 'secondary' && { borderWidth: 1, borderColor: danger ? `${wave.danger}99` : wave.control },
        kind === 'quiet' && { minHeight: MIN_TOUCH },
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.78 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : icon ? <Ionicons name={icon} size={19} color={color} /> : null}
      <W as="button" color={color} center style={{ flexShrink: 1 }}>
        {label}
      </W>
    </Pressable>
  );
}

export function WaveIconButton({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active === undefined ? undefined : { selected: active }}
      style={({ pressed }) => [styles.iconButton, active && { borderColor: wave.gold }, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name={icon} size={21} color={active ? wave.gold : wave.text} />
    </Pressable>
  );
}

// ------------------------------------------------------------ list rows

/** The mark of a wave: its icon inside a thin ring of its own colour. */
export function IdentityMark({ identity, icon, size = 44 }: { identity: WaveIdentity; icon: IconName; size?: number }) {
  const { accent, glow } = IDENTITY[identity];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.mark, { width: size, height: size, borderRadius: size / 2, borderColor: `${accent}70`, backgroundImage: `radial-gradient(circle at 50% 110%, ${glow}55 0%, ${glow}00 70%)` }]}>
      <Ionicons name={icon} size={size * 0.46} color={accent} />
    </View>
  );
}

/** A line that leads somewhere. Lines are parted by hairlines, not boxed. */
export function NavRow({
  icon,
  lead,
  title,
  detail,
  tag,
  onPress,
  last,
}: {
  icon?: IconName;
  lead?: ReactNode;
  title: string;
  detail?: string;
  tag?: string;
  onPress: () => void;
  last?: boolean;
}) {
  const { row, rtl } = useWaveDirection();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, detail, tag].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.navRow, { flexDirection: row }, !last && styles.divided, pressed && { opacity: 0.6 }]}
    >
      {lead ?? (icon ? <Ionicons name={icon} size={22} color={wave.gold} style={{ width: 30, textAlign: 'center' }} /> : null)}
      <View style={{ flex: 1, gap: 1 }}>
        <W as="card">{title}</W>
        {detail ? (
          <W as="support" color={wave.secondary}>
            {detail}
          </W>
        ) : null}
      </View>
      {tag ? <Tag label={tag} /> : null}
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={17} color={wave.muted} />
    </Pressable>
  );
}

/** A switch with its explanation. Without `onChange` it states that the choice does not exist yet. */
export function SettingRow({
  title,
  body,
  value,
  onChange,
  last,
}: {
  title: string;
  body?: string;
  value: boolean;
  onChange?: (next: boolean) => void;
  last?: boolean;
}) {
  const t = useT();
  return (
    <Row style={[{ paddingVertical: 14 }, !last && styles.divided]}>
      <View style={{ flex: 1, gap: 2 }}>
        <W as="card" color={onChange ? wave.text : wave.secondary}>
          {title}
        </W>
        {body ? (
          <W as="support" color={wave.secondary}>
            {body}
          </W>
        ) : null}
        {onChange ? null : (
          <W as="meta" color={wave.muted}>
            {t('waveNotYet')}
          </W>
        )}
      </View>
      {onChange ? (
        <Switch
          value={value}
          onValueChange={onChange}
          accessibilityLabel={title}
          accessibilityHint={body}
          trackColor={{ true: '#2C8E70', false: wave.control }}
          ios_backgroundColor={wave.raised}
          thumbColor="#FFFFFF"
        />
      ) : (
        <Glyph name="lock-closed-outline" size={18} color={wave.muted} />
      )}
    </Row>
  );
}

/** One choice of a few, read as radio buttons. Wraps instead of shrinking when the text is large. */
export function Choices<K extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { key: K; label: string; spoken?: string }[];
  value: K;
  onChange: (next: K) => void;
  label: string;
}) {
  const { row } = useWaveDirection();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: row, flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={String(o.key)}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityLabel={o.spoken ?? o.label}
            accessibilityState={{ checked: selected }}
            style={({ pressed }) => [styles.choice, selected && { borderColor: wave.gold, backgroundColor: '#D9B97822' }, pressed && { opacity: 0.7 }]}
          >
            <W as="support" center color={selected ? wave.goldLight : wave.text} style={{ fontFamily: fonts.bold }}>
              {o.label}
            </W>
          </Pressable>
        );
      })}
    </View>
  );
}

// --------------------------------------------------------------- states

export function Notice({ icon = 'information-circle-outline', children, action }: { icon?: IconName; children: ReactNode; action?: ReactNode }) {
  return (
    <Row gap={10} style={{ alignItems: 'flex-start', paddingVertical: 4 }}>
      <Glyph name={icon} size={18} color={wave.secondary} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 8, alignItems: 'stretch' }}>
        <W as="support" color={wave.secondary}>
          {children}
        </W>
        {action}
      </View>
    </Row>
  );
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={{ paddingVertical: spacing.xl, gap: spacing.sm }}>
      <W as="section">{title}</W>
      {body ? <W color={wave.secondary}>{body}</W> : null}
      {children ? <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>{children}</View> : null}
    </View>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  const t = useT();
  const still = useStillness();
  const glow = useSharedValue(0.5);
  useEffect(() => {
    glow.value = still ? 0.6 : withRepeat(withTiming(0.9, { duration: 900 }), -1, true);
  }, [glow, still]);
  const animated = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <Animated.View accessible accessibilityLabel={t('waveLoading')} style={[{ gap: 12, paddingVertical: 8 }, animated]}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ height: 15, width: i === lines - 1 ? '58%' : '100%', borderRadius: 5, backgroundColor: wave.raised }} />
      ))}
    </Animated.View>
  );
}

/** Loading, failure and "not available yet" for anything read from a service. */
export function RemoteView<T>({ value, unavailable, children, lines }: { value: Remote<T>; unavailable: string; children: (data: T) => ReactNode; lines?: number }) {
  const t = useT();
  if (value.state === 'loading') return <Skeleton lines={lines} />;
  if (value.state === 'ready') return <>{children(value.data)}</>;
  if (value.reason === 'unavailable') return <Notice>{unavailable}</Notice>;
  return (
    <Notice icon={value.reason === 'offline' ? 'cloud-offline-outline' : 'alert-circle-outline'} action={<WaveButton kind="secondary" label={t('waveRetry')} onPress={value.retry} />}>
      {t(value.reason === 'offline' ? 'waveOffline' : 'waveFailed')}
    </Notice>
  );
}

/** Sample data must never pass for real people. */
export function SampleBanner() {
  const t = useT();
  if (!usingSamples) return null;
  return (
    <View style={{ backgroundColor: '#7A2E1F', paddingHorizontal: spacing.md, paddingVertical: 6 }}>
      <W as="meta">{t('waveSample')}</W>
    </View>
  );
}

// -------------------------------------------------------------- dialogs

export function Confirm({
  visible,
  title,
  body,
  confirm,
  onConfirm,
  onClose,
  danger,
  cancel,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirm: string;
  onConfirm: () => void;
  onClose: () => void;
  danger?: boolean;
  cancel?: string;
}) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        <View style={styles.dialog} accessibilityViewIsModal>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.sm }}>
            <W as="section" accessibilityRole="header">
              {title}
            </W>
            <W color={wave.secondary}>{body}</W>
          </ScrollView>
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <WaveButton kind={danger ? 'secondary' : 'primary'} danger={danger} label={confirm} onPress={onConfirm} />
            <WaveButton kind="quiet" label={cancel ?? t('cancel')} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

// -------------------------------------------------------------- screens

/** A Wave page: back button, serif title and scrolling content on the night. `hero` paints a wave's sky behind the title. */
export function WavePage({
  title,
  lead,
  children,
  trailing,
  identity,
  tag,
  fallback = '/wave',
  footer,
  bindLock,
}: {
  title: string;
  lead?: string;
  children?: ReactNode;
  trailing?: ReactNode;
  identity?: WaveIdentity;
  tag?: string;
  fallback?: Href;
  footer?: ReactNode;
  /** Receives a function that stops and restarts scrolling, for a globe or slider inside the page. */
  bindLock?: { current: (locked: boolean) => void };
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [locked, setLocked] = useState(false);
  if (bindLock) bindLock.current = setLocked;
  const { rtl } = useWaveDirection();
  const back = () => (router.canGoBack() ? router.back() : router.replace(fallback));
  return (
    <View style={{ flex: 1, backgroundColor: wave.space }}>
      <ScrollView
        scrollEnabled={!locked}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: (footer ? spacing.lg : insets.bottom) + spacing.lg }}
      >
        <View style={[{ paddingTop: insets.top + 6, paddingBottom: spacing.lg, paddingHorizontal: spacing.md }, identity && { backgroundImage: sky(identity), paddingBottom: spacing.xl }]}>
          <View style={styles.width}>
            <Row style={{ justifyContent: 'space-between', minHeight: MIN_TOUCH }}>
              <WaveIconButton icon={rtl ? 'arrow-forward' : 'arrow-back'} label={t('back')} onPress={back} />
              <Row gap={8}>{trailing}</Row>
            </Row>
            <View style={{ gap: 8, marginTop: identity ? spacing.xl : spacing.sm }}>
              {tag ? <Tag label={tag} color={identity ? IDENTITY[identity].accent : wave.secondary} /> : null}
              <W as={identity ? 'cinematic' : 'title'} accessibilityRole="header">
                {title}
              </W>
              {lead ? <W color={identity ? wave.ivory : wave.secondary}>{lead}</W> : null}
            </View>
          </View>
        </View>
        <SampleBanner />
        <View style={[styles.width, { paddingHorizontal: spacing.md, gap: spacing.md, paddingTop: identity ? spacing.lg : 0 }]}>{children}</View>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <View style={styles.width}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------- lanterns

export const LANTERN_LABEL: Record<LanternState, StringKey> = {
  available: 'waveLanternAvailable',
  together: 'waveLanternTogether',
  private: 'waveLanternPrivate',
  offline: 'waveLanternOffline',
};

/** A small lantern, lit when someone is in a session. Private and away look equally calm, and neither is a failing. */
export function Lantern({ state, size = 54 }: { state: LanternState; size?: number }) {
  const s = size / 54;
  const lit = state === 'together' ? 1 : state === 'available' ? 0.45 : 0.08;
  const metal = lit > 0.1 ? wave.gold : wave.muted;
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return (
    <View style={{ width: size, height: size * 1.4, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[StyleSheet.absoluteFill, { backgroundImage: `radial-gradient(circle at 50% 60%, #F0D7A1${hex(lit * 0.4)} 0%, #F0D7A100 62%)` }]} />
      <View style={{ width: 10 * s, height: 10 * s, borderRadius: 5 * s, borderWidth: 1.5, borderColor: metal }} />
      <View style={{ width: 20 * s, height: 9 * s, borderTopLeftRadius: 10 * s, borderTopRightRadius: 10 * s, backgroundColor: metal }} />
      <View
        style={{
          width: 30 * s,
          height: 36 * s,
          borderWidth: 1.5,
          borderColor: metal,
          borderRadius: 5 * s,
          borderBottomLeftRadius: 11 * s,
          borderBottomRightRadius: 11 * s,
          overflow: 'hidden',
          backgroundImage: `radial-gradient(ellipse at 50% 72%, #FFE9BE${hex(lit)} 0%, #D9B978${hex(lit * 0.55)} 46%, #D9B97800 84%)`,
        }}
      >
        <View style={{ position: 'absolute', left: 13 * s, width: 1.2, top: 0, bottom: 0, backgroundColor: `${metal}55` }} />
      </View>
      <View style={{ width: 16 * s, height: 3 * s, borderRadius: 2, backgroundColor: metal, marginTop: 1 }} />
    </View>
  );
}

/** Shown after someone turned a reminder on while the phone blocks notifications. */
export function NotificationsBlocked() {
  const t = useT();
  return (
    <Notice icon="notifications-off-outline" action={<WaveButton kind="secondary" label={t('waveOpenSystemSettings')} onPress={() => void Linking.openSettings()} />}>
      {t('waveReminderDenied')}
    </Notice>
  );
}

export const useArabic = () => useStore((s) => s.language === 'ar');

const styles = StyleSheet.create({
  width: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  tag: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  pill: { borderRadius: radius.pill, backgroundColor: wave.surface, paddingHorizontal: 12, paddingVertical: 7 },
  button: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 20, paddingVertical: 10 },
  iconButton: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  mark: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  navRow: { alignItems: 'center', gap: 14, paddingVertical: 14, minHeight: 60 },
  divided: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: wave.borderStrong },
  choice: { minHeight: MIN_TOUCH, minWidth: 62, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: wave.control, alignItems: 'center', justifyContent: 'center' },
  scrim: { flex: 1, backgroundColor: '#02040ACC', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  dialog: { width: '100%', maxWidth: 400, maxHeight: '86%', backgroundColor: wave.surface, borderRadius: 20, padding: spacing.lg, borderWidth: 1, borderColor: wave.borderStrong },
  footer: { backgroundColor: wave.navy, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: wave.borderStrong, paddingHorizontal: spacing.md, paddingTop: spacing.sm + 2 },
});

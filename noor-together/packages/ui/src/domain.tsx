/** Relationship-specific components. */
import { elevation, motion, radius, space, type SpouseRole } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { useEffect, type ReactNode } from 'react';
import { I18nManager, Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { Panorama, scenes } from './artwork';
import { GameCover, MoodFace, moodKeys, type CoverPattern } from './illustrations';
import { Button, Icon, Pill, PressableScale, Row, Stack, Surface, Text } from './primitives';
import { useTheme } from './theme';

export { Segmented } from './inputs';

export function Avatar({ name, size = 48, source, role, tone, ring = true }: {
  name: string; size?: number; source?: ImageSourcePropType; role?: SpouseRole | null; tone?: 'primarySoft' | 'accentSoft'; ring?: boolean;
}) {
  const { colors, spouseColor } = useTheme();
  const bg = role ? spouseColor(role, true) : colors[tone ?? 'primarySoft'];
  const fg = role ? spouseColor(role) : tone === 'accentSoft' ? colors.primaryText : colors.primaryText;
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
        borderWidth: ring ? Math.max(2, size / 24) : 0, borderColor: colors.surface }}>
      {source ? <Image source={source} style={{ width: size, height: size }} /> : (
        <Text variant={size >= 72 ? 'title' : size >= 44 ? 'heading' : 'small'} weight="bold" color={fg} style={size >= 72 ? { fontSize: size * 0.4, lineHeight: size * 0.5 } : undefined}>{initial}</Text>
      )}
    </View>
  );
}

/** Presence uses a dot and words, so it never depends on colour alone. */
export function PresenceDot({ online, name }: { online: boolean; name?: string }) {
  const { colors } = useTheme();
  return (
    <Row gap={6}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: online ? colors.success : colors.borderStrong }} />
      <Text variant="caption" muted>{name ? `${name} · ` : ''}{t(online ? 'home.online' : 'home.offlinePartner')}</Text>
    </Row>
  );
}

export function CoupleAvatars({ me, partner, size = 52, myRole, partnerRole, linked }: {
  me: string; partner: string | null; size?: number; myRole?: SpouseRole | null; partnerRole?: SpouseRole | null; linked?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Row gap={0} accessible accessibilityLabel={partner ? t('home.coupleLabel', { me, partner }) : me}>
      <Avatar name={me} size={size} role={myRole} />
      <View style={{ marginStart: -size / 4 }}>
        {partner ? <Avatar name={partner} size={size} role={partnerRole} tone="accentSoft" /> : (
          <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
            <Icon name="person-add-outline" size={size / 2.6} color={colors.textMuted} />
          </View>
        )}
      </View>
      {linked && partner ? (
        <View style={[styles.link, { backgroundColor: colors.surface, start: size * 0.75 - 11, top: size - 18 }]}>
          <Icon name="heart" size={12} color={colors.primary} />
        </View>
      ) : null}
    </Row>
  );
}

export function ProgressBar({ value, label, color, height = 8 }: { value: number; label?: string; color?: string; height?: number }) {
  const { colors, reduceMotion } = useTheme();
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const width = useSharedValue(reduceMotion ? pct : 0);
  useEffect(() => { width.value = reduceMotion ? pct : withTiming(pct, { duration: motion.large }); }, [pct, reduceMotion, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value}%` }));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct }} style={[styles.track, { height, backgroundColor: colors.surfaceMuted }]}>
      <Animated.View style={[{ height: '100%', borderRadius: radius.pill, backgroundColor: color ?? colors.primary }, fill]} />
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
export function ProgressRing({ value, size = 64, stroke = 7, label, children, color }: { value: number; size?: number; stroke?: number; label?: string; children?: ReactNode; color?: string }) {
  const { colors, reduceMotion } = useTheme();
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  const progress = useSharedValue(reduceMotion ? v : 0);
  useEffect(() => { progress.value = reduceMotion ? v : withTiming(v, { duration: motion.large * 1.5 }); }, [v, reduceMotion, progress]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - progress.value) }));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceMuted} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color ?? colors.primary} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${length} ${length}`} animatedProps={props} rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      {children}
    </View>
  );
}

/** The day's question, set like an editorial pull quote. */
export function QuestionCard({ category, question, children, eyebrow }: { category: string; question: string; children?: ReactNode; eyebrow?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.question, { backgroundColor: colors.feature.connect }]}>
      {children ? <Panorama name="together" rounded={false} /> : null}
      <Stack gap={space.sm} style={{ padding: space[5] }}>
      <Row wrap style={{ justifyContent: 'space-between' }}>
        <Text variant="label" color={colors.primaryText}>{eyebrow ?? t('home.today')}</Text>
        <Pill label={category} tone="surface" />
      </Row>
      <Text variant="display" style={styles.questionText} accessibilityRole="header">{question}</Text>
      {children}
      </Stack>
    </View>
  );
}

export interface GameArt { colors: readonly [string, string]; pattern: CoverPattern }
export function GameCard({ id, title, icon, meta, art, status, premium, onPress, wide }: {
  id: string; title: string; icon: string; meta: string; art: GameArt; status?: string; premium?: boolean; onPress: () => void; wide?: boolean;
}) {
  const { tap, colors } = useTheme();
  if (wide) return (
    <PressableScale accessibilityRole="button" accessibilityLabel={[title, meta, status].filter(Boolean).join(', ')}
      onPress={() => { tap(); onPress(); }}
      style={[elevation.low, { shadowColor: colors.shadow, backgroundColor: colors.surface, borderRadius: radius.xl }]} contentStyle={{ padding: space.xs, backgroundColor: colors.feature.play, borderRadius: radius.xl, overflow: 'hidden' }}>
      <Row gap={0}>
        <View style={{ width: '43%' }}><GameCover id={id} colors={art.colors} pattern={art.pattern} icon={icon} radius={radius.lg} /></View>
        <Stack gap={space.xs} style={{ flex: 1, padding: space.md, paddingEnd: space.xs }}>
          <Text variant="headline" numberOfLines={2}>{title}</Text>
          <Text variant="small" muted numberOfLines={2}>{meta}</Text>
          {(status || premium) ? (
            <Row gap={space.xxs} wrap>
              {status ? <Pill label={status} tone="surface" /> : null}
              {premium ? <Pill label={t('common.plus')} tone="rewardSoft" /> : null}
            </Row>
          ) : null}
        </Stack>
        <View style={{ paddingEnd: space.md }}>
          <Icon name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.primaryText} />
        </View>
      </Row>
    </PressableScale>
  );
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={[title, meta, status].filter(Boolean).join(', ')} onPress={() => { tap(); onPress(); }} scaleTo={0.97} style={{ flex: 1 }} contentStyle={[elevation.low, { flex: 1, padding: space.xs, borderRadius: 24, backgroundColor: colors.surface, shadowColor: colors.shadow }]}>
      <Stack gap={space.xxs} style={{ flex: 1 }}>
        <GameCover radius={18} id={id} colors={art.colors} pattern={art.pattern} icon={icon} height={118} glyph={30} />
        <Stack gap={2} style={{ paddingHorizontal: space.xxs, paddingBottom: space.xxs }}>
          {/* Reserve two title lines so one-line games align with two-line games in the same row. */}
          <View style={{ minHeight: 48 }}>
            <Text variant="cardTitle" numberOfLines={2}>{title}</Text>
          </View>
          <Text variant="caption" muted numberOfLines={1}>{meta}</Text>
        </Stack>
        {(status || premium) ? (
          <Row gap={4} wrap style={{ paddingHorizontal: space.xxs, paddingBottom: space.xxs, marginTop: 'auto' }}>
            {status ? <Pill label={status} tone="rewardSoft" icon="construct-outline" /> : null}
            {premium ? <Pill label={t('common.plus')} tone="accentSoft" icon="sparkles" /> : null}
          </Row>
        ) : null}
      </Stack>
    </PressableScale>
  );
}

export function MemoryCard({ title, date, onPress, uri }: { title: string; date: string; onPress?: () => void; uri?: string }) {
  const { colors } = useTheme();
  return (
    <Surface onPress={onPress} label={title} padded={false} style={{ flex: 1 }}>
      <View style={[styles.photo, { backgroundColor: colors.accentSoft }]}>
        {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} /> : <Image accessible={false} source={scenes.memories} style={{ width: '100%', height: '100%' }} />}
      </View>
      <Stack gap={2} style={{ padding: space.sm }}>
        <Text variant="cardTitle" numberOfLines={1}>{title}</Text>
        {date ? <Text variant="caption" muted>{date}</Text> : null}
      </Stack>
    </Surface>
  );
}

export function GoalCard({ title, progress, onPress, meta }: { title: string; progress: number; onPress?: () => void; meta?: string }) {
  return (
    <Surface onPress={onPress} label={title} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <ProgressRing value={progress} size={52} stroke={6} label={title}><Text variant="caption" weight="bold">{Math.round(progress * 100)}%</Text></ProgressRing>
      <Stack gap={2} style={{ flex: 1 }}>
        <Text variant="cardTitle">{title}</Text>
        {meta ? <Text variant="caption" muted>{meta}</Text> : null}
      </Stack>
    </Surface>
  );
}

function MoodOption({ mood, on, onPress }: { mood: string; on: boolean; onPress: () => void }) {
  const { colors, feedback, reduceMotion } = useTheme();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t(`moods.${mood}`)}
      onPress={() => {
        feedback.select();
        if (!reduceMotion) scale.value = withSequence(withSpring(1.15, motion.spring), withSpring(1, motion.spring));
        onPress();
      }} style={styles.mood}>
      <Animated.View style={[styles.moodRing, { borderColor: on ? colors.primary : 'transparent', backgroundColor: on ? colors.primarySoft : 'transparent' }, style]}>
        <MoodFace mood={mood} size={52} />
      </Animated.View>
      <Text variant="caption" weight={on ? 'bold' : 'medium'} center color={on ? colors.text : colors.textMuted}>{t(`moods.${mood}`)}</Text>
    </Pressable>
  );
}
export function MoodSelector({ value, onChange }: { value: string | null; onChange: (mood: string) => void }) {
  return (
    <View accessibilityRole="radiogroup" style={styles.moods}>
      {moodKeys.map((mood) => <MoodOption key={mood} mood={mood} on={mood === value} onPress={() => onChange(mood)} />)}
    </View>
  );
}

export function RewardChip({ icon, amount, label }: { icon: string; amount: number; label: string }) {
  const { colors } = useTheme();
  return (
    <Surface tone="rewardSoft" outlined={false} style={{ flex: 1, gap: 2 }}>
      <Icon name={icon} size={20} color={colors.reward} />
      <Text variant="numeric" color={colors.text}>{amount}</Text>
      <Text variant="caption" muted>{label}</Text>
    </Surface>
  );
}

export function StatTile({ value, label, icon }: { value: string; label: string; icon?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surfaceMuted }]} accessible accessibilityLabel={`${value} ${label}`}>
      {icon ? <Icon name={icon} size={16} color={colors.primaryText} /> : null}
      <Text variant="heading">{value}</Text>
      <Text variant="caption" muted numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function ItemCard({ title, icon, locked, art }: { title: string; icon: string; locked?: boolean; art?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Surface style={styles.tile} label={title}>
      <View style={[styles.itemArt, { backgroundColor: colors.stage }]}>{art ?? <Icon name={icon} size={30} color={colors.primary} />}</View>
      <Text variant="cardTitle" numberOfLines={1}>{title}</Text>
      {locked ? <Pill label={t('common.locked')} tone="surfaceMuted" icon="lock-closed" /> : null}
    </Surface>
  );
}

/** A plan choice. Selection is explicit: nothing is preselected for purchase. */
export function SubscriptionCard({ title, price, detail, highlighted, selected, badge, onPress, actionLabel }: {
  title: string; price: string; detail: string; highlighted?: boolean; selected?: boolean; badge?: string; onPress?: () => void; actionLabel?: string;
}) {
  const { colors, tap } = useTheme();
  const body = (
    <Row align="flex-start" gap={space.sm}>
      {onPress ? (
        <View style={[styles.radio, { borderColor: selected ? colors.primary : colors.borderStrong }]}>
          {selected ? <View style={[styles.radioDot, { backgroundColor: colors.primary }]} /> : null}
        </View>
      ) : null}
      <Stack gap={4} style={{ flex: 1 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="cardTitle">{title}</Text>
          {badge ? <Pill label={badge} tone="rewardSoft" /> : null}
        </Row>
        <Text variant="headline">{price}</Text>
        <Text variant="small" muted>{detail}</Text>
        {actionLabel ? <Button label={actionLabel} disabled size="md" /> : null}
      </Stack>
    </Row>
  );
  const style = [styles.plan, { borderColor: selected ? colors.primary : colors.border, borderWidth: selected ? 2 : 1.5, backgroundColor: highlighted ? colors.surface : colors.surface }];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: Boolean(selected) }} accessibilityLabel={`${title}, ${price}, ${detail}`} onPress={() => { tap(); onPress(); }} style={style}>
      {body}
    </Pressable>
  );
}

export function MediaUpload({ label, uri, busy, onPick, name }: { label: string; uri?: string | null; busy?: boolean; onPick: () => void; name?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy }} onPress={onPick} disabled={busy} style={{ alignItems: 'center', gap: space.xs, alignSelf: 'center' }}>
      <View>
        <View style={[styles.upload, { backgroundColor: colors.primarySoft }]}>
          {uri ? <Image source={{ uri }} style={{ width: 112, height: 112 }} /> : name ? <Text variant="title" color={colors.primaryText}>{name.charAt(0).toUpperCase()}</Text> : <Icon name="person" size={44} color={colors.primary} />}
        </View>
        <View style={[styles.uploadBadge, { backgroundColor: colors.action, borderColor: colors.background }]}><Icon name={busy ? 'hourglass-outline' : 'camera'} size={16} color={colors.textOnPrimary} /></View>
      </View>
      <Text variant="small" weight="semibold" color={colors.primaryText}>{busy ? t('media.uploading') : label}</Text>
    </Pressable>
  );
}

export function Grid({ children, columns = 2, gap = space.sm }: { children: ReactNode[]; columns?: number; gap?: number }) {
  return (
    <View style={[styles.grid, { marginHorizontal: -gap / 2, rowGap: gap + space.xxs }]}>
      {children.map((child, i) => <View key={i} style={{ width: `${100 / columns}%`, paddingHorizontal: gap / 2, flexDirection: 'row' }}>{child}</View>)}
    </View>
  );
}

/** A message or answer from one spouse. Identified by name and avatar, coloured by their identity. */
export function Bubble({ text, mine, name, role }: { text: string; mine?: boolean; name?: string; role?: SpouseRole | null }) {
  const { colors, spouseColor } = useTheme();
  return (
    <Stack gap={4} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      {name ? <Text variant="caption" weight="semibold" muted>{name}</Text> : null}
      <View style={[styles.bubble, { backgroundColor: role ? spouseColor(role, true) : mine ? colors.primarySoft : colors.surface, borderColor: colors.border,
        borderBottomEndRadius: mine ? 6 : radius.lg, borderBottomStartRadius: mine ? radius.lg : 6 }]}>
        <Text>{text}</Text>
      </View>
    </Stack>
  );
}

const styles = StyleSheet.create({
  link: { position: 'absolute', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  track: { borderRadius: radius.pill, overflow: 'hidden' },
  question: { borderRadius: radius.xl, overflow: 'hidden' },
  questionText: { fontSize: 30, lineHeight: 36 },
  tile: { flex: 1, gap: space.xs },
  photo: { width: '100%', aspectRatio: 1.18, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  itemArt: { height: 96, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  moods: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, justifyContent: 'space-between' },
  mood: { width: '31%', alignItems: 'center', gap: space.xxs, minHeight: 88 },
  moodRing: { padding: 4, borderRadius: radius.pill, borderWidth: 2 },
  stat: { flex: 1, borderRadius: radius.md, padding: space.sm, gap: 2 },
  plan: { borderRadius: radius.lg, padding: space.md },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  upload: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  uploadBadge: { position: 'absolute', top: 80, end: -2, width: 32, height: 32, borderRadius: 16, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  bubble: { maxWidth: '88%', borderRadius: radius.lg, paddingVertical: space.sm, paddingHorizontal: space.md, borderWidth: StyleSheet.hairlineWidth },
});

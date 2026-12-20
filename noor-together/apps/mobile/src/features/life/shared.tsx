/** Shared visual language and helpers for Our Life screens. */
import { elevation, radius, space, ourLifeModulePalettes, ourLifePalette, type OurLifeModuleKey } from '@noor-together/design-tokens';
import { formatDate, getLocale, t } from '@noor-together/localization';
import { currencySpec, formatMinor } from '@noor-together/life';
import { EmptyState, ErrorState, Loading, OurLifeArt, Pill, Row, Stack, Surface, Text, useTheme, type LifeArtCategory } from '@noor-together/ui';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export const LIFE = ourLifePalette;

export function useLifeColors(moduleKey: OurLifeModuleKey) {
  const { colors, scheme } = useTheme();
  const pal = ourLifeModulePalettes[moduleKey];
  const light = scheme === 'light';
  return {
    colors, scheme, light, pal,
    hero: light ? pal.soft : colors.surfaceMuted,
    card: colors.surface,
    soft: pal.soft,
    muted: colors.textMuted,
    line: colors.border,
    gold: light ? '#9C7A3C' : '#E7C27D',
    teal: light ? LIFE.deepTeal : '#7CC7C1',
  };
}

export function LifeHero({ moduleKey, eyebrow, title, body, art, variant = 0, children }: {
  moduleKey: OurLifeModuleKey; eyebrow: string; title: string; body: string; art: LifeArtCategory; variant?: number; children?: ReactNode;
}) {
  const c = useLifeColors(moduleKey);
  return (
    <View style={[lifeStyles.hero, { backgroundColor: c.hero, borderColor: c.line }]}>
      <Row gap={space.sm} align="center">
        <Stack gap={4} style={{ flex: 1 }}>
          <Text variant="label" color={c.pal.primary}>{eyebrow.toUpperCase()}</Text>
          <Text variant="editorial" color={c.colors.text} accessibilityRole="header">{title}</Text>
        </Stack>
        <OurLifeArt category={art} variant={variant} size={88} rounded={radius.lg} accessibleLabel={`${title} illustration`} />
      </Row>
      <Text variant="small" color={c.muted}>{body}</Text>
      {children}
    </View>
  );
}

export function LifeSection({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Stack gap={space.sm}>
      <Row align="flex-end" style={{ justifyContent: 'space-between' }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="heading">{title}</Text>
          {subtitle ? <Text variant="small" muted>{subtitle}</Text> : null}
        </Stack>
        {action}
      </Row>
      <View style={{ gap: space.sm }}>{children}</View>
    </Stack>
  );
}

export function LifeCard({ children, style, onPress, label, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; tone?: string }) {
  const { colors } = useTheme();
  return (
    <Surface onPress={onPress} label={label} style={[{ backgroundColor: tone ?? colors.surface, borderColor: colors.border }, style]}>
      {children}
    </Surface>
  );
}

export function LifeNotice({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'privacy' | 'gentle' }) {
  const { colors, scheme } = useTheme();
  const bg = tone === 'privacy' ? colors.primarySoft : tone === 'gentle' ? (scheme === 'light' ? '#E5F3ED' : '#1B3430') : colors.surfaceMuted;
  return (
    <View style={[lifeStyles.notice, { backgroundColor: bg, borderColor: colors.border }]}>
      <Text variant="small" muted>{children}</Text>
    </View>
  );
}

export function PrivacyPill({ visibility, mine }: { visibility: string; mine?: boolean }) {
  const shared = visibility === 'shared' || visibility === 'couple';
  return <Pill label={shared ? (mine === false ? 'Shared with you' : 'Shared with spouse') : 'Only you'} tone={shared ? 'primarySoft' : 'surfaceMuted'} icon={shared ? 'people-outline' : 'lock-closed-outline'} />;
}

export function Money({ minor, currency, variant = 'cardTitle', color }: { minor: number; currency: string; variant?: 'cardTitle' | 'small' | 'heading' | 'numeric' | 'body'; color?: string }) {
  let text = `${currency} ${(minor / 100).toFixed(2)}`;
  try { text = formatMinor(minor, currency, getLocale()); } catch { /* display fallback */ }
  return <Text variant={variant} color={color} weight={variant === 'numeric' ? 'bold' : 'semibold'}>{text}</Text>;
}

export function minorFromInput(value: string, currency: string): number {
  const cleaned = value.trim();
  if (!cleaned) return 0;
  try {
    const num = Number(cleaned.replace(/,/g, ''));
    if (!Number.isFinite(num)) throw new Error('invalid');
    return Math.round(num * 100);
  } catch { return 0; }
}

export function moneyInputMinor(value: string, currency = 'USD'): number {
  const clean = value.trim().replace(/,/g, '');
  const { decimals } = currencySpec(currency);
  const pattern = decimals === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`);
  if (!pattern.test(clean)) throw new Error(decimals === 0 ? 'Enter a whole amount' : `Enter an amount like 12.${'0'.repeat(decimals - 1)}5`);
  const [whole = '0', frac = ''] = clean.split('.');
  return Number(whole) * 10 ** decimals + Number(frac.padEnd(decimals, '0'));
}

export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function weekOf(iso: string): string[] {
  const d = new Date(`${iso}T00:00:00Z`);
  const start = addDays(iso, -((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function monthOf(iso: string): { start: string; end: string; days: string[] } {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  const start = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start, end: `${start.slice(0, 8)}${String(last).padStart(2, '0')}`, days: Array.from({ length: last }, (_, i) => `${start.slice(0, 8)}${String(i + 1).padStart(2, '0')}`) };
}

export function shortDay(iso: string): string {
  return formatDate(iso, { day: 'numeric', month: 'short' });
}

export function dayAndWeekday(iso: string): string {
  return formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function DayStrip({ value, onChange, days = 7, anchor }: { value: string; onChange: (iso: string) => void; days?: number; anchor?: string }) {
  const c = useLifeColors('calendar');
  const list = Array.from({ length: days }, (_, i) => addDays(anchor ?? value, i));
  return (
    <Row gap={6} wrap>
      {list.map((d) => {
        const active = d === value;
        return (
          <View key={d} style={{ minWidth: 56 }}>
            <Surface onPress={() => onChange(d)} label={formatDate(d, { weekday: 'long', day: 'numeric', month: 'long' })} padded={false}
              style={{ backgroundColor: active ? c.pal.primary : c.card, borderColor: active ? c.pal.primary : c.line }}>
              <Stack gap={0} style={{ alignItems: 'center', paddingVertical: space.xs, paddingHorizontal: 4 }}>
                <Text variant="caption" color={active ? '#FFFFFF' : c.muted}>{formatDate(d, { weekday: 'short' })}</Text>
                <Text variant="cardTitle" color={active ? '#FFFFFF' : c.colors.text}>{Number(d.slice(8))}</Text>
              </Stack>
            </Surface>
          </View>
        );
      })}
    </Row>
  );
}

export function LifeLoading() { return <Loading layout="cards" />; }

export function LifeError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <ErrorState message={message} onRetry={onRetry} />;
}

export function LifeEmpty({ title, body, icon = 'leaf-outline', actionLabel, onAction }: { title: string; body: string; icon?: string; actionLabel?: string; onAction?: () => void }) {
  return <EmptyState icon={icon} title={title} body={body} actionLabel={actionLabel} onAction={onAction} />;
}

export function ToggleRow({ label, value, onPress, hint }: { label: string; value: boolean; onPress: () => void; hint?: string }) {
  const { colors } = useTheme();
  return (
    <Surface onPress={onPress} label={`${label}: ${value ? 'on' : 'off'}`} style={{ backgroundColor: colors.surface }}>
      <Row gap={space.sm}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text weight="semibold">{label}</Text>
          {hint ? <Text variant="small" muted>{hint}</Text> : null}
        </Stack>
        <View style={{ width: 48, height: 28, borderRadius: 14, padding: 3, backgroundColor: value ? colors.action : colors.borderStrong, alignItems: value ? 'flex-end' : 'flex-start' }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' }} />
        </View>
      </Row>
    </Surface>
  );
}

export const lifeStyles = StyleSheet.create({
  hero: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.lg, gap: space.sm },
  notice: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.md },
  divider: { height: StyleSheet.hairlineWidth * 2 },
  shadow: elevation.low,
  body: { lineHeight: 21 },
});

export const lifeStrings = {
  privacy: t('life.shared.privacyNote'),
  estimate: t('life.shared.estimateNote'),
};

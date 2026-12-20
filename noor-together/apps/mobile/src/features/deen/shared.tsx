/**
 * Our Deen visual language: shared emerald / champagne palette, original geometric SVG artwork
 * (architectural arches, lanterns, crescents, beads, flowers — never Arabic calligraphy or
 * depictions of Allah or Prophets) and small building blocks used across the Islamic screens.
 */
import { fonts, radius, space } from '@noor-together/design-tokens';
import { Icon, Row, Stack, Surface, Text, useTheme } from '@noor-together/ui';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export const RAMADAN = { navy: '#142039', emerald: '#245447', gold: '#D6B477', cream: '#F8EDDA', lavender: '#B8B4D5' } as const;

/** Today's date (YYYY-MM-DD) in the given IANA time zone, falling back to the device zone. Never UTC-forced. */
export function todayIso(timeZone?: string | null): string {
  const tz = timeZone && timeZone !== 'UTC' ? timeZone : Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export const DEEN = {
  deep: '#25463C', emerald: '#327A62', sage: '#80AC91', gold: '#C5A46D', soft: '#EDF5EE', ivory: '#FAF7EF', midnight: '#142C26',
  cream: '#FFFDF7', ink: '#1E332C', muted: '#5F756B', border: '#D9E5DC', goldSoft: '#F3E8D3',
} as const;

export function useDeenColors() {
  const { scheme } = useTheme();
  if (scheme === 'dark') {
    return {
      ...DEEN, deep: '#0F241E', emerald: '#3F8E73', sage: '#7FA893', gold: '#D8B97F', soft: '#17332B', ivory: '#122923', midnight: '#091613',
      cream: '#17322B', ink: '#EDF5EE', muted: '#9DB8AA', border: '#2A4A40', goldSoft: '#2C281B', text: '#EDF5EE', card: '#17322B', sky: '#0B1B18',
    };
  }
  return { ...DEEN, text: '#1E332C', card: '#FFFDF7', sky: '#142C26' };
}

const Stars = ({ seed = 1, count = 12 }: { seed?: number; count?: number }) => (
  <G>
    {Array.from({ length: count }, (_, i) => {
      const x = ((i * 73 + seed * 31) % 336) + 12;
      const y = ((i * 37 + seed * 17) % 96) + 8;
      const r = i % 4 === 0 ? 1.8 : 1.1;
      return <Circle key={i} cx={x} cy={y} r={r} fill="#F4E6C8" opacity={i % 3 === 0 ? 0.85 : 0.5} />;
    })}
  </G>
);

const Lantern = ({ x, y, s = 1, gold = '#C5A46D', cord = 26 }: { x: number; y: number; s?: number; gold?: string; cord?: number }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Line x1={0} y1={-cord} x2={0} y2={0} stroke={gold} strokeWidth={1.2} opacity={0.7} />
    <Path d="M-7 -2h14l-3 5h-8z" fill={gold} />
    <Path d="M-11 3h22l4 14-6 13h-18l-6-13z" fill={gold} opacity={0.92} />
    <Path d="M-6 5h12l2 10-3 9h-10l-3-9z" fill="#FFF3D2" opacity={0.85} />
    <Path d="M-9 30h18l-3 5h-12z" fill={gold} />
    <Circle cx={0} cy={15} r={26} fill="#FFD98A" opacity={0.12} />
  </G>
);

const Arch = ({ x, y, w, h, stroke, fill, opacity = 1 }: { x: number; y: number; w: number; h: number; stroke: string; fill?: string; opacity?: number }) => (
  <Path d={`M${x} ${y + h}V${y + w * 0.55}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}z`} fill={fill ?? 'none'} stroke={stroke} strokeWidth={2} opacity={opacity} />
);

function Motif({ variant, c }: { variant: DeenHeroVariant; c: ReturnType<typeof useDeenColors> }) {
  switch (variant) {
    case 'quran':
      return (
        <>
          <Defs>
            <LinearGradient id="dq" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#173A31" /><Stop offset="1" stopColor="#0D1F1B" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#dq)" />
          <Stars seed={2} />
          <Arch x={94} y={20} w={172} h={150} stroke={c.gold} fill="#102A23" opacity={0.9} />
          <Arch x={112} y={38} w={136} h={128} stroke={c.sage} opacity={0.4} />
          <Path d="M86 132l94-42 94 42-94 24z" fill="#1F4A3D" />
          <Path d="M106 130l74-28 74 28-74 18z" fill="#F6EEDC" opacity={0.92} />
          <Line x1={180} y1={102} x2={180} y2={148} stroke={c.gold} strokeWidth={1.4} />
          <Path d="M128 115c22 3 36 7 52 15M232 115c-22 3-36 7-52 15" stroke={c.gold} strokeWidth={1} opacity={0.7} fill="none" />
          <Lantern x={44} y={36} s={0.9} gold={c.gold} cord={20} />
          <Lantern x={316} y={44} s={0.75} gold={c.gold} cord={28} />
          <Circle cx={180} cy={58} r={14} fill="none" stroke={c.gold} strokeWidth={1.2} opacity={0.6} />
          <Circle cx={180} cy={58} r={22} fill="none" stroke={c.sage} strokeWidth={1} opacity={0.4} />
        </>
      );
    case 'duas':
      return (
        <>
          <Defs>
            <LinearGradient id="dd" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#2A4B3F" /><Stop offset="1" stopColor="#122A24" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#dd)" />
          <Stars seed={4} count={16} />
          <Path d="M252 38a36 36 0 1 0 28 58 28 28 0 1 1-28-58z" fill="#F4E6C8" opacity={0.92} />
          <G opacity={0.9}>
            <Lantern x={62} y={30} s={1.05} gold={c.gold} cord={18} />
            <Lantern x={112} y={40} s={0.65} gold={c.gold} cord={24} />
          </G>
          <G transform="translate(70 138)">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <Ellipse key={deg} cx={0} cy={0} rx={10} ry={22} fill={deg % 120 === 0 ? '#E9B7C4' : '#D9E9D9'} opacity={0.75} transform={`rotate(${deg}) translate(0 -13)`} />
            ))}
            <Circle cx={0} cy={0} r={8} fill={c.gold} />
          </G>
          <G transform="translate(300 140)">
            {[0, 72, 144, 216, 288].map((deg) => (
              <Ellipse key={deg} cx={0} cy={0} rx={8} ry={17} fill="#F2D9A8" opacity={0.55} transform={`rotate(${deg}) translate(0 -10)`} />
            ))}
            <Circle cx={0} cy={0} r={6} fill={c.emerald} />
          </G>
          <Path d="M0 168c60-16 96-16 140-6 42 10 86 12 130 2 34-8 62-10 90-4v20H0z" fill="#0B1B17" opacity={0.6} />
        </>
      );
    case 'ramadan':
      return (
        <>
          <Defs>
            <LinearGradient id="dr" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0F2433" /><Stop offset="0.55" stopColor="#12302E" /><Stop offset="1" stopColor="#0B1D1A" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#dr)" />
          <Stars seed={7} count={24} />
          <Path d="M248 26a42 42 0 1 0 34 68 34 34 0 1 1-34-68z" fill="#F1DFAE" />
          <Lantern x={54} y={30} s={1.1} gold={c.gold} cord={14} />
          <Lantern x={112} y={18} s={0.85} gold={c.gold} cord={8} />
          <Lantern x={300} y={58} s={0.95} gold={c.gold} cord={34} />
          <G fill="#0A1A18" opacity={0.9}>
            <Path d="M0 180v-44h38v-22l24-20 24 20v22h28v-32l26-24 26 24v32h34v-26l22-18 22 18v26h28v-16l20-16 20 16v16h48v44z" />
          </G>
          <G stroke={c.gold} strokeWidth={1} fill="none" opacity={0.55}>
            <Arch x={34} y={128} w={30} h={48} stroke={c.gold} />
            <Arch x={128} y={122} w={36} h={54} stroke={c.gold} />
            <Arch x={252} y={134} w={28} h={42} stroke={c.gold} />
          </G>
        </>
      );
    case 'eid':
      return (
        <>
          <Defs>
            <LinearGradient id="de" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#1D4A3C" /><Stop offset="0.6" stopColor="#256052" /><Stop offset="1" stopColor="#132B35" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#de)" />
          <Stars seed={9} count={18} />
          <Path d="M44 10c70 22 152 24 270 4" stroke={c.gold} strokeWidth={1.6} fill="none" />
          {[70, 100, 132, 166, 200, 232, 264, 292].map((x, i) => (
            <Path key={x} d={`M${x} ${14 + (i % 3) * 4}l11 22-22 1z`} fill={[c.gold, '#E8B4C1', '#EDF5EE', '#80AC91'][i % 4]} opacity={0.9} />
          ))}
          <Path d="M278 44a34 34 0 1 0 26 54 27 27 0 1 1-26-54z" fill="#F4E6C8" />
          <Lantern x={52} y={64} s={0.9} gold={c.gold} cord={22} />
          <G fill="#0B1F1A" opacity={0.92}>
            <Path d="M0 180v-34h38c0-26 24-46 54-46 20 0 36 12 44 30 4-20 22-34 44-34s40 14 44 34c8-18 24-30 44-30 30 0 54 20 54 46h38v34z" />
            <Circle cx={92} cy={92} r={4} fill={c.gold} />
            <Circle cx={180} cy={86} r={5} fill={c.gold} />
            <Circle cx={268} cy={92} r={4} fill={c.gold} />
          </G>
        </>
      );
    case 'salah':
      return (
        <>
          <Defs>
            <LinearGradient id="ds" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#214B40" /><Stop offset="1" stopColor="#12251F" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#ds)" />
          <Stars seed={5} count={10} />
          <Arch x={110} y={16} w={140} h={150} stroke={c.gold} fill="#16342C" />
          <Arch x={130} y={38} w={100} h={124} stroke={c.sage} opacity={0.45} />
          <Path d="M60 152l60-26 60 26 60-26 60 26v28H60z" fill="#1D4A3D" />
          <Path d="M120 122l60-20 60 20-60 18z" fill="#C5A46D" opacity={0.85} />
          <Path d="M132 124l48-14 48 14-48 12z" fill="#F7EEDB" opacity={0.85} />
          <Path d="M60 164l60-20 60 20 60-20 60 20" stroke={c.gold} strokeWidth={1} fill="none" opacity={0.6} />
          <Lantern x={54} y={50} s={0.7} gold={c.gold} cord={20} />
        </>
      );
    case 'dhikr':
      return (
        <>
          <Defs>
            <LinearGradient id="dk" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#244C40" /><Stop offset="1" stopColor="#10251F" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#dk)" />
          {Array.from({ length: 27 }, (_, i) => {
            const angle = (i / 27) * Math.PI * 2;
            const x = 180 + Math.cos(angle) * 92;
            const y = 92 + Math.sin(angle) * 58;
            return <Circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 9 : 7} fill={i % 3 === 0 ? c.gold : '#F1DFC0'} opacity={0.92} />;
          })}
          <Circle cx={180} cy={92} r={44} fill="#173B31" stroke={c.gold} strokeWidth={1.5} />
          <Circle cx={180} cy={92} r={34} fill="none" stroke={c.sage} strokeWidth={1} opacity={0.5} />
          <Path d="M180 62c13 12 20 20 20 31a20 20 0 0 1-40 0c0-11 7-19 20-31z" fill={c.gold} opacity={0.9} />
          <Circle cx={316} cy={90} r={8} fill={c.gold} />
          <Line x1={288} y1={72} x2={308} y2={85} stroke={c.gold} strokeWidth={2} />
        </>
      );
    case 'calendar':
      return (
        <>
          <Defs>
            <LinearGradient id="dc" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#1F4A3E" /><Stop offset="1" stopColor="#10261F" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#dc)" />
          {[0, 45, 90, 135].map((deg) => (
            <Rect key={deg} x={128} y={40} width={104} height={104} rx={8} fill="none" stroke={c.gold} strokeWidth={1.2} opacity={0.5} transform={`rotate(${deg} 180 92)`} />
          ))}
          <Circle cx={180} cy={92} r={44} fill="#173A31" stroke={c.gold} strokeWidth={1.4} />
          <Path d="M180 42a50 50 0 1 0 44 72 42 42 0 1 1-44-72z" fill="#F1DFAE" opacity={0.95} />
          <Stars seed={11} count={10} />
        </>
      );
    case 'learn':
      return (
        <>
          <Defs>
            <LinearGradient id="dl" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#214A3E" /><Stop offset="1" stopColor="#10241F" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#dl)" />
          <Arch x={96} y={22} w={168} h={146} stroke={c.gold} fill="#14322A" />
          {[0, 1, 2].map((row) => (
            <G key={row}>
              <Line x1={120} y1={74 + row * 34} x2={240} y2={74 + row * 34} stroke={c.gold} strokeWidth={2} />
              {[0, 1, 2, 3, 4].map((i) => (
                <Rect key={i} x={126 + i * 22} y={54 + row * 34} width={12 + (i % 2) * 4} height={20} rx={2} fill={[c.gold, '#E8B4C1', c.sage, '#F1DFC0', c.emerald][i]} opacity={0.88} />
              ))}
            </G>
          ))}
          <Lantern x={52} y={38} s={0.8} gold={c.gold} cord={18} />
          <Lantern x={308} y={44} s={0.8} gold={c.gold} cord={22} />
        </>
      );
    default:
      return (
        <>
          <Defs>
            <LinearGradient id="ddash" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#1B4438" /><Stop offset="0.6" stopColor="#18392F" /><Stop offset="1" stopColor="#0D1F1C" /></LinearGradient>
          </Defs>
          <Rect width={360} height={180} fill="url(#ddash)" />
          <Stars seed={3} count={20} />
          <Path d="M280 24a40 40 0 1 0 32 66 32 32 0 1 1-32-66z" fill="#F1DFAE" opacity={0.95} />
          <Arch x={86} y={26} w={188} h={154} stroke={c.gold} fill="#102A23" />
          <Arch x={106} y={50} w={148} h={130} stroke={c.sage} opacity={0.45} />
          <G stroke={c.gold} strokeWidth={1} opacity={0.55} fill="none">
            <Path d="M180 80l18 18-18 18-18-18z" />
            <Path d="M180 66l32 32-32 32-32-32z" opacity={0.6} />
            <Line x1={112} y1={132} x2={248} y2={132} />
          </G>
          <Lantern x={46} y={36} s={1} gold={c.gold} cord={22} />
          <Lantern x={316} y={62} s={0.85} gold={c.gold} cord={38} />
          <Path d="M0 180v-26c58-14 110-12 180 2 60 12 116 10 180-2v26z" fill="#0A1A17" opacity={0.75} />
        </>
      );
  }
}

export type DeenHeroVariant = 'dashboard' | 'quran' | 'duas' | 'ramadan' | 'eid' | 'salah' | 'dhikr' | 'calendar' | 'learn';

export function DeenHero({ variant = 'dashboard', eyebrow, title, body, height = 170 }: { variant?: DeenHeroVariant; eyebrow?: string; title?: string; body?: string; height?: number }) {
  const c = useDeenColors();
  return (
    <View style={[styles.hero, { height, borderColor: c.border }]} accessible accessibilityRole="image" accessibilityLabel={`${title ?? 'Our Deen'} illustration`}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">
          <Motif variant={variant} c={c} />
        </Svg>
      </View>
      {title ? (
        <View style={styles.heroOverlay} pointerEvents="none">
          {eyebrow ? <Text variant="label" color={c.gold}>{eyebrow}</Text> : null}
          <Text variant="display" color="#FAF7EF" style={{ fontSize: 28, lineHeight: 34 }}>{title}</Text>
          {body ? <Text variant="small" color="#E7F0E9" style={{ maxWidth: 260 }} numberOfLines={2}>{body}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export function DeenBand({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.band, style]}>{children}</View>;
}

export function DeenNotice({ icon = 'information-circle-outline', children, tone = 'soft' }: { icon?: string; children: ReactNode; tone?: 'soft' | 'gold' }) {
  const c = useDeenColors();
  return (
    <Row gap={space.xs} align="flex-start" style={[styles.notice, { backgroundColor: tone === 'gold' ? c.goldSoft : c.soft, borderColor: c.border }]}>
      <Icon name={icon} size={16} color={tone === 'gold' ? c.gold : c.emerald} />
      <Text variant="caption" color={tone === 'gold' ? c.gold : c.muted} style={{ flex: 1, lineHeight: 18 }}>{children}</Text>
    </Row>
  );
}

export function DeenSection({ title, subtitle, children, action }: { title: string; subtitle?: string; children?: ReactNode; action?: ReactNode }) {
  const c = useDeenColors();
  return (
    <Stack gap={space.sm}>
      <Row align="flex-end" style={{ justifyContent: 'space-between' }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="headline" color={c.text}>{title}</Text>
          {subtitle ? <Text variant="small" color={c.muted}>{subtitle}</Text> : null}
        </Stack>
        {action}
      </Row>
      {children}
    </Stack>
  );
}

export function DeenCard({ children, onPress, label, style }: { children: ReactNode; onPress?: () => void; label?: string; style?: StyleProp<ViewStyle> }) {
  const c = useDeenColors();
  return (
    <Surface onPress={onPress} label={label} style={[{ backgroundColor: c.card, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth }, style]} tone="surface">
      {children}
    </Surface>
  );
}

export function DeenStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const c = useDeenColors();
  return (
    <View style={[styles.stat, { backgroundColor: c.soft, borderColor: c.border }]}>
      <Text variant="label" color={c.muted}>{label}</Text>
      <Text variant="headline" color={c.emerald}>{value}</Text>
      {hint ? <Text variant="caption" color={c.muted}>{hint}</Text> : null}
    </View>
  );
}

export function DeenArabic({ children, size = 24, color }: { children: string; size?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <Text style={{ fontFamily: fonts.quran, fontSize: size, lineHeight: Math.round(size * 1.9), color: color ?? colors.text, textAlign: 'right', writingDirection: 'rtl' }} accessibilityLanguage="ar">
      {children}
    </Text>
  );
}

export function DeenPill({ label, tone = 'soft' }: { label: string; tone?: 'soft' | 'gold' | 'emerald' }) {
  const c = useDeenColors();
  const bg = tone === 'gold' ? c.goldSoft : tone === 'emerald' ? c.emerald : c.soft;
  const fg = tone === 'emerald' ? '#FFFDF7' : tone === 'gold' ? c.deep : c.deep;
  return (
    <View style={{ borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: bg, alignSelf: 'flex-start' }}>
      <Text variant="caption" weight="semibold" color={fg}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, justifyContent: 'flex-end' },
  heroOverlay: { padding: space.lg, gap: 4 },
  band: { borderRadius: radius.lg, padding: space.md, gap: space.xs },
  notice: { borderRadius: radius.md, padding: space.sm, borderWidth: StyleSheet.hairlineWidth },
  stat: { flex: 1, minWidth: 100, borderRadius: radius.lg, padding: space.sm, gap: 2, borderWidth: StyleSheet.hairlineWidth },
});

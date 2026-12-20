import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Moon, Sun } from 'lucide-react-native';
import { formatTimeLabel } from '@sunnahfit/shared';
import { getFastingClock } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { useNow } from '@/hooks/useNow';

export interface RamadanHeroProps {
  dayNumber: number;
  totalDays: number;
  suhoorEndTime: string;
  iftarTime: string;
  header?: React.ReactNode;
  greeting?: string;
  onPress?: () => void;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

function formatDigitalCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Original Ramadan backdrop: layered hills, crescent moon and gold arch. */
export function RamadanHeroArt({ height = 420 }: { height?: number }) {
  return (
    <Svg width="100%" height={height} viewBox="0 0 360 420" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgLinearGradient id="ramadanSky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0B3A2E" />
          <Stop offset="0.45" stopColor="#062A22" />
          <Stop offset="1" stopColor="#041C17" />
        </SvgLinearGradient>
        <SvgLinearGradient id="moonGlow" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFF3D7" stopOpacity="0.35" />
          <Stop offset="1" stopColor="#FFF3D7" stopOpacity="0" />
        </SvgLinearGradient>
      </Defs>
      <Path d="M0 0 H360 V420 H0 Z" fill="url(#ramadanSky)" />
      <Circle cx="312" cy="92" r="46" fill="url(#moonGlow)" />
      <Circle cx="312" cy="92" r="26" fill="#FFF3D7" fillOpacity="0.08" />
      <Path d="M305 74 A 18 18 0 1 0 324 100 A 13.5 13.5 0 1 1 305 74 Z" fill="#FFF3D7" />
      <Circle cx="58" cy="68" r="1.6" fill="#DDB569" fillOpacity="0.8" />
      <Circle cx="84" cy="46" r="1.1" fill="#FFF3D7" fillOpacity="0.7" />
      <Circle cx="304" cy="58" r="1.4" fill="#DDB569" fillOpacity="0.75" />
      <Circle cx="282" cy="112" r="1" fill="#FFF3D7" fillOpacity="0.55" />
      <Circle cx="128" cy="38" r="1.1" fill="#DDB569" fillOpacity="0.6" />
      {/* Layered forest/mountain silhouettes */}
      <Path d="M0 246 C44 214 78 228 116 208 C160 184 198 210 238 196 C284 180 322 198 360 176 V420 H0 Z" fill="#0A3227" fillOpacity="0.85" />
      <Path d="M0 274 C52 248 98 268 150 246 C202 224 244 252 294 232 C322 222 342 232 360 224 V420 H0 Z" fill="#07281F" fillOpacity="0.9" />
      <Path d="M0 306 C64 282 112 304 172 282 C226 262 278 286 360 262 V420 H0 Z" fill="#041F18" />
      {/* Pine silhouettes */}
      {[26, 48, 76, 300, 326, 344].map((x, index) => (
        <Path
          key={x}
          d={`M${x} ${286 + (index % 2) * 6} l9 20 h-5 l7 16 h-22 l7 -16 h-5 Z`}
          fill="#031913"
          fillOpacity={0.9}
        />
      ))}
      {/* Pointed gold arch framing the countdown */}
      <Path
        d="M22 420 V186 C22 110 84 56 180 22 C276 56 338 110 338 186 V420"
        fill="none"
        stroke="#DDB569"
        strokeWidth="1.5"
        strokeOpacity="0.55"
      />
      <Path
        d="M32 420 V190 C32 118 90 66 180 34 C270 66 328 118 328 190 V420"
        fill="none"
        stroke="#DDB569"
        strokeWidth="0.8"
        strokeOpacity="0.25"
      />
      <Path d="M180 22 V34" stroke="#DDB569" strokeWidth="1.5" strokeOpacity="0.55" />
      <Circle cx="180" cy="18" r="2.4" fill="#D0FA73" />
    </Svg>
  );
}

/**
 * Cinematic Ramadan dashboard hero. Countdown is synchronized with real
 * timestamps every second; times remain clearly labelled as sample times.
 */
export function RamadanHero({
  dayNumber,
  totalDays,
  suhoorEndTime,
  iftarTime,
  header,
  greeting,
  onPress,
  height = 364,
  style,
}: RamadanHeroProps) {
  const { colors, spacing, radii } = useTheme();
  const nowMs = useNow(1000);
  const now = new Date(nowMs);

  const clock = useMemo(() => getFastingClock(now, suhoorEndTime, iftarTime), [nowMs, suhoorEndTime, iftarTime]);

  const remainingSeconds = useMemo(() => {
    const [hourStr, minuteStr] = clock.nextEventTime.split(':');
    const hours = Number(hourStr);
    const minutes = Number(minuteStr);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return clock.remainingMinutes * 60;
    const target = new Date(now);
    target.setHours(hours, minutes, 0, 0);
    if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
    return Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  }, [clock.nextEventTime, clock.remainingMinutes, nowMs]);

  const countdown = formatDigitalCountdown(remainingSeconds);
  const isSuhoor = clock.nextEvent === 'suhoor';
  const headline = isSuhoor ? 'Until Suhoor' : 'Until Iftar';
  const progress = Math.min(1, Math.max(0, clock.progress));
  const lime = '#D0FA73';
  const gold = '#DDB569';
  const cream = '#FFF3D7';
  const muted = '#B9CEC4';

  const content = (
    <View style={{ flex: 1, paddingHorizontal: spacing[5], paddingTop: spacing[4], paddingBottom: spacing[4] }}>
      {header}
      <View style={{ alignItems: 'center', marginTop: spacing[1] }}>
        {greeting ? (
          <AppText
            variant="caption"
            weight="semibold"
            color={cream}
            align="center"
            accessibilityLabel={`Assalamu Alaikum, ${greeting}`}
            style={{ letterSpacing: 0.2, marginBottom: 2 }}
          >
            Salaam, {greeting}
          </AppText>
        ) : null}
        <AppText variant="supporting" weight="semibold" color={gold} style={{ letterSpacing: 0.2 }}>
          Ramadan · Day {dayNumber}
        </AppText>
        <AppText
          variant="title"
          weight="extrabold"
          color={cream}
          align="center"
          style={{ fontSize: 30, lineHeight: 36, marginTop: 4, letterSpacing: -0.6 }}
        >
          {headline}
        </AppText>
        <AppText
          variant="displayXl"
          weight="extrabold"
          color={lime}
          align="center"
          tabular
          accessibilityLabel={`${headline}, ${countdown.replace(/^0/, '')} remaining. Sample times.`}
          style={{ fontSize: 46, lineHeight: 52, letterSpacing: -1.2, marginTop: 2 }}
        >
          {countdown}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing[4] }}>
        <View style={{ alignItems: 'center', width: 64 }}>
          <AppIcon icon={Sun} size={20} color={gold} />
          <AppText variant="caption" weight="medium" color={muted} style={{ marginTop: 2 }}>
            Suhoor
          </AppText>
          <AppText variant="dataLabel" weight="bold" color={cream} tabular>
            {formatTimeLabel(suhoorEndTime)}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ height: 3, borderRadius: 2, backgroundColor: 'rgba(221,181,105,0.25)', overflow: 'hidden' }}>
            <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: gold, borderRadius: 2 }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: gold }} />
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: lime, opacity: 0.9 }} />
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,243,215,0.7)' }} />
          </View>
        </View>
        <View style={{ alignItems: 'center', width: 64 }}>
          <AppIcon icon={Moon} size={19} color={lime} />
          <AppText variant="caption" weight="medium" color={muted} style={{ marginTop: 2 }}>
            Iftar
          </AppText>
          <AppText variant="dataLabel" weight="bold" color={cream} tabular>
            {formatTimeLabel(iftarTime)}
          </AppText>
        </View>
      </View>

      <View style={{ alignItems: 'center', marginTop: spacing[3] }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: radii.pill,
            backgroundColor: 'rgba(4, 28, 23, 0.55)',
            borderWidth: 1,
            borderColor: 'rgba(221,181,105,0.25)',
          }}
        >
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: gold }} />
          <AppText variant="caption" weight="medium" color={muted} style={{ fontSize: 11 }}>
            Sample times · {dayNumber} of {totalDays} · Confirm locally
          </AppText>
        </View>
      </View>
    </View>
  );

  const body = (
    <LinearGradient colors={['#0B3A2E', '#041C17']} style={{ borderRadius: radii.sheet, overflow: 'hidden' }}>
      <View style={{ height, justifyContent: 'flex-end' }}>
        <RamadanHeroArt height={height} />
        {content}
      </View>
    </LinearGradient>
  );

  if (onPress) {
    return (
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Open Ramadan hub. Ramadan day ${dayNumber} of ${totalDays}. ${headline} ${countdown}. Sample times.`}
        pressedScale={0.99}
        style={[{ borderRadius: radii.sheet }, style]}
      >
        {body}
      </PressableScale>
    );
  }
  return <View style={style}>{body}</View>;
}

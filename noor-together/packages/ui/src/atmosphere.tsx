import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from './theme';

/** A quiet wash of light behind the page, fading before the first content section. */
export function Atmosphere() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { height: 300, bottom: undefined }]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.primarySoft} />
            <Stop offset="1" stopColor={colors.background} />
          </LinearGradient>
          <LinearGradient id="sun" x1="1" y1="0" x2="0.35" y2="0.5">
            <Stop offset="0" stopColor={colors.rewardSoft} />
            <Stop offset="1" stopColor={colors.rewardSoft} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="400" height="300" fill="url(#sky)" />
        <Rect width="400" height="300" fill="url(#sun)" />
        {[112, 140, 176].map(r => <Circle key={r} cx={393} cy={-14} r={r} stroke={colors.primary} strokeOpacity={0.09} fill="none" />)}
        <Path d="M288 68 Q289 76 296 77 Q289 78 288 86 Q287 78 280 77 Q287 76 288 68 M330 119 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2Z" fill={colors.reward} opacity={0.38} />
      </Svg>
    </View>
  );
}

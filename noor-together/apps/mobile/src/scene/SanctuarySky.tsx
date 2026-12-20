import { useTheme } from '@noor-together/ui';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const stars = [[26, 106, 5], [83, 88, 3], [118, 104, 6], [246, 58, 4], [298, 92, 5], [370, 123, 4], [61, 380, 5], [330, 390, 6]] as const;

export function SanctuarySky() {
  const { scheme, palette } = useTheme();
  const dark = scheme === 'dark';
  const rose = palette === 'rose';
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 470" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0" stopColor={dark ? '#222747' : rose ? '#F6DCE9' : '#D6DFFF'} />
          <Stop offset="44%" stopColor={dark ? '#624E71' : '#FFE2D1'} />
          <Stop offset="72%" stopColor={dark ? '#45394A' : '#FFF1DE'} />
          <Stop offset="100%" stopColor={dark ? '#242235' : '#F8E6D5'} />
        </LinearGradient>
        <RadialGradient id="shade">
          <Stop offset="0" stopColor="#663C27" stopOpacity=".36" />
          <Stop offset="100%" stopColor="#663C27" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="400" height="470" fill="url(#sky)" />
      <Path fill="white" opacity={dark ? .08 : .48} d="M0 152Q14 135 31 142Q49 110 78 137Q104 125 130 160H0ZM400 109Q374 90 354 112Q329 108 320 128Q294 124 275 140H400Z" />
      <Path fill="white" opacity={dark ? .06 : .4} d="M0 118Q22 109 35 120Q51 118 62 126H0ZM400 156Q379 148 363 159Q342 151 324 165H400Z" />
      {stars.map(([x, y, r]) => (
        <Path key={x} transform={`translate(${x} ${y}) scale(${r})`} fill="#FFFDF4" d="M0 -1Q.08 -.1 .8 0Q.08 .1 0 1Q-.08 .1 -.8 0Q-.08 -.1 0 -1" />
      ))}
      <Circle cx="341" cy="73" r="2" fill="white" />
      <Ellipse cx="200" cy="385" rx="186" ry="82" fill="url(#shade)" />
    </Svg>
  );
}

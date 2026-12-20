import React from 'react';
import Svg, { Path } from 'react-native-svg';

export interface MosqueIconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/** Minimal custom mosque line icon (dome, mihrab arch, minaret) used for prayer rows. */
export function MosqueIcon({ size = 24, color = '#007A50', strokeWidth = 1.8 }: MosqueIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M3 21h18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M6 21v-8.5h12V21" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <Path
        d="M8 12.5c0-2.7 1.7-4.7 4-5.8 2.3 1.1 4 3.1 4 5.8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M12 6.7V4.9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M10.7 4.4c.7-.8 1.9-.8 2.6 0" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M10.3 21v-4.1a1.7 1.7 0 0 1 3.4 0V21" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <Path d="M3.8 21V12.2h2.4V21" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <Path d="M3.8 12.2c0-1 .5-1.7 1.2-2 .7.3 1.2 1 1.2 2" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <Path d="M17.8 21V12.2h2.4V21" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <Path d="M17.8 12.2c0-1 .5-1.7 1.2-2 .7.3 1.2 1 1.2 2" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </Svg>
  );
}

import React from 'react';
import { Image, type ImageContentFit, type ImageSource, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

export interface AppImageProps {
  source: ImageSource | number;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
  contentPosition?: 'center' | 'top' | 'bottom' | 'left' | 'right' | 'top left' | 'top right' | 'bottom left' | 'bottom right' | { top?: string | number; left?: string | number };
  transition?: number;
  accessibilityLabel?: string;
  placeholder?: string | ImageSource;
  recyclingKey?: string;
  priority?: 'low' | 'normal' | 'high';
  cachePolicy?: 'none' | 'disk' | 'memory' | 'memory-disk';
}

/** expo-image wrapper with memory/disk caching, smooth transitions and accessibility defaults. */
export function AppImage({
  source,
  style,
  contentFit = 'cover',
  contentPosition = 'center',
  transition = 220,
  accessibilityLabel,
  placeholder,
  recyclingKey,
  priority = 'normal',
  cachePolicy = 'memory-disk',
}: AppImageProps) {
  return (
    <Image
      source={source}
      style={style}
      contentFit={contentFit}
      contentPosition={contentPosition}
      transition={transition}
      accessibilityLabel={accessibilityLabel}
      accessible={Boolean(accessibilityLabel)}
      placeholder={placeholder}
      recyclingKey={recyclingKey}
      priority={priority}
      cachePolicy={cachePolicy}
    />
  );
}

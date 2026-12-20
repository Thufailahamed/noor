import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Dumbbell, UtensilsCrossed } from 'lucide-react-native';
import type { Workout } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppIcon } from './AppIcon';
import { AppImage } from './AppImage';
import { fallbackGradientForFood, getFoodPhoto, getWorkoutPhotoKey, photos, type PhotoKey } from '@/assets/registry';

export interface FoodPhotoProps {
  foodId?: string | null;
  uri?: string | null;
  size?: number;
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  contentFit?: 'cover' | 'contain';
}

/** Square food photograph with a cohesive original gradient fallback. */
export function FoodPhoto({
  foodId,
  uri,
  size = 72,
  width,
  height,
  radius,
  style,
  accessibilityLabel,
  contentFit = 'cover',
}: FoodPhotoProps) {
  const { colors, radii, isDark } = useTheme();
  const resolvedWidth = width ?? size;
  const resolvedHeight = height ?? size;
  const resolvedRadius = radius ?? radii.lg;
  const source = uri ? { uri } : getFoodPhoto(foodId);
  const gradient: [string, string] = isDark
    ? [colors.surfaceSecondary, colors.primarySoft]
    : fallbackGradientForFood(foodId);
  return (
    <View
      style={[
        {
          width: resolvedWidth,
          height: resolvedHeight,
          borderRadius: resolvedRadius,
          overflow: 'hidden',
          backgroundColor: colors.surfaceSecondary,
        },
        style,
      ]}
    >
      {source ? (
        <AppImage
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          transition={200}
          recyclingKey={foodId ?? uri ?? undefined}
          accessibilityLabel={accessibilityLabel}
        />
      ) : (
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.center]}>
          <AppIcon icon={UtensilsCrossed} size={Math.max(18, Math.min(30, Number(resolvedHeight) * 0.32 || 22))} color={isDark ? colors.primaryDark : colors.primaryDark} />
        </LinearGradient>
      )}
    </View>
  );
}

export interface WorkoutPhotoProps {
  workout?: Pick<Workout, 'id' | 'coverKey' | 'tags' | 'location' | 'isRamadan'> | null;
  photoKey?: PhotoKey;
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  contentPosition?: React.ComponentProps<typeof AppImage>['contentPosition'];
  accessibilityLabel?: string;
}

/** Local workout photograph with dark gradient fallback for missing assets. */
export function WorkoutPhoto({
  workout,
  photoKey,
  width = '100%',
  height = 140,
  radius,
  style,
  contentPosition = 'center',
  accessibilityLabel,
}: WorkoutPhotoProps) {
  const { colors, radii } = useTheme();
  const key = photoKey ?? getWorkoutPhotoKey(workout);
  const source = photos[key];
  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius: radius ?? radii.lg,
          overflow: 'hidden',
          backgroundColor: colors.featureDark,
        },
        style,
      ]}
    >
      {source ? (
        <AppImage
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={contentPosition}
          transition={220}
          recyclingKey={key}
          accessibilityLabel={accessibilityLabel}
        />
      ) : (
        <LinearGradient colors={[colors.featureDark, colors.deepEmerald]} style={[StyleSheet.absoluteFill, styles.center]}>
          <AppIcon icon={Dumbbell} size={28} color={colors.accent} />
        </LinearGradient>
      )}
    </View>
  );
}

export interface PhotoHeroProps {
  photoKey: PhotoKey;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  contentPosition?: React.ComponentProps<typeof AppImage>['contentPosition'];
  accessibilityLabel?: string;
  overlayColors?: readonly [string, string, ...string[]];
  overlayLocations?: readonly [number, number, ...number[]];
  children?: React.ReactNode;
}

/** Large editorial photograph with optional gradient overlay and content. */
export function PhotoHero({
  photoKey,
  height,
  radius,
  style,
  contentPosition = 'center',
  accessibilityLabel,
  overlayColors = ['rgba(4, 20, 15, 0.1)', 'rgba(4, 20, 15, 0.88)'],
  overlayLocations,
  children,
}: PhotoHeroProps) {
  const { colors, radii } = useTheme();
  return (
    <View
      style={[
        {
          height,
          borderRadius: radius ?? radii.feature,
          overflow: 'hidden',
          backgroundColor: colors.featureDark,
        },
        style,
      ]}
    >
      <AppImage
        source={photos[photoKey]}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={contentPosition}
        transition={240}
        priority="high"
        recyclingKey={photoKey}
        accessibilityLabel={accessibilityLabel}
      />
      <LinearGradient
        colors={overlayColors}
        locations={overlayLocations}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
